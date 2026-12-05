// Wettersymbol für die Kopfzeile („Hannover · ☀ 7°“): Linienstil wie Zahnrad und Tab-Symbole, einfarbig.
// Wetterlage aus Bright Sky (Feld `icon` von current_weather). Nachts: Mondphase und Mondhöhe werden
// astronomisch auf dem Gerät berechnet (Formeln nach Meeus, vereinfacht wie in SunCalc) – kein weiterer Dienst.

const RAD = Math.PI / 180;
const SYNODIC = 29.530588853;                     // Tage von Neumond zu Neumond
const NEW_MOON_EPOCH = Date.UTC(2000, 0, 6, 18, 14); // bekannter Neumond

/** Mondphase 0…1 (0 = Neumond, 0,5 = Vollmond) */
export function moonPhase(date = new Date()) {
  const days = (date - NEW_MOON_EPOCH) / 86400000;
  return (((days % SYNODIC) + SYNODIC) % SYNODIC) / SYNODIC;
}
const illumination = (p) => (1 - Math.cos(2 * Math.PI * p)) / 2;

/** Höhe des Mondes über dem Horizont in Grad (Genauigkeit ~1°, reicht für „steht er am Himmel?“) */
export function moonAltitude(date, lat, lon) {
  const d = date / 86400000 - 0.5 + 2440588 - 2451545;   // Tage seit J2000
  const e = RAD * 23.4397;                                 // Schiefe der Ekliptik
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M);                 // ekliptikale Länge
  const b = RAD * 5.128 * Math.sin(F);                     // ekliptikale Breite
  const ra = Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
  const dec = Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
  const H = RAD * (280.16 + 360.9856235 * d) + RAD * lon - ra;   // Stundenwinkel
  const phi = RAD * lat;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) / RAD;
}

// --- Zeichnungen (viewBox 0 0 24 24) ---------------------------------------
const CLOUD = 'M7.2 19.5h10.3a4.1 4.1 0 0 0 .5-8.2 5.6 5.6 0 0 0-10.8-1A4.7 4.7 0 0 0 7.2 19.5Z';
const CLOUD_HIGH = 'M7.2 15h10.3a3.9 3.9 0 0 0 .5-7.8 5.4 5.4 0 0 0-10.4-1A4.4 4.4 0 0 0 7.2 15Z'; // für Regen/Schnee
const rays = (cx, cy, r1, r2, n = 8, from = 0) => Array.from({ length: n }, (_, i) => {
  const a = (from + (i * 360) / n) * RAD;
  return `M${(cx + r1 * Math.sin(a)).toFixed(2)} ${(cy - r1 * Math.cos(a)).toFixed(2)}L${(cx + r2 * Math.sin(a)).toFixed(2)} ${(cy - r2 * Math.cos(a)).toFixed(2)}`;
}).join('');

const sun = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/><path d="${rays(cx, cy, r + 2.2, r + 4.2)}"/>`;

/** Mond mit echter Phase: zarter Umriss, beleuchteter Teil gefüllt (Nordhalbkugel: zunehmend rechts hell) */
function moon(cx, cy, r, p) {
  const k = Math.cos(2 * Math.PI * p);
  const rx = Math.abs(k) * r;
  const top = `${cx} ${cy - r}`, bottom = `${cx} ${cy + r}`;
  const waxing = p < 0.5;
  const limb = `A${r} ${r} 0 0 ${waxing ? 1 : 0} ${bottom}`;
  const term = `A${rx.toFixed(2)} ${r} 0 0 ${waxing ? (k > 0 ? 0 : 1) : (k > 0 ? 1 : 0)} ${top}`;
  const lit = illumination(p) < 0.03 ? '' : `<path class="lit" d="M${top}${limb}${term}Z"/>`;
  return `<circle class="ghost" cx="${cx}" cy="${cy}" r="${r}"/>${lit}`;
}
/** Funkelstern mit vier schlanken, nach innen geschwungenen Spitzen (gefüllt) */
const star = (cx, cy, r) => {
  const k = r * 0.07, f = (v) => +v.toFixed(2);
  const [t, b, l, rt] = [f(cy - r), f(cy + r), f(cx - r), f(cx + r)];
  return `<path class="lit" d="M${cx} ${t}Q${f(cx + k)} ${f(cy - k)} ${rt} ${cy}Q${f(cx + k)} ${f(cy + k)} ${cx} ${b}`
    + `Q${f(cx - k)} ${f(cy + k)} ${l} ${cy}Q${f(cx - k)} ${f(cy - k)} ${cx} ${t}Z"/>`;
};

