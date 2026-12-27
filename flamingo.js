// Flamingo (Pixel-Art) auf der Zeitachse des Jetzt-Bildschirms: nur bei Trockenheit, nur ab und zu, abschaltbar.
// Er spaziert auf der Linie, bewegt sich ein wenig und fliegt beim Antippen weg (dann ist er bis zu einem
// späteren Öffnen fort). Solange er da ist, ist „Kein Niederschlag …“ ausgeblendet (.has-bird). Kommt Niederschlag in Sicht, fliegt er von selbst weg; nachts schläft er.
// Rein dekorativ: VoiceOver sieht ihn nicht. „Bewegung reduzieren“: Standbild, beim Antippen verschwindet er.
// Zum Ausprobieren: ?flamingo=1 → kommt bei jedem Öffnen.

/** Kommt er bei diesem Öffnen? `misses` = wie oft er seit dem letzten Besuch gefehlt hat (null = war noch nie da).
 *  Nie zweimal direkt hintereinander, spätestens beim 5. Mal, im Schnitt etwa jedes dritte Mal. */
export function comesNow(misses, random = Math.random) {
  if (misses == null) return true;
  if (misses < 1) return false;
  return misses >= 4 || random() < 0.5;
}

// ---------------------------------------------------------------------------
// Figur: Ursprung = Standfuß, x nach vorn, y nach oben, in „Pixeln“ der Figur (1 = U CSS-Pixel)
const U = 2;
const COL = { P: '#f58aa5', L: '#ffb8c6', D: '#dd5b80', R: '#c9486d', B: '#efc3a4', K: '#33262f', E: '#33262f' };
const BODY = ['....PPPPP.....', '..PPLLLPPPP...', '.PPLLLLLPPPP..', 'DDPPLLLPPPPPP.', 'KDDDPPPPPPPPP.', '.KKDDDPPPPPP..', '...DDDDDPPP...', '.....DDDD.....'];
const HEAD = {
  n: ['.PPP...', 'PPPEP..', 'PPPPBB.', '.PP.BBB', '.....KK', '.....K.'],
  down: ['PPP..', 'PPPP.', 'PEPB.', '.PBB.', '.BBB.', '.KK..', 'K....'],
  z: ['.PPP...', 'PPPPP..', 'PPDDBB.', '.PP.BBB', '.....KK', '.....K.'],
};
// Hals je Haltung: sechs Stützpunkte von der Brust bis zum Kopf; dazwischen wird weich überblendet
const NECK = {
  up: [[5, 15], [8, 17], [8, 20], [5, 22], [5, 25], [7, 26]],
  alert: [[5, 15], [7, 18], [7, 21], [6, 24], [6, 27], [7, 29]],
  drink: [[5, 14], [8, 15], [11, 14], [12, 11], [12, 8], [12, 6]],
  preen: [[5, 15], [8, 17], [8, 20], [5, 22], [2, 21], [0, 19]],
  sleep: [[5, 15], [8, 16], [8, 18], [6, 20], [3, 19], [1, 17]],
  walk: [[5, 15], [8, 17], [9, 20], [7, 22], [7, 24], [9, 25]],
  fly: [[6, 14], [9, 15], [12, 15], [15, 16], [18, 16], [20, 17]],
};
const HEAD_OF = { drink: 'down', sleep: 'z' };
const BACK = { preen: true, sleep: true };   // Kopf nach hinten gedreht

