// Le jeu sans fin : l'ordonnanceur du monde, mené à la main (horloge et carte son simulées, un tic à la fois).

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireLoi, compilerPage } from '../src/monde/loi.js';
import { JeuSansFin } from '../src/monde/jeu.js';
import { creerCacheBorne } from '../src/monde/cache.js';
import { creerCacheFonderie } from '../src/son/fonderie.js';
import { Ordonnanceur } from '../src/son/ordonnanceur.js';

const SOURCE = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'oeuvres', 'monde', 'monde.clinamen'), 'utf8');
const LOI = lireLoi(SOURCE);
const T0 = Date.UTC(2027, 0, 1, 14, 31, 0);
const PAGE = Math.floor(T0 / 60000);

// Un monde de poche : l'heure et la carte son avancent ensemble, sauf quand le test les sépare.
function monter(entree, { callbacks = {} } = {}) {
  const horloges = { utc: entree, audio: 12.5 };
  const joues = [];
  const moteur = {
    cache: creerCacheFonderie(),
    coupes: 0,
    coupures: [], // pour chaque coupure, combien de sons le moteur avait reçus avant elle
    prepares: [],
    jouer: (evenement, quand) => joues.push({ evenement, quand, utcAuDepart: horloges.utc }),
    preparer: async (liste) => {
      moteur.prepares.push(liste.length);
    },
    couperTout: () => {
      moteur.coupes++;
      moteur.coupures.push(joues.length);
    },
  };
  const ctx = { get currentTime() { return horloges.audio; }, sampleRate: 44100 };
  const jeu = new JeuSansFin(ctx, moteur, LOI, { horloge: () => horloges.utc, callbacks });
  jeu.demarrer();
  clearInterval(jeu.timer); // les tics sont donnés par le test
  // vitesseAudio : la carte son avance de tant par seconde d'heure (0 : figée, comme un contexte suspendu).
  const avancer = (secondes, pas = 0.025, vitesseAudio = 1) => {
    for (let ecoule = 0; ecoule < secondes - 1e-9; ecoule += pas) {
      horloges.utc += pas * 1000;
      horloges.audio += pas * vitesseAudio;
      jeu._tic();
    }
  };
  return { jeu, moteur, horloges, joues, avancer, sons: () => joues.filter((j) => j.evenement.organe !== 'fondu') };
}

const attendusEntre = (de, a) => {
  const liste = [];
  for (let page = Math.floor(de / 60000); page <= Math.floor(a / 60000); page++) {
    for (const e of compilerPage(LOI, page).compile.evenements) {
      const utc = page * 60000 + e.t * 1000;
      if (utc >= de && utc < a) liste.push(`p${page}.${e.id}`);
    }
  }
  return liste.sort();
};

test('il présente à la boucle d’animation le visage de l’ordonnanceur du concert', () => {
  const { jeu } = monter(T0 + 37000);
  assert.ok(jeu instanceof Ordonnanceur, 'la main du visiteur et sa garde sont celles du concert, non une copie');
  for (const methode of ['extraireVisuels', 'tempsCourant', 'arreter', 'basculerPause', 'definirVivant']) assert.equal(typeof jeu[methode], 'function');
  assert.equal(jeu.enPause, false);
  assert.throws(() => new JeuSansFin({ currentTime: 0 }, {}, LOI, {}), /une horloge est attendue/);
  jeu.arreter();
});

test('entrée au milieu d’une page : un fondu, rien du passé, tout ce qui suit — à l’heure', () => {
  const entree = T0 + 37400;
  const m = monter(entree);
  m.avancer(40);
  assert.equal(m.joues[0].evenement.organe, 'fondu');
  assert.deepEqual(m.joues[0].evenement.params.valeur, { de: 0, a: 1 });
  const sons = m.sons();
  assert.ok(sons.length > 5);
  assert.ok(sons.every((j) => j.evenement.utc >= entree), 'aucun événement d’avant l’entrée');
  // Ce qui est parti : exactement les événements entre l'entrée et l'horizon (quarante secondes écoulées,
  // plus l'anticipation de 0,35 s, moins la marge de 0,06 s).
  assert.deepEqual(sons.map((j) => j.evenement.id).sort(), attendusEntre(entree, entree + 40290));
  // L'instant audio de chacun est son heure, à une constante près (la marge de planification).
  const ecarts = sons.map((j) => j.quand * 1000 - j.evenement.utc);
  assert.ok(Math.max(...ecarts) - Math.min(...ecarts) < 1e-6, 'tous les événements gardent le même écart à l’heure');
  // Chacun part avant de sonner.
  assert.ok(sons.every((j) => j.evenement.utc >= j.utcAuDepart));
  assert.equal(m.jeu.compte.ruptures, 0);
  m.jeu.arreter();
});

