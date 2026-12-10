// Sprüche für die Zeile über der Ansage auf dem Jetzt-Bildschirm.
// Ausgewählt nach Wetterlage (inkl. Intensität), Niederschlagsart, Tageszeit und Temperatur.
//
// Tageszeiten (Ortszeit des Geräts):
//   morgen  05–10 Uhr · tag  10–17 Uhr · abend  17–22 Uhr · nacht  22–05 Uhr
// Felder je Spruch (alle optional außer t):
//   t     Text
//   z     erlaubte Tageszeiten
//   minT  nur ab dieser Temperatur (°C) · maxT nur bis zu dieser Temperatur
//   p     nur bei dieser Niederschlagsart: 'rain' | 'sleet' | 'snow' (ohne Angabe: jede Art)
//   lang  behauptet „länger trocken“ – entfällt, wenn laut Vorhersage später am Tag Regen/Schnee wahrscheinlich ist
//   nass  true: nur kurz nach Niederschlag (Pause zwischen zwei Schauern) · false: nur, wenn es vorher trocken war
// Jede Kategorie hat mindestens einen Spruch ohne Einschränkung als Rückfallebene.

import { PLATT } from './sprueche-platt.js';
import { BAIRISCH } from './sprueche-bairisch.js';
import { WIENERISCH } from './sprueche-wienerisch.js';
import { SCHWYZERDEUTSCH } from './sprueche-schwyzerdeutsch.js';

// Mundarten: Schlüssel = Wert der Einstellung „Mundart“. Hochdeutsch ('') ist immer die Rückfallebene.
const MUNDARTEN = { platt: PLATT, bairisch: BAIRISCH, wienerisch: WIENERISCH, schwyzerdeutsch: SCHWYZERDEUTSCH };

const M = ['morgen'];
const T = ['tag'];
const A = ['abend'];
const N = ['nacht'];
const MT = ['morgen', 'tag'];
const TA = ['tag', 'abend'];
const AN = ['abend', 'nacht'];
const MTA = ['morgen', 'tag', 'abend'];
const R = ['rain'];
const RS = ['rain', 'sleet'];
const SN = ['snow'];
const SL = ['sleet'];

