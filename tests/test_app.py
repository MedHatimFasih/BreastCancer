import re
import unittest

from app import create_app
from app.prediction import curseurs, exemples


class TestApp(unittest.TestCase):
    def setUp(self):
        self.client = create_app().test_client()

    def test_pages(self):
        for adresse, texte in (("/", "Analyser des cas"), ("/demonstration", "Simulation"), ("/a-propos", "1 cancer sur 42")):
            page = self.client.get(adresse)
            self.assertEqual(page.status_code, 200)
            self.assertIn(texte, page.text)
            self.assertIn("non validé pour un usage médical", page.text)
            for fichier in re.findall(r"/static/[\w.]+", page.text):
                with self.client.get(fichier) as reponse:
                    self.assertEqual(reponse.status_code, 200, fichier)

    def test_reference(self):
        """Le graphique compare aux tumeurs d'entraînement, jamais à celles du test."""
        mesures = self.client.get("/api/reference").json
        self.assertEqual(len(mesures), 30)
        for valeurs in mesures.values():
            self.assertEqual((len(valeurs["benin"]), len(valeurs["malin"])), (285, 170))

    def test_curseurs(self):
        """Un curseur doit pouvoir afficher la vraie valeur de chaque exemple."""
        for curseur in curseurs():
            for exemple in exemples():
                valeur = exemple["mesures"][curseur["mesure"]]
                self.assertTrue(curseur["min"] <= valeur <= curseur["max"], curseur["mesure"])