/** Etwas hinter einer Wolke: per Maske ausgespart, damit es auf jedem Hintergrund passt */
const behindCloud = (inner, cloud = CLOUD) =>
  `<mask id="wxMask"><rect width="24" height="24" fill="#fff"/><path d="${cloud}" fill="#000" stroke="#000" stroke-width="3.4"/></mask>`
  + `<g mask="url(#wxMask)">${inner}</g><path d="${cloud}"/>`;

const PHASE_NAMES = [
  [0.03, 'Neumond'], [0.22, 'zunehmende Mondsichel'], [0.28, 'zunehmender Halbmond'], [0.47, 'zunehmender Mond'],
  [0.53, 'Vollmond'], [0.72, 'abnehmender Mond'], [0.78, 'abnehmender Halbmond'], [0.97, 'abnehmende Mondsichel'], [1.01, 'Neumond'],
];
export const phaseName = (p) => PHASE_NAMES.find(([lim]) => p < lim)[1];

/**
 * @param {string} icon  Bright-Sky-Kennung (clear-day, partly-cloudy-night, cloudy, fog, rain, …)
 * @returns {{svg: string, label: string} | null}
 */
export function weatherSymbol(icon, { lat, lon, date = new Date(), showMoon = false } = {}) {
  if (!icon) return null;
  const p = moonPhase(date);
  // Mondgrafik im Symbol derzeit aus (Mond steht im Detailfenster); mit showMoon: true wieder aktiv.
  const moonUp = showMoon && lat != null && moonAltitude(date, lat, lon) > -0.5;
  let body, label;
  switch (icon) {
    case 'clear-day':
      body = sun(12, 12, 4.2); label = 'sonnig'; break;
    case 'clear-night':
      if (moonUp) { body = moon(12, 12, 7.5, p); label = `klar, ${phaseName(p)}`; }
      else { body = star(9.5, 9.5, 6.5) + star(17.5, 17, 3.6); label = 'klar'; }
      break;
    case 'partly-cloudy-day':
      body = behindCloud(sun(16, 8.5, 3.2)); label = 'teils bewölkt'; break;
    case 'partly-cloudy-night':
      body = moonUp ? behindCloud(moon(16, 8.5, 5, p)) : behindCloud(star(18, 5.2, 4.2));
      label = moonUp ? `teils bewölkt, ${phaseName(p)}` : 'teils bewölkt';
      break;
    case 'cloudy':
      body = `<path d="${CLOUD}"/>`; label = 'bewölkt'; break;
    case 'fog':
      body = '<path d="M4 9h16M6 13h12M4 17h16"/>'; label = 'Nebel'; break;
    case 'wind':
      body = '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h15a3 3 0 1 1-3 3M3 17h7"/>'; label = 'windig'; break;
    case 'rain':
      body = `<path d="${CLOUD_HIGH}"/><path d="m8.5 17.5-1 2.5m5-2.5-1 2.5m5-2.5-1 2.5"/>`; label = 'Regen'; break;
    case 'sleet':
    case 'hail':
      body = `<path d="${CLOUD_HIGH}"/><path d="m8.5 17.5-1 2.5m8-2.5-1 2.5"/><circle class="dot" cx="12" cy="19" r="1"/>`;
      label = icon === 'hail' ? 'Hagel' : 'Schneeregen'; break;
    case 'snow':
      body = `<path d="${CLOUD_HIGH}"/><circle class="dot" cx="8" cy="18.5" r="1"/><circle class="dot" cx="12" cy="20" r="1"/><circle class="dot" cx="16" cy="18.5" r="1"/>`;
      label = 'Schnee'; break;
    case 'thunderstorm':
      body = `<path d="${CLOUD_HIGH}"/><path class="lit" d="M12.8 15.5 10 19.5h2.6l-1.2 3.2 3.4-4.6h-2.6l1.2-2.6Z"/>`; label = 'Gewitter'; break;
    default:
      return null;
  }
  return {
    svg: `<svg class="wx" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`,
    label,
  };
}