export const SPRUECHE = {
  // --- Kein Niederschlag (nächste 2 Std) ----------------------------------------
  dry: [
    { t: 'Schirm bleibt zu.' },
    { t: 'Petrus macht Pause.' },
    { t: 'Schirm hat heute frei.', lang: true, nass: false },
    { t: 'Kein Regen mehr in Sicht.', lang: true },
    { t: 'Raus mit dir.', z: MT, minT: 3 },
    { t: 'Wäsche kann raus.', z: MT, minT: 8, lang: true, nass: false },
    { t: 'Heute mal mit dem Rad.', z: M, minT: 3, lang: true },
    { t: 'Ab ins Büro – ohne Regen.', z: M },
    { t: 'Kaffee auf dem Balkon.', z: M, minT: 14 },
    { t: 'Mittagspause an der frischen Luft.', z: T, minT: 6 },
    { t: 'Runde um den Block? Nur zu.', z: TA, minT: 0 },
    { t: 'Auto waschen lohnt sich.', z: T, minT: 5, lang: true, nass: false },
    { t: 'Feierabend-Spaziergang.', z: A, minT: 0 },
    { t: 'Grill an.', z: A, minT: 16, lang: true },
    { t: 'Feierabendbier draußen.', z: A, minT: 16 },
    { t: 'Gassi ohne Handtuch danach.', z: AN },
    { t: 'Heimweg ohne Regen.', z: AN },
    { t: 'Fenster kann offen bleiben.', z: N, minT: 10, lang: true },
    { t: 'Schlaf gut – der Regen schläft auch.', z: N, lang: true },
    // gerade erst Regen oder Schnee gehabt
    { t: 'Durchgezogen.', nass: true },
    { t: 'Pfützen-Slalom.', nass: true, minT: 1 },
    { t: 'Erst mal Pause da oben.', nass: true },
    // Winter
    { t: 'Kalt, aber trocken.', maxT: 3 },
    { t: 'Mütze nicht vergessen.', z: MTA, maxT: 3 },
    { t: 'Handschuhwetter.', z: MTA, maxT: 1 },
    { t: 'Scheiben kratzen einplanen.', z: M, maxT: 0 },
    { t: 'Auf Glätte achten.', z: MTA, maxT: 0, nass: true },
    { t: 'Heizung an, Füße hoch.', z: AN, maxT: 5 },
    { t: 'Frostige Nacht – dick zudecken.', z: N, maxT: 0 },
    { t: 'Morgen früh: Scheiben kratzen.', z: N, maxT: 0 },
  ],

  // --- Niederschlag kommt in ≤ 10 Min ------------------------------------------
  comingSoon: [
    { t: 'Beeil dich.' },
    { t: 'Jetzt oder nie.' },
    { t: 'Countdown läuft.' },
    { t: 'Lauf, Forrest.', z: MT, minT: 5 },
    { t: 'Fenster zu!', nass: false },
    { t: 'Rad stehen lassen.', z: M },
    { t: 'Sprint zur Haltestelle.', z: MT, minT: 1 },
    { t: 'Wäsche rein – sofort!', z: MTA, nass: false, minT: 3 },
    { t: 'Kaffee lieber drinnen.', z: MT },
    { t: 'Gartenstühle rein.', z: TA, nass: false, minT: 8 },
    { t: 'Grillgut retten!', z: A, minT: 14 },
    { t: 'Hund schnell raus – oder gar nicht.', z: AN },
    { t: 'Taxi statt Fußweg.', z: N },
    { t: 'Dachfenster checken.', z: N, nass: false },
    { t: 'Nur eine kurze Pause.', nass: true },
    { t: 'Gleich geht’s weiter.', nass: true },
    { t: 'Gleich schneit’s.', p: SN },
    { t: 'Gleich wird’s weiß.', p: SN, nass: false },
    { t: 'Gleich wird’s matschig.', p: SL },
  ],

  // --- Niederschlag kommt in > 10 Min ------------------------------------------
  comingLater: [
    { t: 'Kein Stress. Noch.' },
    { t: 'Schirm schon mal einpacken.', z: MTA, p: RS },
    { t: 'Noch Zeit für einen Kaffee.', z: MT },
    { t: 'Brötchen holen geht noch.', z: M },
    { t: 'Erst Kaffee, dann Schirm.', z: M, p: RS },
    { t: 'Mittagspause jetzt – nicht später.', z: T },
    { t: 'Einkauf jetzt erledigen.', z: TA },
    { t: 'Wäsche reinholen nicht vergessen.', z: TA, nass: false, minT: 3 },
    { t: 'Gassi jetzt, nicht später.', z: A },
    { t: 'Heimweg lieber jetzt antreten.', z: AN },
    { t: 'Fenster vor dem Schlafen zu.', z: N, nass: false },
    { t: 'Trocken ins Bett – geht noch.', z: N },
    { t: 'Kurze Pause – nutzen!', z: MTA, nass: true },
    { t: 'Zwischen zwei Schauern.', nass: true, p: RS },
    { t: 'Schnee im Anmarsch.', p: SN },
    { t: 'Winterschuhe raussuchen.', z: MTA, p: SN },
    { t: 'Morgen früh mehr Zeit einplanen.', z: AN, p: SN },
  ],

  // --- Starker/heftiger Niederschlag im Anmarsch --------------------------------
  heavyComing: [
    { t: 'Drinnen bleiben. Ernsthaft.' },
    { t: 'Termine draußen verschieben.', z: MT },
    { t: 'Heute Homeoffice?', z: M },
    { t: 'Ab nach Hause – jetzt.', z: AN },
    { t: 'Schirm reicht nicht.', p: RS },
    { t: 'Auto unter Bäumen? Umparken.', p: RS },
    { t: 'Kellerfenster zu.', p: R },
    { t: 'Balkon abräumen.', z: TA, p: RS, minT: 5 },
    { t: 'Viel Schnee im Anmarsch.', p: SN },
    { t: 'Nur fahren, wenn’s sein muss.', p: SN },
  ],

  // --- Es regnet/schneit: leicht ------------------------------------------------
  light: [
    { t: 'Halb so wild.' },
    { t: 'Nur Niesel. Stell dich nicht so an.', p: R },
    { t: 'Kapuze reicht.', p: RS },
    { t: 'Frisur in Gefahr.', z: MTA, p: RS },
    { t: 'Gut für die Haut, sagt man.', z: MT, p: R, minT: 8 },
    { t: 'Pendler-Niesel. Kapuze auf.', z: M, p: R },
    { t: 'Kurz warten, dann geht’s.', z: T },
    { t: 'Gemütlicher Abend drinnen.', z: A },
    { t: 'Leises Prasseln zum Einschlafen.', z: N, p: R },
    { t: 'Ein paar Flocken – mehr nicht.', p: SN },
    { t: 'Puderzucker-Wetter.', p: SN },
    { t: 'Kalte Nasenspitze garantiert.', z: MTA, p: SN },
    { t: 'Leiser Schnee zum Einschlafen.', z: N, p: SN },
    { t: 'Nasskalt. Kapuze auf.', p: SL },
  ],

  // --- Es regnet/schneit: mäßig -------------------------------------------------
  moderate: [
    { t: 'Lieber drinnen.' },
    { t: 'Kapuze auf.', p: RS },
    { t: 'Schirm raus.', p: R },
    { t: 'Das wird nass.', p: RS },
    { t: 'Gummistiefel-Wetter.', z: MTA, p: RS },
    { t: 'Bahn statt Rad.', z: M },
    { t: 'Ersatzsocken fürs Büro.', z: M, p: RS },
    { t: 'Mittagessen am Schreibtisch.', z: T },
    { t: 'Museumswetter.', z: T },
    { t: 'Lieferdienst statt Ausgehen.', z: A },
    { t: 'Film an, Licht aus.', z: AN },
    { t: 'Tee und Decke.', z: AN },
    { t: 'Mütze auf.', p: SN },
    { t: 'Winterschuhe an.', z: MTA, p: SN },
    { t: 'Schneeflocken-Kino am Fenster.', p: SN },
    { t: 'Kakao-Wetter.', z: TA, p: SN },
    { t: 'Schneematsch-Wetter.', p: SL },
  ],

  // --- Es regnet/schneit: stark / heftig ----------------------------------------
  heavy: [
    { t: 'Drinnen bleiben. Ernsthaft.' },
    { t: 'Jetzt bloß nicht losfahren.', z: MTA },
    { t: 'Homeoffice, wenn’s geht.', z: M },
    { t: 'Sofa. Jetzt.', z: AN },
    { t: 'Gut, dass du im Bett liegst.', z: N },
    { t: 'Schirm reicht nicht.', p: RS },
    { t: 'Land unter.', p: R },
    { t: 'Unterführungen meiden.', p: R },
    { t: 'Kellerfenster zu?', z: AN, p: R },
    { t: 'Schneeschieber bereitstellen.', p: SN },
    { t: 'Nur fahren, wenn’s sein muss.', p: SN },
  ],
  extreme: [
    { t: 'Ab ins Trockene – sofort.' },
    { t: 'Kein Wetter für draußen.' },
    { t: 'Fahrt verschieben.', z: MTA },
    { t: 'Nicht unter Bäume stellen.' },
    { t: 'Keller und Dachrinne im Blick behalten.', p: R },
  ],

  // --- Anhaltend (kein Ende in Sicht) -------------------------------------------
  long: [
    { t: 'Richtet sich häuslich ein.' },
    { t: 'Couch-Wetter.', z: TA },
    { t: 'Das wird heute nix mehr.', z: TA },
    { t: 'Couch, Decke, Serie.', z: A },
    { t: 'Schirm für den ganzen Tag.', z: M, p: RS },
    { t: 'Heute wird’s ein Indoor-Tag.', z: M },
    { t: 'Hallenbad statt Freibad.', z: T, p: R, minT: 10 },
    { t: 'Morgen früh: Schirm nicht vergessen.', z: N, p: RS },
    { t: 'Regen zum Einschlafen.', z: N, p: R },
    { t: 'Winterwunderland im Anmarsch.', z: MTA, p: SN },
    { t: 'Schneemann-Wetter.', z: MT, p: SN },
    { t: 'Morgen früh: mehr Zeit einplanen.', z: AN, p: SN },
    { t: 'Grau, nass, kalt. Drinnen ist schöner.', p: SL },
  ],
};