test('frontière de page : la suivante est compilée d’avance, et l’on enchaîne sans rien perdre ni rien rejouer', async () => {
  const entree = T0 + 41000;
  const m = monter(entree);
  m.avancer(5);
  assert.deepEqual([...m.jeu.pages.keys()], [PAGE, PAGE + 1], 'passé le quart de la page, la suivante est compilée');
  m.avancer(75);
  const sons = m.sons();
  const ids = sons.map((j) => j.evenement.id);
  assert.equal(new Set(ids).size, ids.length, 'aucun événement joué deux fois');
  assert.deepEqual(ids.slice().sort(), attendusEntre(entree, entree + 80290));
  assert.deepEqual([...new Set(sons.map((j) => j.evenement.page))], [PAGE, PAGE + 1, PAGE + 2]);
  // Le temps audio suit l'heure d'un bout à l'autre, frontières comprises.
  const ecarts = sons.map((j) => j.quand * 1000 - j.evenement.utc);
  assert.ok(Math.max(...ecarts) - Math.min(...ecarts) < 1e-6);
  assert.equal(m.jeu.compte.ruptures, 0);
  assert.ok(!m.jeu.pages.has(PAGE), 'les pages passées sont oubliées');
  // Les tampons se préparent à part, entre les tics : un événement par tâche, jamais deux.
  await new Promise((r) => setTimeout(r, 120));
  assert.ok(m.moteur.prepares.length > 0, 'les tampons sont demandés d’avance');
  assert.ok(m.moteur.prepares.every((n) => n === 1), 'un événement à la fois');
  m.jeu.arreter();
});

test('tics espacés (onglet ralenti) : on regarde plus loin, rien ne s’affame', () => {
  const entree = T0 + 3000;
  const m = monter(entree);
  m.avancer(40, 1); // un tic par seconde
  const sons = m.sons();
  // Hormis la première seconde (le tic qui révèle le ralentissement), tout part avant de sonner — jusqu'à l'horizon
  // que l'horloge donne, non jusqu'au dernier son reçu (un jeu qui s'affamerait reculerait sa propre borne) : un tic
  // par seconde regarde 2,5 s devant la carte son, l'heure sonne 0,06 s après l'instant où on la lit.
  const apres = sons.filter((j) => j.evenement.utc >= entree + 2000);
  assert.deepEqual(apres.map((j) => j.evenement.id).sort(), attendusEntre(entree + 2000, m.horloges.utc + 2440));
  assert.ok(apres.every((j) => j.evenement.utc >= j.utcAuDepart), 'aucun événement planifié en retard');
  assert.equal(m.jeu.compte.ruptures, 0);
  m.jeu.arreter();
});

test('rupture (onglet endormi, contexte suspendu) : on se recale sur l’heure, sans rejouer ce qui est passé', () => {
  const ruptures = [];
  const entree = T0 + 5000;
  const m = monter(entree, { callbacks: { onRupture: (ecart) => ruptures.push(ecart) } });
  m.avancer(6);
  const avant = m.joues.length;
  // Dix minutes passent au monde ; la carte son, suspendue, n'a pas avancé.
  m.horloges.utc += 600000;
  const reprise = m.horloges.utc;
  m.avancer(8);
  assert.equal(m.jeu.compte.ruptures, 1);
  assert.equal(ruptures.length, 1);
  assert.ok(Math.abs(ruptures[0] + 600) < 0.5, `écart annoncé : ${ruptures[0]} s`);
  const suite = m.joues.slice(avant);
  assert.equal(suite[0].evenement.organe, 'fondu', 'on rentre par un fondu');
  const sons = suite.filter((j) => j.evenement.organe !== 'fondu');
  assert.ok(sons.length > 3);
  assert.ok(sons.every((j) => j.evenement.utc >= reprise), 'rien de ce qui a sonné pendant l’absence n’est rejoué');
  assert.ok(sons.every((j) => j.evenement.page >= Math.floor(reprise / 60000)));
  assert.ok(sons.every((j) => j.quand >= m.horloges.audio - 9), 'et tout sonne maintenant, non dans le passé de la carte son');
  // Dans l'autre sens (l'horloge de la machine reculée d'une heure) : même remède.
  m.horloges.utc -= 3600000;
  m.avancer(3);
  assert.equal(m.jeu.compte.ruptures, 2);
  m.jeu.arreter();
});

