// LANGUE.md dit vrai : ses exemples compilent, et les messages qu'elle cite sont ceux du code.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { boltzmann, entropie } from '../src/langue/exact.js';
import { compteurs, plafondEpoques, viderReseaux } from '../src/langue/reseau.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const texte = fs.readFileSync(path.join(RACINE, 'LANGUE.md'), 'utf8');
const ligneDe = (index) => texte.slice(0, index).split('\n').length;
const blocs = [...texte.matchAll(/```clinamen\n([\s\S]*?)```/g)].map((m) => ({ source: m[1], ligne: ligneDe(m.index) }));
const debutLangue2 = texte.indexOf('\n## 8. Langue 2');

test('LANGUE.md : chaque exemple est une partition qui compile, sans erreur ni avertissement', () => {
  assert.ok(blocs.length >= 18, `${blocs.length} exemples trouvés`);
  for (const { source, ligne } of blocs) {
    const c = compiler(source);
    assert.equal(c.ok, true, `exemple de la ligne ${ligne} : ${JSON.stringify(c.erreurs.map((e) => e.message))}`);
    assert.deepEqual(c.avertissements.map((a) => a.message), [], `exemple de la ligne ${ligne}`);
  }
});

test('LANGUE.md : les exemples de la langue 2 commencent par « langue 2 » et donnent quelque chose à entendre', () => {
  assert.ok(debutLangue2 > 0);
  const exemples = blocs.filter(({ ligne }) => ligne > ligneDe(debutLangue2));
  assert.ok(exemples.length >= 15, `${exemples.length} exemples en langue 2`);
  for (const { source, ligne } of exemples) {
    assert.match(source, /^langue 2\n/, `exemple de la ligne ${ligne}`);
    const c = compiler(source);
    assert.equal(c.meta.langue, 2);
    assert.ok(c.evenements.some((e) => e.notes.length > 0), `exemple de la ligne ${ligne} : aucune note`);
  }
});

test('LANGUE.md : chaque mot de la langue 2 est documenté', () => {
  const langue2 = texte.slice(debutLangue2);
  const mots = [
    'langue 2', 'mémoire', 'rappelle', 'rétrograde', 'transpose', 'choix', 'si',
    'possibles', 'tire', 'température', 'noyau', 'halo', 'étalon', 'mondes',
    'rappelle ~', 'netteté', 'oubli', 'résumé', 'mémoire … = écoute …',
    'tempérament', 'horloge', 'gamme selon spectre', 'génération', 'échantillon',
    'chiffre', 'delta', 'trame', 'surprise',
    'réseau', 'prolonge', 'neurones', 'vues', 'interroge', 'inédites', 'question', 'réponse', 'vérité',
    'époques', 'octave', 'seul', 'depuis', 'soit', 'pouls', 'hauteur',
  ];
  for (const mot of mots) assert.ok(langue2.includes('`' + mot + '`'), `« ${mot} » n’a pas sa section`);
  for (const journal of ['tirages', 'rappels', 'captures', 'messages', 'surprises', 'bifurcation', 'reseaux', 'interrogations', 'tours', 'ecoutes']) {
    assert.ok(langue2.includes('| `' + journal + '` |'), `le journal « ${journal} » n’est pas décrit`);
  }
});

