#!/usr/bin/env python3
"""Ce qu'un réseau attend — mesurer les relâchements avant d'en choisir un.

1. Des contextes : quelques dialogues du réseau net avec lui-même, depuis le départ (tirés ici par numpy, graine fixe :
   ce ne sont que des contextes de mesure ; la pièce, elle, tire avec le dé de Clinamen).
2. Chaque tête tue seule : de combien monte l'entropie de la loi, de combien la loi s'écarte (KL), sur ces contextes.
   Les têtes dont le silence ouvre le plus la loi sont celles qui portent l'attente du réseau sur ces suites.
3. Chaque relâchement, sur les mêmes contextes et sur ses propres dialogues :
   - entropie de la loi (bits) et masse restée dans les p degrés ;
   - accord avec le réseau net : même degré préféré, corrélation des rangs (Spearman) — une température des logits
     garde l'ordre des attentes par construction (ρ = 1) ;
   - « copie » : la probabilité du degré qui a suivi, plus tôt dans le contexte, la dernière occurrence du dernier degré
     (ce que le réseau attend parce qu'il l'a déjà entendu) ;
   - « nouveaux » : degrés à 3 % au moins dans la loi relâchée, sous 0,5 % dans la loi nette ;
   - sur ses propres dialogues : entropie moyenne, degrés distincts visités, pas pris dans une boucle.

Usage : python mesurer.py --sortie mesures.json [--depart 0 17 31 0 43] [--pas 48]
"""

import argparse
import json
import time

import numpy as np

from reseau import Reseau, DEPOT, REVISION


def spearman(a, b):
    ra = np.argsort(np.argsort(-np.asarray(a)))
    rb = np.argsort(np.argsort(-np.asarray(b)))
    return float(np.corrcoef(ra, rb)[0, 1])


def kl(p, q):
    p = np.asarray(p)
    q = np.maximum(np.asarray(q), 1e-300)
    m = p > 0
    return float((p[m] * np.log2(p[m] / q[m])).sum())


def copie(contexte, loi):
    dernier = contexte[-1]
    for i in range(len(contexte) - 2, -1, -1):
        if contexte[i] == dernier:
            return float(loi[contexte[i + 1]])
    return float("nan")


def dialogue(reseau, depart, pas, relache, graine, p):
    rng = np.random.default_rng(graine)
    ctx = list(depart)
    lois = []
    for _ in range(pas):
        r = reseau.loi(ctx, p, relache)
        lois.append((list(ctx), r))
        ctx.append(int(rng.choice(p, p=np.asarray(r["loi"]))))
    return ctx, lois


