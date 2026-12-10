import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PHI, synthetiserSpectre, synthetiserChimere } from '../src/son/spectral.js';
import { genererRI } from '../src/son/espace.js';
import { creerCacheFonderie } from '../src/son/fonderie.js';
import { preparerModalNote } from '../src/son/organes/cloche.js';
import { preparerTamponSpectral } from '../src/son/organes/spectre.js';
import { preparerConcret } from '../src/son/organes/concret.js';
import { MoteurSon } from '../src/son/moteur.js';
import { Ordonnanceur } from '../src/son/ordonnanceur.js';
import { parser } from '../src/langue/parse.js';
import { compiler } from '../src/langue/compile.js';
import { fftRadix2, analyserPCM } from '../tools/analyse.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function picsSpectraux(mono, sr, n = 16384) {
  const start = Math.floor(mono.length * 0.35);
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
    re[i] = (mono[start + i] || 0) * w;
  }
  fftRadix2(re, im);
  const half = n >> 1;
  const binHz = sr / n;
  const mags = new Float64Array(half);
  let maxM = 0;
  for (let k = 1; k < half; k++) {
    mags[k] = Math.hypot(re[k], im[k]) / n;
    if (mags[k] > maxM) maxM = mags[k];
  }
  const pics = [];
  for (let k = 2; k < half - 2; k++) {
    if (mags[k] > maxM * 0.08 && mags[k] > mags[k - 1] && mags[k] >= mags[k + 1]) {
      pics.push({ f: k * binHz, a: mags[k] });
    }
  }
  return pics;
}

function tamponVersInt16(tampon) {
  const L = tampon.canaux[0];
  const R = tampon.canaux[1] || L;
  const out = new Int16Array(L.length * 2);
  for (let i = 0; i < L.length; i++) {
    out[i * 2] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767)));
    out[i * 2 + 1] = Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767)));
  }
  return out;
}

test('spectral : spectre harmonique (α = 1.0) place les partiels à 110, 220, 330, 440 Hz (±3 Hz)', () => {
  const sr = 44100;
  const buf = synthetiserSpectre({ hz: 110, duree: 2.0, partiels: 12, etirement: 1.0, pente: 0.9, sampleRate: sr, graine: 7 });
  for (const ch of buf.canaux) {
    for (let i = 0; i < ch.length; i++) assert.ok(Number.isFinite(ch[i]));
  }
  const pics = picsSpectraux(buf.canaux[0], sr);
  for (const fAttendue of [110, 220, 330, 440]) {
    const trouve = pics.some((p) => Math.abs(p.f - fAttendue) <= 3.5);
    assert.ok(trouve, `Partiel ${fAttendue} Hz introuvable parmi ${pics.slice(0, 8).map((p) => p.f.toFixed(1)).join(', ')}`);
  }
});

test('spectral : spectre au nombre d’or (α = φ) ouvre hors octave et est détecté par analyserPCM', () => {
  const sr = 44100;
  const buf = synthetiserSpectre({ hz: 110, duree: 2.0, partiels: 12, etirement: PHI, pente: 0.85, sampleRate: sr, graine: 9 });
  const pics = picsSpectraux(buf.canaux[0], sr);
  const f2 = 110 * Math.pow(2, PHI); // ~337.5 Hz
  const f3 = 110 * Math.pow(3, PHI); // ~650.8 Hz
  assert.ok(pics.some((p) => Math.abs(p.f - f2) <= 4.0), `Partiel doré f2=${f2.toFixed(1)} Hz manquant`);
  assert.ok(pics.some((p) => Math.abs(p.f - f3) <= 5.0), `Partiel doré f3=${f3.toFixed(1)} Hz manquant`);
  assert.ok(!pics.some((p) => Math.abs(p.f - 220) <= 3.0), 'L’octave tempérée 220 Hz ne doit pas dominer à α = φ');

  const analyse = analyserPCM(tamponVersInt16(buf), sr, { fenetreSec: 5 });
  assert.ok(analyse.inharmoniciteMoyenne !== null && analyse.inharmoniciteMoyenne > 1.4, `α estimé trop bas : ${analyse.inharmoniciteMoyenne}`);
});

test('spectral : spirale de Shepard-Risset produit un signal continu, fini et sans écrêtage', () => {
  const buf = synthetiserSpectre({ hz: 220, duree: 2.0, etirement: 1.0, spirale: 0.4, sampleRate: 44100, graine: 11 });
  let pic = 0;
  let sumSq = 0;
  for (let i = 0; i < buf.canaux[0].length; i++) {
    const v = buf.canaux[0][i];
    assert.ok(Number.isFinite(v));
    if (Math.abs(v) > pic) pic = Math.abs(v);
    sumSq += v * v;
  }
  assert.ok(pic <= 0.86, `Pic trop élevé : ${pic}`);
  assert.ok(Math.sqrt(sumSq / buf.canaux[0].length) > 0.05, 'Spirale trop silencieuse');
});

test('chimère : synthèse croisée porte × spectre sur 20 bandes de Bark est finie et modulée', () => {
  const buf = synthetiserChimere({
    corps: 'porte',
    ame: 'spectre',
    hz: 110,
    duree: 2.0,
    hybridation: { de: 0.2, a: 0.85 },
    etirement: PHI,
    tension: 0.7,
    sampleRate: 44100,
    graine: 21,
  });
  let sumSq = 0;
  for (const ch of buf.canaux) {
    for (let i = 0; i < ch.length; i++) {
      assert.ok(Number.isFinite(ch[i]));
      sumSq += ch[i] * ch[i];
    }
  }
  const rms = Math.sqrt(sumSq / (2 * buf.canaux[0].length));
  assert.ok(rms > 0.04, `Chimère trop faible (RMS=${rms})`);
});

