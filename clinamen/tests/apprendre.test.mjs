import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { apprendre, ouvrierReseau, resteAApprendre } from '../src/langue/apprendre.js';
import { avancer, compteurs, consulter, decrire, demander, fabriqueReseau, obtenir, viderReseaux } from '../src/langue/reseau.js';
import { avecFauxWorker, crees } from './faux-navigateur.mjs';

// Un réseau minuscule, et des tranches de durée nulle (quelques paires par tranche) : l'apprentissage tient en
// quelques centaines de tranches et quelques dizaines de millisecondes.
const classe = (epoques, nom = 'élève') => `langue 2
graine 7
tempérament 11 sur la3
clinamen 0
réseau ${nom} = transpose neurones 8
à 0s verre interroge ${nom} vues réponse toutes 0.9s répète 6 époques ${epoques} température 1
à 0s corde interroge ${nom} inédites réponse toutes 0.9s répète 6 époques ${epoques} température 1`;
const SOURCE = classe('0→40');
const DESC = decrire(7, 'élève', { neurones: 8, vues: 0.3 }, 11);
const PAIRES_VUES = Math.round(0.3 * 121);
const remettreCompteurs = () => Object.keys(compteurs).forEach((cle) => { compteurs[cle] = 0; });
const reference = (source) => {
  viderReseaux();
  const c = compiler(source);
  viderReseaux();
  return c;
};
// Compile et vérifie que rien n'a été appris pendant la compilation : elle n'a fait que lire le cache.
function compilerSansApprendre(source) {
  remettreCompteurs();
  const c = compiler(source);
  assert.deepEqual({ ...compteurs }, { gradients: 0, evaluations: 0, lectures: 12 });
  return c;
}
const memeResultat = (c, ref) => {
  assert.deepEqual(c.evenements, ref.evenements);
  assert.deepEqual(c.reseaux, ref.reseaux);
  assert.deepEqual(c.interrogations, ref.interrogations);
};

test('apprendre : rend la main entre les tranches, puis la compilation ne fait que lire — même résultat que la voie synchrone', async () => {
  const ref = reference(SOURCE);
  assert.equal(resteAApprendre(SOURCE), true);
  let tours = 0;
  let enCours = true;
  const battre = () => {
    tours++;
    if (enCours) setImmediate(battre);
  };
  setImmediate(battre);
  const progres = [];
  let appris;
  try {
    appris = await apprendre(SOURCE, { tranche: 0, onProgres: (part) => progres.push(part) });
  } finally {
    enCours = false; // un apprentissage qui rejette ne doit pas laisser battre le pouls : le test ne finirait plus
  }
  assert.equal(appris, true);
  assert.ok(tours > 100, `la boucle d'événements a tourné ${tours} fois pendant l'apprentissage`);
  assert.equal(progres[0], 0);
  assert.equal(progres[progres.length - 1], 1);
  assert.ok(progres.every((part, i) => part >= 0 && part <= 1 && (i === 0 || part >= progres[i - 1])));
  assert.equal(resteAApprendre(SOURCE), false);
  memeResultat(compilerSansApprendre(SOURCE), ref);
  // Tout est appris : un second appel n'a rien à faire.
  remettreCompteurs();
  assert.equal(await apprendre(SOURCE), true);
  assert.equal(compteurs.gradients, 0);
});

test('apprendre : sans réseau, sans langue 2 ou sur une partition fautive, il n’y a rien à apprendre', async () => {
  for (const source of ['à 0s verre la4', 'langue 2\nà 0s verre la4', 'langue 2\ntempérament 11\nréseau élève = transpose neurones 8', 'langue 2\nréseau élève = transpose', SOURCE.replace('répète 6', 'répète six')]) {
    assert.equal(resteAApprendre(source), false, source);
    assert.equal(await apprendre(source, { onProgres: () => assert.fail('aucun progrès à dire') }), true);
  }
});