test('carte son suspendue pendant que les tics courent : rien ne s’entasse sur l’instant figé ; à la reprise, une rupture, et l’on reprend où en est le monde', () => {
  const ruptures = [];
  const entree = T0 + 5000;
  const m = monter(entree, { callbacks: { onRupture: (ecart) => ruptures.push(ecart) } });
  m.avancer(6);
  const avant = m.joues.length;
  // Une minute d'heure, tic après tic : la carte son est figée (contexte suspendu, session audio interrompue),
  // la page, elle, bat toujours. On passe un bord de page pendant ce temps.
  m.avancer(60, 0.025, 0);
  assert.equal(m.jeu.compte.ruptures, 0, 'pas de recalage sur une carte son qui ne bat pas');
  assert.equal(m.joues.length, avant, 'rien ne part au moteur pendant la suspension : ni son, ni fondu');
  const reprise = m.horloges.utc;
  m.avancer(10);
  // À la reprise : une seule rupture, d'une minute, un seul fondu.
  assert.equal(m.jeu.compte.ruptures, 1);
  assert.ok(Math.abs(ruptures[0] + 60) < 0.5, `écart annoncé : ${ruptures[0]} s`);
  const suite = m.joues.slice(avant);
  assert.equal(suite[0].evenement.organe, 'fondu', 'on rentre par un fondu');
  assert.equal(suite.filter((j) => j.evenement.organe === 'fondu').length, 1);
  // Rien de ce qui aurait sonné pendant la suspension ; tout ce que le monde écrit depuis la reprise, à l'heure
  // (le recalage se fait au premier tic qui suit la reprise ; l'horizon, comme à l'entrée).
  const sons = suite.filter((j) => j.evenement.organe !== 'fondu');
  assert.deepEqual(sons.map((j) => j.evenement.id).sort(), attendusEntre(reprise + 25, reprise + 10290));
  const ecarts = sons.map((j) => j.quand * 1000 - j.evenement.utc);
  assert.ok(Math.max(...ecarts) - Math.min(...ecarts) < 1e-6, 'tous à la même distance de leur heure');
  assert.ok(sons.every((j) => j.quand >= m.horloges.audio - 10), 'et dans l’avenir de la carte son à la reprise');
  // La lumière est celle de la page où l'on reprend (elle se règle à 0:00 de chaque page, avant la reprise).
  const page = Math.floor(reprise / 60000);
  const reglage = compilerPage(LOI, page).compile.evenements.find((e) => e.organe === 'lumiere' && e.dur === 0);
  assert.ok(m.jeu.fileVisuelle.some((e) => e.id === `p${page}.${reglage.id}`), 'la lumière de la page retrouvée');
  m.jeu.arreter();
});

test('carte son suspendue, et l’heure de la machine qui recule pendant ce temps : rien sur l’instant figé, une seule rupture à la reprise', () => {
  for (const recul of [0.05, 0.5, 30]) {
    const cas = `recul de ${recul} s pendant le gel`;
    const m = monter(T0 + 5000);
    m.avancer(20);
    const avant = m.joues.length;
    m.avancer(2.5, 0.025, 0);
    m.horloges.utc -= recul * 1000;
    m.avancer(2.5, 0.025, 0);
    assert.equal(m.jeu.compte.ruptures, 0, `${cas} : pas de recalage sur une carte son qui ne bat pas`);
    assert.equal(m.joues.length, avant, `${cas} : rien ne part au moteur, ni son ni fondu`);
    m.avancer(5);
    assert.equal(m.jeu.compte.ruptures, 1, `${cas} : une rupture, à la reprise`);
    assert.equal(m.joues.slice(avant).filter((j) => j.evenement.organe === 'fondu').length, 1, cas);
    m.jeu.arreter();
  }
});

