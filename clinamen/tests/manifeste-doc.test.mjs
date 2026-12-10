// MANIFESTE.md dit vrai : ses exemples compilent, ses renvois mènent à des fichiers, et ce qu'il annonce d'une
// partition, le compilateur le donne.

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
    '**secret pour l’oreille, jamais pour l’esprit.**', 'Le remède est l’écart venu du dehors.', 'Ce n’est pas l’humain qui garde la langue en vie : c’est l’autre.',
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