test('apprendre : abandonné au milieu d’une époque, la compilation synchrone finit l’époque entamée', async () => {
  const ref = reference(SOURCE);
  let appels = 0;
  const appris = await apprendre(SOURCE, { tranche: 0, poursuivre: () => ++appels < 40 });
  assert.equal(appris, false);
  const { front } = obtenir(DESC);
  assert.ok(front.epoque >= 1 && front.epoque < 8 && front.paire > 0 && front.paire < PAIRES_VUES, `arrêté à l'époque ${front.epoque}, paire ${front.paire}`);
  assert.equal(resteAApprendre(SOURCE), true);
  remettreCompteurs();
  const c = compiler(SOURCE);
  assert.ok(compteurs.gradients > 0 && compteurs.gradients < 40 * PAIRES_VUES, 'la compilation reprend là où l’apprentissage s’est arrêté');
  memeResultat(c, ref);
});

test('apprendre : deux apprentissages qui se chevauchent sur le même réseau se suivent, et tous deux aboutissent', async () => {
  const autre = classe('3→33');
  const refA = reference(SOURCE);
  const refB = reference(autre);
  const ordre = [];
  const [a, b] = await Promise.all([
    apprendre(SOURCE, { tranche: 0 }).then((r) => (ordre.push('a'), r)),
    apprendre(autre, { tranche: 0 }).then((r) => (ordre.push('b'), r)),
  ]);
  assert.deepEqual([a, b, ordre], [true, true, ['a', 'b']]);
  memeResultat(compilerSansApprendre(SOURCE), refA);
  // Les époques 3 à 33, dépassées par le premier apprentissage, ont été recalculées depuis zéro.
  memeResultat(compilerSansApprendre(autre), refB);
});

test('apprendre : un réseau chassé du cache en cours d’apprentissage est repris, et la compilation n’apprend plus', async () => {
  const ref = reference(SOURCE);
  let appels = 0;
  remettreCompteurs();
  const appris = await apprendre(SOURCE, {
    tranche: 0,
    poursuivre: () => {
      // Trois autres réseaux compilés au milieu de l'apprentissage : le nôtre quitte le cache (trois places).
      if (++appels === 60) for (const nom of ['un', 'deux', 'trois']) compiler(classe('2', nom));
      return true;
    },
  });
  assert.equal(appris, true);
  // Quarante époques pour notre réseau, deux pour chacun des trois autres — et ce qui était fait avant l'éviction, refait.
  const sansEviction = 40 * PAIRES_VUES + 3 * 2 * PAIRES_VUES;
  assert.ok(compteurs.gradients > sansEviction + 100, `l’apprentissage est reparti de zéro après l’éviction (${compteurs.gradients} paires contre ${sansEviction})`);
  memeResultat(compilerSansApprendre(SOURCE), ref);
});

test('worker : son texte seul, sur un faux « self », rend les instantanés de la voie synchrone et reprend un front', () => {
  // Le texte exact envoyé dans le Blob : nos deux fonctions, réévaluées hors du module.
  const texte = `(${ouvrierReseau.toString()})(${fabriqueReseau.toString()});`;
  const messages = [];
  const self = { postMessage: (m) => messages.push(m) };
  new Function('self', texte)(self);
  viderReseaux();
  const synchrone = demander(DESC, [0, 10, 20]);
  avancer(synchrone);

  self.onmessage({ data: { desc: DESC, epoques: [0, 10], front: null } });
  const instantanes = messages.filter((m) => m.instantane);
  assert.deepEqual(instantanes.map((m) => m.epoque), [0, 10]);
  for (const { epoque, instantane } of instantanes) {
    const attendu = synchrone.instantanes.get(epoque);
    assert.equal(instantane.empreinte, attendu.empreinte);
    assert.deepEqual(instantane.justesse, attendu.justesse);
    assert.deepEqual(instantane.poids, attendu.poids);
  }
  const fin = messages[messages.length - 1];
  assert.equal(fin.fini, true);
  assert.equal(fin.front.epoque, 10);
  assert.ok(messages.some((m) => m.avancement !== undefined));

  // Reprise depuis le front rendu : l'époque 20 sans repasser par zéro.
  messages.length = 0;
  self.onmessage({ data: { desc: DESC, epoques: [20], front: fin.front } });
  assert.ok(messages.filter((m) => m.avancement !== undefined).every((m) => m.avancement >= 10));
  assert.equal(messages.find((m) => m.instantane).instantane.empreinte, synchrone.instantanes.get(20).empreinte);
});

