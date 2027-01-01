import {
  fetchRadar, pointSeries, minuteSeries, analyze, intensity, insideGrid,
  buildImages, RAIN_MIN,
} from './radar.js';
import { spruch, ueberschrift } from './sprueche.js';
import { rainWindow } from './window-rain.js';
import { flamingo } from './flamingo.js';
import { pollenFor, LEVEL_TEXT } from './pollen.js';
import { alarmLocFrom } from './alarm-ort.js';
import { weatherSymbol, sunTimes, moonTimes, moonPhase, phaseName, moonSvg, moonIllumination, nextFullMoon } from './wetter-symbol.js';

const $ = (s) => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem('rainradar.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('rainradar.' + k, JSON.stringify(v)); } catch { /* privat-Modus */ } },
};

// Standort-Modell:
//   lat/lon  – auf 0,01° (≈ 1 km) gerundet. Nur diese Werte gehen ins Netz (Radar, Ortsname, Push-Server).
//   exact    – genaue GPS-Position, bleibt ausschließlich auf dem Gerät und dient nur dem Punkt auf der Karte.
const round2 = (v) => Math.round(v * 100) / 100;
function roundGpsLoc(loc) {
  if (!loc || !loc.gps) return loc;
  return { ...loc, exact: loc.exact || { lat: loc.lat, lon: loc.lon }, lat: round2(loc.lat), lon: round2(loc.lon) };
}
/** Position für den Punkt auf der Karte: genau, wenn bekannt – sonst der (gerundete) Ort. */
const markerPos = (loc) => (loc?.exact ? [loc.exact.lat, loc.exact.lon] : [loc.lat, loc.lon]);

const REFRESH_MS = 5 * 60e3;
const ALERT_LEAD_MIN = 15;

const S = {
  loc: roundGpsLoc(store.get('loc', null)), // {lat, lon, name, gps}
  radar: null,
  points: [],
  analysis: null,
  loading: false,
  ctrl: null,
  lastLoad: 0,
  temp: null, // °C, für temperaturabhängige Sprüche
  alerts: null, // aktive DWD-Warnungen für den Ort (null = noch nicht geladen)
  alertArea: null, // DWD-Warnzelle: Gemeinde, Kreis, Bundesland
};

// ---------------------------------------------------------------------------
// Formatierung
const fmtTime = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const fmtDur = (m) => (m < 60 ? `${m} Min` : `${Math.floor(m / 60)} Std${m % 60 ? ` ${m % 60} Min` : ''}`);
const ADJ = { light: 'Leichter', moderate: 'Mäßiger', heavy: 'Starker', extreme: 'Heftiger', none: '' };
const mmhStr = (v) => v.toLocaleString('de-DE', { maximumFractionDigits: v < 10 ? 1 : 0 });

function bigNumber(min) {
  if (min < 60) return `${min}<small>Min</small>`;
  const h = Math.floor(min / 60);
  const m = String(min % 60).padStart(2, '0');
  return `${h}:${m}<small>Std</small>`;
}

// Sprüche passen zur Lage: Art des Niederschlags, gerade erst nass gewesen (Pause zwischen Schauern)?
// Und laut Vorhersage später am Tag noch Regen/Schnee? Dann keine „bleibt trocken“-Sprüche.
const tagFor = (kategorie) => spruch(kategorie, { temp: S.temp, art: eventType(), nass: wasWet(), spaeter: wetLater() });
function wasWet() {
  const now = Date.now();
  return (S.points || []).some((p) => p.observed && p.time <= now && now - p.time <= 30 * 60e3 && p.mmh >= RAIN_MIN);
}
function wetLater() {
  const hours = ptype?.key === `${S.loc?.lat},${S.loc?.lon}` ? ptype.hours : [];
  const now = Date.now();
  return hours.some((h) => h.t > now + 2 * 3600e3 && h.t <= now + 10 * 3600e3
    && ((typeof h.pop === 'number' && h.pop >= 50) || ['rain', 'sleet', 'snow', 'hail', 'thunderstorm'].includes(h.cond)));
}

// ---------------------------------------------------------------------------
// Niederschlagsart: Das Radar misst nur die Menge. Ob Regen, Schneeregen oder Schnee fällt, kommt aus der
// stündlichen DWD-Vorhersage (MOSMIX über Bright Sky, Feld „condition“); fehlt sie, entscheidet die Temperatur.
const PTYPE_TTL = 30 * 60e3;
let ptype = null; // {key, t, hours: [{t, cond, temp, pop}]}
async function loadPtype(lat, lon, signal) {
  const key = `${lat},${lon}`;
  if (ptype && ptype.key === key && Date.now() - ptype.t < PTYPE_TTL) return;
  try {
    const from = new Date(Date.now() - 60 * 60e3).toISOString();
    const to = new Date(Date.now() + 10 * 3600e3).toISOString();
    const r = await fetch(`https://api.brightsky.dev/weather?lat=${lat}&lon=${lon}&date=${encodeURIComponent(from)}&last_date=${encodeURIComponent(to)}`, { signal });
    if (!r.ok) return;
    const j = await r.json();
    ptype = { key, t: Date.now(), hours: (j.weather || []).map((w) => ({ t: Date.parse(w.timestamp), cond: w.condition, temp: w.temperature, pop: w.precipitation_probability })) };
  } catch { /* ohne Vorhersage: Temperaturregel */ }
}
/** 'rain' | 'sleet' | 'snow' für einen Zeitpunkt */
function precipAt(t) {
  const hours = ptype?.key === `${S.loc?.lat},${S.loc?.lon}` ? ptype.hours : [];
  // Stundenwert, dessen Stunde t enthält (Zeitstempel = Ende der Stunde)
  const h = hours.find((x) => x.t >= t && x.t - t <= 3600e3);
  if (h?.cond === 'snow') return 'snow';
  if (h?.cond === 'sleet') return 'sleet';
  if (h?.cond === 'rain' || h?.cond === 'hail' || h?.cond === 'thunderstorm') return 'rain';
  const temp = typeof h?.temp === 'number' ? h.temp : S.temp;
  return typeof temp === 'number' && temp <= 0 ? 'snow' : typeof temp === 'number' && temp <= 2 ? 'sleet' : 'rain';
}
// Wortlaut je Art: „Leichter Regen“, „Leichter Schneeregen“, „Leichter Schneefall“
const PWORD = { rain: 'Regen', sleet: 'Schneeregen', snow: 'Schneefall' };
const LONG_TXT = { rain: 'Dauerregen – kein Ende in Sicht.', sleet: 'Schneeregen hält an – kein Ende in Sicht.', snow: 'Schneefall hält an – kein Ende in Sicht.' };
/** Art des Ereignisses, um das es in der Ansage geht (jetzt oder Beginn des kommenden Niederschlags) */
function eventType(a = S.analysis) {
  if (!a) return 'rain';
  if (a.kind === 'raining' || a.kind === 'raining-long') return precipAt(Date.now());
  if (a.kind === 'coming') return precipAt(a.startTime);
  return 'rain';
}

// ---------------------------------------------------------------------------
// Hero: Die Uhrzeit ist die eigentliche Nachricht („Kein Regen bis mindestens 23:40“).
function renderHero() {
  const a = S.analysis;
  const kicker = $('#kicker');
  const big = $('#big');
  const sub = $('#sub');
  const tag = $('#tag');
  big.classList.remove('word');
  let state = a?.kind ?? 'unknown';

  if (!a || a.kind === 'unknown') return;
  const lvl = intensity(a.peak ?? a.now ?? 0);
  if ((a.kind !== 'dry') && (lvl.key === 'heavy' || lvl.key === 'extreme')) state = 'heavy';
  const pt = eventType(a);
  const word = PWORD[pt];
  $('#chart').dataset.ptype = a.kind === 'dry' ? '' : pt;

  if (a.kind === 'dry') {
    kicker.textContent = ueberschrift('dry');
    big.textContent = fmtTime(a.horizon);
    sub.textContent = '';
    tag.textContent = tagFor('dry');
  } else if (a.kind === 'coming') {
    setKicker(`${ADJ[lvl.key]} `, word, ' ab', pt);
    big.textContent = fmtTime(a.startTime);
    sub.textContent = `in ${fmtDur(a.startIn)} · ${a.openEnd ? 'hält danach an' : `etwa ${fmtDur(a.duration)} lang`}`;
    tag.textContent = tagFor(state === 'heavy' ? 'heavyComing' : a.startIn <= 10 ? 'comingSoon' : 'comingLater');
  } else if (a.kind === 'raining') {
    const nowLvl = intensity(a.now);
    setKicker(`${ADJ[nowLvl.key]} `, word, ' bis', pt);
    big.textContent = fmtTime(a.endTime);
    sub.textContent = `noch ${fmtDur(a.endIn)}`;
    tag.textContent = tagFor(['light', 'moderate', 'heavy', 'extreme'].includes(nowLvl.key) ? nowLvl.key : 'moderate');
  } else if (a.kind === 'raining-long') {
    const nowLvl = intensity(a.now);
    setKicker(`${ADJ[nowLvl.key]} `, word, ' bis mindestens', pt);
    big.textContent = fmtTime(a.horizon);
    sub.textContent = LONG_TXT[pt];
    tag.textContent = tagFor('long');
  }
  document.body.dataset.state = state;
  syncRain();
  fitHero();
}

// Überschrift mit farbigem Niederschlagswort: Schnee pink, Schneeregen violett (wie die Kurve), Regen ohne Farbe
function setKicker(before, word, after, pt) {
  const kicker = $('#kicker');
  if (pt === 'rain') { kicker.textContent = before + word + after; return; }
  const w = document.createElement('span');
  w.className = `pword pword-${pt}`;
  w.textContent = word;
  kicker.replaceChildren(before, w, after);
}

// Große Uhrzeit so weit verkleinern, dass der Bildschirm nicht überläuft
// (kleine Geräte, Querformat). Untergrenze: Die Uhrzeit bleibt klar größer als die
// Überschrift darüber (HIG „Typography“: Hierarchie bleibt bei großen Textgrößen erhalten).
// Was dann noch nicht passt, scrollt (#view-now ist scrollbar) – statt die Hauptinformation zu verkleinern.
function fitHero() {
  const big = $('#big');
  const view = $('#view-now');
  big.style.fontSize = '';
  if (!view.classList.contains('active')) return;
  let size = parseFloat(getComputedStyle(big).fontSize);
  const kicker = parseFloat(getComputedStyle($('#kicker')).fontSize);
  const floor = Math.max(36, kicker * 1.9);
  while (view.scrollHeight > view.clientHeight + 1 && size > floor) {
    size -= 4;
    big.style.fontSize = size + 'px';
  }
}

function heroMessage(kicker, word, sub, state = 'error') {
  $('#kicker').textContent = kicker;
  const big = $('#big');
  big.textContent = word;
  big.classList.add('word');
  $('#sub').innerHTML = sub;
  $('#tag').textContent = '';
  document.body.dataset.state = state;
  syncRain();
  fitHero();
}

// ---------------------------------------------------------------------------
// Zeitleiste: kein Regen → dünne graue Linie mit Vermerk; Regen → Kurve in Blau,
// deren Höhe die Stärke zeigt (logarithmisch, wie man Regen empfindet).
let chartMinutes = [];
let chartGeom = null; // { W, xs, ys } für den Finger-Cursor

// Stärkestufen wie in radar.js/intensity(): Grenzen in mm/h und Beschriftung je Band
const BANDS = [[RAIN_MIN, 2.5, 'leicht'], [2.5, 10, 'mäßig'], [10, 25, 'stark'], [25, 60, 'heftig']];

// Monotone kubische Interpolation (Fritsch–Carlson): glatte Kurve ohne Überschwinger unter die Nulllinie.
function smoothPath(xs, ys) {
  const n = xs.length;
  if (n < 2) return '';
  const d = [];
  const m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  let p = `M${xs[0].toFixed(2)},${ys[0].toFixed(2)}`;
  for (let i = 0; i < n - 1; i++) {
    const dx = (xs[i + 1] - xs[i]) / 3;
    p += `C${(xs[i] + dx).toFixed(2)},${(ys[i] + m[i] * dx).toFixed(2)} ${(xs[i + 1] - dx).toFixed(2)},${(ys[i + 1] - m[i + 1] * dx).toFixed(2)} ${xs[i + 1].toFixed(2)},${ys[i + 1].toFixed(2)}`;
  }
  return p;
}

// ---------------------------------------------------------------------------
// Wind: Windrose im Graphen – ohne Niederschlag voll, bei leichtem bis mäßigem Regen blass im Hintergrund
// (die Regentropfen der Scheibe laufen über die dünnen Linien), bei starkem Regen ausgeblendet.
const DIRS = [['N', 'Nord'], ['NO', 'Nordost'], ['O', 'Ost'], ['SO', 'Südost'], ['S', 'Süd'], ['SW', 'Südwest'], ['W', 'West'], ['NW', 'Nordwest']];
function windInfo() {
  const w = S.wind;
  if (!w) return null;
  const kmh = Math.round(w.speed);
  if (kmh < 2 || w.dir == null) return { calm: true, text: 'Windstill', speech: 'Windstill' };
  const [short, long] = DIRS[Math.round(((w.dir % 360) + 360) % 360 / 45) % 8];
  const gust = w.gust != null && w.gust >= 40 && w.gust > w.speed + 10 ? Math.round(w.gust) : null;
  return {
    calm: false,
    text: `Wind aus ${short} · ${kmh} km/h${gust ? ` · Böen ${gust}` : ''}`,
    speech: `Wind aus ${long}, ${kmh} Kilometer pro Stunde${gust ? `, Böen bis ${gust}` : ''}`,
  };
}
const WIND_RAIN_MAX = 10; // mm/h – ab „stark“ bekommt die Regenkurve den Platz allein
function renderWind(mode) {
  const el = $('#wind');
  const info = windInfo();
  const on = (mode === 'dry' || mode === 'faded') && !!info;
  el.classList.toggle('on', on);
  el.classList.toggle('faded', on && mode === 'faded');
  if (!info) return;
  el.classList.toggle('calm', info.calm);
  // Pfeil zeigt, wohin der Wind weht (Gegenrichtung der Herkunft)
  if (!info.calm) el.style.setProperty('--wind-rot', `${(S.wind.dir + 180) % 360}deg`);
  windSway.update();
  compass.update();
}