test('espaces non-euclidiens : anti-cathédrale croît vers la fin (entropie négative), alchimie et möbius décorrélés', () => {
  const anti = genererRI('anti-cathedrale', 44100);
  assert.ok(anti && anti.canaux.length === 2);
  const L = anti.canaux[0];
  const tiers = Math.floor(L.length / 3);
  let eDebut = 0;
  let eFin = 0;
  for (let i = 0; i < tiers; i++) eDebut += L[i] * L[i];
  for (let i = L.length - tiers; i < L.length; i++) eFin += L[i] * L[i];
  assert.ok(eFin > eDebut * 4, `anti-cathédrale doit croître fortement : eDebut=${eDebut}, eFin=${eFin}`);

  for (const nom of ['alchimie', 'mobius']) {
    const ri = genererRI(nom, 44100);
    assert.ok(ri && ri.canaux.length === 2);
    let l2 = 0, r2 = 0, lr = 0;
    for (let i = 0; i < ri.canaux[0].length; i++) {
      const l = ri.canaux[0][i];
      const r = ri.canaux[1][i];
      assert.ok(Number.isFinite(l) && Number.isFinite(r));
      l2 += l * l;
      r2 += r * r;
      lr += l * r;
    }
    const corr = Math.abs(lr / Math.sqrt(l2 * r2 + 1e-12));
    assert.ok(corr < 0.7, `L’espace ${nom} doit être spatialement décorrélé (corr=${corr.toFixed(2)})`);
  }
});

test('langue : parsing et compilation complets du Chantier α sans erreur ni avertissement', () => {
  const src = `
titre « Essai Alpha »
graine 1618
tempo 72
espace anti-cathédrale
clinamen 0.15
mode la lydien

de 0:04 à 0:12 spectre fondamentale 110Hz→220Hz partiels 36 étirement 1→or impairs 0→0.8 pente 0.9 voyelle ou→i pré-écho 1.8s force 0.65
de 0:14 à 0:22 chimère la2 corps porte âme spectre hybridation 0.2→0.9 étirement phi tension 0.7 force 0.6
à 0:22 espace alchimie
de 0:23 à 0:34 chœur « mémoire étoile abîme » sur la3 do#4 mi4 continu 0.9 glottes 2 écart 25c→702c force 0.6
à 0:35 espace möbius
de 0:36 à 0:42 spectre la3 spirale 0.35 étirement 1.0 force 0.5
`;
  const ast = parser(src);
  assert.equal(ast.ok, true, JSON.stringify(ast.erreurs));
  assert.equal(ast.avertissements.length, 0, JSON.stringify(ast.avertissements));

  const res = compiler(ast);
  assert.equal(res.ok, true);
  assert.equal(res.meta.espace, 'anti-cathedrale');

  const sp1 = res.evenements.find((e) => e.organe === 'spectre');
  assert.ok(Math.abs(sp1.params.etirement.a - PHI) < 1e-6);
  assert.deepEqual(sp1.params.voyelle, { de: 'ou', a: 'i' });
  assert.equal(sp1.preecho, 1.8);

  const ch = res.evenements.find((e) => e.organe === 'choeur');
  assert.equal(ch.params.glottes, 2);
  assert.deepEqual(ch.params.ecart, { de: 25, a: 702 });
  assert.equal(res.espaceA(24), 'alchimie');
  assert.equal(res.espaceA(38), 'mobius');
});

test('langue : pré-écho automatique en anti-cathédrale et désactivation explicite par pré-écho 0', () => {
  const res = compiler(`
espace anti-cathédrale
à 0:05 cloche ré5 force 0.6
à 0:09 cloche la5 pré-écho 0 force 0.6
`);
  assert.equal(res.ok, true);
  const cloches = res.evenements.filter((e) => e.organe === 'cloche');
  assert.equal(cloches[0].preecho, 1.8);
  assert.equal(cloches[1].preecho, 0);
});

test('spectral & möbius : spirale sous-harmonique sans clic de repliement et torsion Möbius à énergie constante', () => {
  const sr = 44100;
  const buf = synthetiserSpectre({
    hz: { de: 110, a: 220 },
    etirement: 0.58,
    spirale: 0.45,
    duree: 2.5,
    sampleRate: sr,
    graine: 33,
  });
  let maxDelta = 0;
  for (const ch of buf.canaux) {
    for (let i = 1; i < ch.length; i++) {
      assert.ok(Number.isFinite(ch[i]));
      const d = Math.abs(ch[i] - ch[i - 1]);
      if (d > maxDelta) maxDelta = d;
    }
  }
  assert.ok(maxDelta < 0.25, `Discontinuité détectée dans la spirale sous-harmonique : maxDelta=${maxDelta.toFixed(4)}`);

  // À θ = π (25%) et θ = 3π/2 (37.5% et 75%, poids opposés cos = -sin), la paire de Hilbert large bande conserve l'énergie (y compris dans le grave < 400 Hz)
  const mob = genererRI('mobius', sr);
  const L = mob.canaux[0];
  const R = mob.canaux[1];
  const fen = Math.floor(sr * 0.12);
  for (const frac of [0.25, 0.375, 0.75]) {
    const centre = Math.floor(L.length * frac);
    let eL = 0;
    let eR = 0;
    let lpL = 0;
    let lpR = 0;
    let eBassL = 0;
    let eBassR = 0;
    const aLp = (2 * Math.PI * 350) / (2 * Math.PI * 350 + sr);
    for (let i = Math.max(0, centre - fen); i < Math.min(L.length, centre + fen); i++) {
      eL += L[i] * L[i];
      eR += R[i] * R[i];
      lpL += aLp * (L[i] - lpL);
      lpR += aLp * (R[i] - lpR);
      eBassL += lpL * lpL;
      eBassR += lpR * lpR;
    }
    // Normaliser par l'ombre de tête attendue (ildR/ildL)² pour isoler l'énergie intrinsèque de la rotation de Hilbert
    const theta = frac * 4 * Math.PI;
    const ildL = 0.72 + 0.28 * Math.cos(theta - Math.PI * 0.5);
    const ildR = 0.72 + 0.28 * Math.cos(theta + Math.PI * 0.5);
    const facteurIld = (ildR * ildR) / (ildL * ildL);
    const ratio = (eR / (eL + 1e-12)) / facteurIld;
    const ratioBass = (eBassR / (eBassL + 1e-12)) / facteurIld;
    assert.ok(ratio > 0.6 && ratio < 1.65, `Déséquilibre énergétique Hilbert à frac=${frac} dans möbius : ratio norm=${ratio.toFixed(3)}`);
    assert.ok(ratioBass > 0.5 && ratioBass < 2.0, `Annulation de grave à frac=${frac} dans möbius : ratioBass norm=${ratioBass.toFixed(3)}`);
  }
});

