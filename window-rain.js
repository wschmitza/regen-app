// Regen am Fenster: Tropfen auf einer Glasscheibe, die anhaften, zusammenlaufen und abperlen.
// Reines Canvas 2D (kein WebGL), Tropfen-Optik als vorberechnetes Sprite mit Lichtbrechung,
// Randschatten und Glanzpunkt. Dichte und Tropfengröße folgen der Regenintensität (mm/h).
//
// Schnee: Flocken fallen draußen vorbei (Tiefe = Größe/Tempo/Deckkraft); einige treffen die Scheibe,
// bleiben als Kristall haften, schmelzen langsam und werden zu einem kleinen Wassertropfen.
// Schneeregen: Tropfen und Flocken gemischt.
//
// API:  rainWindow.set({ on, mmh, kind }) – ein-/ausblenden, Intensität, Art ('rain' | 'sleet' | 'snow')
//       rainWindow.enable(bool)       – Effekt grundsätzlich an/aus (Einstellung „Animation“)
//       rainWindow.tilt(bool)         – Tropfen folgen der Neigung des Geräts (Lagesensor)

const reducedMq = matchMedia('(prefers-reduced-motion: reduce)');
const SPRITE = 128;          // Kantenlänge des Tropfen-Sprites
const SPRITE_R = SPRITE * 0.36; // Tropfenradius innerhalb des Sprites (Rest: Schatten/Kante)

let canvas, ctx, micro, mctx, W = 0, H = 0, dpr = 1;
let drops = [];
let sprite = null, spriteScheme = '';
let enabled = true, visible = false, level = 0, kind = 'rain';
let flakes = [], stuck = [], flakeAcc = 0, flakeSprites = null, flakeScheme = '';
let raf = 0, lastT = 0, spawnAcc = 0, microAcc = 0, hideTimer = 0;
// Schwerkraft in Bildschirmkoordinaten: Richtung (gx, gy, Einheitsvektor) und Stärke gm (0 = Gerät liegt flach)
let gx = 0, gy = 1, gm = 1, tgx = 0, tgy = 1, tgm = 1, tiltOn = false;

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------
// Tropfen-Sprite: pro Pixel eine Halbkugel schattieren.
// Ein Wassertropfen wirkt wie eine Linse und stellt die Umgebung auf den Kopf –
// der helle Himmel erscheint daher unten im Tropfen, oben bleibt er dunkel; am Rand
// bricht das Licht weg (dunkler Saum), oben links sitzt der Glanzpunkt.
function buildSprite(scheme) {
  const dark = scheme !== 'light';
  const c = document.createElement('canvas');
  c.width = c.height = SPRITE;
  const g = c.getContext('2d');
  const img = g.createImageData(SPRITE, SPRITE);
  const d = img.data;
  const cx = SPRITE / 2, cy = SPRITE / 2, r = SPRITE_R;
  // Farben (0–255) je Darstellung
  const lightCol = dark ? [196, 216, 255] : [255, 255, 255];
  const rimCol = dark ? [2, 5, 12] : [38, 48, 66];
  const L = norm([-0.45, -0.6, 0.66]); // Lichtrichtung (von oben links)

  for (let y = 0; y < SPRITE; y++) {
    for (let x = 0; x < SPRITE; x++) {
      const dx = (x + 0.5 - cx) / r, dy = (y + 0.5 - cy) / r;
      const dist = Math.hypot(dx, dy);
      let R = 0, G = 0, B = 0, A = 0;
      const over = (col, a) => { // „source-over“ in vormultiplizierten Werten
        if (a <= 0) return;
        R = col[0] * a + R * (1 - a); G = col[1] * a + G * (1 - a); B = col[2] * a + B * (1 - a); A = a + A * (1 - a);
      };

      // Weicher Kontaktschatten leicht unterhalb des Tropfens
      const sd = Math.hypot(dx, dy - 0.12);
      over([0, 0, 0], (dark ? 0.32 : 0.14) * (1 - smooth(0.7, 1.18, sd)));

      if (dist < 1.02) {
        const edge = 1 - smooth(0.96, 1.02, dist); // Kantenglättung
        const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, dist) ** 2));
        // Grundkörper: kaum sichtbar, das Glas dahinter scheint durch
        over(dark ? [120, 150, 205] : [235, 240, 248], (dark ? 0.16 : 0.22) * edge);
        // Dunkler Saum durch Totalreflexion am Rand, oben kräftiger
        const rim = smooth(0.55, 1.0, dist) * (0.75 + 0.25 * clamp(-dy, 0, 1));
        over(rimCol, (dark ? 0.78 : 0.5) * rim * edge);
        // Umgekehrtes Himmelslicht: unten hell, als Sichel zum Rand hin
        const lower = clamp(dy * 0.9 + 0.25, 0, 1);
        const crescent = lower * smooth(0.25, 0.85, dist) * (1 - smooth(0.88, 1.0, dist));
        over(lightCol, (dark ? 0.85 : 0.8) * crescent * edge);
        over(lightCol, (dark ? 0.28 : 0.25) * lower * nz * edge);
        // Glanzpunkt (Phong) plus kleiner, harter Kern
        const n = [dx, dy, nz];
        const spec = Math.max(0, dot(n, L)) ** 38;
        over([255, 255, 255], Math.min(1, spec * 1.4) * edge);
        const hk = Math.hypot(dx + 0.32, dy + 0.42);
        over([255, 255, 255], 0.9 * (1 - smooth(0.04, 0.13, hk)) * edge);
      }

      const i = (y * SPRITE + x) * 4;
      // ImageData ist nicht vormultipliziert
      d[i] = A ? R / A : 0; d[i + 1] = A ? G / A : 0; d[i + 2] = A ? B / A : 0; d[i + 3] = A * 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}
