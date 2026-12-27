// Page Le modèle : un point par tumeur de test, placé selon son score

const scores = JSON.parse($("#scores").textContent).sort((a, b) => a.score - b.score);
const HAUTEUR = 230;
const BASE = HAUTEUR - 34;

function dessinerEssaim() {
  const essaim = $("#essaim");
  const largeur = essaim.clientWidth;
  const diametre = largeur > 700 ? 13 : 9;
  const x = (score) => 8 + score * (largeur - 16);
  const texte = (contenu, attributs) => creerSvg("text", { "text-anchor": "middle", ...attributs }, contenu);

  essaim.setAttribute("viewBox", `0 0 ${largeur} ${HAUTEUR}`);
  essaim.replaceChildren(
    creerSvg("rect", { class: "zone", x: x(0.3), y: 10, width: x(0.7) - x(0.3), height: HAUTEUR - 34, rx: 10 }),
    texte("À revoir", { x: x(0.5), y: 30 }),
    ...[0, 30, 70, 100].map((s) => texte(s, { x: x(s / 100), y: HAUTEUR - 4 })));

  const places = [];
  for (const { score, malin } of scores) {
    // Un point qui en toucherait un autre monte, puis change de colonne
    let [cx, cy] = [x(score), BASE];
    while (places.some((p) => Math.hypot(p.cx - cx, p.cy - cy) < diametre)) {
      cy -= 2;
      if (cy < 16) {
        cy = BASE;
        cx += score < 0.5 ? diametre : -diametre;
      }
    }
    places.push({ cx, cy });
    essaim.append(creerSvg("circle", { class: malin ? "maligne" : "benigne", cx, cy, r: diametre / 2 - (malin ? 0.8 : 1.6) },
      creerSvg("title", {}, `${malin ? "Maligne" : "Bénigne"} : ${afficherScore({ score })}`)));
    if (malin && score < 0.3) {
      essaim.append(
        creerSvg("line", { x1: cx, x2: cx, y1: cy - 9, y2: 62 }),
        texte(`Cancer au score bas : ${afficherScore({ score })}`, {
          // Sur un écran étroit, l'étiquette part vers la droite pour ne pas couvrir les points
          class: "rate", x: cx, y: 54, "text-anchor": largeur > 700 ? "middle" : "start",
        }));
    }
  }
}

dessinerEssaim();
addEventListener("resize", dessinerEssaim);