function drawBird(p, put) {
  const line = (a, b, c, w = 1) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.max(Math.abs(dx), Math.abs(dy), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(a[0] + (dx * i) / n), y = Math.round(a[1] + (dy * i) / n);
      for (let k = 0; k < w; k++) put(x + k, y, c);
      if (w > 1 && Math.abs(dx) > Math.abs(dy)) put(x, y - 1, c);
    }
  };
  const grid = (g, x, y, back) => g.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') put(back ? x - i : x + i, y - j, COL[c]); }));
  const wing = (a, x0, far) => {
    for (let c = 0; c < 9; c++) {
      const len = 15 - c * 0.9;
      for (let t = 0; t <= 1; t += 0.04) put(Math.round(x0 - c - t * 5), Math.round(15 + a * len * t), t > 0.68 ? COL.K : t > 0.45 || far ? COL.D : COL.P);
    }
  };
  const flying = p.wing != null;
  if (flying) wing(p.wing * 0.85, 5, true);
  if (p.legs === 'fly') {
    line([-6, 11], [-17, 12], COL.D); line([-5, 10], [-15, 10], COL.R);
    put(-18, 12, COL.K); put(-16, 10, COL.K);
  } else if (p.legs === 'walk') {
    for (const s of [1, 0]) {
      const f = (p.phase + s * 0.5) % 1, swing = f < 0.5, c = s ? COL.R : COL.D;
      const fx = swing ? -4 + f * 16 : 4 - (f - 0.5) * 16, fy = swing ? Math.round(Math.sin(f * 2 * Math.PI) * 3) : 0;
      line([0, 10], [fx / 2 - 1, 5 + fy / 2], c); line([fx / 2 - 1, 5 + fy / 2], [fx, fy], c);
      put(Math.round(fx) + 1, fy, c); put(Math.round(fx) + 2, fy, c);
    }
  } else {
    const two = p.legs === 'two', s = !two && p.stand ? 2 : 0;
    if (two) { line([2, 10], [2, 0], COL.R); put(3, 0, COL.R); put(4, 0, COL.R); }
    else { line([1, 9], [5, 7], COL.R); line([5, 7], [0, 5], COL.R); }
    line([s, 10], [s, 0], COL.D); put(s - 1, 5, COL.R); put(s + 1, 0, COL.D); put(s + 2, 0, COL.D);
  }
  grid(BODY, -7, 17);
  for (let i = 0; i < 5; i++) line(p.neck[i], p.neck[i + 1], COL.P, 2);
  const hx = Math.round(p.neck[5][0]), hy = Math.round(p.neck[5][1]), down = p.head === 'down';
  let g = HEAD[p.head || 'n'];
  if (p.blink) g = g.map((r) => r.replace('E', 'D'));
  grid(g, p.back ? hx + 2 : hx - 1, hy + (down ? 1 : 2), p.back);
  // Schlafend steckt der Schnabel im Gefieder
  if (p.head === 'z' && p.back) for (const [x, y] of [[-4, 15], [-3, 15], [-3, 16], [-4, 14], [-5, 14], [-2, 16], [-3, 14]]) put(x, y, COL.L);
  if (flying) wing(p.wing, 2, false);
}

