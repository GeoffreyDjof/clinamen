#!/usr/bin/env python3
"""Ce qu'un réseau attend — le réseau.

Un petit modèle de langue à poids ouverts, chargé par MLX, entend une suite de degrés d'un tempérament écrits comme des
nombres (« 0, 17, 31, 0, 43, ») et rend sa loi du degré suivant : la vraisemblance de la chaîne de chaque degré suivie
de la virgule qui la clôt (« 31, », pour que « 3 » ne soit pas le début de « 31 »), ramenée à 1 sur les p degrés.
Un degré peut faire plusieurs jetons : on additionne leurs logarithmes. Le texte ne contient que ces nombres, précédés
du séparateur de documents du modèle : aucune consigne, aucun mot.

Relâchements (voir mesurer.py, qui les compare) :
  - « temperature » τ : les logits de chaque jeton divisés par τ ;
  - « nettete » ν : dans chaque tête, les scores d'attention multipliés par ν avant le softmax (ν < 1 : une attention
    moins nette, où chaque position écoute davantage toutes les autres) ;
  - « taire » : la sortie des têtes nommées ([couche, tête], comptées depuis 0) mise à zéro avant la projection de sortie ;
    une couche ou une tête hors du réseau lève une erreur.

Serveur (dialogue.mjs le lance) : une requête JSON par ligne sur l'entrée standard, une réponse par ligne.
  {"contexte": [0, 17, 31], "p": 53, "relache": {"temperature": 1, "nettete": 1, "taire": []}}
  → {"loi": [p probabilités], "masse": …, "entropie": …}
  « masse » : la probabilité, pour le réseau (relâché s'il l'est), que la suite soit l'un des p degrés et sa virgule.
La première ligne écrite est la fiche du modèle : dépôt, révision, licence, taille.

Usage : python reseau.py [--depot allenai/OLMo-2-0425-1B] [--revision <sha>] [--verifier]
Dépendances : mlx, mlx-lm, huggingface_hub (Apple Silicon).
"""

import argparse
import json
import math
import sys

import numpy as np
import mlx.core as mx
import mlx.nn as nn
from mlx.utils import tree_flatten
from mlx_lm import load
from mlx_lm.models.cache import make_prompt_cache

DEPOT = "allenai/OLMo-2-0425-1B"
REVISION = "a1847dff35000b4271fa70afc5db10fd29fedbdf"


def telecharger(depot, revision):
    from huggingface_hub import HfApi, snapshot_download

    chemin = snapshot_download(depot, revision=revision)
    info = HfApi().model_info(depot, revision=revision)
    carte = info.card_data.to_dict() if info.card_data else {}
    return chemin, info.sha, carte.get("license")


class Taire(nn.Module):
    """La projection de sortie d'une attention, dont certaines têtes ont été tues."""

    def __init__(self, projection, masque):
        super().__init__()
        self.projection = projection
        self.masque = masque

    def __call__(self, x):
        return self.projection(x * self.masque)


def log_softmax(x, axis=-1):
    return x - mx.logsumexp(x, axis=axis, keepdims=True)


def tetes_par_couche(taire, n_couches, n_tetes):
    """Les têtes à taire ([couche, tête], comptées depuis 0), rangées par couche. Une couche ou une tête hors du réseau
    lève une erreur : sinon elle ne tairait rien, sans le dire."""
    par_couche = {}
    for couche, tete in taire:
        couche, tete = int(couche), int(tete)
        if not (0 <= couche < n_couches and 0 <= tete < n_tetes):
            raise ValueError(f"tête [{couche}, {tete}] hors du réseau ({n_couches} couches de {n_tetes} têtes)")
        par_couche.setdefault(couche, []).append(tete)
    return par_couche


