import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Bois, PLACES } from './bois.mjs';
import { Chambre } from './chambre.mjs';
const lettre = (reed = 3, at = 0, kind = 'pince') => ({
  format: 'clinamen/spore-1',
  gestes: [{ kind, reed, force: 0.65, at }],
});
const silence = { format: 'clinamen/spore-1', gestes: [] };

test('la troisième bouche ne sonne qu’au croisement de deux pressions', () => {
  const ab = new Chambre(19, [lettre(), lettre(9)]).pas();
  const a = new Chambre(19, [lettre(), silence]).pas();
  const b = new Chambre(19, [silence, lettre(9)]).pas();
  assert.ok(a.pcm.some(Boolean) && b.pcm.some(Boolean));
  assert.equal(a.croisement, 0);
  assert.equal(b.croisement, 0);
  assert.ok(ab.croisement > 0.001);
  assert.ok(ab.pcm.some((v, i) => Math.abs(v - a.pcm[i] - b.pcm[i]) > 300));
});
test('couper une trame plus tôt décide si la frappe voyagera', () => {
  const a = new Chambre(1, [lettre(1, 1)]);
  a.pas();
  assert.equal(a.couper().gestes[0].at, 0);
  const s = a.pas();
  assert.equal(s.contacts[0].reed, 1);
  assert.equal(a.couper().gestes.length, 0);
  assert.equal(a.proposer({ kind: 'trait', reed: 7, force: 2 }, 9), false);
  assert.equal(a.proposer(lettre().gestes[0], Infinity), false);
  assert.equal(a.proposer(lettre().gestes[0], 15, 1), false);
  assert.equal(a.proposer(lettre(7).gestes[0], 26), true);
  assert.deepEqual(a.couper().gestes, lettre(7, 26).gestes);
});
test('une lettre vide ne relance pas une forêt morte, même après réveil à froid', () => {
  const b = new Bois(9);
  assert.ok(b.fini);
  assert.throws(() => b.planter(silence));
  assert.equal(b.pas(), null);
  assert.ok(Bois.reprendre(b.sauver()).fini);
  const id = b.planter(lettre());
  assert.ok(b.ouvrir());
  assert.equal(b.reveiller(id), false);
  const avant = b.chambre.mains;
  // Extinction condition, not an estimate of its frequency: all three
  // interrupted currents empty immediately after firing, no future contact.
  b.chambre.attente = [];
  for (const m of avant) m.reste = () => [];
  assert.deepEqual(b.couper().enfants, []);
  assert.ok(b.fini);
  assert.equal(b.image().nodes[0].etat, 'fin');
});
test('réveil autonome, terres jumelles : même son après passage par le disque', () => {
  const a = new Bois(12, [lettre(), lettre(11)]);
  a.pas();
  assert.throws(() => a.sauver());
  a.toucher(lettre(4).gestes[0]);
  a.toucher(lettre(7).gestes[0]);
  const { enfants } = a.couper();
  assert.equal(enfants.length, 2);
  const sol = a.sauver();
  assert.ok(sol.places.some((p) => p.reveil > 250));
  const b = Bois.reprendre(JSON.parse(JSON.stringify(sol)));
  const reprise = b.places.find((p) => p.id === enfants[1]);
  for (let i = 0; i < 1700 && b.places.includes(reprise); i++) {
    const x = a.pas(),
      y = b.pas();
    assert.deepEqual(x.pcm, y.pcm);
    assert.deepEqual(x.bilan, y.bilan);
    assert.ok(y.frame.nodes.length < 72 && y.frame.pending.length <= 64);
    assert.ok(b.places.length <= PLACES);
  }
  assert.ok(b.t > reprise.reveil);
  assert.ok(b.jeu.includes(reprise));
});
test('le sol refuse doublons, coordonnées hors calendrier, fruits morts et excès', () => {
  const b = new Bois(10, Array(PLACES).fill(lettre()));
  assert.throws(() => b.planter(lettre()));
  const s = b.sauver(),
    p = s.places[0];
  for (const places of [
    [p, p],
    [{ ...p, ne: 45 }],
    [{ ...p, fruit: silence }],
    [...s.places, p],
    [{ ...p, reveil: -1 }],
  ])
    assert.throws(() => Bois.reprendre({ ...s, places }));
});
test('même graine, même entrée, pas de canal de retour par le numéro de parcelle', () => {
  const x = new Bois(1, [lettre()]);
  const s = x.sauver();
  s.places[0].id = s.numero = 88;
  const y = Bois.reprendre(s);
  for (let t = 0; t < 100; t++) assert.deepEqual(x.pas().pcm, y.pas().pcm);
  assert.deepEqual(x.chambre.couper(), y.chambre.couper());
});

test('la reprise ne court-circuite pas le repos, même si on réveille ou plante', () => {
  const a = new Bois(12, [lettre(1, 8)]);
  a.pas();
  a.couper();
  const sol = a.sauver();
  const b = Bois.reprendre(sol);
  assert.throws(() => Bois.reprendre({ ...sol, repos: 10000 }));
  for (const c of [a, b]) {
    assert.ok(c.reveiller(c.places[0].id));
    c.planter(lettre(2, 5));
    while (c.t < sol.repos) assert.equal(c.pas().debut, false);
    assert.equal(c.pas().debut, true);
  }
  assert.deepEqual(a.chambre.couper(), b.chambre.couper());
});
