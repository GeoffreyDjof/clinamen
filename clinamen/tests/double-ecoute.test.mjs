import test from 'node:test';
import assert from 'node:assert/strict';
import { compiler } from '../src/langue/compile.js';
import { synthetiserSpectre } from '../src/son/spectral.js';
import { preparerTamponSpectral } from '../src/son/organes/spectre.js';
import { decoderMessage, valeursAttendues } from '../tools/double-ecoute.mjs';

const v2 = (source) => compiler('langue 2\n' + source);

test('chiffre : une mémoire devient une suite de bits, 8 par élément (degré du tempérament, ou hauteur MIDI)', () => {
  const c = v2('tempérament 53 sur la3\nclinamen 0\nmémoire secret = 0° 17° _ 31° 53°\nde 0s à 12s spectre fondamentale 97Hz partiels 16 chiffre secret delta 0.5c trame 1s dévie 0');
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  const m = c.messages[0];
  assert.equal(m.bits, '10000000' + '10010001' + '00000000' + '10011111' + '10000000');
  assert.deepEqual(valeursAttendues(m.bits), [0, 17, null, 31, 0]);
  assert.deepEqual([m.fondamentale, m.partiels, m.delta, m.trame, m.memoire, m.dur], [97, 16, 0.5, 1, 'secret', 12]);
  assert.deepEqual(c.evenements[0].params.message, { bits: m.bits, delta: 0.5, trame: 1 });
  const d = v2('clinamen 0\nmémoire air = la3 do4\nde 0s à 6s spectre fondamentale 110Hz chiffre air');
  assert.deepEqual(valeursAttendues(d.messages[0].bits), [57, 60]);
  assert.equal(d.messages[0].delta, 0.5);
});

test('chiffre : le son synthétisé se relit sans erreur à ±0,5 cent ; sans message, le spectre est inchangé au bit près', () => {
  const sr = 22050;
  const bits = '1001000110011111000000001000000010101010';
  const commun = { hz: 97, duree: 9, partiels: 16, etirement: 1.0, pente: 1.0, sampleRate: sr, graine: 3 };
  const chiffre = synthetiserSpectre({ ...commun, message: { bits, delta: 0.5, trame: 1 } });
  const r = decoderMessage(Float64Array.from(chiffre.canaux[0]), sr, { t: 0, dur: 9, fondamentale: 97, partiels: 16, etirement: 1, trame: 1, bits });
  assert.ok(r.total >= 100, `${r.total} bits lus`);
  assert.equal(r.justes, r.total, `taux d'erreur ${(100 * r.tauxErreur).toFixed(1)} %`);
  assert.equal(r.majorite, bits);
  assert.ok(Math.abs(r.centsMoyen - 0.5) < 0.1, `écart moyen relu ${r.centsMoyen.toFixed(3)} cent`);

  const nu = synthetiserSpectre(commun);
  const nul = synthetiserSpectre({ ...commun, message: null });
  assert.deepEqual(nu.canaux[0], nul.canaux[0]);
  assert.deepEqual(nu.canaux[1], nul.canaux[1]);
  // Un spectre non chiffré ne « dit » rien : le décodeur n'y lit que du hasard
  const temoin = decoderMessage(Float64Array.from(nu.canaux[0]), sr, { t: 0, dur: 9, fondamentale: 97, partiels: 16, etirement: 1, trame: 1, bits });
  assert.ok(temoin.tauxErreur > 0.25 && temoin.tauxErreur < 0.75, `témoin ${(100 * temoin.tauxErreur).toFixed(1)} %`);
  assert.ok(temoin.centsMoyen < 0.1);
});