class Reseau:
    def __init__(self, depot=DEPOT, revision=REVISION, precision="float32"):
        chemin, sha, licence = telecharger(depot, revision)
        self.modele, self.tok = load(chemin)
        if precision == "float32":
            self.modele.set_dtype(mx.float32)
        self.modele.eval()
        self.couches = self.modele.layers
        self.n_tetes = self.couches[0].self_attn.n_heads
        self.echelles = [c.self_attn.scale for c in self.couches]
        self.projections = [c.self_attn.o_proj for c in self.couches]
        self.cle_relache = None
        self.tau = 1.0
        hf = self.tok._tokenizer
        sep = hf.bos_token_id if hf.bos_token_id is not None else hf.eos_token_id
        self.separateur = [sep] if sep is not None else []
        import mlx_lm

        self.fiche = {
            "depot": depot,
            "revision": sha,
            "licence": licence,
            "parametres": sum(v.size for _, v in tree_flatten(self.modele.parameters())),
            "couches": len(self.couches),
            "tetes": self.n_tetes,
            "precision": precision,
            "separateur": hf.convert_ids_to_tokens(self.separateur),
            "mlx": mx.__version__,
            "mlx_lm": mlx_lm.__version__,
        }

    # ------------------------------------------------------------------------------------------------ relâchement

    def relacher(self, relache):
        relache = relache or {}
        cle = json.dumps(relache, sort_keys=True)
        if cle == self.cle_relache:
            return
        nu = float(relache.get("nettete", 1.0))
        # Tout se vérifie avant de toucher au réseau : une demande fausse lève une erreur sans le laisser à demi relâché.
        par_couche = tetes_par_couche(relache.get("taire", []), len(self.couches), self.n_tetes)
        for i in par_couche:
            # Les sorties des têtes entrent dans o_proj l'une après l'autre, chacune sur la même largeur.
            largeur = self.projections[i].weight.shape[1]
            if largeur % self.n_tetes:
                raise ValueError(f"couche {i} : largeur {largeur} non divisible en {self.n_tetes} têtes")
        for i, c in enumerate(self.couches):
            attention = c.self_attn
            attention.scale = self.echelles[i] * nu
            if i in par_couche:
                largeur = self.projections[i].weight.shape[1]
                d = largeur // self.n_tetes
                masque = np.ones(largeur, dtype=np.float32)
                for h in par_couche[i]:
                    masque[h * d:(h + 1) * d] = 0.0
                attention.o_proj = Taire(self.projections[i], mx.array(masque))
            else:
                attention.o_proj = self.projections[i]
        self.tau = float(relache.get("temperature", 1.0))
        self.cle_relache = cle

    # ------------------------------------------------------------------------------------------------ la loi

    def jetons(self, texte):
        return self.tok._tokenizer.encode(texte, add_special_tokens=False)

    def suites(self, contexte, p):
        """Les jetons du contexte, et ceux de chaque degré qui le continue (sa chaîne et sa virgule)."""
        base = ", ".join(str(int(d)) for d in contexte) + ("," if contexte else "")
        ids = self.separateur + self.jetons(base)
        suites = []
        for k in range(p):
            tout = self.separateur + self.jetons(base + (f" {k}," if contexte else f"{k},"))
            if tout[: len(ids)] != ids:
                raise ValueError(f"le degré {k} change les jetons du contexte : découpage non additif")
            suites.append(tout[len(ids):])
        return ids, suites

    def vraisemblances(self, contexte, p, relache=None):
        """Logarithme (naturel) de la probabilité de chaque degré et de sa virgule, pour le réseau (relâché)."""
        self.relacher(relache)
        ids, suites = self.suites(contexte, p)
        cache = make_prompt_cache(self.modele)
        logits = self.modele(mx.array([ids]), cache=cache)
        lp0 = log_softmax(logits[0, -1].astype(mx.float32) / self.tau)
        n = max(len(s) for s in suites)
        premiers = mx.array([s[0] for s in suites])
        ll = mx.take(lp0, premiers)
        if n > 1:
            # Le contexte est lu une fois ; son cache est recopié pour les p suites, lues ensemble.
            for c in cache:
                c.keys = mx.repeat(c.keys, p, axis=0)
                c.values = mx.repeat(c.values, p, axis=0)
            entree = np.zeros((p, n - 1), dtype=np.int32)
            cibles = np.zeros((p, n - 1), dtype=np.int32)
            poids = np.zeros((p, n - 1), dtype=np.float32)
            for k, s in enumerate(suites):
                for j in range(len(s) - 1):
                    entree[k, j] = s[j]
                    cibles[k, j] = s[j + 1]
                    poids[k, j] = 1.0
            sortie = self.modele(mx.array(entree), cache=cache)
            lps = log_softmax(sortie.astype(mx.float32) / self.tau, axis=-1)
            pris = mx.take_along_axis(lps, mx.array(cibles)[..., None], axis=-1)[..., 0]
            ll = ll + (pris * mx.array(poids)).sum(axis=-1)
        mx.eval(ll)
        return np.array(ll, dtype=np.float64)

    def vraisemblances_une_a_une(self, contexte, p, relache=None):
        """La même chose, sans cache partagé : chaque suite lue entière (contrôle de vraisemblances())."""
        self.relacher(relache)
        ids, suites = self.suites(contexte, p)
        ll = []
        for s in suites:
            tout = ids + s
            logits = self.modele(mx.array([tout]))[0].astype(mx.float32)
            lps = log_softmax(logits / self.tau)
            v = 0.0
            for j, jeton in enumerate(s):
                v += float(lps[len(ids) - 1 + j, jeton])
            ll.append(v)
        return np.array(ll, dtype=np.float64)

    def loi(self, contexte, p=53, relache=None):
        ll = self.vraisemblances(contexte, p, relache)
        m = ll.max()
        e = np.exp(ll - m)
        loi = e / e.sum()
        entropie = float(-(loi[loi > 0] * np.log2(loi[loi > 0])).sum())
        return {"loi": loi.tolist(), "masse": float(np.exp(ll).sum()), "entropie": entropie}