test('l’horloge de la machine recule : on reprend à l’heure corrigée, sans trou — dans la page, par-dessus un bord, et quand l’heure rejoint la page quittée', () => {
  // [secondes de jeu avant le recul, recul, secondes de jeu après] ; entrée à 14:31:05.
  for (const [avant, recul, apres] of [[20, 10, 30], [20, 0.5, 10], [60, 10, 30], [20, 120, 150], [50, 3600, 20]]) {
    const m = monter(T0 + 5000);
    m.avancer(avant);
    const n = m.joues.length;
    m.horloges.utc -= recul * 1000;
    const reprise = m.horloges.utc + 25; // le recalage se fait au tic suivant
    m.avancer(apres);
    const cas = `${avant} s de jeu, recul de ${recul} s`;
    assert.equal(m.jeu.compte.ruptures, 1, cas);
    const sons = m.joues.slice(n).filter((j) => j.evenement.organe !== 'fondu');
    // Au-delà de la tolérance de retard du tic du recalage, et jusqu'à l'horizon : tout ce que les pages écrivent
    // à l'heure corrigée part, une fois — y compris ce qui avait déjà sonné avant le recul.
    const partis = sons.map((j) => j.evenement.id).filter((id, i) => sons[i].evenement.utc >= reprise + 50);
    assert.deepEqual(partis.sort(), attendusEntre(reprise + 50, reprise + apres * 1000 - 25 + 290), cas);
    // Rien d'avant l'heure corrigée, et tout à la même distance de son heure.
    assert.ok(sons.every((j) => j.evenement.utc >= reprise - 25), cas);
    const ecarts = sons.map((j) => j.quand * 1000 - j.evenement.utc);
    assert.ok(Math.max(...ecarts) - Math.min(...ecarts) < 1e-6, cas);
    // Les pages redevenues à venir ne restent pas en mémoire avec leur ancien curseur.
    const ici = Math.floor(m.horloges.utc / 60000);
    assert.ok([...m.jeu.pages.keys()].every((p) => p === ici || p === ici + 1), cas);
    m.jeu.arreter();
  }
});

test('rupture : ce que le moteur tenait déjà sous l’ancienne ancre est coupé avant le fondu, ses images aussi, et ce qui reste à venir repart à la nouvelle heure', () => {
  for (const [cas, rompre] of [
    ['carte son suspendue une minute', (m) => m.avancer(60, 0.025, 0)],
    ['carte son suspendue 0,2 s', (m) => m.avancer(0.2, 0.025, 0)],
    ['heure reculée de 10 s', (m) => { m.horloges.utc -= 10000; }],
    ['heure avancée d’une minute', (m) => { m.horloges.utc += 60000; }],
  ]) {
    const m = monter(T0 + 5000);
    // Vingt secondes de jeu, puis le premier tic où un son part plus de 0,2 s devant la carte son : il attend dans
    // le moteur, confié sous l'ancre qui va tomber.
    m.avancer(20);
    for (let i = 0; i < 2400 && !m.sons().some((j) => j.quand > m.horloges.audio + 0.2); i++) m.avancer(0.025);
    assert.ok(m.sons().some((j) => j.quand > m.horloges.audio + 0.2), cas);
    const n = m.joues.length;
    rompre(m);
    const rupture = m.horloges.utc + 25; // le recalage se fait au tic suivant
    m.avancer(0.025);
    assert.equal(m.jeu.compte.ruptures, 1, cas);
    // Une coupure, avant le fondu : rien de ce qui était confié avant ne sonne plus.
    assert.deepEqual(m.moteur.coupures, [n], `${cas} : l’ancienne session est coupée`);
    assert.equal(m.joues[n].evenement.organe, 'fondu', cas);
    // La file des images ne garde que les réglages de lumière et ce qui est parti depuis la coupure ; la lumière de
    // la page de l'heure y est redite.
    const depuis = new Set(m.joues.slice(n).map((j) => j.evenement.id));
    assert.ok(m.jeu.fileVisuelle.every((e) => (e.organe === 'lumiere' && e.dur === 0) || depuis.has(e.id)), `${cas} : images d’avant la rupture`);
    const page = Math.floor(rupture / 60000);
    const reglage = compilerPage(LOI, page).compile.evenements.find((e) => e.organe === 'lumiere' && e.dur === 0);
    assert.ok(m.jeu.fileVisuelle.some((e) => e.id === `p${page}.${reglage.id}`), `${cas} : la lumière de la page de l’heure`);
    // Rien ne se perd : ce que la coupure a fait taire et qui reste à venir repart, à la nouvelle ancre. (On compte
    // sur deux secondes : le tic d'après un saut d'heure regarde plus loin, comme après des tics espacés.)
    m.avancer(2);
    const sons = m.joues.slice(n).filter((j) => j.evenement.organe !== 'fondu');
    const partis = sons.filter((j) => j.evenement.utc >= rupture + 50 && j.evenement.utc < rupture + 2000).map((j) => j.evenement.id);
    assert.deepEqual(partis.sort(), attendusEntre(rupture + 50, rupture + 2000), cas);
    const ecarts = sons.map((j) => j.quand * 1000 - j.evenement.utc);
    assert.ok(Math.max(...ecarts) - Math.min(...ecarts) < 1e-6, `${cas} : tous à la même distance de leur heure`);
    m.jeu.arreter();
  }
});

