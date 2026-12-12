import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as attendre } from 'node:timers/promises';
import { scene } from './clairiere.mjs';
import { Bois } from './bois.mjs';
const graine = {
  format: 'clinamen/spore-1',
  gestes: [{ at: 17, kind: 'halo', reed: 3, force: 0.51 }],
};

test('la régie continue sans fauteuil et deux processus peuvent échanger un fruit', async (t) => {
  const bois = new Bois(11, [graine, graine]);
  let sol;
  const s = await scene({
    bois,
    port: 0,
    salle: '<html lang="fr">',
    noter: (x) => {
      sol = x;
    },
  });
  t.after(() => s.fermer());
  const lire = (cle) => fetch(s.origine + '/' + cle);
  const poster = async (cle, session, obj) => {
    const r = await fetch(s.origine + '/' + cle, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Clinamen': session },
      body: JSON.stringify(obj),
    });
    await r.text();
    return r.status;
  };
  await attendre(130);
  const o = await (await lire('ecouter')).json();
  assert.ok(o.t >= 2 && o.jeu);
  assert.match(await (await lire('')).text(), /data-direct/);
  assert.equal(
    (await fetch(s.origine + '/ecouter', { headers: { Origin: 'https://example.com' } })).status,
    403,
  );
  assert.equal(await poster('planter', 'faux', graine), 403);
  assert.equal(await poster('planter', o.session, { ...graine, id: 5 }), 422);
  assert.equal(
    await poster('toucher', o.session, { ...graine.gestes[0], at: o.t - 1, nuit: o.nuit }),
    409,
  );
  assert.equal(
    await poster('toucher', o.session, { ...graine.gestes[0], at: o.t + 210, nuit: o.nuit }),
    201,
  );
  await attendre(190);
  assert.equal(await poster('planter', o.session, graine), 201);
  const bouture = await (await lire('bouture')).json();
  assert.equal(bouture.format, 'clinamen/spore-2');
  s.fermer();
  const bilan = await s.fin;
  assert.equal(bilan.places, 0);
  assert.ok(!bilan.erreur);
  assert.ok(Bois.reprendre(sol).places.some((p) => p.fruit.gestes.some((g) => g.at > 100)));
});

test('la borne de 400 concerne le délai, pas la date absolue après un hiver', async (t) => {
  const { readFileSync } = await import('node:fs');
  const sol = JSON.parse(readFileSync(new URL('./temoins/apres-le-film.json', import.meta.url)));
  const bois = Bois.reprendre(sol);
  while (!bois.chambre && bois.t <= sol.repos) bois.pas();
  const salle = await scene({ bois, port: 0, salle: '' });
  t.after(() => salle.fermer());
  const ecoute = await (await fetch(salle.origine + '/ecouter')).json();
  assert.ok(ecoute.t > 400 && ecoute.jeu);
  const appel = async (at) => {
    const r = await fetch(salle.origine + '/toucher', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Clinamen': ecoute.session },
      body: JSON.stringify({ nuit: ecoute.nuit, at, cote: 0, kind: 'pince', reed: 6, force: 0.6 }),
    });
    await r.text();
    return r.status;
  };
  assert.equal(await appel(ecoute.t + 800), 409);
  assert.equal(await appel(ecoute.t + 80), 201);
});
