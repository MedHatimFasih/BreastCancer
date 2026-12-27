import unittest

from app import create_app
from app.prediction import curseurs, exemples


class TestApp(unittest.TestCase):
    def setUp(self):
        self.client = create_app().test_client()

    def test_page_et_style(self):
        page = self.client.get("/")
        self.assertEqual(page.status_code, 200)
        for section in ("accueil", "prediction", "modeles", "donnees"):
            self.assertIn(f'id="{section}"', page.text)
        for fichier in ("style.css", "app.js"):
            self.assertIn(f"/static/{fichier}", page.text)
            with self.client.get(f"/static/{fichier}") as reponse:
                self.assertEqual(reponse.status_code, 200)

    def test_curseurs(self):
        """Un curseur doit pouvoir afficher la vraie valeur de chaque exemple."""
        for curseur in curseurs():
            for exemple in exemples():
                valeur = exemple["mesures"][curseur["mesure"]]
                self.assertTrue(curseur["min"] <= valeur <= curseur["max"], curseur["mesure"])

    def test_choix_de_la_tumeur(self):
        erreur = "Le modèle se trompe"
        page = self.client.get("/?tumeur=16").text
        self.assertIn(erreur, page)
        self.assertIn("21,6 %", page)
        # Un numéro absent ou incorrect affiche la première tumeur
        for adresse in ("/", "/?tumeur=1", "/?tumeur=9999", "/?tumeur=abc"):
            page = self.client.get(adresse)
            self.assertEqual(page.status_code, 200)
            self.assertNotIn(erreur, page.text)
