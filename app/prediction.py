import io
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from app.mesures import nom_lisible

RACINE = Path(__file__).resolve().parent.parent
DONNEES = RACINE / "data" / "processed"
MODELE = joblib.load(RACINE / "models" / "modele_final.joblib")
MESURES = list(MODELE.feature_names_in_)

# Lignes du jeu de test : 2 bénignes, 2 malignes, 1 cas limite, 1 cancer raté par le modèle
LIGNES_EXEMPLES = [0, 2, 1, 3, 112, 16]

MESURES_SIMULATION = [
    "worst_radius", "worst_texture", "worst_concave_points", "worst_symmetry", "worst_smoothness",
]


# Entre ces deux scores, le modèle ne tranche pas. Même zone que Xcyt, le logiciel des auteurs
# du dataset ; son intérêt sur nos données est vérifié par test_zone_a_revoir.
SCORE_BAS, SCORE_ELEVE = 0.3, 0.7


NOMS_NUMERO = ("cas", "id", "numero", "numéro", "n°")  # sans tenir compte des majuscules


class DonneesInvalides(ValueError):
    pass


def lire(partie):
    """Mesures et diagnostics (1 = malin) de « train » ou « test »."""
    return pd.read_csv(DONNEES / f"X_{partie}.csv"), pd.read_csv(DONNEES / f"y_{partie}.csv")["diagnosis"]


# Au-delà du double (ou en dessous de la moitié) des valeurs connues, une mesure est jugée
# mal saisie : le score n'aurait pas de sens.
_connues = lire("train")[0]
MINIMUM, MAXIMUM = _connues.min() / 2, _connues.max() * 2


def lire_csv(contenu):
    """Lit un CSV anglais (virgules) ou exporté d'Excel en français (points-virgules)."""
    try:
        texte = contenu.decode("utf-8-sig")
    except UnicodeDecodeError:
        texte = contenu.decode("cp1252", errors="replace")
    entete = texte.partition("\n")[0]
    francais = entete.count(";") > entete.count(",")
    try:
        # Tout en texte : garde les numéros comme 007 et laisse valider() repérer chaque case fautive
        tableau = pd.read_csv(io.StringIO(texte), sep=";" if francais else ",", index_col=False, dtype=str)
    except ValueError:
        raise DonneesInvalides("Fichier illisible : envoyez un fichier CSV.")
    if francais:
        for m in tableau.columns.intersection(MESURES):
            tableau[m] = tableau[m].str.replace(",", ".")
    return tableau


def valider(tableau, numeros):
    """Renvoie les 30 mesures en nombres, ou lève DonneesInvalides."""
    if tableau.empty:
        raise DonneesInvalides("Aucune tumeur à analyser.")

    absentes = [m for m in MESURES if m not in tableau.columns]
    if len(absentes) == len(MESURES):
        raise DonneesInvalides("Aucune mesure reconnue : la première ligne doit contenir leurs noms, comme mean_radius.")
    if absentes:
        raise DonneesInvalides(f"Mesures manquantes ({len(absentes)}) : {', '.join(absentes)}")

    # Passer par du texte transforme toute valeur non numérique (liste, booléen, vide) en NaN
    X = tableau[MESURES].astype(str).apply(pd.to_numeric, errors="coerce")
    correctes = (np.isfinite(X) & (X >= 0)).to_numpy()
    fautifs = [
        f"cas {numeros[i]} ({', '.join(X.columns[~correctes[i]])})"
        for i in np.flatnonzero(~correctes.all(axis=1))
    ]
    if fautifs:
        suite = f" et {len(fautifs) - 5} autres cas" if len(fautifs) > 5 else ""
        raise DonneesInvalides(f"Valeurs vides, négatives ou non numériques : {', '.join(fautifs[:5])}{suite}")
    return X


def numeros_de_cas(tableau):
    """Numéros du fichier. Sans colonne reconnue, un nom qu'on ne peut pas prendre pour un vrai numéro."""
    colonne = next((c for nom in NOMS_NUMERO for c in tableau.columns if c.strip().lower() == nom), None)
    if colonne is None:
        return [f"sans n° {i}" for i in range(1, len(tableau) + 1)]
    numeros = tableau[colonne].fillna("").astype(str).str.strip()
    if (numeros == "").any():
        raise DonneesInvalides(f"Numéro de cas vide dans la colonne « {colonne} ».")
    doubles = numeros[numeros.duplicated()].unique()
    if len(doubles):
        raise DonneesInvalides(f"Numéros de cas en double : {', '.join(doubles[:5])}")
    return numeros.tolist()


def groupe(score):
    score = round(score, 3)  # comme le score affiché : 70,0 est toujours « élevé »
    if score >= SCORE_ELEVE:
        return "eleve"
    return "revoir" if score >= SCORE_BAS else "bas"


def predire(tableau):
    numeros = numeros_de_cas(tableau)
    X = valider(tableau, numeros)
    scores = MODELE.predict_proba(X)[:, 1]
    # Effet de chaque mesure par rapport à une tumeur moyenne : > 0 pousse vers malin
    effets = MODELE["scaler"].transform(X) * MODELE["modele"].coef_[0]

    suspectes = ((X < MINIMUM) | (X > MAXIMUM)).to_numpy()

    resultats = []
    for i, score in enumerate(scores):
        principales = np.argsort(-np.abs(effets[i]))[:5]
        resultats.append({
            "cas": numeros[i],
            "score": float(score),
            "groupe": "verifier" if suspectes[i].any() else groupe(score),
            "a_verifier": X.columns[suspectes[i]].tolist(),
            "mesures": X.iloc[i].to_dict(),
            "influences": [
                {"mesure": MESURES[j], "nom": nom_lisible(MESURES[j]), "effet": float(effets[i, j])}
                for j in principales
            ],
        })
    return resultats


def exemples():
    X, y = lire("test")
    return [
        {"id": i, "vrai_diagnostic": "Malin" if y[i] else "Bénin", "mesures": X.loc[i].to_dict()}
        for i in LIGNES_EXEMPLES
    ]


def curseurs():
    """Mesures modifiables dans la simulation, avec leurs limites dans le dataset."""
    X = pd.concat([lire("train")[0], lire("test")[0]])
    return [
        {"mesure": m, "nom": nom_lisible(m), "min": float(X[m].min()), "max": float(X[m].max())}
        for m in MESURES_SIMULATION
    ]


def reference():
    """Repères des tumeurs d'entraînement, pour situer chaque mesure d'un cas."""
    X, y = lire("train")
    benignes = X[y == 0]
    return {
        m: {
            "nom": nom_lisible(m),
            "min": float(X[m].min()),
            "max": float(X[m].max()),
            "fin_echelle": float(X[m].quantile(0.99)),  # quelques valeurs isolées écraseraient l'échelle
            "benin_bas": float(benignes[m].quantile(0.05)),
            "benin_haut": float(benignes[m].quantile(0.95)),
            "benin_median": float(benignes[m].median()),
        }
        for m in MESURES
    }


def scores_test():
    """Score et vrai diagnostic de chaque tumeur de test."""
    X, y = lire("test")
    return [{"score": cas["score"], "malin": bool(m)} for cas, m in zip(predire(X), y)]


def fiabilite(scores):
    """Nombre de tumeurs de test par groupe de score et vrai diagnostic."""
    comptes = {g: {"benin": 0, "malin": 0} for g in ("eleve", "revoir", "bas")}
    for s in scores:
        comptes[groupe(s["score"])]["malin" if s["malin"] else "benin"] += 1
    return comptes
