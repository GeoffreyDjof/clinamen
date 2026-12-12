import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Bois, PLACES } from './bois.mjs';
import { pathToFileURL } from 'node:url';
import { fruit } from './fruit.mjs';

export const origine = JSON.parse(readFileSync(new URL('./temoins/b.json', import.meta.url)));
export function sansMain() {
  const f = fruit(origine);
  f.gestes = f.gestes.filter((g) => !(g.kind === 'retient' && g.at === 7));
  return f;
}
// Do not call a change of pressure an additional onset. Detect the first
// change of emitted action (incl. silence); these bodies have identical laws
// and sensory histories until the removed touch would have damped string 2.
export function paire(seed, options = {}) {
  const a = new Bois(seed, [origine], options),
    b = new Bois(seed, [sansMain()], options);
  let signal = null,
    geste = null,
    pression = null,
    p = 0,
    q = 0;
  const lire = (x) => x.decisions.map((g) => [g.id, g.kind, g.reed]);
  for (let t = 0; t < 100; t++) {
    const x = a.pas(),
      y = b.pas();
    if (signal === null && !Buffer.from(x.pcm.buffer).equals(Buffer.from(y.pcm.buffer))) signal = t;
    if (pression === null && JSON.stringify(x.decisions) !== JSON.stringify(y.decisions))
      pression = t;
    if (!geste && JSON.stringify(lire(x)) !== JSON.stringify(lire(y)))
      geste = { t, avec: lire(x), sans: lire(y) };
    if (t >= 7 && t < 12)
      for (let k = 0; k < x.pcm.length; k++) {
        p += x.pcm[k] ** 2;
        q += y.pcm[k] ** 2;
      }
  }
  return { seed, signal, pression, geste, rapportDB: Math.round(1000 * Math.log10(p / q)) / 100 };
}
export function traversee(seed, nuits, options = {}, noter = () => {}) {
  const b = new Bois(seed, [origine], options),
    profondeur = new Map([[1, 0]]);
  let max = 0,
    cycle = 0,
    greffes = 0,
    pertes = 0,
    fourches = 0,
    anciennes = 0,
    courants = 0,
    contacts = 0,
    activite = 0,
    oreilles = 0;
  const lois = {},
    empreinte = createHash('sha256');
  while (!b.fini && cycle < nuits) {
    const { bilan: l, frame, pcm, debut } = b.pas();
    empreinte.update(new Uint8Array(pcm.buffer));
    if (debut) for (const p of b.jeu) anciennes = Math.max(anciennes, b.t - 1 - p.ne);
    if (frame.ear[3] > 0.005) activite++;
    if (frame.croisement > 0) oreilles++;
    if (!l) continue;
    cycle++;
    const niveau = 1 + Math.max(...l.parents.map((i) => profondeur.get(i)));
    for (const i of l.parents) profondeur.delete(i);
    for (const i of l.enfants) {
      profondeur.set(i, niveau);
      max = Math.max(max, niveau);
    }
    if (profondeur.size !== b.places.length || profondeur.size > PLACES || !Number.isFinite(max))
      throw Error('rupture de parenté');
    if (l.parents.length === 2) greffes++;
    if (l.enfants.length === 2) fourches++;
    if (!l.enfants.length) pertes++;
    contacts += l.gestes;
    courants += l.courants;
    const cle = l.peaux.join('');
    lois[cle] = (lois[cle] || 0) + 1;
    noter(l, b);
  }
  return {
    seed,
    nuits: cycle,
    t: b.t,
    greffes,
    fourches,
    pertes,
    veille: b.places.length,
    max,
    anciennes,
    courants,
    contacts,
    activite,
    oreilles,
    lois,
    sha256: empreinte.digest('hex'),
  };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const dest = new URL('./tirage/', import.meta.url);
  mkdirSync(dest, { recursive: true });
  const famille = {};
  for (const [nom, opt] of Object.entries({
    vivantes: {},
    fixes: { plastic: false },
    sourdes: { deaf: true },
  })) {
    const v = (famille[nom] = Array.from({ length: 12 }, (_, i) => paire(53 + i, opt)));
    console.log(nom, v.filter((x) => x.geste).length, '/12', JSON.stringify(v[0]));
  }
  const mille = traversee(53, 1000, {}, (l, b) => {
    if (l.nuit <= 12)
      console.log(l.nuit, l.t, l.peaux.join(''), l.parents.join('+'), '→', l.enfants.join(','));
    if (l.nuit % 100 === 0 || b.fini) {
      console.log(l.nuit, b.places.length);
      writeFileSync(new URL('hiver-long.json', dest), JSON.stringify(b.sauver()) + '\n');
    }
  });
  console.log(JSON.stringify(mille));
  writeFileSync(new URL('etude.json', dest), JSON.stringify({ mille, famille }, null, 2) + '\n');
}
