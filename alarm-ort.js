// Ort für den Regen-Alarm – bewusst ohne DOM, damit er sich automatisiert prüfen lässt (tests/alarm-ort.test.mjs).
//
// Regel: Der Alarm hängt immer am letzten GPS-Standort (gpsLoc). Was gerade auf „Jetzt“ angezeigt wird
// (Favorit, zuletzt verwendeter oder gesuchter Ort), spielt keine Rolle.
// Nur wenn es noch nie einen GPS-Standort gab, gilt der in den Einstellungen gewählte Ort (homeLoc).
// Der angezeigte Ort (loc) zählt ausschließlich, wenn er selbst die GPS-Position ist.
//
// Zurück kommt nur, was an den Push-Server geht: auf 0,01° gerundete Koordinaten und der Name,
// nie die genaue Position (exact).

const round2 = (v) => Math.round(v * 100) / 100;
const valid = (l) => !!l && Number.isFinite(+l.lat) && Number.isFinite(+l.lon);
const out = (l) => ({ lat: round2(+l.lat), lon: round2(+l.lon), name: l.name || 'Mein Standort' });

/**
 * @param {{gpsLoc?: object|null, homeLoc?: object|null, loc?: object|null}} s  Stand aus dem Gerätespeicher
 * @returns {{lat:number, lon:number, name:string}|null}
 */
export function alarmLocFrom({ gpsLoc = null, homeLoc = null, loc = null } = {}) {
  if (valid(gpsLoc)) return out(gpsLoc);
  if (valid(loc) && loc.gps) return out(loc);
  if (valid(homeLoc)) return out(homeLoc);
  return null;
}
