#!/usr/bin/env python3
"""Ce qu'un réseau attend — les garde-fous de reseau.py, essayés sans modèle.

Aucun modèle n'est chargé : un réseau factice a la forme d'OLMo 2 1B (16 couches de 16 têtes, largeur 2048). Les
modules lourds (numpy, mlx, mlx_lm) sont remplacés par des leurres quand ils manquent : les contrôles essayés ici n'en
ont pas besoin.

Usage (depuis clinamen/) : python3 tools/attente/test_reseau.py
"""

import importlib
import json
import os
import sys
import types
import unittest

ICI = os.path.dirname(os.path.abspath(__file__))


def leurre(nom, **attributs):
    try:
        importlib.import_module(nom)
    except ImportError:
        module = types.ModuleType(nom)
        module.__dict__.update(attributs)
        sys.modules[nom] = module
        parent, _, feuille = nom.rpartition(".")
        if parent:
            setattr(sys.modules[parent], feuille, module)


leurre("numpy")
leurre("mlx")
leurre("mlx.core")
leurre("mlx.nn", Module=object)
leurre("mlx.utils", tree_flatten=None)
leurre("mlx_lm", load=None)
leurre("mlx_lm.models")
leurre("mlx_lm.models.cache", make_prompt_cache=None)
sys.dont_write_bytecode = True  # aucun __pycache__ laissé dans l'outil
sys.path.insert(0, ICI)
import reseau  # noqa: E402


def factice(largeur=2048, couches=16, tetes=16):
    """Un réseau sans poids : relacher() n'y touche qu'aux échelles de l'attention et aux projections de sortie."""
    r = object.__new__(reseau.Reseau)
    r.projections = [types.SimpleNamespace(weight=types.SimpleNamespace(shape=(2048, largeur))) for _ in range(couches)]
    r.couches = [types.SimpleNamespace(self_attn=types.SimpleNamespace(scale=1.0, o_proj=p)) for p in r.projections]
    r.n_tetes = tetes
    r.echelles = [1.0] * couches
    r.cle_relache = None
    r.tau = 1.0
    return r


class TetesTues(unittest.TestCase):
    def intact(self, r):
        self.assertIsNone(r.cle_relache)
        for c, p in zip(r.couches, r.projections):
            self.assertEqual(c.self_attn.scale, 1.0)
            self.assertIs(c.self_attn.o_proj, p)

    def test_une_tete_hors_du_reseau_leve_une_erreur_avant_de_toucher_au_reseau(self):
        for taire in ([[0, 16]], [[3, -1]], [[12, 7], [4, 16]]):
            r = factice()
            with self.assertRaisesRegex(ValueError, "hors du réseau"):
                r.relacher({"nettete": 0.5, "taire": taire})
            self.intact(r)

    def test_une_couche_hors_du_reseau_leve_une_erreur_avant_de_toucher_au_reseau(self):
        for taire in ([[16, 0]], [[-1, 0]]):
            r = factice()
            with self.assertRaisesRegex(ValueError, "hors du réseau"):
                r.relacher({"nettete": 0.5, "taire": taire})
            self.intact(r)

    def test_une_largeur_que_les_tetes_ne_partagent_pas_leve_une_erreur(self):
        r = factice(largeur=2050)
        with self.assertRaisesRegex(ValueError, "non divisible"):
            r.relacher({"nettete": 0.5, "taire": [[3, 15]]})
        self.intact(r)

    def test_les_tetes_du_plan_publie_sont_dans_le_reseau(self):
        with open(os.path.join(ICI, "plan.json"), encoding="utf-8") as f:
            plan = json.load(f)
        for partie in plan["parties"]:
            taire = partie["relache"].get("taire", [])
            par_couche = reseau.tetes_par_couche(taire, 16, 16)
            self.assertEqual(sorted([c, t] for c, ts in par_couche.items() for t in ts), sorted(taire))


if __name__ == "__main__":
    unittest.main()