// --- Sonnenauf- und -untergang (Formeln nach SunCalc, Genauigkeit ~1 Min) ------
const J2000 = 2451545;
/** @returns {{rise: Date, set: Date} | null}  null bei Polartag/-nacht */
export function sunTimes(date, lat, lon) {
  const e = RAD * 23.4397;
  const lw = RAD * -lon, phi = RAD * lat;
  const d = date / 86400000 - 0.5 + 2440588 - J2000;
  const n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
  const ds = 0.0009 + lw / (2 * Math.PI) + n;
  const M = RAD * (357.5291 + 0.98560028 * ds);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const transit = (x) => J2000 + x + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const cosW = (Math.sin(RAD * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (cosW < -1 || cosW > 1) return null;
  const w = Math.acos(cosW);
  const jNoon = transit(ds);
  const jSet = transit(0.0009 + (w + lw) / (2 * Math.PI) + n);
  const toDate = (j) => new Date((j + 0.5 - 2440588) * 86400000);
  return { rise: toDate(jNoon - (jSet - jNoon)), set: toDate(jSet) };
}

/** Mondgrafik allein (z. B. für die Kachel „Mondphase“) */
export const moonSvg = (p = moonPhase()) =>
  `<svg class="wx" viewBox="0 0 24 24" aria-hidden="true">${moon(12, 12, 9, p)}</svg>`;
/** beleuchteter Anteil der Mondscheibe 0…1 */
export const moonIllumination = (p = moonPhase()) => illumination(p);
/** nächster Vollmond ab date */
export function nextFullMoon(date = new Date()) {
  const p = moonPhase(date);
  const days = (((0.5 - p) + 1) % 1) * SYNODIC;
  return new Date(+date + days * 86400000);
}

// --- Mondauf- und -untergang (Verfahren nach SunCalc: stündliche Höhen, quadratisch interpoliert) ---
const refraction = (h) => (h < 0 ? 0 : 0.0002967 / Math.tan(h * RAD + 0.00312536 / (h * RAD + 0.08901179)) / RAD);
/** @returns {{rise: Date|null, set: Date|null, alwaysUp?: boolean, alwaysDown?: boolean}} für den Kalendertag von date (Ortszeit des Geräts) */
export function moonTimes(date, lat, lon) {
  const t = new Date(date); t.setHours(0, 0, 0, 0);
  const hc = 0.133;
  const alt = (h) => { const a = moonAltitude(new Date(+t + h * 3600000), lat, lon); return a + refraction(a) - hc; };
  let h0 = alt(0), rise = null, set = null, ye = 0;
  for (let i = 1; i <= 24; i += 2) {
    const h1 = alt(i), h2 = alt(i + 1);
    const a = (h0 + h2) / 2 - h1, b = (h2 - h0) / 2;
    const xe = -b / (2 * a); ye = (a * xe + b) * xe + h1;
    const d = b * b - 4 * a * h1;
    let roots = 0, x1 = 0, x2 = 0;
    if (d >= 0) {
      const dx = Math.sqrt(d) / (Math.abs(a) * 2);
      x1 = xe - dx; x2 = xe + dx;
      if (Math.abs(x1) <= 1) roots++;
      if (Math.abs(x2) <= 1) roots++;
      if (x1 < -1) x1 = x2;
    }
    if (roots === 1) { if (h0 < 0) rise = i + x1; else set = i + x1; }
    else if (roots === 2) { rise = i + (ye < 0 ? x2 : x1); set = i + (ye < 0 ? x1 : x2); }
    if (rise != null && set != null) break;
    h0 = h2;
  }
  const at = (h) => (h == null ? null : new Date(+t + h * 3600000));
  const r = { rise: at(rise), set: at(set) };
  if (rise == null && set == null) r[ye > 0 ? 'alwaysUp' : 'alwaysDown'] = true;
  return r;
}