test('une collision née juste avant le bord part encore après lui : la page passée reste le temps de tout envoyer', () => {
  for (const [decalage, pas] of [[0.1, 0.025], [0.3, 0.025], [0.33, 0.025], [0.33, 1]]) {
    const horloges = { utc: T0 + 40000, audio: 12.5 };
    const ids = [];
    const moteur = { cache: creerCacheFonderie(), jouer: (e) => ids.push(e.id), preparer: async () => {}, couperTout() {} };
    const jeu = new JeuSansFin({ get currentTime() { return horloges.audio; }, sampleRate: 44100 }, moteur, LOI, { horloge: () => horloges.utc });
    // Une collision qui commence après le bord de sa page (elle lui appartient : compilerPage l'y admet). La loi
    // livrée n'en fait pas — ses notes libres finissent avant 58,6 s, une collision suit sa note de 0,3 s au plus —,
    // on la pose donc à la main.
    const charger = jeu._charger.bind(jeu);
    jeu._charger = (n) => {
      const neuve = !jeu.pages.has(n);
      const page = charger(n);
      if (neuve && n === PAGE) {
        const t = 60 + decalage;
        page.evenements.push({ id: `p${PAGE}.collision`, organe: 'verre', t, dur: 1, notes: [{ midi: 72 }], params: {}, ecart: { collision: true, devie: true, parent: null }, page: PAGE, utc: PAGE * 60000 + t * 1000, _tPlanif: t });
      }
      return page;
    };
    jeu.demarrer();
    clearInterval(jeu.timer);
    for (let s = 0; s < 30 - 1e-9; s += pas) {
      horloges.utc += pas * 1000;
      horloges.audio += pas;
      jeu._tic();
    }
    assert.ok(ids.includes(`p${PAGE}.collision`), `collision ${decalage} s après le bord, tics de ${pas} s`);
    assert.ok(!jeu.pages.has(PAGE), 'puis la page passée est oubliée');
    jeu.arreter();
  }
});

test('bord de page : une dérive lente de la carte son (0,1 %) s’y rattrape, sans rupture ni fondu', () => {
  // 60 ms d'écart par page, sous le seuil ; sans recalage au bord, il s'additionnerait et romprait en deux pages.
  const m = monter(T0 + 1000);
  m.avancer(300, 0.025, 0.999);
  assert.equal(m.jeu.compte.ruptures, 0);
  assert.equal(m.joues.filter((j) => j.evenement.organe === 'fondu').length, 1, 'le seul fondu est celui de l’entrée');
  // Chaque événement est daté, sur la carte son, à moins d'une page de dérive (60 ms) de l'instant où elle atteint
  // son heure : l'erreur ne s'additionne pas d'une page à l'autre.
  const carteA = (utc) => 12.5 + (0.999 * (utc - (T0 + 1000))) / 1000;
  const erreurs = m.sons().map((j) => Math.abs(j.quand - 0.06 - carteA(j.evenement.utc)));
  assert.ok(Math.max(...erreurs) < 0.065, `erreur maximale ${(1000 * Math.max(...erreurs)).toFixed(1)} ms`);
  m.jeu.arreter();
});