test('chiffre : une mémoire captée se chiffre aussi — le message porte ce qui a réellement sonné, et le son se relit', () => {
  // Clinamen fort : chaque note de la corde dévie, souvent d'un demi-ton. La mémoire captée garde ce qui a sonné.
  const c = v2(`graine 12
clinamen 1.6
à 0s corde motif ré4 fa4 _ la4 do5 toutes 0.5s
mémoire trace = écoute corde de 0s à 2.5s toutes 0.5s
de 4s à 16s spectre fondamentale 97Hz partiels 16 chiffre trace delta 0.5c trame 1s dévie 0`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.avertissements, []);
  const corde = c.evenements.filter((e) => e.organe === 'corde');
  const sonne = [null, null, null, null, null];
  for (const e of corde) sonne[Math.round(e.t / 0.5)] = Math.round(e.notes[0].midi);
  assert.equal(sonne.filter((v) => v !== null).length, 4);
  assert.notDeepEqual(sonne, [62, 65, null, 69, 72], 'au moins une note a sonné ailleurs qu’elle n’était écrite');

  // Le message est formé à la compilation, de la mémoire captée : 8 bits par pas, hauteur MIDI de ce qui a sonné
  assert.equal(c.messages.length, 1);
  const m = c.messages[0];
  assert.deepEqual([m.memoire, m.fondamentale, m.partiels, m.delta, m.trame, m.dur], ['trace', 97, 16, 0.5, 1, 12]);
  assert.equal(m.bits.length, 40);
  assert.deepEqual(valeursAttendues(m.bits), sonne);

  // Le spectre tel que l'organe le prépare, relu par le décodeur publié : la mélodie captée, sans erreur
  const spectre = c.evenements.find((e) => e.organe === 'spectre');
  assert.deepEqual(spectre.params.message, { bits: m.bits, delta: 0.5, trame: 1 });
  const sr = 22050;
  const tampon = preparerTamponSpectral(spectre, m.fondamentale, sr, new Map());
  const r = decoderMessage(Float64Array.from(tampon.canaux[0]), sr, { ...m, t: 0 });
  assert.ok(r.total >= 150, `${r.total} bits lus`);
  assert.equal(r.majorite, m.bits);
  assert.deepEqual(r.valeurs, sonne);
});

test('chiffre : dans une pièce tempérée, une mémoire captée n’a pas de degrés — elle se chiffre par ses hauteurs MIDI', () => {
  const c = v2(`tempérament 53 sur la3
clinamen 0
mémoire écrit = 0° 17° 31°
à 0s corde rappelle écrit toutes 1s
mémoire capté = écoute corde de 0s à 3s toutes 1s
de 4s à 10s spectre fondamentale 97Hz chiffre écrit
de 4s à 10s spectre fondamentale 131Hz chiffre capté`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.messages.map((m) => [m.memoire, valeursAttendues(m.bits)]), [['écrit', [0, 17, 31]], ['capté', [57, 61, 64]]]);
});

test('chiffre : erreurs dites à la ligne', () => {
  const cas = [
    ['mémoire s = la3 do4\nde 0s à 6s corde la3 chiffre s', 3, /s’écrit sur un spectre/],
    ['de 0s à 6s spectre fondamentale 97Hz chiffre absent', 2, /mémoire déclarée/],
    ['mémoire s = la3 do4\nde 0s à 6s spectre fondamentale 97Hz chiffre s delta 50c', 3, /delta attendu/],
    ['mémoire s = la3 do4\nde 0s à 6s spectre fondamentale 97Hz chiffre s trame zéro', 3, /durée invalide/],
  ];
  for (const [source, ligne, motif] of cas) {
    const res = v2(source);
    assert.equal(res.ok, false, source);
    assert.equal(res.erreurs[0].ligne, ligne, source);
    assert.match(res.erreurs[0].message, motif, source);
  }
});

