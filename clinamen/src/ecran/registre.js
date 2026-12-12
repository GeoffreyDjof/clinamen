// Le registre des relèves : ce qui a été écrit, et par qui. Les noms des familles sont ici, pas à l'oreille.
// En tête : la consigne, les réglages, le planning, les comptes par famille, la phrase retenue. Puis une entrée par
// relève passée, la plus récente d'abord : l'heure, la place, la loi entendue, la famille et l'essai retenu, la loi
// écrite mot pour mot, les opérations appliquées, pour un rejet le texte et l'erreur, la part d'héritage.
// Fonctions pures : elles rendent du texte ; l'écran (src/ecran/monde.js) le pose.

import {
  consigne, FAMILLES, NOMS_DES_FAMILLES, PLANNING, RELEVES, PERMUTATIONS, SEUIL_DE_PERMUTATION, instantDeLaReleve, placeDuRang,
  partDHeritage,
} from '../monde/releves.js';

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const pourcent = (x) => `${Math.round(100 * x)} %`;
const virgule = (x, chiffres = 2) => x.toFixed(chiffres).replace('.', ',');

export function dateDeLaReleve(rang) {
  const d = new Date(instantDeLaReleve(rang));
  return `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${d.getUTCHours()} h UTC`;
}

// Les relèves passées à l'instant « ms » : celles dont l'heure est venue (0 avant 2027, 730 après).
export function relevesPassees(ms) {
  let n = 0;
  while (n < RELEVES && instantDeLaReleve(n) <= ms) n++;
  return n;
}

// L'en-tête : rend une liste de { titre, texte }. « bilan » est celui que la construction a calculé (src/generated).
export function teteDuRegistre(bilan, reglages, releves) {
  const familles = FAMILLES.map((f) => {
    const c = bilan.familles[f];
    return `${NOMS_DES_FAMILLES[f]} (${f}) : ${c.nees} nées sur ${c.releves} relèves, ${c.essais} essais${c.heritage === null ? '' : ` · héritage moyen ${pourcent(c.heritage)}`}`;
  });
  const t = bilan.total;
  const p = bilan.permutation;
  return [
    { titre: 'La consigne', texte: consigne('<la loi entendue>', reglages?.consigne) },
    { titre: 'Les réglages', texte: reglages ? `ollama ${reglages.ollama} · température ${virgule(reglages.options.temperature, 1)} · contexte ${reglages.options.num_ctx} · ${Object.entries(reglages.modeles).map(([m, d]) => `${m} ${d.slice(0, 12)}`).join(' · ')} · graine : ${reglages.graine.split(' — ')[0]}` : '—' },
    { titre: 'Le planning', texte: `${PLANNING} (0 ${NOMS_DES_FAMILLES[FAMILLES[0]]}, 1 ${NOMS_DES_FAMILLES[FAMILLES[1]]}, 2 ${NOMS_DES_FAMILLES[FAMILLES[2]]}, 3 ${NOMS_DES_FAMILLES[FAMILLES[3]]}), une relève par chiffre, en boucle` },
    { titre: 'Les familles', texte: [`${t.nees} nées sur ${t.releves} relèves écrites, ${t.mortNees} mort-nées.`, ...familles].join('\n') },
    {
      titre: 'Ce que la pièce en dit',
      texte: `« ${bilan.phrase} »${p ? ` — test de permutation à place égale sur la part d’héritage (${p.points} naissances dont la mère a été entendue, ${PERMUTATIONS} permutations) : p = ${virgule(p.p, 4)}, seuil ${virgule(SEUIL_DE_PERMUTATION)}.` : ''}`,
    },
    { titre: 'Passées', texte: `${releves} relève${releves > 1 ? 's' : ''} sur ${RELEVES}` },
  ];
}

// L'entrée d'une relève écrite (loi.ecrite(rang)) : rend une liste de lignes.
export function entreeDuRegistre(e) {
  const lignes = [`${dateDeLaReleve(e.rang)} · ${placeDuRang(e.rang)} · ${e.id}`];
  lignes.push(`entendu : ${e.entendue ? e.entendue.replace(/\n/g, ' ⏎ ') : 'rien'}`);
  for (const x of e.essais) {
    const famille = `${NOMS_DES_FAMILLES[e.famille]}, essai ${x.essai + 1}`;
    if (x.ok) {
      lignes.push(`${famille} — écrit : ${x.ecrit.join(' ⏎ ')}`);
      lignes.push(`opérations : ${x.operations.join(', ')} · nom : ${x.nom.join(' ')}`);
      const h = partDHeritage(e);
      lignes.push(`née : ${x.gestes.length} gestes, ${virgule(x.bits)} bits${h === null ? '' : ` · héritage ${pourcent(h)}`}`);
    } else {
      lignes.push(`${famille} — rejeté : ${x.texte.trim().replace(/\s*\n\s*/g, ' ⏎ ')} — ${x.cause}`);
    }
  }
  if (!e.nee) lignes.push('mort-née : l’orgue se tait, la place reste vide un jour');
  return lignes;
}
