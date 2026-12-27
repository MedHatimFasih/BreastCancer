// Page Analyse : import ou saisie, liste des cas, conclusion, compte rendu et export

let cas = [];
let choisi;
const conclusion = $("#conclusion");
const travailPresent = () => cas.some((c) => c.conclusion.trim() || c.saisi);
const nouveauCas = (resultat, origine, saisi) => ({
  ...resultat, nom: `Cas ${resultat.cas}`, conclusion: "", origine, saisi,
});

function choisir(c) {
  choisi = c;
  marquerChoisi(c);
  afficherFiche(c, { nom: c.nom });
  conclusion.value = c.conclusion;

  const fiable = c.groupe !== "verifier";
  $("#titre-details").textContent = fiable ? "Ce qui pèse le plus" : "À corriger";
  $("#details").replaceChildren(...(fiable
    ? c.influences.map((i) => ligneDetail(i.nom, effet(i.effet), i.effet > 0 ? "Vers malin" : "Vers bénin", i.effet > 0))
    : c.a_verifier.slice(0, 5).map((m) => ligneDetail(reference[m].nom, mesure(c.mesures[m]),
      `Valeurs connues : ${mesure(reference[m].min)} à ${mesure(reference[m].max)}`, true))));
  if (c.a_verifier.length > 5) $("#details").append(creer("li", { className: "note" }, `et ${c.a_verifier.length - 5} autres mesures`));
  // Un cas mal saisi se corrige : il n'a pas de compte rendu
  $("#imprimer").hidden = !fiable;
  $("#corriger").classList.toggle("bouton", !fiable);
}

const ligneDetail = (nom, valeur, precision, signal) => creer("li", { className: signal ? "malin" : "" },
  creer("span", {}, nom), creer("b", {}, valeur), creer("span", { className: "note" }, precision));

function signalerImport(texte) {
  for (const zone of $$(".erreur-import")) zone.textContent = texte;
}

/** Affiche la liste après un import ou une saisie, puis ouvre un cas. */
function montrer(liste, premier, resume) {
  cas = liste;
  $("#resume").textContent = resume;
  $("#recherche").value = "";
  $("#aucun").textContent = "";
  afficherListe(cas, ouvrir);
  for (const c of cas) marquerConclu(c);
  $("#ouverture").hidden = true;
  $("#espace").hidden = false;
  document.body.classList.add("importe");
  choisir(premier);
  if (!enregistrer()) $("#resume").textContent += ". Trop de cas pour être gardés : ils seront perdus si vous quittez cette page.";
}

/* ---------- Cas gardés jusqu'à la fermeture de l'onglet ---------- */

const CLE = "cas";
let garde = false; // les cas affichés sont-ils dans sessionStorage ?

/** Garde les cas pour les retrouver après un changement de page. Renvoie false s'ils ne tiennent pas. */
function enregistrer() {
  try {
    sessionStorage.removeItem(CLE); // en cas d'échec, ne pas laisser d'anciens cas
    garde = false;
    const contenu = { cas, choisi: cas.indexOf(choisi), resume: $("#resume").textContent };
    // Le bouton et le dessin sont recréés à l'affichage
    sessionStorage.setItem(CLE, JSON.stringify(contenu, (cle, v) => (["bouton", "contour"].includes(cle) ? undefined : v)));
    garde = true;
  } catch { /* espace plein ou interdit par le navigateur */ }
  return garde;
}

function restaurer() {
  const contenu = JSON.parse(sessionStorage.getItem(CLE));
  if (contenu) montrer(contenu.cas, contenu.cas[contenu.choisi], contenu.resume);
}

function effacer() {
  cas = [];
  location.reload();
  sessionStorage.removeItem(CLE);
}

$("#effacer").addEventListener("click", () => {
  if (confirm("Effacer tous les cas et leurs conclusions ?")) effacer();
});

// Une page quittée avant d'avoir retrouvé ses cas ne doit pas effacer ceux qui sont gardés
addEventListener("pagehide", () => { if (cas.length) enregistrer(); });

// Le bouton Retour peut réafficher une ancienne version de cette page
addEventListener("pageshow", (evenement) => {
  if (!evenement.persisted) return;
  if (sessionStorage.getItem(CLE)) restaurer();
  else if (garde) effacer(); // effacés entre-temps
});

const marquerConclu = (c) => c.bouton.classList.toggle("conclu", Boolean(c.conclusion.trim()));

function ouvrir(c) {
  choisir(c);
  montrerFiche();
}

/** Affiche un message d'attente et bloque la page : une conclusion écrite pendant l'import serait perdue. */
function attendre(texte) {
  $("#attente").textContent = texte;
  for (const zone of ["#ouverture", "#espace"]) $(zone).inert = Boolean(texte);
}