test('apprendre par le worker : le fil principal ne fait que ranger ce qu’il reçoit ; repli sur les tranches si le worker manque', async () => {
  const ref = reference(SOURCE);
  await avecFauxWorker(async () => {
    remettreCompteurs();
    assert.equal(await apprendre(SOURCE), true);
    assert.equal(crees.length, 1);
    assert.equal(crees[0].termine, true);
    assert.deepEqual({ ...compteurs }, { gradients: 0, evaluations: 0, lectures: 0 }, 'le fil principal n’a rien calculé');
    memeResultat(compilerSansApprendre(SOURCE), ref);
    // Le front du worker est adopté : une époque plus tardive ne coûte que les époques qui manquent.
    remettreCompteurs();
    assert.equal(compiler(classe('44')).reseaux[0].epoqueMax, 44);
    assert.equal(compteurs.gradients, 4 * PAIRES_VUES);

    // Abandon : le worker est arrêté, rien n'est rendu comme appris.
    viderReseaux();
    assert.equal(await apprendre(SOURCE, { poursuivre: () => crees.length < 2 }), false);
    assert.equal(crees[1].termine, true);

    // Un worker qui échoue (erreur au démarrage, construction refusée, envoi refusé) ou qui se tait : les tranches prennent le relais.
    for (const panne of ['erreur', 'refus', 'silence', 'envoi']) {
      globalThis.Worker = class {
        constructor() {
          if (panne === 'refus') throw new Error('worker refusé');
          if (panne === 'erreur') queueMicrotask(() => this.onerror({ preventDefault() {} }));
        }
        postMessage() {
          if (panne === 'envoi') throw new Error('envoi refusé');
        }
        terminate() {}
      };
      viderReseaux();
      remettreCompteurs();
      assert.equal(await apprendre(SOURCE, { tranche: 0, silence: 20 }), true, panne);
      assert.ok(compteurs.gradients > 0);
      memeResultat(compilerSansApprendre(SOURCE), ref);
    }
  });
});

// B1 de la relecture : ce qu'un apprentissage abandonné attendait encore n'est plus dû à personne.
const UNE = (epoque) => `langue 2
graine 4
tempérament 11 sur la3
réseau élève = transpose neurones 8
à 0s verre interroge élève vues réponse époques ${epoque}`;

test('apprendre : après un abandon, rejouer une partition déjà apprise ne coûte aucun gradient', async () => {
  viderReseaux();
  compiler(UNE(0));
  let appels = 0;
  assert.equal(await apprendre(UNE(600), { tranche: 0, poursuivre: () => ++appels < 3 }), false);
  assert.equal(resteAApprendre(UNE(0)), false);
  remettreCompteurs();
  assert.equal(compiler(UNE(0)).ok, true);
  assert.deepEqual({ ...compteurs }, { gradients: 0, evaluations: 0, lectures: 1 });
});

test('apprendre : après un abandon, une partition plus courte n’apprend que ses propres époques (tranches)', async () => {
  const courte = classe('0→8');
  const ref = reference(courte);
  let appels = 0;
  assert.equal(await apprendre(classe('0→400'), { tranche: 0, poursuivre: () => ++appels < 40 }), false);
  remettreCompteurs();
  assert.equal(await apprendre(courte, { tranche: 0 }), true);
  // Huit époques au plus (moins ce que l'abandon avait déjà fait), six mesures d'instantané au plus : rien de la
  // rampe abandonnée, dont la première époque manquante était la quatre-vingtième.
  assert.ok(compteurs.gradients > 0 && compteurs.gradients <= 8 * PAIRES_VUES, `${compteurs.gradients} gradients`);
  assert.ok(compteurs.evaluations <= 6 * 121, `${compteurs.evaluations} évaluations`);
  memeResultat(compilerSansApprendre(courte), ref);
});

