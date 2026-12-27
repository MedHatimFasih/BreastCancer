import unittest

import pandas as pd

from tests.test_modele import DONNEES, RACINE


class TestDonnees(unittest.TestCase):
    def test_train_et_test_viennent_du_dataset(self):
        """Aucune tumeur perdue, modifiée ou présente à la fois dans train et test."""
        brut = pd.read_csv(RACINE / "data" / "raw" / "wdbc.data", header=None)
        attendu = brut.drop(columns=[0, 1]).assign(y=(brut[1] == "M").astype(int))

        parties = [
            pd.read_csv(DONNEES / f"X_{p}.csv").assign(y=pd.read_csv(DONNEES / f"y_{p}.csv")["diagnosis"])
            for p in ("train", "test")
        ]
        self.assertEqual([len(p) for p in parties], [455, 114])

        def lignes(tableau):
            return sorted(map(tuple, tableau.astype(float).to_numpy()))

        self.assertEqual(lignes(pd.concat(parties)), lignes(attendu))
        self.assertFalse(attendu.duplicated().any())