test('LANGUE.md : les erreurs et les avertissements cités sont ceux que le code sait dire', () => {
  const dossier = path.join(RACINE, 'src', 'langue');
  const code = fs.readdirSync(dossier).map((f) => fs.readFileSync(path.join(dossier, f), 'utf8')).join('\n');
  let cites = 0;
  let dansUneListe = false;
  for (const ligne of texte.split('\n')) {
    if (/^\*\*(Erreurs|Avertissements)\*\*/.test(ligne)) {
      dansUneListe = true;
    } else if (dansUneListe && ligne.startsWith('- `')) {
      // Le message cité, où « … » tient la place de ce qui varie : chaque morceau fixe doit se trouver dans le code.
      const message = /^- `([^`]+)`/.exec(ligne)[1];
      cites++;
      for (const morceau of message.split('…').map((x) => x.trim()).filter((x) => x.length >= 3)) {
        assert.ok(code.includes(morceau), `message introuvable dans src/langue : « ${morceau} » (cité : ${message})`);
      }
    } else if (ligne.trim() !== '') {
      dansUneListe = false;
    }
  }
  assert.ok(cites >= 50, `${cites} messages cités`);
});

// ------------------------------------------------------------------------------- ce que la grammaire annonce

const nombre = (cellule) => parseFloat(cellule.replace(',', '.'));
const exemple = (marque) => {
  const trouves = blocs.filter(({ source }) => source.includes(marque));
  assert.equal(trouves.length, 1, `un seul exemple attendu avec « ${marque} »`);
  return compiler(trouves[0].source);
};

test('LANGUE.md : la table de ce que la température fait à une loi est celle que donne le tirage de Boltzmann', () => {
  const lignes = texte.split('\n').filter((l) => /^\| \d+(?:,\d+)? (?:— [^|]+)?\| .* bits? \|$/.test(l));
  assert.equal(lignes.length, 5, `${lignes.length} lignes de table trouvées`);
  assert.ok(texte.includes('possibles éveil = ré5 ×5 | fa5 ×3 | la4 do5 mi5 | _'), 'la loi de l’exemple : poids 5, 3, 1 et 1');
  for (const ligne of lignes) {
    const cellules = ligne.split('|').slice(1, -1).map((c) => c.trim());
    const temperature = nombre(cellules[0]);
    const loi = boltzmann([5, 3, 1, 1], temperature);
    for (let i = 0; i < 4; i++) assert.ok(Math.abs(nombre(cellules[i + 1]) - 100 * loi[i]) < 0.051, `T = ${temperature}, possible ${i} : ${cellules[i + 1]} écrit, ${100 * loi[i]} calculé`);
    assert.ok(Math.abs(nombre(cellules[5]) - entropie(loi)) < 0.0051, `T = ${temperature} : entropie ${cellules[5]} écrite, ${entropie(loi)} calculée`);
  }
  // Et c'est bien ce que consigne un tirage de la langue
  const c = compiler('langue 2\ngraine 11\npossibles éveil = ré5 ×5 | fa5 ×3 | la4 do5 mi5 | _\nà 0s verre tire éveil toutes 1s répète 4 température 2\n');
  assert.deepEqual(c.evenements.find((e) => e.tirage).tirage.loi, boltzmann([5, 3, 1, 1], 2));
});

test('LANGUE.md : ce que la grammaire annonce de ses exemples à réseau et à écoute, le compilateur le donne', () => {
  // 8.15 — « il se trompe d'abord, puis récite »
  const recite = exemple('interroge élève vues réponse toutes 1.5s répète 6 époques 0→100');
  assert.deepEqual(recite.interrogations.map((i) => i.juste), [false, true, true, true, true, true]);
  assert.ok(recite.interrogations.every((i) => i.ensemble === 'vues' && i.role === 'réponse'));
  // 8.16 — la classe : trois rôles, la même paire à chaque mesure ; puis le tour, qui referme le cercle
  const classe = exemple('interroge élève seul depuis 0° 3°');
  assert.equal(classe.interrogations.length, 24);
  for (let k = 0; k < 8; k++) {
    const mesure = classe.interrogations.filter((i) => i.t === 1.5 * k);
    assert.deepEqual(mesure.map((i) => i.role).sort(), ['question', 'réponse', 'vérité']);
    assert.equal(new Set(mesure.map((i) => `${i.a} ${i.b} ${i.attendu} ${i.epoque}`)).size, 1);
  }
  assert.ok(classe.evenements.filter((e) => e.interrogation).every((e) => e.params.devie === 0), '« dévie 0 » est imposé');
  const [reseau] = classe.reseaux;
  assert.ok(reseau.parCoeur !== null && reseau.comprend !== null && reseau.parCoeur < reseau.comprend, 'par cœur, puis il comprend');
  const [tour] = classe.tours;
  assert.equal(tour.tour, 16);
  assert.equal(tour.justes, 16);
  assert.equal(tour.ferme, true);
  assert.deepEqual(tour.degres, Array.from({ length: 16 }, (_, k) => (3 * (k + 2)) % 17), 'de trois degrés en trois degrés');
  assert.equal(tour.degres[15], 0, 'la dernière réponse retombe sur 0°');
  // Les bornes et le calcul cités
  assert.equal(plafondEpoques(112, 53), 235);
  assert.ok(Math.abs(0.995 ** 52 - 0.77) < 0.005);
  assert.ok(1 / 53 < 0.03, 'sur 53 degrés, un réseau vierge laisse chaque degré sous le seuil du halo');
  // 8.18 — le pouls et la hauteur du verre, repris par la corde et l'orgue
  const ecoute = exemple('soit pouls = écoute pouls verre de 0s à 4s');
  const [pouls, ton] = ecoute.ecoutes;
  assert.ok(Math.abs(pouls.valeur - 0.4) < 1e-9 && pouls.unite === 's' && pouls.attaques === 10);
  assert.equal(ton.note, 'ré5');
  assert.deepEqual(ecoute.evenements.filter((e) => e.organe === 'corde').map((e) => [e.t, e.notes[0].nom]), [[4, 'ré5'], [4.8, 'ré5']]);
  assert.ok(Math.abs(ecoute.evenements.find((e) => e.organe === 'orgue').dur - 1.6) < 1e-9);
});

test('LANGUE.md : une écoute lit la liste des événements dans sa fenêtre — où qu’ils soient écrits, écarts compris, pas ce qui est écrit après', () => {
  // Écrite au-dessus de la ligne qu'elle écoute : elle l'entend (ordre du temps)
  const dessus = compiler('langue 2\ngraine 7\nclinamen 0\nsoit pouls = écoute pouls verre de 0s à 4s\nà 0s verre motif ré5 fa5 ré5 la5 ré5 fa5 ré5 _ toutes 0.5s\nà 4s corde motif ré4 la4 toutes pouls\n');
  assert.equal(dessus.ok, true);
  assert.equal(dessus.ecoutes[0].attaques, 7);
  assert.equal(dessus.ecoutes[0].valeur, 0.5);
  // Une note écrite après T2 que son écart fait sonner avant T2 n'est pas entendue
  const apres = compiler('langue 2\ngraine 7\nclinamen 1.5\nà 0s verre motif ré5 fa5 ré5 fa5 toutes 0.5s dévie 0\nsoit n = écoute pouls verre de 0s à 2s\nà 2.01s verre la5 la5 la5 la5 la5 la5\nà 4s corde ré4 durée n\n');
  assert.ok(apres.evenements.some((e) => e.organe === 'verre' && e.tNominal > 2 && e.t < 2), 'une note écrite après 2 s sonne avant 2 s');
  assert.equal(apres.ecoutes[0].attaques, 4);
  // Un chœur de quatre syllabes : une seule attaque ; une fondamentale en hertz : aucune note
  const choeur = compiler('langue 2\nclinamen 0\nà 0s chœur « la la la la » sur ré4 fa4 la4 ré4 syllabe 0.5s\nsoit pouls = écoute pouls chœur de 0s à 4s\nà 4s corde ré4 durée pouls\n');
  assert.equal(choeur.ecoutes[0].attaques, 1);
  assert.equal(choeur.ecoutes[0].repli, true);
  const spectre = compiler('langue 2\nclinamen 0\nde 0s à 4s spectre fondamentale 110Hz partiels 8\nsoit ton = écoute hauteur spectre de 0s à 4s\nà 4s orgue ton\n');
  assert.equal(spectre.ecoutes[0].repli, true);
});

test('LANGUE.md : une ligne « interroge » que le choix n’a pas retenue n’est ni interrogée ni apprise', () => {
  const piece = (option) => `langue 2\ngraine 7\ntempérament 17 sur la3\nchoix voie = classe 1 | silence 1\nréseau élève = prolonge neurones 64 vues 0.7\nà 0s verre interroge élève vues réponse toutes 1.5s répète 4 époques 0→60 si voie ${option}\nà 0s corde 0° 3°\n`;
  const tiree = compiler(piece('classe')).choix.voie;
  const ecartee = tiree === 'classe' ? 'silence' : 'classe';
  viderReseaux();
  const avant = JSON.stringify(compteurs);
  const c = compiler(piece(ecartee));
  assert.equal(c.ok, true);
  assert.deepEqual([c.interrogations.length, c.reseaux.length], [0, 0]);
  assert.equal(JSON.stringify(compteurs), avant, 'rien n’a été appris');
  assert.equal(compiler(piece(tiree)).interrogations.length, 4);
});

test('LANGUE.md : compiler à une adresse — l’exemple ne compile pas seul, et avec les options écrites il donne ce que la grammaire annonce', () => {
  const section = texte.slice(texte.indexOf('\n### 8.20 '), texte.indexOf('\n### 8.21 '));
  for (const mot of ['graine', 'choixImposes', 'variables', 'naissances', 'meta.graineEcrite', 'etatDuMonde(ms, loi)', 'compilerPage(loi, page)']) {
    assert.ok(section.includes('`' + mot + '`'), `« ${mot} » n’est pas décrit en 8.20`);
  }
  // La partition est dans un bloc nu (elle ne compile pas seule) ; l'appel, dans un bloc « js »
  const source = /```\n(langue 2\n[\s\S]*?)```/.exec(section)[1];
  const options = new Function(`return (${/```js\ncompiler\(source, (\{\n[\s\S]*?\n\})\)\n```/.exec(section)[1]});`)();
  assert.deepEqual(Object.keys(options), ['graine', 'choixImposes', 'variables', 'naissances']);
  // « Elle nomme six nombres qu'elle n'écrit pas » : sans options, chaque ligne qui en nomme un est en erreur
  assert.equal(Object.keys(options.variables).length, 6);
  for (const nom of Object.keys(options.variables)) assert.match(source, new RegExp(`(^|[ →×])${nom}( |$)`, 'm'), `la partition ne nomme pas « ${nom} »`);
  const seule = compiler(source);
  assert.equal(seule.ok, false);
  assert.deepEqual(seule.erreurs.map((e) => e.ligne), [3, 7, 8, 9]);
  // Sans une seule de ses variables, elle ne compile pas non plus : la ligne est en erreur, jamais ignorée
  for (const nom of Object.keys(options.variables)) {
    const { [nom]: _, ...autres } = options.variables;
    const c = compiler(source, { ...options, variables: autres });
    assert.ok(!c.ok && c.erreurs.every((e) => e.ligne !== null) && c.avertissements.length === 0, `sans « ${nom} »`);
  }
  // Avec les options écrites — et les mots mêmes de la grammaire
  for (const dit of ['une quarte plus bas (la3, do4, mi4)', 'le verre tire six fois, de 2 s à 4,5 s', 'vieillie de trois générations', 'la graine de naissance 5, le la5 y est mort et le fa5 a pris le dessus']) {
    assert.ok(section.includes(dit), `la grammaire ne dit plus « ${dit} »`);
  }
  const c = compiler(source, options);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.avertissements, []);
  assert.deepEqual([c.meta.graine, c.meta.graineEcrite], [12, 7]);
  assert.deepEqual(c.choix, { héritier: 'bois' });
  // « C'est la corde qui joue le thème, une quarte plus bas (la3, do4, mi4) »
  assert.deepEqual(c.evenements.filter((e) => e.rappel).map((e) => [e.organe, e.notes[0].nom]), [['corde', 'la3'], ['corde', 'do4'], ['corde', 'mi4']]);
  // « Le verre tire six fois, de 2 s à 4,5 s, dans la loi vieillie de trois générations »
  const tires = c.tirages.filter((t) => t.nom === 'ciel');
  assert.deepEqual(tires.map((t) => t.t), [2, 2.5, 3, 3.5, 4, 4.5]);
  assert.ok(tires.every((t) => t.generation === 3));
  const verre = c.evenements.filter((e) => e.organe === 'verre');
  assert.ok(verre.length >= 3 && verre.every((e) => e.params.devie === 0 && tires.some((t) => t.t === e.t)), 'les notes du verre sonnent à l’instant écrit');
  // « Avec la graine de naissance 5, le la5 y est mort et le fa5 a pris le dessus » — possibles : ré5, fa5, la5, silence
  const loi = (compile) => compile.evenements.find((e) => e.tirage).tirage.loi;
  assert.ok(loi(c)[2] === 0 && loi(c)[1] > loi(c)[0] && loi(c)[0] > 0);
  // « Quelle que soit l'option graine, qui ne change que les six tirages »
  const ailleurs = [13, 14, 15, 16].map((graine) => compiler(source, { ...options, graine }));
  for (const autre of ailleurs) assert.deepEqual(loi(autre), loi(c));
  assert.ok(ailleurs.some((autre) => autre.tirages.map((t) => t.valeur).join(' ') !== tires.map((t) => t.valeur).join(' ')));
  // Sans graine de naissance, la lignée suit la graine de la compilation
  const { naissances, ...sansNaissance } = options;
  assert.ok([12, 13, 14, 15, 16].some((graine) => JSON.stringify(loi(compiler(source, { ...sansNaissance, graine }))) !== JSON.stringify(loi(c))));
  // « Compiler avec graine: 12 donne les mêmes événements qu'écrire graine 12 en tête »
  const ecrite = compiler(source.replace('graine 7', 'graine 12'), { choixImposes: options.choixImposes, variables: options.variables, naissances: options.naissances });
  assert.deepEqual(ecrite.evenements, c.evenements);
  // « Une variable que la partition ne nomme pas est sans effet » ; « sans options, rien ne change d'un bit »
  assert.deepEqual(compiler(source, { ...options, variables: { ...options.variables, inutile: 3 } }).evenements, c.evenements);
  const { source: premier } = blocs.find((b) => b.source.includes('possibles éveil'));
  assert.deepEqual(compiler(premier, {}).evenements, compiler(premier).evenements);
});

test('LANGUE.md : variables de compilation et valeurs écoutées — un seul espace de noms, comme la grammaire le dit', () => {
  const section = texte.slice(texte.indexOf('\n### 8.20 '), texte.indexOf('\n### 8.21 '));
  for (const dit of ['elles partagent un seul espace de noms', 'Un `soit` ou un `réseau` du nom d’une variable donnée est un doublon', '`soit pouls = écoute pouls …` reste permis, une variable `pouls` ne l’est pas',
    '`toutes battue force voile`', '`de départ à fin`', 'ne se multiplie que par un nombre écrit (`battue×2`), non par une variable', 'viennent les premières ; puis celles de la partition, dans l’ordre des lignes']) {
    assert.ok(section.includes(dit), `la grammaire ne dit plus « ${dit} »`);
  }
  const messages = (c) => c.erreurs.map((e) => e.message);
  const ecoute = (nom, suite = '') => `langue 2\ntempo 60\nclinamen 0\nà 0s verre motif la4 la4 do5 la4 mi5 toutes 0.5s\nsoit ${nom} = écoute pouls verre de 0s à 4s\nà 4s corde motif ré3 la3 ré4 toutes ${nom}${suite}\n`;
  // « Un soit ou un réseau du nom d'une variable donnée est un doublon, refusé à la ligne de sa déclaration, que la
  // partition emploie la variable ou non »
  assert.deepEqual(messages(compiler(ecoute('battue'), { variables: { battue: 2 } })), ['ligne 5 : nom déjà déclaré « battue »']);
  assert.deepEqual(messages(compiler('langue 2\ntempérament 11 sur la3\nclinamen 0\nréseau élève = transpose neurones 8\n', { variables: { élève: 3 } })), ['ligne 4 : nom déjà déclaré « élève »']);
  // Les mots que la grammaire nomme sont refusés un à un, et « soit pouls = écoute pouls … » reste permis
  const mots = /une variable ne peut pas porter : ([^.]+)\./.exec(section)[1].split(', ').map((m) => m.replace(/`/g, ''));
  assert.equal(mots.length, 15);
  for (const mot of mots) assert.deepEqual(messages(compiler(ecoute('battue'), { variables: { [mot]: 1 } })), [`option « variables » : « ${mot} » est un mot de la langue`], mot);
  const permis = compiler(ecoute('pouls'));
  assert.equal(permis.ok, true);
  assert.deepEqual(permis.ecoutes.map((e) => [e.nom, e.valeur]), [['pouls', 0.5]]);
  // « Sur une même ligne, les deux se côtoient », « les bornes d'une écoute peuvent être des variables »
  const cote = compiler(ecoute('battue', ' force voile').replace('de 0s à 4s', 'de départ à fin'), { variables: { voile: 0.4, départ: 0, fin: 4 } });
  assert.equal(cote.ok, true, JSON.stringify(cote.erreurs));
  assert.deepEqual(cote.evenements.filter((e) => e.organe === 'corde').map((e) => [e.t, e.params.force]), [[4, 0.4], [4.5, 0.4], [5, 0.4]]);
  // « Une valeur écoutée ne se multiplie que par un nombre écrit, non par une variable »
  assert.deepEqual(compiler(ecoute('battue').replace('toutes battue', 'toutes battue×2')).evenements.filter((e) => e.organe === 'corde').map((e) => e.t), [4, 5, 6]);
  const fois = compiler(ecoute('battue').replace('toutes battue', 'toutes battue×coups'), { variables: { coups: 2 } });
  assert.deepEqual(fois.erreurs.map((e) => e.ligne), [6]);
  // « Les erreurs des options viennent les premières ; puis celles de la partition, dans l'ordre des lignes »
  assert.deepEqual(compiler('langue 2\nà 0s corde rê4\nà 1s corde rê5\n', { variables: { soit: 1 } }).erreurs.map((e) => e.ligne), [null, 2, 3]);
});

