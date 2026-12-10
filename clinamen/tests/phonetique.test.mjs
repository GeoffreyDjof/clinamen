import test from 'node:test';
import assert from 'node:assert/strict';
import { phonetiser } from '../src/langue/phonetique.js';

test('phonétique : « eau »', () => {
  const s = phonetiser('eau');
  assert.equal(s.length, 1);
  assert.equal(s[0].voyelle, 'o');
  assert.deepEqual(s[0].consonnes, []);
});

test('phonétique : « on tombait »', () => {
  const s = phonetiser('on tombait');
  assert.equal(s.length, 3);
  assert.equal(s[0].voyelle, 'on');
  assert.equal(s[1].voyelle, 'on');
  assert.deepEqual(s[1].consonnes, ['t']);
  assert.equal(s[2].voyelle, 'è');
  assert.deepEqual(s[2].consonnes, ['b']);
  assert.deepEqual(s[2].coda, []); // t final muet
});

test('phonétique : « que je t’aime »', () => {
  const s = phonetiser("que je t'aime");
  // que (k+e), je (j+e), t'ai (t+è), me (m+e, dernier vocable du vers chanté)
  assert.equal(s.length, 4);
  assert.deepEqual(s[0].consonnes, ['k']);
  assert.equal(s[0].voyelle, 'e');
  assert.deepEqual(s[1].consonnes, ['j']);
  assert.equal(s[1].voyelle, 'e');
  assert.deepEqual(s[2].consonnes, ['t']);
  assert.equal(s[2].voyelle, 'è');
  assert.deepEqual(s[3].consonnes, ['m']);
  assert.equal(s[3].voyelle, 'e');
});

test('phonétique : e muet ignoré en milieu de vers, gardé en fin', () => {
  const s = phonetiser('que la matière chante');
  // que(e), la(a), ma(a), tiè(è + r), chan(an), te(t+e)
  const voyelles = s.map((x) => x.voyelle);
  assert.equal(voyelles[0], 'e');
  assert.equal(voyelles[1], 'a');
  assert.equal(voyelles[voyelles.length - 1], 'e');
});