// Zeiger pendelt sanft und unregelmäßig wie eine Windfahne: Eine gedämpfte Feder läuft zufälligen
// kleinen Zielwinkeln nach, die in unregelmäßigen Abständen wechseln. Ausschlag wächst mit Wind und Böen.
// Nur sichtbar, auf „Jetzt“, ohne Windstille und ohne „Bewegung reduzieren“.
const windSway = (() => {
  const g = () => $('#windSway');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let raf = 0, last = 0, angle = 0, vel = 0, target = 0, nextChange = 0;
  const amp = () => {
    const w = S.wind;
    if (!w) return 0;
    const gustiness = w.gust != null ? Math.max(0, w.gust - w.speed) : w.speed * 0.5;
    return Math.min(12, 3.5 + w.speed * 0.15 + gustiness * 0.1);   // Grad
  };
  const active = () => !reduce.matches && !document.hidden && $('#wind').classList.contains('on')
    && !$('#wind').classList.contains('calm') && $('#view-now').classList.contains('active');
  const frame = (now) => {
    if (!active()) { raf = 0; return; }
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    if (now >= nextChange) {
      const a = amp();
      // meist kleine Ausschläge, ab und zu ein größerer (Böe)
      target = (Math.random() * 2 - 1) * a * (Math.random() < 0.2 ? 1 : 0.5);
      nextChange = now + 1400 + Math.random() * 3000;   // ruhiger Wechsel: alle 1,4–4,4 s
    }
    // Feder mit Dämpfung: langsames, weiches Schwingen um die Achse (träge wie eine Windfahne), kein Zittern
    const k = 2.2, c = 1.9;
    vel += (k * (target - angle) - c * vel) * dt;
    angle += vel * dt;
    g()?.setAttribute('transform', `rotate(${angle.toFixed(2)})`);
    raf = requestAnimationFrame(frame);
  };
  return {
    update() {
      if (active()) { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
      else if (reduce.matches) { angle = vel = 0; g()?.removeAttribute('transform'); }
    },
  };
})();

// Windrose in Koordinaten des Graphen (Pixel): Mitte und Pixel je Einheit der Rose (Rose: −62 … 62).
function roseHole(chartEl) {
  const svg = $('#wind svg');
  if (!svg) return null;
  const c = chartEl.getBoundingClientRect(), r = svg.getBoundingClientRect();
  if (!r.width) return null;
  return { cx: r.left + r.width / 2 - c.left, cy: r.top + r.height / 2 - c.top, u: r.width / 124 };
}
// Halbe Lücke (in Einheiten der Rose), die eine waagerechte Linie im Abstand dy von der Mitte lassen muss:
// knapp außerhalb des Außenkreises (r 40), dazu die Sternspitzen oben/unten (46) und die Buchstaben
// W/O (54, auf Höhe der Mitte) und N/S (53, oben/unten).
function roseGap(dy) {
  let h = dy < 44 ? Math.sqrt(44 * 44 - dy * dy) : 0;
  if (dy < 48) h = Math.max(h, 4);         // Sternspitzen N/S
  if (dy < 7) h = Math.max(h, 61);         // Buchstaben W/O
  if (Math.abs(dy - 53) < 7) h = Math.max(h, 7); // Buchstaben N/S
  return h;
}

function renderChart() {
  const el = $('#chart');
  const axis = $('#axis');
  const min = minuteSeries(S.points);
  chartMinutes = min;
  if (!min.length) { el.innerHTML = ''; axis.innerHTML = ''; chartGeom = null; renderWind('off'); return; }
  const n = min.length;
  const W = el.clientWidth || 320;
  const dry = !min.some((m) => m.mmh >= RAIN_MIN);
  el.classList.toggle('dry', dry);
  // Blass nur, solange es gerade regnet. Hat der Regen aufgehört (oder kommt erst noch), steht die Rose
  // wieder in voller Stärke – außer starker Regen ist in Sicht: dann gehört der Platz der Kurve.
  const peakMmh = Math.max(...min.map((m) => m.mmh));
  const wetNow = min[0].mmh >= RAIN_MIN;
  const windMode = dry ? 'dry' : peakMmh >= WIND_RAIN_MAX ? 'off' : wetNow ? 'faded' : 'dry';
  renderWind(windMode);
  const xs = min.map((_, i) => (n > 1 ? (i / (n - 1)) * W : 0));
  // Achse: jetzt, dann alle 30 Min (bei großer Schrift seltener, damit sich nichts überlappt), am Ende das Vorhersageende
  let ax = '<span style="left:0">jetzt</span>';
  const gap = 3.6 * parseFloat(getComputedStyle(axis).fontSize); // Platz für eine Uhrzeit
  let step = 30;
  while (n > 1 && step < n && (step * W) / (n - 1) < gap) step += 30;
  for (let m = step; m < n; m += step) {
    if (W - xs[m] < gap) break; // nicht mit der Endzeit kollidieren
    ax += `<span style="left:${xs[m].toFixed(1)}px">${fmtTime(min[m].t)}</span>`;
  }
  ax += `<span style="left:100%">${fmtTime(min[n - 1].t)}</span>`;
  axis.innerHTML = ax;

  if (dry) {
    chartGeom = { W, xs };
    const wi = windInfo();
    el.innerHTML = `<span class="dry-label">Kein Niederschlag${wi ? ` <span aria-hidden="true">·</span> ${wi.text}` : ''}</span><div class="line"></div><div class="cursor-mark" id="cursor"></div>`;
    syncFlamingo(true);
    return;
  }

  // Kurve: Höhe = Stärke (logarithmisch), eine Farbe; Fläche darunter blasst nach unten aus.
  const H = el.clientHeight || 96;
  const maxLog = Math.log1p(60);
  const BASE = H - 0.5; // Nulllinie = Zeitachse
  const yOf = (v) => (v < RAIN_MIN ? BASE : BASE - (4 + (BASE - 8) * Math.min(1, Math.log1p(v) / maxLog)));
  const ys = min.map((m) => yOf(m.mmh));
  chartGeom = { W, xs, ys };
  const line = smoothPath(xs, ys);
  const area = `${line}L${W},${H}L0,${H}Z`;
  // Gestrichelte Grenzen zwischen den Stufen, Beschriftung mittig im jeweiligen Band.
  // Steht die Windrose im Graphen, setzen die Linien in ihrem Kreis aus – sonst laufen sie (der Graph
  // liegt über der Rose) sichtbar durch Pfeil und Stern. Die SVG-Einheiten sind hier Pixel.
  const hole = windMode !== 'off' && windInfo() ? roseHole(el) : null;
  const guideLine = (y) => {
    const half = hole ? roseGap(Math.abs(y - hole.cy) / hole.u) * hole.u : 0;
    if (!half) return `<line class="guide" x1="0" x2="${W}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    const a = Math.max(0, hole.cx - half), b = Math.min(W, hole.cx + half);
    return (a > 0 ? `<line class="guide" x1="0" x2="${a.toFixed(1)}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>` : '')
      + (b < W ? `<line class="guide" x1="${b.toFixed(1)}" x2="${W}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>` : '');
  };
  const guides = BANDS.map(([lo, hi, label], k) => {
    const yLo = k === 0 ? BASE : yOf(lo);
    const yHi = yOf(hi);
    const line = k ? guideLine(yLo) : '';
    return `${line}<text class="guide-label" x="${W}" y="${((yLo + yHi) / 2).toFixed(1)}" text-anchor="end" dominant-baseline="middle">${label}</text>`;
  }).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <defs>
      <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="fade-top"/><stop offset="1" class="fade-bottom"/></linearGradient>
      <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="${H}" x2="0" y2="0">
        <stop offset="0" class="ink-dry"/><stop offset="${((H - BASE + 1.5) / H).toFixed(3)}" class="ink-dry"/>
        <stop offset="${((H - BASE + 3) / H).toFixed(3)}" class="ink-rain"/><stop offset="1" class="ink-rain"/>
      </linearGradient>
    </defs>
    <line class="base" x1="0" x2="${W}" y1="${BASE}" y2="${BASE}"/>
    <path class="area-bg" d="${area}"/>
    <path class="area" d="${area}" fill="url(#fade)"/>
    ${guides}
    <path class="curve" d="${line}" stroke="url(#ink)"/>
    <line class="cursor" id="cursor" x1="0" x2="0" y1="0" y2="${H}"/>
    <circle class="cursor-dot" id="cursorDot" cx="0" cy="${BASE}" r="5"/>
  </svg>`;
  syncFlamingo(false);
}

// Flamingo auf der Zeitachse (flamingo.js): nur wenn im ganzen Zeitraum kein Niederschlag kommt; 22–6 Uhr schläft er
function syncFlamingo(dry) {
  const h = new Date().getHours();
  flamingo.update({ dry, isNight: h >= 22 || h < 6, line: $('#chart .line') });
}

function setupChartScrub() {
  const el = $('#chart');
  const info = $('#scrubInfo');
  const move = (e) => {
    if (!chartMinutes.length || !chartGeom) return;
    const r = el.getBoundingClientRect();
    const f = Math.min(0.9999, Math.max(0, (e.clientX - r.left) / r.width));
    const i = Math.round(f * (chartMinutes.length - 1));
    const m = chartMinutes[i];
    const cur = $('#cursor');
    if (cur) {
      const x = chartGeom.xs[i];
      if (cur.tagName === 'line') {
        cur.setAttribute('x1', x);
        cur.setAttribute('x2', x);
        const dot = $('#cursorDot');
        if (dot && chartGeom.ys) { dot.setAttribute('cx', x); dot.setAttribute('cy', chartGeom.ys[i]); }
      } else cur.style.left = `${x}px`;
    }
    el.classList.add('scrubbing');
    const lvl = intensity(m.mmh);
    info.textContent = m.mmh < RAIN_MIN ? `${fmtTime(m.t)} · kein Regen` : `${fmtTime(m.t)} · ${lvl.label} · ${mmhStr(m.mmh)} mm/h`;
  };
  const end = () => { el.classList.remove('scrubbing'); info.textContent = ''; };
  // Tipp auf den Flamingo verscheucht ihn; wer von dort aus wischt, liest wie sonst die Zeitachse ab
  let bird = null;
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    bird = flamingo.hit(e) ? { x: e.clientX, y: e.clientY } : null;
    if (!bird) move(e);
  });
  el.addEventListener('pointermove', (e) => {
    if (bird && Math.hypot(e.clientX - bird.x, e.clientY - bird.y) < 8) return;
    bird = null;
    if (e.pointerType === 'mouse' || el.hasPointerCapture(e.pointerId)) move(e);
  });
  el.addEventListener('pointerup', () => { if (bird) flamingo.tap(); bird = null; end(); });
  el.addEventListener('pointercancel', () => { bird = null; end(); });
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') end(); });
}

function renderUpdated() {
  if (!S.radar) return;
  const lastObs = [...S.radar.frames].reverse().find((f) => f.observed);
  // Alter der Radardaten statt Uhrzeit: unter der Zeitachse stehen schon genug Uhrzeiten
  $('#updated').textContent = lastObs ? radarAge(lastObs.time) : 'Radarinfo –';
  $('#stamp').title = lastObs ? `DWD-Radar ${fmtTime(lastObs.time)} Uhr` : '';
}

function renderNow() {
  if (!S.points.length) return;
  S.analysis = analyze(minuteSeries(S.points));
  renderHeaderWeather();
  if ($('#wxSheet').open) renderWxSheet();
  renderHero();
  renderChart();
  renderUpdated();
  // VoiceOver: Die Grafik sagt dasselbe wie der Bildschirm (nicht nur „Regen Minute für Minute“).
  const sub = $('#sub').textContent;
  const wi = $('#wind').classList.contains('on') ? windInfo() : null;
  $('#chart').setAttribute('aria-label', `Regenverlauf: ${$('#kicker').textContent} ${$('#big').textContent}${sub ? ', ' + sub.replace(/\.$/, '') : ''}${wi ? '. ' + wi.speech : ''}`);
  if (forcedRain == null) checkAlert();
}

// ---------------------------------------------------------------------------
function radarAge(t) {
  const min = Math.max(0, Math.round((Date.now() - t) / 60e3));
  if (min < 2) return 'Radarinfo aktuell';
  if (min < 60) return `Radarinfo vor ${min} Min.`;
  return `Radarinfo vor über ${Math.floor(min / 60)} Std.`;
}

// Laden
async function load({ quiet = false } = {}) {
  if (!S.loc) return;
  const { lat, lon } = S.loc;
  if (!insideGrid(lat, lon)) {
    heroMessage('Hmm.', 'Zu weit weg.', 'Das DWD-Radar deckt Deutschland und die Nachbarregionen ab – dein Ort liegt außerhalb.');
    return;
  }
  S.ctrl?.abort();
  const ctrl = (S.ctrl = new AbortController());
  S.loading = true;
  try {
    const [radar] = await Promise.all([
      fetchRadar(lat, lon, { signal: ctrl.signal }),
      loadTemp(lat, lon, ctrl.signal),
      loadAlerts(lat, lon, ctrl.signal),
      loadPtype(lat, lon, ctrl.signal),
    ]);
    if (ctrl.signal.aborted) return;
    S.radar = radar;
    S.points = forcedRain != null ? simulatedPoints(forcedRain) : pointSeries(radar);
    S.lastLoad = Date.now();
    hideBanner('load');
    renderNow();
    if (map) refreshMapRadar();
    return true;
  } catch (err) {
    if (err.name === 'AbortError') return;
    console.error(err);
    if (!S.points.length) {
      heroMessage('Funkloch?', 'Kein Radar.', 'Die Radardaten kommen gerade nicht durch. Zieh die Seite nach unten, um es nochmal zu versuchen.');
    } else if (!quiet || Date.now() - S.lastLoad > 15 * 60e3) {
      // Wichtig: Die angezeigte Vorhersage ist dann nicht mehr aktuell – Banner bleibt, bis es wieder klappt.
      const stand = new Date(S.lastLoad).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
      banner('load', 'Aktualisieren fehlgeschlagen', `Angezeigt wird der Stand von ${stand} Uhr.`, { label: 'Erneut', run: manualRefresh });
    }
  } finally {
    S.loading = false;
  }
  return false;
}

/** Vom Nutzer ausgelöstes Aktualisieren (Herunterziehen oder „Erneut“ im Banner):
 *  sichtbare Rückmeldung am Radarstand – „Aktualisiere …“, danach kurz „✓ Aktualisiert“.
 *  Nötig, weil der DWD nur alle 5 Min ein neues Bild liefert und die Uhrzeit sich oft nicht ändert. */
let stampTimer;
async function manualRefresh() {
  const btn = $('#stamp');
  if (btn.classList.contains('busy')) return;
  clearTimeout(stampTimer);
  btn.classList.remove('done');
  btn.classList.add('busy');
  $('#stampState').textContent = 'Aktualisiere …';
  const t0 = Date.now();
  if (S.loc?.gps) locate();
  const ok = await load();
  // Mindestdauer, damit das Aktualisieren wahrnehmbar ist
  await new Promise((r) => setTimeout(r, Math.max(0, 700 - (Date.now() - t0))));
  btn.classList.remove('busy');
  if (ok) {
    btn.classList.add('done');
    $('#stampState').textContent = '✓ Aktualisiert';
    stampTimer = setTimeout(() => { btn.classList.remove('done'); $('#stampState').textContent = ''; }, 2000);
  } else $('#stampState').textContent = '';
}

async function loadTemp(lat, lon, signal) {
  try {
    const r = await fetch(`https://api.brightsky.dev/current_weather?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}`, { signal });
    if (!r.ok) return;
    const j = await r.json();
    const w = j.weather || {};
    const t = w.temperature;
    S.temp = typeof t === 'number' ? t : null;
    // Wind (10-Min-Mittel, sonst 30/60 Min): Richtung, aus der er kommt (0° = Nord), Geschwindigkeit in km/h
    const pick = (k) => [10, 30, 60].map((m) => w[`${k}_${m}`]).find((v) => typeof v === 'number');
    const dir = pick('wind_direction'), speed = pick('wind_speed'), gust = pick('wind_gust_speed');
    S.wind = typeof speed === 'number' ? { dir: typeof dir === 'number' ? dir : null, speed, gust: gust ?? null } : null;
    S.icon = typeof w.icon === 'string' ? w.icon : null;
    S.wx = w;
    renderHeaderWeather();
    if ($('#wxSheet').open) renderWxSheet();
  } catch { /* Temperatur und Wind sind Beiwerk */ }
}