test('seuil de rupture : un écart de 0,1 s entre l’heure et la carte son se garde sans bruit ; 0,15 s est une rupture', () => {
  for (const [saut, ruptures] of [[0.05, 0], [0.1, 0], [-0.1, 0], [0.15, 1], [-0.15, 1], [0.5, 1]]) {
    const m = monter(T0 + 5000);
    m.avancer(3);
    // Un tic où l'heure fait un pas de plus (ou de moins) que la carte son, qui avance toujours.
    m.horloges.utc += saut * 1000;
    m.avancer(3);
    assert.equal(m.jeu.compte.ruptures, ruptures, `saut de ${saut} s`);
    assert.equal(m.joues.filter((j) => j.evenement.organe === 'fondu').length, 1 + ruptures, `saut de ${saut} s`);
    m.jeu.arreter();
  }
});

test('vingt-cinq minutes de monde, onglet ralenti : le journal et la file des événements visibles restent bornés', () => {
  const m = monter(T0);
  m.avancer(1500, 0.5); // personne ne vide la file visible
  assert.ok(m.jeu.compte.joues > 4000, `${m.jeu.compte.joues} événements joués`);
  assert.ok(m.jeu.journal.length <= 4000, `journal : ${m.jeu.journal.length}`);
  assert.ok(m.jeu.fileVisuelle.length <= 600, `file visible : ${m.jeu.fileVisuelle.length}`);
  assert.equal(m.jeu.journal.at(-1).id, m.sons().at(-1).evenement.id, 'le journal garde les plus récents');
  m.jeu.arreter();
});

test('accorder : avant le premier son, on prépare ce qui sonne dans les neuf secondes de l’entrée, et rien d’autre', async () => {
  const prepares = [];
  const moteur = { cache: creerCacheFonderie(), preparer: async (liste) => prepares.push(...liste), jouer() {}, couperTout() {} };
  const entree = T0 + 20000;
  const jeu = new JeuSansFin({ currentTime: 0, sampleRate: 44100 }, moteur, LOI, { horloge: () => entree });
  await jeu.accorder();
  const aPreparer = new Set(['pluie', 'cloche', 'verre', 'corde', 'porte', 'soupir', 'foule', 'spectre', 'chimere']);
  const attendus = compilerPage(LOI, PAGE).compile.evenements.filter((e) => aPreparer.has(e.organe) && e.t >= 20 && e.t < 29);
  assert.ok(attendus.length > 3);
  assert.deepEqual(prepares.map((e) => e.id).sort(), attendus.map((e) => `p${PAGE}.${e.id}`).sort());
  jeu.arreter();
});

test('l’accordage finit dans la page suivante : on entre avec la lumière de la page de l’heure, non celle de la page d’avant', async () => {
  // À quatre heures, la région change, et la lumière avec elle.
  const bord = Date.UTC(2027, 0, 1, 4, 0, 0);
  const horloges = { utc: bord - 500, audio: 12.5 };
  const moteur = { cache: creerCacheFonderie(), preparer: async () => {}, jouer() {}, couperTout() {} };
  const jeu = new JeuSansFin({ get currentTime() { return horloges.audio; }, sampleRate: 44100 }, moteur, LOI, { horloge: () => horloges.utc });
  await jeu.accorder(); // la page de 3:59
  horloges.utc = bord + 1000;
  horloges.audio += 1.5;
  jeu.demarrer(); // dans la page de 4:00
  clearInterval(jeu.timer);
  const reglage = (page) => `p${page}.${compilerPage(LOI, page).compile.evenements.find((e) => e.organe === 'lumiere' && e.dur === 0).id}`;
  const lumieres = jeu.fileVisuelle.filter((e) => e.organe === 'lumiere' && e.dur === 0).map((e) => e.id);
  assert.deepEqual(lumieres, [reglage(bord / 60000)]);
  assert.deepEqual([...jeu.pages.keys()].filter((n) => n < bord / 60000), [], 'la page de l’accordage est oubliée');
  jeu.arreter();
});

test('la page se prépare en jouant, un tampon par tâche, une pause entre deux', async () => {
  // On attend la troisième préparation, non un temps fixé : un lanceur pris 140 ms (une machine chargée) laissait
  // moins de trois préparations dans 200 ms, sans faute du jeu. La garde de 2 s ne sert qu'à ne pas attendre sans fin.
  const instants = [];
  const m = monter(T0 + 2000);
  try {
    const troisieme = new Promise((resolu) => {
      m.moteur.preparer = async () => {
        instants.push(performance.now());
        if (instants.length === 3) resolu(true);
      };
    });
    let garde;
    const delai = new Promise((resolu) => { garde = setTimeout(() => resolu(false), 2000); });
    const atteinte = await Promise.race([troisieme, delai]);
    clearTimeout(garde);
    assert.ok(atteinte, `${instants.length} préparations en 2 s`);
    const ecarts = instants.slice(1).map((t, i) => t - instants[i]);
    assert.ok(Math.min(...ecarts) >= 15, `écarts entre deux préparations : ${ecarts.map((e) => e.toFixed(1)).join(', ')} ms`);
  } finally {
    m.jeu.arreter();
  }
});

