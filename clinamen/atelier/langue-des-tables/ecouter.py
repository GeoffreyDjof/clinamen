"""Tirage d'écoute : des rôles et des instants, pas de notes de réponse écrites."""
import base64
import json
from pathlib import Path
import wave
import numpy as np
from oreille import spectre, TAILLE
from pluie import QUESTIONS, decide
from rencontre import appels, reponses, duos, voisines
from voisine import jouer, couleur

SR = 25600
SILENCE = 0.12
# duo émetteur, demande, destinataires. 0 à 11 : une musicienne ; 12+ : sa voisine.
PARTITION = [(0,0,[0]), (0,0,[2]), (0,0,[12]),
             (1,4,[1]), (1,1,[13]), (0,0,[0,2,12])]


def edition():
    p = Path('prises')
    table = reponses('seule')[0]
    sons = appels('apres')[0]
    filtres = spectre(sons)
    soi = couleur(table)
    mains = duos()
    eleves = [w for w,_ in voisines()]

    def joue(a,q,oreilles):
        indices = decide(mains[a][0],QUESTIONS[q:q+1])[0]
        voix = sons[np.arange(2),indices]
        x = spectre(voix).reshape(1,-1)
        gestes = []
        for k in oreilles:
            if k < 12:
                m,r = decide(mains[k][1],x)[0]
                gestes.append(int(m*3+r))
            else:
                gestes.append(int(jouer(eleves[k-12],x,soi)[0]))
        return voix.flatten(), gestes

    def ecrire_tour(voix, gestes):
        suite = np.mean(table[gestes],axis=0).round().astype('<i2')
        return np.concatenate([voix,np.zeros(round(SILENCE*SR),dtype='<i2'),suite,
                               np.zeros(round(.48*SR),dtype='<i2')])

    concert = [joue(*g) for g in PARTITION]
    assert all(np.array_equal(son, concert[0][0]) for son,_ in concert)
    assert [g for _,g in concert[:3]] == [[0],[3],[6]]
    assert concert[3][1] == concert[4][1] == [4]
    tirage = np.concatenate([ecrire_tour(*c) for c in concert])
    with wave.open(str(p/'La-faute-juste.wav'),'wb') as f:
        f.setparams((1,2,SR,0,'NONE','NONE'))
        f.writeframes(tirage.astype('<i2').tobytes())
    tableauson = np.concatenate([sons.flatten(),table.flatten()]).astype('<i2')
    objet = {'sons':base64.b64encode(tableauson.tobytes()).decode(), 'bandes':filtres.tolist(),
             'soi':soi.tolist(), 'duos':[[w.tolist(),v.tolist()] for w,v in mains],
             'voisines':[w.tolist() for w in eleves], 'concert':PARTITION}
    cadre = Path('seuil.html').read_text()
    (p/'Deux-noms.html').write_text(cadre.replace('/*PRISES*/',json.dumps(objet,separators=(',',':'),allow_nan=False)))
    print({'duree':len(tirage)/SR,'reponses':[g for _,g in concert], 'crête':int(np.abs(tirage).max())})


if __name__ == '__main__':
    edition()