// Das Stationssymbol (Bright Sky current_weather) stammt von der nächsten DWD-Messstation, oft einige km
// entfernt und bis zu einer halben Stunde alt; leichter Regen bleibt dort häufig unter der Messschwelle.
// Maßgeblich für „regnet es hier gerade?“ ist deshalb das Radar am Standort (dieselbe Quelle wie die Kurve).
function currentIcon() {
  const icon = S.icon;
  const a = S.analysis;
  if (!a || a.kind === 'unknown') return icon;
  const wetNow = a.kind === 'raining' || a.kind === 'raining-long';
  if (wetNow) {
    // Gewitter/Hagel der Station behalten; sonst Art aus DWD-Vorhersage bzw. Temperatur (Schnee statt Regen)
    if (icon === 'thunderstorm' || icon === 'hail') return icon;
    return precipAt(Date.now());
  }
  // Station meldet Regen der letzten Stunde, am Standort ist es laut Radar aber trocken → bewölkt
  if (!wetNow && (icon === 'rain' || icon === 'sleet')) return 'cloudy';
  return icon;
}

/** Kopfzeile: Wettersymbol (Sonne, Wolke, Mond mit Phase …) und Temperatur hinter dem Ortsnamen */
function renderHeaderWeather() {
  const el = $('#temp');
  const t = S.temp;
  const pos = S.loc?.exact || S.loc;
  const wx = weatherSymbol(currentIcon(), { lat: pos?.lat, lon: pos?.lon });
  el.innerHTML = (wx ? wx.svg : '') + (typeof t === 'number' ? `${Math.round(t)}°` : '');
  $('#wxBtn').hidden = !el.innerHTML;
  const name = $('#locName').textContent;
  const parts = [name, wx?.label, typeof t === 'number' ? `${Math.round(t)} Grad` : null].filter(Boolean);
  $('#locBtn').setAttribute('aria-label', parts.join(', '));
}

// ---------------------------------------------------------------------------
// Wetterdetails (Blatt in voller Höhe nach Tipp auf den Ortsnamen)
// Bright Sky (DWD): Luftfeuchte, Taupunkt, Luftdruck, Wind, Sichtweite. Sonnenzeiten: auf dem Gerät berechnet.
// UV-Index: nicht in Bright Sky – vorläufig Open-Meteo (frei nur für nicht-kommerzielle Nutzung; für den
// Store-Build ist Apple WeatherKit vorgesehen, siehe docs/APP-STORE-ROADMAP.md, R3). Abfrage nur beim Öffnen.
const UV_TTL = 20 * 60e3;
let uv = null; // {key, t, now, max} | {key, t, error: true}

const uvLevel = (v) => (v < 3 ? 'niedrig' : v < 6 ? 'mäßig' : v < 8 ? 'hoch' : v < 11 ? 'sehr hoch' : 'extrem');

async function loadUv() {
  if (!S.loc) return;
  const { lat, lon } = S.loc;   // gerundete Position, wie bei allen Abfragen
  const key = `${lat},${lon}`;
  if (uv && uv.key === key && Date.now() - uv.t < UV_TTL && !uv.error) return;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=uv_index&daily=uv_index_max&forecast_days=1&timezone=auto`);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    uv = { key, t: Date.now(), now: j.current?.uv_index, max: j.daily?.uv_index_max?.[0] };
  } catch {
    uv = { key, t: Date.now(), error: true };
  }
  if ($('#wxSheet').open) renderWxSheet();
}

// Luftqualität: Europäischer Luftqualitätsindex (EAQI) aus dem Copernicus-Modell CAMS über Open-Meteo
// (Raster ca. 10 km, Modellwerte, keine Messstation). Wie beim UV-Index nur beim Öffnen des Fensters.
// Mit dem Vortag gibt es den Wert von gestern zur selben Stunde für den Vergleich.
const AQI_TTL = 30 * 60e3;
let aqi = null; // {key, t, now, yesterday, main} | {key, t, error: true}
// EAQI-Stufen (Open-Meteo/EEA): 0–20 gut, 20–40 akzeptabel, 40–60 mäßig, 60–80 schlecht, 80–100 sehr schlecht, darüber extrem schlecht
const aqiLevel = (v) => (v < 20 ? 'Gut' : v < 40 ? 'Akzeptabel' : v < 60 ? 'Mäßig' : v < 80 ? 'Schlecht' : v < 100 ? 'Sehr schlecht' : 'Extrem schlecht');
const AQI_PARTS = { pm2_5: 'Feinstaub (PM2,5)', pm10: 'Feinstaub (PM10)', nitrogen_dioxide: 'Stickstoffdioxid', ozone: 'Ozon', sulphur_dioxide: 'Schwefeldioxid' };

async function loadAqi() {
  if (!S.loc) return;
  const { lat, lon } = S.loc;   // gerundete Position, wie bei allen Abfragen
  const key = `${lat},${lon}`;
  if (aqi && aqi.key === key && Date.now() - aqi.t < AQI_TTL && !aqi.error) return;
  try {
    const parts = Object.keys(AQI_PARTS).map((k) => `european_aqi_${k}`).join(',');
    const r = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}`
      + `&current=european_aqi,${parts}&hourly=european_aqi&past_days=1&forecast_days=1&timezone=auto`);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const c = j.current || {};
    const times = j.hourly?.time || [];
    const i = times.indexOf(String(c.time || '').slice(0, 13) + ':00');
    const yesterday = i >= 24 ? j.hourly.european_aqi?.[i - 24] : null;
    const main = Object.keys(AQI_PARTS).map((k) => [k, c[`european_aqi_${k}`]]).filter(([, v]) => typeof v === 'number')
      .sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    aqi = { key, t: Date.now(), now: c.european_aqi, yesterday: typeof yesterday === 'number' ? yesterday : null, main };
  } catch {
    aqi = { key, t: Date.now(), error: true };
  }
  if ($('#wxSheet').open) renderWxSheet();
}

function aqiTile() {
  const key = S.loc ? `${S.loc.lat},${S.loc.lon}` : '';
  const head = '<div class="tile-title" aria-hidden="true">Luftqualität</div>';
  if (!aqi || aqi.key !== key) return `<div class="tile wide aqi" role="group" aria-label="Luftqualität: wird geladen">${head}<div class="tile-value" aria-hidden="true"><span class="skeleton"></span></div></div>`;
  if (aqi.error) return `<div class="tile wide aqi" role="group" aria-label="Luftqualität: nicht verfügbar">${head}<div class="tile-value" aria-hidden="true">–</div><div class="tile-note" aria-hidden="true">nicht verfügbar</div></div>`;
  if (typeof aqi.now !== 'number') return '';   // außerhalb des europäischen Modellgebiets: Kachel weglassen
  const v = Math.round(aqi.now);
  const level = aqiLevel(v);
  const sentences = [];
  if (aqi.yesterday != null) {
    const d = aqi.now - aqi.yesterday;
    sentences.push(`Die Luftqualität ist ${d >= 10 ? 'schlechter als' : d <= -10 ? 'besser als' : 'ähnlich wie'} gestern zu dieser Zeit.`);
  }
  if (v >= 40 && aqi.main) sentences.push(`Maßgeblich ist ${AQI_PARTS[aqi.main]}.`);
  const note = sentences.join(' ');
  // Skala in sechs gleich breiten Stufen (statt linear 0–100), sonst klebt „Gut“ am linken Rand.
  // „Gut“ beginnt erst bei 6 %, damit der Punkt auch bei sehr sauberer Luft im Blau-Grün steht.
  const band = Math.min(5, Math.floor(Math.max(0, v) / 20));
  const frac = Math.min(1, (Math.max(0, v) - band * 20) / (band === 5 ? 50 : 20));
  const w6 = 100 / 6;
  const pos = band === 0 ? 6 + frac * (w6 - 6) : (band + frac) * w6;
  return `<div class="tile wide aqi" role="group" aria-label="Luftqualität: ${level}, Index ${v}${note ? `. ${note}` : ''}">${head}`
    + `<div class="tile-value" aria-hidden="true">${level} <small>${v}</small></div>`
    + `<div class="aqi-bar" aria-hidden="true"><i style="left: ${pos.toFixed(1)}%"></i></div>`
    + (note ? `<div class="tile-note" aria-hidden="true">${note}</div>` : '') + '</div>';
}

function openWxSheet() {
  const d = $('#wxSheet');
  const opening = !d.open;
  if (opening) { revealT0 = performance.now(); d.scrollTop = 0; }
  renderWxSheet();
  if (opening) d.showModal();
  $('#wxTitle').focus();
  loadUv();
  loadAqi();
  loadForecast();
  loadPollen();
}

// --- Unwetterwarnungen (amtliche DWD-Warnungen über Bright Sky) ------------------------------
// Im Info-Fenster alle aktiven Warnungen; als Banner auf dem Jetzt-Bildschirm ab Stufe 2 (markant).
// Ein weggeklicktes Banner bleibt weg, bis eine neue Warnung kommt (gemerkt per CAP-Kennung).
const SEV = { minor: [1, 'Wetterwarnung'], moderate: [2, 'Markante Wetterwarnung'], severe: [3, 'Unwetterwarnung'], extreme: [4, 'Extremes Unwetter'] };
const sevRank = (a) => SEV[a.severity]?.[0] ?? 0;
// Glätte-Warnungen (Glätte, Glatteis, gefrierender Regen) bekommen schon ab Stufe 1 (gelb) ein Banner:
// für den Weg zur Arbeit die wichtigste Winterinformation. Andere gelbe Warnungen nur im Info-Fenster.
const isIce = (a) => /GLÄTTE|GLATT|EISREGEN|GEFRIEREND/i.test(`${a.event_de || ''} ${a.headline_de || ''}`);
const SMALL = new Set(['mit', 'und', 'vor', 'in', 'von', 'bis', 'ab', 'über', 'unter', 'oder', 'sowie', 'der', 'die', 'das', 'dem', 'den', 'des', 'im', 'am']);
/** „GEWITTER mit STARKREGEN“ → „Gewitter mit Starkregen“ */
const eventName = (a) => (a.event_de || a.headline_de || 'Warnung').toLowerCase().split(' ')
  .map((w, i) => (i > 0 && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
function when(iso) {
  const d = new Date(iso), now = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(now)) / 864e5);
  const dayStr = diff === 0 ? 'heute' : diff === 1 ? 'morgen' : d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
  return `${dayStr} ${fmtTime(d)}`;
}
const sameDay = (x, y) => new Date(x).toDateString() === new Date(y).toDateString();
function period(a) {
  if (!a.expires) return a.onset && new Date(a.onset) > Date.now() ? `ab ${when(a.onset)}` : '';
  if (!a.onset || new Date(a.onset) <= Date.now()) return `bis ${when(a.expires)}`;
  return `${when(a.onset)} bis ${sameDay(a.onset, a.expires) ? fmtTime(a.expires) : when(a.expires)}`;
}

async function loadAlerts(lat, lon, signal) {
  try {
    const tz = encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
    const r = await fetch(`https://api.brightsky.dev/alerts?lat=${lat}&lon=${lon}&tz=${tz}`, { signal });
    if (!r.ok) return;
    const j = await r.json();
    const now = Date.now();
    S.alerts = (j.alerts || [])
      .filter((a) => a.status !== 'test' && a.response_type !== 'allclear' && (!a.expires || new Date(a.expires) > now))
      .sort((a, b) => sevRank(b) - sevRank(a) || new Date(a.onset) - new Date(b.onset));
    S.alertArea = j.location || null;
    showAlertBanner();
    if ($('#wxSheet').open) renderWxSheet();
  } catch { /* Warnungen sind Zusatz – Radar läuft unabhängig */ }
}

let bannerAlertIds = [];
function showAlertBanner() {
  const seen = store.get('alertsSeen', []);
  const fresh = (S.alerts || []).filter((a) => (sevRank(a) >= 2 || (sevRank(a) >= 1 && isIce(a))) && !seen.includes(a.alert_id));
  if (!fresh.length) { hideBanner('unwetter'); return; }
  if (!$('#banner').hidden && bannerKey && bannerKey !== 'unwetter') return; // Fehlermeldungen haben Vorrang
  const a = fresh[0];
  const more = fresh.length > 1 ? ` · ${fresh.length - 1} weitere` : '';
  bannerAlertIds = fresh.map((x) => x.alert_id);
  banner('unwetter', `${SEV[a.severity][1]}: ${eventName(a)}`, `${period(a)}${more}`, { label: 'Details', run: openWxSheet, level: sevRank(a) });
}
/** Banner weggeklickt: angezeigte Warnungen merken (nur solange sie aktiv sind) */
function dismissAlerts() {
  const cur = new Set((S.alerts || []).map((a) => a.alert_id));
  const seen = new Set([...store.get('alertsSeen', []), ...bannerAlertIds]);
  store.set('alertsSeen', [...seen].filter((id) => cur.has(id)));
}

function renderAlerts() {
  const el = $('#wxAlerts');
  const list = S.alerts || [];
  el.hidden = !list.length;
  el.innerHTML = list.map((a) => `<details class="alert lv${sevRank(a)}"><summary>`
    + `<span class="alert-dot" aria-hidden="true"></span><span class="alert-head"><b>${esc(SEV[a.severity]?.[1] || 'Warnung')}: ${esc(eventName(a))}</b>`
    + `<span>${esc(period(a))}</span></span></summary>`
    + `${a.description_de ? `<p>${esc(a.description_de)}</p>` : ''}${a.instruction_de ? `<p class="alert-instr">${esc(a.instruction_de)}</p>` : ''}</details>`).join('');
}

// --- Pollenflug (DWD-Pollenflug-Gefahrenindex, Datei für ganz Deutschland, ohne Standort abgerufen) ---
// Über den eigenen Cloudflare-Worker, weil der DWD-Server keinen Abruf aus dem Browser erlaubt (CORS).
const POLLEN_TTL = 60 * 60e3;
let pol = null; // {t, json} | {t, error: true}
async function loadPollen() {
  if (pol && Date.now() - pol.t < POLLEN_TTL && !pol.error) return;
  try {
    const r = await fetch(`${PUSH_URL}/pollen`);
    if (!r.ok) throw new Error(r.status);
    pol = { t: Date.now(), json: await r.json() };
  } catch {
    pol = { t: Date.now(), error: true };
  }
  if ($('#wxSheet').open) renderWxSheet();
}