test('la préparation revérifie sa page après chaque pause : rien après la sortie du monde, rien d’une page oubliée puis recréée', async () => {
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
  // On quitte le monde pendant la pause qui précède une préparation (la chaîne y passe presque tout son temps).
  for (const attente of [5, 30]) {
    const m = monter(T0 + 2000);
    let apresLaSortie = 0;
    m.moteur.preparer = async () => {
      if (m.jeu.arrete) apresLaSortie++;
    };
    await dormir(attente);
    m.jeu.arreter();
    await dormir(100);
    assert.equal(apresLaSortie, 0, `sortie après ${attente} ms : un tampon préparé après la sortie, dans le cache d’origine`);
  }
  // Un recul oublie la page suivante (redevenue à venir) ; l'heure revient et la recrée, un nouvel objet. La chaîne
  // de l'ancien objet s'arrête ; la page recréée se prépare une fois, par la sienne.
  const m = monter(T0 + 50000);
  const prepares = [];
  m.moteur.preparer = async ([e]) => {
    prepares.push(e);
  };
  const ancienne = new Set(m.jeu.pages.get(PAGE + 1).evenements);
  m.horloges.utc -= 40000;
  m.avancer(0.025);
  assert.ok(!m.jeu.pages.has(PAGE + 1), 'la page redevenue à venir est oubliée');
  m.horloges.utc += 40000;
  m.avancer(0.025);
  const nouvelle = new Set(m.jeu.pages.get(PAGE + 1).evenements);
  for (let i = 0; i < 300 && !prepares.some((e) => nouvelle.has(e)); i++) await dormir(10);
  assert.ok(prepares.some((e) => nouvelle.has(e)), 'la page recréée se prépare');
  assert.equal(prepares.filter((e) => ancienne.has(e)).length, 0, 'rien de la page oubliée ne se prépare');
  m.jeu.arreter();
});

test('la main du visiteur dévie une ligne libre, jamais une ligne « dévie 0 »', () => {
  const m = monter(T0 - 60000 * 3);
  m.jeu.definirVivant(1.4, 0.9, 0.5);
  m.avancer(170);
  const notes = m.sons().filter((j) => j.evenement.notes?.length > 0);
  const destin = notes.filter((j) => j.evenement.params.devie === 0);
  // Libre : tout ce qui n'est pas écrit « dévie 0 » (le temps qu'il fait porte son propre écart, « dévie météo »).
  const libres = notes.filter((j) => j.evenement.params.devie !== 0);
  assert.ok(destin.length > 50 && libres.length > 30, `${destin.length} notes de destin, ${libres.length} notes libres`);
  // Strict : pas une note « dévie 0 » n'est touchée — ni hauteur, ni marque.
  for (const j of destin) {
    assert.equal(j.evenement.ecart.vivant, undefined);
    assert.equal(j.evenement.ecart.devie, false);
  }
  // Statistique (la main tire au sort) : à cette énergie, une bonne part des notes libres est déviée.
  const touchees = libres.filter((j) => j.evenement.ecart.vivant);
  assert.ok(touchees.length >= libres.length * 0.4, `${touchees.length} notes libres déviées sur ${libres.length}`);
  // Les lignes libres à hauteurs sont sans tampon (orgue, chœur) : la main n'y coûte aucune synthèse. Seule une
  // collision (un verre né d'un écart) peut en coûter une, d'une vingtaine de millisecondes.
  assert.ok(touchees.every((j) => j.evenement.organe === 'orgue' || j.evenement.organe === 'choeur' || j.evenement.ecart.collision));
  assert.ok(touchees.filter((j) => j.evenement.ecart.collision).length <= touchees.length / 10);
  // Un son d'orgue arrive au moteur avec le drapeau du monde (sa phase de départ préréglée), que la main l'ait
  // dévié ou non ; rien d'autre ne le porte.
  const orgues = m.sons().filter((j) => j.evenement.organe === 'orgue');
  assert.ok(orgues.length > 30 && orgues.some((j) => j.evenement.ecart.vivant));
  assert.ok(orgues.every((j) => j.evenement.phasePrereglee === true));
  assert.ok(m.joues.every((j) => j.evenement.organe === 'orgue' || !('phasePrereglee' in j.evenement)));
  // Le journal dit la même chose.
  assert.equal(m.jeu.journal.filter((x) => x.devie === 0 && x.vivant).length, 0);
  assert.ok(m.jeu.journal.filter((x) => x.devie !== 0 && x.vivant).length > 0);
  // La main retirée, plus rien ne dévie.
  m.jeu.definirVivant(0);
  const avant = m.joues.length;
  m.avancer(20);
  assert.equal(m.joues.slice(avant).filter((j) => j.evenement.ecart?.vivant).length, 0);
  m.jeu.arreter();
});

