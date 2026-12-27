import io
import unittest

import pandas as pd
from sklearn.base import clone
from sklearn.model_selection import StratifiedKFold, cross_val_predict

from app import create_app
from app.prediction import DONNEES, MODELE, SCORE_BAS, SCORE_ELEVE, lire


class TestPrediction(unittest.TestCase):
    def setUp(self):
        self.client = create_app().test_client()
        self.exemples = {e["id"]: e for e in self.client.get("/api/exemples").json}
        self.mesures = self.exemples[1]["mesures"]

    def envoyer_csv(self, contenu):
        return self.client.post("/api/predire-csv", data={"fichier": (io.BytesIO(contenu), "t.csv")})

    def test_exemples(self):
        # La tumeur 16 est le cancer raté par le modèle
        groupes = {0: "bas", 2: "bas", 1: "eleve", 3: "revoir", 112: "revoir", 16: "bas"}
        for i, exemple in self.exemples.items():
            r = self.client.post("/api/predire", json=exemple["mesures"]).json
            self.assertEqual(r["groupe"], groupes[i], i)
            self.assertEqual(r["mesures"], exemple["mesures"])
            self.assertEqual(len(r["influences"]), 5)
        # Dernier exemple : probabilité affichée dans 02_modelisation.ipynb
        self.assertAlmostEqual(r["score"], 0.216, places=3)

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
        r = self.envoyer_csv((DONNEES / "X_test.csv").read_bytes())
        self.assertEqual([c["cas"] for c in r.json], [str(i) for i in range(1, 115)])
        self.assertEqual(sum(c["score"] >= 0.5 for c in r.json), 41)

    def test_numeros_de_cas(self):
        exemple = pd.read_csv(io.StringIO(self.client.get("/exemple.csv").text), dtype=str)
        exemple["patient"] = "Nom Secret"
        for numeros, statut in ((["007", "A 2", "3", "4", "5", "6"], 200), (["1"] * 6, 400), (["1", "", "3", "4", "5", "6"], 400)):
            r = self.envoyer_csv(exemple.assign(cas=numeros).to_csv(index=False).encode())
            self.assertEqual(r.status_code, statut, numeros)
            self.assertNotIn("Secret", r.text)
            if statut == 200:
                self.assertEqual([c["cas"] for c in r.json], numeros)

    def test_zone_a_revoir(self):
        """La zone 30-70 doit réduire les cancers classés trop bas, sans signaler trop de cas."""
        X, y = lire("train")
        plis = StratifiedKFold(5, shuffle=True, random_state=42)
        scores = cross_val_predict(clone(MODELE), X, y, cv=plis, method="predict_proba")[:, 1]
        rates_sans_zone = ((scores < 0.5) & (y == 1)).sum()
        rates_avec_zone = ((scores < SCORE_BAS) & (y == 1)).sum()
        self.assertLessEqual(rates_avec_zone, 0.7 * rates_sans_zone)
        self.assertLess(((scores >= SCORE_BAS) & (scores < SCORE_ELEVE)).mean(), 0.1)

    def test_csv_refuse(self):
        self.assertEqual(self.client.post("/api/predire-csv").status_code, 400)
        entete = ",".join(self.mesures).encode()
        for contenu in (b"", b"a,b\n1,2\n", entete, b"\xff\xfe\x00\x01", b"a\n1,2\n1,2,3\n"):
            r = self.envoyer_csv(contenu)
            self.assertEqual(r.status_code, 400, contenu[:20])
            self.assertTrue(r.json["erreur"])
        self.assertEqual(self.envoyer_csv(b"0" * 1024 * 1024).status_code, 413)