test('décodeur : il relit à 48 kHz comme à 44,1 kHz, dans l’aigu comme dans le grave, et ne fait rien dire au silence', () => {
  const bits = '100100011001111100000000';
  const cas = [
    // 250 Hz à 48 kHz : une mesure décimée sans filtre repliait le septième et le neuvième partiel sur le diapason
    [48000, 250, 16, 0.5, 2.3],
    [48000, 250, 16, 0.3, 2.3],
    // dans l'aigu, la raie est plus fine que le pas d'une grille proportionnelle à la fréquence
    [44100, 2100, 8, 0.1, 4.3],
    [48000, 1000, 12, 0.2, 3.3],
    [44100, 97, 16, 0.05, 2.3],
  ];
  for (const [sr, hz, partiels, delta, duree] of cas) {
    const son = synthetiserSpectre({ hz, duree, partiels, etirement: 1, pente: 1, sampleRate: sr, graine: 3, message: { bits, delta, trame: 1 } });
    const r = decoderMessage(Float64Array.from(son.canaux[0]), sr, { t: 0, dur: duree, fondamentale: hz, partiels, etirement: 1, trame: 1, bits });
    assert.equal(r.majorite, bits, `${hz} Hz, ${partiels} partiels, ±${delta} cent à ${sr} Hz : ${(100 * r.tauxErreur).toFixed(1)} % d’erreur brute`);
    assert.equal(r.justes, r.total, `${hz} Hz à ${sr} Hz : ${r.total - r.justes} bits faux sur ${r.total}`);
  }
  // Du silence : aucun diapason, donc aucun bit lu — pas même les zéros d'une mémoire de silences
  const muet = decoderMessage(new Float64Array(3 * 22050), 22050, { t: 0, dur: 3, fondamentale: 97, partiels: 9, etirement: 1, trame: 1, bits: '0000000000000000' });
  assert.deepEqual([muet.total, muet.majorite, muet.bitsJustesApresVote], [0, '????????????????', 0]);
  // Une fondamentale impossible ne fait pas tomber le décodeur
  const bruit = Float64Array.from({ length: 3 * 22050 }, (_, i) => Math.sin(i * 0.3));
  assert.doesNotThrow(() => decoderMessage(bruit, 22050, { t: 0, dur: 3, fondamentale: -1, partiels: 9, etirement: 1, trame: 1, bits: '10000001' }));
  assert.equal(decoderMessage(bruit, 22050, { t: 0, dur: 3, fondamentale: -1, partiels: 9, etirement: 1, trame: 1, bits: '10000001' }).total, 0);
});

const SECRET = 'clinamen 0\nmémoire secret = la3 do4 mi4 sol4\n';
const TENU = 'de 0s à 12s spectre fondamentale 97Hz partiels 16 pente 1';

test('chiffre : ce que le spectre ne peut pas porter, ou que le décodeur ne peut pas relire, est refusé à la ligne', () => {
  const cas = [
    // un spectre chiffré est tenu : rien ne doit déplacer, retourner ou découper ses partiels
    [`${TENU} spirale 1 chiffre secret`, /spectre tenu.*« spirale »/],
    [`${TENU} renverse chiffre secret`, /spectre tenu.*« renverse »/],
    [`${TENU} sillon 0.4s ×5 chiffre secret`, /spectre tenu.*« sillon »/],
    [`${TENU} chiffre secret vitesse 2`, /spectre tenu.*« vitesse »/],
    ['de 0s à 12s spectre fondamentale 97→140Hz partiels 16 chiffre secret', /« fondamentale ».*fixe/],
    [`${TENU} étirement 1→1.3 chiffre secret`, /« étirement ».*fixe/],
    ['de 0s à 12s spectre fondamentale 97Hz partiels 1→9 chiffre secret', /« partiels ».*fixe/],
    // la trame que le son porte est celle qui est écrite : le synthétiseur n'en fait pas de plus courte que 0,1 s
    [`${TENU} chiffre secret trame 0.05s`, /trame d’au moins 0.1s/],
    // le décodeur lit le canal gauche : hors du centre, le canal droit s'y mêle ou le gauche s'éteint
    [`${TENU} chiffre secret pan -0.3`, /au centre/],
    [`${TENU} chiffre secret pan 1`, /au centre/],
    [`${TENU} pan -1→1 chiffre secret`, /au centre/],
    // un accord : plusieurs spectres superposés, un seul déclaré
    ['de 0s à 12s spectre la2 mi3 partiels 16 chiffre secret', /une seule hauteur/],
    // un dernier partiel fractionnaire sonne affaibli, mais compterait comme un porteur entier : le message serait faux
    ['de 0s à 12s spectre fondamentale 97Hz partiels 4.000001 chiffre secret', /nombre entier de partiels/],
    ['de 0s à 12s spectre fondamentale 97Hz partiels 8.5 chiffre secret', /nombre entier de partiels/],
  ];
  for (const [ligne, motif] of cas) {
    const res = v2(SECRET + ligne);
    assert.equal(res.ok, false, ligne);
    assert.equal(res.erreurs[0].ligne, 4, ligne);
    assert.match(res.erreurs[0].message, motif, ligne);
    assert.match(res.erreurs[0].message, /^ligne 4 : « chiffre »/, ligne);
  }
  // Ce qui ne touche pas aux fréquences reste permis, et « pan 0 » se dit
  const permis = v2(SECRET + `${TENU} chiffre secret pan 0 force 0.3→0.6 réverbe 0.3 voyelle a→ou impairs 0.5 filtre grave 4000 dévie 0`);
  assert.equal(permis.ok, true, JSON.stringify(permis.erreurs));
  assert.deepEqual(permis.avertissements, []);
  assert.equal(permis.messages.length, 1);
});

