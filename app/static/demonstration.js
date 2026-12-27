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
  if (groupe === "revoir") return `Vrai diagnostic : ${vrai}. Le modèle hésite et le signale.`;
  const juste = (groupe === "eleve") === (vrai === "Malin");
  if (juste) return `Vrai diagnostic : ${vrai}. Le score va dans le bon sens.`;
  return `Vrai diagnostic : ${vrai}. Le modèle se trompe${vrai === "Malin" ? " : ce cancer reçoit un score bas" : ""}.`;
}

function afficher(resultat, options) {
  afficherFiche(resultat, options);
  $("#direct").className = resultat.groupe;
  $("#direct strong").textContent = `${GROUPES[resultat.groupe].nom} : ${afficherScore(resultat.score)}`;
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
  afficher(t, { nom: t.nom, explication: bilan(t) });
}

simulation.addEventListener("input", async (evenement) => {
  afficherValeur(evenement.target);
  requete?.abort();
  requete = new AbortController();
  const modifiees = Object.fromEntries(curseurs.map((c) => [c.name, Number(c.value)]));
  try {
    const resultat = await predire({ ...tumeur.mesures, ...modifiees }, requete.signal);
    $("#erreur").textContent = "";
    afficher(resultat, {
      nom: "Simulation",
      explication: `À partir de la ${tumeur.nom.toLowerCase()} : il n'y a pas de vrai diagnostic.`,
      garderMesure: true,
    });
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
      ...e, ...await predire(e.mesures), nom: `Tumeur ${e.id}`,
    })));
    afficherListe(tumeurs, choisir);
    $("#espace").hidden = false;
    choisir(tumeurs[0]);
  } catch (erreur) {
    $("#erreur").textContent = erreur.message;
  }
})();