const bar = (v) => `<span class="pol-bar" aria-hidden="true">${[0, 1, 2].map((i) => `<i style="--f:${Math.max(0, Math.min(1, v - i)) * 100}%"></i>`).join('')}</span>`;
function renderPollen() {
  const el = $('#wxPollen');
  const head = '<div class="tile-title">Pollenflug</div>';
  const outside = S.alerts && !S.alertArea; // Warnzelle unbekannt → Ort liegt außerhalb Deutschlands
  if (!S.loc || outside) { el.hidden = true; return; }
  el.hidden = false;
  if (!pol) { el.innerHTML = `${head}<div class="tile-note"><span class="skeleton"></span></div>`; return; }
  if (pol.error) { el.innerHTML = `${head}<div class="tile-note">Pollenflug gerade nicht abrufbar</div>`; return; }
  const p = pollenFor(pol.json, S.loc.lat, S.loc.lon, S.alertArea?.state);
  if (!p) { el.hidden = true; return; }
  const active = p.items.filter((i) => i.today > 0 || i.tomorrow > 0);
  const region = `<div class="tile-note">Region ${esc(p.region)} · DWD</div>`;
  if (!active.length) {
    el.innerHTML = `${head}<div class="pol-none">Derzeit keine Belastung</div>${region}`;
    el.setAttribute('aria-label', `Pollenflug: derzeit keine Belastung. Region ${p.region}`);
    return;
  }
  el.removeAttribute('aria-label');
  el.innerHTML = `${head}<div class="pol-grid" role="table" aria-label="Pollenflug heute und morgen">`
    + '<span role="columnheader"></span><span class="pol-col" role="columnheader">Heute</span><span class="pol-col" role="columnheader">Morgen</span>'
    + active.map((i) => `<span class="pol-name" role="rowheader">${i.name}</span>`
      + `<span class="pol-cell" role="cell" aria-label="heute ${LEVEL_TEXT[i.today]}">${bar(i.today)}<small aria-hidden="true">${LEVEL_TEXT[i.today]}</small></span>`
      + `<span class="pol-cell" role="cell" aria-label="morgen ${LEVEL_TEXT[i.tomorrow]}">${bar(i.tomorrow)}</span>`).join('')
    + `</div>${region}`;
}

// --- 3-Tage-Vorhersage (DWD MOSMIX über Bright Sky): je Tag Symbol, Höchst- und Tiefstwert ---------
const FC_TTL = 30 * 60e3;
let fc = null; // {key, t, today: {max, min, text}|null, days: [{date, icon, max, min, pop}]} | {key, t, error: true}
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const PRECIP = ['thunderstorm', 'snow', 'sleet', 'hail', 'rain'];

/** Tagessymbol aus den Stundenwerten 7–19 Uhr: Gewitter vor Niederschlag (ab 2 Std.) vor Bewölkung */
function dayIcon(icons) {
  const n = {};
  for (const i of icons) { const k = i.replace('-night', '-day'); n[k] = (n[k] || 0) + 1; }
  if (n.thunderstorm) return 'thunderstorm';
  const pr = PRECIP.filter((k) => (n[k] || 0) >= 2).sort((a, b) => n[b] - n[a])[0];
  if (pr) return pr;
  const len = icons.length || 1;
  if ((n.fog || 0) >= len / 2) return 'fog';
  if ((n.cloudy || 0) >= len / 2) return 'cloudy';
  if ((n['clear-day'] || 0) >= len / 2) return 'clear-day';
  if ((n.wind || 0) >= len / 2) return 'wind';
  return 'partly-cloudy-day';
}

/** Kurzer Satz für den Rest des Tages aus den Stundensymbolen, z. B. „Überwiegend bewölkt“, „Bewölkt, später Regen“ */
const PWORT = { rain: 'Regen', sleet: 'Schneeregen', snow: 'Schnee' };
function todayText(rows) {
  if (!rows.length) return '';
  const kind = (w) => {
    const c = w.condition;
    if (c === 'thunderstorm' || w.icon === 'thunderstorm') return 'thunder';
    if (c === 'snow' || w.icon === 'snow') return 'snow';
    if (c === 'sleet' || w.icon === 'sleet') return 'sleet';
    if (c === 'rain' || c === 'hail' || w.icon === 'rain' || w.icon === 'hail') return 'rain';
    return null;
  };
  const ks = rows.map(kind);
  const n = rows.length;
  const night = rows.filter((w) => String(w.icon).endsWith('-night')).length > n / 2;
  // Himmel in den trockenen Stunden
  const dry = rows.filter((w, i) => !ks[i]);
  const cnt = (f) => dry.filter((w) => f(String(w.icon))).length;
  const sky = (prefix) => {
    const m = dry.length || 1;
    if (cnt((i) => i === 'fog') >= m / 2) return 'Neblig';
    if (cnt((i) => i.startsWith('clear')) >= m * 0.6) return night ? `${prefix}klar` : `${prefix}sonnig`;
    if (cnt((i) => i === 'cloudy') >= m * 0.6) return `${prefix}bewölkt`;
    return night ? 'Wechselnd bewölkt' : 'Mal Sonne, mal Wolken';
  };
  if (ks.includes('thunder')) return 'Gewitter möglich';
  const wet = ks.map((k, i) => (k ? i : -1)).filter((i) => i >= 0);
  if (!wet.length) return sky('Überwiegend ');
  const counts = {};
  for (const i of wet) counts[ks[i]] = (counts[ks[i]] || 0) + 1;
  const art = PWORT[Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0]];
  const cap = (x) => x[0].toUpperCase() + x.slice(1);
  if (wet.length >= n * 0.6) return art === 'Regen' ? 'Regnerisch' : `Viel ${art}`;
  if (wet[0] >= 2) return `${cap(sky('').replace('Mal Sonne, mal Wolken', 'Wechselhaft'))}, später ${art}`;
  if (wet[wet.length - 1] < n / 2) return `Erst ${art}, dann trocken`;
  return `Zeitweise ${art}`;
}

async function loadForecast() {
  if (!S.loc) return;
  const { lat, lon } = S.loc;
  const key = `${lat},${lon}`;
  if (fc && fc.key === key && Date.now() - fc.t < FC_TTL && !fc.error) return;
  // ab heute 0 Uhr: heute (Höchst-/Tiefstwert, Satz) und die drei folgenden Tage
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const end = new Date(start); end.setDate(end.getDate() + 4);
  try {
    const r = await fetch(`https://api.brightsky.dev/weather?lat=${lat}&lon=${lon}&date=${ymd(start)}&last_date=${ymd(end)}&tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}`);
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    const all = j.weather || [];
    // Heute: Höchst-/Tiefstwert über den ganzen Tag, Satz über den Rest des Tages (mind. 6 Std. voraus)
    const tomorrow = new Date(start); tomorrow.setDate(tomorrow.getDate() + 1);
    const tRows = all.filter((w) => { const t = new Date(w.timestamp); return t >= start && t < tomorrow; });
    const tTemps = tRows.map((w) => w.temperature).filter((v) => typeof v === 'number');
    const nowH = Date.now() - 3600e3;
    const until = Math.max(+tomorrow, Date.now() + 6 * 3600e3);
    const rest = all.filter((w) => { const t = Date.parse(w.timestamp); return t > nowH && t <= until; });
    const today = tTemps.length ? { max: Math.max(...tTemps), min: Math.min(...tTemps), text: todayText(rest) } : null;
    const days = [];
    for (let i = 1; i <= 3; i++) {
      const d0 = new Date(start); d0.setDate(d0.getDate() + i);
      const d1 = new Date(d0); d1.setDate(d1.getDate() + 1);
      const rows = all.filter((w) => { const t = new Date(w.timestamp); return t >= d0 && t < d1; });
      const temps = rows.map((w) => w.temperature).filter((v) => typeof v === 'number');
      const icons = rows.filter((w) => { const h = new Date(w.timestamp).getHours(); return h >= 7 && h <= 19 && w.icon; }).map((w) => w.icon);
      // Regenwahrscheinlichkeit: höchster Stundenwert des Tages (MOSMIX, Niederschlag > 0,1 mm/h)
      const pops = rows.map((w) => w.precipitation_probability).filter((v) => typeof v === 'number');
      days.push(temps.length ? { date: d0, icon: dayIcon(icons), max: Math.max(...temps), min: Math.min(...temps), pop: pops.length ? Math.max(...pops) : null } : { date: d0 });
    }
    fc = { key, t: Date.now(), today, days };
  } catch {
    fc = { key, t: Date.now(), error: true };
  }
  if ($('#wxSheet').open) renderWxSheet();
}

// Unter Ort und aktueller Lage: kurzer Satz für den Rest des Tages und Höchst-/Tiefstwert (wie „H: 6° T: 1°“)
function renderToday() {
  const el = $('#wxToday');
  const key = S.loc ? `${S.loc.lat},${S.loc.lon}` : '';
  const d = fc && fc.key === key && !fc.error ? fc.today : null;
  if (!d) { el.hidden = true; return; }
  const hi = Math.round(d.max), lo = Math.round(d.min);
  const deg = (v) => `${v < 0 ? '−' : ''}${Math.abs(v)}°`;
  const spoken = (v) => (v < 0 ? `minus ${-v}` : `${v}`);
  el.hidden = false;
  el.setAttribute('aria-label', `Heute ${d.text ? d.text.toLowerCase() + ', ' : ''}höchstens ${spoken(hi)}, tiefstens ${spoken(lo)} Grad`);
  el.innerHTML = `${d.text ? `<span>${d.text}</span>` : ''}<span class="hl" aria-hidden="true">H: ${deg(hi)}&ensp;T: ${deg(lo)}</span>`;
}

function renderDays() {
  const el = $('#wxDays');
  const key = S.loc ? `${S.loc.lat},${S.loc.lon}` : '';
  if (!fc || fc.key !== key) { el.innerHTML = '<div class="day-msg"><span class="skeleton"></span></div>'; return; }
  if (fc.error) { el.innerHTML = '<div class="day-msg">Vorhersage gerade nicht verfügbar</div>'; return; }
  el.innerHTML = fc.days.map((d, i) => {
    const name = i === 0 ? 'Morgen' : d.date.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
    const long = i === 0 ? 'Morgen' : d.date.toLocaleDateString('de-DE', { weekday: 'long' });
    if (d.max == null) return `<div class="day" role="listitem"><div class="day-name">${name}</div><div class="day-temp">–</div></div>`;
    const sym = weatherSymbol(d.icon);
    const hi = Math.round(d.max), lo = Math.round(d.min);
    const deg = (v) => `${v < 0 ? '−' : ''}${Math.abs(v)}°`;   // echtes Minuszeichen, kein Bindestrich
    const pop = d.pop != null ? Math.round(d.pop) : null;
    return `<div class="day" role="listitem" aria-label="${long}: ${sym?.label ?? ''}, höchstens ${hi < 0 ? 'minus ' + -hi : hi} Grad, tiefstens ${lo < 0 ? 'minus ' + -lo : lo} Grad${pop != null ? `, Regenwahrscheinlichkeit ${pop} Prozent` : ''}">`
      + `<div class="day-name" aria-hidden="true">${name}</div>${sym ? sym.svg : ''}`
      + `<div class="day-temp" aria-hidden="true"><b>${deg(hi)}</b><span>${deg(lo)}</span></div>`
      + `<div class="day-pop" aria-hidden="true">${pop != null ? `<svg viewBox="0 0 12 16" width="9" height="12"><path d="M6 1C4 5 1.5 7.6 1.5 10.5a4.5 4.5 0 0 0 9 0C10.5 7.6 8 5 6 1Z"/></svg>${pop} %` : ''}</div></div>`;
  }).join('');
}

// Taupunkt: wie die Luft sich anfühlt (übliche Faustregel; angezeigt wird sie erst ab „etwas schwül“)
const dewFeel = (d) => (d < 10 ? 'trockene Luft' : d < 16 ? 'angenehm' : d < 19 ? 'etwas schwül' : d < 22 ? 'schwül' : 'drückend schwül');
// Gefühlte Temperatur (Apparent Temperature nach Steadman, wie beim australischen Wetterdienst und Open-Meteo):
// AT = T + 0,33·e − 0,70·v − 4,00 mit Dampfdruck e in hPa und Wind v in m/s. Ohne Feuchte keine Angabe.
function apparentTemp(t, rh, windKmh) {
  if (typeof t !== 'number' || typeof rh !== 'number') return null;
  const e = (rh / 100) * 6.105 * Math.exp((17.27 * t) / (237.7 + t));
  return t + 0.33 * e - 0.7 * (windKmh / 3.6) - 4;
}
// Luftdruck auf Meereshöhe, Mittel um 1013 hPa
const pressureLevel = (p) => (p < 1000 ? 'tiefer Druck' : p < 1008 ? 'eher tief' : p <= 1018 ? 'normal' : p <= 1025 ? 'eher hoch' : 'hoher Druck');

// Sichtweite: grobe Einordnung (unter 1 km spricht man von Nebel)
const visibilityLevel = (m) => (m < 1000 ? 'Nebel' : m < 4000 ? 'diesig' : m < 10000 ? 'mäßige Sicht' : m < 20000 ? 'gute Sicht' : 'sehr gute Sicht');

// Info-Fenster: Beim Öffnen erscheint der Inhalt zügig von oben nach unten, Block für Block,
// statt auf einen Schlag. Kommen während dessen Daten nach (UV, Vorhersage), laufen neu gezeichnete
// Kacheln nahtlos an ihrer Stelle in der Reihe weiter. Bei „Bewegung reduzieren“ keine Animation.
const REVEAL = { start: 140, step: 40, dur: 360 };
let revealT0 = 0;
function revealItems() {
  const inner = $('#wxSheet .sheet-inner');
  return [...inner.querySelectorAll(':scope > .wx-now, :scope > .wx-today, :scope > .alerts, :scope > .days, .tiles > .tile, :scope > .pollen')]
    .filter((el) => !el.hidden);
}
function animateReveal(fromRender = false) {
  if (!revealT0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t = performance.now() - revealT0;
  const items = revealItems();
  if (t > REVEAL.start + items.length * REVEAL.step + REVEAL.dur) { revealT0 = 0; return; }
  items.forEach((el, i) => {
    const delay = REVEAL.start + i * REVEAL.step;
    if (fromRender && t >= delay + REVEAL.dur) return;                              // schon fertig erschienen
    if (el.getAnimations().some((a) => a.id === 'reveal')) return;                 // läuft bereits
    const a = el.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }],
      { duration: REVEAL.dur, delay, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'backwards' });
    a.id = 'reveal';
    if (fromRender) a.currentTime = t;
  });
}

function tile(title, value, note = '', label = '') {
  return `<div class="tile" role="group" aria-label="${title}: ${label || value}${note ? `, ${note}` : ''}">`
    + `<div class="tile-title" aria-hidden="true">${title}</div><div class="tile-value" aria-hidden="true">${value}</div>`
    + `<div class="tile-note" aria-hidden="true">${note}</div></div>`;
}