async function importer(fichier) {
  if ($("#attente").textContent) return; // un import est déjà en cours
  if (travailPresent() && !confirm("Vos conclusions et les cas saisis ou corrigés à la main seront effacés. Importer un autre fichier ?")) return;
  signalerImport("");
  const bouton = document.activeElement; // bloquer la page lui fait perdre le focus
  try {
    if (fichier.size > 1024 * 1024) throw new Error("Fichier trop grand : 1 Mo maximum.");
    attendre(`Analyse de ${fichier.name} en cours…`);
    const corps = new FormData();
    corps.append("fichier", fichier);
    const [resultats] = await Promise.all([
      appeler("/api/predire-csv", { method: "POST", body: corps, signal: AbortSignal.timeout(60000) }),
      chargerReference(),
    ]);
    const liste = resultats.map((r) => nouveauCas(r, `fichier ${fichier.name}`, false));
    const premier = liste.find((c) => c.groupe === "verifier") ?? liste.reduce((a, b) => (b.score > a.score ? b : a));
    montrer(liste, premier, `${fichier.name} : ${liste.length} cas`);
  } catch (erreur) {
    // Les cas déjà affichés restent : seul le nouveau fichier est refusé
    signalerImport(`${fichier.name} : ${erreur.message}`);
  } finally {
    attendre("");
    bouton.focus();
  }
}

conclusion.addEventListener("input", () => {
  choisi.conclusion = conclusion.value;
  marquerConclu(choisi);
});

$("#imprimer").addEventListener("click", () => print());

/** Remplit la feuille A4 avec le cas ouvert, juste avant l'impression. */
function remplirPapier(c) {
  const ecrire = (id, texte) => { $(`#papier-${id}`).textContent = texte; };
  const fiable = c.groupe !== "verifier";
  ecrire("origine", `${c.nom}, ${c.origine}, ${new Date().toLocaleDateString("fr-FR")}`);
  ecrire("score", afficherScore(c));
  ecrire("groupe", GROUPES[c.groupe].nom);
  ecrire("explication", [GROUPES[c.groupe].explication, $("#alerte").textContent].join(" ").trim());
  $("#papier .resultat").className = `resultat ${c.groupe}`;
  $("#papier-noyau").setAttribute("d", trace(c.contour));

  const formes = $$("#formes button").map((b) => [b.dataset.forme, b.firstChild.textContent]);
  $("#papier-mesures").replaceChildren(
    creer("thead", {}, creer("tr", {}, creer("th", {}, "Mesure"), ...formes.map(([, nom]) => creer("th", {}, nom)))),
    creer("tbody", {}, ...$$("#lignes li").map((ligne) => creer("tr", {}, creer("th", {}, $("span", ligne).textContent),
      ...formes.map(([f]) => {
        const m = `${f}_${ligne.dataset.base}`;
        const sens = ecart(m, c.mesures[m]);
        return creer("td", { className: sens ? "hors" : "" }, fleche(sens) + mesure(c.mesures[m]));
      })))));

  ecrire("titre-details", fiable ? "Ce qui pèse le plus dans le score" : "Mesures à corriger");
  ecrire("details", fiable
    ? `${c.influences.map((i) => `${i.nom} ${effet(i.effet)}`).join(" ; ")}. Un signe + va vers malin, un signe - vers bénin.`
    : resumer(c.a_verifier.map((m) => `${reference[m].nom} : ${mesure(c.mesures[m])}`)));
  ecrire("conclusion", c.conclusion.trim() || "Aucune conclusion saisie.");
}

const titre = document.title;
addEventListener("beforeprint", () => {
  if (!choisi) return;
  remplirPapier(choisi);
  document.title = `Compte rendu ${choisi.nom}`;
});
addEventListener("afterprint", () => { document.title = titre; });

// Changer de page dans l'application garde les cas ; fermer l'onglet les efface
let interne = false;
for (const lien of $$(".navigation a")) {
  lien.addEventListener("click", (e) => { interne = !(e.ctrlKey || e.metaKey || e.shiftKey); });
}
addEventListener("beforeunload", (evenement) => {
  const resteIci = interne;
  interne = false;
  if (travailPresent() && !(resteIci && enregistrer())) evenement.preventDefault();
});

/* ---------- Saisie à la main ---------- */

const saisie = $("#saisie");
const formulaire = $("form", saisie);
const CORRIGE = ", mesures corrigées à la main"; // visible sur le compte rendu

let envoi; // demande en cours, annulée si le formulaire est fermé
let corrige; // cas dont on corrige les mesures, sinon nouvelle saisie

/** Ouvre le formulaire, vide ou rempli avec les mesures du cas à corriger. */
function ouvrirSaisie(c) {
  envoi?.abort();
  // Une nouvelle saisie annulée garde ses valeurs ; une correction ne doit pas s'y mélanger
  if (c || corrige) formulaire.reset();
  corrige = c;
  $("#titre-saisie").textContent = c ? "Corriger les mesures" : "Nouveau cas";
  $("#erreur-saisie").textContent = "";
  for (const champ of $$(".champ input", formulaire)) champ.setAttribute("aria-invalid", Boolean(c?.a_verifier.includes(champ.name)));
  formulaire.elements.cas.readOnly = Boolean(c);
  if (c) {
    formulaire.elements.cas.value = c.cas;
    for (const [m, v] of Object.entries(c.mesures)) formulaire.elements[m].value = v.toLocaleString("fr-FR", { useGrouping: false, maximumFractionDigits: 20 });
  }
  saisie.showModal();
  if (c) formulaire.elements[c.a_verifier[0] ?? "mean_radius"].focus();
}

