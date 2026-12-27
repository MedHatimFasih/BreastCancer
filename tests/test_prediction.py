import io
import unittest

from app import create_app
from app.prediction import RACINE


class TestPrediction(unittest.TestCase):
    def setUp(self):
        self.client = create_app().test_client()
        self.exemples = {e["id"]: e for e in self.client.get("/api/exemples").json}
        self.mesures = self.exemples[1]["mesures"]

    def envoyer_csv(self, contenu):
        return self.client.post("/api/predire-csv", data={"fichier": (io.BytesIO(contenu), "t.csv")})

    def test_exemples(self):
        for i, exemple in self.exemples.items():
            r = self.client.post("/api/predire", json=exemple["mesures"]).json
            # La tumeur 16 est le cancer raté par le modèle
            attendu = "Bénin" if i == 16 else exemple["vrai_diagnostic"]
            self.assertEqual(r["diagnostic"], attendu, i)
            self.assertEqual(len(r["influences"]), 5)
        # Dernier exemple : probabilité affichée dans 02_modelisation.ipynb
        self.assertAlmostEqual(r["probabilite_malin"], 0.216, places=3)

    def test_mesures_refusees(self):
        for valeur in (None, "", "abc", -1, [1], True, "inf"):
            r = self.client.post("/api/predire", json={**self.mesures, "mean_radius": valeur})
            self.assertEqual(r.status_code, 400, valeur)
            self.assertIn("mean_radius", r.json["erreur"])

    def test_json_refuse(self):
        for corps in ([], {}, "texte"):
            self.assertEqual(self.client.post("/api/predire", json=corps).status_code, 400)
        self.assertEqual(self.client.post("/api/predire", data="{").status_code, 400)

    def test_csv(self):
        contenu = (RACINE / "data" / "processed" / "X_test.csv").read_bytes()
        r = self.envoyer_csv(contenu)
        self.assertEqual(len(r.json), 114)
        self.assertEqual(sum(t["diagnostic"] == "Malin" for t in r.json), 41)

    def test_csv_refuse(self):
        self.assertEqual(self.client.post("/api/predire-csv").status_code, 400)
        entete = ",".join(self.mesures).encode()
        for contenu in (b"", b"a,b\n1,2\n", entete, b"\xff\xfe\x00\x01", b"a\n1,2\n1,2,3\n"):
            r = self.envoyer_csv(contenu)
            self.assertEqual(r.status_code, 400, contenu[:20])
            self.assertTrue(r.json["erreur"])
        self.assertEqual(self.envoyer_csv(b"0" * 1024 * 1024).status_code, 413)