test('contre-test #2 : clé de cache spectral/chimère/concret sensible à resonance, sature, eau, applaudit, densite, voyelle et sampleRate', () => {
  const cacheChaud = creerCacheFonderie();
  const c1 = compiler('durée 2s\nespace sec\nclinamen 0\nà 0s chimère corps porte âme verre fondamentale 220Hz durée 1.4s résonance 1 force 0.8');
  const c3 = compiler('durée 2s\nespace sec\nclinamen 0\nà 0s chimère corps porte âme verre fondamentale 220Hz durée 1.4s résonance 3 force 0.8');
  const buf1 = preparerTamponSpectral(c1.evenements[0], 220, 24000, cacheChaud);
  const buf3Chaud = preparerTamponSpectral(c3.evenements[0], 220, 24000, cacheChaud);
  const buf3Froid = preparerTamponSpectral(c3.evenements[0], 220, 24000, creerCacheFonderie());

  let diff13 = 0;
  let diffChaudFroid = 0;
  for (let i = 0; i < buf3Chaud.canaux[0].length; i++) {
    diff13 = Math.max(diff13, Math.abs(buf1.canaux[0][i] - buf3Chaud.canaux[0][i]));
    diffChaudFroid = Math.max(diffChaudFroid, Math.abs(buf3Chaud.canaux[0][i] - buf3Froid.canaux[0][i]));
  }
  assert.ok(diff13 > 0.01, `résonance 1 et 3 ont renvoyé le même tampon (diff=${diff13})`);
  assert.equal(diffChaudFroid, 0, 'Cache chaud et cache froid doivent être identiques échantillon par échantillon');

  // Fréquence d'échantillonnage différente sur le même cache
  const buf3_16k = preparerTamponSpectral(c3.evenements[0], 220, 16000, cacheChaud);
  assert.equal(buf3_16k.sampleRate, 16000);
  assert.notEqual(buf3_16k.canaux[0].length, buf3Chaud.canaux[0].length);

  // Rampe de voyelle sur soupir dans concret.js
  const s1 = compiler('à 0s soupir durée 1s voyelle o→ou');
  const s2 = compiler('à 0s soupir durée 1s voyelle a→i');
  const bS1 = preparerConcret(s1.evenements[0], 24000, cacheChaud);
  const bS2 = preparerConcret(s2.evenements[0], 24000, cacheChaud);
  let diffSoupir = 0;
  for (let i = 0; i < bS1.canaux[0].length; i++) {
    diffSoupir = Math.max(diffSoupir, Math.abs(bS1.canaux[0][i] - bS2.canaux[0][i]));
  }
  assert.ok(diffSoupir > 0.01, 'Deux rampes de voyelle soupir différentes ont collisionné dans le cache');
});

test('contre-test #3 : rampe de résonance sur chimère âme verre non muette et sans NaN à 16 kHz', () => {
  const cRampe = compiler('à 0s chimère corps porte âme verre fondamentale 220Hz durée 1.4s hybridation 1 résonance 1→1.3');
  const cFixe = compiler('à 0s chimère corps porte âme verre fondamentale 220Hz durée 1.4s hybridation 1 résonance 1.3');
  const bRampe = preparerTamponSpectral(cRampe.evenements[0], 220, 16000, creerCacheFonderie());
  const bFixe = preparerTamponSpectral(cFixe.evenements[0], 220, 16000, creerCacheFonderie());

  let picRampe = 0;
  let picFixe = 0;
  for (let i = 0; i < bRampe.canaux[0].length; i++) {
    assert.ok(Number.isFinite(bRampe.canaux[0][i]));
    picRampe = Math.max(picRampe, Math.abs(bRampe.canaux[0][i]));
    picFixe = Math.max(picFixe, Math.abs(bFixe.canaux[0][i]));
  }
  assert.ok(picRampe > 0.5, `La chimère avec rampe de résonance est muette (pic=${picRampe})`);
  assert.ok(picFixe > 0.5, `Pic fixe inattendu (${picFixe})`);
});

