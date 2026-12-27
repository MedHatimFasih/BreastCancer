import unittest
from pathlib import Path

import joblib
import pandas as pd
from sklearn.metrics import confusion_matrix

RACINE = Path(__file__).resolve().parent.parent


class TestModele(unittest.TestCase):
    def test_modele_et_donnees_compatibles(self):
        modele = joblib.load(RACINE / "models" / "modele_final.joblib")
        X_test = pd.read_csv(RACINE / "data" / "processed" / "X_test.csv")
        y_test = pd.read_csv(RACINE / "data" / "processed" / "y_test.csv")["diagnosis"]

        self.assertEqual(list(modele.feature_names_in_), list(X_test.columns))
        # Résultat annoncé dans 02_modelisation.ipynb : 1 cancer raté, 0 fausse alerte
        vn, fp, fn, vp = confusion_matrix(y_test, modele.predict(X_test)).ravel()
        self.assertEqual((vn, fp, fn, vp), (72, 0, 1, 41))
