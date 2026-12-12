"""Perception commune, sans modèle, cibles ou états de jeu."""
import numpy as np

TAILLE = 6144


def spectre(pcm):
    """Dernier axe : une pince mono. 24 bandes logarithmiques, norme par son."""
    if pcm.shape[-1] != TAILLE:
        raise ValueError('Il faut 240 ms de son à 25 600 Hz.')
    a = np.abs(np.fft.rfft(pcm.astype(float) * np.hanning(TAILLE), axis=-1))
    b = np.rint(np.geomspace(10, 1400, 25)).astype(int)
    x = np.sqrt(np.add.reduceat(a[..., :b[-1]] ** 2, b[:-1], axis=-1))
    return x / np.maximum(np.linalg.norm(x, axis=-1, keepdims=True), 1e-12)