test('contre-test #4 : en concert (Ordonnanceur), le spectre de 2:34 de l’œuvre VI se branche sur le bus möbius (pas alchimie)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'oeuvres', '06-anti-cathedrale.clinamen'), 'utf8');
  const comp = compiler(src);
  assert.equal(comp.ok, true);

  const spectre234 = comp.evenements.find((e) => e.organe === 'spectre' && Math.abs(e.t - 154) < 0.25);
  assert.ok(spectre234, 'Événement spectre à 2:34 introuvable');
  assert.equal(spectre234.espace, 'mobius', `Espace compilé attendu mobius, obtenu ${spectre234.espace}`);

  // Simuler un contexte audio minimal enregistrant quel bus d'espace reçoit l'envoi de réverbe
  const connexions = [];
  const creerParam = () => ({
    value: 1,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });
  let idNoeud = 1;
  const creerNoeud = (type) => {
    const noeud = {
      _id: idNoeud++,
      _type: type,
      gain: creerParam(),
      pan: creerParam(),
      frequency: creerParam(),
      Q: creerParam(),
      detune: creerParam(),
      playbackRate: creerParam(),
      threshold: creerParam(),
      knee: creerParam(),
      ratio: creerParam(),
      attack: creerParam(),
      release: creerParam(),
      connect(dest) {
        connexions.push([noeud, dest]);
        return dest;
      },
      disconnect() {},
      start() {},
      stop() {},
    };
    return noeud;
  };
  const fakeCtx = {
    sampleRate: 16000,
    currentTime: 0,
    destination: creerNoeud('dest'),
    createGain: () => creerNoeud('gain'),
    createBiquadFilter: () => creerNoeud('biquad'),
    createDynamicsCompressor: () => creerNoeud('comp'),
    createStereoPanner: () => creerNoeud('panner'),
    createConvolver: () => creerNoeud('convolver'),
    createBufferSource: () => creerNoeud('bufsrc'),
    createOscillator: () => creerNoeud('osc'),
    createBuffer: (ch, len, sr) => {
      const data = Array.from({ length: ch }, () => new Float32Array(len));
      return {
        numberOfChannels: ch,
        length: len,
        sampleRate: sr,
        duration: len / sr,
        getChannelData: (c) => data[c],
        copyToChannel: (src, c) => data[c].set(src.subarray(0, len)),
      };
    },
  };

  const moteur = new MoteurSon(fakeCtx, { espace: 'alchimie' });
  const busAlchimie = moteur._obtenirBusEspace('alchimie').bus;
  const busMobius = moteur._obtenirBusEspace('mobius').bus;

  // Planifier dans l'ordre d'Ordonnanceur : spectre234 (tPlanif=151.8s) AVANT `à 153s espace möbius`
  const ord = new Ordonnanceur(fakeCtx, moteur, comp);
  const idxSpec = ord.evenements.findIndex((e) => e.id === spectre234.id);
  const idxMob = ord.evenements.findIndex((e) => e.organe === 'espace' && e.params?.espace === 'mobius');
  assert.ok(idxSpec < idxMob, 'L’ordonnanceur doit bien planifier le pré-écho avant le changement d’espace');

  connexions.length = 0;
  moteur.jouer(spectre234, 154);
  const versMobius = connexions.filter(([, dest]) => dest === busMobius).length;
  const versAlchimie = connexions.filter(([, dest]) => dest === busAlchimie).length;
  moteur.couperTout();
  assert.ok(versMobius >= 1, `L'attaque 2:34 doit se brancher sur möbius (versMobius=${versMobius})`);
  assert.equal(versAlchimie, 0, `L'attaque 2:34 ne doit PAS se brancher sur alchimie (versAlchimie=${versAlchimie})`);
});

test('contre-test #5 : un spectre de 38 s dans l’œuvre VI produit un tampon complet de 38 s (non tronqué à 36 s)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'oeuvres', '06-anti-cathedrale.clinamen'), 'utf8');
  const comp = compiler(src);
  const sp38 = comp.evenements.filter((e) => e.organe === 'spectre' && Math.abs(e.dur - 38) < 0.01);
  assert.equal(sp38.length, 2, 'Les deux spectres empilés de 0:48→1:26 doivent durer 38 s');
  const sr = 8000;
  const buf = preparerTamponSpectral(sp38[0], sp38[0].params.fondamentale, sr, creerCacheFonderie());
  assert.equal(buf.canaux[0].length, 38 * sr, `Durée tampon attendue ${38 * sr}, obtenue ${buf.canaux[0].length}`);
});

test('contre-test #8 : estimerEtirementAlpha reste à ~1.00 même avec impairs 1 (harmoniques paires supprimées)', () => {
  const sr = 44100;
  const bufComplet = synthetiserSpectre({ hz: 180, duree: 2.0, partiels: 15, etirement: 1.0, impairs: 0, sampleRate: sr, graine: 1 });
  const bufImpairs = synthetiserSpectre({ hz: 180, duree: 2.0, partiels: 15, etirement: 1.0, impairs: 1, sampleRate: sr, graine: 1 });
  const bufPhiImp = synthetiserSpectre({ hz: 180, duree: 2.0, partiels: 15, etirement: PHI, impairs: 1, sampleRate: sr, graine: 1 });

  const aComplet = analyserPCM(tamponVersInt16(bufComplet), sr, { fenetreSec: 5 }).inharmoniciteMoyenne;
  const aImpairs = analyserPCM(tamponVersInt16(bufImpairs), sr, { fenetreSec: 5 }).inharmoniciteMoyenne;
  const aPhiImp = analyserPCM(tamponVersInt16(bufPhiImp), sr, { fenetreSec: 5 }).inharmoniciteMoyenne;

  assert.ok(aComplet !== null && Math.abs(aComplet - 1.0) <= 0.03, `α attendu ~1.00 (impairs 0), obtenu ${aComplet}`);
  assert.ok(aImpairs !== null && Math.abs(aImpairs - 1.0) <= 0.03, `α attendu ~1.00 (impairs 1), obtenu ${aImpairs}`);
  assert.ok(aPhiImp !== null && Math.abs(aPhiImp - PHI) <= 0.05, `α attendu ~${PHI.toFixed(2)} (impairs 1), obtenu ${aPhiImp}`);
});