test('apprendre : après un abandon, une partition plus courte n’apprend que ses propres époques (worker)', async () => {
  const courte = classe('0→8');
  const ref = reference(courte);
  await avecFauxWorker(async () => {
    // Jouer la longue, puis l'abandonner dès que le worker a parlé (Arrêter, ou Jouer de nouveau).
    let messages = 0;
    assert.equal(await apprendre(classe('0→400'), { poursuivre: () => ++messages < 4 }), false);
    assert.equal(crees.length, 1);
    remettreCompteurs();
    assert.equal(await apprendre(courte), true);
    assert.equal(crees.length, 2);
    assert.deepEqual({ ...compteurs }, { gradients: 0, evaluations: 0, lectures: 0 }, 'le fil principal n’a rien calculé');
    // La compilation ne fait que lire : elle ne finit pas la rampe abandonnée.
    memeResultat(compilerSansApprendre(courte), ref);
  });
});

test('apprendre sans worker : une tranche de production rend la main en quelques millisecondes', async () => {
  // Horloge factice : chaque lecture de l'heure avance d'une milliseconde. Le canal factice note, à chaque
  // cession, combien de paires ont été traitées depuis la précédente.
  const horloge = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  const canal = globalThis.MessageChannel;
  let tic = 0;
  let dernier = 0;
  const tranches = [];
  viderReseaux();
  remettreCompteurs();
  Object.defineProperty(globalThis, 'performance', { value: { now: () => ++tic }, configurable: true });
  globalThis.MessageChannel = class {
    constructor() {
      this.port1 = { close() {} };
      this.port2 = {
        postMessage: () => {
          tranches.push(compteurs.gradients + compteurs.evaluations - dernier);
          dernier = compteurs.gradients + compteurs.evaluations;
          setImmediate(() => this.port1.onmessage());
        },
      };
    }
  };
  try {
    assert.equal(await apprendre(classe('0→24')), true);
  } finally {
    Object.defineProperty(globalThis, 'performance', horloge);
    globalThis.MessageChannel = canal;
  }
  // L'automate lit l'heure toutes les quatre paires d'un gradient, toutes les huit d'une mesure : huit
  // millisecondes de tranche ne laissent jamais passer plus de soixante-quatre paires.
  assert.ok(tranches.length > 20, `${tranches.length} cessions`);
  assert.ok(Math.max(...tranches) <= 64, `la plus longue tranche a traité ${Math.max(...tranches)} paires`);
});

test('apprendre : les lignes sous condition sont apprises d’avance — la compilation ne calcule rien, quel que soit le choix tiré', async () => {
  const source = (graine) => `langue 2
graine ${graine}
tempérament 11 sur la3
clinamen 0
réseau élève = transpose neurones 8
choix voie = courte 1 | longue 1
à 0s verre interroge élève vues réponse époques 3 si voie courte
à 0s verre interroge élève vues réponse époques 9 si voie longue`;
  const voies = new Set();
  for (let graine = 1; graine <= 8; graine++) {
    viderReseaux();
    assert.equal(resteAApprendre(source(graine)), true);
    assert.equal(await apprendre(source(graine), { tranche: 0 }), true);
    remettreCompteurs();
    const c = compiler(source(graine));
    assert.deepEqual([compteurs.gradients, compteurs.evaluations], [0, 0], `graine ${graine}, voie ${c.choix.voie}`);
    assert.equal(c.reseaux[0].epoqueMax, c.choix.voie === 'courte' ? 3 : 9);
    voies.add(c.choix.voie);
  }
  assert.equal(voies.size, 2);
});

test('apprendre : un abandon qui tombe à la toute fin est encore un abandon', async () => {
  viderReseaux();
  let arret = false;
  const appris = await apprendre(classe('0→8'), { tranche: 0, onProgres: (part) => { if (part === 1) arret = true; }, poursuivre: () => !arret });
  assert.equal(appris, false, 'tout est appris, mais l’écran a été quitté : on ne lance pas la lecture');
  assert.equal(resteAApprendre(classe('0→8')), false);
});

test('entraîneur : une tranche regarde l’heure entre deux époques, même quand une époque ne compte que trois paires', () => {
  // M1 : cinq degrés, 10 % de paires vues — trois paires par époque, moins que le pas auquel l'époque lit l'heure.
  viderReseaux();
  const e = demander(decrire(7, 'élève', { neurones: 8, vues: 0.1 }, 5), [50]);
  assert.equal(e.nVues, 3);
  let tranches = 0;
  while (!avancer(e, 0)) tranches++;
  assert.ok(tranches >= 50, `${tranches} tranches pour cinquante époques : une époque au plus par tranche`);
  // Le résultat ne dépend pas du découpage.
  const entier = fabriqueReseau();
  const temoin = entier.creerEntree(decrire(7, 'élève', { neurones: 8, vues: 0.1 }, 5));
  entier.demander(temoin, [50]);
  entier.avancer(temoin);
  assert.equal(e.instantanes.get(50).empreinte, temoin.instantanes.get(50).empreinte);
});

