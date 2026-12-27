// Page Analyse : import d'un CSV, liste des cas, conclusion et compte rendu

let cas = [];
let choisi;
const depot = $("#depot");
const conclusion = $("#conclusion");
const conclusionsPresentes = () => cas.some((c) => c.conclusion.trim());

function choisir(c) {
  choisi = c;
  marquerChoisi(c);
  afficherFiche(c, { nom: c.nom });
  conclusion.value = c.conclusion;
}

function ouvrir(c) {
  choisir(c);
  // Sur téléphone, la fiche est sous la liste
  if (matchMedia("(max-width: 60rem)").matches) $("#fiche").scrollIntoView();
}

async function importer(fichier) {
  if (conclusionsPresentes() && !confirm("Vos conclusions seront effacées. Importer un autre fichier ?")) return;
  $("#erreur").textContent = "";
  try {
    if (fichier.size > 1024 * 1024) throw new Error("Fichier trop grand : 1 Mo maximum.");
    const corps = new FormData();
    corps.append("fichier", fichier);
    const [resultats] = await Promise.all([
      appeler("/api/predire-csv", { method: "POST", body: corps }),
      chargerReference(),
    ]);
    cas = resultats.map((r) => ({ ...r, nom: `Cas ${r.cas}`, conclusion: "" }));
    $("#resume").textContent = `${fichier.name} : ${cas.length} cas`;
    $("#origine").textContent = `${new Date().toLocaleDateString("fr-FR")}, fichier ${fichier.name}`;
    afficherListe(cas, ouvrir);
    $("#espace").hidden = false;
    document.body.classList.add("importe");
    choisir(cas.reduce((a, b) => (b.score > a.score ? b : a)));
  } catch (erreur) {
    // Les cas déjà affichés restent : seul le nouveau fichier est refusé
    $("#erreur").textContent = `${fichier.name} : ${erreur.message}`;
  }
}

conclusion.addEventListener("input", () => {
  choisi.conclusion = conclusion.value;
  choisi.bouton.classList.toggle("conclu", Boolean(conclusion.value.trim()));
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
  if (conclusionsPresentes()) evenement.preventDefault();
});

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