test('LANGUE.md : l’adresse d’une page du monde est celle que la grammaire écrit', async () => {
  const { lireLoi, compilerPage } = await import('../src/monde/loi.js');
  const { etatDuMonde } = await import('../src/monde/horloge.js');
  const loi = lireLoi(fs.readFileSync(path.join(RACINE, 'oeuvres', 'monde', 'monde.clinamen'), 'utf8'));
  // « Sa partition est une page, qui ne compile pas sans l'heure »
  assert.equal(compiler(loi.source).ok, false);
  const ms = Date.UTC(2027, 0, 1, 14, 31, 37);
  const etat = etatDuMonde(ms, loi);
  // adresse = { loi, graine, page, texte } ; le numéro de page : l'heure divisée par la durée de la page (une minute)
  assert.equal(loi.dureeDePage, 60);
  assert.deepEqual(etat.adresse, { loi: loi.empreinte, graine: loi.graine, page: Math.floor(ms / 60000), texte: `monde:${loi.empreinte}/${loi.graine}/${Math.floor(ms / 60000)}` });
  assert.deepEqual(Object.keys(etat.optionsDeCompilation), ['graine', 'choixImposes', 'variables', 'naissances']);
  // « L'adresse suffit » : la page recompilée par son seul numéro est celle que l'heure donne
  const parNumero = compilerPage(loi, etat.adresse.page).compile;
  assert.equal(parNumero.ok, true);
  // … et c'est la compilation de la partition aux options de l'heure, à ceci près : « ses sons d'orgue portent un drapeau »
  const section = texte.slice(texte.indexOf('\n### 8.20 '), texte.indexOf('\n### 8.21 '));
  for (const dit of ['ses sons d’orgue portent un drapeau, `phasePrereglee`', 'aucune partition ne peut l’écrire, `compiler` ne le pose pas', 'Le chœur et la batterie ne l’ont pas']) {
    assert.ok(section.includes(dit), `la grammaire ne dit plus « ${dit} »`);
  }
  const directe = compiler(loi.source, etat.optionsDeCompilation).evenements;
  assert.ok(directe.some((e) => e.organe === 'orgue') && directe.every((e) => !('phasePrereglee' in e)));
  assert.deepEqual(parNumero.evenements, directe.map((e) => (e.organe === 'orgue' ? { ...e, phasePrereglee: true } : e)));
  assert.deepEqual(compilerPage(loi, etat.adresse.page).compile.tirages, parNumero.tirages);
  // « Une loi retouchée a d'autres adresses »
  assert.notEqual(lireLoi(loi.source.replace('titre « Le monde »', 'titre « Un autre monde »')).empreinte, loi.empreinte);
});

