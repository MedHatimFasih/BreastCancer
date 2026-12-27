// Page Analyse : import ou saisie, liste des cas, conclusion, compte rendu et export

let cas = [];
let choisi;
const depot = $("#depot");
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
  $("#origine").textContent = `${new Date().toLocaleDateString("fr-FR")}, ${c.origine}`;
}

/** Affiche la liste après un import ou une saisie, puis ouvre un cas. */
function montrer(liste, premier, resume) {
  cas = liste;
  $("#resume").textContent = resume;
  $("#recherche").value = "";
  $("#aucun").textContent = "";
  afficherListe(cas, ouvrir);
  for (const c of cas) marquerConclu(c);
  $("#espace").hidden = false;
  document.body.classList.add("importe");
  choisir(premier);
}

const marquerConclu = (c) => c.bouton.classList.toggle("conclu", Boolean(c.conclusion.trim()));

function ouvrir(c) {
  choisir(c);
  // Sur téléphone, la fiche est sous la liste
  if (matchMedia("(max-width: 60rem)").matches) $("#fiche").scrollIntoView();
}

async function importer(fichier) {
  if (travailPresent() && !confirm("Vos conclusions et les cas saisis ou corrigés à la main seront effacés. Importer un autre fichier ?")) return;
  $("#erreur").textContent = "";
  try {
    if (fichier.size > 1024 * 1024) throw new Error("Fichier trop grand : 1 Mo maximum.");
    const corps = new FormData();
    corps.append("fichier", fichier);
    const [resultats] = await Promise.all([
      appeler("/api/predire-csv", { method: "POST", body: corps }),
      chargerReference(),
    ]);
    const liste = resultats.map((r) => nouveauCas(r, `fichier ${fichier.name}`, false));
    const premier = liste.find((c) => c.groupe === "verifier") ?? liste.reduce((a, b) => (b.score > a.score ? b : a));
    montrer(liste, premier, `${fichier.name} : ${liste.length} cas`);
  } catch (erreur) {
    // Les cas déjà affichés restent : seul le nouveau fichier est refusé
    $("#erreur").textContent = `${fichier.name} : ${erreur.message}`;
  }
}

conclusion.addEventListener("input", () => {
  choisi.conclusion = conclusion.value;
  marquerConclu(choisi);
});

$("#imprimer").addEventListener("click", () => print());

// Une zone de texte serait coupée sur le papier : on imprime une copie du texte
const titre = document.title;
addEventListener("beforeprint", () => {
  if (!choisi) return;
  $("#conclusion-papier").textContent = choisi.conclusion.trim() || "Aucune conclusion saisie.";
  document.title = `Compte rendu ${choisi.nom}`;
});
addEventListener("afterprint", () => { document.title = titre; });

addEventListener("beforeunload", (evenement) => {
  if (travailPresent()) evenement.preventDefault();
});

/* ---------- Saisie à la main ---------- */

const saisie = $("#saisie");
const formulaire = $("form", saisie);
const CORRIGE = ", mesures corrigées à la main"; // visible sur le compte rendu

let corrige; // cas dont on corrige les mesures, sinon nouvelle saisie

/** Ouvre le formulaire, vide ou rempli avec les mesures du cas à corriger. */
function ouvrirSaisie(c) {
  // Une nouvelle saisie annulée garde ses valeurs ; une correction ne doit pas s'y mélanger
  if (c || corrige) formulaire.reset();
  corrige = c;
  $("#titre-saisie").textContent = c ? "Corriger les mesures" : "Saisir un cas";
  $("#erreur-saisie").textContent = "";
  formulaire.elements.cas.readOnly = Boolean(c);
  if (c) {
    formulaire.elements.cas.value = c.cas;
    for (const [m, v] of Object.entries(c.mesures)) formulaire.elements[m].value = String(v).replace(".", ",");
  }
  saisie.showModal();
  if (c) formulaire.elements[c.a_verifier[0] ?? "mean_radius"].focus();
}

$("#saisir").addEventListener("click", () => ouvrirSaisie());
$("#corriger").addEventListener("click", () => ouvrirSaisie(choisi));
$("#annuler").addEventListener("click", () => saisie.close());

formulaire.addEventListener("submit", async (evenement) => {
  evenement.preventDefault();
  const { cas: numero, ...textes } = Object.fromEntries(new FormData(formulaire));
  const mesures = Object.fromEntries(Object.entries(textes).map(([m, v]) => [m, Number(v.replace(",", "."))]));
  $("#erreur-saisie").textContent = "";
  $("[type=submit]", formulaire).disabled = true; // évite un double envoi
  try {
    if (!corrige && cas.some((c) => c.cas === numero.trim())) throw new Error(`Le cas ${numero.trim()} est déjà dans la liste.`);
    const [resultat] = await Promise.all([
      appeler("/api/predire", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cas: numero, ...mesures }),
      }),
      chargerReference(),
    ]);
    const nouveau = nouveauCas(resultat, corrige ? `${corrige.origine.replace(CORRIGE, "")}${CORRIGE}` : "saisie à la main", true);
    if (corrige) nouveau.conclusion = corrige.conclusion;
    const liste = corrige ? cas.map((c) => (c === corrige ? nouveau : c)) : [...cas, nouveau];
    montrer(liste, nouveau, `${liste.length} cas`);
    $("#erreur").textContent = "";
    formulaire.reset();
    saisie.close();
  } catch (erreur) {
    $("#erreur-saisie").textContent = erreur.message;
  } finally {
    $("[type=submit]", formulaire).disabled = false;
  }
});

/* ---------- Recherche et export ---------- */

$("#recherche").addEventListener("input", (evenement) => {
  const texte = evenement.target.value.trim().toLowerCase();
  for (const c of cas) c.bouton.parentElement.hidden = !c.cas.toLowerCase().includes(texte);
  for (const section of $$("#groupes section")) section.hidden = !$("li:not([hidden])", section);
  $("#aucun").textContent = $("#groupes li:not([hidden])") ? "" : "Aucun cas avec ce numéro.";
});

/** Prépare une case du CSV. L'apostrophe empêche Excel d'exécuter un texte comme une formule. */
function caseCsv(texte) {
  const sur = /^[=+\-@\t\r]/.test(texte) ? `'${texte}` : texte;
  return `"${sur.replaceAll('"', '""')}"`;
}

$("#exporter").addEventListener("click", () => {
  const lignes = [["Cas", "Groupe", "Score sur 100", "Conclusion du médecin"]];
  for (const c of cas) {
    const score = c.groupe === "verifier" ? "" : (c.score * 100).toFixed(1).replace(".", ",");
    lignes.push([c.cas, GROUPES[c.groupe].nom, score, c.conclusion.trim()]);
  }
  // Format d'Excel en français ; le premier caractère lui indique l'UTF-8
  const csv = `\ufeff${lignes.map((l) => l.map(caseCsv).join(";")).join("\r\n")}\r\n`;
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

for (const type of ["dragover", "dragleave", "drop"]) {
  depot.addEventListener(type, (evenement) => {
    evenement.preventDefault();
    depot.classList.toggle("survol", type === "dragover");
  });
}
depot.addEventListener("drop", (evenement) => {
  const [fichier] = evenement.dataTransfer.files;
  if (fichier) importer(fichier);
});