function renderWxSheet() {
  const w = S.wx || {};
  const pos = S.loc?.exact || S.loc;
  const sym = weatherSymbol(currentIcon(), { lat: pos?.lat, lon: pos?.lon });
  const t = S.temp;
  $('#wxTitle').textContent = S.loc?.name || 'Mein Standort';
  $('#wxNow').innerHTML = (sym ? sym.svg : '') + `<span>${typeof t === 'number' ? `${Math.round(t)}°` : ''}</span>`
    + (sym ? `<span class="wx-now-label">${sym.label[0].toUpperCase() + sym.label.slice(1)}</span>` : '');
  renderToday();
  renderAlerts();
  renderDays();
  const tiles = [];

  // UV-Index
  const uvKey = S.loc ? `${S.loc.lat},${S.loc.lon}` : '';
  if (!uv || uv.key !== uvKey) tiles.push(tile('UV-Index', '<span class="skeleton"></span>', '', 'wird geladen'));
  else if (uv.error || typeof uv.now !== 'number') tiles.push(tile('UV-Index', '–', 'nicht verfügbar'));
  else {
    const v = Math.round(uv.now);
    const max = typeof uv.max === 'number' ? Math.round(uv.max) : null;
    tiles.push(tile('UV-Index', `${v} <small>${uvLevel(v)}</small>`, max != null ? `heute max. ${max}` : '', `${v}, ${uvLevel(v)}`));
  }

  // Luftfeuchtigkeit, darunter der Taupunkt (DWD-Station über Bright Sky) mit Einordnung, wie sich die Luft anfühlt
  const rh = w.relative_humidity;
  const dp = w.dew_point;
  // Einordnung nur bei schwüler Luft: „trockene Luft“ neben z. B. 85 % im Winter würde verwirren
  const sdeg = (v) => `${v < 0 ? '−' : ''}${Math.abs(v)}°`; // echtes Minuszeichen, kein Bindestrich
  const dpNote = typeof dp === 'number' ? `Taupunkt ${sdeg(Math.round(dp))}${dp >= 16 ? ` · ${dewFeel(dp)}` : ''}` : '';
  tiles.push(typeof rh === 'number'
    ? tile('Luftfeuchtigkeit', `${Math.round(rh)} %`, dpNote, `${Math.round(rh)} Prozent`)
    : tile('Luftfeuchtigkeit', '–', dpNote));

  // Gefühlte Temperatur aus Temperatur, Luftfeuchte und Wind (Formel nach Steadman, ohne Sonnenstrahlung)
  const feels = apparentTemp(S.temp, rh, S.wind?.speed ?? 0);
  if (feels == null) tiles.push(tile('Gefühlte Temperatur', '–'));
  else {
    const v = Math.round(feels), d = feels - S.temp;
    const note = d <= -1.5 ? ((S.wind?.speed ?? 0) >= 15 ? 'Wind macht es kälter' : 'fühlt sich kälter an')
      : d >= 1.5 ? (rh >= 60 ? 'Schwüle macht es wärmer' : 'fühlt sich wärmer an') : 'wie gemessen';
    tiles.push(tile('Gefühlte Temperatur', sdeg(v), note, `${v < 0 ? 'minus ' + -v : v} Grad`));
  }

  // Luftdruck auf Meereshöhe (DWD-Station über Bright Sky)
  const hpa = w.pressure_msl;
  if (typeof hpa === 'number') {
    const v = Math.round(hpa);
    tiles.push(tile('Luftdruck', `${v} <small>hPa</small>`, pressureLevel(hpa), `${v} Hektopascal`));
  } else tiles.push(tile('Luftdruck', '–'));

  // Wind (wie an der Windrose, die bei Regen ausgeblendet ist): Stärke, Herkunft, Böen; Pfeil = wohin er weht
  const wd = S.wind;
  if (!wd) tiles.push(tile('Wind', '–'));
  else {
    const kmh = Math.round(wd.speed);
    const gust = typeof wd.gust === 'number' && wd.gust > wd.speed + 5 ? Math.round(wd.gust) : null;
    if (kmh < 2 || wd.dir == null) tiles.push(tile('Wind', 'Windstill', gust ? `Böen bis ${gust} km/h` : ''));
    else {
      const [, long] = DIRS[Math.round(((wd.dir % 360) + 360) % 360 / 45) % 8];
      const arrow = `<svg class="tile-arrow" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" style="transform: rotate(${Math.round((wd.dir + 180) % 360)}deg)"><path d="M8 2v12M3.5 6.5 8 2l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      tiles.push(tile('Wind', `${arrow}${kmh} <small>km/h</small>`, `aus ${long}${gust ? ` · Böen ${gust}` : ''}`,
        `${kmh} Kilometer pro Stunde`));
    }
  }

  // Sichtweite (DWD-Station über Bright Sky, in Metern)
  const vis = w.visibility;
  if (typeof vis === 'number') {
    const txt = vis < 1000 ? `${Math.round(vis / 50) * 50} <small>m</small>` : `${vis < 10000 ? (Math.round(vis / 100) / 10).toLocaleString('de-DE') : Math.round(vis / 1000)} <small>km</small>`;
    const speech = vis < 1000 ? `${Math.round(vis / 50) * 50} Meter` : `${vis < 10000 ? (Math.round(vis / 100) / 10).toLocaleString('de-DE') : Math.round(vis / 1000)} Kilometer`;
    tiles.push(tile('Sichtweite', txt, visibilityLevel(vis), speech));
  } else tiles.push(tile('Sichtweite', '–'));

  // Luftqualität (lange Kachel)
  tiles.push(aqiTile());

  // Sonne und Mond kommen in ein zweites Raster unter dem Pollenflug
  const split = tiles.length;

  // Sonnenauf- und -untergang
  const sun = pos?.lat != null ? sunTimes(new Date(), pos.lat, pos.lon) : null;
  if (sun) {
    const len = Math.round((sun.set - sun.rise) / 60e3);
    tiles.push(tile('Sonnenaufgang', fmtTime(sun.rise), `Tag ${Math.floor(len / 60)} Std ${len % 60} Min`, `${fmtTime(sun.rise)} Uhr`));
    const now = Date.now();
    const rest = Math.round((sun.set - now) / 60e3);
    const note = now < sun.rise ? '' : rest > 0 ? `in ${fmtDur(rest)}` : 'bereits untergegangen';
    tiles.push(tile('Sonnenuntergang', fmtTime(sun.set), note, `${fmtTime(sun.set)} Uhr`));
  }

  // Mond: Auf-/Untergang heute, Phase (Grafik aus dem früheren Kopfzeilen-Symbol)
  if (pos?.lat != null) {
    const mt = moonTimes(new Date(), pos.lat, pos.lon);
    const none = mt.alwaysUp ? 'heute ganztägig sichtbar' : mt.alwaysDown ? 'heute nicht sichtbar' : '';
    tiles.push(mt.rise ? tile('Mondaufgang', fmtTime(mt.rise), '', `${fmtTime(mt.rise)} Uhr`) : tile('Mondaufgang', '–', none || 'heute kein Aufgang'));
    tiles.push(mt.set ? tile('Monduntergang', fmtTime(mt.set), '', `${fmtTime(mt.set)} Uhr`) : tile('Monduntergang', '–', none || 'heute kein Untergang'));
  }
  const p = moonPhase();
  const pct = Math.round(moonIllumination(p) * 100);
  const full = nextFullMoon();
  const fullStr = full.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const nm = phaseName(p);
  const isFull = nm === 'Vollmond';
  tiles.push(`<div class="tile wide moon-tile" role="group" aria-label="Mondphase: ${nm}, ${pct} Prozent beleuchtet${isFull ? '' : `, nächster Vollmond ${fullStr}`}">`
    + `${moonSvg(p)}<div aria-hidden="true"><div class="tile-title">Mondphase</div><div class="moon-name">${nm}</div>`
    + `<div class="tile-note">${pct} % beleuchtet${isFull ? '' : ` · Vollmond ${fullStr}`}</div></div></div>`);

  $('#wxTiles').innerHTML = tiles.slice(0, split).join('');
  $('#wxTiles2').innerHTML = tiles.slice(split).join('');
  renderPollen();
  animateReveal(true);
}

// ---------------------------------------------------------------------------
// Standort
function setLoc(loc) {
  S.loc = loc;
  store.set('loc', loc);
  $('#locName').textContent = loc.name || 'Mein Standort';
  renderHeaderWeather();
  S.points = [];
  if (map) { meMarker.setLatLng(markerPos(loc)); map.setView(markerPos(loc), map.getZoom()); }
  renderDots();
  load();
  pushSync().catch((e) => console.warn(e));
}

// Favoriten und zuletzt gesuchte Orte (nur auf dem Gerät gespeichert)
const placeKey = (p) => `${(+p.lat).toFixed(2)},${(+p.lon).toFixed(2)}`;
const RECENT_MAX = 3;
const FAV_MAX = 10;
function rememberPlace(p) {
  const k = placeKey(p);
  const rec = store.get('recentPlaces', []).filter((x) => placeKey(x) !== k);
  store.set('recentPlaces', [p, ...rec].slice(0, RECENT_MAX + FAV_MAX));
}
function toggleFav(p) {
  const k = placeKey(p);
  const favs = store.get('favPlaces', []);
  const has = favs.some((x) => placeKey(x) === k);
  if (!has && favs.length >= FAV_MAX) { toast(`Höchstens ${FAV_MAX} Favoriten`); return; }
  store.set('favPlaces', has ? favs.filter((x) => placeKey(x) !== k) : [...favs, p]);
  renderPlaces();
  renderDots();
}
// Regen-Alarm hängt immer am letzten GPS-Standort; nur wenn es nie einen gab, am in den Einstellungen
// gewählten Ort. Ein angezeigter Favorit oder Suchort wird nie zum Alarm-Ort (Regel und Test: alarm-ort.js).
function alarmLoc() { return alarmLocFrom({ gpsLoc: store.get('gpsLoc', null), homeLoc: store.get('homeLoc', null), loc: S.loc }); }
function choosePlace(p) {
  rememberPlace(p);
  store.set('homeLoc', { lat: p.lat, lon: p.lon, name: p.name });
  $('#locSheet').close();
  $('#search').value = '';
  $('#results').innerHTML = '';
  renderPlaces();
  setLoc({ lat: p.lat, lon: p.lon, name: p.name, gps: false });
}
const STAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .7-4.4 4.1 1.2 5.9L12 16.5l-5.4 2.9 1.2-5.9-4.4-4.1 6-.7Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function placeRow(p, fav) {
  const cur = S.loc && !S.loc.gps && placeKey(S.loc) === placeKey(p);
  return `<li class="place${cur ? ' current' : ''}"><button type="button" class="place-pick" data-k="${placeKey(p)}"${cur ? ' aria-current="true"' : ''}>`
    + `${esc(p.name)}${p.sub ? `<small>${esc(p.sub)}</small>` : ''}${cur ? '<span class="check" aria-label="ausgewählt">✓</span>' : ''}</button>`
    + `<button type="button" class="star${fav ? ' on' : ''}" data-fav="${placeKey(p)}" aria-pressed="${fav}" aria-label="${esc(p.name)} ${fav ? 'aus Favoriten entfernen' : 'als Favorit merken'}">${STAR}</button></li>`;
}
function renderPlaces() {
  const el = $('#places');
  const searching = $('#search').value.trim().length >= 2;
  const favs = store.get('favPlaces', []);
  const favKeys = new Set(favs.map(placeKey));
  const rec = store.get('recentPlaces', []).filter((p) => !favKeys.has(placeKey(p))).slice(0, RECENT_MAX);
  el.hidden = searching || (!favs.length && !rec.length);
  el.innerHTML = (favs.length ? `<h3 class="group-title">Favoriten</h3><ul class="group results places">${favs.map((p) => placeRow(p, true)).join('')}</ul>` : '')
    + (rec.length ? `<h3 class="group-title">Zuletzt verwendet</h3><ul class="group results places">${rec.map((p) => placeRow(p, false)).join('')}</ul>` : '');
  const all = [...favs, ...rec];
  el.onclick = (ev) => {
    const star = ev.target.closest('[data-fav]');
    if (star) { const p = all.find((x) => placeKey(x) === star.dataset.fav); if (p) toggleFav(p); return; }
    const pick = ev.target.closest('[data-k]');
    if (pick) { const p = all.find((x) => placeKey(x) === pick.dataset.k); if (p) choosePlace(p); }
  };
}

// Blättern auf „Jetzt“: Mein Standort (GPS) und die Favoriten; ein gerade gewählter Ort, der kein Favorit ist,
// steht als letzte Seite dahinter. Ohne Favoriten gibt es nichts zu blättern.
function placePages() {
  const favs = store.get('favPlaces', []);
  if (!favs.length) return [];
  const pages = [{ gps: true, name: store.get('gpsLoc', null)?.name || 'Mein Standort' }, ...favs];
  if (S.loc && !S.loc.gps && !favs.some((f) => placeKey(f) === placeKey(S.loc))) pages.push({ lat: S.loc.lat, lon: S.loc.lon, name: S.loc.name, extra: true });
  return pages;
}
function pageIndex(pages) {
  if (!S.loc || S.loc.gps) return 0;
  const i = pages.findIndex((p) => !p.gps && placeKey(p) === placeKey(S.loc));
  return i < 0 ? 0 : i;
}
const ARROW_DOT = '<svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M9.2.8 1 4.3l3.4 1.3L5.7 9Z" fill="currentColor"/></svg>';
function renderDots() {
  const el = $('#pageDots');
  if (!el) return;
  const pages = placePages();
  document.body.classList.toggle('has-pages', pages.length > 1);
  el.hidden = pages.length < 2;
  if (pages.length < 2) { el.innerHTML = ''; return; }
  const cur = pageIndex(pages);
  el.innerHTML = pages.map((p, i) => `<button type="button" role="tab" data-page="${i}" aria-selected="${i === cur}" aria-label="${esc(p.gps ? 'Mein Standort' : p.name)}" class="${p.extra ? 'extra' : ''}">${p.gps ? ARROW_DOT : '<i></i>'}</button>`).join('');
}
function goPage(p) {
  if (p.gps) {
    const g = store.get('gpsLoc', null);
    if (g) setLoc({ ...g, gps: true });
    locate({ interactive: !g });
  } else setLoc({ lat: p.lat, lon: p.lon, name: p.name, gps: false });
}
// Wechsel mit Gleiten: alter Ort gleitet hinaus, neuer herein (dir 1 = nach links weiter)
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let paging = false;
async function switchPage(i, dir) {
  const pages = placePages();
  if (paging || !pages[i]) return;
  const view = $('#view-now');
  const set = (x, o, anim) => { view.classList.toggle('swipe-anim', anim); view.style.setProperty('--sx', `${x}px`); view.style.opacity = String(o); };
  if (reduceMotion.matches) { goPage(pages[i]); set(0, 1, false); return; }
  paging = true;
  const W = view.clientWidth;
  set(-dir * W * 0.5, 0, true);
  await new Promise((r) => setTimeout(r, 170));
  goPage(pages[i]);
  set(dir * W * 0.35, 0, false);
  void view.offsetWidth;
  set(0, 1, true);
  setTimeout(() => { view.classList.remove('swipe-anim'); paging = false; }, 230);
}
function setupPlaceSwipe() {
  const view = $('#view-now');
  $('#pageDots').addEventListener('click', (e) => {
    const b = e.target.closest('[data-page]');
    if (!b) return;
    const pages = placePages();
    const cur = pageIndex(pages), i = +b.dataset.page;
    if (i !== cur) switchPage(i, i > cur ? 1 : -1);
  });
  let x0 = null, y0 = 0, mode = null, dx = 0, t0 = 0, edge = false;
  const set = (x, anim) => { view.classList.toggle('swipe-anim', anim); view.style.setProperty('--sx', `${x}px`); view.style.opacity = String(1 - Math.min(0.4, Math.abs(x) / 700)); };
  view.addEventListener('touchstart', (e) => {
    x0 = null;
    if (paging || e.touches.length !== 1 || e.target.closest('.chart') || placePages().length < 2) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; mode = null; dx = 0; t0 = Date.now();
  }, { passive: true });
  view.addEventListener('touchmove', (e) => {
    if (x0 == null) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!mode) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      mode = Math.abs(mx) > Math.abs(my) * 1.2 && !view.classList.contains('pulling') ? 'h' : 'v';
      if (mode === 'h') view.dataset.swipe = 'h';
    }
    if (mode !== 'h') return;
    e.preventDefault();
    const pages = placePages(), i = pageIndex(pages);
    edge = (mx > 0 && i === 0) || (mx < 0 && i === pages.length - 1);
    dx = edge ? mx * 0.25 : mx;     // am Rand: Gummiband
    set(dx, false);
  }, { passive: false });
  const end = () => {
    if (x0 == null) return;
    x0 = null;
    delete view.dataset.swipe;
    if (mode !== 'h') return;
    const v = Math.abs(dx) / Math.max(1, Date.now() - t0);
    const go = !edge && (Math.abs(dx) > 70 || (v > 0.5 && Math.abs(dx) > 30));
    if (!go) { set(0, true); setTimeout(() => view.classList.remove('swipe-anim'), 230); return; }
    const pages = placePages(), dir = dx < 0 ? 1 : -1;
    switchPage(pageIndex(pages) + dir, dir);
  };
  view.addEventListener('touchend', end);
  view.addEventListener('touchcancel', end);
}

async function reverseName(lat, lon) {
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=de`);
    const j = await r.json();
    return j.city || j.locality || j.principalSubdivision || '';
  } catch { return ''; }
}

