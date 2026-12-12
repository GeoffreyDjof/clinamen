import json
import unittest
import numpy as np
from rencontre import appels, reponses, duos, prestation
from voisine import imiter
from pluie import epreuve, banque, TAILLE
from pathlib import Path


class Passage(unittest.TestCase):
    def test_scelle(self):
        mesure = epreuve(duos(), banque('gel'))
        attendu = json.loads(Path('resultats.json').read_text())
        for a,b in zip(mesure['duos'], attendu['duos']):
            self.assertEqual(a['code'],b['code'])
            self.assertEqual(a['facteurs'],b['facteurs'])
            np.testing.assert_allclose(a['matrice'],b['matrice'],atol=1e-12)
        for k,x in mesure['bilan'].items():
            self.assertAlmostEqual(x, attendu['bilan'][k])

    def test_banques(self):
        self.assertEqual(appels('concert').shape,(128,2,3,TAILLE))
        self.assertEqual(appels('apres').shape,(32,2,3,TAILLE))
        self.assertEqual(reponses('seule').shape,(1,9,4*TAILLE))
        sons = lambda x:set(map(bytes,x.reshape(-1,TAILLE)))
        self.assertFalse(sons(appels('concert')) & sons(appels('apres')))
        self.assertFalse(sons(banque('gel')) & sons(appels('apres')))

    def test_troisieme_ne_recoit_que_des_ondes(self):
        poids, nul = imiter(np.zeros((128,6,TAILLE),dtype=np.int16))
        self.assertFalse(np.any(poids) or np.any(nul))
        self.assertEqual(poids.shape,(48,24))
        with self.assertRaises(ValueError):
            imiter(np.zeros(127*6*TAILLE,dtype=np.int16))

    def test_meme_appel_deux_significations(self):
        donnees = appels('apres')
        a, b = duos()[0], duos()[2]
        # 02 : coup grave de peau pour l'une, frottement grave pour l'autre.
        son, reponse, _ = prestation(a,np.array([0]),donnees,np.array([0]))
        autre, reponse2, _ = prestation(b,np.array([3]),donnees,np.array([0]))
        np.testing.assert_array_equal(son,autre)
        self.assertEqual(int(reponse[0]),0)
        self.assertEqual(int(reponse2[0]),3)

    def test_ce_que_l_absence_mesure(self):
        a = json.loads(Path('resultats.json').read_text())['duos']
        b = json.loads(Path('transmission.json').read_text())
        self.assertEqual(len(b['duos']),len(a))
        for source, copie in zip(a,b['duos']):
            self.assertEqual(source['graine'],copie['graine'])
            code = source['code']
            deja_joue = code.count(code[source['reserve']]) > 1
            self.assertEqual(copie['inedite'],32 if deja_joue else 0)
            self.assertEqual(copie['erreurs'],copie['erreurs_imitees'])
        for champ in ('accord','justesse','autre','decale'):
            self.assertAlmostEqual(b['bilan'][champ],sum(r[champ] for r in b['duos'])/12)