test('les événements visibles sortent à l’instant où ils sonnent, et le surtitre aussi', () => {
  const pensees = [];
  // Seize heures : première page de la région du langage, qui porte le surtitre de l'heure.
  const seuil = Date.UTC(2027, 0, 1, 16, 0, 0);
  const m = monter(seuil - 500, { callbacks: { onPensee: (texte) => pensees.push(texte) } });
  let vus = 0;
  for (let i = 0; i < 40; i++) {
    m.avancer(0.25);
    for (const e of m.jeu.extraireVisuels()) {
      vus++;
      assert.ok(e.t <= m.jeu.tempsCourant() + 0.011);
    }
  }
  assert.ok(vus > 5);
  assert.deepEqual(pensees, ['Seize heures au monde. Le langage.']);
  m.jeu.arreter();
});

test('le jeu sans fin borne le cache en octets, et le rend en partant', () => {
  const m = monter(T0);
  const pose = m.moteur.cache;
  assert.notEqual(pose.octets, undefined, 'pendant le jeu, un cache borné est posé sur celui du moteur');
  m.jeu.arreter();
  assert.equal(m.moteur.cache.octets, undefined, 'le cache d’origine est rendu');
  assert.equal(m.moteur.coupes, 1);
  assert.equal(m.jeu.pages.size, 0);

  const dessous = creerCacheFonderie();
  const cache = creerCacheBorne(dessous, { octetsMax: 4000 });
  const tampon = (n) => ({ canaux: [new Float32Array(n), new Float32Array(n)], sampleRate: 44100 });
  dessous.set('ancien', tampon(10));
  cache.set('ri|cathedrale|44100', tampon(100000));
  assert.ok(dessous.has('ri|cathedrale|44100'), 'une réponse impulsionnelle reste au cache de dessous : elle n’est jamais évincée d’ici');
  assert.equal(cache.octets, 0);
  cache.set('a', tampon(200)); // 1 600 octets
  cache.set('b', tampon(200));
  assert.equal(cache.octets, 3200);
  cache.get('a'); // « a » vient de servir : c'est « b » le moins récent
  cache.set('c', tampon(200));
  assert.ok(cache.octets <= 4000);
  assert.ok(cache.has('a') && cache.has('c') && !cache.has('b'));
  assert.ok(cache.has('ancien') && cache.get('ancien').canaux.length === 2, 'ce que le moteur savait déjà reste lisible');
  for (let i = 0; i < 500; i++) cache.set(`pluie|${i}`, tampon(180));
  assert.ok(cache.octets <= 4000 && cache.taille <= 3, 'cinq cents tampons plus tard, le cache n’a pas grossi');
  cache.set('énorme', tampon(5000));
  assert.equal(cache.taille, 1, 'un tampon plus gros que la borne est gardé seul, le temps de sonner');
});

test('la borne par défaut du cache du monde : 96 Mio, le moins récent évincé au-delà', () => {
  const cache = creerCacheBorne(creerCacheFonderie());
  const unMio = () => ({ canaux: [new Float32Array(131072), new Float32Array(131072)], sampleRate: 44100 });
  for (let i = 0; i < 100; i++) cache.set(`tampon|${i}`, unMio());
  assert.equal(cache.octets, 96 * 1024 * 1024);
  assert.equal(cache.taille, 96);
  assert.ok(!cache.has('tampon|3') && cache.has('tampon|4') && cache.has('tampon|99'));
});