// Überschriften über der großen Uhrzeit. Bei „kein Regen“ bewusst ohne das Wort „trocken“:
// Das Radar sieht nur Niederschlag ab 0,1 mm/h – feiner Niesel oder hohe Luftfeuchte
// können es draußen trotzdem feucht machen.
export const UEBERSCHRIFTEN = {
  dry: [
    'Kein Regen bis mindestens',
    'Niederschlagsfrei bis mindestens',
    'Keine Tropfen bis mindestens',
  ],
};

/** Überschrift zur Lage; wechselt wie die Sprüche höchstens stündlich. */
export function ueberschrift(kategorie, date = new Date()) {
  const liste = UEBERSCHRIFTEN[kategorie] || [];
  if (!liste.length) return '';
  return liste[Math.floor(date.getTime() / 3.6e6) % liste.length];
}

export function tageszeit(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 10) return 'morgen';
  if (h >= 10 && h < 17) return 'tag';
  if (h >= 17 && h < 22) return 'abend';
  return 'nacht';
}

// Sprüche einer Liste, die zur Lage passen.
function passende(liste, { z, temp, art, spaeter, nass }) {
  const hasT = typeof temp === 'number';
  return liste.filter((s) =>
    (!s.z || s.z.includes(z))
    && (s.minT == null || (hasT && temp >= s.minT))
    && (s.maxT == null || (hasT && temp <= s.maxT))
    && (!s.p || s.p.includes(art))
    && !(s.lang && spaeter)
    && (s.nass == null || s.nass === nass));
}