for (const bouton of $$(".saisir")) bouton.addEventListener("click", () => ouvrirSaisie());
$("#corriger").addEventListener("click", () => ouvrirSaisie(choisi));
$("#annuler").addEventListener("click", () => saisie.close());
// « close » arrive en retard : ne pas annuler la demande d'un formulaire déjà rouvert
saisie.addEventListener("close", () => { if (!saisie.open) envoi?.abort(); });

formulaire.addEventListener("submit", async (evenement) => {
  evenement.preventDefault();
  const { cas: numero, ...textes } = Object.fromEntries(new FormData(formulaire));
  const mesures = Object.fromEntries(Object.entries(textes).map(([m, v]) => [m, Number(v.replace(",", "."))]));
  $("#erreur-saisie").textContent = "";
  envoi = new AbortController();
  const { signal } = envoi;
  $("[type=submit]", formulaire).disabled = true; // évite un double envoi
  try {
    if (!corrige && cas.some((c) => c.cas === numero.trim())) throw new Error(`Le cas ${numero.trim()} est déjà dans la liste.`);
    const [resultat] = await Promise.all([
      appeler("/api/predire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cas: numero, ...mesures }),
        signal,
      }),
      chargerReference(),
    ]);
    signal.throwIfAborted();
    const nouveau = nouveauCas(resultat, corrige ? `${corrige.origine.replace(CORRIGE, "")}${CORRIGE}` : "saisie à la main", true);
    if (corrige) nouveau.conclusion = corrige.conclusion;
    const liste = corrige ? cas.map((c) => (c === corrige ? nouveau : c)) : [...cas, nouveau];
    montrer(liste, nouveau, `${liste.length} cas`);
    signalerImport("");
    formulaire.reset();
    saisie.close();
  } catch (erreur) {
    if (!signal.aborted) $("#erreur-saisie").textContent = erreur.message;
  } finally {
    $("[type=submit]", formulaire).disabled = false;
  }
});

/* ---------- Recherche et export ---------- */

$("#recherche").addEventListener("input", (evenement) => {
  const texte = evenement.target.value.trim().toLowerCase();
  for (const c of cas) c.bouton.parentElement.hidden = !c.cas.toLowerCase().includes(texte);
  $("#aucun").textContent = $("#liste li:not([hidden])") ? "" : "Aucun cas avec ce numéro.";
});

/** Prépare une case du CSV. L'apostrophe empêche Excel d'exécuter un texte comme une formule. */
function caseCsv(texte) {
  const sur = /^[=+\-@\t\r]/.test(texte) ? `'${texte}` : texte;
  return `"${sur.replaceAll('"', '""')}"`;
}

$("#exporter").addEventListener("click", (evenement) => {
  const { decimale } = evenement.currentTarget.dataset; // celle de l'ordinateur, comme Excel
  const lignes = [["Cas", "Groupe", "Score sur 100", "Conclusion du médecin"]];
  for (const c of cas) {
    const score = c.groupe === "verifier" ? "" : afficherScore(c).replace(",", decimale);
    lignes.push([c.cas, GROUPES[c.groupe].nom, score, c.conclusion.trim()]);
  }
  // Le premier caractère indique l'UTF-8 à Excel
  const csv = `\ufeff${lignes.map((l) => l.map(caseCsv).join(decimale === "," ? ";" : ",")).join("\r\n")}\r\n`;
  const adresse = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  creer("a", { href: adresse, download: `resultats-${new Date().toLocaleDateString("sv-SE")}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(adresse), 1000);
});

/* ---------- Choix du fichier ---------- */

$("#fichier").addEventListener("change", (evenement) => {
  const [fichier] = evenement.target.files;
  if (fichier) importer(fichier);
  evenement.target.value = ""; // permet de renvoyer le même fichier après correction
});

for (const bouton of $$(".importer")) bouton.addEventListener("click", () => $("#fichier").click());

// Un fichier peut être déposé n'importe où dans la page
for (const type of ["dragover", "dragleave", "drop"]) {
  document.addEventListener(type, (evenement) => {
    evenement.preventDefault();
    document.body.classList.toggle("survol", type === "dragover");
  });
}
document.addEventListener("drop", (evenement) => {
  const [fichier] = evenement.dataTransfer.files;
  if (fichier && !saisie.open) importer(fichier);
});

/* ---------- Ouverture ---------- */

(async () => {
  try {
    await chargerReference();
    for (const champ of $$(".champ", formulaire)) {
      const { min, max } = reference[$("input", champ).name];
      $("small", champ).textContent = `${mesure(min)} à ${mesure(max)}`;
    }
    const typique = Object.fromEntries(Object.entries(reference).map(([m, r]) => [m, r.benin_median]));
    $("#petit-noyau").setAttribute("d", trace(contour({ cas: "ouverture", groupe: "bas", mesures: typique }), 0.75));
    restaurer();
  } catch (erreur) {
    signalerImport(erreur.message);
  }
})();
