// Page Démonstration : 6 tumeurs au diagnostic connu et simulation

const simulation = $("#simulation");
const curseurs = $$("input", simulation);
let tumeur;
let requete; // demande en cours, annulée si une nouvelle arrive

const predire = (mesures, signal) => appeler("/api/predire", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(mesures),
  signal,
});

function bilan({ vrai_diagnostic: vrai, groupe }) {
  if (groupe === "revoir") return " Le modèle hésite et demande de revoir ce cas.";
  if ((groupe === "eleve") === (vrai === "Malin")) return " Le score va dans le bon sens.";
  return ` Le modèle se trompe${vrai === "Malin" ? " : ce cancer a reçu un score bas" : ""}.`;
}

const afficherValeur = (curseur) => {
  curseur.previousElementSibling.textContent = mesure(Number(curseur.value));
};

function choisir(t) {
  requete?.abort();
  $("#erreur").textContent = "";
  tumeur = t;
  marquerChoisi(t);
  for (const curseur of curseurs) {
    curseur.value = t.mesures[curseur.name];
    afficherValeur(curseur);
  }
  afficherFiche(t, { nom: t.nom });
  $("#diagnostic").replaceChildren(creer("strong", {}, `${t.vrai_diagnostic}.`), bilan(t));
}

simulation.addEventListener("input", async (evenement) => {
  afficherValeur(evenement.target);
  requete?.abort();
  requete = new AbortController();
  const modifiees = Object.fromEntries(curseurs.map((c) => [c.name, Number(c.value)]));
  try {
    const resultat = await predire({ ...tumeur.mesures, ...modifiees }, requete.signal);
    $("#erreur").textContent = "";
    forme = "worst"; // les curseurs changent les valeurs extrêmes
    afficherFiche(resultat, { nom: `Simulation à partir de la ${tumeur.nom.toLowerCase()}`, simulation: true });
    $("#diagnostic").textContent = "Une tumeur simulée n'a pas de vrai diagnostic.";
  } catch (erreur) {
    if (erreur.name !== "AbortError") $("#erreur").textContent = erreur.message;
  }
});

simulation.addEventListener("reset", (evenement) => {
  evenement.preventDefault();
  choisir(tumeur);
});

simulation.addEventListener("submit", (evenement) => evenement.preventDefault());

(async () => {
  try {
    const [exemples] = await Promise.all([appeler("/api/exemples"), chargerReference()]);
    const tumeurs = await Promise.all(exemples.map(async (e) => ({
      ...e, ...await predire(e.mesures), cas: `Tumeur ${e.id}`, nom: `Tumeur ${e.id}`,
    })));
    afficherListe(tumeurs, (t) => { choisir(t); montrerFiche(); });
    choisir(tumeurs[0]);
    simulation.inert = false; // bloquée tant qu'aucune tumeur n'est chargée
  } catch (erreur) {
    $("#erreur").textContent = erreur.message;
  }
})();