def servir(reseau):
    print(json.dumps({"pret": True, **reseau.fiche}, ensure_ascii=False), flush=True)
    for ligne in sys.stdin:
        ligne = ligne.strip()
        if not ligne:
            continue
        try:
            q = json.loads(ligne)
            r = reseau.loi(q["contexte"], int(q.get("p", 53)), q.get("relache"))
            print(json.dumps(r), flush=True)
        except Exception as e:  # la réponse dit l'erreur : dialogue.mjs s'arrête dessus
            print(json.dumps({"erreur": repr(e)}, ensure_ascii=False), flush=True)


def main():
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    a.add_argument("--depot", default=DEPOT)
    a.add_argument("--revision", default=REVISION)
    a.add_argument("--precision", default="float32", choices=["float32", "bfloat16"])
    a.add_argument("--verifier", action="store_true", help="compare la lecture groupée à la lecture une à une, puis sort")
    args = a.parse_args()
    reseau = Reseau(args.depot, args.revision, args.precision)
    if args.verifier:
        print(json.dumps(reseau.fiche, ensure_ascii=False))
        for contexte, relache in [([0, 17, 31, 0, 43], None), ([0, 17, 31, 0, 43, 0, 17], {"nettete": 0.5}),
                                  ([0, 31], {"temperature": 2.0, "taire": [[1, 0], [3, 2]]})]:
            g = reseau.vraisemblances(contexte, 53, relache)
            u = reseau.vraisemblances_une_a_une(contexte, 53, relache)
            r = reseau.loi(contexte, 53, relache)
            haut = np.argsort(-np.array(r["loi"]))[:5]
            print(json.dumps({"contexte": contexte, "relache": relache, "ecart_max": float(np.abs(g - u).max()),
                              "masse": r["masse"], "entropie": r["entropie"],
                              "attendus": [[int(k), round(r["loi"][k], 4)] for k in haut]}))
        return
    servir(reseau)


if __name__ == "__main__":
    main()