def en_boucle(suite, n=6):
    """Nombre de pas qui refont, à l'identique, les n pas qui ont précédé une occurrence antérieure (une boucle)."""
    compte = 0
    for i in range(n, len(suite)):
        fenetre = tuple(suite[i - n:i])
        avant = [j for j in range(n, i) if tuple(suite[j - n:j]) == fenetre]
        if avant and suite[avant[-1]] == suite[i]:
            compte += 1
    return compte


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--depot", default=DEPOT)
    a.add_argument("--revision", default=REVISION)
    a.add_argument("--depart", type=int, nargs="+", default=[0, 17, 31, 0, 43])
    a.add_argument("--pas", type=int, default=48)
    a.add_argument("--p", type=int, default=53)
    a.add_argument("--sortie", required=True)
    args = a.parse_args()
    t0 = time.time()
    reseau = Reseau(args.depot, args.revision)
    p = args.p

    # 1. Contextes : trois dialogues nets, un contexte tous les quatre pas
    contextes = []
    for g in (1, 2, 3):
        _, lois = dialogue(reseau, args.depart, args.pas, None, g, p)
        contextes += [c for i, (c, _) in enumerate(lois) if i % 4 == 0]
    nets = [np.asarray(reseau.loi(c, p)["loi"]) for c in contextes]
    h_net = np.mean([-(q[q > 0] * np.log2(q[q > 0])).sum() for q in nets])
    print(f"{len(contextes)} contextes, entropie nette moyenne {h_net:.3f} bits ({time.time() - t0:.0f} s)", flush=True)

    # 2. Chaque tête tue seule
    tetes = []
    for l in range(len(reseau.couches)):
        for h in range(reseau.n_tetes):
            hs, kls = [], []
            for c, q in zip(contextes, nets):
                r = reseau.loi(c, p, {"taire": [[l, h]]})
                hs.append(r["entropie"])
                kls.append(kl(q, r["loi"]))
            tetes.append({"tete": [l, h], "dH": float(np.mean(hs) - h_net), "kl": float(np.mean(kls))})
    tetes.sort(key=lambda x: -x["dH"])
    print("têtes dont le silence ouvre le plus la loi :", [(t["tete"], round(t["dH"], 3)) for t in tetes[:16]], flush=True)
    print(f"({time.time() - t0:.0f} s)", flush=True)

    # 3. Les relâchements
    n_tetes = len(tetes)
    hasard = np.random.default_rng(53)
    toutes = [t["tete"] for t in tetes]
    configs = [("net", {})]
    configs += [(f"température {t}", {"temperature": t}) for t in (1.5, 2.0, 3.0)]
    configs += [(f"netteté {v}", {"nettete": v}) for v in (0.75, 0.5, 0.35)]
    configs += [(f"taire les {k} têtes qui ouvrent le plus", {"taire": toutes[:k]}) for k in (4, 8, 16, 32)]
    for frac in (8, 4):
        choix = sorted(hasard.choice(n_tetes, n_tetes // frac, replace=False).tolist())
        configs.append((f"taire 1/{frac} des têtes au hasard", {"taire": [toutes[i] for i in choix]}))
    resultats = []
    for nom, relache in configs:
        hs, masses, top, rho, cop, nouveaux = [], [], [], [], [], []
        for c, q in zip(contextes, nets):
            r = reseau.loi(c, p, relache)
            l = np.asarray(r["loi"])
            hs.append(r["entropie"])
            masses.append(r["masse"])
            top.append(int(np.argmax(l) == np.argmax(q)))
            rho.append(spearman(q, l))
            cop.append(copie(c, l))
            nouveaux.append(int(((l >= 0.03) & (q < 0.005)).sum()))
        propres = []
        for g in (11, 12, 13):
            suite, lois = dialogue(reseau, args.depart, args.pas, relache, g, p)
            joue = suite[len(args.depart):]
            propres.append({"entropie": float(np.mean([r["entropie"] for _, r in lois])),
                            "distincts": len(set(joue)), "boucle": en_boucle(suite), "suite": joue})
        res = {
            "nom": nom, "relache": relache,
            "entropie": float(np.mean(hs)), "masse": float(np.mean(masses)),
            "memePrefere": float(np.mean(top)), "spearman": float(np.mean(rho)),
            "copie": float(np.nanmean(cop)), "nouveaux": float(np.mean(nouveaux)),
            "dialogues": propres,
        }
        resultats.append(res)
        print(f"{nom:42s} H {res['entropie']:.2f} · masse {res['masse']:.3f} · même préféré {res['memePrefere']:.2f} · "
              f"ρ {res['spearman']:.2f} · copie {res['copie']:.2f} · nouveaux {res['nouveaux']:.1f} · "
              f"dialogues : H {np.mean([d['entropie'] for d in propres]):.2f}, "
              f"distincts {np.mean([d['distincts'] for d in propres]):.1f}, boucle {np.mean([d['boucle'] for d in propres]):.1f}",
              flush=True)
    with open(args.sortie, "w") as f:
        json.dump({"fiche": reseau.fiche, "depart": args.depart, "pas": args.pas, "contextes": len(contextes),
                   "entropieNette": float(h_net), "tetes": tetes, "relachements": resultats}, f, ensure_ascii=False, indent=1)
    print(f"fini en {time.time() - t0:.0f} s", flush=True)


if __name__ == "__main__":
    main()
