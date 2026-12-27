import re
import unittest

from app import create_app
from app.prediction import curseurs, exemples, lire


class TestApp(unittest.TestCase):
    def setUp(self):
        self.client = create_app().test_client()

    def test_pages(self):
        for adresse, texte in (("/", "Analyser des ponctions"), ("/demonstration", "Simulation"), ("/a-propos", "41 cancers sur 42")):
            page = self.client.get(adresse)
            self.assertEqual(page.status_code, 200)
            self.assertIn(texte, page.text)
            self.assertIn("non validé pour un usage médical", page.text)
            for fichier in re.findall(r"/static/[\w.]+", page.text):
                with self.client.get(fichier) as reponse:
                    self.assertEqual(reponse.status_code, 200, fichier)

    def test_reference(self):
        """Les intervalles viennent des tumeurs bénignes d'entraînement et en contiennent 90 %."""
        reperes = self.client.get("/api/reference").json
        self.assertEqual(len(reperes), 30)
        X, y = lire("train")
        for mesure, r in reperes.items():
            part = X.loc[y == 0, mesure].between(r["benin_bas"], r["benin_haut"]).mean()
            self.assertAlmostEqual(part, 0.9, delta=0.02, msg=mesure)
            self.assertEqual(r["max"], X[mesure].max())

    def test_curseurs(self):
        """Un curseur doit pouvoir afficher la vraie valeur de chaque exemple."""
        for curseur in curseurs():
            for exemple in exemples():
                valeur = exemple["mesures"][curseur["mesure"]]
                self.assertTrue(curseur["min"] <= valeur <= curseur["max"], curseur["mesure"])
