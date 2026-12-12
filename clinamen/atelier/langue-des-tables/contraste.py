def contraste(paires):
    """Test exact unilatéral du gain naturel moins contrôle, par dyade.
    Sous H0, les dyades sont indépendantes et les signes des différences
    non nulles sont équiprobables conditionnellement à leurs amplitudes.
    La p-valeur inclut les égalités ; les zéros restent dans la moyenne.
    Les calculs utilisent les valeurs numériques exactes fournies, y compris
    la représentation binaire des flottants, sans tolérance arbitraire.
    Ce test ne démontre ni causalité ni existence d'une convention.
    """
    from decimal import Decimal
    from fractions import Fraction
    from math import lcm
    from numbers import Real

    def score(x):
        if isinstance(x, bool) or not isinstance(x, (Real, Decimal)):
            raise TypeError("Chaque score doit être un nombre réel.")
        if isinstance(x, Decimal) and not x.is_finite():
            raise ValueError("Chaque score doit être fini.")
        if not 0 <= x <= 1:
            raise ValueError("Chaque score doit être fini et dans [0, 1].")
        return Fraction(x)

    if not isinstance(paires, list):
        raise TypeError("Une liste de couples est attendue.")
    n = len(paires)
    if not 1 <= n <= 16:
        raise ValueError("Il faut entre 1 et 16 dyades.")
    ecarts = []
    for paire in paires:
        if not isinstance(paire, (tuple, list)) or len(paire) != 2:
            raise ValueError("Chaque dyade doit fournir exactement deux scores.")
        ecarts.append(score(paire[0]) - score(paire[1]))

    echelle = lcm(*(d.denominator for d in ecarts))
    entiers = [int(d * echelle) for d in ecarts]
    observe = sum(entiers)
    sommes = [0]
    for d in entiers:
        if d:
            sommes = [s + signe for s in sommes for signe in (d, -d)]
    p = sum(s >= observe for s in sommes) / len(sommes)
    return {"n": n, "gain": float(Fraction(observe, n * echelle)),
            "p": p, "positifs": sum(d > 0 for d in entiers)}
