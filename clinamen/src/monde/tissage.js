// Tisser le monde : des pages compilées, posées bout à bout sur l'axe de l'heure universelle.
// Hors ligne (vérification à heure fixe) comme en jeu sans fin, c'est la même opération : chaque événement d'une
// page reçoit l'instant UTC où il sonne. Entrer au milieu, c'est ne garder que ce qui commence après l'entrée :
// on reconstruit les événements, pas leur passé audio.

import { compilerPage } from './loi.js';

// Les événements d'une page, datés en secondes depuis « origineMs » (ms UTC). Leur identifiant porte la page.
export function evenementsDePage(compile, page, dureeDePage, origineMs) {
  const debut = (page * dureeDePage * 1000 - origineMs) / 1000;
  return compile.evenements.map((e) => ({
    ...e,
    t: debut + e.t,
    tNominal: debut + (e.tNominal ?? e.t),
    id: `p${page}.${e.id}`,
    page,
    ...(e.ecart?.parent && { ecart: { ...e.ecart, parent: `p${page}.${e.ecart.parent}` } }),
  }));
}

// Le fondu d'entrée : on entre dans un lieu qui sonnait déjà.
export function fonduDEntree(duree = 3) {
  return { t: 0, tNominal: 0, dur: duree, organe: 'fondu', notes: [], texte: null, syllabes: null, params: { valeur: { de: 0, a: 1 } }, ecart: { cents: 0, dt: 0, devie: false, collision: false, parent: null }, id: 'entrée' };
}

// Le monde de « debutMs » (ms UTC) pendant « duree » secondes, tel que l'entend qui entre à cet instant.
// Rend une compilation au sens du moteur ({ ok, meta, evenements, duree, stats }) et les pages traversées.
// options.sans : une place rendue muette (épreuve de l'ablation). options.fondu : durée du fondu d'entrée (0 : aucun).
export function tisser(loi, debutMs, duree, { sans = null, fondu = 3 } = {}) {
  const dureeMs = loi.dureeDePage * 1000;
  const premiere = Math.floor(debutMs / dureeMs);
  // La dernière page commencée avant la fin (exclue) — juste aussi pour une fin entre deux millisecondes.
  const derniere = Math.ceil((debutMs + duree * 1000) / dureeMs) - 1;
  const pages = [];
  const evenements = fondu > 0 ? [fonduDEntree(fondu)] : [];
  for (let page = premiere; page <= derniere; page++) {
    const { etat, compile } = compilerPage(loi, page, { sans });
    if (!compile.ok) return { ok: false, erreurs: compile.erreurs, evenements: [], pages, duree: 0, meta: compile.meta };
    pages.push({ page, etat, compile });
    for (const e of evenementsDePage(compile, page, loi.dureeDePage, debutMs)) {
      if (e.t >= duree) continue;
      if (e.t >= 0) evenements.push(e);
      // Ce qui règle la lumière ne sonne pas : entré au milieu d'une page, on en retrouve l'état.
      else if (e.organe === 'lumiere' && e.dur === 0) evenements.push({ ...e, t: 0, tNominal: 0 });
    }
  }
  evenements.sort((a, b) => a.t - b.t);
  const meta = { ...pages[0].compile.meta, duree, graine: loi.graine };
  return {
    ok: true,
    erreurs: [],
    meta,
    evenements,
    pages,
    duree,
    stats: { nbEvenements: evenements.length, nbDevies: evenements.filter((e) => e.ecart?.devie && !e.ecart?.collision).length, nbCollisions: evenements.filter((e) => e.ecart?.collision).length },
  };
}