function locate({ interactive = false } = {}) {
  if (!('geolocation' in navigator)) { if (interactive) banner('geo', 'Kein Standort verfügbar', 'Dieses Gerät liefert keinen Standort – such dir einen Ort aus.'); return; }
  navigator.geolocation.getCurrentPosition(
    async (p) => {
      // Datensparsam: Für alle Anfragen wird die Position auf 0,01° gerundet (≈ 1,1 km Nord-Süd, ≈ 0,7 km Ost-West).
      // Das Radar rechnet ohnehin mit 1-km-Zellen und mittelt über 3×3 km – die Prognose bleibt gleich.
      // Die genaue Position (exact) bleibt auf dem Gerät und setzt nur den Punkt auf der Karte.
      hideBanner('geo');
      const exact = { lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5) };
      const lat = round2(exact.lat);
      const lon = round2(exact.lon);
      const prev = S.loc;
      const moved = !prev || !prev.gps || Math.hypot(prev.lat - lat, prev.lon - lon) > 0.005;
      const gpsPrev = store.get('gpsLoc', null);
      if (moved) {
        const next = { lat, lon, exact, name: prev?.gps ? prev.name : (gpsPrev?.name || 'Mein Standort'), gps: true };
        store.set('gpsLoc', { ...next }); // vor setLoc, damit dessen pushSync schon den neuen Alarm-Ort meldet
        setLoc(next);
      } else {
        S.loc.exact = exact;
        store.set('loc', S.loc);
        meMarker?.setLatLng(markerPos(S.loc));
      }
      store.set('gpsLoc', { ...S.loc });
      const name = await reverseName(lat, lon);
      if (name && S.loc?.gps) {
        S.loc.name = name;
        store.set('loc', S.loc);
        store.set('gpsLoc', { ...S.loc });
        $('#locName').textContent = name; renderHeaderWeather();
        if (moved) { store.set('pushSig', ''); pushSync().catch((e) => console.warn(e)); }
      }
      renderDots();
    },
    () => {
      if (interactive || !S.loc) {
        openSheet();
        banner('geo', 'Standort nicht freigegeben', 'Such dir einen Ort aus oder erlaube den Standort in den iPhone-Einstellungen.');
      }
    },
    { enableHighAccuracy: false, maximumAge: 5 * 60e3, timeout: 12e3 }
  );
}

async function refreshGpsQuietly() {
  if (!('geolocation' in navigator) || !store.get('gpsLoc', null) || S.loc?.gps) return;
  try { if ((await navigator.permissions?.query({ name: 'geolocation' }))?.state !== 'granted') return; } catch { return; }
  navigator.geolocation.getCurrentPosition(async (p) => {
    const exact = { lat: +p.coords.latitude.toFixed(5), lon: +p.coords.longitude.toFixed(5) };
    const lat = round2(exact.lat), lon = round2(exact.lon);
    const g = store.get('gpsLoc', null);
    if (g && Math.hypot(g.lat - lat, g.lon - lon) <= 0.005) return;
    const name = (await reverseName(lat, lon)) || g?.name || 'Mein Standort';
    store.set('gpsLoc', { lat, lon, exact, name, gps: true });
    pushSync().catch((e) => console.warn(e));
  }, () => {}, { enableHighAccuracy: false, maximumAge: 10 * 60e3, timeout: 12e3 });
}

function openSheet() {
  const d = $('#locSheet');
  // Bisher gewählten Suchort einmalig übernehmen, damit „Zuletzt verwendet“ nicht leer startet
  if (S.loc && !S.loc.gps && !store.get('recentPlaces', []).length) rememberPlace({ lat: S.loc.lat, lon: S.loc.lon, name: S.loc.name });
  renderPlaces();
  if (!d.open) d.showModal();
}

// Sheet mit Animation schließen (Fertig, Wischen, Tippen auf den Hintergrund, Esc).
function closeSheet(d = $('#locSheet')) {
  if (!d.open || d.classList.contains('closing')) return;
  d.classList.add('closing');
  const done = () => {
    if (!d.classList.contains('closing')) return;
    d.classList.remove('closing');
    d.style.transform = '';
    d.close();
  };
  d.addEventListener('animationend', done, { once: true });
  setTimeout(done, 450); // Sicherheitsnetz, falls die Animation ausfällt
}

// Wischen nach unten an Griff und Titel schließt das Sheet (HIG „Sheets“).
function setupSheetGestures(d, handles) {
  let id = null, y0 = 0, dy = 0, t0 = 0;
  const start = (e) => {
    if (e.target.closest('button')) return; // „Fertig“ bleibt antippbar
    id = e.pointerId; y0 = e.clientY; dy = 0; t0 = e.timeStamp;
    d.classList.add('dragging');
    e.currentTarget.setPointerCapture(id);
  };
  const move = (e) => {
    if (e.pointerId !== id) return;
    dy = Math.max(0, e.clientY - y0);
    d.style.transform = `translateY(${dy}px)`;
  };
  const end = (e) => {
    if (e.pointerId !== id) return;
    id = null;
    d.classList.remove('dragging');
    const speed = dy / Math.max(1, e.timeStamp - t0);
    if (dy > 120 || (speed > 0.6 && dy > 30)) closeSheet(d);
    else d.style.transform = '';
  };
  for (const el of handles) {
    el.addEventListener('pointerdown', start);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }
  d.addEventListener('click', (e) => { if (e.target === d && e.clientY < d.getBoundingClientRect().top) closeSheet(d); });
  d.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(d); });
  d.querySelector('.done').addEventListener('click', (e) => { e.preventDefault(); closeSheet(d); });
}

// Wie bei iOS-Sheets: Steht der Inhalt ganz oben, zieht ein Wischen nach unten an beliebiger Stelle
// das ganze Blatt mit. Ist der Inhalt gescrollt oder geht die erste Bewegung nach oben bzw. zur Seite,
// scrollt er wie gewohnt. Tippen (z. B. Warnungen aufklappen) bleibt unberührt: ein kurzer Zug federt
// zurück, geschlossen wird erst ab 120 px oder schnellem Wischen. Touch-Events statt Pointer-Events, weil nur sie das Scrollen per
// preventDefault abfangen können.
function setupSheetPull(d, handles) {
  let y0 = 0, x0 = 0, t0 = 0, dy = 0, mode = null; // null = offen, 'drag' = Blatt zieht, 'scroll' = Inhalt scrollt
  d.addEventListener('touchstart', (e) => {
    mode = e.touches.length > 1 || handles.some((h) => h.contains(e.target)) ? 'scroll' : null;
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; t0 = e.timeStamp; dy = 0;
  }, { passive: true });
  d.addEventListener('touchmove', (e) => {
    if (mode === 'scroll' || d.classList.contains('closing')) return;
    const ddy = e.touches[0].clientY - y0, ddx = e.touches[0].clientX - x0;
    if (!mode) {
      if (!ddy && !ddx) return;
      // Sofort bei der ersten Bewegung entscheiden: iOS-Safari übernimmt sonst das Scrollen,
      // danach lässt sich die Geste nicht mehr abfangen (touchmove ist dann nicht mehr cancelable).
      if (ddy > 0 && ddy >= Math.abs(ddx) && d.scrollTop <= 0 && e.cancelable) {
        mode = 'drag';
        d.classList.add('dragging');
      } else { mode = 'scroll'; return; }
    }
    e.preventDefault();
    dy = Math.max(0, e.touches[0].clientY - y0);
    d.style.transform = `translateY(${dy}px)`;
  }, { passive: false });
  const end = (e) => {
    if (mode !== 'drag') { mode = null; return; }
    mode = null;
    d.classList.remove('dragging');
    const speed = dy / Math.max(1, e.timeStamp - t0);
    if (e.type === 'touchend' && (dy > 120 || (speed > 0.6 && dy > 30))) closeSheet(d);
    else d.style.transform = '';
  };
  d.addEventListener('touchend', end);
  d.addEventListener('touchcancel', end);
}

