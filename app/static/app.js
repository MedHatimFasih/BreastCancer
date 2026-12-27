const $ = (selecteur, parent = document) => parent.querySelector(selecteur);
const $$ = (selecteur, parent = document) => [...parent.querySelectorAll(selecteur)];

const nombre = (valeur, options) => valeur.toLocaleString("fr-FR", options);
const classe = (malin) => (malin ? "malin" : "benin");

function pourcentage(probabilite) {
  const p = probabilite * 100;
  // Une probabilité arrondie à 0 ou 100 % n'est jamais une certitude
  if (p > 99.9) return "> 99,9 %";
  if (p < 0.1) return "< 0,1 %";
  return `${nombre(p, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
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

/* ---------- Prédiction et simulation ---------- */

const simulation = $("#simulation");
const curseurs = $$("input", simulation);
let exemples = [];
let tumeur; // tumeur choisie dans la liste
let requete; // demande en cours, annulée si une nouvelle arrive

/** Répète la réponse à côté des curseurs, car la jauge peut être hors de l'écran. */
function afficherDirect() {
  $("#direct").className = classe($(".resultat").classList.contains("malin"));
  $("#direct strong").textContent = `${$("#diagnostic").textContent}, ${$(".probabilite").textContent} malin`;
}

function afficherResultat(resultat, simulee) {
  const malin = resultat.diagnostic === "Malin";
  const probabilite = pourcentage(resultat.probabilite_malin);

  $(".resultat").classList.toggle("malin", malin);
  $(".resultat").classList.toggle("benin", !malin);
  $(".jauge .valeur").style.setProperty("--p", resultat.probabilite_malin * 100);
  $(".jauge svg").setAttribute("aria-label", `Probabilité que la tumeur soit maligne : ${probabilite}`);
  $(".probabilite").textContent = probabilite;
  $("#diagnostic").textContent = resultat.diagnostic;
  afficherDirect();

  const gras = document.createElement("strong");
  if (simulee) {
    gras.textContent = "Simulation";
    $("#contexte").replaceChildren(gras, ` à partir de la tumeur ${tumeur.id} : il n'y a pas de vrai diagnostic.`);
  } else {
    gras.textContent = tumeur.vrai_diagnostic;
    const juste = tumeur.vrai_diagnostic === resultat.diagnostic;
    const bilan = document.createElement(juste ? "span" : "strong");
    bilan.textContent = juste ? "Le modèle a raison." : "Le modèle se trompe : ce cancer n'est pas détecté.";
    $("#contexte").replaceChildren("Vrai diagnostic : ", gras, ". ", bilan);
  }

  const maximum = Math.abs(resultat.influences[0].effet) || 1;
  $$(".influences li").forEach((ligne, i) => {
    const { nom, effet } = resultat.influences[i];
    ligne.className = classe(effet > 0);
    $(".nom", ligne).textContent = nom;
    $(".barre-effet", ligne).style.setProperty("--l", `${(Math.abs(effet) / maximum) * 50}%`);
    const sens = document.createElement("span");
    sens.className = "cache";
    sens.textContent = effet > 0 ? " vers malin" : " vers bénin";
    const valeur = nombre(effet, { signDisplay: "always", minimumFractionDigits: 2, maximumFractionDigits: 2 });
    $(".effet", ligne).replaceChildren(valeur, sens);
  });
}

async function analyser(mesures, simulee) {
  requete?.abort();
  requete = new AbortController();
  try {
    const resultat = await appeler("/api/predire", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(mesures),
      signal: requete.signal,
    });
    $("#erreur-prediction").textContent = "";
    afficherResultat(resultat, simulee);
  } catch (erreur) {
    if (erreur.name !== "AbortError") $("#erreur-prediction").textContent = erreur.message;
  }
}

const afficherValeur = (curseur) => {
  curseur.previousElementSibling.textContent = nombre(Number(curseur.value), { maximumSignificantDigits: 3 });
};

function placerCurseurs() {
  for (const curseur of curseurs) {
    curseur.value = tumeur.mesures[curseur.name];
    afficherValeur(curseur);
  }
}

function choisir(id) {
  tumeur = exemples.find((e) => e.id === id);
  for (const lien of $$(".tumeurs a")) {
    if (Number(lien.dataset.id) === id) lien.setAttribute("aria-current", "true");
    else lien.removeAttribute("aria-current");
  }
  placerCurseurs();
  return analyser(tumeur.mesures, false);
}

simulation.addEventListener("input", (evenement) => {
  afficherValeur(evenement.target);
  const modifiees = Object.fromEntries(curseurs.map((c) => [c.name, Number(c.value)]));
  analyser({ ...tumeur.mesures, ...modifiees }, true);
});

simulation.addEventListener("reset", (evenement) => {
  evenement.preventDefault();
  choisir(tumeur.id);
});

simulation.addEventListener("submit", (evenement) => evenement.preventDefault());

// Sans les exemples, les liens de la liste continuent à recharger la page
appeler("/api/exemples").then((recus) => {
  exemples = recus;
  tumeur = exemples.find((e) => e.id === Number($(".tumeurs [aria-current]").dataset.id));
  placerCurseurs();
  afficherDirect();
  $(".outils").hidden = false;
  $(".tumeurs").addEventListener("click", (evenement) => {
    const lien = evenement.target.closest("a");
    if (!lien || evenement.ctrlKey || evenement.metaKey || evenement.shiftKey) return;
    evenement.preventDefault();
    history.replaceState(null, "", lien.href);
    choisir(Number(lien.dataset.id));
  });
}).catch((erreur) => { $("#erreur-prediction").textContent = erreur.message; });

/* ---------- Import CSV ---------- */

const depot = $("#depot");

function afficherCsv(nom, resultats) {
  const malignes = resultats.filter((r) => r.diagnostic === "Malin").length;
  $("#resume-csv").textContent =
    `${nom} : total ${resultats.length}, malin ${malignes}, bénin ${resultats.length - malignes}`;
  $("#resultats-csv tbody").replaceChildren(...resultats.map((r, i) => {
    const ligne = document.createElement("tr");
    ligne.className = classe(r.diagnostic === "Malin");
    const numero = document.createElement("th");
    numero.scope = "row";
    numero.textContent = i + 1;
    const pastille = document.createElement("span");
    pastille.className = "pastille";
    const reponse = document.createElement("td");
    reponse.append(pastille, r.diagnostic);
    const probabilite = document.createElement("td");
    probabilite.textContent = pourcentage(r.probabilite_malin);
    ligne.append(numero, reponse, probabilite);
    return ligne;
  }));
  $("#resultats-csv").hidden = false;
}

async function envoyerCsv(fichier) {
  $("#resultats-csv").hidden = true;
  $("#erreur-csv").textContent = "";
  try {
    if (fichier.size > 1024 * 1024) throw new Error("Fichier trop grand : 1 Mo maximum.");
    const corps = new FormData();
    corps.append("fichier", fichier);
    afficherCsv(fichier.name, await appeler("/api/predire-csv", { method: "POST", body: corps }));
  } catch (erreur) {
    $("#erreur-csv").textContent = erreur.message;
  }
}

$("#fichier").addEventListener("change", (evenement) => {
  const [fichier] = evenement.target.files;
  if (fichier) envoyerCsv(fichier);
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
  if (fichier) envoyerCsv(fichier);
});