test('apprendre : demander « reste-t-il à apprendre ? » ne chasse aucun réseau du cache, et ne coûte rien sur un long texte sans réseau', () => {
  // M3 : la sonde d'une partition à trois réseaux chassait du cache (trois places) le réseau d'une autre.
  viderReseaux();
  compiler(SOURCE);
  const entree = consulter(DESC);
  assert.ok(entree && entree.instantanes.size === 6);
  const trois = `langue 2\ngraine 7\ntempérament 11 sur la3\n${['un', 'deux', 'trois'].map((nom) => `réseau ${nom} = transpose neurones 8`).join('\n')}\n${['un', 'deux', 'trois'].map((nom) => `à 0s verre interroge ${nom} vues réponse époques 2`).join('\n')}`;
  assert.equal(resteAApprendre(trois), true);
  assert.equal(consulter(DESC), entree, 'le réseau appris est toujours là');
  assert.equal(consulter(decrire(7, 'un', { neurones: 8, vues: 0.3 }, 11)), null, 'la sonde n’a créé aucune entrée');
  compilerSansApprendre(SOURCE);
  // M4 : quarante mille lignes vides (le filtre rapide était quadratique : 0,7 s) ; l'indentation ne cache pas un réseau.
  const t0 = performance.now();
  assert.equal(resteAApprendre(`${'\n'.repeat(40000)}à 0s verre la4`), false);
  assert.ok(performance.now() - t0 < 200, `${Math.round(performance.now() - t0)} ms`);
  viderReseaux();
  assert.equal(resteAApprendre(SOURCE.replace('réseau élève', '\t  réseau élève').replaceAll('\n', '\r\n')), true);
});

test('apprendre : une ligne qu’un choix écarte n’est pas apprise', async () => {
  // M6 : « apprendre » apprenait aussi la ligne que la compilation n'interrogera pas.
  const source = `langue 2
graine 3
tempérament 11 sur la3
clinamen 0
réseau élève = transpose neurones 8
choix voie = courte 100000 | longue 1
à 0s verre interroge élève vues réponse époques 3 si voie courte
à 0s verre interroge élève vues réponse époques 200 si voie longue`;
  viderReseaux();
  remettreCompteurs();
  assert.equal(await apprendre(source, { tranche: 0 }), true);
  assert.equal(compteurs.gradients, 3 * PAIRES_VUES, 'trois époques, pas deux cents');
  remettreCompteurs();
  const c = compiler(source);
  assert.deepEqual([c.choix.voie, c.reseaux[0].epoqueMax, compteurs.gradients], ['courte', 3, 0]);
});

test('apprendre par le worker : après un abandon, plus un mot de l’avancement', async () => {
  // M5 : « Arrêté. » était écrasé par « Le réseau apprend… N % ». Horloge factice : chaque lecture avance de
  // 100 ms, si bien que chaque message du worker serait dit s'il était encore à dire.
  const horloge = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let tic = 0;
  let arrete = false;
  const apresArret = [];
  viderReseaux();
  Object.defineProperty(globalThis, 'performance', { value: { now: () => (tic += 100) }, configurable: true });
  try {
    await avecFauxWorker(async () => {
      let appels = 0;
      const appris = await apprendre(classe('0→400'), {
        poursuivre: () => {
          if (++appels >= 5) arrete = true;
          return !arrete;
        },
        onProgres: (part) => { if (arrete) apresArret.push(part); },
      });
      assert.equal(appris, false);
      assert.equal(crees[0].termine, true);
    });
  } finally {
    Object.defineProperty(globalThis, 'performance', horloge);
  }
  assert.deepEqual(apresArret, []);
});