function setupSheet() {
  const locHandles = [$('#sheetBar'), $('#setTitle')];
  setupSheetGestures($('#locSheet'), locHandles);
  setupSheetPull($('#locSheet'), locHandles);
  const wx = $('#wxSheet');
  const wxHandles = [wx.querySelector('.sheet-bar'), $('#wxTitle'), $('#wxNow')];
  setupSheetGestures(wx, wxHandles);
  setupSheetPull(wx, wxHandles);
  // Datenschutzerklärung und Impressum: Blatt über den Einstellungen, „Fertig“ führt zurück
  for (const [btn, id] of [['#privacyBtn', 'privacySheet'], ['#imprintBtn', 'imprintSheet']]) {
    const d = document.getElementById(id);
    const handles = [d.querySelector('.sheet-bar'), d.querySelector('h2')];
    setupSheetGestures(d, handles);
    setupSheetPull(d, handles);
    $(btn).addEventListener('click', () => {
      d.scrollTop = 0;
      if (!d.open) d.showModal();
      d.querySelector('h2').focus();
    });
  }
  $('#infoBtn').addEventListener('click', openWxSheet);
  $('#setBtn').addEventListener('click', openSheet);
  $('#useGps').addEventListener('click', () => { $('#locSheet').close(); locate({ interactive: true }); });
  let t;
  let ctrl;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(t);
    const q = e.target.value.trim();
    renderPlaces();
    if (q.length < 2) { $('#results').innerHTML = ''; return; }
    t = setTimeout(async () => {
      ctrl?.abort();
      ctrl = new AbortController();
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=de&format=json`, { signal: ctrl.signal });
        const j = await r.json();
        const list = j.results || [];
        $('#results').innerHTML = list.length
          ? list.map((p, i) => `<li><button type="button" data-i="${i}">${esc(p.name)}<small>${esc([p.admin1 !== p.name ? p.admin1 : '', p.country_code].filter(Boolean).join(', '))}</small></button></li>`).join('')
          : '<li class="meta" style="text-align:left">Nix gefunden.</li>';
        $('#results').onclick = (ev) => {
          const b = ev.target.closest('button[data-i]');
          if (!b) return;
          const p = list[+b.dataset.i];
          choosePlace({ lat: p.latitude, lon: p.longitude, name: p.name, sub: [p.admin1 !== p.name ? p.admin1 : '', p.country_code].filter(Boolean).join(', ') });
        };
      } catch { /* abgebrochen */ }
    }, 280);
  });
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------------------
// Radar-Karte
let map = null;
let meMarker = null;
let mapData = null; // { radar, overlays, frames, nowIndex }
let frameIndex = 0;
let playTimer = null;
let angehalten = false;  // per Knopf angehalten: der nächste Druck springt auf „Jetzt“
let mapBuildId = 0;

function initMap() {
  const [lat, lon] = S.loc ? markerPos(S.loc) : [51.16, 10.45];
  map = L.map('map', { zoomControl: false, attributionControl: true, minZoom: 5, maxZoom: 13, zoomSnap: 0, zoomAnimationThreshold: 6 }).setView([lat, lon], 8);
  map.createPane('radar').style.zIndex = 450;
  // OpenStreetMap-Standardkacheln (ohne API-Schlüssel). Im Dunkelmodus per CSS-Filter abgedunkelt.
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Radar: <a href="https://www.dwd.de/">DWD</a> via <a href="https://brightsky.dev/">Bright Sky</a>',
  }).addTo(map);
  map.attributionControl.setPrefix(false);
  meMarker = L.marker([lat, lon], { icon: L.divIcon({ className: '', html: '<div class="me"></div>', iconSize: [18, 18] }), interactive: false, keyboard: false }).addTo(map);

  let panTimer;
  map.on('moveend', () => {
    // Leaflet überhört einen neuen Zoom während der laufenden Zoom-Animation: bei schnellem Tippen danach weiterfahren
    if (umkreisZiel && Math.abs(map.getZoom() - umkreisZoom(umkreisZiel)) > 0.01) { showUmkreis(umkreisZiel); return; }
    umkreisZiel = null;
    clearTimeout(panTimer);
    panTimer = setTimeout(() => { if (!S.loading) refreshMapRadar(); }, 500);   // load() ruft am Ende selbst auf
  });
  map.on('zoomend resize', renderUmkreis);
  showUmkreis(UMKREIS_START, false);
  refreshMapRadar();
}

// Umkreis-Knopf (wie in der Miniregen-App): Jeder Tipp schaltet eine Stufe weiter, nach der größten kommt die kleinste.
// Umkreis = Halbmesser in km um den Ort, der ganz auf den Bildschirm passt. Beim Zoomen mit den Fingern zählt er mit.
const UMKREIS = [5, 60, 100, 200];
const UMKREIS_START = 60;
let umkreisZiel = null;   // Stufe, zu der die Karte gerade fährt
/** Meter je Pixel bei Zoomstufe 0, mal halbe Bildschirmbreite (bzw. -höhe im Querformat) */
const umkreisBasis = () => {
  const { x, y } = map.getSize();
  return (40075017 / 256) * Math.cos(((S.loc?.lat ?? map.getCenter().lat) * Math.PI) / 180) * (Math.min(x, y) / 2);
};
const umkreisNow = () => umkreisBasis() / 2 ** map.getZoom() / 1000;
const umkreisZoom = (km) => Math.min(map.getMaxZoom(), Math.log2(umkreisBasis() / (km * 1000)));
function renderUmkreis() {
  const r = umkreisZiel ?? umkreisNow();
  const km = r < 9.5 ? Math.round(r) : r < 97 ? Math.round(r / 5) * 5 : Math.round(r / 10) * 10;
  $('#umkreis b').textContent = `${km} km`;
  $('#umkreis').setAttribute('aria-label', `Umkreis ${km} Kilometer, ändern`);
}
function showUmkreis(km, animate = !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  map.setView(S.loc ? markerPos(S.loc) : map.getCenter(), umkreisZoom(km), { animate });
  renderUmkreis();
}
function nextUmkreis() {
  const now = umkreisZiel ?? umkreisNow();
  umkreisZiel = UMKREIS.find((r) => r > now * 1.1) ?? UMKREIS[0];
  showUmkreis(umkreisZiel);
}

/** Deckt dieser Radarausschnitt die sichtbare Karte ab (bis auf einen schmalen Rand)? */
function coversMap(radar) {
  const b = map.getBounds(), { lat, lon } = radar.center;
  const dy = Math.max(b.getNorth() - lat, lat - b.getSouth()) * 111;
  const dx = Math.max(b.getEast() - lon, lon - b.getWest()) * 111 * Math.cos((lat * Math.PI) / 180);
  return Math.max(dx, dy) * 0.9 <= radar.radius;
}
let mapCtrl = null;
/** Karte bewegt oder neue Daten: Reicht das Radar am eigenen Ort? Sonst passenden Ausschnitt holen. */
async function refreshMapRadar() {
  if (!S.radar) return;
  const home = coversMap(S.radar);
  if (home || !mapData) {
    mapCtrl?.abort();
    if (mapData?.radar !== S.radar) setMapData(S.radar);
    if (home) return;
  }
  const c = map.getCenter();
  if (!document.body.classList.contains('on-radar') || !insideGrid(c.lat, c.lng)) return;
  if (mapData && mapData.radar.fetchedAt >= S.radar.fetchedAt && coversMap(mapData.radar)) return;
  mapCtrl?.abort();
  const { signal } = (mapCtrl = new AbortController());
  const b = map.getBounds();
  const half = Math.max(map.distance(c, [b.getNorth(), c.lng]), map.distance(c, [c.lat, b.getEast()]));
  const distance = Math.round(Math.min(700e3, Math.max(200e3, half * 1.15)));
  try {
    const r = await fetchRadar(c.lat, c.lng, { signal, distance });
    if (!signal.aborted) setMapData(r);
  } catch (e) { if (!signal.aborted) console.warn(e); }
}

// Radar-Zeitleiste: letzte Stunde + eine Stunde Vorhersage.
const MAP_PAST_MS = 62 * 60e3;
const MAP_FUTURE_MS = 62 * 60e3;

async function setMapData(fullRadar) {
  const id = ++mapBuildId;
  const t0 = Date.now();
  const radar = { ...fullRadar, frames: fullRadar.frames.filter((f) => f.time >= t0 - MAP_PAST_MS && f.time <= t0 + MAP_FUTURE_MS) };
  if (!radar.frames.length) return;
  const { bounds, urls } = await buildImages(radar);
  if (id !== mapBuildId) { urls.forEach(URL.revokeObjectURL); return; }
  // Alle Bilder vorladen, bevor wir umschalten – kein Flackern, keine Lücken.
  await Promise.all(urls.map((u) => { const im = new Image(); im.src = u; return im.decode().catch(() => {}); }));
  if (id !== mapBuildId) { urls.forEach(URL.revokeObjectURL); return; }

  const wasPlaying = !!playTimer;
  const prevRel = mapData ? frameIndex - mapData.nowIndex : 0;
  if (mapData) {
    mapData.overlays.forEach((o) => map.removeLayer(o));
    mapData.urls.forEach(URL.revokeObjectURL);
  }
  const overlays = urls.map((u) => L.imageOverlay(u, bounds, { pane: 'radar', opacity: 0, interactive: false, className: 'radar-layer' }).addTo(map));
  const frames = radar.frames.map((f) => ({ time: f.time, observed: f.observed }));
  const now = Date.now();
  let nowIndex = 0;
  frames.forEach((f, i) => { if (f.time <= now) nowIndex = i; });
  mapData = { radar: fullRadar, overlays, urls, frames, nowIndex };

  const scrub = $('#scrub');
  scrub.max = String(frames.length - 1);
  const firstFc = frames.findIndex((f) => !f.observed);
  const pct = (i) => (frames.length > 1 ? (i / (frames.length - 1)) * 100 : 0);
  $('#future').style.left = firstFc < 0 ? '100%' : `${pct(firstFc - 0.5)}%`;
  $('#nowmark').style.left = `calc(${pct(nowIndex)}% - 1px)`;
  const labels = document.querySelector('.scrub-labels');
  labels.innerHTML = `<span>${fmtTime(frames[0].time)}</span><span class="now-label" style="left:${pct(nowIndex)}%">Jetzt</span><span>${fmtTime(frames[frames.length - 1].time)}</span>`;

  showFrame(Math.max(0, Math.min(frames.length - 1, nowIndex + (wasPlaying ? 0 : prevRel))));
}

function showFrame(i) {
  if (!mapData) return;
  const { overlays, frames } = mapData;
  overlays[frameIndex]?.setOpacity(0);
  frameIndex = i;
  overlays[i].setOpacity(1);
  $('#scrub').value = String(i);
  const f = frames[i];
  const rel = Math.round((f.time - Date.now()) / 60e3);
  const box = $('#radarTime');
  box.querySelector('b').textContent = fmtTime(f.time);
  let label;
  if (i === mapData.nowIndex) label = 'Jetzt';
  else if (rel < 0) label = `vor ${fmtDur(-rel)}`;
  else label = `Vorhersage · in ${fmtDur(rel)}`;
  box.querySelector('span').textContent = label;
  box.classList.toggle('is-fc', !f.observed);
}

function play() {
  if (!mapData) return;
  angehalten = false;
  $('#play').classList.add('playing');
  $('#play').setAttribute('aria-label', 'Anhalten');
  let hold = 0;
  if (frameIndex >= mapData.frames.length - 1) showFrame(0);
  playTimer = setInterval(() => {
    const last = mapData.frames.length - 1;
    if (frameIndex >= last) {
      if (++hold < 4) return;
      hold = 0;
      showFrame(0);
    } else showFrame(frameIndex + 1);
  }, 380);
}
function pause() {
  clearInterval(playTimer);
  playTimer = null;
  angehalten = false;
  $('#play').classList.remove('playing');
  $('#play').setAttribute('aria-label', 'Abspielen');
}

function setupRadarControls() {
  // Erster Druck startet, zweiter hält an, dritter springt auf „Jetzt“. Regler ziehen oder Tab-Wechsel beginnt von vorn.
  $('#play').addEventListener('click', () => {
    if (playTimer) {
      pause();
      angehalten = frameIndex !== mapData.nowIndex;   // steht er schon auf „Jetzt“, startet der nächste Druck wieder
      if (angehalten) $('#play').setAttribute('aria-label', 'Zurück zu Jetzt');
    } else if (angehalten) {
      pause();
      showFrame(mapData.nowIndex);
    } else play();
  });
  $('#scrub').addEventListener('input', (e) => { pause(); showFrame(+e.target.value); });
  $('#recenter').addEventListener('click', () => {
    if (!S.loc || !map) return;
    umkreisZiel = UMKREIS_START;
    showUmkreis(UMKREIS_START);
  });
  $('#umkreis').addEventListener('click', () => { if (map) nextUmkreis(); });
}

// ---------------------------------------------------------------------------
// Tabs
function showView(name) {
  document.querySelectorAll('.tabs [role="tab"]').forEach((b) => {
    const on = b.dataset.view === name;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', String(on));
  });
  $('.tabs').classList.toggle('second', name === 'radar');
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${name}`));
  document.body.classList.toggle('on-radar', name === 'radar');
  if (name === 'radar') {
    if (typeof L === 'undefined') { banner('map', 'Karte nicht verfügbar', 'Die Karte konnte nicht geladen werden – prüf die Verbindung.', { label: 'Neu laden', run: () => location.reload() }); return; }
    if (!map) initMap();
    else { map.invalidateSize(); refreshMapRadar(); }
    if (mapData) showFrame(mapData.nowIndex);
  } else {
    hideBanner('map');   // betrifft nur den Radar-Tab
    pause();
    renderChart();
    fitHero();
  }
}

// ---------------------------------------------------------------------------
// Regen-Alarm
// Mit PUSH_URL: echter Hintergrund-Push über den Cloudflare Worker (push-worker/).
// Ohne PUSH_URL: lokale Mitteilung, nur solange die App offen ist.
const PUSH_URL = 'https://rain-radar-push.wschmitza.workers.dev';

function alertSupported() { return 'Notification' in window && 'serviceWorker' in navigator; }
const pushMode = () => !!PUSH_URL && 'PushManager' in window;
const alertOn = () => store.get('alert', false) && alertSupported() && Notification.permission === 'granted';

function renderAlertBtn() {
  const on = alertOn();
  $('#alertBtn').setAttribute('aria-checked', String(on));
}

function b64uToBytes(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
async function pushPost(path, body) {
  const r = await fetch(PUSH_URL.replace(/\/$/, '') + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`Push-Server ${r.status}`);
  return r.json();
}

/** Meldet das iPhone (mit aktuellem Ort) beim Push-Server an bzw. aktualisiert den Ort. */
async function pushSync({ test = false } = {}) {
  if (!pushMode() || !alertOn() || !alarmLoc()) return;
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const r = await fetch(PUSH_URL.replace(/\/$/, '') + '/vapid');
    const { publicKey } = await r.json();
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(publicKey) });
  }
  const { lat, lon, name } = alarmLoc();
  const sig = `${sub.endpoint}|${lat}|${lon}`;
  if (!test && store.get('pushSig', '') === sig) return; // nichts geändert
  await pushPost('/subscribe', { subscription: sub.toJSON(), lat, lon, name, lead: ALERT_LEAD_MIN });
  store.set('pushSig', sig);
  if (test) await pushPost('/test', { endpoint: sub.endpoint });
}

async function pushOff() {
  if (!pushMode()) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await pushPost('/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe();
    }
  } finally {
    store.set('pushSig', '');
  }
}

async function toggleAlert() {
  if (!alertSupported() || (PUSH_URL && !('PushManager' in window))) {
    toast('Auf dem iPhone: erst „Zum Home-Bildschirm“ hinzufügen, dann klappt’s.');
    return;
  }
  if (alertOn()) {
    store.set('alert', false);
    renderAlertBtn();
    pushOff().catch(() => {});
    toast('Regen-Alarm aus.');
    return;
  }
  const p = await Notification.requestPermission();
  if (p !== 'granted') { banner('alert', 'Mitteilungen blockiert', 'Erlaube Mitteilungen für Regenzeit in den iPhone-Einstellungen.'); store.set('alert', false); renderAlertBtn(); return; }
  store.set('alert', true);
  renderAlertBtn();
  if (pushMode()) {
    try {
      await pushSync({ test: true });
      hideBanner('alert');
      toast('Test-Nachricht ist unterwegs – ab jetzt warne ich auch bei geschlossener App.');
    } catch (e) {
      console.error(e);
      banner('alert', 'Regen-Alarm nicht eingeschaltet', 'Der Push-Dienst ist gerade nicht erreichbar.', { label: 'Erneut', run: toggleAlert });
      store.set('alert', false);
      renderAlertBtn();
    }
  } else {
    toast(`Ich melde mich ${ALERT_LEAD_MIN} Min vor dem Regen.`);
    checkAlert();
  }
}

/** Lokale Mitteilung – nur ohne Push-Server (sonst gäbe es doppelte Nachrichten). */
async function checkAlert() {
  if (pushMode()) return;
  const a = S.analysis;
  if (!a || a.kind !== 'coming' || a.startIn > ALERT_LEAD_MIN) return;
  if (!alertOn()) return;
  // nur für den Alarm-Ort, nicht für einen gerade angesehenen Favoriten
  const al = alarmLoc();
  if (!S.loc || !al || placeKey(al) !== placeKey(S.loc)) return;
  const key = `${S.loc?.lat},${S.loc?.lon},${Math.round(a.startTime / 15 / 60e3)}`;
  if (store.get('alertKey', '') === key) return;
  store.set('alertKey', key);
  const lvl = intensity(a.peak);
  const reg = await navigator.serviceWorker.ready;
  reg.showNotification(`${ADJ[lvl.key]} ${PWORD[eventType(a)]} in ${a.startIn} Min`, {
    body: `${S.loc?.name ?? ''}: ab ${fmtTime(a.startTime)}${a.openEnd ? '' : `, etwa ${fmtDur(a.duration)}`}.`,
    tag: 'rain',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
  });
}