test('contre-test #9 : partiels 1 produit 1 seul partiel et diffère de partiels 4 à graine identique', () => {
  const sr = 44100;
  const b1 = synthetiserSpectre({ hz: 110, duree: 1.5, partiels: 1, etirement: 1.0, sampleRate: sr, graine: 1 });
  const b4 = synthetiserSpectre({ hz: 110, duree: 1.5, partiels: 4, etirement: 1.0, sampleRate: sr, graine: 1 });
  let maxDiff = 0;
  for (let i = 0; i < b1.canaux[0].length; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(b1.canaux[0][i] - b4.canaux[0][i]));
  }
  assert.ok(maxDiff > 0.1, 'partiels 1 et partiels 4 ne doivent pas produire le même tampon');
  const pics1 = picsSpectraux(b1.canaux[0], sr);
  assert.equal(pics1.length, 1, `partiels 1 doit produire 1 seul pic spectral, obtenu ${pics1.map((p) => p.f.toFixed(1)).join(', ')}`);
  assert.ok(Math.abs(pics1[0].f - 110) <= 3.5);
});

test('contre-test #10 : chimère corps pluie propage densité 0.1 vs densité 1 (cache neuf et chaud)', () => {
  const cache = creerCacheFonderie();
  const c01 = compiler('à 0s chimère corps pluie âme spectre hybridation 0 densité 0.1 durée 1.5s');
  const c10 = compiler('à 0s chimère corps pluie âme spectre hybridation 0 densité 1 durée 1.5s');
  const b01 = preparerTamponSpectral(c01.evenements[0], 110, 24000, cache);
  const b10 = preparerTamponSpectral(c10.evenements[0], 110, 24000, cache);
  let maxDiff = 0;
  for (let i = 0; i < b01.canaux[0].length; i++) {
    maxDiff = Math.max(maxDiff, Math.abs(b01.canaux[0][i] - b10.canaux[0][i]));
  }
  assert.ok(maxDiff > 0.05, `densité 0.1 et densité 1 ont produit le même tampon (diff=${maxDiff})`);
});

test('contre-test #11 (R2-1) : pré-écho visuel et audio alignés sur la durée réelle du tampon (cloche courte 0.5s vs spectre court 0.5s)', () => {
  // Cloche durée 0.5s pré-écho 2s : le tampon modal vaut 9.5 s, donc pré-écho effectif = 2 s (démarre à 1 s, converge à 3 s)
  const cCloche = compiler('durée 5s\nespace sec\nclinamen 0\nà 3s cloche la4 durée 0.5s pré-écho 2s réverbe 0 force 0.8');
  assert.equal(cCloche.evenements[0].preecho, 2);

  // Spectre durée 0.5s pré-écho 2s : le tampon audio vaut réellement 0.5 s, donc pré-écho effectif = 0.5 s (démarre à 2.5 s)
  const cSpec = compiler('durée 5s\nespace sec\nclinamen 0\nà 3s spectre fondamentale 220Hz durée 0.5s pré-écho 2s');
  assert.equal(cSpec.evenements[0].preecho, 0.5);

  // Verre résonance 0 (bornée à 0.2 → tampon 1.1 s) avec pré-écho 2s : pré-écho effectif = 1.1 s (démarre à 1.9 s)
  const cVerre = compiler('durée 5s\nespace sec\nclinamen 0\nà 3s verre la4 résonance 0 pré-écho 2s');
  assert.ok(Math.abs(cVerre.evenements[0].preecho - 1.1) < 1e-6, `Attendu 1.1 s, obtenu ${cVerre.evenements[0].preecho}`);
});

test('contre-test #12 (R2-2) : résonance 0 explicite est bornée à 0.2 (non remplacée par 1) sur cloche et verre à 16 kHz', () => {
  const sr = 16000;
  const note = { nom: 'la4', midi: 69, hz: 440 };

  const durDe = (src) => {
    const comp = compiler(src);
    const evt = comp.evenements[0];
    const res = evt.params.resonance !== undefined ? evt.params.resonance : 1;
    const buf = preparerModalNote(evt.organe, note, res, evt.params, sr, creerCacheFonderie(), evt.dur);
    return buf.canaux[0].length / sr;
  };

  const dCloche0 = durDe('à 0s cloche la4 résonance 0');
  const dCloche02 = durDe('à 0s cloche la4 résonance 0.2');
  const dCloche1 = durDe('à 0s cloche la4 résonance 1');
  const dClocheDef = durDe('à 0s cloche la4');
  assert.equal(dCloche0, dCloche02, `cloche résonance 0 (${dCloche0}s) doit égaler 0.2 (${dCloche02}s)`);
  assert.ok(Math.abs(dCloche0 - 1.9000625) < 1e-4, `cloche résonance 0 attendu ~1.9000625s, obtenu ${dCloche0}s`);
  assert.equal(dCloche1, 9.5);
  assert.equal(dClocheDef, 9.5);

  const dVerre0 = durDe('à 0s verre la4 résonance 0');
  const dVerre02 = durDe('à 0s verre la4 résonance 0.2');
  const dVerreDef = durDe('à 0s verre la4');
  assert.equal(dVerre0, dVerre02, `verre résonance 0 (${dVerre0}s) doit égaler 0.2 (${dVerre02}s)`);
  assert.ok(Math.abs(dVerre0 - 1.1) < 1e-3, `verre résonance 0 attendu ~1.1s, obtenu ${dVerre0}s`);
  assert.equal(dVerreDef, 5.5);
});

