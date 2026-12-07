// Pollenflug-Gefahrenindex des DWD (Medizin-Meteorologie): 27 Teilregionen, heute/morgen/übermorgen.
// Daten: https://opendata.dwd.de/climate_environment/health/alerts/s31fg.json (täglich ~11 Uhr).
// Zuordnung Ort → Teilregion: Bundesland (aus der DWD-Warnzelle, falls bekannt), darin die nächstgelegene
// Teilregion nach grob gewählten Mittelpunkten. Die Teilregionen haben keine veröffentlichten Grenzen im
// JSON; an Regionsgrenzen kann die Zuordnung daher danebenliegen (Hinweis im Info-Fenster).

// Quelle (in der App über den Cloudflare-Worker /pollen abgerufen, siehe push-worker/worker.js)
export const POLLEN_URL = 'https://opendata.dwd.de/climate_environment/health/alerts/s31fg.json';

// [partregion_id (bzw. region_id bei -1), Bundesland-Schlüssel, lat, lon] – eine Teilregion darf mehrere Punkte haben
const AREAS = [
  [11, 'sh', 54.35, 8.85], [12, 'sh', 53.95, 10.05],
  [20, 'mv', 53.8, 12.5],
  [31, 'ni', 52.8, 7.9], [32, 'ni', 52.5, 10.2],
  [41, 'nw', 51.95, 7.5], [41, 'nw', 51.3, 6.9], [41, 'nw', 50.8, 6.6], [42, 'nw', 52.0, 8.7], [43, 'nw', 51.0, 7.9],
  [50, 'bb', 52.4, 13.3],
  [61, 'st', 52.0, 11.8], [62, 'st', 51.75, 10.85],
  [71, 'th', 51.1, 11.0], [72, 'th', 50.6, 10.8],
  [81, 'sn', 51.3, 13.0], [82, 'sn', 50.6, 12.9],
  [91, 'he', 50.9, 9.4], [92, 'he', 50.05, 8.6],
  [101, 'rp', 49.8, 7.4], [102, 'rp', 50.3, 7.2], [103, 'sl', 49.38, 6.95],
  [111, 'bw', 48.0, 7.7], [111, 'bw', 48.9, 8.3], [111, 'bw', 49.4, 8.55], [112, 'bw', 48.6, 9.6], [113, 'bw', 48.2, 8.6],
  [121, 'by', 47.8, 11.5], [122, 'by', 48.7, 11.8], [123, 'by', 49.6, 11.5], [124, 'by', 49.9, 9.9],
];

/** Bundeslandname (z. B. aus Bright Sky „location.state“) → Schlüssel */
function stateKey(state = '') {
  const s = state.toLowerCase();
  if (/hamburg|schleswig/.test(s)) return 'sh';
  if (/bremen|niedersachsen/.test(s)) return 'ni';
  if (/mecklenburg/.test(s)) return 'mv';
  if (/nordrhein|westfalen/.test(s)) return 'nw';
  if (/berlin|brandenburg/.test(s)) return 'bb';
  if (/sachsen-anhalt/.test(s)) return 'st';
  if (/thüringen|thuringen/.test(s)) return 'th';
  if (/sachsen/.test(s)) return 'sn';
  if (/hessen/.test(s)) return 'he';
  if (/saarland/.test(s)) return 'sl';
  if (/rheinland/.test(s)) return 'rp';
  if (/baden|württemberg/.test(s)) return 'bw';
  if (/bayern/.test(s)) return 'by';
  return null;
}

export function pollenArea(lat, lon, state) {
  const k = stateKey(state);
  const pool = AREAS.filter((a) => !k || a[1] === k);
  const cos = Math.cos((lat * Math.PI) / 180);
  let best = null, bd = Infinity;
  for (const a of pool.length ? pool : AREAS) {
    const d = (a[2] - lat) ** 2 + ((a[3] - lon) * cos) ** 2;
    if (d < bd) { bd = d; best = a[0]; }
  }
  return best;
}

// Stufen des DWD: "0" … "3" in halben Schritten
export const LEVELS = { '0': 0, '0-1': 0.5, '1': 1, '1-2': 1.5, '2': 2, '2-3': 2.5, '3': 3 };
export const LEVEL_TEXT = { 0: 'keine', 0.5: 'keine bis gering', 1: 'gering', 1.5: 'gering bis mittel', 2: 'mittel', 2.5: 'mittel bis hoch', 3: 'hoch' };
const NAMES = { Hasel: 'Hasel', Erle: 'Erle', Esche: 'Esche', Birke: 'Birke', Graeser: 'Gräser', Roggen: 'Roggen', Beifuss: 'Beifuß', Ambrosia: 'Ambrosia' };
const ORDER = ['Hasel', 'Erle', 'Esche', 'Birke', 'Graeser', 'Roggen', 'Beifuss', 'Ambrosia'];

/** @returns {{region: string, items: [{name, today, tomorrow}], updated: string} | null} */
export function pollenFor(json, lat, lon, state) {
  const id = pollenArea(lat, lon, state);
  const c = (json?.content || []).find((x) => (x.partregion_id === -1 ? x.region_id : x.partregion_id) === id);
  if (!c) return null;
  const items = ORDER.filter((k) => c.Pollen?.[k]).map((k) => ({
    name: NAMES[k],
    today: LEVELS[c.Pollen[k].today] ?? 0,
    tomorrow: LEVELS[c.Pollen[k].tomorrow] ?? 0,
  }));
  return { region: c.partregion_name || c.region_name, items, updated: json.last_update || '' };
}
