import json
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from app.mesures import nom_lisible

RACINE = Path(__file__).resolve().parent.parent
MODELE = joblib.load(RACINE / "models" / "modele_final.joblib")
MESURES = list(MODELE.feature_names_in_)

# Lignes du jeu de test : 2 bénignes, 2 malignes, 1 cas limite, 1 cancer raté par le modèle
LIGNES_EXEMPLES = [0, 2, 1, 3, 112, 16]

MESURES_SIMULATION = [
    "worst_radius", "worst_texture", "worst_concave_points", "worst_symmetry", "worst_smoothness",
]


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


def predire(tableau):
    X = valider(tableau)
    probabilites = MODELE.predict_proba(X)[:, 1]
    # Effet de chaque mesure par rapport à une tumeur moyenne : > 0 pousse vers malin
    effets = MODELE["scaler"].transform(X) * MODELE["modele"].coef_[0]

    resultats = []
    for i, probabilite in enumerate(probabilites):
        principales = np.argsort(-np.abs(effets[i]))[:5]
        resultats.append({
            "diagnostic": "Malin" if probabilite >= 0.5 else "Bénin",
            "probabilite_malin": float(probabilite),
            "influences": [
                {
                    "mesure": MESURES[j],
                    "nom": nom_lisible(MESURES[j]),
                    "valeur": float(X.iat[i, j]),
                    "effet": float(effets[i, j]),
                }
                for j in principales
            ],
        })
    return resultats


def exemples():
    dossier = RACINE / "data" / "processed"
    X = pd.read_csv(dossier / "X_test.csv")
    y = pd.read_csv(dossier / "y_test.csv")["diagnosis"]
    return [
        {"id": i, "vrai_diagnostic": "Malin" if y[i] else "Bénin", "mesures": X.loc[i].to_dict()}
        for i in LIGNES_EXEMPLES
    ]


def curseurs():
    """Mesures modifiables dans la simulation, avec leurs limites dans le dataset."""
    dossier = RACINE / "data" / "processed"
    X = pd.concat([pd.read_csv(dossier / f"X_{partie}.csv") for partie in ("train", "test")])
    return [
        {"mesure": m, "nom": nom_lisible(m), "min": float(X[m].min()), "max": float(X[m].max())}
        for m in MESURES_SIMULATION
    ]


def comparaison():
    """Résultats des 6 modèles, créés par 03_comparaison.ipynb."""
    chemin = RACINE / "data" / "processed" / "comparaison.json"
    return json.loads(chemin.read_text(encoding="utf-8"))