test('contre-test #13 (R2-3) : chimère de 23 s porte × corde maintient son oscillation au-delà de 14 s et 20 s à 16 kHz', () => {
  const sr = 16000;
  const stdFenetre = (ch, sec) => {
    const i0 = Math.floor(sec * sr);
    const i1 = Math.min(ch.length, i0 + sr);
    const n = i1 - i0;
    let sum = 0;
    for (let i = i0; i < i1; i++) sum += ch[i];
    const mean = sum / n;
    let v = 0;
    for (let i = i0; i < i1; i++) {
      const d = ch[i] - mean;
      v += d * d;
    }
    return Math.sqrt(v / n);
  };

  // Hybridation 1 : âme corde doit osciller nettement à 13, 14, 16, 19 et 21 s et décroître selon la durée écrite
  const cAme = compiler('à 0s chimère corps porte âme corde fondamentale 220Hz durée 23s hybridation 1');
  const bufAme = preparerTamponSpectral(cAme.evenements[0], 220, sr, creerCacheFonderie());
  assert.equal(bufAme.canaux[0].length, 23 * sr);
  const stds = [13, 14, 16, 19, 21].map((s) => stdFenetre(bufAme.canaux[0], s));
  for (let idx = 0; idx < stds.length; idx++) {
    assert.ok(stds[idx] > 0.01, `Oscillation insuffisante à t=${[13, 14, 16, 19, 21][idx]}s : std=${stds[idx].toFixed(6)}`);
  }
  assert.ok(stds[0] > stds[stds.length - 1], `L'extinction doit décroître entre 13s (${stds[0].toFixed(4)}) et 21s (${stds[stds.length - 1].toFixed(4)})`);

  // Hybridation 0 : corps porte doit aussi osciller au-delà de 20 s (ex. 21 s)
  const cCorps = compiler('à 0s chimère corps porte âme corde fondamentale 220Hz durée 23s hybridation 0');
  const bufCorps = preparerTamponSpectral(cCorps.evenements[0], 220, sr, creerCacheFonderie());
  const stdPorte21 = stdFenetre(bufCorps.canaux[0], 21);
  assert.ok(stdPorte21 > 0.01, `Corps porte silencieux après 20s : std(21s)=${stdPorte21.toFixed(6)}`);
});

test('contre-test #14 (R3-1) : pré-écho avec sillon borné par la durée réelle du tampon source (et minima 0.2s porte/soupir/foule)', () => {
  const sr = 24000;
  // Spectre 0.5s + sillon 2s ×2 + pré-écho 2s : tampon = 2 × 0.5 s = 1.0 s → pré-écho audio & visuel à t = 2.0 s
  const srcSillon = 'durée 5s\nespace sec\nclinamen 0\nà 3s spectre fondamentale 220Hz durée 0.5s sillon 2s ×2 pré-écho 2s réverbe 0 force 0.8';
  const comp = compiler(srcSillon);
  assert.equal(comp.ok, true);
  const evt = comp.evenements[0];
  assert.equal(evt.preecho, 1, `preecho attendu 1.0 s, obtenu ${evt.preecho}`);

  const buf = preparerTamponSpectral(evt, 220, sr, creerCacheFonderie());
  assert.equal(buf.canaux[0].length, sr * 1, `tampon sillon attendu 1.0 s (${sr} éch.), obtenu ${buf.canaux[0].length}`);

  // Vérifier l'ordonnanceur temps réel : _estPreEchoVisuel doit être planifié à 2.0 s et non 1.0 s
  const fakeCtx = { currentTime: 1.9 };
  const ord = new Ordonnanceur(fakeCtx, { jouer() {} }, comp);
  ord.enCours = true;
  ord.tDepart = 0;
  ord._tic();
  const visPre = ord.fileVisuelle.find((e) => e._estPreEchoVisuel);
  const visAtt = ord.fileVisuelle.find((e) => !e._estPreEchoVisuel);
  assert.ok(visPre, 'Un marqueur _estPreEchoVisuel doit être créé');
  assert.equal(visPre.t, 2, `Départ anneau attendu à 2.0 s, obtenu ${visPre.t}`);
  assert.equal(visAtt.t, 3, `Attaque attendue à 3.0 s, obtenu ${visAtt.t}`);

  // Cloche résonance 0 (tampon 1.9 s) + sillon 3s ×1 + pré-écho 3s → pré-écho borné à 1.9 s
  const cClocheSil = compiler('durée 6s\nespace sec\nclinamen 0\nà 4s cloche la4 résonance 0 sillon 3s ×1 pré-écho 3s');
  assert.ok(Math.abs(cClocheSil.evenements[0].preecho - 1.9) < 1e-6, `Attendu 1.9 s, obtenu ${cClocheSil.evenements[0].preecho}`);

  // Minima 0.2 s alignés sur les générateurs foule/porte/soupir
  const cFoule = compiler('durée 5s\nespace sec\nclinamen 0\nà 3s foule durée 0.2s pré-écho 1s');
  assert.equal(cFoule.evenements[0].preecho, 0.2);
  const cPorte = compiler('durée 5s\nespace sec\nclinamen 0\nà 3s porte durée 0.2s pré-écho 1s');
  assert.equal(cPorte.evenements[0].preecho, 0.2);
  const cSoupir = compiler('durée 5s\nespace sec\nclinamen 0\nà 3s soupir durée 0.2s pré-écho 1s');
  assert.equal(cSoupir.evenements[0].preecho, 0.2);
});

