// L'horloge du monde : état = f(UTC, graine du monde). Pure, sans horloge lue, à accès direct.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { etatDuMonde, etatDeLaPage, CYCLES, REGIONS, USURE, CELLULE } from '../src/monde/horloge.js';

const LOI = {
  graine: 6018,
  dureeDePage: 60,
  manieres: { matin: ['merle', 'alouette', 'grive'], soir: ['hulotte', 'engoulevent', 'rossignol'] },
  empreinte: 'essai',
};
const H = 3600000;
const JOUR = 24 * H;
const T0 = Date.UTC(2027, 0, 1);
const etat = (ms) => etatDuMonde(ms, LOI);
const pgcd = (a, b) => (b === 0 ? a : pgcd(b, a % b));

test('le module ne lit aucune horloge : ni Date, ni performance, ni hasard libre', () => {
  const dossier = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'monde');
  for (const f of fs.readdirSync(dossier).filter((x) => x.endsWith('.js'))) {
    const texte = fs.readFileSync(path.join(dossier, f), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(texte, /\bDate\b|performance\.now|Math\.random/, `src/monde/${f} doit recevoir l’heure, pas la lire`);
  }
});

test('même état pour tout fuseau : l’heure est une adresse UTC', () => {
  const ms = Date.parse('2027-01-01T14:32:07Z');
  assert.equal(Date.parse('2027-01-01T23:32:07+09:00'), ms);
  const reference = JSON.stringify(etat(ms));
  const fuseau = process.env.TZ;
  try {
    for (const tz of ['Asia/Tokyo', 'Europe/Paris', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
      process.env.TZ = tz;
      assert.equal(JSON.stringify(etat(ms)), reference, `fuseau ${tz}`);
    }
  } finally {
    if (fuseau === undefined) delete process.env.TZ;
    else process.env.TZ = fuseau;
  }
  const e = etat(ms);
  assert.deepEqual(e.heureUTC, { h: 14, m: 32, s: 7 });
  assert.equal(e.region.nom, 'simulacres');
  assert.equal(e.phase, 7);
});

test('accès direct : une page lointaine se calcule sans parcourir les précédentes, par son seul numéro', () => {
  const e = etat(T0 + 5 * H);
  for (const saut of [1, 1440, 1e6, 4e8]) {
    const loin = etatDeLaPage(e.page + saut, LOI);
    assert.equal(loin.page, e.page + saut);
    assert.equal(JSON.stringify(loin), JSON.stringify(etat((e.page + saut) * 60000)));
  }
  // Tout instant d'une même page donne la même page à compiler.
  const debut = e.page * 60000;
  for (const d of [0, 1, 999, 30000, 59999]) {
    assert.deepEqual(etat(debut + d).optionsDeCompilation, e.optionsDeCompilation);
    assert.equal(etat(debut + d).phase, d / 1000);
  }
  assert.equal(e.adresse.texte, `monde:essai/6018/${e.page}`);
  assert.deepEqual({ graine: e.adresse.graine, page: e.adresse.page }, { graine: 6018, page: e.page });
});

test('il y a toujours une aînée et une cadette, chacune à sa place', () => {
  for (let i = 0; i < 4000; i++) {
    const ms = T0 + i * 1234567;
    const [ainee, cadette] = etat(ms).lignees;
    assert.equal(ainee.role, 'aînée');
    assert.equal(cadette.role, 'cadette');
    assert.ok(cadette.age >= 0 && cadette.age < 12 * H, `cadette âgée de ${cadette.age / H} h`);
    assert.ok(ainee.age >= 12 * H && ainee.age < 24 * H, `aînée âgée de ${ainee.age / H} h`);
    assert.equal(ainee.age - cadette.age, 12 * H);
    assert.notEqual(ainee.place, cadette.place);
    assert.equal(ainee.rang + 1, cadette.rang);
    assert.equal(new Set(ainee.nom).size, 3);
    assert.equal(ainee.degres.slice().sort((a, b) => a - b).join(), '0,2,3,5,7,9,10');
    assert.ok(LOI.manieres[ainee.place].includes(ainee.maniere));
    // Né à 6 h : place du matin ; né à 18 h : place du soir.
    const heureDeNaissance = ((cadette.naissance % JOUR) + JOUR) % JOUR;
    assert.equal(heureDeNaissance, cadette.place === 'matin' ? 6 * H : 18 * H);
  }
});

test('continuité aux frontières de page, de région et de jour : rien ne repart de zéro', () => {
  const identite = (e) => e.lignees.map((l) => `${l.rang}:${l.graine}:${l.place}:${l.maniere}:${l.degres}`).join('|');
  for (const [nom, bord] of [['page', T0 + 14 * H + 32 * 60000], ['région', T0 + 8 * H], ['jour', T0 + JOUR], ['jour suivant', T0 + 2 * JOUR]]) {
    const avant = etat(bord - 1);
    const apres = etat(bord);
    assert.equal(apres.page, avant.page + 1, nom);
    assert.equal(avant.phase, 59.999, nom);
    assert.equal(apres.phase, 0, nom);
    assert.equal(identite(apres), identite(avant), `${nom} : les mêmes lignées, sans renaissance`);
    for (let i = 0; i < 2; i++) assert.equal(apres.lignees[i].age - avant.lignees[i].age, 1, `${nom} : l’âge court`);
    for (const cycle of ['souffle', 'registre', 'densite']) {
      const pas = Math.abs(apres.cycles[cycle].valeur - avant.cycles[cycle].valeur);
      assert.ok(pas > 0 && pas <= 2 / CYCLES[cycle] + 1e-12, `${nom} : le cycle « ${cycle} » avance d’un pas, sans saut`);
    }
  }
  assert.equal(etat(T0 + 8 * H - 1).region.nom, 'clinamen');
  assert.equal(etat(T0 + 8 * H).region.nom, 'mémoire');
  assert.equal(etat(T0 + 8 * H).optionsDeCompilation.choixImposes.seuil, 'mémoire');
  assert.equal(etat(T0 + 8 * H + 60000).optionsDeCompilation.choixImposes.seuil, 'aucun');
  assert.equal(etat(T0 + JOUR).jour, etat(T0 + JOUR - 1).jour + 1);
  assert.deepEqual(REGIONS.map((_, i) => etat(T0 + i * 4 * H).region.nom), REGIONS);
});

test('la relève, à 6 h et à 18 h : une mort, une naissance, et la survivante inchangée', () => {
  for (let j = 0; j < 40; j++) {
    for (const heure of [6, 18]) {
      const bord = T0 + j * JOUR + heure * H;
      const veille = etat(bord - 1);
      const releve = etat(bord);
      const suite = etat(bord + 60000);
      assert.equal(etat(bord - 60001).heure, 'ordinaire');
      assert.equal(veille.heure, 'veille');
      assert.equal(releve.heure, 'relève');
      assert.equal(suite.heure, 'ordinaire');
      const survivante = veille.lignees[1];
      const morte = veille.lignees[0];
      const nee = releve.lignees[1];
      // La cadette devient l'aînée ; elle garde sa graine, sa place, sa manière, sa loi — et sa génération.
      assert.equal(releve.lignees[0].graine, survivante.graine);
      assert.equal(releve.lignees[0].place, survivante.place);
      assert.equal(releve.lignees[0].generation, survivante.generation, 'aucune usure à douze heures juste');
      assert.equal(releve.lignees[0].age, 12 * H);
      assert.equal(nee.age, 0);
      assert.equal(nee.generation, 0);
      assert.equal(nee.place, morte.place);
      assert.equal(nee.place, heure === 6 ? 'matin' : 'soir');
      assert.notEqual(nee.graine, morte.graine);
      // La nouvelle lignée n'attaque pas encore ; c'est encore la survivante qui écoute.
      const choix = releve.optionsDeCompilation.choixImposes;
      assert.equal(choix[nee.place], 'naissante');
      assert.equal(choix.répond, survivante.place);
      assert.equal(veille.optionsDeCompilation.choixImposes.répond, survivante.place);
      assert.equal(Object.keys(releve.optionsDeCompilation.naissances).length, 1);
      // À la page suivante elle a sa manière, et c'est elle, la cadette, qui répond.
      assert.equal(suite.optionsDeCompilation.choixImposes[nee.place], nee.maniere);
      assert.equal(suite.optionsDeCompilation.choixImposes.répond, nee.place);
      // Le geste de la survivante doit être le même des deux côtés : mêmes nombres pour sa loi, voix pleine.
      const sienne = (e) => Object.fromEntries(Object.entries(e.optionsDeCompilation.variables).filter(([cle]) => cle.includes(survivante.place) && !cle.startsWith('écho')));
      assert.deepEqual(sienne(releve), sienne(veille));
      assert.equal(veille.optionsDeCompilation.variables[`coups-${survivante.place}`], 60 / CELLULE);
    }
  }
  assert.ok(!USURE.includes(12) && !USURE.includes(24) && USURE.length === 12, 'douze générations par vie, aucune à douze heures juste');
  assert.deepEqual(USURE.slice().sort((a, b) => a - b), USURE);
});

test('l’usure suit l’âge de la lignée, et rien d’autre', () => {
  const naissance = T0 + 6 * H;
  const attendues = [[0, 0], [4.4, 0], [4.5, 1], [8.5, 2], [12, 2], [12.5, 3], [13.5, 4], [21.4, 11], [21.5, 12], [23.99, 12]];
  for (const [heures, generation] of attendues) {
    const e = etat(naissance + heures * H);
    const lignee = e.lignees.find((l) => l.naissance === naissance);
    assert.equal(lignee.generation, generation, `${heures} h`);
    assert.equal(e.optionsDeCompilation.variables[`usure-${lignee.place}`], generation);
  }
});

test('le temps qu’il fait : trois cycles sans mesure commune, ni entre eux ni avec le jour', () => {
  const periodes = Object.values(CYCLES);
  const pagesParJour = 1440;
  for (const p of periodes) {
    assert.equal(pgcd(p, pagesParJour), 1, `${p} et le jour`);
    for (let d = 2; d * d <= p; d++) assert.notEqual(p % d, 0, `${p} doit être premier`);
  }
  // Sur une année de jours fictifs, à la même heure, les phases ne reviennent jamais au même point.
  for (const heure of [0, 6, 14.5]) {
    const vues = new Set();
    for (let j = 0; j < 366; j++) {
      const c = etat(T0 + j * JOUR + heure * H).cycles;
      vues.add(`${c.souffle.phase}/${c.registre.phase}/${c.densite.phase}`);
    }
    assert.equal(vues.size, 366, `à ${heure} h`);
  }
  // Rien d'indexé sur l'heure n'entre dans le temps qu'il fait : il ne dépend que du numéro de page.
  const v = etat(T0 + 5 * H).optionsDeCompilation.variables;
  assert.ok(v.météo >= 0.04 && v.météo <= 0.26);
  assert.ok(v.grain >= 0.05 && v.grain <= 0.25);
});

test('deux jours consécutifs, à la même heure, ne donnent pas les mêmes options — graines et lignées mises à part', () => {
  // On ne compare que ce qui vient du temps qu'il fait : ni les graines, ni ce qui en dérive (noms, manières, souffle).
  const temps = (e) => {
    const v = e.optionsDeCompilation.variables;
    return JSON.stringify([v.météo, v.grain, v.voile, v['écho-matin'], v['écho-soir']]);
  };
  for (let j = 0; j < 365; j++) {
    for (const heure of [3, 9.25, 14.5333, 22]) {
      const a = etat(T0 + j * JOUR + heure * H);
      const b = etat(T0 + (j + 1) * JOUR + heure * H);
      assert.notEqual(temps(a), temps(b), `jours ${j} et ${j + 1}, ${heure} h`);
      assert.equal(a.region.nom, b.region.nom);
      assert.notEqual(a.optionsDeCompilation.graine, b.optionsDeCompilation.graine);
    }
  }
});

test('le souffle d’une voix tient dans la page ; la graine d’une page ne dépend que de son numéro', () => {
  const graines = new Set();
  for (let p = 0; p < 3000; p++) {
    const e = etatDeLaPage(29979000 + p, LOI);
    const v = e.optionsDeCompilation.variables;
    graines.add(e.optionsDeCompilation.graine);
    for (const [place, decalage] of [['matin', 0], ['soir', 2]]) {
      const coups = v[`coups-${place}`];
      const depart = v[`départ-${place}`];
      assert.ok(Number.isInteger(coups) && coups >= 1 && coups <= 10);
      assert.equal((depart - decalage) % CELLULE, 0);
      assert.ok(depart >= decalage && depart + coups * CELLULE <= 60 + decalage);
    }
  }
  assert.equal(graines.size, 3000);
});

test('une loi dont la page ne divise pas quatre heures est refusée ; une loi sans manière aussi', () => {
  assert.throws(() => etatDuMonde(T0, { ...LOI, dureeDePage: 54 }), /doit diviser quatre heures/);
  assert.throws(() => etatDuMonde(T0, { ...LOI, manieres: { matin: ['merle'], soir: [] } }), /au moins une manière pour la place « soir »/);
  assert.throws(() => etatDuMonde(T0, { dureeDePage: 60, manieres: LOI.manieres }), /doit donner sa graine/);
});

test('la page dure une minute : la grille de l’horloge est écrite pour soixante secondes', () => {
  // 48 s divise quatre heures, mais la relève tirerait ses coups du fond jusqu'à 54 s, hors de la page ; 64 s divise
  // quatre heures et non six : la relève tomberait au milieu d'une page. Ni l'une ni l'autre n'est une page du monde.
  for (const duree of [48, 64, 120, 30]) {
    assert.throws(() => etatDuMonde(T0, { ...LOI, dureeDePage: duree }), /la page dure une minute/, `${duree} s`);
  }
  assert.doesNotThrow(() => etatDuMonde(T0, { ...LOI, dureeDePage: 60 }));
});
