// Commun aux pages : thème, appels au serveur et fiche d'un cas

const $ = (selecteur, parent = document) => parent.querySelector(selecteur);
const $$ = (selecteur, parent = document) => [...parent.querySelectorAll(selecteur)];

const nombre = (valeur, options) => valeur.toLocaleString("fr-FR", options);
const mesure = (valeur) => nombre(valeur, { minimumSignificantDigits: 3, maximumSignificantDigits: 3 });

const GROUPES = {
  verifier: { nom: "Mesures à vérifier", explication: "Au moins une mesure semble mal saisie. Le score n'est pas affiché, car il n'aurait pas de sens." },
  eleve: { nom: "Score élevé", explication: "Ce cas ressemble aux tumeurs malignes connues." },
  revoir: { nom: "À revoir", explication: "Le modèle ne tranche pas : ce cas demande une attention particulière." },
  bas: { nom: "Score bas", explication: "Ce cas ressemble aux tumeurs bénignes connues. Un score bas n'exclut pas un cancer." },
};

/** Crée un élément ; les textes venant d'un fichier ne sont jamais lus comme du HTML. */
function creer(balise, proprietes = {}, ...enfants) {
  const element = Object.assign(document.createElement(balise), proprietes);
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

/* ---------- Thème ---------- */

const racine = document.documentElement;
$("#theme").hidden = false;
$("#theme").addEventListener("click", () => {
  const sombre = racine.dataset.theme
    ? racine.dataset.theme === "dark"
    : matchMedia("(prefers-color-scheme: dark)").matches;
  racine.dataset.theme = sombre ? "light" : "dark";
  try { localStorage.setItem("theme", racine.dataset.theme); } catch { /* navigation privée */ }
});

/* ---------- Liste des cas ---------- */

/** Affiche les cas par groupe, du score le plus élevé au plus bas. */
function afficherListe(cas, choisir) {
  $("#groupes").replaceChildren(...Object.entries(GROUPES).flatMap(([groupe, { nom }]) => {
    const membres = cas.filter((c) => c.groupe === groupe).sort((a, b) => b.score - a.score);
    if (!membres.length) return [];
    return creer("section", { className: groupe },
      creer("h2", {}, creer("span", { className: "pastille" }), `${nom} (${membres.length})`),
      creer("ul", {}, ...membres.map((c) => {
        const bouton = creer("button", { type: "button", onclick: () => choisir(c) },
          creer("strong", {}, c.nom), creer("span", {}, afficherScore(c)));
        c.bouton = bouton;
        return creer("li", {}, bouton);
      })));
  }));
}

function marquerChoisi(cas) {
  $("#groupes [aria-current]")?.removeAttribute("aria-current");
  cas.bouton.setAttribute("aria-current", "true");
}

/* ---------- Fiche d'un cas ---------- */

let reference; // valeurs des tumeurs d'entraînement, par mesure
let casAffiche;

async function chargerReference() {
  reference ??= await appeler("/api/reference");
}

/** Affiche un résultat du serveur. garderMesure : ne pas changer le graphique choisi. */
function afficherFiche(resultat, { nom, explication, garderMesure = false }) {
  casAffiche = resultat;
  const fiche = $("#fiche");
  const groupe = GROUPES[resultat.groupe];
  const score = afficherScore(resultat);

  fiche.classList.remove(...Object.keys(GROUPES));
  fiche.classList.add(resultat.groupe);
  const fiable = resultat.groupe !== "verifier";
  $(".influences").hidden = !fiable;
  $(".jauge .valeur").style.setProperty("--p", fiable ? resultat.score * 100 : 0);
  $(".jauge svg").setAttribute("aria-label", fiable ? `Score du modèle : ${score} sur 100` : "Score non affiché");
  $(".score").textContent = score;
  $(".numero").textContent = nom;
  $(".nom-groupe").textContent = groupe.nom;
  $(".explication").textContent = explication ?? groupe.explication;

  const maximum = Math.abs(resultat.influences[0].effet) || 1;
  $(".influences ul").replaceChildren(...resultat.influences.map((i) => {
    const sens = i.effet > 0 ? "malin" : "benin";
    const barre = creer("span", { className: "barre-effet" });
    barre.style.setProperty("--l", `${(Math.abs(i.effet) / maximum) * 50}%`);
    const valeur = nombre(i.effet, { signDisplay: "always", minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return creer("li", { className: sens },
      creer("span", {}, i.nom),
      creer("span", { className: "piste" }, barre),
      creer("span", { className: "effet" }, valeur,
        creer("span", { className: "cache" }, i.effet > 0 ? " vers malin" : " vers bénin")));
  }));

  const choix = $(".position select");
  if (!choix.options.length) {
    choix.append(...Object.entries(reference).map(([m, { nom: libelle }]) => new Option(libelle, m)));
    choix.addEventListener("change", afficherPosition);
  }
  if (!garderMesure) choix.value = resultat.a_verifier[0] ?? resultat.influences[0].mesure;
  afficherPosition();

  const inconnues = Object.entries(reference).filter(([m, { benin, malin }]) => {
    const connues = [...benin, ...malin];
    return resultat.mesures[m] < Math.min(...connues) || resultat.mesures[m] > Math.max(...connues);
  }).map(([, { nom: libelle }]) => libelle);
  const suspectes = resultat.a_verifier.map((m) => `${reference[m].nom} : ${mesure(resultat.mesures[m])}`);
  if (!fiable) $(".alerte").textContent = `À corriger : ${resumer(suspectes)}.`;
  else if (inconnues.length) $(".alerte").textContent = `Valeurs jamais vues par le modèle : ${resumer(inconnues)}. Le score est moins fiable.`;
  else $(".alerte").textContent = "";
}

/** Les 5 premiers éléments, puis le nombre restant. */
function resumer(textes) {
  const suite = textes.length > 5 ? ` et ${textes.length - 5} autres` : "";
  return textes.slice(0, 5).join(", ") + suite;
}

const TRANCHES = 24;

function afficherPosition() {
  const choisie = $(".position select").value;
  const { nom, benin, malin } = reference[choisie];
  const valeur = casAffiche.mesures[choisie];
  const min = Math.min(...benin, ...malin);
  const max = Math.max(...benin, ...malin);
  const largeur = (max - min) / TRANCHES;

  const parts = (valeurs) => {
    const tranches = Array(TRANCHES).fill(0);
    for (const v of valeurs) tranches[Math.min(TRANCHES - 1, Math.floor((v - min) / largeur))] += 1;
    return tranches.map((n) => n / valeurs.length);
  };
  const groupes = { malin: parts(malin), benin: parts(benin) };
  const plusHaute = Math.max(...groupes.malin, ...groupes.benin);
  // Arrondi vers le bas : 100 % seulement si toutes les tumeurs sont en dessous
  const dessous = (valeurs) => `${Math.floor((valeurs.filter((v) => v < valeur).length / valeurs.length) * 100)} %`;

  for (const [groupe, titre, total] of [["malin", "Malignes", malin.length], ["benin", "Bénignes", benin.length]]) {
    const repere = creer("span", { className: "repere" });
    repere.style.left = `${Math.min(1, Math.max(0, (valeur - min) / (max - min))) * 100}%`;
    const histo = $(`.position .${groupe}`);
    histo.setAttribute("aria-label", `Répartition des ${total} tumeurs ${titre.toLowerCase()} connues`);
    histo.replaceChildren(
      creer("span", { className: "titre" }, `${titre} (${total})`),
      ...groupes[groupe].map((part, i) => {
        const barre = creer("b");
        barre.style.height = `${(part / plusHaute) * 100}%`;
        const bornes = `De ${mesure(min + i * largeur)} à ${mesure(min + (i + 1) * largeur)}`;
        return creer("i", { title: `${bornes} : ${nombre(part, { style: "percent" })} des ${titre.toLowerCase()}` }, barre);
      }),
      repere);
  }
  $(".echelle").replaceChildren(creer("span", {}, mesure(min)), creer("span", {}, mesure(max)));
  $(".phrase").replaceChildren(
    creer("strong", {}, `${nom} : ${mesure(valeur)}.`),
    ` C'est plus que ${dessous(benin)} des tumeurs bénignes et ${dessous(malin)} des tumeurs malignes connues.`);
}