test('contre-test #15 (R3-2) : chimère fondamentale 220Hz→440Hz monte réellement en hauteur pour âme corde, verre, cloche et spectre à 16 kHz', () => {
  const sr = 16000;
  const picBande = (canal, tDebut, tFin, fMin, fMax) => {
    const nFft = 4096;
    const i0 = Math.max(0, Math.floor(tDebut * sr));
    const i1 = Math.min(canal.length, Math.floor(tFin * sr));
    const len = Math.min(nFft, i1 - i0);
    const re = new Float64Array(nFft);
    const im = new Float64Array(nFft);
    for (let i = 0; i < len; i++) {
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / Math.max(1, len - 1)));
      re[i] = canal[i0 + i] * w;
    }
    fftRadix2(re, im);
    const binHz = sr / nFft;
    const kMin = Math.max(1, Math.floor(fMin / binHz));
    const kMax = Math.min((nFft >> 1) - 2, Math.ceil(fMax / binHz));
    let bestK = kMin;
    let bestM = -1;
    const mags = new Float64Array(kMax + 2);
    for (let k = kMin - 1; k <= kMax + 1; k++) {
      mags[k] = Math.hypot(re[k], im[k]);
      if (k >= kMin && k <= kMax && mags[k] > bestM) {
        bestM = mags[k];
        bestK = k;
      }
    }
    // Interpolation parabolique autour du pic dominant
    const mL = mags[bestK - 1];
    const mC = mags[bestK];
    const mR = mags[bestK + 1];
    const denom = mL - 2 * mC + mR;
    const delta = Math.abs(denom) > 1e-12 ? 0.5 * (mL - mR) / denom : 0;
    return (bestK + Math.max(-0.5, Math.min(0.5, delta))) * binHz;
  };

  const cas = [
    { ame: 'corde', bande: [190, 435] },
    { ame: 'verre', bande: [190, 460] },
    // Pour la cloche, le bourdon (rapport 0.5) est isolé dans [95, 215] Hz (0.5·220=110 Hz → 0.5·440=220 Hz)
    { ame: 'cloche', bande: [95, 215] },
    { ame: 'spectre', bande: [190, 435] },
  ];

  for (const { ame, bande } of cas) {
    const srcRampe = `durée 2s\nespace sec\nclinamen 0\nà 0s chimère corps porte âme ${ame} fondamentale 220Hz→440Hz durée 1s hybridation 1`;
    const srcFixe = `durée 2s\nespace sec\nclinamen 0\nà 0s chimère corps porte âme ${ame} fondamentale 220Hz durée 1s hybridation 1`;
    const eRampe = compiler(srcRampe).evenements[0];
    const eFixe = compiler(srcFixe).evenements[0];
    const bRampe = preparerTamponSpectral(eRampe, eRampe.params.fondamentale, sr, creerCacheFonderie());
    const bFixe = preparerTamponSpectral(eFixe, eFixe.params.fondamentale, sr, creerCacheFonderie());

    for (let ch = 0; ch < 2; ch++) {
      let maxDiff = 0;
      for (let i = 0; i < bRampe.canaux[ch].length; i++) {
        assert.ok(Number.isFinite(bRampe.canaux[ch][i]), `${ame} ch${ch} NaN à ${i}`);
        maxDiff = Math.max(maxDiff, Math.abs(bRampe.canaux[ch][i] - bFixe.canaux[ch][i]));
      }
      assert.ok(maxDiff > 0.05, `${ame} ch${ch} : rampe et fixe identiques (maxDiff=${maxDiff})`);
    }

    const fDebutR = picBande(bRampe.canaux[0], 0.05, 0.30, bande[0], bande[1]);
    const fFinR = picBande(bRampe.canaux[0], 0.70, 0.95, bande[0], bande[1]);
    const ratioR = fFinR / fDebutR;
    assert.ok(
      ratioR > 1.38,
      `${ame} rampe 220→440Hz ne monte pas assez : fDebut=${fDebutR.toFixed(1)}Hz, fFin=${fFinR.toFixed(1)}Hz, ratio=${ratioR.toFixed(3)}`
    );

    const fDebutF = picBande(bFixe.canaux[0], 0.05, 0.30, bande[0], bande[1]);
    const fFinF = picBande(bFixe.canaux[0], 0.70, 0.95, bande[0], bande[1]);
    const ratioF = fFinF / fDebutF;
    assert.ok(
      Math.abs(ratioF - 1) < 0.04,
      `${ame} fixe 220Hz instable : fDebut=${fDebutF.toFixed(1)}Hz, fFin=${fFinF.toFixed(1)}Hz, ratio=${ratioF.toFixed(3)}`
    );
  }
});

