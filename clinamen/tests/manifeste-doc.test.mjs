// MANIFESTE.md dit vrai : ses exemples compilent, ses renvois mènent à des fichiers, et ce qu'il annonce d'une
// partition, le compilateur le donne. Ce qu'il dit manquer ou ne pas savoir, une sonde le vérifie contre le dépôt, et
// elle échoue le jour où la chose existe ; le statut de chaque mot de la langue 2 et la table des auteurs aussi.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/langue/compile.js';
import { LECONS } from '../src/langue/reseau.js';
import { MODES, gammeMode } from '../src/solfege.js';
import { lireLoi, compilerPage } from '../src/monde/loi.js';
import { etatDuMonde } from '../src/monde/horloge.js';
import { LIVRES, eprouver } from '../tools/graines.mjs';
import { creerDuo, SILENCE_S } from '../src/duo/duo.js';
import { creerEtat, toucher, ecrireLoi } from '../src/un-rien/loi.js';

const RACINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const texte = fs.readFileSync(path.join(RACINE, 'MANIFESTE.md'), 'utf8');
const mecanismes = fs.readFileSync(path.join(RACINE, 'docs', 'mecanismes.md'), 'utf8');
const ligneDe = (index) => texte.slice(0, index).split('\n').length;
const blocs = [...texte.matchAll(/```clinamen\n([\s\S]*?)```/g)].map((m) => ({ source: m[1], ligne: ligneDe(m.index) }));
const livre = (rang) => {
  const dossier = path.join(RACINE, 'oeuvres', 'livres');
  return fs.readFileSync(path.join(dossier, fs.readdirSync(dossier).find((f) => f.startsWith(`${rang}-`))), 'utf8');
};
const notesDe = (c) => c.evenements.map((e) => e.notes.map((n) => n.nom).join('+'));
// Les pas d'un tour sans maître, en degrés sur cinquante-trois : le premier se compte depuis le second degré du départ
const pasDe = (tour) => tour.degres.map((d, i) => (d - (i === 0 ? tour.depart[1] : tour.degres[i - 1]) + 53) % 53);

test('MANIFESTE.md : chaque exemple est une partition en langue 2 qui compile, sans erreur ni avertissement', () => {
  assert.ok(blocs.length >= 2, `${blocs.length} exemples trouvés`);
  for (const { source, ligne } of blocs) {
    assert.match(source, /^langue 2\n/, `exemple de la ligne ${ligne}`);
    const c = compiler(source);
    assert.equal(c.ok, true, `exemple de la ligne ${ligne} : ${JSON.stringify(c.erreurs.map((e) => e.message))}`);
    assert.deepEqual(c.avertissements.map((a) => a.message), [], `exemple de la ligne ${ligne}`);
  }
});

test('MANIFESTE.md : l’ouverture — une loi à trois issues, huit tirages, et à la graine écrite la suite que la page dit', () => {
  const { source } = blocs[0];
  const c = compiler(source);
  // La loi telle qu'elle est écrite : le ré deux fois sur quatre, le la une fois, le silence une fois
  assert.deepEqual(c.evenements[0].tirage.loi, [0.5, 0.25, 0.25]);
  assert.ok(c.tirages.every((t) => t.temperature === 1));
  // « dévie 0 » est sur chaque note qui sonne
  assert.ok(c.evenements.every((e) => e.params.devie === 0));
  // Ce que la page annonce, mot pour mot
  assert.deepEqual(c.tirages.map((t) => t.valeur), ['ré5', '_', 'la4', '_', 'ré5', 'ré5', 'la4', '_']);
  assert.ok(texte.includes('elle sonne ré, se tait, la, se tait, ré, ré, la, se tait'));
  // La même graine redonne la même suite ; une autre graine, une autre suite de la même loi
  assert.deepEqual(compiler(source).tirages.map((t) => t.valeur), c.tirages.map((t) => t.valeur));
  const autre = compiler(source.replace(/^graine \d+$/m, 'graine 10'));
  assert.deepEqual(autre.evenements[0].tirage.loi, [0.5, 0.25, 0.25]);
  assert.notDeepEqual(autre.tirages.map((t) => t.valeur), c.tirages.map((t) => t.valeur));
});

test('MANIFESTE.md : ce qui ne bouge pas — l’ouverture de la cloche, la loi et la liste, le secret, l’écart venu du dehors, comprendre c’est prédire', () => {
  for (const dit of ['Donnez à la cloche deux notes et le droit de se taire.', 'Une partition est une loi, pas une liste. Jouer, c’est tirer.',
    '**secret pour l’oreille, jamais pour l’esprit.**', 'Le remède est l’écart venu du dehors.',
    '## Comprendre, c’est prédire', 'Qui a compris `oubli` sait, sans rien jouer']) {
    assert.ok(texte.includes(dit), `la page ne dit plus « ${dit} »`);
  }
  // Deux épreuves, dites pour ce qu'elles sont ; la règle d'entrée appliquée une fois (DC-18)
  assert.ok(texte.includes('Deux épreuves ont eu lieu. La première, avant que la règle soit formulée'));
  assert.ok(texte.includes('La seconde a appliqué la règle, avec son témoin, à un mot de la langue, `rappelle ~`'));
  // Ce que la prothèse relit, Livre par Livre
  assert.ok(texte.includes('Pour le Livre VI, la prothèse relit encore la partition compilée, pas le son ; pour le Livre III, elle relit dans le son ses rappels par ressemblance.'));
  // L'hypothèse des neurosciences a ses références, en note
  assert.match(texte, /^\[\^cerveau\]: .*\(2014\).*\(2019\)\.$/m);
});

