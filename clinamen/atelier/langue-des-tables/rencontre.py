"""B · le concert, les élèves et l'épreuve sont trois commandes distinctes."""
import json
import subprocess
import sys
from pathlib import Path
import numpy as np
from oreille import TAILLE, spectre
from contraste import contraste
from voisine import jouer, couleur

D = Path('prises')


def appels(nom):
    return np.fromfile(D/(nom+'.pcm'), dtype='<i2').reshape(-1, 2, 3, TAILLE)


def reponses(nom):
    return np.fromfile(D/(nom+'.pcm'), dtype='<i2').reshape(-1, 9, 4*TAILLE)


def duos():
    data = json.loads(Path('duos.json').read_text())
    if len(data) != 12:
        raise ValueError('Douze duos attendus.')
    return [(np.array(a), np.array(b)) for a,b in data]


def prestation(poids, cibles, banque, j):
    from pluie import QUESTIONS, decide
    a, b = poids
    phrases = decide(a, QUESTIONS[cibles])
    son = banque[j[:, None], np.arange(2), phrases]
    x = spectre(son).reshape(len(j), -1)
    # Ce geste est l'interprétation réellement produite, pas la bonne réponse.
    recu = decide(b, x) @ np.array([3, 1])
    return son.reshape(len(j), -1), recu, x


def enregistrer():
    banque = appels('concert')
    gestes = reponses('repons')
    for k, duo in enumerate(duos()):
        rng = np.random.default_rng(4300+k)
        q = rng.permutation(np.tile(np.delete(np.arange(9), k%9), 16))
        son, recu, _ = prestation(duo, q, banque, np.arange(128))
        suite = gestes[rng.integers(len(gestes), size=len(q)), recu]
        np.concatenate([son, suite], axis=1).astype('<i2').tofile(D/f'table-{k}.pcm')


def apprendre():
    for k in range(12):
        with open(D/f'table-{k}.pcm', 'rb') as f:
            # Le numéro n'est même pas un argument de la main. Pas de scores,
            # de jeu à reconstituer ou de lecture du fichier de poids initial.
            brut = subprocess.check_output([sys.executable, 'voisine.py'], stdin=f)
        (D/f'voisine-{k}.json').write_bytes(brut)


def voisines():
    return [np.array(json.loads((D/f'voisine-{k}.json').read_bytes())) for k in range(12)]


def mesurer():
    banque = appels('apres')
    soi = couleur(reponses('seule'))
    eleves = voisines()
    resultats = []
    for k, duo in enumerate(duos()):
        q = np.repeat(np.arange(9), 32)
        j = np.tile(np.arange(32), 9)
        _, recu, x = prestation(duo, q, banque, j)
        imite, temoin = [jouer(w, x, soi) for w in eleves[k]]
        autres = [(jouer(w, x, soi)==recu).mean() for i,(w,_) in enumerate(eleves) if i!=k]
        err = recu != q
        resultats.append(dict(graine=1701+k, accord=float((imite==recu).mean()),
            justesse=float((imite==q).mean()), decale=float((temoin==recu).mean()),
            autre=float(np.mean(autres)), inedite=int((imite==recu)[q==k%9].sum()),
            erreurs=int(err.sum()), erreurs_imitees=int((imite==recu)[err].sum())))
    stats = contraste([(r['accord'],r['decale']) for r in resultats])
    for cle in ('accord','justesse','decale','autre'):
        stats[cle] = float(np.mean([r[cle] for r in resultats]))
    for cle in ('inedite','erreurs','erreurs_imitees'):
        stats[cle] = sum(r[cle] for r in resultats)
    Path('transmission.json').write_text(json.dumps({'duos':resultats,'bilan':stats}, indent=2)+'\n')
    print(json.dumps(stats, indent=2))


if __name__ == '__main__':
    commandes = {'concert':enregistrer, 'apprendre':apprendre, 'mesurer':mesurer}
    if len(sys.argv)!=2 or sys.argv[1] not in commandes:
        sys.exit('Usage : python3 rencontre.py concert | apprendre | mesurer')
    commandes[sys.argv[1]]()
