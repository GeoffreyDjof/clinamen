// Phonétique française (et latine) pour le chœur formantique.
// Convertit un texte en syllabes { texte, consonnes, voyelle, coda }.

export const VOYELLES = ['a', 'é', 'è', 'i', 'o', 'ɔ', 'ou', 'u', 'eu', 'e', 'an', 'on', 'in'];
export const CONSONNES = ['p', 't', 'k', 'b', 'd', 'g', 'f', 's', 'ch', 'v', 'z', 'j', 'm', 'n', 'l', 'r'];

const MONOSYLLABES_E = new Set(['je', 'me', 'te', 'se', 'le', 'de', 'ne', 'ce', 'que']);
const LETTRES_VOYELLES = new Set(['a', 'à', 'â', 'e', 'é', 'è', 'ê', 'ë', 'i', 'î', 'ï', 'o', 'ô', 'œ', 'u', 'ù', 'û', 'y']);
const CONSONNES_MUETTES_FINALES = new Set(['t', 'd', 's', 'x', 'z', 'p']);

function estVoyelleLettre(ch) {
  return Boolean(ch && LETTRES_VOYELLES.has(ch));
}

function nettoyerMot(mot) {
  return mot
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-zàâäéèêëîïôöùûüÿçœæ ]+/g, ' ')
    .trim();
}

