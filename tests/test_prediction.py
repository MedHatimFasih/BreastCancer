import io
import unittest
from unittest.mock import patch

import pandas as pd
from sklearn.base import clone
from sklearn.model_selection import StratifiedKFold, cross_val_predict

from app import create_app
from app.prediction import DONNEES, MODELE, SCORE_BAS, SCORE_ELEVE, groupe, lire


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

    def test_groupe_suit_le_score_affiche(self):
        for score, attendu in ((0.2994, "bas"), (0.29996, "revoir"), (0.6994, "revoir"), (0.69996, "eleve")):
            self.assertEqual(groupe(score), attendu, score)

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
        self.assertEqual([c["cas"] for c in r.json], [f"sans n° {i}" for i in range(1, 115)])
        self.assertEqual(sum(c["score"] >= 0.5 for c in r.json), 41)

    def test_numeros_de_cas(self):
        exemple = pd.DataFrame([e["mesures"] for e in self.exemples.values()])
        exemple["patient"] = "Nom Secret"
        for numeros, statut in ((["007", "A 2", "3", "4", "5", "6"], 200), (["1"] * 6, 400), (["1", "", "3", "4", "5", "6"], 400)):
            r = self.envoyer_csv(exemple.assign(cas=numeros).to_csv(index=False).encode())
            self.assertEqual(r.status_code, statut, numeros)
            self.assertNotIn("Secret", r.text)
            if statut == 200:
                self.assertEqual([c["cas"] for c in r.json], numeros)
                for colonne in ("Cas", "ID", " numero", "Numéro"):
                    contenu = exemple.assign(**{colonne: numeros}).to_csv(index=False).encode()
                    self.assertEqual([c["cas"] for c in self.envoyer_csv(contenu).json], numeros, colonne)

    def test_formats_csv(self):
        """Le fichier exemple et les exports d'Excel donnent les mêmes scores que le CSV anglais."""
        exemple = pd.DataFrame([e["mesures"] for e in self.exemples.values()]).assign(note="é")
        attendus = [c["score"] for c in self.envoyer_csv(exemple.to_csv(index=False).encode()).json]
        francais = exemple.to_csv(index=False, sep=";", decimal=",")
        fichiers = []
        for decimale in ",.":
            with patch("app.routes.DECIMALE", decimale):
                fichiers.append(self.client.get("/exemple.csv").data)
        self.assertNotEqual(*fichiers)
        fichiers += (francais.encode("utf-8-sig"), francais.encode("cp1252"),
                     exemple.to_csv(index=False, sep=";").encode())
        for contenu in fichiers:
            r = self.envoyer_csv(contenu)
            self.assertEqual(r.status_code, 200, r.text[:200])
            for cas, attendu in zip(r.json, attendus, strict=True):
                self.assertAlmostEqual(cas["score"], attendu)

    def test_erreur_indique_le_cas(self):
        lignes = [{"cas": f"P{i}", **self.mesures} for i in range(3)]
        for valeur in (None, "abc", "1 001,5"):
            lignes[1]["mean_area"] = valeur
            for format_csv in ({}, {"sep": ";", "decimal": ","}):
                contenu = pd.DataFrame(lignes).to_csv(index=False, **format_csv).encode()
                erreur = self.envoyer_csv(contenu).json["erreur"]
                self.assertIn("cas P1 (mean_area)", erreur)
                self.assertNotIn("P0", erreur)

    def test_mesures_a_verifier(self):
        """Des mesures impossibles ne doivent jamais arriver dans « score bas »."""
        zeros = dict.fromkeys(self.mesures, 0)
        dix_fois = {m: v * 10 for m, v in self.exemples[0]["mesures"].items()}
        for mesures in (zeros, dix_fois, {**self.mesures, "mean_radius": 900}):
            r = self.client.post("/api/predire", json=mesures).json
            self.assertEqual(r["groupe"], "verifier")
            self.assertIn("mean_radius", r["a_verifier"])
        # Aucune vraie tumeur du test n'est écartée à tort
        r = self.envoyer_csv((DONNEES / "X_test.csv").read_bytes()).json
        self.assertFalse([c["cas"] for c in r if c["a_verifier"]])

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