// ---------------------------------------------------------------------------
let toastTimer;
function toast(msg) {
  const t = $('#toast');
  // Bei geöffnetem Einstellungsblatt (Regen-Alarm) muss die Meldung im Blatt liegen, sonst verdeckt es sie.
  const host = $('#locSheet').open ? $('#locSheet') : document.body;
  if (t.parentNode !== host) host.appendChild(t);
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

// ---------------------------------------------------------------------------
// Banner für wichtige Fehler (HIG: Probleme, die Handeln erfordern, nicht nur kurz einblenden).
// Bleibt stehen, bis das Problem behoben ist (hideBanner mit derselben Kennung) oder es geschlossen wird.
let bannerKey = null;
let bannerAction = null;
function banner(key, title, msg, action) {
  const b = $('#banner');
  const host = $('#locSheet').open ? $('#locSheet').querySelector('.sheet-inner') : document.body;
  if (b.parentNode !== host) host.insertBefore(b, host === document.body ? null : host.children[1]);
  bannerKey = key;
  bannerAction = action?.run || null;
  b.dataset.level = action?.level || '';
  $('#bannerTitle').textContent = title;
  $('#bannerMsg').textContent = msg;
  const act = $('#bannerAct');
  act.hidden = !action;
  act.textContent = action?.label || '';
  b.classList.remove('closing');
  b.hidden = true; void b.offsetWidth; b.hidden = false;   // Einblendung neu starten, damit VoiceOver neu vorliest
  $('#toast').classList.remove('show');
}
function hideBanner(key) {
  const b = $('#banner');
  if (b.hidden || (key && key !== bannerKey)) return;
  bannerKey = null;
  b.classList.add('closing');
  setTimeout(() => { if (b.classList.contains('closing')) { b.hidden = true; b.classList.remove('closing'); } }, 200);
}
function setupBanner() {
  $('#bannerClose').addEventListener('click', () => { if (bannerKey === 'unwetter') dismissAlerts(); hideBanner(); });
  $('#bannerAct').addEventListener('click', () => { if (bannerKey === 'unwetter') dismissAlerts(); const run = bannerAction; hideBanner(); run?.(); });
  // Beim Schließen des Einstellungsblatts das Banner zurück auf die Hauptseite holen
  $('#locSheet').addEventListener('close', () => {
    const b = $('#banner');
    if (!b.hidden && b.parentNode !== document.body) document.body.appendChild(b);
  });
}

// ---------------------------------------------------------------------------
// Aktualisieren durch Herunterziehen (Jetzt-Bildschirm), wie in iOS-Listen.
// Der Graph behält seine eigene Wischgeste (Zeitpunkt abfahren), dort startet kein Ziehen.
const PTR_MAX = 110;          // weitester Zug (px)
const PTR_TRIGGER = 70;       // ab hier wird beim Loslassen aktualisiert
function setupPullToRefresh() {
  const view = $('#view-now');
  const ptr = $('#ptr');
  const spokes = [...ptr.querySelectorAll('line')];
  let startY = null, dist = 0, busy = false;

  const paint = (d) => {
    view.style.transform = d ? `translateY(${d}px)` : '';
    ptr.style.transform = `translateY(${Math.max(0, d - 40)}px)`;
    ptr.style.opacity = String(Math.min(1, d / 40));
    // Speichen erscheinen nacheinander mit dem Zug (wie UIRefreshControl)
    const n = Math.round(Math.min(1, d / PTR_TRIGGER) * spokes.length);
    spokes.forEach((l, i) => { l.style.opacity = i < n ? String(0.25 + 0.75 * ((i + 1) / spokes.length)) : '0'; });
  };
  const settle = (d) => {
    view.classList.remove('pulling');
    view.classList.add('settle');
    paint(d);
    setTimeout(() => view.classList.remove('settle'), 320);
  };

  view.addEventListener('touchstart', (e) => {
    if (busy || e.touches.length !== 1 || view.scrollTop > 0 || e.target.closest('.chart')) { startY = null; return; }
    startY = e.touches[0].clientY;
    dist = 0;
  }, { passive: true });

  view.addEventListener('touchmove', (e) => {
    if (startY == null || view.dataset.swipe === 'h') return;
    const dy = e.touches[0].clientY - startY;
    if (dy <= 0 || view.scrollTop > 0) { if (dist) { dist = 0; paint(0); } return; }
    e.preventDefault();      // eigenes Ziehen statt Gummiband des Browsers
    view.classList.add('pulling');
    // Widerstand: je weiter, desto zäher
    dist = PTR_MAX * (1 - Math.exp(-dy / (PTR_MAX * 1.6)));
    paint(dist);
  }, { passive: false });

  const end = async () => {
    if (startY == null) return;
    startY = null;
    if (dist < PTR_TRIGGER) { dist = 0; settle(0); return; }
    busy = true;
    settle(50);
    spokes.forEach((l, i) => { l.style.opacity = String(0.25 + 0.75 * ((i + 1) / spokes.length)); });
    ptr.classList.add('spin');
    await manualRefresh();
    ptr.classList.remove('spin');
    dist = 0;
    settle(0);
    busy = false;
  };
  view.addEventListener('touchend', end);
  view.addEventListener('touchcancel', end);
}

// ---------------------------------------------------------------------------
// Regen-Animation (Tropfen an der Scheibe), in den Einstellungen an-/abschaltbar, Standard: an.
// Zum Ausprobieren ohne echten Regen: ?regen=<mm/h>, z. B. …/index.html?regen=8
const RAIN_STATES = ['raining', 'raining-long', 'heavy'];
const forcedKind = (() => { const v = new URLSearchParams(location.search).get('art'); return ['rain', 'sleet', 'snow'].includes(v) ? v : null; })();
const forcedRain = (() => { const v = parseFloat(new URLSearchParams(location.search).get('regen')); return v > 0 ? v : null; })();
// Vorschau per ?regen=<mm/h>: ein erfundener Schauer statt der echten Lage, damit Ansage,
// Kurve und Tropfen zusammenpassen. Regnet seit 20 Min, jetzt mit der gewählten Stärke,
// kurz darauf am stärksten (≈ 1,2-fach) und nach 35 Min vorbei.
function simulatedPoints(mmh) {
  const now = Math.floor(Date.now() / 300e3) * 300e3;
  const k = 1 / Math.sin((Math.PI * 20) / 55);
  const out = [];
  for (let m = -60; m <= 120; m += 5) {
    const v = m > -20 && m < 35 ? mmh * k * Math.sin((Math.PI * (m + 20)) / 55) : 0;
    out.push({ time: now + m * 60e3, observed: m <= 0, mmh: v });
  }
  return out;
}
function syncRain() {
  const a = S.analysis;
  const on = forcedRain != null || RAIN_STATES.includes(document.body.dataset.state);
  const mmh = forcedRain ?? (a ? (a.now >= RAIN_MIN ? a.now : a.peak ?? 0) : 0);
  // Art: Test-Parameter ?art=snow|sleet, sonst aus der Ansage (Regen, Schneeregen, Schnee)
  const kind = forcedKind || (a && a.kind !== 'dry' ? eventType(a) : 'rain');
  rainWindow.set({ on, mmh, kind });
}
function applyAnim() {
  const on = store.get('anim', true) !== false;
  $('#animSwitch').setAttribute('aria-checked', String(on));
  rainWindow.enable(on);
  syncRain();
}
// Sprüche über der Ansage ein-/ausblenden (Standard: an)
function applyTagPref() {
  const on = store.get('sprueche', true) !== false;
  $('#tagSwitch').setAttribute('aria-checked', String(on));
  document.body.classList.toggle('no-tag', !on);
}
function setupAnim() {
  applyTagPref();
  $('#tagSwitch').addEventListener('click', () => {
    store.set('sprueche', store.get('sprueche', true) === false);
    applyTagPref();
  });
  applyAnim();
  $('#animSwitch').addEventListener('click', () => {
    store.set('anim', store.get('anim', true) === false);
    applyAnim();
  });
  const birdOn = () => store.get('flamingo', true) !== false;
  const applyBird = (now) => { $('#birdSwitch').setAttribute('aria-checked', String(birdOn())); flamingo.enable(birdOn(), now); };
  flamingo.mount($('.timeline'), store);
  applyBird(false);
  $('#birdSwitch').addEventListener('click', () => { store.set('flamingo', !birdOn()); applyBird(true); renderChart(); });
  setupTilt();
  compass.setup();
}

// Tropfen folgen der Neigung: Lagesensor (deviceorientation). iOS verlangt seit 13 eine
// Erlaubnis, die nur nach einem Fingertipp abgefragt werden darf.
const needsMotionPermission = () => typeof DeviceOrientationEvent?.requestPermission === 'function';
async function askMotionPermission() {
  if (!needsMotionPermission()) return true;
  try { return (await DeviceOrientationEvent.requestPermission()) === 'granted'; } catch { return false; }
}
function setupTilt() {
  if (!('DeviceOrientationEvent' in window)) return;
  const row = $('#tiltRow'), sw = $('#tiltSwitch');
  row.hidden = false;
  const show = (on) => sw.setAttribute('aria-checked', String(on));
  const on = store.get('tilt', false) === true;
  show(on);
  if (on) {
    rainWindow.tilt(true);
    // Merkt sich iOS die Erlaubnis nicht über einen Neustart hinweg, kommen keine Sensordaten:
    // dann beim ersten Fingertipp erneut fragen.
    if (needsMotionPermission()) {
      let got = false;
      const seen = () => { got = true; };
      addEventListener('deviceorientation', seen, { once: true });
      const retry = async () => {
        if (got || store.get('tilt', false) !== true) return;
        await askMotionPermission();
      };
      document.addEventListener('click', retry, { once: true, capture: true });
    }
  }
  sw.addEventListener('click', async () => {
    const want = sw.getAttribute('aria-checked') !== 'true';
    if (want && !(await askMotionPermission())) {
      banner('motion', 'Bewegung nicht erlaubt', 'Gib „Bewegung und Ausrichtung“ in den Safari-Einstellungen frei.');
      return;
    }
    store.set('tilt', want);
    show(want);
    rainWindow.tilt(want);
  });
}

// Windrose nach Norden ausrichten (Kompass des iPhones). Die ganze Rose samt Pfeil dreht sich so,
// dass N nach Norden zeigt; der Pfeil zeigt dann in die echte Windrichtung. Buchstaben bleiben aufrecht.
// Läuft nur, solange die Windrose auf „Jetzt“ sichtbar ist. Magnetisch Nord (Abweichung in DE ≈ 3–5°, vernachlässigt).
const compass = (() => {
  const LABELS = [[0, -53], [54, 0], [0, 54], [-54, 0]];
  let listening = false, cur = null;
  const on = () => store.get('compass', false) === true;
  const visible = () => on() && !document.hidden && $('#wind').classList.contains('on') && $('#view-now').classList.contains('active');
  const wrap = (d) => ((d + 540) % 360) - 180;          // kürzester Winkel −180…180
  const apply = (h) => {
    $('#windCompass')?.setAttribute('transform', h ? `rotate(${(-h).toFixed(1)})` : '');
    $('#wind').querySelectorAll('.labels text').forEach((t, i) => {
      const [x, y] = LABELS[i];
      if (h) t.setAttribute('transform', `rotate(${h.toFixed(1)} ${x} ${y})`); else t.removeAttribute('transform');
    });
  };
  const heading = (e) => {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number' && !(e.webkitCompassAccuracy < 0)) h = e.webkitCompassHeading;   // iOS
    else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;                                            // Android
    if (h == null) return null;
    const scr = screen.orientation?.angle ?? window.orientation ?? 0;   // Querformat herausrechnen
    return (h + scr + 360) % 360;
  };
  const onEvent = (e) => {
    if (!visible()) { stop(); return; }
    const h = heading(e);
    if (h == null) return;
    // Glätten: Kompasswerte rauschen; kürzester Weg über 0°/360°
    cur = cur == null ? h : (cur + wrap(h - cur) * 0.12 + 360) % 360;
    apply(cur);
  };
  // iOS liefert die Richtung in „deviceorientation“, Android in „deviceorientationabsolute“
  const EVENTS = ['deviceorientation', 'deviceorientationabsolute'];
  function start() { if (!listening) { EVENTS.forEach((n) => addEventListener(n, onEvent)); listening = true; } }
  function stop() { if (listening) { EVENTS.forEach((n) => removeEventListener(n, onEvent)); listening = false; } }
  return {
    update() {
      if (visible()) start(); else stop();
      if (!on()) { cur = null; apply(0); }
    },
    setup() {
      if (!('DeviceOrientationEvent' in window)) return;
      const row = $('#compassRow'), sw = $('#compassSwitch');
      row.hidden = false;
      const show = (v) => sw.setAttribute('aria-checked', String(v));
      show(on());
      // Merkt sich iOS die Erlaubnis nicht über einen Neustart hinweg: beim ersten Fingertipp erneut fragen.
      if (on() && needsMotionPermission()) {
        let got = false;
        addEventListener('deviceorientation', () => { got = true; }, { once: true });
        document.addEventListener('click', async () => { if (!got && on()) await askMotionPermission(); }, { once: true, capture: true });
      }
      sw.addEventListener('click', async () => {
        const want = sw.getAttribute('aria-checked') !== 'true';
        if (want && !(await askMotionPermission())) {
          banner('motion', 'Bewegung nicht erlaubt', 'Gib „Bewegung und Ausrichtung“ in den Safari-Einstellungen frei.');
          return;
        }
        store.set('compass', want);
        show(want);
        this.update();
      });
    },
  };
})();

// ---------------------------------------------------------------------------
// Darstellung: folgt standardmäßig dem System; der Schalter in der Kopfzeile wechselt sofort zwischen
// hell und dunkel. Wer zurück auf die Systemeinstellung schaltet, folgt ihr wieder automatisch.
// Versionsstand der App (gleiche Nummer wie der Cache in sw.js) – unten in den Einstellungen sichtbar
const APP_VERSION = 122;
const darkMq = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const pref = store.get('theme', 'auto');
  const scheme = pref === 'auto' ? (darkMq.matches ? 'dark' : 'light') : pref;
  const changed = document.documentElement.dataset.scheme !== scheme;
  document.documentElement.dataset.scheme = scheme;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.removeAttribute('media'); m.content = bg; });
  const btn = $('#themeBtn');
  btn.setAttribute('aria-label', scheme === 'dark' ? 'Helle Darstellung' : 'Dunkle Darstellung');
  btn.title = scheme === 'dark' ? 'Hell' : 'Dunkel';
  if (changed) renderChart();
}
function setupTheme() {
  $('#appVersion').textContent = `Regenzeit · Version ${APP_VERSION}`;
  applyTheme();
  darkMq.addEventListener?.('change', applyTheme);
  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.scheme === 'dark' ? 'light' : 'dark';
    const system = darkMq.matches ? 'dark' : 'light';
    store.set('theme', next === system ? 'auto' : next);
    applyTheme();
  });
}

// Haptisches Feedback beim Tippen auf die Tab-Leiste und den Hell/Dunkel-Knopf oben rechts. Safari auf dem iPhone kennt navigator.vibrate nicht;
// seit iOS 18 gibt aber ein Schalter-Kontrollkästchen (<input type="checkbox" switch>) beim Antippen einen
// kurzen System-Tick – inzwischen nur noch bei einem echten Fingertipp, nicht bei einem per Skript
// ausgelösten Klick (v95/v96 blieben deshalb stumm). Darum liegt über jedem dieser Knöpfe ein unsichtbares
// Label, das zu einem versteckten Schalter gehört: Der Tipp trifft das Label, Safari schaltet den Schalter
// um und tickt; der Klick läuft wie gewohnt zum Knopf weiter. Android: navigator.vibrate.
function setupTabHaptics() {
  for (const btn of document.querySelectorAll('.tabs button, #themeBtn, #umkreis')) {
    const label = document.createElement('label');
    label.className = 'haptic-hit';
    label.setAttribute('aria-hidden', 'true');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('switch', '');
    box.tabIndex = -1;
    // Der vom Label ausgelöste Klick auf den Schalter darf den Knopf nicht ein zweites Mal auslösen
    box.addEventListener('click', (e) => e.stopPropagation());
    label.append(box);
    btn.append(label);
  }
  if (navigator.vibrate) document.addEventListener('click', (e) => { if (e.target.closest('.tabs button, #themeBtn, #umkreis')) navigator.vibrate(10); });
}

function init() {
  setupTabHaptics();   // Haptik für die Tab-Leiste (Jetzt, Radar, Info, Einstellungen), Hell/Dunkel und Umkreis
  setupTheme();
  setupAnim();
  setupChartScrub();
  setupSheet();
  setupRadarControls();
  setupBanner();
  setupPullToRefresh();
  setupPlaceSwipe();
  // Übergang: Alarm-Ort aus dem bisherigen Ort ableiten (GPS-Standort bzw. gewählter Ort)
  if (S.loc?.gps && !store.get('gpsLoc', null)) store.set('gpsLoc', { ...S.loc });
  if (S.loc && !S.loc.gps && !store.get('gpsLoc', null) && !store.get('homeLoc', null)) store.set('homeLoc', { lat: S.loc.lat, lon: S.loc.lon, name: S.loc.name });
  renderDots();
  document.querySelectorAll('.tabs [role="tab"]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
  $('#alertBtn').addEventListener('click', toggleAlert);
  renderAlertBtn();
  pushSync().catch((e) => console.warn(e));

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  if (S.loc) {
    $('#locName').textContent = S.loc.name || 'Mein Standort';
    load();
  }
  if (!S.loc || S.loc.gps) locate();
  else refreshGpsQuietly();

  // Countdown live halten, Daten regelmäßig erneuern.
  setInterval(() => { if (!document.hidden) renderNow(); }, 30e3);
  setInterval(() => { if (!document.hidden) load({ quiet: true }); }, REFRESH_MS);
  document.addEventListener('visibilitychange', () => { windSway.update(); compass.update(); });
  // Zurück nach mehr als einer Minute zählt als neues Öffnen (iOS hält die App im Hintergrund am Leben)
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 60e3) flamingo.opened();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pause(); return; }
    if (Date.now() - S.lastLoad > 2 * 60e3) { if (S.loc?.gps) locate(); else refreshGpsQuietly(); load({ quiet: true }); }
    else renderNow();
  });
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { renderChart(); fitHero(); if (map) map.invalidateSize(); }, 120); });
  document.fonts?.ready.then(fitHero);
}

init();
