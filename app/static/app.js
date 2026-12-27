// Commun aux pages : thème, appels au serveur, dessin du noyau et fiche d'un cas

const $ = (selecteur, parent = document) => parent.querySelector(selecteur);
const $$ = (selecteur, parent = document) => [...parent.querySelectorAll(selecteur)];

const nombre = (valeur, options) => valeur.toLocaleString("fr-FR", options);
// 3 chiffres significatifs, sans jamais arrondir la partie entière : 14,4 mais 1 442
const mesure = (valeur) => nombre(valeur, {
  minimumSignificantDigits: 3, maximumSignificantDigits: 3, maximumFractionDigits: 0, roundingPriority: "morePrecision",
});
const effet = (valeur) => nombre(valeur, { signDisplay: "always", minimumFractionDigits: 2, maximumFractionDigits: 2 });

const GROUPES = {
  verifier: { nom: "Mesures à vérifier", explication: "Au moins une mesure semble mal saisie. Le score n'est pas affiché, car il n'aurait pas de sens." },
  eleve: { nom: "Score élevé", explication: "Ce cas ressemble aux tumeurs malignes connues." },
  revoir: { nom: "À revoir", explication: "Le modèle ne tranche pas. Ce cas demande une attention particulière." },
  bas: { nom: "Score bas", explication: "Ce cas ressemble aux tumeurs bénignes connues. Un score bas n'exclut pas un cancer." },
};

/** Crée un élément ; les textes venant d'un fichier ne sont jamais lus comme du HTML. */
function creer(balise, proprietes = {}, ...enfants) {
  const element = Object.assign(document.createElement(balise), proprietes);
  element.append(...enfants);
  return element;
}

function creerSvg(balise, attributs = {}, ...enfants) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", balise);
  for (const [nom, valeur] of Object.entries(attributs)) element.setAttribute(nom, valeur);
  element.append(...enfants);
  return element;
}