test('MANIFESTE.md : chaque fichier vers lequel la page renvoie est dans le dépôt', () => {
  const renvois = [...texte.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]).filter((r) => !/^[a-z]+:/i.test(r));
  assert.ok(renvois.length >= 10, `${renvois.length} renvois trouvés`);
  for (const renvoi of new Set(renvois)) {
    assert.ok(fs.existsSync(path.join(RACINE, renvoi.replace(/#.*$/, ''))), `renvoi sans fichier : ${renvoi}`);
  }
});

test('MANIFESTE.md : ce qui contredisait la thèse n’y est plus, ni chemin local', () => {
  for (const retire of ['Cap v2', 'chaque interprétation diffère', 'premier langage', 'pour des intelligences artificielles']) {
    assert.ok(!texte.includes(retire), `« ${retire} » est revenu`);
  }
  assert.doesNotMatch(texte, /\/Users\/|\/home\/|\/private\/|file:\/\//);
});

test('MANIFESTE.md : qui a compris « oubli » prédit ce qui revient — exp(−âge / fenêtre), graine après graine', () => {
  const { source } = blocs.find((b) => b.source.includes('oubli 20s'));
  assert.ok(source.includes('mémoire chant = ré4 fa4 sol4 la4 do5 si4 la4 sol4'), 'un chant de huit notes');
  assert.ok(/^à 0s corde rappelle chant /m.test(source) && /^à 20s verre rappelle ~ /m.test(source), 'vingt secondes entre le chant et le rappel');
  const GRAINES = 400;
  const moyenne = (fenetre) => {
    let notes = 0;
    for (let g = 1; g <= GRAINES; g++) {
      const c = compiler(source.replace(/^graine \d+$/m, `graine ${g}`).replace('oubli 20s', `oubli ${fenetre}s`));
      assert.equal(c.ok, true);
      notes += c.evenements.filter((e) => e.organe === 'verre').length;
    }
    return notes / GRAINES;
  };
  // Chaque note revient avec la probabilité exp(−20 / fenêtre) : huit notes, quatre cents graines
  for (const fenetre of [20, 80]) {
    const attendu = 8 * Math.exp(-20 / fenetre);
    const mesure = moyenne(fenetre);
    assert.ok(Math.abs(mesure - attendu) < 0.3, `oubli ${fenetre}s : ${mesure} notes en moyenne, ${attendu} attendues`);
  }
  // « un peu plus d'une fois sur trois », « près de quatre notes sur cinq », « aucune »
  assert.ok(Math.exp(-1) > 1 / 3 && Math.exp(-1) < 0.4);
  assert.ok(Math.exp(-1 / 4) > 0.75 && Math.exp(-1 / 4) < 0.8);
  assert.equal(moyenne(1), 0);
});

test('MANIFESTE.md : un ré de corde à la place d’un ré de cloche ne change rien au compte des bits', () => {
  const piece = (organe) => compiler(`langue 2\ngraine 6\nclinamen 0\nà 0s ${organe} motif ré4 fa4 ré4 fa4 ré4 la4 ré4 fa4 toutes 0.5s\n`);
  const corde = piece('corde');
  const cloche = piece('cloche');
  assert.equal(corde.surprises.length, 8);
  assert.deepEqual(corde.surprises.map((s) => s.bits), cloche.surprises.map((s) => s.bits));
  assert.equal(corde.stats.surpriseMoyenne, cloche.stats.surpriseMoyenne);
});

test('MANIFESTE.md : deux lois qui jouent la même note à température nulle — « température » les départage', () => {
  const piece = (loi, temperature) => compiler(`langue 2\ngraine 4\nclinamen 0\npossibles loi = ${loi}\nà 0s cloche tire loi toutes 1s répète 12${temperature} dévie 0\n`);
  for (const loi of ['ré5 ×5 | fa5 ×3', 'ré5 ×2 | la5']) assert.ok(texte.includes('`' + loi + '`'), `la page cite la loi ${loi}`);
  assert.deepEqual(notesDe(piece('ré5 ×5 | fa5 ×3', '')), Array(12).fill('ré5'));
  assert.deepEqual(notesDe(piece('ré5 ×2 | la5', '')), Array(12).fill('ré5'));
  assert.ok(notesDe(piece('ré5 ×5 | fa5 ×3', ' température 1')).includes('fa5'));
  assert.ok(notesDe(piece('ré5 ×2 | la5', ' température 1')).includes('la5'));
});

test('MANIFESTE.md : six Livres sont écrits, et la page en dit une phrase chacun', () => {
  const rangs = fs.readdirSync(path.join(RACINE, 'oeuvres', 'livres')).map((f) => f[0]).sort();
  assert.deepEqual(rangs, ['1', '2', '3', '4', '5', '6']);
  assert.ok(texte.includes('six livres, et les six sont écrits ici'));
  for (const chiffre of ['I', 'II', 'III', 'IV', 'V', 'VI']) assert.match(texte, new RegExp(`^- \\*\\*${chiffre}\\. `, 'm'), `le Livre ${chiffre} n’a pas sa phrase`);
});

test('MANIFESTE.md : ce que la page dit des Livres II, III et VI se recompte sur leurs partitions', () => {
  // Livre II : à 1:28, premier temps de la section « L'écart », un monde tire l'écart et l'autre la chute
  const deux = compiler(livre(2));
  assert.deepEqual({ t: deux.bifurcation.t, nom: deux.bifurcation.nom, mondeA: deux.bifurcation.mondeA, mondeB: deux.bifurcation.mondeB }, { t: 88, nom: 'phrase', mondeA: 'écart', mondeB: 'chute' });
  const sectionEcart = deux.evenements.filter((e) => /écart/i.test(e.section));
  assert.equal(Math.min(...sectionEcart.map((e) => e.tNominal ?? e.t)), 88);
  // « La séparation des mondes du Livre II au premier temps de « L'écart » […], c'est la graine qui les donne » : à une
  // autre graine, les mondes se séparent ailleurs
  assert.ok(texte.includes('la séparation des mondes du Livre II au premier temps de « L’écart »'));
  const ailleurs = compiler(livre(2).replace(/^graine\s+\d+$/m, 'graine 1')).bifurcation;
  assert.ok(ailleurs.t !== 88 && ailleurs.nom !== 'phrase', `graine 1 : bifurcation à ${ailleurs.t} s sur « ${ailleurs.nom} »`);
  // Livre III : « chaque rappel est capté pour être rappelé à son tour » — chaque rappel retrouve d'abord la dernière capture
  const chaineTenue = (c) => c.rappels.every((r) => r.dominant === (c.captures.filter((x) => x.t <= r.t).at(-1)?.nom ?? 'chant'));
  assert.equal(chaineTenue(compiler(livre(3))), true);
  // Livre VI : treize possibles, quatorze tirages connus par génération, une seule note à la vingt-huitième
  const source = livre(6);
  const six = compiler(source);
  assert.equal(six.evenements.find((e) => e.tirage).tirage.loi.length, 13);
  const echantillons = [...source.matchAll(/échantillon (\d+)/g)].map((m) => m[1]);
  assert.ok(echantillons.length > 0 && echantillons.every((n) => n === '14'));
  const entropie = (generation) => six.tirages.filter((t) => t.generation === generation).map((t) => t.entropie);
  assert.ok(entropie(27).length > 0 && entropie(27).every((h) => h > 0));
  assert.ok(entropie(28).length > 0 && entropie(28).every((h) => h === 0));
  assert.equal(new Set(six.tirages.filter((t) => t.generation >= 28).map((t) => t.valeur)).size, 1);
});

test('MANIFESTE.md : Livre V — deux leçons, trois tours sans maître (zéro pas, cinq pas, le tour des cinquante-trois degrés), et un épilogue qui s’arrête à « par cœur »', () => {
  const c = compiler(livre(5));
  assert.equal(c.ok, true);
  // « Sa leçon, prolonge » ; l'épilogue enseigne l'autre, l'addition des degrés
  const [eleve, noms] = c.reseaux;
  assert.deepEqual([eleve.tache, noms.tache], ['prolonge', 'transpose']);
  assert.ok(texte.includes('prolonger l’intervalle') && texte.includes('l’addition des degrés'));
  // « Un oiseau chante, et la pièce prend son pouls en l'écoutant » : la classe et les tours marchent à ce pouls
  const pouls = c.ecoutes.find((x) => x.mesure === 'pouls');
  assert.ok(pouls && !pouls.repli && c.tours.every((x) => Math.abs(x.toutes - pouls.valeur) < 1e-9));
  // « Trois fois on le laisse marcher seul, du même départ : zéro pas ; cinq pas ; cinquante-deux réponses font le tour
  // des cinquante-trois degrés jusqu'à sa première note »
  const [un, deux, trois] = c.tours;
  assert.equal(c.tours.length, 3);
  assert.ok(c.tours.every((x) => x.reseau === eleve.nom && x.depart.join(' ') === un.depart.join(' ') && x.temperature === 0));
  assert.deepEqual(c.tours.map((x) => x.justes), [0, 5, 52]);
  assert.deepEqual([trois.pas, trois.tour, trois.visites, trois.ferme, trois.degres.at(-1)], [52, 52, 53, true, trois.depart[0]]);
  assert.equal(eleve.p, 53);
  for (const dit of ['il récite, zéro pas', 'il commence, cinq pas', 'cinquante-deux réponses font le tour des cinquante-trois degrés']) assert.ok(texte.includes(dit), `la page ne dit plus « ${dit} »`);
  // « S'arrête quand elle est sue par cœur » : l'élève de l'épilogue sait par cœur et n'a pas compris
  assert.ok(noms.parCoeur !== null && noms.comprend === null);
  assert.ok(eleve.parCoeur !== null && eleve.comprend !== null);
  // « Au Livre V, après cinq pas justes, l'élève prend un autre intervalle et le répète seize fois » (deuxième tour)
  assert.ok(texte.includes('Au Livre V, après cinq pas justes, l’élève prend un autre intervalle et le répète seize fois'));
  const pas = pasDe(deux);
  const juste = (deux.depart[1] - deux.depart[0] + 53) % 53;
  assert.deepEqual(pas.slice(0, 5), Array(5).fill(juste));
  const faux = pas[5];
  assert.notEqual(faux, juste);
  assert.deepEqual(pas.slice(6, 22), Array(16).fill(faux));
  assert.notEqual(pas[22], faux);
  // La graine publiée est une de celles où la forme tombe, selon le critère que l'outil recompte
  assert.deepEqual(eprouver(5), { ok: true, raisons: [] });
});

test('MANIFESTE.md : le monde — une page d’une minute qui ne compile pas sans l’heure, deux lignées et leur relève deux fois par jour, un orgue le même pour tous', () => {
  const loi = lireLoi(fs.readFileSync(path.join(RACINE, 'oeuvres', 'monde', 'monde.clinamen'), 'utf8'));
  assert.equal(loi.dureeDePage, 60);
  assert.equal(compiler(loi.source).ok, false, 'seule, la page ne compile pas');
  // Le manifeste garde la vie des lignées ; le détail de l'horloge, ses bornes et sa limite sont dans docs/mecanismes.md.
  for (const dit of ['vingt-quatre heures chacune, nées à douze heures d’écart', 'À six heures et à dix-huit heures, temps universel, l’aînée meurt',
    'le nom du nouveau-né, trois notes', 'deux fois par jour, une lignée meurt après avoir appris d’elle-même, et une autre naît d’une loi neuve']) {
    assert.ok(texte.includes(dit), `la page ne dit plus « ${dit} »`);
  }
  for (const dit of ['une page d’une minute, et seule elle ne compile pas', 'gestes, réponses et noms sont écrits `dévie 0`', 'l’accord des horloges reste la condition du rendez-vous',
    'l’orgue du monde est le même pour tous, jusqu’à la phase']) {
    assert.ok(mecanismes.includes(dit), `docs/mecanismes.md ne dit plus « ${dit} »`);
  }
  const H = 3600000;
  const jour = Date.UTC(2027, 0, 1);
  // « La même page pour tous au même instant » est tenu par tests/monde-horloge.test.mjs (quatre fuseaux, aucun accès à
  // une horloge). Ici : deux instants de la même minute donnent la même page à compiler ; la minute d'après, une autre.
  const a = etatDuMonde(jour + 14 * H + 1234, loi);
  const plusTard = etatDuMonde(jour + 14 * H + 58000, loi);
  assert.deepEqual([plusTard.page, plusTard.optionsDeCompilation], [a.page, a.optionsDeCompilation]);
  const suivante = etatDuMonde(jour + 14 * H + 60000, loi);
  assert.equal(suivante.page, a.page + 1);
  assert.notEqual(suivante.optionsDeCompilation.graine, a.optionsDeCompilation.graine);
  // « Une page se recompile par son seul numéro »
  const page = compilerPage(loi, a.page).compile;
  assert.equal(page.ok, true);
  // « Chaque page marque ses sons d'orgue » : la page du monde est la partition compilée aux options de l'heure, et
  // ses sons d'orgue, eux seuls, portent en plus la marque qui prérègle leur phase de départ — ni le chœur ni la
  // batterie ne la portent. (Que l'organe ne la suive que s'il la voit, et qu'aucune œuvre ni aucun Livre ne la
  // porte : tests/monde-orgue.test.mjs.)
  const directe = compiler(loi.source, a.optionsDeCompilation).evenements;
  assert.ok(directe.some((e) => e.organe === 'orgue'));
  assert.deepEqual(page.evenements, directe.map((e) => (e.organe === 'orgue' ? { ...e, phasePrereglee: true } : e)));
  const langage = compilerPage(loi, etatDuMonde(jour + 17 * H + 12 * 60000, loi).page).compile.evenements;
  const peste = compilerPage(loi, etatDuMonde(jour + 21 * H + 40 * 60000, loi).page).compile.evenements;
  assert.ok(langage.some((e) => e.organe === 'choeur') && peste.some((e) => e.organe === 'batterie'));
  assert.ok([...langage, ...peste].every((e) => (e.organe === 'orgue') === (e.phasePrereglee === true)));
  // « Deux lignées, vingt-quatre heures chacune, nées à douze heures d'écart » ; « à six heures et à dix-huit heures, l'aînée meurt »
  for (const heure of [0, 5, 7, 13, 19, 23]) {
    const [ainee, cadette] = etatDuMonde(jour + heure * H + 30 * 60000, loi).lignees;
    assert.equal(cadette.naissance - ainee.naissance, 12 * H);
    assert.ok(ainee.age >= 12 * H && ainee.age < 24 * H && cadette.age >= 0 && cadette.age < 12 * H);
    assert.ok([6, 18].includes(new Date(cadette.naissance).getUTCHours()));
  }
  for (const heure of [6, 18]) {
    assert.equal(etatDuMonde(jour + heure * H, loi).heure, 'relève');
    assert.equal(etatDuMonde(jour + heure * H - 1, loi).heure, 'veille');
    // La survivante est l'aînée d'après l'heure ; celle qui était l'aînée n'est plus
    const avant = etatDuMonde(jour + heure * H - 1, loi).lignees;
    const apres = etatDuMonde(jour + heure * H, loi).lignees;
    assert.equal(apres[0].rang, avant[1].rang);
    assert.ok(!apres.some((l) => l.rang === avant[0].rang));
    // « Une lignée meurt après avoir appris d'elle-même, et une autre naît d'une loi neuve » : celle qui meurt a usé sa
    // loi de génération en génération ; la nouvelle naît d'une graine de naissance à elle, à la génération 0
    assert.ok(avant[0].generation > 0, `génération de la mourante : ${avant[0].generation}`);
    assert.equal(apres[1].generation, 0);
    assert.ok(!avant.some((l) => l.graine === apres[1].graine));
    // « La survivante écoute encore la place vide, et ne répond plus ; puis le nom du nouveau-né, trois notes »
    const releve = compilerPage(loi, etatDuMonde(jour + heure * H, loi).page).compile;
    assert.equal(releve.ok, true);
    const placeVide = releve.captures.filter((x) => x.nom.startsWith(`appel-${avant[0].place}-`));
    assert.ok(placeVide.length === 10 && placeVide.every((x) => x.notes === 0), 'à la relève, chaque écoute de la place de la morte revient vide');
    assert.equal(releve.evenements.filter((e) => e.rappel?.startsWith('appel-') && e.notes.length > 0).length, 0);
    assert.equal(releve.evenements.filter((e) => e.organe === 'orgue' && e.rappel?.startsWith('ton')).length, 3);
    const veille = compilerPage(loi, etatDuMonde(jour + heure * H - 1, loi).page).compile;
    assert.ok(veille.evenements.filter((e) => e.rappel?.startsWith('appel-') && e.notes.length > 0).length > 0, 'la veille, la cadette répond');
    // « Gestes, réponses et noms sont écrits dévie 0 »
    for (const c of [veille, releve]) assert.ok(c.evenements.filter((e) => e.rappel).every((e) => e.params.devie === 0));
  }
});

test('MANIFESTE.md : la graine se choisit — chaque Livre que l’outil compte est un tirage retenu, et l’erreur du Livre V au sixième pas tient à sa graine', () => {
  assert.ok(texte.includes('chaque Livre publié en est un tirage retenu'));
  assert.ok(texte.includes('l’erreur de l’élève du Livre V au sixième pas, c’est la graine qui les donne'));
  assert.ok(texte.includes('Un outil compte les graines où tombe la forme d’un Livre ([`tools/graines.mjs`](tools/graines.mjs))'));
  // À sa graine publiée, chaque Livre que l'outil sait compter a la forme que son critère demande
  assert.deepEqual(Object.keys(LIVRES), ['2', '3', '5', '6']);
  for (const rang of Object.keys(LIVRES)) assert.deepEqual(eprouver(rang), { ok: true, raisons: [] }, `Livre ${rang}`);
  // À une autre graine, le deuxième tour du Livre V ne se trompe pas au sixième pas (graine 1 : dès le premier)
  const ailleurs = compiler(livre(5).replace(/^graine\s+\d+$/m, 'graine 1'));
  assert.equal(ailleurs.ok, true);
  assert.notEqual(ailleurs.tours[1].justes, 5);
});

test('MANIFESTE.md : sans cadre emprunté — la pluie de fond du Livre I tombe dans un mode écrit en douze ; un tempérament va jusqu’à 311 pas', () => {
  assert.ok(texte.includes('la pluie de fond du Livre I tombe dans un mode écrit en douze'));
  const un = compiler(livre(1));
  const pluies = un.evenements.filter((e) => e.organe === 'pluie');
  assert.ok(pluies.length > 0);
  for (const e of pluies) {
    assert.ok(e.params.mode && e.params.mode.nom in MODES, 'la pluie porte un mode de la première langue');
    // la fonderie tire les grains de la pluie dans cette gamme : des demi-tons entiers
    const gamme = gammeMode(e.params.mode.tonique, e.params.mode.nom, 0, 127);
    assert.ok(gamme.length > 0 && gamme.every(Number.isInteger));
  }
  // La pluie sans mémoire, elle, tire des degrés du tempérament à cinquante-trois pas
  assert.ok(un.tirages.length > 0 && un.tirages.every((t) => /^\d+°$/.test(t.valeur)), 'la pluie sans mémoire tire des degrés');
  // « N jusqu'à 311 »
  assert.ok(texte.includes('un tempérament de N pas par octave, N jusqu’à 311'));
  const temperament = (n) => compiler(`langue 2\ntempérament ${n} sur la3\nà 0s cloche 1° dévie 0\n`);
  assert.equal(temperament(311).ok, true);
  assert.equal(temperament(312).ok, false);
});

test('MANIFESTE.md : le recuit de la mémoire — un rappel peu net mêle trois souvenirs ; capté, il revient entier sur un fragment qu’aucun souvenir écrit ne contient', () => {
  assert.ok(texte.includes('un fragment qu’aucun souvenir écrit ne contient rappelle tout entier le mélange qui l’a produit'));
  const ecrits = { a: 'ré4 mi4 fa4 sol4 la4 si4 do5 ré5', b: 'la4 sol4 fa4 mi4 ré4 do4 si3 la3', c: 'ré4 la4 ré5 la4 fa4 do5 fa5 do5' };
  const source = ['langue 2', 'graine 5', 'clinamen 0', ...Object.entries(ecrits).map(([nom, notes]) => `mémoire ${nom} = ${notes}`),
    'mémoire mélange = écoute verre de 0s à 4s toutes 0.5s', 'à 0s verre rappelle ~ ré4 netteté 0.5 toutes 0.5s dévie 0', ''].join('\n');
  const flou = compiler(source);
  assert.equal(flou.ok, true);
  // Un rappel à faible netteté : les trois souvenirs pèsent autant, et chacun donne au moins une note du mélange
  assert.deepEqual(flou.rappels[0].poids.map((p) => Math.round(p.poids * 1000)), [333, 333, 333]);
  const melange = flou.evenements.filter((e) => e.organe === 'verre').map((e) => e.notes[0].nom);
  assert.equal(melange.length, 8);
  for (const notes of Object.values(ecrits)) assert.ok(melange.some((n, j) => notes.split(' ')[j] === n && Object.values(ecrits).filter((x) => x.split(' ')[j] === n).length === 1));
  // On capte ce mélange
  assert.deepEqual(flou.captures, [{ nom: 'mélange', t: 4, notes: 8, pas: 8 }]);
  // Un fragment du mélange qu'aucun souvenir écrit ne contient, rappelé à forte netteté, rend le mélange tout entier
  const debut = [...Array(6).keys()].find((j) => !Object.values(ecrits).some((s) => s.includes(melange.slice(j, j + 3).join(' '))));
  const fragment = melange.slice(debut, debut + 3).join(' ');
  const net = compiler(`${source}à 6s cloche rappelle ~ ${fragment} netteté 40 toutes 0.5s dévie 0\n`);
  const rappel = net.rappels.at(-1);
  assert.deepEqual([rappel.dominant, rappel.fidelite], ['mélange', 1]);
  assert.deepEqual(net.evenements.filter((e) => e.organe === 'cloche').map((e) => e.notes[0].nom), melange);
});

test('MANIFESTE.md : l’écart fécond et l’héritage d’une erreur sont permis par la langue ; le rêve ne l’est pas', () => {
  assert.ok(texte.includes('Les deux premières de celles-ci sont ici parce que la langue les permet déjà ; le rêve demandera un mot nouveau'));
  const cinq = compiler(livre(5));
  const [recite, , compris] = cinq.tours.map((t) => t.epoque);
  // L'élève du Livre V, chauffé, dans le tour sans maître : à l'âge du premier tour et à l'âge du troisième
  const eleve = (epoque, d1, d2, reponses, temperature) => compiler(`langue 2\ngraine 46\ntempo 60\ntempérament 53 sur la3\nclinamen 0\nréseau élève = prolonge\nà 0s verre interroge élève seul depuis ${d1}° ${d2}° toutes 0.5s répète ${reponses} époques ${epoque} température ${temperature}\n`).tours[0];
  const egauxAuPrecedent = (p) => p.filter((x, i) => i > 0 && x === p[i - 1]).length;
  // « Celui qui a compris tient chaque nouvel intervalle où l'écart le jette, et repart en ligne droite d'ailleurs. L'écart
  // est tiré ; le pacte est appris. » Chauffé, il saute, puis marche en lignes droites ; et chaque intervalle où un saut
  // l'a jeté est celui que sa loi prolonge : repris à température nulle de ce point, il le tient.
  const chaud = eleve(compris, 0, 31, 52, 1.5);
  const lui = pasDe(chaud);
  const degres = [...chaud.depart, ...chaud.degres];
  const sauts = lui.map((x, i) => i).filter((i) => i > 0 && lui[i] !== lui[i - 1]);
  assert.ok(sauts.length > 0, 'l’écart l’a jeté ailleurs');
  assert.ok(egauxAuPrecedent(lui) >= (3 * lui.length) / 4, `${egauxAuPrecedent(lui)} pas égaux au précédent sur ${lui.length}`);
  for (const i of sauts.filter((j) => lui[j] !== 0)) {
    assert.deepEqual(pasDe(eleve(compris, degres[i + 1], degres[i + 2], 8, 0)), Array(8).fill(lui[i]), `après le saut du pas ${i}`);
  }
  // « Celui qui récite ne fait que du bruit » : presque jamais deux fois le même pas
  const bruit = pasDe(eleve(recite, 0, 31, 52, 1.5));
  assert.ok(egauxAuPrecedent(bruit) < bruit.length / 4, `${egauxAuPrecedent(bruit)} pas égaux au précédent sur ${bruit.length}`);
  // « Donner cette erreur pour départ à un second réseau » : il part de l'intervalle faux du deuxième tour, et le prolonge
  const deux = cinq.tours[1];
  const suite = [...deux.depart, ...deux.degres];
  const faux = pasDe(deux)[5];
  const heritier = compiler(`langue 2\ngraine 46\ntempérament 53 sur la3\nclinamen 0\nréseau élève = prolonge\nréseau héritier = prolonge\nà 0s verre interroge héritier seul depuis ${suite[6]}° ${suite[7]}° toutes 0.5s répète 12 époques ${compris} température 0\n`);
  assert.equal(heritier.ok, true);
  assert.equal((suite[7] - suite[6] + 53) % 53, faux);
  assert.deepEqual(pasDe(heritier.tours[0]), Array(12).fill(faux));
  // « Le rêve » — un réseau qui apprendrait de ses propres réponses — n'est pas dans la langue : deux leçons, et rien d'autre
  assert.deepEqual(Object.keys(LECONS).sort(), ['prolonge', 'transpose']);
});

test('MANIFESTE.md : sans cadre emprunté, le temps non plus — les décharges sonnent au seuil, et le pouls où elles s’accordent, aucun tempo ni aucune grille ne l’écrit', () => {
  const phrase = 'cinq neurones qui fuient et se font taire les uns les autres sonnent quand leur potentiel passe un seuil, et le pouls où ils finissent par s’accorder n’est écrit par aucun tempo ni aucune grille';
  const section = texte.slice(texte.indexOf('## Sans cadre emprunté'), texte.indexOf('## Écrite par des IA'));
  assert.ok(section.includes(phrase) && section.includes('oeuvres/hors-livres/3-decharges.clinamen'));
  const source = fs.readFileSync(path.join(RACINE, 'oeuvres', 'hors-livres', '3-decharges.clinamen'), 'utf8');
  const c = compiler(source);
  // Cinq neurones, qui fuient et s'inhibent ; une note sonne à chaque décharge, et chaque décharge est un passage du seuil.
  assert.equal(c.decharges[0].potentiels.length, 5);
  assert.ok(c.decharges.every((x) => x.potentiels[x.neurone] === 1 && x.inhibition > 0));
  assert.equal(c.evenements.filter((e) => e.decharge).length, c.decharges.length);
  // Aucune grille : aucune ligne n'écrit « toutes », « répète » ni de tempo ; et en écrire un ne déplace aucune décharge.
  const lignes = source.split('\n').filter((l) => !l.trimStart().startsWith('#'));
  assert.ok(lignes.every((l) => !/(^|\s)(toutes|répète|tempo)(\s|$)/.test(l)));
  for (const tempo of [60, 137]) {
    const autre = compiler(source.replace('\ndurée 3:30', `\ntempo ${tempo}\ndurée 3:30`));
    assert.deepEqual(autre.decharges.map((x) => x.t), c.decharges.map((x) => x.t), `tempo ${tempo}`);
  }
  // Ils finissent par s'accorder : un pouls parfait, chacun à son tour ; et ce pouls n'est écrit dans aucune ligne.
  const accord = c.decharges.filter((x) => x.t >= 90 && x.t < 120);
  const ints = accord.slice(1).map((x, k) => x.t - accord[k].t);
  assert.ok(ints.every((x) => Math.abs(x - ints[0]) < 0.002));
  assert.ok(accord.every((x, k) => k < 5 || x.neurone === accord[k - 5].neurone) && new Set(accord.slice(0, 5).map((x) => x.neurone)).size === 5);
  assert.ok(!lignes.join('\n').includes(ints[0].toFixed(2)));
});

// ----------------------------------------------------------------- qui parle, qui a fait quoi, le statut des mots

const DEPOT = path.join(RACINE, '..');
const lire = (chemin) => fs.readFileSync(path.join(RACINE, chemin), 'utf8');
const langue = lire('LANGUE.md');
const vitrine = fs.readFileSync(path.join(DEPOT, 'README.md'), 'utf8');
const sansAccent = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Tous les fichiers d'un dossier de clinamen/, chemins relatifs ; ni dépendances, ni modules engendrés par le build.
const marcher = (dossier) => (fs.existsSync(path.join(RACINE, dossier)) ? fs.readdirSync(path.join(RACINE, dossier), { withFileTypes: true }) : []).flatMap((e) => {
  const chemin = path.posix.join(dossier, e.name);
  if (e.isDirectory()) return ['node_modules', 'generated'].includes(e.name) ? [] : marcher(chemin);
  return [chemin];
});
const partitions = marcher('oeuvres').filter((f) => f.endsWith('.clinamen'));
// La section de la page que commence un titre, jusqu'au titre suivant de même rang ou plus haut.
const sectionDe = (page, titre) => {
  const debut = page.indexOf(`\n${titre}\n`);
  assert.ok(debut >= 0, `titre introuvable : ${titre}`);
  const rang = titre.match(/^#+/)[0].length;
  const suite = page.slice(debut + titre.length + 1);
  const fin = suite.search(new RegExp(`\\n#{1,${rang}} `));
  return fin < 0 ? suite : suite.slice(0, fin);
};

test('MANIFESTE.md : le « je » est signé et daté, un auteur parmi plusieurs ; la page ne dit pas que l’œuvre est l’IA, et ne nomme personne', () => {
  const signature = /Qui dit « je » : Fable, un modèle de langue de la famille Claude, le (\d{1,2}) (\p{L}+) (\d{4})\./u.exec(texte);
  assert.ok(signature, 'la page ne dit pas qui dit « je », ni quand');
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const date = Date.UTC(Number(signature[3]), MOIS.indexOf(signature[2]), Number(signature[1]));
  // Une vraie date : après la première version publiée ici (10 décembre 2026), pas dans l'avenir.
  assert.ok(MOIS.includes(signature[2]) && date >= Date.UTC(2026, 11, 10) && date <= Date.now(), `date de la signature : ${signature.slice(1).join(' ')}`);
  assert.ok(texte.includes('Je suis un auteur parmi plusieurs'));
  // La signature vient avec le premier « je » : avant le premier trait de séparation.
  assert.ok(signature.index < texte.indexOf('\n---\n'));
  assert.doesNotMatch(texte, /œuvre,? (?:c’)?est (?:l’IA|une IA|l’intelligence artificielle|la machine)/i);
  assert.ok(texte.includes('Aucune n’est l’œuvre'));
  // Aucun nom de personne : pas celui que porte le paquet, ni un compte.
  const { author } = JSON.parse(lire('package.json'));
  assert.ok(author && !texte.toLowerCase().includes(author.toLowerCase()), 'le nom du paquet est dans la page');
  assert.doesNotMatch(texte, /@[\w-]+|\[bot\]/);
});

test('MANIFESTE.md : la table des auteurs — chaque signature de partition et chaque œuvre de l’atelier y est, et ce qu’elle dit se recompte dans le dépôt', () => {
  const table = sectionDe(texte, '### Qui a fait quoi');
  const rangs = table.split('\n').filter((l) => l.startsWith('| ') && !/^\| -+/.test(l)).slice(1).map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
  assert.ok(rangs.length >= 6 && rangs.every((r) => r.length === 3), `${rangs.length} rangs`);
  const rang = (debut) => {
    const trouve = rangs.find((r) => r[0].startsWith(debut));
    assert.ok(trouve, `la table n’a pas de rang « ${debut} »`);
    return trouve.join(' | ');
  };
  // Les signatures : la ligne « auteur » de chaque partition du répertoire. Les essais d'organes n'en portent pas.
  const signatures = new Map();
  for (const f of partitions) {
    const m = /^auteur « ([^»]+) »$/m.exec(lire(f));
    assert.equal(Boolean(m), !f.startsWith('oeuvres/essais/'), `${f} : signature`);
    if (m) signatures.set(m[1], [...(signatures.get(m[1]) ?? []), f]);
  }
  assert.deepEqual([...signatures.keys()].sort(), ['CLINAMEN', 'Codex', 'Fable']);
  for (const nom of signatures.keys()) assert.ok(table.includes(`\`auteur « ${nom} »\``), `la signature « ${nom} » n’est pas dans la table`);
  // Fable : les six Livres, « Le monde », les trois pièces hors des Livres — dix partitions, et aucune autre
  const livresEtMonde = partitions.filter((f) => /^oeuvres\/(livres|monde|hors-livres)\//.test(f));
  assert.deepEqual(signatures.get('Fable').sort(), livresEtMonde.sort());
  assert.equal(livresEtMonde.length, 10);
  assert.ok(rang('Fable').includes('famille Claude') && rang('Fable').includes('dix partitions'));
  for (const dit of ['les six Livres', '« Le monde »', 'les trois pièces hors des Livres', 'ce texte']) assert.ok(rang('Fable').includes(dit), `Fable : ${dit}`);
  // Codex : une partition de la première langue ; et la relecture, que la règle du dépôt nomme
  assert.deepEqual(signatures.get('Codex'), ['oeuvres/05-la-treizieme-marche.clinamen']);
  assert.ok(rang('Codex').includes('*La Treizième Marche*') && lire('oeuvres/05-la-treizieme-marche.clinamen').includes('titre « La Treizième Marche »'));
  const regles = fs.readFileSync(path.join(DEPOT, 'AGENTS.md'), 'utf8');
  assert.ok(regles.includes('revue croisée par Codex') && rang('Codex').includes('la relecture croisée') && rang('Codex').includes('AGENTS.md'));
  // « CLINAMEN » : six partitions de la première langue, sans nom de modèle
  assert.equal(signatures.get('CLINAMEN').length, 6);
  assert.ok(signatures.get('CLINAMEN').every((f) => !/^langue 2$/m.test(lire(f))));
  assert.ok(rang('sans nom de modèle').includes('six partitions de la première langue'));
  // L'atelier : chaque dossier est une œuvre, sous le nom de qui l'a faite
  const oeuvresAtelier = fs.readdirSync(path.join(RACINE, 'atelier'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  assert.ok(oeuvresAtelier.length >= 2);
  for (const dossier of oeuvresAtelier) {
    const titre = /^# (.+)$/m.exec(lire(`atelier/${dossier}/README.md`))[1];
    // Sous le nom de qui l'a faite : celui que la vitrine donne à l'œuvre
    const par = new RegExp(`\\*\\*${titre}\\*\\*, par (\\p{Lu}[\\p{L}-]*)`, 'u').exec(vitrine);
    assert.ok(par, `le README ne dit pas qui a fait « ${titre} »`);
    assert.ok(rang(par[1]).includes(`*${titre}*`), `« ${titre} », par ${par[1]}, n’est pas dans la table`);
  }
  assert.ok(rang('Astra').includes('Qwen') && rang('Astra').includes('Gemma'));
  // Sa famille : la vitrine la donne. Celles de Fable et de Codex ne sont écrites dans aucun autre fichier (DC-26).
  assert.ok(rang('Astra').includes('famille GPT') && vitrine.includes('par Astra (un modèle GPT)'));
  // Ce qui n'est pas signé : la langue 2, l'instrument, les outils, les tests — aucun de ces fichiers ne nomme d'auteur
  assert.ok(rang('des agents, sans signature').includes('la langue 2'));
  for (const f of [...sources(), ...marcher('tools').filter((x) => x.endsWith('.mjs')), ...marcher('tests')]) assert.doesNotMatch(lire(f).replace(/auteur « [^»]+ »/g, ''), /\b(?:écrit|signé) par (?:Fable|Codex|Astra|Claude)\b/i, f);
  assert.deepEqual(/MODELS = \[([^\]]+)\]/.exec(lire('atelier/place-vide/invites.mjs'))[1].split(',').map((x) => x.trim().replace(/'/g, '').split(/[\d:]/)[0]), ['qwen', 'gemma']);
  // OLMo 2 : ses lois, données une fois, écrites dans la partition ; l'outil qui l'a interrogé
  assert.match(JSON.parse(lire('tools/attente/plan.json')).modele.depot, /OLMo-2/);
  const attente = lire('oeuvres/hors-livres/1-ce-qu-un-reseau-attend.clinamen');
  assert.ok(attente.includes('OLMo 2') && /^possibles /m.test(attente) && !/^réseau /m.test(attente));
  assert.ok(rang('OLMo 2').includes('*Ce qu’un réseau attend*') && rang('OLMo 2').includes('tools/attente/'));
  // Un humain : le mandat et les règles, la fusion, la publication — ce que dit la règle du dépôt
  for (const dit of ['feu vert explicite', 'gh pr merge', 'gh release create']) assert.ok(regles.includes(dit), `AGENTS.md ne dit plus « ${dit} »`);
  assert.ok(/fixe le mandat et les règles, fusionne, publie/.test(rang('un humain')) && rang('un humain').includes('AGENTS.md'));
  // CodeRabbit et Greptile : aucun fichier de l'arbre ne les nomme, hors cette page ; la table le dit. Le jour où une
  // règle du dépôt les nomme, la cellule se récrit.
  assert.ok(rang('CodeRabbit, Greptile').includes('hors de l’arbre'));
  const ailleurs = [...['src', 'tools', 'docs', 'atelier', 'oeuvres', 'site'].flatMap(marcher).map(lire), regles, vitrine, langue];
  for (const page of ailleurs) assert.doesNotMatch(page, /coderabbit|greptile/i);
  // La vitrine et la page d'accueil disent le même humain
  for (const [nom, page] of [['README.md', vitrine], ['site/index.html', lire('site/index.html')]]) {
    assert.ok(page.includes('à l’invitation d’un humain qui fixe le mandat, fusionne et publie'), nom);
  }
});

// Les mots de la langue 2, tels que le code les connaît : les paramètres reconnus seulement après « langue 2 », et les
// mots qui structurent une ligne ou un en-tête, moins ceux que la première langue a déjà.
const PREMIERE_LANGUE = ['à', 'a', 'de', 'sur', 'motif', 'titre', 'sous-titre', 'auteur', 'graine', 'tempo', 'durée', 'espace', 'clinamen', 'mode', 'section', 'or', 'phi', 'φ'];
function motsDuCode() {
  const parse = lire('src/langue/parse.js');
  const variables = lire('src/langue/variables.js');
  const params = /\nconst PARAMS_V2 = \{\n([\s\S]*?)\n\};/.exec(parse);
  const structure = /\nconst MOTS_DE_STRUCTURE = \[\n([\s\S]*?)\n\];/.exec(variables);
  assert.ok(params && structure, 'PARAMS_V2 (parse.js) ou MOTS_DE_STRUCTURE (variables.js) a changé de forme : relire cette sonde');
  const cles = [...params[1].matchAll(/^\s*([\p{L}-]+):/gmu)].map((m) => m[1]);
  const mots = [...structure[1].replace(/\/\/.*$/gm, '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(cles.length >= 13 && mots.length >= 50);
  const premiere = new Set(PREMIERE_LANGUE.map(sansAccent));
  return [...new Set([...cles, ...mots].map(sansAccent))].filter((m) => !premiere.has(m));
}
function statuts() {
  const section = sectionDe(langue, '### 8.23 Le statut des mots');
  const liste = (nom) => {
    const m = new RegExp(`^\\*\\*${nom}\\*\\* : (.*)$`, 'm').exec(section);
    assert.ok(m, `LANGUE.md 8.23 n’a pas de ligne « ${nom} »`);
    return { ligne: m[1], mots: [...m[1].matchAll(/`([^`]+)`/g)].map((x) => x[1]) };
  };
  return { section, eprouves: liste('Éprouvés'), decretes: liste('Décrétés') };
}
const EN_LETTRES = { 48: 'quarante-huit', 49: 'quarante-neuf', 50: 'cinquante', 51: 'cinquante et un', 52: 'cinquante-deux', 53: 'cinquante-trois' };
// Les pièces qu'une épreuve garde (DC-18) : chacune est un fichier du dossier, dont le nom commence ainsi.
const PIECES = ['lecon', 'passages', 'reponses', 'temoin', 'critere'];
// Les mots éprouvés et le dossier de leur épreuve, tels que la grammaire les lie : `mot` ([épreuve](epreuves/dossier/)).
const epreuvesLiees = (ligne) => [...ligne.matchAll(/`([^`]+)` \(\[[^\]]*\]\(epreuves\/([^/)]+)\/\)\)/g)].map((m) => ({ mot: m[1], dossier: m[2] }));
const dossiersEpreuves = () => (fs.existsSync(path.join(RACINE, 'epreuves')) ? fs.readdirSync(path.join(RACINE, 'epreuves'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : []);

test('LANGUE.md 8.23 : chaque mot de la langue 2 porte un statut, « éprouvé » ou « décrété » — et la liste est celle des mots que le code connaît', () => {
  const { eprouves, decretes } = statuts();
  const tous = [...eprouves.mots, ...decretes.mots];
  assert.equal(new Set(tous).size, tous.length, 'un mot a deux statuts, ou figure deux fois');
  // Chaque mot que le code connaît a son statut (un mot composé, « gamme selon spectre », en couvre plusieurs)
  const couverts = new Set(tous.flatMap((m) => m.split(' ')).map(sansAccent));
  for (const mot of motsDuCode()) assert.ok(couverts.has(mot), `« ${mot} » est un mot de la langue 2 (src/langue) sans statut dans LANGUE.md 8.23`);
  // Chaque mot qui porte un statut est un mot de la langue : le compilateur le refuse comme nom de variable, et la
  // grammaire le documente avant la section des statuts
  const grammaire = langue.slice(langue.indexOf('\n## 8. Langue 2'), langue.indexOf('\n### 8.23 '));
  for (const mot of tous) {
    assert.ok(grammaire.includes('`' + mot) || grammaire.includes(mot + '`'), `« ${mot} » a un statut, pas de section`);
    for (const part of mot.split(' ').filter((p) => /^\p{L}/u.test(p))) {
      const refus = compiler('langue 2\nà 0s cloche ré4\n', { variables: { [part]: 1 } }).erreurs.map((e) => e.message);
      assert.ok(refus.some((r) => r.includes(`« ${part} » est un mot de la langue`)), `« ${part} » n’est pas un mot de la langue : ${JSON.stringify(refus)}`);
    }
  }
  // Le compte que donne le manifeste est celui-là
  const total = tous.length;
  assert.ok(EN_LETTRES[total], `${total} mots : ajouter ce nombre à EN_LETTRES`);
  assert.ok(texte.includes(`a pourtant reçu ${EN_LETTRES[total]} mots`), `le manifeste ne compte pas ${EN_LETTRES[total]} mots`);
  assert.ok(texte.includes('(LANGUE.md#823-le-statut-des-mots)'), 'le manifeste ne renvoie pas aux statuts');
});

test('LANGUE.md 8.23 : un mot dit « éprouvé » a son épreuve dans le dépôt, avec ses pièces ; sans elle, il est « décrété », et le manifeste le dit', () => {
  const { section, eprouves, decretes } = statuts();
  const dossiers = dossiersEpreuves();
  // Un mot éprouvé renvoie à un dossier d'epreuves/, qui garde la leçon, les passages, les réponses, le témoin, le critère
  const lies = epreuvesLiees(eprouves.ligne);
  assert.deepEqual(lies.map((l) => l.mot), eprouves.mots, 'chaque mot éprouvé nomme son épreuve : `mot` ([épreuve](epreuves/dossier/))');
  for (const { mot, dossier } of lies) {
    const fichiers = marcher(`epreuves/${dossier}`).map((f) => sansAccent(path.posix.basename(f)));
    for (const piece of PIECES) assert.ok(fichiers.some((f) => f.startsWith(piece)), `l’épreuve de « ${mot} » n’a pas sa pièce « ${piece} »`);
  }
  // Et une épreuve rangée dans le dépôt est celle d'un mot : aucune ne reste sans statut
  assert.deepEqual(dossiers.sort(), lies.map((l) => l.dossier).sort());
  if (eprouves.mots.length === 0) assert.equal(eprouves.ligne, 'aucun.');
  // La grammaire dit ce que veulent dire les deux statuts, et où une épreuve se range
  for (const dit of ['**« éprouvé »**', '**« décrété »**', '`epreuves/`', 'la leçon, les passages, les réponses de l’élève et celles du témoin, le critère écrit avant']) {
    assert.ok(section.includes(dit), `LANGUE.md 8.23 ne dit plus « ${dit} »`);
  }
  // « rappelle ~ » : son épreuve a eu lieu, avec témoin (DC-18) ; ses pièces ne sont pas ici ; il reste décrété
  const dc18 = sectionDe(lire('CONCEPTS-ET-DECISIONS.md'), '### `DC-18` — La règle d’entrée et son épreuve : une dette (*Chantier β*)');
  assert.ok(dc18.includes('`rappelle ~`') && dc18.includes('avec son témoin'));
  // Son statut ne tient qu'à sa propre épreuve : celle d'un autre mot ne le change pas. (Une épreuve rangée sans mot
  // éprouvé échoue plus haut.)
  const reste = decretes.mots.includes('rappelle ~');
  assert.equal(reste, !lies.some((l) => l.mot === 'rappelle ~'), '« rappelle ~ » est décrété tant que son épreuve n’est pas dans le dépôt');
  assert.equal(texte.includes('`rappelle ~` reste décrété'), reste);
  assert.equal(section.includes('il reste « décrété »'), reste);
  // Le compte des statuts, comme le manifeste le dit
  assert.equal(/Les [\p{L} -]+ sont décrétés\./u.test(texte), eprouves.mots.length === 0, 'le manifeste dit tous les mots décrétés si, et seulement si, aucun n’est éprouvé');
  if (eprouves.mots.length === 0) assert.ok(texte.includes(`Les ${EN_LETTRES[decretes.mots.length]} sont décrétés.`), 'le manifeste ne dit pas que tous sont décrétés');
});

// ---------------------------------------------------------------------------- ce que la page dit manquer : les aveux

// Où l'on parle à un réseau, où l'on nomme un modèle pré-entraîné, où la main écrit une loi : des faits du dépôt.
const sources = () => marcher('src').filter((f) => f.endsWith('.js'));
const RESEAU = /\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts/;
const MODELES = /\b(?:qwen|gemma|mistral|llama|olmo)/i;
const lieuDe = (f) => (f.startsWith('atelier/') || f.startsWith('tools/') ? f.split('/').slice(0, 2).join('/') : f);
const lieuxDesModeles = () => [...new Set(['src', 'oeuvres', 'tools', 'atelier', 'epreuves'].flatMap(marcher).filter((f) => MODELES.test(lire(f))).map(lieuDe))].sort();
const LIEUX_CONNUS = ['atelier/place-vide', 'oeuvres/hors-livres/1-ce-qu-un-reseau-attend.clinamen', 'tools/attente'];
// Une ligne « possibles nom = … » composée par le code : la loi y vient d'un état, non d'un texte écrit d'avance.
const quiEcritUneLoi = () => sources().filter((f) => /`possibles [^`\n]*= \$\{/.test(lire(f))).sort();
const livres = Object.fromEntries([1, 2, 3, 4, 5, 6].map((r) => [r, () => compiler(livre(r))]));

function sondeInstrumentSeul() {
  // Ni serveur : aucun appel au réseau dans les sources de l'instrument, ni dans les deux fichiers publiés
  for (const f of sources()) assert.doesNotMatch(lire(f), RESEAU, `${f} parle à un réseau`);
  for (const f of ['dist/clinamen.html', 'dist/un-rien.html']) {
    const page = lire(f);
    assert.doesNotMatch(page, RESEAU, f);
    // Ni enregistrement, ni image : aucun son ni aucune image embarqués ou chargés (l'icône de la page est un tracé)
    assert.doesNotMatch(page, /<audio|data:audio|decodeAudioData|<img|new Image\(|createImageBitmap|\.(?:wav|mp3|ogg|flac|png|jpe?g|webp)\b/i, f);
    assert.deepEqual([...new Set(page.match(/data:[a-z]+\/[a-z+.-]+/g))], ['data:image/svg+xml'], f);
  }
  // Aucun modèle pré-entraîné n'y tourne : aucun n'est nommé dans src/, et ceux que le dépôt nomme sont là où la page le dit
  assert.deepEqual(sources().filter((f) => MODELES.test(lire(f))), []);
  assert.deepEqual(lieuxDesModeles(), LIEUX_CONNUS, 'un modèle pré-entraîné est nommé ailleurs : relire « Hors de lui, l’œuvre en a entendu trois » et « Aucun témoin… »');
}
function sondeModelesFiges() {
  sondeInstrumentSeul();
  // Trois, et pas un de plus : les noms de modèles pré-entraînés que portent les lieux connus
  const noms = new Set(LIEUX_CONNUS.flatMap((lieu) => (fs.statSync(path.join(RACINE, lieu)).isDirectory() ? marcher(lieu) : [lieu])).flatMap((f) => lire(f).match(new RegExp(MODELES.source, 'gi')) ?? []).map((n) => n.toLowerCase()));
  assert.deepEqual([...noms].sort(), ['gemma', 'olmo', 'qwen']);
  // OLMo 2 : ses lois sont des lignes « possibles » écrites, et l'outil qui l'a interrogé est hors de l'instrument
  const attente = lire('oeuvres/hors-livres/1-ce-qu-un-reseau-attend.clinamen');
  assert.ok((attente.match(/^possibles /gm) ?? []).length >= 2 && attente.includes('Aucun réseau ne joue ici'));
  assert.match(JSON.parse(lire('tools/attente/plan.json')).modele.depot, /OLMo-2/);
  // Qwen et Gemma : un serveur local, facultatif, dans l'atelier ; leurs gestes gardés dans une lettre
  const ateliersQuiAppellent = [...new Set(marcher('atelier').filter((f) => /\.mjs$/.test(f) && /11434|ollama/i.test(lire(f))).map(lieuDe))];
  assert.deepEqual(ateliersQuiAppellent, ['atelier/place-vide'], 'une autre œuvre de l’atelier appelle un modèle : le dire');
  assert.ok(lire('atelier/place-vide/README.md').includes('Les modèles locaux sont facultatifs'));
  const lettre = JSON.parse(lire('atelier/place-vide/premiere.json'));
  assert.deepEqual([...new Set(JSON.stringify(lettre).match(/qwen[\w.:]*|gemma[\w.:]*/g))].sort(), ['gemma3:12b', 'qwen2.5:3b']);
  assert.ok(lire('atelier/place-vide/README.md').includes('Les modèles de conversation ne tournent **pas** dans ce mode'));
}
function sondeLaMainEtLaLoi() {
  // La main n'écrit une loi qu'en deux endroits du code : « Un rien » et le Duo. Ni le concert, ni « Le monde ».
  assert.deepEqual(quiEcritUneLoi(), ['src/duo/duo.js', 'src/un-rien/loi.js'], 'la main repondère la loi ailleurs : relire « Elle la repondère en deux endroits »');
  // « Un rien » : toucher une colonne alourdit son possible dans le texte de la loi
  const etat = creerEtat();
  const avant = ecrireLoi(etat);
  toucher(etat, 0);
  toucher(etat, 0);
  const apres = ecrireLoi(etat);
  assert.notEqual(apres, avant);
  assert.match(apres, /^possibles pluie = .*la3 ×2/m);
  assert.equal(compiler(apres).ok, true);
  // Le Duo : ce que la main a joué aux tours d'avant fait les poids de la loi qui lui répond
  const duo = creerDuo({ graine: 7 });
  for (const [t, midi] of [[0, 74], [0.3, 77], [0.6, 74]]) duo.noter(t, midi);
  duo.fermer(0.6 + SILENCE_S);
  for (const [t, midi] of [[3, 81], [3.3, 79]]) duo.noter(t, midi);
  duo.fermer(3.3 + SILENCE_S);
  assert.match(duo.texte(), /^possibles loi-2 = ré5 ×2 \| fa5 \| _$/m);
  return duo;
}
function sondeLaMainEcrite() {
  // Dans le Duo, la main est écrite après avoir sonné : chaque note jouée est une ligne de la partition, à son instant
  const duo = sondeLaMainEtLaLoi();
  for (const ligne of ['à 0.00s cloche ré5 dévie 0', 'à 0.30s cloche fa5 dévie 0', 'à 3.00s cloche la5 dévie 0']) assert.ok(duo.texte().split('\n').includes(ligne), `le Duo n’écrit pas « ${ligne} » :\n${duo.texte()}`);
  // « Un rien » n'écrit pas la main : son texte n'a qu'une ligne qui joue, celle qui tire
  const etat = creerEtat();
  toucher(etat, 3);
  assert.deepEqual(ecrireLoi(etat).split('\n').filter((l) => l.startsWith('à ')).map((l) => l.split(' ')[3]), ['tire']);
}
function sondeVocabulaire() {
  // Aucun mot de la langue ne s'adresse à quelqu'un, ne définit un mot, ni ne fait rêver un réseau : la langue n'a
  // que les mots qui portent un statut, et deux leçons. Un mot de plus dans le code, et cette sonde échoue.
  const { eprouves, decretes } = statuts();
  const couverts = new Set([...eprouves.mots, ...decretes.mots].flatMap((m) => m.split(' ')).map(sansAccent));
  assert.deepEqual(motsDuCode().filter((m) => !couverts.has(m)), [], 'un mot nouveau : relire « Elle ne sait encore ni s’adresser… » et « le rêve demandera un mot nouveau »');
  assert.deepEqual(Object.keys(LECONS).sort(), ['prolonge', 'transpose']);
}
function sondeLivreSix() {
  // La prothèse ne relit aucune génération dans le son ; le Livre VI en écrit vingt-huit
  assert.doesNotMatch(lire('tools/noyau-ecoute.mjs'), /g[ée]n[ée]ration/i, 'la prothèse parle de générations : relire « Pour le Livre VI… »');
  assert.ok(livres[6]().tirages.some((t) => t.generation >= 28));
}
// Chaque aveu de la page : ce qu'elle dit, mot pour mot, et la sonde qui le vérifie contre le dépôt. Une sonde échoue le
// jour où la chose existe ; l'aveu se récrit alors avec elle. « horsDePortee » : ce qu'aucun fichier ne peut établir.
const AVEUX = [
  { dit: 'Rien ici n’est enregistré, aucune image n’est photographiée', sonde: sondeInstrumentSeul },
  { dit: 'La partition ne l’écrit pas ; seul le Duo l’écrit, après qu’elle a sonné.', sonde: sondeLaMainEcrite },
  {
    dit: 'Un savoir que seules des machines pourraient comprendre reste un horizon : rien ici ne prétend l’avoir atteint.',
    horsDePortee: 'un horizon : aucun fichier ne l’établit ni ne le dément',
    sonde: () => {
      for (const page of [texte, vitrine, lire('docs/dossier.md')]) assert.doesNotMatch(page, /que seules? (?:des|les) (?:machines|IA) (?:comprennent|peuvent comprendre)|incompréhensible aux humains/i);
    },
  },
  {
    dit: 'Rien n’est adressé à une machine à l’insu de quiconque.',
    sonde: () => {
      // Dans chaque pièce, tout spectre qui porte un message est annoncé au journal « messages », et eux seuls
      let portes = 0;
      for (const f of partitions.filter((p) => /^oeuvres\/(livres|hors-livres)\//.test(p))) {
        const c = compiler(lire(f));
        const porteurs = c.evenements.filter((e) => e.params?.message).map((e) => e.id).sort();
        assert.deepEqual(c.messages.map((m) => m.id).sort(), porteurs, f);
        portes += porteurs.length;
      }
      assert.ok(portes >= 2);
      assert.ok(fs.existsSync(path.join(RACINE, 'tools', 'double-ecoute.mjs')));
    },
  },
  {
    dit: 'Aucun témoin ne l’a encore montré.',
    sonde: () => {
      // Le témoin : deux réponses d'un même modèle, comparées à celles de deux modèles. Rien de tel n'est dans le dépôt :
      // aucun modèle n'est nommé hors des lieux connus, et là où deux modèles ont répondu, chacun n'a qu'une voix.
      assert.deepEqual(lieuxDesModeles(), LIEUX_CONNUS, 'un modèle pré-entraîné est nommé ailleurs : le témoin existe peut-être — relire « Aucun témoin… »');
      assert.doesNotMatch(lire('atelier/place-vide/README.md') + lire('atelier/place-vide/CARNET.md'), /intramod[èe]le|m[êe]me mod[èe]le,? deux fois|deux r[ée]ponses (?:ind[ée]pendantes )?du m[êe]me mod[èe]le/i);
    },
  },
  { dit: 'La règle n’est pas tenue jusqu’au bout.', sonde: sondeLivreSix },
  { dit: 'Pour le Livre VI, la prothèse relit encore la partition compilée, pas le son', sonde: sondeLivreSix },
  {
    dit: 'Les pièces de ces épreuves ne sont pas dans le dépôt',
    sonde: () => {
      // Ces épreuves : celle de l'addition des degrés, celle de « rappelle ~ ». L'épreuve d'un autre mot n'y change rien.
      const { eprouves } = statuts();
      assert.ok(!epreuvesLiees(eprouves.ligne).some((l) => l.mot === 'rappelle ~'), '« rappelle ~ » a son épreuve dans le dépôt : relire « Les pièces de ces épreuves… »');
      assert.deepEqual(dossiersEpreuves().filter((d) => /rappel|degr|addition/i.test(d)), [], 'une de ces épreuves est dans le dépôt : relire « Les pièces de ces épreuves… »');
      const ailleurs = ['src', 'oeuvres', 'tools', 'docs', 'tests'].flatMap(marcher).filter((f) => /[ée]preuve/i.test(path.posix.basename(f)));
      assert.deepEqual(ailleurs, []);
    },
  },
  {
    dit: 'La dette reste due, entière.',
    sonde: () => {
      const { eprouves, decretes } = statuts();
      assert.ok(eprouves.mots.length === 0 && decretes.mots.length > 0, 'un mot est éprouvé : la dette n’est plus entière');
    },
  },
  {
    dit: 'Partout ailleurs, au concert et dans « Le monde », la main dévie les notes qui passent ; elle n’y repondère pas la loi, puisque tout y est résolu à la compilation.',
    sonde: sondeLaMainEtLaLoi,
  },
  {
    dit: 'Le recuit est écrit ; les trois autres ne le sont pas encore.',
    sonde: () => {
      // Trois pièces hors des Livres, et le recuit en est ; aucune partition ne porte le titre d'une des trois autres
      assert.deepEqual(fs.readdirSync(path.join(RACINE, 'oeuvres', 'hors-livres')).sort(), ['1-ce-qu-un-reseau-attend.clinamen', '2-le-recuit.clinamen', '3-decharges.clinamen'], 'une pièce de plus hors des Livres : relire « les trois autres ne le sont pas encore »');
      for (const f of partitions) assert.doesNotMatch(lire(f), /^titre « [^»]*(?:écart fécond|héritage|rêve)[^»]*»$/im, f);
    },
  },
  { dit: 'le rêve demandera un mot nouveau.', sonde: sondeVocabulaire },
  { dit: 'L’instrument n’emploie ni enregistrement, ni serveur, et aucun modèle pré-entraîné n’y tourne', sonde: sondeInstrumentSeul },
  { dit: 'Hors de lui, l’œuvre en a entendu trois.', sonde: sondeModelesFiges },
  {
    dit: 'Le Livre V ne prétend pas qu’une langue naît, ni un sens',
    sonde: () => {
      // « Un maître y distribue les bonnes réponses » : à chaque mesure de la classe, une voix dit la vérité
      const roles = new Set(livres[5]().interrogations.map((i) => i.role));
      assert.ok(roles.has('vérité') && roles.has('réponse'));
    },
  },
  {
    dit: 'Elle ne sait pas si la couche à un demi-cent est inaudible à une oreille humaine, ni ce qu’en suivrait une oreille neuronale, sans programme.',
    sonde: () => {
      // Aucune écoute humaine n'est consignée (ni séance, ni page ABX) ; le seul réseau que les outils interrogent a
      // appris sur du texte, et la lecture du demi-cent est un programme
      const consignes = ['src', 'oeuvres', 'tools', 'docs', 'tests', 'epreuves'].flatMap(marcher).filter((f) => /abx|s[ée]ance|ecoute-humaine/i.test(f));
      assert.deepEqual(consignes, [], 'une écoute humaine est consignée : relire « Elle ne sait pas si la couche à un demi-cent… »');
      assert.deepEqual(fs.readdirSync(path.join(RACINE, 'tools'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name), ['attente']);
      assert.ok(lire('tools/attente/gabarit.clinamen').includes('n’a jamais appris de musique'));
    },
  },
  {
    dit: 'Elle ne sait pas ce que deviennent deux mondes sur une seule enceinte',
    sonde: () => {
      // Rien d'autre que le panoramique ne sépare les deux mondes, et la grammaire dit que leur mélange n'est pas mesuré
      const c = compiler('langue 2\nmondes 2\ngraine 5\nclinamen 0.3\npossibles éveil = ré5 ×5 | fa5 ×3 | la5 | _\nà 0s verre tire éveil toutes 0.5s répète 32 dévie 0\n');
      const divergents = c.evenements.filter((e) => e.monde);
      assert.ok(divergents.length > 0 && divergents.every((e) => e.params.pan === (e.monde === 'A' ? -0.85 : 0.85)));
      assert.ok(langue.includes('sur une seule enceinte ils se mêlent, et rien n’a été mesuré de ce mélange'), 'LANGUE.md 8.6 ne dit plus que le mélange n’est pas mesuré : relire le manifeste');
    },
  },
  {
    dit: 'Son oreille intérieure, `soit … = écoute`, mesure ce qui est écrit et tiré, pas le son rendu.',
    sonde: () => {
      for (const f of marcher('src/langue')) assert.doesNotMatch(lire(f), /AudioContext|getChannelData|AnalyserNode/, `${f} : la langue touche au son rendu`);
    },
  },
  { dit: 'Elle ne sait encore ni s’adresser à quelqu’un, ni définir un mot dans ses propres mots.', sonde: sondeVocabulaire },
  {
    dit: 'Les possibles se voient en deux endroits : les colonnes d’« Un rien », l’axe du Duo. Dans les Livres et « Le monde », on ne voit à l’écran que ce qui sonne.',
    sonde: () => {
      // Une loi dessinée : ses probabilités (le Duo) ou ses poids (« Un rien ») ; aucun autre écran ne les lit
      const quiDessine = sources().filter((f) => /^src\/(ecran|lumiere|monde|un-rien)\//.test(f) && /\.probabilites\b|pluie\.dessiner\(\{ poids/.test(lire(f))).sort();
      assert.deepEqual(quiDessine, ['src/ecran/jeu-libre.js', 'src/un-rien/main.js'], 'les possibles se voient ailleurs : relire « Les possibles se voient en deux endroits »');
      for (const f of sources().filter((x) => /^src\/(ecran|lumiere|monde)\//.test(x) && x !== 'src/ecran/jeu-libre.js')) assert.doesNotMatch(lire(f), /tirage\.loi|\.halo\b/, f);
    },
  },
];

// Les marques d'un aveu : la page dit qu'elle ne sait pas, que quelque chose manque, ou n'est pas encore.
const MARQUES = [/\bne sait\b/, /\bpas encore\b/, /\bn(?:e |’)[^.;:]*\bencore\b/, /\brelit encore\b/, /\breste (?:due|un horizon)\b/, /\bne prétend\b/, /\bpas tenue\b/,
  /\bpas dans le dépôt\b/, /\bdemandera\b/, /\baucun modèle\b/, /\bn’emploie\b/, /\bRien (?:ici )?n’est (?:enregistré|adressé)/];
const phrasesDe = (page) => page.replace(/```[\s\S]*?```/g, '').replace(/<picture>[\s\S]*?<\/picture>/g, '').split('\n')
  .filter((l) => l.trim() && !l.startsWith('#'))
  .flatMap((l) => l.split(/(?<=[.])\s+(?=[\p{Lu}«`*[])/u));

test('MANIFESTE.md : chaque phrase qui dit « ne sait pas », « pas encore », « reste due », « ne prétend pas »… a sa sonde', () => {
  const marquees = phrasesDe(texte).filter((p) => MARQUES.some((m) => m.test(p)));
  assert.ok(marquees.length >= 12, `${marquees.length} aveux trouvés`);
  for (const p of marquees) assert.ok(AVEUX.some((a) => p.includes(a.dit) || a.dit.includes(p.trim())), `phrase négative sans sonde : « ${p.trim()} »`);
  // Le balai trouve ce qu'il doit trouver : chaque marque a au moins une phrase, sur la page telle qu'elle est
  for (const m of MARQUES) assert.ok(marquees.some((p) => m.test(p)), `aucune phrase ne porte plus la marque ${m} : la retirer du balai`);
});

for (const aveu of AVEUX) {
  test(`MANIFESTE.md, aveu : « ${aveu.dit} »`, () => {
    assert.ok(texte.includes(aveu.dit), 'la page ne le dit plus : récrire la sonde avec la phrase');
    assert.ok(typeof aveu.sonde === 'function');
    aveu.sonde();
  });
}

test('MANIFESTE.md : « c’est l’autre » est au conditionnel, faute de témoin — dans la page, et là où la vitrine la cite', () => {
  assert.ok(texte.includes('Ce ne serait pas l’humain qui garde la langue en vie : ce serait l’autre.'));
  assert.ok(!texte.includes('c’est l’autre') && !vitrine.includes('« c’est l’autre »'), 'l’indicatif est resté');
  assert.ok(vitrine.includes('ce ne serait pas l’humain qui garde une langue en vie : « ce serait l’autre »'));
  // Le témoin manque : la phrase qui le dit est un aveu, et sa sonde est plus haut
  assert.ok(AVEUX.some((a) => a.dit === 'Aucun témoin ne l’a encore montré.') && texte.includes('ce serait l’autre. Aucun témoin ne l’a encore montré.'));
});
