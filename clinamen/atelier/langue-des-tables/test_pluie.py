import unittest
from fractions import Fraction
import numpy as np
import pluie as p


class Epreuves(unittest.TestCase):
    def test_sujets_et_egalites(self):
        self.assertEqual(p.contraste([(1, 0)] * 12)['p'], 1/4096)
        self.assertEqual(p.contraste([(1, 0), (0, 1), (.5, .5)])['p'], .75)
        self.assertEqual(p.contraste([(0, 0)] * 12)['p'], 1)
        self.assertEqual(p.contraste([(0, 1), (.5, .5)])['p'], 1)
        self.assertEqual(p.contraste([(Fraction(1, 3), 0), (0, Fraction(1, 3))])['p'], .75)
        for x in ([], [(1, 0)] * 17, [(1, float('nan'))], [(1.1, 1)]):
            with self.assertRaises(ValueError):
                p.contraste(x)

    def test_position_non_prescrite(self):
        self.assertEqual(p.facteurs(p.CIBLES), [0, 1])
        self.assertEqual(p.facteurs((p.CIBLES[:, ::-1]+1) % 3), [1, 0])
        self.assertIsNone(p.facteurs(np.zeros_like(p.CIBLES)))
        x = p.CIBLES.copy()
        x[-1] = x[-2]
        self.assertIsNone(p.facteurs(x))

    def test_pas_de_cible_dans_le_pcm(self):
        # Même onde pour tous les contacts : la tâche équilibrée devient impossible.
        poids = [(np.ones((6,6)), np.ones((48,6)))]*12
        silence = np.zeros((2,2,3,p.TAILLE), dtype=np.int16)
        res = p.epreuve(poids, silence)['bilan']
        self.assertAlmostEqual(res['naturel'], 1/9)
        self.assertAlmostEqual(res['substitutions'], 1/9)
        self.assertAlmostEqual(res['gain'], 0)

    def test_pinces(self):
        a, b = p.banque('jeu'), p.banque('gel')
        self.assertEqual(len(set(map(bytes, a.reshape(-1, p.TAILLE))) &
                             set(map(bytes, b.reshape(-1, p.TAILLE)))), 0)
        cache = p.spectre(b)
        rep = np.array([[0,1],[2,1],[1,1]])
        x = p.entendre(cache, rep, np.arange(3))
        for j in range(3):
            signal = b[j, np.arange(2), rep[j]]
            np.testing.assert_allclose(x[j], p.spectre(signal).reshape(-1))