function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

function ensureSprite() {
  const scheme = document.documentElement.dataset.scheme || 'dark';
  if (scheme === spriteScheme && sprite) return;
  sprite = buildSprite(scheme);
  spriteScheme = scheme;
  mctx?.clearRect(0, 0, micro.width, micro.height); // Kleinst-Tröpfchen mit alter Optik verwerfen
}

// ---------------------------------------------------------------------------
// Einrichtung & Größe
function setup() {
  canvas = document.querySelector('.pane');
  if (!canvas) return false;
  ctx = canvas.getContext('2d');
  micro = document.createElement('canvas');
  mctx = micro.getContext('2d');
  resize();
  let rz;
  addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(resize, 150); });
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  reducedMq.addEventListener?.('change', () => { stop(); start(); });
  return true;
}

function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  // Die Regen-Ebene reicht um --vgap (iOS-26-Streifen über dem Home-Balken) bis an den Bildschirmrand
  const vgap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vgap')) || 0;
  W = innerWidth; H = innerHeight + vgap;
  for (const c of [canvas, micro]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drops = drops.filter((p) => p.x < W && p.y < H);
  if (visible && reducedMq.matches) renderStatic();
}

// ---------------------------------------------------------------------------
// Intensität → Parameter. 0,1 mm/h ≈ 0, ~50 mm/h ≈ 1 (logarithmisch wie im Diagramm).
const f = () => clamp(Math.log1p(level) / Math.log1p(50), 0.06, 1);
const areaScale = () => (W * H) / (390 * 844); // bezogen auf ein iPhone-Display

function newDrop(x, y, r) {
  // vy: Tempo entlang der Schwerkraft, trav: zurückgelegter Weg (für die Spur)
  // vr: gezeichneter Radius (folgt r weich nach dem Verschmelzen), wob: Nachschwappen 1 → 0
  return { x, y, r, vr: r, vy: 0, vx: 0, moving: false, trav: 0, trailAt: 0, life: rand(0, 1), shift: rand(-1, 1), wob: 0, wdx: 0, wdy: 0 };
}

