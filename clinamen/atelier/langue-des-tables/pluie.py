"""Deux politiques indépendantes. Rien de la demande ne traverse l'oreille."""
from pathlib import Path
import hashlib
import json
import sys
import numpy as np
from contraste import contraste

PRISES = Path('prises')
CIBLES = np.array([(a, b) for a in range(3) for b in range(3)])
I = np.eye(3)
QUESTIONS = I[CIBLES].reshape(9, 6)
GRAINES = range(1701, 1713)
TAILLE = 6144


def spectre(pcm):
    """Dernier axe : une pince mono. 24 bandes logarithmiques, norme par son."""
    if pcm.shape[-1] != TAILLE:
        raise ValueError('Il faut 240 ms de son à 25 600 Hz.')
    a = np.abs(np.fft.rfft(pcm.astype(float) * np.hanning(TAILLE), axis=-1))
    b = np.rint(np.geomspace(10, 1400, 25)).astype(int)
    x = np.sqrt(np.add.reduceat(a[..., :b[-1]] ** 2, b[:-1], axis=-1))
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-12)


def banque(phase):
    n = {'jeu': 96, 'gel': 32}[phase]
    return np.fromfile(PRISES / (phase + '.pcm'), dtype='<i2').reshape(n, 2, 3, TAILLE)


def entendre(sons, phrases, prises):
    # sons est le cache des spectres. Seul l'aiguillage de la table connaît les indices.
    return sons[prises[:, None], np.arange(2), phrases].reshape(len(phrases), -1)


class Main:
    """Deux sorties catégorielles, chacune connectée à TOUTES les entrées."""
    def __init__(self, rng, dim):
        self.rng = rng
        self.w = rng.normal(0, .13, size=(dim, 6))
        self.m = self.v = 0

    def tente(self, x):
        self.x = x
        z = (x @ self.w).reshape(-1, 2, 3)
        q = np.exp(z - z.max(-1, keepdims=True))
        self.p = q / q.sum(-1, keepdims=True)
        tirage = self.rng.random((*q.shape[:2], 1))
        self.actes = (tirage > self.p.cumsum(-1)[..., :2]).sum(-1)
        return self.actes

    def apprend(self, score, tour, tours):
        # REINFORCE : un score global, pas d'erreur par propriété, ni rétropropagation
        # entre réseaux. Baseline : moyenne des autres essais du lot. Adam en montée.
        avantage = (score - score.mean()) * (len(score) / (len(score) - 1))
        delta = (I[self.actes] - self.p) * avantage[:, None, None]
        h = -np.log(self.p)
        beta = .04 * (1 - tour / tours) + .005
        delta += beta * self.p * (h - (self.p * h).sum(-1, keepdims=True))
        g = self.x.T @ delta.reshape(-1, 6) / len(score)
        self.m = .9 * self.m + .1 * g
        self.v = .999 * self.v + .001 * g * g
        self.w += .025 * (self.m / (1 - .9**tour)) / (np.sqrt(self.v / (1 - .999**tour)) + 1e-8)


def apprendre(seed, sons, tours=2000):
    a, b, c = [np.random.default_rng(s) for s in np.random.SeedSequence(seed).spawn(3)]
    appel, reponse = Main(a, 6), Main(b, 2 * sons.shape[-1])
    prive = (seed - 1701) % 9
    vues = np.delete(np.arange(9), prive)
    for tour in range(1, tours+1):
        q = c.choice(vues, size=32)
        prises = c.integers(len(sons), size=len(q))
        phrase = appel.tente(QUESTIONS[q])
        gestes = reponse.tente(entendre(sons, phrase, prises))
        score = (gestes == CIBLES[q]).mean(axis=1)
        appel.apprend(score, tour, tours)
        reponse.apprend(score, tour, tours)
    return appel.w, reponse.w


def decide(w, x):
    return (x @ w).reshape(-1, 2, 3).argmax(-1)


def facteurs(phrases):
    # Lecture a posteriori : bijection sur toute la grille, pas seulement 8 réussites.
    for ordre in [(0, 1), (1, 0)]:
        if all(len({(v[i], p[j]) for v, p in zip(CIBLES, phrases)}) == 3 and
               len(set(phrases[:, j])) == 3 for j, i in enumerate(ordre)):
            return list(ordre)
    return None


def epreuve(poids, pcm):
    q = np.repeat(np.arange(9), len(pcm))
    j = np.tile(np.arange(len(pcm)), 9)
    attendu = CIBLES[q]
    resultats = []
    for k, (a, b) in enumerate(poids):
        grille = decide(a, QUESTIONS)
        # On reconstruit les entrées de test en PCM, pas à partir du cache d'apprentissage.
        appels = pcm[j[:, None], np.arange(2), grille[q]]
        x = spectre(appels).reshape(len(q), -1)
        propre = decide(b, x)
        juste = (propre == attendu).all(-1)
        brouille = [np.all(propre == CIBLES[(q+d) % 9], axis=1).mean() for d in range(1, 9)]
        voisins = [float((decide(w, x) == attendu).all(-1).mean()) for _, w in poids]
        muet = decide(b, spectre(np.zeros_like(appels)).reshape(len(q), -1))
        sauf = k % 9
        resultats.append(dict(graine=1701+k, reserve=sauf, code=grille.tolist(),
            facteurs=facteurs(grille), naturel=float(juste.mean()),
            vues=float(juste[q != sauf].mean()), neuve=int(juste[q == sauf].sum()),
            substitutions=float(np.mean(brouille)), silence=float((muet == attendu).all(-1).mean()),
            croises=float(np.mean(voisins[:k]+voisins[k+1:])), matrice=voisins))
    stats = contraste([(r['naturel'], r['substitutions']) for r in resultats])
    stats.update({cle: float(np.mean([r[cle] for r in resultats]))
                  for cle in ('naturel','vues','substitutions','croises','silence')})
    stats['distincts'] = len({str(r['code']) for r in resultats})
    stats['seuil_neuf'] = sum(r['neuve'] >= 24 for r in resultats)
    stats['separables'] = sum(r['facteurs'] is not None for r in resultats)
    stats['constante'] = 1/9
    return {'duos': resultats, 'bilan': stats}


def ecrire(nom, obj):
    Path(nom).write_text(json.dumps(obj, ensure_ascii=False, indent=2, allow_nan=False)+'\n')


if __name__ == '__main__':
    # Deux exécutions distinctes, aucun chargement de la banque de gel en entraînement.
    if sys.argv[1:] == ['jouer']:
        sons = spectre(banque('jeu'))
        poids = []
        for seed in GRAINES:
            a, b = apprendre(seed, sons)
            poids.append([a.tolist(), b.tolist()])
            print('Gel', seed, flush=True)
        ecrire('prises/poids.json', poids)
    elif sys.argv[1:] == ['mesurer']:
        brut = (PRISES / 'poids.json').read_bytes()
        poids = [(np.array(a), np.array(b)) for a,b in json.loads(brut)]
        if len(poids) != len(GRAINES):
            raise ValueError('Ne retirer aucun duo.')
        res = epreuve(poids, banque('gel'))
        res.update(numpy=np.__version__, poids_sha256=hashlib.sha256(brut).hexdigest())
        ecrire('resultats.json', res)
        print(json.dumps(res['bilan'], indent=2))
    else:
        sys.exit('Usage : python3 pluie.py jouer | mesurer')