test('contre-test #16 (R4-1) : un accord écrit à 0 s avec déviation négative démarre toutes ses notes non retardées à 0 s (et conserve ses écarts à 1 s)', () => {
  const enregistrerDeparts = (src) => {
    const comp = compiler(src);
    assert.equal(comp.ok, true);
    const evt = comp.evenements[0];
    const departs = [];
    const creerParam = () => ({
      value: 1,
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
      cancelScheduledValues() {},
    });
    const creerNoeud = (type) => ({
      _type: type,
      gain: creerParam(),
      pan: creerParam(),
      frequency: creerParam(),
      Q: creerParam(),
      detune: creerParam(),
      playbackRate: creerParam(),
      threshold: creerParam(),
      knee: creerParam(),
      ratio: creerParam(),
      attack: creerParam(),
      release: creerParam(),
      connect(d) { return d; },
      disconnect() {},
      start(quand = 0) { if (type === 'bufsrc') departs.push(quand); },
      stop() {},
    });
    const fakeCtx = {
      sampleRate: 24000,
      currentTime: 0,
      destination: creerNoeud('dest'),
      createGain: () => creerNoeud('gain'),
      createBiquadFilter: () => creerNoeud('biquad'),
      createDynamicsCompressor: () => creerNoeud('comp'),
      createStereoPanner: () => creerNoeud('panner'),
      createConvolver: () => creerNoeud('convolver'),
      createBufferSource: () => creerNoeud('bufsrc'),
      createOscillator: () => creerNoeud('osc'),
      createBuffer: (ch, len, sr) => {
        const data = Array.from({ length: ch }, () => new Float32Array(len));
        return {
          numberOfChannels: ch,
          length: len,
          sampleRate: sr,
          duration: len / sr,
          getChannelData: (c) => data[c],
          copyToChannel: (s, c) => data[c].set(s.subarray(0, len)),
        };
      },
    };
    const moteur = new MoteurSon(fakeCtx, { espace: 'sec' });
    moteur.jouer(evt, evt.t);
    moteur.couperTout();
    return { evt, departs };
  };

  // Accord écrit à 0 s (graine 1, clinamen 0.6) : notes[0].dt ≈ -0.015593, notes[1].dt = 0, notes[2].dt = 0
  const r0 = enregistrerDeparts('durée 2s\ngraine 1\nespace sec\nclinamen 0.6\nà 0s spectre do4 mi4 sol4 durée 0.5s');
  assert.equal(r0.evt.t, 0);
  assert.ok(r0.evt.notes[0].dt < -0.015, `dt[0] attendu < -0.015, obtenu ${r0.evt.notes[0].dt}`);
  assert.equal(r0.evt.notes[1].dt, 0);
  assert.equal(r0.evt.notes[2].dt, 0);
  assert.deepEqual(r0.departs, [0, 0, 0], `Accord à 0 s arpégé à tort : ${JSON.stringify(r0.departs)}`);

  // Témoin à 1 s : les déviations qui tiennent dans la partition sont conservées
  const r1 = enregistrerDeparts('durée 3s\ngraine 1\nespace sec\nclinamen 0.6\nà 1s spectre do4 mi4 sol4 durée 0.5s');
  assert.equal(r1.departs.length, 3);
  assert.ok(Math.abs(r1.departs[0] - (1 + r1.evt.notes[0].dt)) < 1e-9);
  assert.ok(Math.abs(r1.departs[1] - 1) < 1e-9);
  assert.ok(Math.abs(r1.departs[2] - 1) < 1e-9);

  // Même garantie sur un accord de cloche à 0 s
  const rCloche = enregistrerDeparts('durée 2s\ngraine 1\nespace sec\nclinamen 0.6\nà 0s cloche do4 mi4 sol4 durée 0.5s');
  assert.deepEqual(rCloche.departs, [0, 0, 0], `Accord cloche à 0 s arpégé : ${JSON.stringify(rCloche.departs)}`);
});

test('contre-test #17 (R4-2) : glissando de cloche grave 32Hz→80Hz et 80Hz→32Hz traverse 20 Hz sans discontinuité à 48 kHz', () => {
  const sr = 48000;
  const maxDiffFenetre = (ch, iDeb, iFin) => {
    let m = 0;
    const a = Math.max(1, iDeb);
    const b = Math.min(ch.length - 1, iFin);
    for (let i = a; i <= b; i++) {
      const d = Math.abs(ch[i] - ch[i - 1]);
      if (d > m) m = d;
    }
    return m;
  };

  for (const [rampe, iSeuil] of [
    ['32Hz→80Hz', 16000],
    ['80Hz→32Hz', 80000],
  ]) {
    const src = `durée 3s\nespace sec\nclinamen 0\nà 0s chimère corps porte âme cloche fondamentale ${rampe} durée 2s hybridation 1`;
    const evt = compiler(src).evenements[0];
    const buf = preparerTamponSpectral(evt, evt.params.fondamentale, sr, new Map());
    for (let c = 0; c < 2; c++) {
      const ch = buf.canaux[c];
      const maxSeuil = maxDiffFenetre(ch, iSeuil - 32, iSeuil + 32);
      const maxAvant = maxDiffFenetre(ch, iSeuil - 80, iSeuil - 33);
      const maxApres = maxDiffFenetre(ch, iSeuil + 33, iSeuil + 80);
      const maxVoisin = Math.max(maxAvant, maxApres);
      assert.ok(
        maxSeuil < 0.01 && maxSeuil <= maxVoisin * 1.35,
        `${rampe} ch${c} clic autour de ${iSeuil} : maxSeuil=${maxSeuil.toFixed(6)} vs voisins=${maxVoisin.toFixed(6)}`
      );
      // Vérifier l'absence de saut anormal sur l'ensemble du glissando (hors transitoire initial de maillet 0..12 ms)
      const maxGlobal = maxDiffFenetre(ch, Math.floor(0.012 * sr), ch.length - 64);
      assert.ok(maxGlobal < 0.03, `${rampe} ch${c} saut anormal global=${maxGlobal.toFixed(6)}`);
    }
  }
});

test('verre do0 : les modes audibles gardent la hauteur écrite', () => {
  const sr = 16000;
  const evt = compiler('clinamen 0\nà 0s verre do0').evenements[0];
  const note = evt.notes[0];
  const tampon = preparerModalNote(evt.organe, note, 1, evt.params, sr, new Map());
  const pics = picsSpectraux(tampon.canaux[0], sr);
  assert.ok(pics.some(({ f }) => Math.abs(f - note.hz * 2.32) < 1));
  assert.ok(!pics.some(({ f }) => Math.abs(f - 20 * 2.32) < 1));
});

test('étirement : le son atteint la borne 2.5 de la partition', () => {
  const sr = 16000;
  function rendre(alpha, spirale = 0) {
    const evt = compiler(`clinamen 0\nà 0s spectre fondamentale 110Hz durée 2s partiels 2 étirement ${alpha} spirale ${spirale}`).evenements[0];
    return preparerTamponSpectral(evt, evt.params.fondamentale, sr, new Map()).canaux[0];
  }
  for (const alpha of [2.4, 2.5]) {
    const pics = picsSpectraux(rendre(alpha), sr);
    assert.ok(pics.some(({ f }) => Math.abs(f - 110 * 2 ** alpha) < 2), `second partiel manquant à α = ${alpha}`);
  }
  const spiraleMax = rendre(2.5, 0.3);
  assert.ok(!rendre(2.4, 0.3).every((v, i) => v === spiraleMax[i]));
});