// Größter Tropfenradius: dicke Tropfen entstehen erst durch Zusammenfließen
const MAX_R = () => 20 + 8 * f();

// Zwei Tropfen fließen zusammen: Wasser bleibt erhalten, der Schwerpunkt wandert zum
// kleineren hin, und der große Tropfen schwappt kurz in diese Richtung nach.
function merge(big, small) {
  const a = big.r * big.r, b = small.r * small.r;
  const dx = small.x - big.x, dy = small.y - big.y, d = Math.hypot(dx, dy) || 1;
  big.x += (dx * b) / (a + b);
  big.y += (dy * b) / (a + b);
  big.r = Math.min(MAX_R(), Math.sqrt(a + b));
  big.wob = 1; big.wdx = dx / d; big.wdy = dy / d;
  small.dead = true;
}

// Neuer Tropfen: landet er auf einem bestehenden, fließen beide zusammen
function addDrop(n) {
  for (const q of drops) {
    if (q.dead) continue;
    const dx = q.x - n.x, dy = q.y - n.y, rr = (q.r + n.r) * 0.7;
    if (Math.abs(dx) > rr || Math.abs(dy) > rr || dx * dx + dy * dy > rr * rr) continue;
    const [big, small] = q.r >= n.r ? [q, n] : [n, q];
    merge(big, small);
    if (big === n) drops.push(n);
    // schwer genug geworden: perlt sofort ab
    if (!big.moving && big.r > (5.2 - 1.2 * f()) * 1.7 && gm > 0.15) { big.moving = true; big.vy = 15; big.trailAt = big.trav; }
    if (small === q) drops = drops.filter((p) => !p.dead);
    return;
  }
  drops.push(n);
}

function spawn(dt) {
  const k = f();
  // Größere Tropfen pro Sekunde
  const share = kind === 'snow' ? 0 : kind === 'sleet' ? 0.45 : 1; // Anteil Regentropfen
  spawnAcc += dt * share * areaScale() * (1.2 + 26 * k * k + 6 * k + 12 * k ** 3);
  while (spawnAcc >= 1) {
    spawnAcc -= 1;
    // Größenspanne wächst bis „mäßig“ (~8 mm/h) kräftig, darüber nur noch wenig –
    // bei Starkregen kommen dafür mehr Tropfen.
    const span = 7 + 13 * Math.min(k, 0.56) + 4 * Math.max(0, k - 0.56);
    const r = 2.6 + Math.random() ** 2.6 * span;
    addDrop(newDrop(rand(0, W), rand(-10, H * 0.98), r));
  }
  // Feiner Sprühnebel: winzige Tröpfchen, direkt in die Zwischenebene gemalt
  // Bei leichtem Regen deutlich weniger Beschlag, damit sich stärkerer Regen abhebt
  microAcc += dt * share * areaScale() * (6 + 330 * k ** 1.4);
  while (microAcc >= 1) {
    microAcc -= 1;
    const r = rand(0.6, 1.6 + 1.4 * k);
    drawDrop(mctx, rand(0, W), rand(0, H), r, 1, 1);
  }
  const cap = Math.round((90 + 310 * k) * Math.max(0.6, areaScale()));
  if (drops.length > cap) {
    // zuerst kleine, stillstehende Tropfen entfernen (sie „verdunsten“)
    drops.sort((a, b) => (a.moving - b.moving) || (a.r - b.r));
    drops.splice(0, drops.length - cap);
  }
}

function drawDrop(g, x, y, r, sx = 1, sy = 1, rot = 0) {
  const s = (r / SPRITE_R) * SPRITE;
  if (!rot) { g.drawImage(sprite, x - (s * sx) / 2, y - (s * sy) / 2, s * sx, s * sy); return; }
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.drawImage(sprite, -(s * sx) / 2, -(s * sy) / 2, s * sx, s * sy);
  g.restore();
}