/**
 * Liefert einen passenden Spruch. Wechselt höchstens stündlich (kein Flackern beim 30-Sek-Refresh).
 * @param {string} kategorie Schlüssel aus SPRUECHE
 * @param {{ date?: Date, temp?: number|null, art?: string, spaeter?: boolean, nass?: boolean, mundart?: string }} ctx
 *   art: 'rain' | 'sleet' | 'snow' · spaeter: Niederschlag später am Tag wahrscheinlich · nass: gerade Niederschlag gehabt
 *   mundart: '' (Hochdeutsch) | 'platt' | 'bairisch' | 'wienerisch' | 'schwyzerdeutsch' – passt kein Spruch der Mundart, kommt der hochdeutsche
 */
export function spruch(kategorie, { date = new Date(), temp = null, art = 'rain', spaeter = false, nass = false, mundart = '' } = {}) {
  const lage = { z: tageszeit(date), temp, art, spaeter, nass };
  const stunde = Math.floor(date.getTime() / 3.6e6);
  const dialekt = passende(MUNDARTEN[mundart]?.[kategorie] || [], lage);
  if (dialekt.length) return dialekt[stunde % dialekt.length].t;
  const liste = SPRUECHE[kategorie] || [];
  const passt = passende(liste, lage);
  const pool = passt.length ? passt : liste.filter((s) => !s.z && s.minT == null && s.maxT == null && !s.p && !s.lang && s.nass == null);
  if (!pool.length) return '';
  return pool[stunde % pool.length].t;
}