test('chiffre : un spectre qui ne peut pas porter toute la mémoire reste nu, n’est pas annoncé, et la compilation le dit', () => {
  const nu = (ligne, motif, avant = '') => {
    const c = v2(SECRET + avant + ligne);
    assert.equal(c.ok, true, `${ligne} : ${JSON.stringify(c.erreurs)}`);
    assert.deepEqual(c.messages, [], ligne);
    const spectres = c.evenements.filter((e) => e.organe === 'spectre');
    assert.ok(spectres.length > 0 && spectres.every((e) => e.params.message === undefined), `${ligne} : le spectre doit rester nu`);
    assert.equal(c.avertissements.length, 1, `${ligne} : ${JSON.stringify(c.avertissements)}`);
    assert.match(c.avertissements[0].message, motif, ligne);
    assert.match(c.avertissements[0].message, /n’est pas chiffré$/, ligne);
    return c;
  };
  // 32 bits à porter. Le décodeur lit des trames entières, jusqu'à un quart de seconde de la fin ; un bit par partiel
  // au-dessus du premier
  nu('de 0s à 1s spectre fondamentale 97Hz partiels 16 chiffre secret', /^ligne 4 : ce spectre ne porte que 0 des 32 bits/);
  nu('de 0s à 3s spectre fondamentale 97Hz partiels 8 chiffre secret', /ne porte que 14 des 32 bits/);
  nu('de 0s à 12s spectre fondamentale 97Hz partiels 16 chiffre secret trame 4s', /ne porte que 30 des 32 bits/);
  nu('de 0s à 12s spectre fondamentale 97Hz partiels 1 chiffre secret', /ne porte que 0 des 32 bits/);
  // les partiels trop aigus pour être relus ne comptent pas
  nu('de 0s à 12s spectre fondamentale 4000Hz partiels 16 chiffre secret', /ne porte que 2[0-9] des 32 bits/);
  nu('de 0s à 12s spectre fondamentale 12000Hz partiels 16 chiffre secret', /ne porte que 0 des 32 bits/);
  // sous 24 Hz le synthétiseur ne joue pas la fondamentale écrite
  nu('de 0s à 12s spectre fondamentale 10Hz partiels 16 chiffre secret', /fondamentale sous 24 Hz/);
  // un accord tiré : plusieurs spectres superposés
  nu('à 0s spectre tire p durée 12s partiels 16 température 0 chiffre secret', /joue un accord/, 'possibles p = la2 mi3 ×9 | do3\n');
  // À un bit près : trois trames de quinze bits portent 45 bits, deux n'en portent que 30
  assert.equal(v2(SECRET + 'de 0s à 3.25s spectre fondamentale 97Hz partiels 16 chiffre secret').messages.length, 1);
  nu('de 0s à 3.2s spectre fondamentale 97Hz partiels 16 chiffre secret', /ne porte que 30 des 32 bits/);
  // Une ligne qui en joue plusieurs ne le dit qu'une fois
  const plusieurs = v2(SECRET + 'mémoire air = la2 do3 mi3\nà 0s spectre rappelle air toutes 1s partiels 16 chiffre secret');
  assert.equal(plusieurs.avertissements.length, 1);
  assert.deepEqual(plusieurs.messages, []);
});

