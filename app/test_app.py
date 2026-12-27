import unittest

from app import app


class TestApp(unittest.TestCase):
    def test_page_et_style(self):
        client = app.test_client()
        page = client.get("/")
        self.assertEqual(page.status_code, 200)
        for section in ("accueil", "prediction", "modeles", "donnees"):
            self.assertIn(f'id="{section}"', page.text)
        with client.get("/static/style.css") as style:
            self.assertEqual(style.status_code, 200)


if __name__ == "__main__":
    unittest.main()
