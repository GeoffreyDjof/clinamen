import test from 'node:test';
import assert from 'node:assert/strict';
import { parserNote, midiVersHz, gammeMode, accordDegre } from '../src/solfege.js';

test('solfège : notes de référence et fréquences', () => {
  const la4 = parserNote('la4');
  assert.ok(la4);
  assert.equal(la4.midi, 69);
  assert.ok(Math.abs(la4.hz - 440) < 1e-6);

  const do4 = parserNote('do4');
  assert.equal(do4.midi, 60);
  assert.ok(Math.abs(do4.hz - 261.625565) < 1e-3);

  const re4 = parserNote('ré4');
  assert.equal(re4.midi, 62);
  assert.ok(Math.abs(re4.hz - 293.664768) < 1e-2);

  // Sans accent et sans octave (défaut 4)
  const reDef = parserNote('re');
  assert.equal(reDef.midi, 62);
  assert.equal(reDef.octave, 4);
});

test('solfège : altérations et cents', () => {
  const fad3 = parserNote('fa#3');
  assert.equal(fad3.midi, 54);
  assert.ok(Math.abs(fad3.hz - midiVersHz(54)) < 1e-6);

  const sib2 = parserNote('sib2');
  assert.equal(sib2.midi, 46);
  assert.ok(Math.abs(sib2.hz - 116.5409) < 1e-2);

  const sib2Unicode = parserNote('si♭2');
  assert.equal(sib2Unicode.midi, 46);

  const deviee = parserNote('ré4+15c');
  assert.equal(deviee.midi, 62);
  assert.equal(deviee.cents, 15);
  assert.ok(Math.abs(deviee.hz - 293.664768 * Math.pow(2, 15 / 1200)) < 1e-3);

  const moins = parserNote('la4-50c');
  assert.ok(Math.abs(moins.hz - 440 * Math.pow(2, -50 / 1200)) < 1e-4);
});

test('solfège : note invalide retourne null', () => {
  assert.equal(parserNote('rê4'), null);
  assert.equal(parserNote('ut4'), null);
  assert.equal(parserNote('sol##4'), null);
  assert.equal(parserNote(''), null);
});

test('solfège : modes et accords de degré', () => {
  const gamme = gammeMode(2, 'dorien', 62, 74); // ré4 à ré5
  assert.deepEqual(gamme, [62, 64, 65, 67, 69, 71, 72, 74]);

  const deg1 = accordDegre(2, 'dorien', 1, 3);
  assert.deepEqual(deg1, [50, 53, 57, 62]); // ré3 fa3 la3 ré4
});