function extraireConsonnes(bloc, finDeMot, suivantEstVoyelle) {
  const res = [];
  let i = 0;
  while (i < bloc.length) {
    const c = bloc[i];
    const next = bloc[i + 1] || '';

    // Doublons (ll, mm, tt, ss...)
    if (c === next && c !== 'c') {
      if (c === 's') {
        res.push('s');
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (c === 'c' && next === 'h') {
      res.push('ch');
      i += 2;
    } else if (c === 'p' && next === 'h') {
      res.push('f');
      i += 2;
    } else if (c === 'g' && next === 'n') {
      res.push('n');
      i += 2;
    } else if (c === 'q' && next === 'u') {
      res.push('k');
      i += 2;
    } else if (c === 'g' && next === 'u' && suivantEstVoyelle) {
      res.push('g');
      i += 2;
    } else if (c === 'h') {
      i += 1; // h muet
    } else if (c === 'ç') {
      res.push('s');
      i += 1;
    } else if (c === 'c') {
      if (suivantEstVoyelle && (next === 'e' || next === 'i' || next === 'y' || i === bloc.length - 1)) {
        // Vérifier lettre suivante hors bloc si fin de bloc géré par appelant
        res.push('k');
      } else {
        res.push('k');
      }
      i += 1;
    } else if (c === 'x') {
      if (!finDeMot) {
        res.push('k', 's');
      }
      i += 1;
    } else if (c === 'q') {
      res.push('k');
      i += 1;
    } else if (c === 'w') {
      res.push('v');
      i += 1;
    } else if (CONSONNES.includes(c)) {
      if (finDeMot && i === bloc.length - 1 && CONSONNES_MUETTES_FINALES.has(c)) {
        // Consonne finale muette en français
      } else {
        res.push(c);
      }
      i += 1;
    } else {
      i += 1;
    }
  }
  return res;
}

function mapperConsonneAvantVoyelle(cons, voyelleSuivanteBrute) {
  if (!cons.length || !voyelleSuivanteBrute) return cons;
  const premiere = voyelleSuivanteBrute[0];
  const douce = premiere === 'e' || premiere === 'é' || premiere === 'è' || premiere === 'ê' || premiere === 'i' || premiere === 'î' || premiere === 'y';
  if (!douce) return cons;
  return cons.map((c, idx) => {
    if (idx === cons.length - 1 && c === 'k' && voyelleSuivanteBrute._origineC) return 's';
    if (idx === cons.length - 1 && c === 'g' && !voyelleSuivanteBrute._origineGU) return 'j';
    return c;
  });
}

function lireVoyelle(mot, i) {
  const reste = mot.slice(i);
  const apres = (len) => mot[i + len] || '';
  const estNasaleSuivante = (len) => {
    const c1 = mot[i + len] || '';
    const c2 = mot[i + len + 1] || '';
    if (c1 !== 'n' && c1 !== 'm') return false;
    // Pas nasal si suivi d'une voyelle ou d'un autre n/m (ex: année, aime, homme)
    if (estVoyelleLettre(c2) || c2 === 'n' || c2 === 'm') return false;
    return true;
  };

  // Trigrammes / quadgrammes
  if (reste.startsWith('eau')) return { voyelle: 'o', len: 3 };
  if (reste.startsWith('oeu') || reste.startsWith('œu')) return { voyelle: 'eu', len: reste.startsWith('oeu') ? 3 : 2 };
  if ((reste.startsWith('ain') || reste.startsWith('ein') || reste.startsWith('aim')) && !estVoyelleLettre(apres(3)) && apres(3) !== 'n' && apres(3) !== 'm') {
    return { voyelle: 'in', len: 3 };
  }
  if (reste.startsWith('ien') && !estVoyelleLettre(apres(3)) && apres(3) !== 'n') {
    return { voyelle: 'in', len: 3 };
  }
  if (reste.startsWith('oin') && !estVoyelleLettre(apres(3)) && apres(3) !== 'n') {
    return { voyelle: 'in', len: 3 };
  }

  // Digrammes nasaux (an, am, en, em, on, om, in, im, un, um, yn, ym)
  if ((reste.startsWith('a') || reste.startsWith('e')) && estNasaleSuivante(1)) {
    // Attention : "ent" final muet pour verbes? On garde "an" pour simplicité sauf si géré en fin de mot
    return { voyelle: 'an', len: 2 };
  }
  if (reste.startsWith('o') && estNasaleSuivante(1)) {
    return { voyelle: 'on', len: 2 };
  }
  if ((reste.startsWith('i') || reste.startsWith('u') || reste.startsWith('y')) && estNasaleSuivante(1)) {
    return { voyelle: 'in', len: 2 };
  }

  // Digrammes oraux
  if (reste.startsWith('ou') || reste.startsWith('où') || reste.startsWith('oû')) return { voyelle: 'ou', len: 2 };
  if (reste.startsWith('au')) return { voyelle: 'o', len: 2 };
  if (reste.startsWith('ai') || reste.startsWith('ei') || reste.startsWith('aî')) return { voyelle: 'è', len: 2 };
  if (reste.startsWith('eu') || reste.startsWith('eû')) return { voyelle: 'eu', len: 2 };
  if (reste.startsWith('oi')) return { voyelle: 'a', len: 2, glide: 'ou' };
  if (reste.startsWith('ui')) return { voyelle: 'i', len: 2 };
  if (reste.startsWith('œ')) return { voyelle: 'eu', len: 1 };

  // Final -er / -ez → é (ex: brûler, chanter)
  if ((reste === 'er' || reste === 'ez') && i > 0) {
    return { voyelle: 'é', len: 2 };
  }

  // Monogrammes
  const c = reste[0];
  if (c === 'é') return { voyelle: 'é', len: 1 };
  if (c === 'è' || c === 'ê' || c === 'ë') return { voyelle: 'è', len: 1 };
  if (c === 'a' || c === 'à' || c === 'â') return { voyelle: 'a', len: 1 };
  if (c === 'i' || c === 'î' || c === 'ï' || c === 'y') return { voyelle: 'i', len: 1 };
  if (c === 'ô') return { voyelle: 'o', len: 1 };
  if (c === 'o') {
    // o ouvert (ɔ) devant consonne prononcée dans la même syllabe (ex: porte, mort, corps, sol)
    const c1 = apres(1);
    const c2 = apres(2);
    if (c1 && !estVoyelleLettre(c1) && ((c2 && !estVoyelleLettre(c2)) || (c1 === 'r' || c1 === 'l'))) {
      return { voyelle: 'ɔ', len: 1 };
    }
    return { voyelle: 'o', len: 1 };
  }
  if (c === 'u' || c === 'ù' || c === 'û') return { voyelle: 'u', len: 1 };
  if (c === 'e') {
    // e devant deux consonnes ou consonne finale prononcée (ex: nec, certa, terre, mer) → è
    const c1 = apres(1);
    const c2 = apres(2);
    if (c1 && !estVoyelleLettre(c1) && c2 && !estVoyelleLettre(c2) && c1 !== 'h' && c2 !== 'h') {
      return { voyelle: 'è', len: 1 };
    }
    if (c1 && !estVoyelleLettre(c1) && !c2 && !CONSONNES_MUETTES_FINALES.has(c1)) {
      return { voyelle: 'è', len: 1 };
    }
    return { voyelle: 'e', len: 1, muetPossible: true };
  }

  return null;
}

function phonetiserMot(mot, estDernierDuVers) {
  if (!mot) return [];

  // Cas particulier : monosyllabe en -e (que, je, le, de...)
  if (MONOSYLLABES_E.has(mot)) {
    const cons = extraireConsonnes(mot.slice(0, -1), false, true);
    return [{ texte: mot, consonnes: cons, voyelle: 'e', coda: [] }];
  }

  // Découpage en alternance consonnes / voyelles
  const tokens = [];
  let i = 0;
  while (i < mot.length) {
    if (estVoyelleLettre(mot[i])) {
      const v = lireVoyelle(mot, i);
      if (v) {
        tokens.push({ type: 'V', ...v, brut: mot.slice(i, i + v.len), debut: i, fin: i + v.len });
        i += v.len;
        continue;
      }
    }
    const debut = i;
    while (i < mot.length && !estVoyelleLettre(mot[i])) {
      // qu + voyelle : absorber le u avec le q
      if (mot[i] === 'q' && mot[i + 1] === 'u' && estVoyelleLettre(mot[i + 2])) {
        i += 2;
        break;
      }
      if (mot[i] === 'g' && mot[i + 1] === 'u' && (mot[i + 2] === 'e' || mot[i + 2] === 'i' || mot[i + 2] === 'é' || mot[i + 2] === 'è')) {
        i += 2;
        break;
      }
      i += 1;
    }
    tokens.push({ type: 'C', brut: mot.slice(debut, i), debut, fin: i });
  }

  // Compter les voyelles
  const indicesV = tokens.map((t, idx) => (t.type === 'V' ? idx : -1)).filter((idx) => idx >= 0);
  if (indicesV.length === 0) return [];

  // Gérer le 'e' final muet (ou '-es' final)
  // Règle (§5) : e final muet ignoré sauf si dernier vocable du vers chanté (ou unique voyelle).
  const dernierVIdx = indicesV[indicesV.length - 1];
  const dernierV = tokens[dernierVIdx];
  const apresDernierV = tokens.slice(dernierVIdx + 1);
  const estEFinalMuet =
    indicesV.length > 1 &&
    dernierV.muetPossible &&
    (apresDernierV.length === 0 || (apresDernierV.length === 1 && apresDernierV[0].brut === 's'));

  let avaitEFinalSupprime = false;
  if (estEFinalMuet && !estDernierDuVers) {
    // Supprimer ce e muet final (mais conserver la consonne qui le précède comme coda prononcée!)
    tokens.splice(dernierVIdx, tokens.length - dernierVIdx);
    avaitEFinalSupprime = true;
  } else if (estEFinalMuet && estDernierDuVers && apresDernierV.length === 1 && apresDernierV[0].brut === 's') {
    tokens.splice(dernierVIdx + 1, 1);
  }

  // Assembler en syllabes
  const syllabes = [];
  let pendingCons = [];
  let pendingBrutC = '';

  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k];
    if (tok.type === 'C') {
      const estFin = k === tokens.length - 1;
      const suivant = tokens[k + 1];
      let cons = extraireConsonnes(tok.brut, estFin && !avaitEFinalSupprime, Boolean(suivant && suivant.type === 'V'));
      // C doux / G doux devant e, i, y
      if (suivant && suivant.type === 'V') {
        const prem = suivant.brut[0];
        const douce = 'eéèêëiîïy'.includes(prem);
        if (douce && tok.brut.endsWith('c') && cons[cons.length - 1] === 'k') {
          cons[cons.length - 1] = 's';
        }
        if (douce && tok.brut.endsWith('g') && !tok.brut.endsWith('gu') && cons[cons.length - 1] === 'g') {
          cons[cons.length - 1] = 'j';
        }
        // s intervocalique → z
        if (tok.brut === 's' && syllabes.length > 0) {
          cons = ['z'];
        }
      }
      if (estFin && syllabes.length > 0) {
        // Coda de la dernière syllabe
        syllabes[syllabes.length - 1].coda.push(...cons);
        syllabes[syllabes.length - 1].texte += tok.brut;
      } else if (syllabes.length > 0 && cons.length > 1 && suivant && suivant.type === 'V') {
        // Partager groupe de consonnes entre coda précédente et attaque suivante (sauf pl, tr, br, cr, fl, gr, vr...)
        const couple = cons.slice(-2).join('');
        const indivisible = ['pr', 'tr', 'kr', 'br', 'dr', 'gr', 'fr', 'vr', 'pl', 'kl', 'bl', 'gl', 'fl'].includes(couple);
        if (indivisible) {
          syllabes[syllabes.length - 1].coda.push(...cons.slice(0, -2));
          pendingCons = cons.slice(-2);
        } else {
          syllabes[syllabes.length - 1].coda.push(...cons.slice(0, -1));
          pendingCons = cons.slice(-1);
        }
        pendingBrutC = tok.brut;
      } else {
        pendingCons.push(...cons);
        pendingBrutC += tok.brut;
      }
    } else {
      syllabes.push({
        texte: pendingBrutC + tok.brut,
        consonnes: pendingCons,
        voyelle: tok.voyelle,
        coda: [],
      });
      pendingCons = [];
      pendingBrutC = '';
    }
  }

  return syllabes;
}

export function phonetiser(texte) {
  if (!texte || typeof texte !== 'string') return [];
  // Découper par vers (/ ou sauts de ligne) pour reconnaître les fins de vers
  const vers = texte.split(/[\/\n]+/).map((v) => v.trim()).filter(Boolean);
  const toutes = [];

  for (const v of vers) {
    const propre = nettoyerMot(v);
    if (!propre) continue;
    const mots = propre.split(/\s+/).filter(Boolean);
    for (let m = 0; m < mots.length; m++) {
      const estDernierDuVers = m === mots.length - 1;
      const syls = phonetiserMot(mots[m], estDernierDuVers);
      toutes.push(...syls);
    }
  }

  return toutes;
}
