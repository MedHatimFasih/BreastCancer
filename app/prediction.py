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


class DonneesInvalides(ValueError):
    pass


def valider(tableau):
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
    incorrectes = [m for m in MESURES if not (np.isfinite(X[m]) & (X[m] >= 0)).all()]
    if incorrectes:
        raise DonneesInvalides(f"Valeurs vides, négatives ou non numériques : {', '.join(incorrectes)}")
    return X


def numeros_de_cas(tableau):
    """Colonne « cas » ou « id » du fichier, sinon le numéro de ligne."""
    colonne = next((c for c in ("cas", "id") if c in tableau.columns), None)
    if colonne is None:
        return [str(i) for i in range(1, len(tableau) + 1)]
    numeros = tableau[colonne].fillna("").astype(str).str.strip()
    if (numeros == "").any():
        raise DonneesInvalides(f"Numéro de cas vide dans la colonne « {colonne} ».")
    doubles = numeros[numeros.duplicated()].unique()
    if len(doubles):
        raise DonneesInvalides(f"Numéros de cas en double : {', '.join(doubles[:5])}")
    return numeros.tolist()


def groupe(score):
    if score >= SCORE_ELEVE:
        return "eleve"
    return "revoir" if score >= SCORE_BAS else "bas"


def predire(tableau):
    X = valider(tableau)
    numeros = numeros_de_cas(tableau)
    scores = MODELE.predict_proba(X)[:, 1]
    # Effet de chaque mesure par rapport à une tumeur moyenne : > 0 pousse vers malin
    effets = MODELE["scaler"].transform(X) * MODELE["modele"].coef_[0]

    resultats = []
    for i, score in enumerate(scores):
        principales = np.argsort(-np.abs(effets[i]))[:5]
        resultats.append({
            "cas": numeros[i],
            "score": float(score),
            "groupe": groupe(score),
            "mesures": X.iloc[i].to_dict(),
            "influences": [
                {"mesure": MESURES[j], "nom": nom_lisible(MESURES[j]), "effet": float(effets[i, j])}
                for j in principales
            ],
        })
    return resultats


def lire(partie):
    """Mesures et diagnostics (1 = malin) de « train » ou « test »."""
    return pd.read_csv(DONNEES / f"X_{partie}.csv"), pd.read_csv(DONNEES / f"y_{partie}.csv")["diagnosis"]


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
    """Valeurs des tumeurs d'entraînement, pour situer un cas parmi elles."""
    X, y = lire("train")
    return {
        m: {"nom": nom_lisible(m), "benin": X.loc[y == 0, m].tolist(), "malin": X.loc[y == 1, m].tolist()}
        for m in MESURES
    }


def fiabilite():
    """Nombre de tumeurs de test par groupe de score et vrai diagnostic."""
    X, y = lire("test")
    groupes = pd.Series([groupe(s) for s in MODELE.predict_proba(X)[:, 1]])
    return {
        g: {"benin": int(((groupes == g) & (y == 0)).sum()), "malin": int(((groupes == g) & (y == 1)).sum())}
        for g in ("eleve", "revoir", "bas")
    }