// ---------------------------------------------------------------------------
// Physik: Haften – Losreißen – Abperlen mit Spur – Zusammenfließen
function step(dt) {
  const k = f();
  const SLIDE_R = 5.2 - 1.2 * k; // ab diesem Radius kann ein Tropfen ins Rutschen kommen
  const trail = [];
  for (const p of drops) {
    if (!p.moving) {
      // Liegt das Gerät flach (gm klein), reißen sich kaum Tropfen los
      if (p.r > SLIDE_R && Math.random() < dt * (0.25 + 0.9 * k) * (p.r / 10) * gm) { p.moving = true; p.vy = 0.4; p.trailAt = p.trav; }
      continue;
    }
    // Schwerkraft gegen Haftreibung; kleine Tropfen bleiben eher hängen
    const g = 900 * (p.r / 14) ** 1.4 * gm;
    p.vy = clamp(p.vy + g * dt - p.vy * 1.8 * dt, 0, 700);
    if (p.vy < 2 && gm < 0.15) { p.moving = false; p.vy = 0; continue; } // flach: Tropfen bleibt liegen
    // Unregelmäßiges Glas: leichtes Schlingern (quer zur Laufrichtung), gelegentlich kurzes Stocken
    p.life += dt;
    p.vx = Math.sin(p.life * 3 + p.shift * 6) * 0.15 * p.vy * (Math.random() < 0.02 ? 3 : 1);
    if (Math.random() < dt * 0.6 && p.r < SLIDE_R * 1.6) p.vy *= 0.2;
    const ox = p.x, oy = p.y;
    // Laufrichtung = Schwerkraft (gx, gy), Schlingern senkrecht dazu (-gy, gx)
    p.x += (gx * p.vy - gy * p.vx) * dt;
    p.y += (gy * p.vy + gx * p.vx) * dt;
    p.trav += p.vy * dt;
    // Abperlende Tropfen räumen den feinen Beschlag weg (klare Bahn)
    mctx.save();
    mctx.globalCompositeOperation = 'destination-out';
    mctx.lineCap = 'round';
    mctx.lineWidth = p.r * 1.7;
    mctx.beginPath(); mctx.moveTo(ox, oy); mctx.lineTo(p.x, p.y); mctx.stroke();
    mctx.restore();
    // Spur aus kleinen Resttröpfchen
    if (p.trav - p.trailAt > p.r * rand(1.4, 3.2)) {
      p.trailAt = p.trav;
      const tr = p.r * rand(0.16, 0.32);
      const side = rand(-0.3, 0.3) * p.r;
      if (tr > 0.9) trail.push(newDrop(p.x - gx * p.r * 1.1 - gy * side, p.y - gy * p.r * 1.1 + gx * side, tr));
      p.r *= 0.985;
      if (p.r < SLIDE_R * 0.7) { p.moving = false; p.vy = 0; }
    }
  }
  drops.push(...trail);

  // Zusammenfließen: bewegte Tropfen schlucken, was sie berühren
  for (const p of drops) {
    if (!p.moving || p.dead) continue;
    for (const q of drops) {
      if (q === p || q.dead) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      if (Math.abs(dy) > p.r + q.r || Math.abs(dx) > p.r + q.r) continue;
      if (dx * dx + dy * dy < ((p.r + q.r) * 0.7) ** 2) {
        const [big, small] = p.r >= q.r ? [p, q] : [q, p];
        const vy = Math.max(p.vy, q.vy) * 0.8 + 20;
        merge(big, small);
        big.moving = true;
        big.vy = vy;
      }
    }
  }
  // Gezeichnete Größe wächst in ~0,15 s nach, Nachschwappen klingt ab
  const ease = Math.min(1, dt * 14);
  for (const p of drops) {
    p.vr += (p.r - p.vr) * ease;
    if (p.wob) p.wob = Math.max(0, p.wob - dt * 3.5);
  }
  drops = drops.filter((p) => !p.dead && p.y - p.r < H + 20 && p.y + p.r > -20 && p.x - p.r < W + 20 && p.x + p.r > -20);

  // Beschlag „verdunstet“ sehr langsam, damit sich die Scheibe nicht völlig zusetzt
  mctx.save();
  mctx.globalCompositeOperation = 'destination-out';
  mctx.fillStyle = `rgba(0,0,0,${clamp(0.12 * dt, 0, 1)})`;
  mctx.fillRect(0, 0, W, H);
  mctx.restore();
}

