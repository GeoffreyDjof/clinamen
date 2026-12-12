import { DOIGTS } from './rives.mjs';

// La ligne i inclut les silences au dénominateur, sans septième symbole.
const somme = (a) => a.reduce((x, y) => x + y, 0);
export function centrer(p) {
  const lignes = p.map(somme),
    total = somme(lignes);
  const colonnes = p.map((_, j) => somme(p.map((row) => row[j])));
  return p.map((row, i) => row.map((x, j) => (total ? x - (lignes[i] * colonnes[j]) / total : 0)));
}
export function retour(p, q) {
  return somme(p.map((row, i) => somme(row.map((v, j) => v * q[j][i])))) / DOIGTS;
}
export function comparer(duos, brut = false) {
  const [[a, b], [c, d]] = brut ? duos : duos.map((pair) => pair.map(centrer));
  const ensemble = (retour(a, b) + retour(c, d)) * 0.5;
  const croise = (retour(a, d) + retour(c, b)) * 0.5;
  return { ensemble, croise, D: ensemble - croise };
}
export function conclusion(mesures) {
  const valeurs = mesures.map(({ direct, bande }) => [direct.D, direct.D - bande.D]);
  return [0, 1].map((j) => {
    const gains = valeurs.filter((row) => row[j] > 1e-10).length;
    const moyenne = somme(valeurs.map((row) => row[j])) / mesures.length;
    return { gains, moyenne, franchi: mesures.length === 12 && gains >= 10 && moyenne >= 0.04 };
  });
}