function afficherScore({ score, groupe }) {
  if (groupe === "verifier") return "–";
  const s = score * 100;
  // Un score arrondi à 0 ou 100 n'est jamais une certitude
  if (s > 99.9) return "> 99,9";
  if (s < 0.1) return "< 0,1";
  return nombre(s, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Appelle le serveur et transforme tout échec en message lisible. */
async function appeler(adresse, options) {
  let reponse;
  try {
    reponse = await fetch(adresse, options);
  } catch (erreur) {
    if (erreur.name === "AbortError") throw erreur;
    throw new Error("Le serveur ne répond pas. Vérifiez qu'il est lancé, puis réessayez.");
  }
  const contenu = await reponse.json().catch((erreur) => {
    if (erreur.name === "AbortError") throw erreur;
    return {};
  });
  if (!reponse.ok) throw new Error(contenu.erreur || "Le serveur a rencontré une erreur.");
  return contenu;
}

let reference; // repères des tumeurs d'entraînement, par mesure
async function chargerReference() {
  reference ??= await appeler("/api/reference");
}

/* ---------- Thème ---------- */

const racine = document.documentElement;
const systemeSombre = matchMedia("(prefers-color-scheme: dark)");
function marquerTheme() {
  const actuel = racine.dataset.theme || (systemeSombre.matches ? "dark" : "light");
  for (const b of $$("[data-theme-choisi]")) b.setAttribute("aria-pressed", b.dataset.themeChoisi === actuel);
}
for (const bouton of $$("[data-theme-choisi]")) {
  bouton.addEventListener("click", () => {
    racine.dataset.theme = bouton.dataset.themeChoisi;
    try { localStorage.setItem("theme", racine.dataset.theme); } catch { /* navigation privée */ }
    marquerTheme();
  });
}
systemeSombre.addEventListener("change", marquerTheme);
marquerTheme();

/* ---------- Dessin du noyau ---------- */

const POINTS = 144;
const TOUR = Math.PI * 2;
const ZOOM = 5.5; // unités du dessin par unité de rayon
const immobile = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Suite de nombres tirés du numéro de cas : un même cas a toujours le même dessin. */
function hasard(texte) {
  let etat = 7;
  for (const lettre of texte) etat = Math.imul(etat ^ lettre.codePointAt(0), 16777619);
  return () => {
    etat = (etat + 0x6D2B79F5) | 0;
    let t = Math.imul(etat ^ (etat >>> 15), 1 | etat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Schéma, pas une image : taille = rayon, creux = points concaves et concavité, allongement = compacité. */
function contour({ cas, groupe, mesures: m }) {
  if (groupe === "verifier") return Array(POINTS).fill(reference.mean_radius.benin_median * ZOOM);
  const tirer = hasard(cas);
  const rayon = Math.min(165, m.mean_radius * ZOOM);
  const nombreCreux = Math.round(2 + m.mean_concave_points * 45);
  const creux = Array.from({ length: nombreCreux }, (_, i) => ({
    angle: ((i + tirer() * 0.7) / nombreCreux) * TOUR,
    largeur: 0.12 + tirer() * 0.1,
    profondeur: Math.min(0.34, m.mean_concavity * 1.05) * (0.55 + tirer() * 0.6),
  }));
  const allongement = Math.min(0.2, m.mean_compactness * 0.75);
  const asymetrie = (m.mean_symmetry - 0.1) * 0.35;
  const rugosite = m.mean_smoothness * 0.09;
  const [a, b, c] = [tirer() * TOUR, tirer() * TOUR, tirer() * TOUR];
  return Array.from({ length: POINTS }, (_, i) => {
    const angle = (i / POINTS) * TOUR;
    let r = 1 + allongement * Math.cos(2 * angle + a) + asymetrie * Math.cos(3 * angle + b) + rugosite * Math.cos(11 * angle + c);
    for (const { angle: centre, largeur, profondeur } of creux) {
      const ecart = Math.abs(angle - centre);
      const distance = Math.min(ecart, TOUR - ecart);
      r -= profondeur * Math.exp(-(distance ** 2) / (2 * largeur ** 2));
    }
    return rayon * r;
  });
}

function trace(rayons, echelle = 1, pas = 1) {
  const points = [];
  for (let i = 0; i < POINTS; i += pas) {
    const angle = (i / POINTS) * TOUR;
    points.push(`${(Math.cos(angle) * rayons[i] * echelle).toFixed(1)} ${(Math.sin(angle) * rayons[i] * echelle).toFixed(1)}`);
  }
  return `M${points.join("L")}Z`;
}

let depart = Array(POINTS).fill(40);
let arrivee = depart;
let actuel = depart;
let debut = 0;

function animer(temps) {
  const avance = immobile ? 1 : Math.max(0, Math.min(1, (temps - debut) / 700));
  const progres = 1 - (1 - avance) ** 4;
  actuel = depart.map((r, i) => r + (arrivee[i] - r) * progres);
  const vivant = immobile ? actuel : actuel.map((r, i) => r * (1 + 0.008 * Math.sin(temps / 1100 + (i / POINTS) * TOUR * 2)));
  const dessin = trace(vivant);
  for (const chemin of $$("#noyau .contour")) chemin.setAttribute("d", dessin);
  // Un noyau immobile n'a pas besoin d'être redessiné
  if (!immobile) requestAnimationFrame(animer);
}

function dessinerNoyau(c) {
  depart = actuel;
  arrivee = c.contour;
  debut = performance.now();
  const taille = trace(Array(POINTS).fill(reference.mean_radius.benin_median * ZOOM));
  for (const cercle of $$(".taille-benigne")) cercle.setAttribute("d", taille);
  const tirer = hasard(`${c.cas} grains`);
  const rayon = Math.min(...c.contour.map(Math.abs), 165) || 1;
  const texture = c.groupe === "verifier" ? 0 : c.mesures.mean_texture;
  $("#grains").replaceChildren(...Array.from({ length: Math.min(46, Math.round(texture * 1.4)) }, () => {
    const angle = tirer() * TOUR;
    const distance = Math.sqrt(tirer()) * rayon * 1.2;
    return creerSvg("circle", {
      cx: Math.cos(angle) * distance, cy: Math.sin(angle) * distance,
      r: 1.2 + tirer() * Math.min(40, texture) * 0.16, opacity: 0.15 + tirer() * 0.3,
    });
  }));
  if (immobile || !dessinerNoyau.lance) requestAnimationFrame(animer);
  dessinerNoyau.lance = true;
}

/* ---------- Liste des cas ---------- */

/** Affiche les cas : mesures à vérifier d'abord, puis du score le plus élevé au plus bas. */
function afficherListe(cas, choisir) {
  const verifier = (c) => c.groupe === "verifier";
  const tries = [...cas].sort((a, b) => verifier(b) - verifier(a) || b.score - a.score);
  $("#liste").replaceChildren(...tries.map((c) => {
    c.contour ??= contour(c);
    const icone = verifier(c)
      ? creer("span", { className: "signal", ariaHidden: "true" }, "!")
      : creerSvg("svg", { viewBox: "-17 -17 34 34", "aria-hidden": "true" }, creerSvg("path", { d: trace(c.contour, 0.125, 4) }));
    c.bouton = creer("button", { type: "button", className: c.groupe, title: `${c.nom} : ${GROUPES[c.groupe].nom}`, onclick: () => choisir(c) },
      icone, creer("span", { className: "nom" }, c.cas),
      creer("span", { className: "valeur" }, verifier(c) ? "À vérifier" : afficherScore(c),
        creer("span", { className: "cache" }, verifier(c) ? "" : `, ${GROUPES[c.groupe].nom}`)));
    return creer("li", {}, c.bouton);
  }));
}

function marquerChoisi(c) {
  $("#liste [aria-current]")?.removeAttribute("aria-current");
  c.bouton.setAttribute("aria-current", "true");
  const liste = $("#liste");
  const haut = c.bouton.offsetTop - liste.offsetTop;
  if (haut < liste.scrollTop || haut > liste.scrollTop + liste.clientHeight - 60) liste.scrollTop = haut - 120;
}

/** Sur téléphone, la fiche est au-dessus de la liste. */
function montrerFiche() {
  if (matchMedia("(max-width: 900px)").matches) $("#espace > main").scrollIntoView();
}

$("#liste")?.addEventListener("keydown", (evenement) => {
  const sens = { ArrowDown: 1, ArrowUp: -1 }[evenement.key];
  if (!sens) return;
  evenement.preventDefault();
  const boutons = $$("#liste li:not([hidden]) button");
  const suivant = boutons[boutons.indexOf(document.activeElement) + sens];
  suivant?.focus();
  suivant?.click();
});

/* ---------- Fiche d'un cas ---------- */

let casAffiche;
let forme = "worst";

/** 1 au-dessus de l'intervalle bénin, -1 en dessous, 0 dedans. */
function ecart(nomMesure, valeur) {
  const { benin_bas: bas, benin_haut: haut } = reference[nomMesure];
  return valeur > haut ? 1 : valeur < bas ? -1 : 0;
}
const fleche = (sens) => (sens > 0 ? "↑ " : sens < 0 ? "↓ " : "");

/** Les 5 premiers éléments, puis le nombre restant. */
function resumer(textes) {
  const suite = textes.length > 5 ? ` et ${textes.length - 5} autres` : "";
  return textes.slice(0, 5).join(", ") + suite;
}

/** Affiche un résultat du serveur. simulation : le noyau, tiré des moyennes, ne change pas. */
function afficherFiche(resultat, { nom, simulation = false }) {
  casAffiche = resultat;
  const fiable = resultat.groupe !== "verifier";
  const groupe = GROUPES[resultat.groupe];
  $(".haut").classList.remove(...Object.keys(GROUPES));
  $(".haut").classList.add(resultat.groupe);
  $("#numero").textContent = fiable ? `${nom}, score sur 100` : nom;
  $("#score").textContent = afficherScore(resultat);
  $("#groupe").textContent = groupe.nom;
  $("#explication").textContent = groupe.explication;
  for (const repere of $$(".axe u")) repere.style.left = `${resultat.score * 100}%`;

  const inconnues = Object.entries(reference)
    .filter(([m, { min, max }]) => resultat.mesures[m] < min || resultat.mesures[m] > max)
    .map(([, { nom: libelle }]) => libelle);
  $("#alerte").textContent = fiable && inconnues.length
    ? `Valeurs jamais vues par le modèle : ${resumer(inconnues)}. Le score est moins fiable.` : "";

  if (!simulation) dessinerNoyau(resultat);
  // Une mesure à corriger doit être visible tout de suite
  if (!fiable) forme = resultat.a_verifier[0].split("_")[0];
  afficherMesures();
}

function afficherMesures() {
  const valeurs = casAffiche.mesures;
  const lignes = $$("#lignes li");
  for (const onglet of $$("#formes button")) {
    const total = lignes.filter(({ dataset }) => {
      const m = `${onglet.dataset.forme}_${dataset.base}`;
      return ecart(m, valeurs[m]);
    }).length;
    $("span", onglet).textContent = total ? ` (${total})` : "";
    onglet.setAttribute("aria-pressed", onglet.dataset.forme === forme);
  }
  for (const ligne of lignes) {
    const m = `${forme}_${ligne.dataset.base}`;
    const { min, fin_echelle: fin, benin_bas: bas, benin_haut: haut } = reference[m];
    const position = (v) => Math.max(0, Math.min(100, ((v - min) / (fin - min)) * 100));
    const sens = ecart(m, valeurs[m]);
    ligne.className = sens ? "hors" : "";
    ligne.title = `90 % des tumeurs bénignes : ${mesure(bas)} à ${mesure(haut)}`;
    $("b", ligne).textContent = fleche(sens) + mesure(valeurs[m]);
    Object.assign($(".piste i", ligne).style, { left: `${position(bas)}%`, width: `${position(haut) - position(bas)}%` });
    $(".piste u", ligne).style.left = `${position(valeurs[m])}%`;
  }
}

for (const onglet of $$("#formes button")) {
  onglet.addEventListener("click", () => {
    forme = onglet.dataset.forme;
    if (casAffiche) afficherMesures();
  });
}