test('chiffre : le journal déclare ce que le spectre joue — étirement borné, durée bornée, hauteur déviée', () => {
  const c = v2(SECRET + `de 0s à 12s spectre fondamentale 55Hz partiels 16 étirement 3 chiffre secret
de 20s à 32s spectre fondamentale 97Hz partiels 16 étirement 0.2 chiffre secret
de 40s à 240s spectre fondamentale 97Hz partiels 4 chiffre secret
de 250s à 262s spectre fondamentale 30Hz partiels 120 étirement 1.3 chiffre secret`);
  assert.equal(c.ok, true, JSON.stringify(c.erreurs));
  assert.deepEqual(c.avertissements, []);
  assert.deepEqual(c.messages.map((m) => [m.t, m.dur, m.partiels, m.etirement]), [[0, 12, 16, 2.5], [20, 12, 16, 0.5], [40, 180, 4, 1], [250, 12, 96, 1.3]]);
  assert.deepEqual(Object.keys(c.messages[0]), ['id', 'ligne', 't', 'dur', 'memoire', 'fondamentale', 'partiels', 'etirement', 'delta', 'trame', 'bits']);
  // Une note déviée : le journal porte la fréquence et l'instant qui sonnent
  const d = v2('graine 4\nclinamen 2\nmémoire secret = la3 do4 mi4 sol4\nà 1s spectre la2 durée 12s partiels 16 chiffre secret');
  const [e] = d.evenements.filter((x) => x.organe === 'spectre');
  assert.equal(e.notes[0].devie, true);
  assert.deepEqual([d.messages[0].fondamentale, d.messages[0].t], [e.notes[0].hz, e.t]);
});