// ---------------------------------------------------------------------------
// Schnee
// Sprites: weiche Flocke (fallend, unscharf) und sechsarmiger Kristall (haftet an der Scheibe).
// Auf hellem Grund wäre Weiß unsichtbar: dort ein kühles Blaugrau mit hellem Kern und feinem Schatten.
function buildFlakeSprites(scheme) {
  const dark = scheme !== 'light';
  const S2 = 64;
  const soft = document.createElement('canvas');
  soft.width = soft.height = S2;
  let g = soft.getContext('2d');
  const grd = g.createRadialGradient(S2 / 2, S2 / 2, 0, S2 / 2, S2 / 2, S2 / 2);
  if (dark) { grd.addColorStop(0, 'rgba(255,255,255,0.95)'); grd.addColorStop(0.45, 'rgba(235,242,255,0.6)'); grd.addColorStop(1, 'rgba(235,242,255,0)'); }
  else { grd.addColorStop(0, 'rgba(150,168,192,0.9)'); grd.addColorStop(0.45, 'rgba(165,182,205,0.5)'); grd.addColorStop(1, 'rgba(165,182,205,0)'); }
  g.fillStyle = grd; g.fillRect(0, 0, S2, S2);

  const crystals = [0, 1, 2].map((variant) => {
    const c = document.createElement('canvas');
    c.width = c.height = S2;
    g = c.getContext('2d');
    g.translate(S2 / 2, S2 / 2);
    const R = S2 * 0.42;
    const arm = () => {
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -R);
      const br = variant === 2 ? [0.4, 0.7] : [0.55];
      for (const t of br) {
        const l = R * (variant === 1 ? 0.22 : 0.3) * (1.1 - t * 0.5);
        g.moveTo(0, -R * t); g.lineTo(-l * 0.8, -R * t - l * 0.6);
        g.moveTo(0, -R * t); g.lineTo(l * 0.8, -R * t - l * 0.6);
      }
      g.stroke();
    };
    const draw = (col, w) => {
      g.save(); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
      for (let i = 0; i < 6; i++) { arm(); g.rotate(Math.PI / 3); }
      g.restore();
    };
    if (dark) { g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 3; draw('rgba(255,255,255,0.95)', 3.2); }
    else { g.shadowColor = 'rgba(40,60,90,0.35)'; g.shadowBlur = 2.5; draw('rgba(120,142,172,0.95)', 3.6); g.shadowBlur = 0; draw('rgba(255,255,255,0.9)', 1.3); }
    // kleiner Kern
    g.beginPath(); g.arc(0, 0, R * 0.12, 0, Math.PI * 2); g.fillStyle = dark ? 'rgba(255,255,255,0.95)' : 'rgba(140,160,188,0.95)'; g.fill();
    return c;
  });
  return { soft, crystals };
}
function ensureFlakeSprites() {
  const scheme = document.documentElement.dataset.scheme || 'dark';
  if (flakeSprites && scheme === flakeScheme) return;
  flakeSprites = buildFlakeSprites(scheme);
  flakeScheme = scheme;
}