test('LANGUE.md 8.12 : dans l’exemple de « surprise », la surprise des tirages suit la cible, et le la jamais entendu reste hors d’atteinte', () => {
  const source = [...texte.matchAll(/```clinamen\n([\s\S]*?)```/g)].map((m) => m[1]).find((b) => b.includes('surprise 0.5→3.5'));
  const c = compiler(source);
  assert.equal(c.ok, true);
  const tirs = c.tirages.filter((t) => t.cible !== undefined);
  assert.equal(tirs.length, 16);
  const moyenne = (l) => l.reduce((a, t) => a + t.surprise, 0) / l.length;
  // La cible monte de 0,5 à 3,5 bits ; les tirages la suivent : près d'elle en moyenne, bas au début, hauts à la fin
  assert.ok(Math.abs(tirs[0].cible - 0.5) < 1e-9 && Math.abs(tirs.at(-1).cible - 3.5) < 1e-9);
  assert.ok(tirs.reduce((a, t) => a + Math.abs(t.surprise - t.cible), 0) / tirs.length < 1.5, 'écart moyen à la cible');
  assert.ok(moyenne(tirs.slice(0, 4)) < 1 && moyenne(tirs.slice(-4)) > 2.5, `${moyenne(tirs.slice(0, 4))} puis ${moyenne(tirs.slice(-4))} bits`);
  // « Il suit d'abord le motif, puis le quitte pour le fa et le sol » ; jamais le la
  const valeurs = tirs.map((t) => t.valeur);
  assert.ok(valeurs.slice(0, 4).every((v) => ['do4', 'ré4', 'mi4'].includes(v)));
  assert.ok(valeurs.includes('fa4') && valeurs.includes('sol4') && !valeurs.includes('la4'));
  // « Le la, que la pièce n'a jamais fait entendre, vaut ici plus de huit bits, du premier tirage au dernier »
  const corde = source.split('\n').filter((l) => !l.includes(' verre tire ')).join('\n');
  const auDebut = compiler(`${corde}à 8s orgue la4 dévie 0\n`).surprises.at(-1).bits;
  const aLaFin = compiler(`${source}à 16s orgue la4 dévie 0\n`).surprises.at(-1).bits;
  assert.ok(auDebut > 8 && aLaFin > 8, `${auDebut} puis ${aLaFin} bits`);
  assert.ok(texte.includes('Le la, que la pièce n’a jamais fait entendre, vaut ici plus de huit bits, du premier tirage au dernier'));
});

