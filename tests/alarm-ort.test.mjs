// Prüft: Der Regen-Alarm nutzt immer die GPS-Position, nie den angezeigten Favoriten.
// Aufruf: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { alarmLocFrom } from '../alarm-ort.js';

const gps = { lat: 48.1351, lon: 11.582, exact: { lat: 48.13512, lon: 11.58201 }, name: 'München', gps: true };
const fav = { lat: 53.55, lon: 9.99, name: 'Hamburg', gps: false };
const home = { lat: 50.94, lon: 6.96, name: 'Köln' };

// --- 1. Regel als reine Funktion ---------------------------------------------------------------
test('GPS-Standort bekannt, Favorit angezeigt → Alarm am GPS-Standort', () => {
  assert.deepEqual(alarmLocFrom({ gpsLoc: gps, homeLoc: home, loc: fav }), { lat: 48.14, lon: 11.58, name: 'München' });
});

test('App-Neustart: nur der Gerätespeicher zählt, angezeigter Favorit egal', () => {
  // Nach dem Neustart ist S.loc der zuletzt angesehene Ort (hier: Favorit) – gpsLoc liegt im Speicher.
  const stored = JSON.parse(JSON.stringify({ gpsLoc: gps, homeLoc: home, loc: fav }));
  assert.equal(alarmLocFrom(stored).name, 'München');
});

test('Hintergrund-Aktualisierung des GPS-Standorts verschiebt den Alarm mit, nicht zum Favoriten', () => {
  const moved = { lat: 48.37, lon: 10.9, name: 'Augsburg', gps: true };
  assert.equal(alarmLocFrom({ gpsLoc: moved, homeLoc: home, loc: fav }).name, 'Augsburg');
});

test('Angezeigter GPS-Ort zählt, wenn gpsLoc (noch) fehlt', () => {
  assert.equal(alarmLocFrom({ gpsLoc: null, homeLoc: home, loc: gps }).name, 'München');
});

test('Nie GPS gehabt → gewählter Ort aus den Einstellungen', () => {
  assert.equal(alarmLocFrom({ gpsLoc: null, homeLoc: home, loc: fav }).name, 'Köln');
});

test('Nie GPS, kein gewählter Ort, nur Favorit angezeigt → kein Alarm-Ort (statt Favorit)', () => {
  assert.equal(alarmLocFrom({ gpsLoc: null, homeLoc: null, loc: fav }), null);
});

test('An den Push-Server geht nur der gerundete Ort, nie die genaue Position', () => {
  const r = alarmLocFrom({ gpsLoc: gps });
  assert.deepEqual(Object.keys(r).sort(), ['lat', 'lon', 'name']);
  assert.equal(r.lat, 48.14);
});

test('Kaputte Speicherwerte werden übergangen', () => {
  assert.equal(alarmLocFrom({ gpsLoc: { lat: 'x', lon: null }, homeLoc: home }).name, 'Köln');
  assert.equal(alarmLocFrom(), null);
});

// --- 2. Verdrahtung in app.js -------------------------------------------------------------------
const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
/** Rumpf einer Funktion `function name(` bzw. `async function name(` bis zur passenden schließenden Klammer. */
function body(name) {
  const m = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`).exec(src);
  assert.ok(m, `Funktion ${name} nicht gefunden`);
  let i = src.indexOf('{', src.indexOf(')', m.index)), depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(i, j + 1);
  }
  throw new Error(`Ende von ${name} nicht gefunden`);
}

test('alarmLoc() nutzt die geprüfte Regel', () => {
  assert.match(body('alarmLoc'), /alarmLocFrom\(/);
});

test('pushSync meldet ausschließlich alarmLoc() an den Push-Server, nie S.loc', () => {
  const b = body('pushSync');
  assert.match(b, /=\s*alarmLoc\(\)/);
  assert.doesNotMatch(b, /S\.loc/);
  assert.equal(src.match(/pushPost\('\/subscribe'/g).length, 1, '/subscribe nur aus pushSync');
  assert.match(b, /pushPost\('\/subscribe'/);
});

test('Lokale Mitteilung (ohne Push-Server) nur, wenn der angezeigte Ort der Alarm-Ort ist', () => {
  assert.match(body('checkAlert'), /placeKey\(al\)\s*!==\s*placeKey\(S\.loc\)/);
});

test('Favorit/Suchort wählen oder hinblättern schreibt nie den GPS-Standort', () => {
  for (const f of ['choosePlace', 'goPage', 'setLoc', 'toggleFav', 'rememberPlace']) {
    assert.doesNotMatch(body(f), /store\.set\('gpsLoc'/, `${f} darf gpsLoc nicht setzen`);
  }
});

test('gpsLoc wird nur aus echten GPS-Positionen geschrieben', () => {
  const writers = ['locate', 'refreshGpsQuietly', 'init'];
  const all = [...src.matchAll(/store\.set\('gpsLoc'/g)].length;
  const inWriters = writers.reduce((n, f) => n + (body(f).match(/store\.set\('gpsLoc'/g) || []).length, 0);
  assert.equal(all, inWriters, `gpsLoc darf nur in ${writers.join(', ')} gesetzt werden`);
  // init: Übernahme nur, wenn der gespeicherte Ort selbst GPS ist
  assert.match(body('init'), /if \(S\.loc\?\.gps && !store\.get\('gpsLoc', null\)\) store\.set\('gpsLoc'/);
});

test('Service Worker cacht alarm-ort.js, Versionen passen zusammen', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(sw, /'alarm-ort\.js'/);
  const v = +src.match(/const APP_VERSION = (\d+)/)[1];
  assert.match(sw, new RegExp(`regenzeit-v${v}'`));
});
