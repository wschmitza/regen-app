// Prüft: Der Flamingo kommt nur ab und zu. Aufruf: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comesNow } from '../flamingo.js';

test('Allererstes Öffnen: Er stellt sich vor', () => assert.equal(comesNow(null, () => 0.99), true));
test('Nie zweimal direkt hintereinander', () => assert.equal(comesNow(0, () => 0), false));
test('Spätestens beim fünften Öffnen ist er wieder da', () => assert.equal(comesNow(4, () => 0.99), true));
test('Im Schnitt etwa jedes dritte Öffnen', () => {
  let misses = 0, n = 0, seed = 1;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 30000; i++) { if (comesNow(misses, random)) { n++; misses = 0; } else misses++; }
  assert.ok(30000 / n > 2.6 && 30000 / n < 3.2, `alle ${(30000 / n).toFixed(2)} Mal`);
});
