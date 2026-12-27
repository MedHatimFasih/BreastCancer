import unittest

from app import create_app


class TestApp(unittest.TestCase):
    def test_page_et_style(self):
        client = create_app().test_client()
        page = client.get("/")
        self.assertEqual(page.status_code, 200)
        for section in ("accueil", "prediction", "modeles", "donnees"):
            self.assertIn(f'id="{section}"', page.text)
        with client.get("/static/style.css") as style:
            self.assertEqual(style.status_code, 200)