// ---------------------------------------------------------------------------
export const flamingo = (() => {
  const reduce = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const forced = typeof location !== 'undefined' && new URLSearchParams(location.search).get('flamingo') === '1';
  const rnd = (a, b) => a + Math.random() * (b - a);
  let host = null, cv = null, cx = null, store = null;
  let enabled = true, night = false;
  // Besuch bei diesem Öffnen: 'open' = noch nicht entschieden, 'here' = da, 'gone' = kommt nicht (mehr)
  let visit = 'open', force = false;
  let W = 0, H = 0, ground = 0, zone = [0, 0];
  let x = 0, alt = 0, dir = -1, startX = 0, stand = false, visible = false;
  let neck = NECK.up.map((p) => [...p]), headFor = 'up', pose = null;
  let act = null, t = 0, blink = 0, blinkIn = 2, fx = [];
  let raf = 0, last = 0;

  const leaving = () => act?.n === 'fly' || act?.n === 'rain';

  // Bewegungen: d = Dauer (s), f(t, o) → Haltung n, Beine, Flügel; o = Merkzettel der laufenden Bewegung
  const ACTS = {
    idle: () => ({ d: rnd(1.8, 4.5), f: () => ({ n: 'up' }) }),
    look: () => ({ d: 2.2, f: (t) => ({ n: t < 1.8 ? 'alert' : 'up' }) }),
    swap: () => ({ d: 1, f: (t, o) => { if (t > 0.45 && !o.s) { o.s = 1; stand = !stand; } return { n: 'up', legs: t > 0.25 && t < 0.65 ? 'two' : 'one' }; } }),
    turn: () => ({ d: 0.6, f: (t, o) => { if (t > 0.3 && !o.s) { o.s = 1; dir = -dir; } return { n: 'up', legs: 'two' }; } }),
    walk: () => {
      const from = x, side = x > (zone[0] + zone[1]) / 2 ? -1 : 1;
      const to = Math.min(zone[1], Math.max(zone[0], from + side * rnd(18, 60))), d = Math.abs(to - x) / 9 + 0.2;
      dir = to > x ? 1 : -1;
      return { d, f: (t) => { x = from + (to - from) * Math.min(1, t / (d - 0.1)); return { n: Math.floor(t * 4.4) % 2 ? 'walk' : 'up', legs: 'walk', phase: (t * 1.1) % 1 }; } };
    },
    preen: () => ({ d: 3.4, f: (t) => ({ n: t < 2.9 ? 'preen' : 'up', jig: t > 0.8 && t < 2.7 && Math.floor(t * 6) % 2 === 1 }) }),
    drink: () => ({ d: 3.2, f: (t, o) => {
      if ((t > 1 && !o.r) || (t > 1.8 && o.r === 1)) { o.r = (o.r || 0) + 1; fx.push({ k: 'ripple', x: x + dir * 12, t: 0 }); }
      return { n: t < 2.4 ? 'drink' : 'up', legs: 'two' };
    } }),
    nap: () => ({ d: 7, f: (t, o) => { zzz(t, o, 1.5, 6); return { n: t < 6.3 ? 'sleep' : 'up' }; } }),
    night: () => ({ d: Infinity, f: (t, o) => { zzz(t, o, 3, Infinity); return { n: 'sleep' }; } }),
    // Niederschlag in Sicht: hochschauen, dann weg
    rain: () => ({ d: 1.3, next: 'fly', f: () => ({ n: 'alert', legs: 'two' }) }),
    fly: () => {
      startX = x; dir = x < W / 2 ? 1 : -1;   // quer über den Bildschirm: zur weiter entfernten Seite
      // Flugzeit so, dass er ganz aus dem Bild ist
      const q = (-26 + Math.sqrt(676 + 64 * Math.max(0, (dir < 0 ? x : W - x) + 12))) / 32;
      return { d: 1.25 + q, f: (t, o) => {
        if (!o.i) { o.i = 1; fx.push({ k: '!', x: x + dir * 7, y: ground - 38, t: 0 }); }
        if (t < 0.45) { alt = t < 0.25 ? Math.round(Math.sin((t / 0.25) * Math.PI) * 3) : 0; return { n: 'alert', legs: 'two' }; }
        if (t < 1.15) { alt = 0; x = startX + dir * (t - 0.45) * 26; return { n: 'walk', legs: 'walk', phase: (t * 3.2) % 1, wing: Math.sin(t * 22) * 0.9 }; }
        if (!o.f) { o.f = 1; fx.push({ k: 'feather', x: x + 4, y: ground - 20, x0: x + 4, t: 0 }); }
        const q = t - 1.15;
        x = startX + dir * (18 + q * 26 + q * q * 16); alt = q * 16 + q * q * 15;
        return { n: 'fly', legs: 'fly', wing: Math.sin(q * 15 + 1.4) };
      } };
    },
    land: () => {
      const to = x; dir = -1; neck = NECK.fly.map((p) => [...p]); headFor = 'fly';
      return { d: 2.6, f: (t) => {
        const q = Math.min(1, t / 2.1);
        x = to + (W - to + 24) * (1 - q) * (1 - q * 0.3); alt = (1 - q) ** 1.6 * 110;
        if (q < 0.82) return { n: 'fly', legs: 'fly', wing: Math.sin(t * 14) };
        return q < 1 ? { n: 'alert', legs: 'two', wing: 0.55 + 0.4 * Math.sin(t * 22) } : { n: 'up', legs: 'two' };
      } };
    },
  };
  function zzz(t, o, every, until) {
    const n = Math.floor(t / every);
    if (n > (o.z || 0) && t < until) { o.z = n; fx.push({ k: 'z', x: x + dir * 2, y: ground - 24, t: 0 }); }
  }
  function go(n) { act = { n, o: {}, ...ACTS[n]() }; t = 0; if (n !== 'fly' && n !== 'land') alt = 0; }
  function nextAct() {
    if (night) return 'night';
    if (act?.n !== 'idle') return 'idle';
    if (Math.random() < 0.05) return 'nap';
    const pool = ['walk', 'walk', 'swap', 'swap', 'preen', 'preen', 'drink', 'look', 'turn'];
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function snap(n) { neck = NECK[n].map((p) => [...p]); headFor = n; pose = { n, legs: 'one', neck, head: HEAD_OF[n], back: BACK[n], stand }; }
  function step(dt) {
    t += dt;
    if (act.n === 'fly' && t >= act.d) { leave(); return; }
    if (t >= act.d || (act.n === 'night' && !night)) go(act.next || nextAct());
    else if (night && act.n === 'idle') go('night');
    const s = act.f(t, act.o), to = NECK[s.n], k = Math.min(1, dt * (act.n === 'fly' ? 14 : 7));
    for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) neck[i][j] += (to[i][j] - neck[i][j]) * k;
    blinkIn -= dt; blink -= dt;
    if (blinkIn < 0) { blink = 0.14; blinkIn = rnd(2, 5); }
    // Kopf erst drehen, wenn der Hals fast angekommen ist
    if (Math.hypot(neck[5][0] - to[5][0], neck[5][1] - to[5][1]) < 3.5) headFor = s.n;
    pose = { ...s, legs: s.legs || 'one', stand, blink: blink > 0, head: HEAD_OF[headFor], back: BACK[headFor],
      neck: s.jig ? neck.map((p, i) => (i === 5 ? [p[0] - 1, p[1] - 1] : p)) : neck };
  }
  function draw(dt) {
    const dark = document.documentElement.dataset.scheme === 'dark';
    COL.K = dark ? '#6d5566' : '#33262f';   // schwarze Federn auf Anthrazit aufgehellt
    COL.E = dark ? '#1b1218' : '#33262f';
    cx.clearRect(0, 0, W, H);
    const px = (X, Y, c) => { cx.fillStyle = c; cx.fillRect(Math.round(X), Math.round(Y), 1, 1); };
    const glyph = (g, X, Y, c) => g.forEach((r, j) => [...r].forEach((s, i) => { if (s === '#') px(Math.round(X) + i, Math.round(Y) + j, c); }));
    if (visible && pose) {
      const X = Math.round(x), Y = ground - 1 - Math.round(alt);
      drawBird(pose, (a, b, c) => px(X + dir * a, Y - b, c));
    }
    fx = fx.filter((e) => {
      e.t += dt;
      const T = e.t;
      if (e.k === 'ripple') {
        if (T > 0.9) return false;
        const r = Math.round(2 + T * 7);
        for (const s of [-1, 1]) for (let i = 0; i < 2; i++) px(e.x + s * (r + i), ground - 1, '#6fb3e8');
      } else if (e.k === 'z') {
        if (T > 1.7) return false;
        glyph(T < 0.6 ? ['####', '..#.', '.#..', '####'] : ['#####', '...#.', '..#..', '.#...', '#####'], e.x + T * 3, e.y - T * 7, dark ? '#dde1e8' : '#2a251d');
      } else if (e.k === '!') {
        if (T > 0.5) return false;
        glyph(['##', '##', '##', '..', '##'], e.x, e.y, COL.D);
      } else {                                 // Feder: schaukelt herunter und bleibt kurz liegen
        if (T > 5) return false;
        const y = Math.min(ground - 2, e.y + T * 7), lies = y >= ground - 2;
        if (!lies) e.x = e.x0 + Math.sin(T * 3) * 5;
        const tip = !lies && Math.cos(T * 3) > 0 ? 1 : -3;
        px(e.x - 2, y, COL.L); px(e.x - 1, y, COL.P); px(e.x, y, COL.P); px(e.x + 1, y, COL.P); px(e.x + tip, lies ? y : y - 1, COL.D);
      }
      return true;
    });
  }

  // Rund 24 Schritte je Sekunde: spart Akku und ruckelt angenehm wie ein altes Spiel.
  // Läuft nur, solange er (oder seine Feder) zu sehen ist; steht still bei anderem Tab, offenem Blatt, Hintergrund.
  const shown = () => !document.hidden && host.offsetParent !== null && !document.querySelector('dialog[open]');
  function frame(now) {
    raf = 0;
    if (!visible && !fx.length) { cx.clearRect(0, 0, W, H); return; }
    raf = requestAnimationFrame(frame);
    if (now - last < 40) return;
    const dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    if (!shown()) return;
    if (visible) step(dt);
    draw(dt);
  }
  function run() {
    if (reduce.matches) { fx = []; if (visible) snap(night ? 'sleep' : 'up'); draw(0); return; }
    if (!raf) raf = requestAnimationFrame(frame);
  }
  function leave() { visible = false; visit = 'gone'; host.classList.remove('has-bird'); }
  function flyOff(n) {
    if (reduce.matches) { leave(); run(); return; }
    go(n); run();
  }
  function layout(lineEl) {
    const c = cv.getBoundingClientRect(), l = lineEl.getBoundingClientRect();
    if (!c.width || !l.width) return false;
    const w = Math.floor(c.width / U), h = Math.floor(c.height / U);
    if (w !== W || h !== H) { W = cv.width = w; H = cv.height = h; }
    ground = Math.floor((l.top - c.top) / U);
    zone = [(l.left - c.left) / U + 15, (l.right - c.left) / U - 15];   // die ganze Linie, Schnabel und Füße passen drauf
    return true;
  }
  function arrive() {
    visit = 'here'; visible = true; alt = 0; dir = -1;
    host.classList.add('has-bird');
    x = rnd(zone[0], zone[1]);
    if (night) { snap('sleep'); go('night'); }
    else if (!reduce.matches && Math.random() < 0.5) go('land');   // mal steht er schon da, mal landet er gerade
    else { snap('up'); go('idle'); }
  }

  return {
    /** hostEl: Zeitleiste; st: { get, set } für den Merker, wie oft er gefehlt hat */
    mount(hostEl, st) {
      host = hostEl; store = st;
      cv = document.createElement('canvas');
      cv.className = 'flamingo';
      cv.setAttribute('aria-hidden', 'true');
      host.append(cv);
      cx = cv.getContext('2d');
    },
    /** now: vom Nutzer gerade eingeschaltet → gleich zeigen, nicht erst irgendwann */
    enable(on, now = false) {
      enabled = on;
      if (!on) host?.classList.remove('has-bird');
      if (!on) { visible = false; fx = []; act = null; visit = 'gone'; if (cx) cx.clearRect(0, 0, W, H); }
      else if (now) { visit = 'open'; force = true; }
    },
    /** App (wieder) geöffnet: neu würfeln, sobald feststeht, dass es trocken ist */
    opened() { if (!enabled) return; host.classList.remove('has-bird'); visit = 'open'; visible = false; fx = []; act = null; if (cx) cx.clearRect(0, 0, W, H); },
    /** Nach jedem Zeichnen der Zeitleiste. dry: kein Niederschlag im Vorhersagezeitraum */
    update({ dry, isNight, line }) {
      if (!enabled || !cv || visit === 'gone') return;
      night = isNight;
      if (!dry) { if (visit === 'here' && !leaving() && act?.n !== 'land') flyOff('rain'); return; }
      const fits = layout(line);
      if (visit === 'open') {
        if (!fits) return;
        const misses = store.get('flamingoMisses', null);
        const come = forced || force || comesNow(misses);
        force = false;
        store.set('flamingoMisses', come ? 0 : misses + 1);
        if (!come) { visit = 'gone'; return; }
        arrive();
      } else if (!fits) { leave(); fx = []; }
      else if (!leaving() && act?.n !== 'land' && act?.n !== 'walk') x = Math.min(zone[1], Math.max(zone[0], x));
      run();
    },
    /** Trifft der Finger den Flamingo? (Tippfläche mindestens 44 × 44) */
    hit(e) {
      if (!visible || leaving() || act?.n === 'land') return false;
      const c = cv.getBoundingClientRect(), dx = e.clientX - c.left - x * U, dy = ground * U - (e.clientY - c.top);
      return Math.abs(dx) <= 26 && dy >= -6 && dy <= 68;
    },
    tap() { if (visible && !leaving()) flyOff('fly'); },
  };
})();