test('chiffre : de bout en bout — tout message annoncé se relit dans le tampon que l’organe prépare, par le décodeur publié', () => {
  const tete = 'graine 4\nmémoire secret = la3 _ mi4\npossibles p = la2 ×9 | do3\n';
  // [fréquence d'échantillonnage, clinamen, ligne] : les cas permis, chacun à l'une des deux fréquences des navigateurs
  const cas = [
    // le cas d'école, et celui où une mesure décimée se trompait (250 Hz à 48 kHz)
    [44100, 0, 'de 0s à 2.3s spectre fondamentale 97Hz partiels 16 chiffre secret'],
    [48000, 0, 'de 0s à 2.3s spectre fondamentale 250Hz partiels 16 chiffre secret'],
    // la ligne des Simulacres, raccourcie
    [48000, 0, 'de 0s à 2.3s spectre fondamentale 73.42Hz partiels 24 étirement 1.0 pente 1.0 chiffre secret delta 0.5c trame 1s force 0.46→0.54 réverbe 0.3 pan 0 dévie 0'],
    // une note plutôt qu'une fondamentale ; déviée par le clinamen ; tirée
    [44100, 0, 'à 0s spectre la2 durée 2.3s partiels 16 chiffre secret'],
    [48000, 2, 'à 1s spectre la2 durée 2.3s partiels 16 chiffre secret'],
    [44100, 2, 'de 1s à 3.3s spectre fondamentale 131Hz partiels 16 chiffre secret'],
    [48000, 0, 'à 0s spectre tire p durée 2.3s partiels 16 température 0 chiffre secret'],
    // étirements : le nombre d'or ; au-delà de la borne, le journal déclare la borne que le spectre joue
    [48000, 0, 'de 0s à 3.3s spectre fondamentale 97Hz partiels 16 étirement or chiffre secret'],
    [44100, 0, 'de 0s à 5.3s spectre fondamentale 55Hz partiels 16 étirement 3 chiffre secret'],
    [48000, 0, 'de 0s à 3.3s spectre fondamentale 220Hz partiels 12 étirement 0.5 chiffre secret'],
    // désaccords extrêmes, trame courte, trame longue
    [44100, 0, 'de 0s à 2.3s spectre fondamentale 97Hz partiels 16 chiffre secret delta 0.05c'],
    [48000, 0, 'de 0s à 2.3s spectre fondamentale 97Hz partiels 16 chiffre secret delta 20c'],
    [48000, 0, 'de 0s à 1s spectre fondamentale 250Hz partiels 16 chiffre secret trame 0.25s'],
    [44100, 0, 'de 0s à 4.3s spectre fondamentale 131Hz partiels 16 chiffre secret trame 2s'],
    // timbres creusés : partiels pairs éteints, voyelle qui glisse, pente raide
    [44100, 0, 'de 0s à 3.3s spectre fondamentale 131Hz partiels 12 impairs 1 voyelle a→ou pente 2 chiffre secret'],
    // un seul partiel porteur : un bit par trame
    [44100, 0, 'de 0s à 24.3s spectre fondamentale 196Hz partiels 2 chiffre secret'],
  ];
  for (const [sr, clinamen, ligne] of cas) {
    const c = v2(`clinamen ${clinamen}\n${tete}${ligne}`);
    assert.equal(c.ok, true, `${ligne} : ${JSON.stringify(c.erreurs)}`);
    assert.deepEqual(c.avertissements, [], ligne);
    assert.equal(c.messages.length, 1, ligne);
    const m = c.messages[0];
    const evt = c.evenements.find((e) => e.id === m.id);
    assert.deepEqual(evt.params.message, { bits: m.bits, delta: m.delta, trame: m.trame }, ligne);
    assert.equal(m.t, evt.t, ligne);
    assert.deepEqual(valeursAttendues(m.bits), [57, null, 64], ligne);
    const hz = evt.params.fondamentale ?? evt.notes[0].hz;
    assert.equal(m.fondamentale, hz, ligne);
    const tampon = preparerTamponSpectral(evt, hz, sr, new Map());
    const r = decoderMessage(Float64Array.from(tampon.canaux[0]), sr, { ...m, t: 0 });
    assert.equal(r.majorite, m.bits, `${ligne} à ${sr} Hz : ${(100 * r.tauxErreur).toFixed(1)} % d’erreur brute`);
    assert.ok(r.tauxErreur <= 0.02, `${ligne} à ${sr} Hz : ${(100 * r.tauxErreur).toFixed(1)} % d’erreur brute`);
    assert.deepEqual(r.valeurs, [57, null, 64], ligne);
  }
  // Hors de ce que le décodeur sait lire, le spectre reste nu et la compilation dit pourquoi
  const illisibles = [
    ['de 0s à 6s spectre fondamentale 97Hz partiels 16 chiffre secret trame 0.1s', /« delta » trop fin/],
    ['de 0s à 6s spectre fondamentale 30Hz partiels 16 chiffre secret trame 0.15s', /trame trop courte/],
    ['de 0s à 6s spectre fondamentale 55Hz partiels 48 chiffre secret delta 20c', /trop grand/],
    ['de 0s à 6s spectre fondamentale 97Hz partiels 96 chiffre secret', /partiels trop serrés/],
  ];
  for (const [ligne, motif] of illisibles) {
    const c = v2(`clinamen 0\n${tete}${ligne}`);
    assert.equal(c.ok, true, ligne);
    assert.deepEqual(c.messages, [], ligne);
    assert.equal(c.evenements[0].params.message, undefined, ligne);
    assert.match(c.avertissements[0].message, /^ligne 6 : ce spectre ne se relirait pas \(/, ligne);
    assert.match(c.avertissements[0].message, motif, ligne);
  }
  // La même trame courte se relit avec un désaccord plus franc
  assert.equal(v2(`clinamen 0\n${tete}de 0s à 6s spectre fondamentale 97Hz partiels 16 chiffre secret trame 0.1s delta 8c`).messages.length, 1);
});
