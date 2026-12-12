"""Un concert mono sur stdin, des poids neufs sur stdout. Aucun accès aux duos."""
import json
import sys
import numpy as np
from oreille import spectre, TAILLE


def couleur(sons):
    # Chacun des quatre morceaux de 240 ms a un vote, quelle que soit sa force.
    return spectre(sons.reshape(-1, 4, TAILLE)).mean(axis=1)


def imiter(concert):
    tours = concert.reshape(128, 6, TAILLE)
    x = spectre(tours[:, :2]).reshape(len(tours), -1)
    y = couleur(tours[:, 2:])
    def ajuster(sons):
        return np.linalg.solve(x.T @ x + .1 * np.eye(x.shape[1]), x.T @ sons)
    return ajuster(y), ajuster(np.roll(y, 1, axis=0))


def jouer(w, spectres, soi):
    espere = spectres @ w
    return ((espere[:, None, :] - soi) ** 2).sum(axis=-1).argmin(axis=1)


if __name__ == '__main__':
    son = np.frombuffer(sys.stdin.buffer.read(), dtype='<i2')
    w, decalage = imiter(son)
    print(json.dumps([w.tolist(), decalage.tolist()], allow_nan=False))