function spawnFlakes(dt) {
  if (kind === 'rain') return;
  const k = f();
  const share = kind === 'sleet' ? 0.5 : 1;
  flakeAcc += dt * share * areaScale() * (10 + 110 * k);
  while (flakeAcc >= 1) {
    flakeAcc -= 1;
    const z = Math.random(); // Tiefe: 0 fern (klein, langsam, blass) … 1 nah
    flakes.push({
      x: rand(-20, W + 20), y: rand(-30, -8), z,
      size: 1.6 + z * z * 7, vy: 28 + z * 70 + rand(0, 15),
      ph: rand(0, Math.PI * 2), fr: rand(0.5, 1.3), amp: 8 + z * 22,
      // nahe Flocken treffen manchmal die Scheibe
      land: z > 0.55 && Math.random() < 0.15 ? rand(H * 0.05, H * 0.95) : Infinity,
    });
  }
  if (flakes.length > 600) flakes.splice(0, flakes.length - 600);
}
function stickFlake(x, y, size) {
  stuck.push({ x, y, size, rot: rand(0, Math.PI), v: Math.floor(rand(0, 3)), age: 0, life: rand(7, 15) });
  if (stuck.length > 80) stuck.shift();
}
function stepFlakes(dt, t) {
  for (const p of flakes) {
    p.y += p.vy * dt;
    p.x += Math.cos(t * p.fr + p.ph) * p.amp * dt + (gx * gm) * 20 * dt;
    if (p.y >= p.land) { p.dead = true; stickFlake(p.x + Math.sin(t * p.fr + p.ph) * p.amp * 0.3, p.y, 4 + p.size * 1.3); }
  }
  flakes = flakes.filter((p) => !p.dead && p.y < H + 20);
  for (const s of stuck) {
    s.age += dt;
    if (s.age >= s.life) {
      s.dead = true;
      // geschmolzen: übrig bleibt ein kleiner Wassertropfen
      const r = 1.6 + s.size * 0.22;
      if (sprite) addDrop(newDrop(s.x, s.y, r));
    }
  }
  stuck = stuck.filter((s) => !s.dead);
}
function renderFlakesBehind(t) {
  if (!flakes.length) return;
  const soft = flakeSprites.soft;
  for (const p of flakes) {
    const x = p.x + Math.sin(t * p.fr + p.ph) * p.amp * 0.3;
    ctx.globalAlpha = 0.35 + 0.6 * p.z;
    const sz = p.size * 2.2;
    ctx.drawImage(soft, x - sz / 2, p.y - sz / 2, sz, sz);
  }
  ctx.globalAlpha = 1;
}
function renderStuck() {
  for (const s of stuck) {
    const m = s.age / s.life;                 // 0 frisch … 1 geschmolzen
    const melt = smooth(0.35, 1, m);          // erst gegen Ende schmelzen
    const sz = s.size * (1 - 0.65 * melt) * (0.85 + 0.15 * smooth(0, 0.06, m)); // kurzes „Aufsetzen“
    ctx.globalAlpha = 1 - 0.85 * melt;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
    ctx.drawImage(flakeSprites.crystals[s.v], -sz, -sz, sz * 2, sz * 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

let animT = 0;
function render() {
  ctx.clearRect(0, 0, W, H);
  if (kind !== 'rain' || flakes.length || stuck.length) { ensureFlakeSprites(); renderFlakesBehind(animT); }
  ctx.drawImage(micro, 0, 0, W, H);
  for (const p of drops) {
    // Bewegte Tropfen werden länglich: oben schmaler Kopf, gestreckter Körper
    // (Streckung entlang der Laufrichtung, daher bei geneigtem Gerät gedreht)
    const st = p.moving ? clamp(p.vy / 500, 0, 0.35) : 0;
    // Nachschwappen: gedämpfte Schwingung zum geschluckten Tropfen hin
    const w = p.wob ? Math.sin((1 - p.wob) * Math.PI * 3) * p.wob : 0;
    const vr = p.vr * (1 + 0.08 * w);
    drawDrop(ctx, p.x + p.wdx * w * p.vr * 0.25, p.y + p.wdy * w * p.vr * 0.25, vr, 1 - st * 0.35, 1 + st, st && (gx || gy !== 1) ? Math.atan2(-gx, gy) : 0);
  }
  if (stuck.length) renderStuck();
}

function frame(t) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
  lastT = t;
  // Sensorwerte weich nachführen, damit die Tropfen nicht zittern
  const a = Math.min(1, dt * 5);
  const nx = gx * gm + (tgx * tgm - gx * gm) * a, ny = gy * gm + (tgy * tgm - gy * gm) * a;
  gm = Math.hypot(nx, ny);
  if (gm > 1e-3) { gx = nx / gm; gy = ny / gm; }
  ensureSprite();
  animT = t / 1000;
  spawn(dt);
  spawnFlakes(dt);
  step(dt);
  stepFlakes(dt, animT);
  render();
}

// Reduzierte Bewegung: eine stehende Scheibe ohne Animation
function renderStatic() {
  ensureSprite();
  drops = [];
  mctx.clearRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) spawn(0.1);
  drops.forEach((p) => { p.moving = false; p.vr = p.r; p.wob = 0; });
  flakes = []; stuck = [];
  if (kind !== 'rain') {
    if (kind === 'snow') drops = drops.slice(0, 6);
    for (let i = 0; i < (kind === 'snow' ? 18 : 8); i++) stickFlake(rand(0, W), rand(0, H), rand(5, 12));
    stuck.forEach((s) => { s.age = s.life * 0.1; });
  }
  render();
}

function start() {
  if (!enabled || !visible || document.hidden || raf) return;
  if (!canvas && !setup()) return;
  ensureSprite();
  if (reducedMq.matches) { renderStatic(); return; }
  lastT = performance.now();
  raf = requestAnimationFrame(frame);
}
function stop() { cancelAnimationFrame(raf); raf = 0; }

// ---------------------------------------------------------------------------
// Lagesensor: Neigung (beta/gamma) → Richtung der Schwerkraft auf dem Bildschirm.
// Schwerkraft im Gerätesystem: (cosβ·sinγ, −sinβ, …); Bildschirm-y zeigt nach unten.
// Anschließend um den Drehwinkel des Bildschirms (Quer-/Hochformat) zurückdrehen.
function onOrient(e) {
  if (e.beta == null || e.gamma == null) return;
  const b = (e.beta * Math.PI) / 180, c = (e.gamma * Math.PI) / 180;
  const dx = Math.cos(b) * Math.sin(c), dy = Math.sin(b);
  const ang = (((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180);
  const sx = dx * Math.cos(ang) + dy * Math.sin(ang);
  const sy = -dx * Math.sin(ang) + dy * Math.cos(ang);
  const m = Math.hypot(sx, sy);
  tgm = clamp(m, 0, 1);
  if (m > 1e-3) { tgx = sx / m; tgy = sy / m; }
}
function resetGravity() { gx = tgx = 0; gy = tgy = 1; gm = tgm = 1; }

export const rainWindow = {
  tilt(v) {
    if (v === tiltOn) return;
    tiltOn = v;
    if (v) addEventListener('deviceorientation', onOrient);
    else { removeEventListener('deviceorientation', onOrient); resetGravity(); }
  },
  set({ on, mmh = 0, kind: k = 'rain' }) {
    level = Math.max(0, mmh || 0);
    if (k !== kind) { kind = k; if (visible && reducedMq.matches) renderStatic(); }
    const show = enabled && on;
    if (show === visible) { if (show) start(); return; }
    visible = show;
    if (!canvas && !setup()) return;
    clearTimeout(hideTimer);
    canvas.classList.toggle('on', show);
    if (show) {
      // Scheibe füllt sich schnell, wirkt dann nicht leer beim Einblenden
      ensureSprite();
      for (let i = 0; i < 25; i++) spawn(0.12);
      // Schnee: gleich ein paar Flocken unterwegs, damit die Scheibe nicht leer startet
      if (kind !== 'rain') for (let i = 0; i < 40; i++) { spawnFlakes(0.1); stepFlakes(0.1, i * 0.1); }
      start();
    } else {
      hideTimer = setTimeout(() => { stop(); drops = []; flakes = []; stuck = []; mctx.clearRect(0, 0, W, H); ctx.clearRect(0, 0, W, H); }, 900);
    }
  },
  enable(v) {
    enabled = v;
    if (!v && visible) this.set({ on: false });
  },
};
