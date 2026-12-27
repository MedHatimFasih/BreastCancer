import unittest

from app import create_app


class TestApp(unittest.TestCase):
    def setUp(self):
        self.client = create_app().test_client()

    def test_page_et_style(self):
        page = self.client.get("/")
        self.assertEqual(page.status_code, 200)
        for section in ("accueil", "prediction", "modeles", "donnees"):
            self.assertIn(f'id="{section}"', page.text)
        with self.client.get("/static/style.css") as style:
            self.assertEqual(style.status_code, 200)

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
