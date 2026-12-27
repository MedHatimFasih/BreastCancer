import json
import unittest
from pathlib import Path

import joblib
import pandas as pd
from sklearn.metrics import confusion_matrix

RACINE = Path(__file__).resolve().parent.parent
DONNEES = RACINE / "data" / "processed"
FICHIERS = {
    "Régression logistique": "modele_final",
    "XGBoost": "xgboost",
    "KNN": "knn",
    "Random Forest": "random_forest",
    "Naive Bayes": "naive_bayes",
    "Decision Tree": "decision_tree",
}


class TestModele(unittest.TestCase):
    def setUp(self):
        self.X_test = pd.read_csv(DONNEES / "X_test.csv")
        self.y_test = pd.read_csv(DONNEES / "y_test.csv")["diagnosis"]

    def test_modele_final(self):
        modele = joblib.load(RACINE / "models" / "modele_final.joblib")
        self.assertEqual(list(modele.feature_names_in_), list(self.X_test.columns))
        # Résultat annoncé dans 02_modelisation.ipynb : 1 cancer raté, 0 fausse alerte
        vn, fp, fn, vp = confusion_matrix(self.y_test, modele.predict(self.X_test)).ravel()
        self.assertEqual((vn, fp, fn, vp), (72, 0, 1, 41))

    def test_comparaison_a_jour(self):
        """comparaison.json doit correspondre aux modèles enregistrés."""
        resultats = json.loads((DONNEES / "comparaison.json").read_text(encoding="utf-8"))
        self.assertEqual(set(resultats), set(FICHIERS))
        for nom, fichier in FICHIERS.items():
            with self.subTest(nom):
                modele = joblib.load(RACINE / "models" / f"{fichier}.joblib")
                matrice = confusion_matrix(self.y_test, modele.predict(self.X_test)).tolist()
                self.assertEqual(matrice, resultats[nom]["matrice"])
