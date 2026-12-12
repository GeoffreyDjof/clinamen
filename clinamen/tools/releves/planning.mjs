#!/usr/bin/env node
// Le planning des familles : un cycle de vingt-quatre relèves où chaque suite de trois familles distinctes passe une
// fois (un cycle de de Bruijn sur les 24 suites sans répétition), équilibré par place — chaque famille écrit trois
// fois le matin et trois fois le soir — et où, à chaque place, chaque famille succède une fois à chacune des trois
// autres. En rotation simple, chaque famille n'aurait qu'une place, donc qu'un instrument.
//
//   node tools/releves/planning.mjs      imprime le premier cycle trouvé (en partant de 0, 1) et le compare au publié

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLANNING } from '../../src/monde/releves.js';

export function verifierPlanning(texte) {
  const s = [...texte].map(Number);
  if (s.length !== 24 || s.some((f) => !(f >= 0 && f <= 3))) return false;
  const suites = new Set();
  for (let i = 0; i < 24; i++) {
    const t = [s[i], s[(i + 1) % 24], s[(i + 2) % 24]];
    if (new Set(t).size !== 3) return false;
    suites.add(t.join(''));
  }
  if (suites.size !== 24) return false;
  for (const place of [0, 1]) for (let f = 0; f < 4; f++) if (s.filter((x, i) => x === f && i % 2 === place).length !== 3) return false;
  const paires = new Set(s.map((f, i) => `${i % 2}:${s[(i + 22) % 24]}>${f}`));
  return paires.size === 24;
}

// Recherche en profondeur, dans l'ordre des familles : le premier cycle qui tient, en partant de 0, 1.
export function chercherPlanning() {
  const suite = [0, 1];
  const vues = new Set();
  let trouve = null;
  const essayer = () => {
    if (trouve) return;
    if (suite.length === 24) {
      const t = suite.join('');
      if (verifierPlanning(t)) trouve = t;
      return;
    }
    const [a, b] = suite.slice(-2);
    for (let c = 0; c < 4 && !trouve; c++) {
      if (c === a || c === b || vues.has(`${a}${b}${c}`)) continue;
      vues.add(`${a}${b}${c}`);
      suite.push(c);
      essayer();
      suite.pop();
      vues.delete(`${a}${b}${c}`);
    }
  };
  essayer();
  return trouve;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const t = chercherPlanning();
  console.log(`trouvé : ${t}\npublié : ${PLANNING}\n${t === PLANNING && verifierPlanning(PLANNING) ? 'identiques, contrebalancé' : 'DIFFÉRENTS'}`);
  if (t !== PLANNING) process.exit(1);
}