test('apprendre : après un abandon, plus un mot de l’avancement — ni par le repli sur les tranches, ni à la toute fin', async () => {
  // Un journal comme le statut de l'écran Écrire : « Arrêté. » ne doit plus être écrasé.
  const scenario = async (source, preparer) => {
    viderReseaux();
    const journal = [];
    let actif = true;
    const arreter = () => {
      if (actif) {
        actif = false;
        journal.push('Arrêté.');
      }
    };
    const nettoyer = preparer(arreter, source);
    let appris;
    try {
      appris = await apprendre(source, { onProgres: (part) => journal.push(part), poursuivre: () => actif, silence: 60 });
    } finally {
      nettoyer();
    }
    return { appris, apres: journal.slice(journal.indexOf('Arrêté.') + 1), arrete: journal.includes('Arrêté.') };
  };
  // 1. Un worker muet ; on arrête pendant son silence : le repli sur les tranches ne doit pas partir.
  const muet = await scenario(classe('0→2', 'muet'), (arreter) => {
    const avant = { window: Object.getOwnPropertyDescriptor(globalThis, 'window'), Worker: globalThis.Worker };
    globalThis.window = globalThis;
    globalThis.Worker = class { postMessage() {} terminate() {} };
    const minuterie = setTimeout(arreter, 20);
    return () => {
      clearTimeout(minuterie);
      if (avant.window) Object.defineProperty(globalThis, 'window', avant.window);
      else delete globalThis.window;
      if (avant.Worker) globalThis.Worker = avant.Worker;
      else delete globalThis.Worker;
    };
  });
  assert.deepEqual([muet.arrete, muet.appris, muet.apres], [true, false, []], 'worker muet, arrêt pendant son silence');
  // 2. Sans worker, on arrête pendant la cession qui suit la dernière tranche : ni « fini », ni 100 %.
  const fin = await scenario(classe('0→40', 'tranches'), (arreter, source) => {
    const Vrai = globalThis.MessageChannel;
    globalThis.MessageChannel = class extends Vrai {
      constructor() {
        super();
        const envoyer = this.port2.postMessage.bind(this.port2);
        this.port2.postMessage = (m) => {
          if (!resteAApprendre(source)) arreter();
          envoyer(m);
        };
      }
    };
    return () => {
      globalThis.MessageChannel = Vrai;
    };
  });
  assert.deepEqual([fin.arrete, fin.appris, fin.apres], [true, false, []], 'tranches, arrêt pendant la dernière cession');
});

test('apprendre : une compilation glissée dans la dernière cession, qui chasse les réseaux du cache, est rattrapée — « appris » veut dire que la compilation ne fera que lire', async () => {
  const tete = 'langue 2\ngraine 7\ntempérament 11 sur la3\nclinamen 0\n';
  const A = `${tete}réseau a = prolonge neurones 16\nà 0s verre interroge a vues réponse époques 30`;
  // Trois autres réseaux : le cache n'en garde que trois, celui de A s'en va.
  const B = tete + ['x', 'y', 'z'].map((n) => `réseau ${n} = prolonge neurones 8`).join('\n') + '\n' + ['x', 'y', 'z'].map((n, i) => `à ${i}s verre interroge ${n} vues réponse époques 1`).join('\n');
  viderReseaux();
  const Vrai = globalThis.MessageChannel;
  let glisse = false;
  globalThis.MessageChannel = class extends Vrai {
    constructor() {
      super();
      const envoyer = this.port2.postMessage.bind(this.port2);
      // La première cession où A n'a plus rien à apprendre est la dernière d'« apprendre » : B s'y compile.
      this.port2.postMessage = (m) => {
        if (!glisse && !resteAApprendre(A)) {
          glisse = true;
          compiler(B);
        }
        envoyer(m);
      };
    }
  };
  let appris;
  try {
    await avecFauxWorker(async () => {
      appris = await apprendre(A);
    });
  } finally {
    globalThis.MessageChannel = Vrai;
  }
  assert.equal(glisse, true);
  assert.equal(appris, true);
  assert.equal(resteAApprendre(A), false, 'rien ne reste à apprendre quand « apprendre » dit « appris »');
  remettreCompteurs();
  assert.equal(compiler(A).ok, true);
  assert.equal(compteurs.gradients, 0, 'la compilation ne fait que lire');
});