test('LANGUE.md : aucun chemin local', () => {
  assert.doesNotMatch(texte, /\/Users\/|\/home\/|\/private\/|file:\/\//);
});

test('LANGUE.md 8.13 et 8.16 : hors des nombres premiers, « ferme » dit que la (p − 1)-ième réponse, juste, retombe sur d1 ; « visites » dit combien de degrés le tour a vus', () => {
  const tour = (p, d1, d2) => {
    const c = compiler(`langue 2\ngraine 3\ntempérament ${p} sur la3\nclinamen 0\nréseau r = prolonge neurones 64 vues 0.9\nà 0s verre interroge r seul depuis ${d1}° ${d2}° époques 400 température 0`);
    assert.equal(c.ok, true, JSON.stringify(c.erreurs));
    return c.tours[0];
  };
  // Douze degrés, de 0° à 4° : la marche revient à 0° tous les trois pas ; le cercle « se ferme » sur trois degrés.
  const court = tour(12, 0, 4);
  assert.deepEqual([court.tour, court.justes, court.ferme, court.visites], [11, 11, true, 3]);
  // De 0° à 5° (5 et 12 sans diviseur commun) : le tour complet.
  const complet = tour(12, 0, 5);
  assert.deepEqual([complet.tour, complet.ferme, complet.visites], [11, true, 12]);
  // Ce que le texte en dit.
  assert.ok(texte.includes('`ferme` : les `tour` réponses sont justes et la dernière retombe sur d1'), '8.13 : le sens de « ferme »');
  assert.ok(texte.includes('`visites` : combien de degrés distincts le tour a joués'), '8.13 : le sens de « visites »');
  assert.ok(texte.includes('Quand p n’est pas premier'), '8.16 : le tour hors des nombres premiers');
});

test('LANGUE.md 8.4 : sur une ligne qui tire plusieurs fois, les rampes de nombres s’étalent ; une rampe de voyelle se rejoue à chaque note', () => {
  const c = compiler('langue 2\ngraine 1\nclinamen 0\npossibles p = do4 | ré4\nà 0s spectre tire p toutes 1s répète 3 voyelle ou→a force 0.2→0.6 durée 1s');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const spectres = c.evenements.filter((e) => e.organe === 'spectre');
  assert.deepEqual(spectres.map((e) => e.params.force), [0.2, 0.4, 0.6]);
  assert.ok(spectres.every((e) => e.params.voyelle.de === 'ou' && e.params.voyelle.a === 'a'));
  assert.ok(texte.includes('Seules les rampes de nombres s’étalent ainsi ; une rampe de `voyelle` (`ou→a`) se rejoue à chaque note.'), '8.4 : la réserve des rampes de voyelle');
});
