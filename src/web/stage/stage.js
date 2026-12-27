import { CHARACTER_SVG } from './character.js';
/* EqImage stage engine. No dependencies.
 * Living background: gradient light, construction guides, giant wordmark, halo rings,
 * an interactive character cut-out, and a weather canvas (rain, equation rain, leaves).
 *
 *   const stage = mountStage(el, { characterUrl, expressions: { happy: 'art/expr/happy.png', ... }, time, weather });
 *   stage.setTime('sunrise'|'afternoon'|'night')
 *   stage.setWeather('rain'|'equation'|'leaves'|'blossom'|'fireworks'|'spotlight'|'clear')   (fireworks + spotlight switch to night)
 *   mountStage(el, { characterUrl: 'art/character.png', portraits: { happy: 'art/portraits/happy.png', shy: '...', surprised: '...', annoyed: '...' },
 *                    shape: { head: { cx: .52, cy: .19, rx: .2, ry: .13 }, hairV: .3, hp: { u: .52, v: .15 } } })   your OWN picture + reaction portraits
 *   mountStage(el, { vrmUrl: 'art/character.vrm' })  optional 3D character (VRoid .vrm). Missing or broken file = the built-in 2D character stays.
 *   stage.setLife(true|false)   idle life: breathing, blinking, hair sway, glances (on by default)
 *   stage.setPhoto(url|null)   stage.setActive(bool)   stage.setMood('shy'|'happy'|'surprised'|'annoyed'|'sleepy'|null)
 *   stage.destroy()
 *
 * Touch her: head = surprised, body = shy, hair = playful flip. Hold = happy. Drag = she sways with you.
 * Poke fast = annoyed. Leave her alone = she falls asleep. The world reacts (aura colour, rain, particles).
 */
const THEMES = {
  sunrise:   { streak: [255, 250, 244], k: 1.0, glyph: [255, 244, 230], leaves: ['#d62828', '#e85d04', '#f48c06', '#9d0208'] },
  afternoon: { streak: [66, 84, 98],    k: 0.85, glyph: [40, 54, 66],   leaves: ['#c1121f', '#e36414', '#bc4749', '#9a031e'] },
  night:     { streak: [196, 210, 224], k: 0.95, glyph: [235, 232, 226], leaves: ['#ff5d5d', '#ff8c42', '#d62828', '#ffb703'] },
};
const MOODS = {
  surprised: { label: 'SURPRISED', rgb: '170,225,255', dur: 1.5, rain: 1.15 },
  shy:       { label: 'SHY',       rgb: '255,120,165', dur: 2.6, rain: .8 },
  happy:     { label: 'HAPPY',     rgb: '255,212,110', dur: 2.6, rain: .65 },
  annoyed:   { label: 'ANNOYED',   rgb: '255,72,60',   dur: 2.4, rain: 1.8 },
  sleepy:    { label: 'SLEEPY',    rgb: '130,150,255', dur: 0,   rain: .7 },
  numb:      { label: 'NUMB',      rgb: '168,172,184', dur: 2.2, rain: 1 },
};
const NIGHT_ONLY = { fireworks: 1, spotlight: 1 };
const PETAL = new Path2D('M0 -1 C.55 -.95 1 -.2 .5 .7 C.3 1 .1 .95 0 .7 C-.1 .95 -.3 1 -.5 .7 C-1 -.2 -.55 -.95 0 -1Z');
const PETAL_COLORS = ['#ffc4d8', '#ffd8e6', '#ffb1cb', '#fff0f5', '#ffa3c2'];
const FW_COLORS = [[255, 96, 120], [255, 204, 96], [120, 222, 255], [192, 136, 255], [124, 255, 196], [255, 255, 255]];
const GLYPHS = ['0', '1', '2', '3', '5', '7', '9', 'cos', 'π', '∑', '−', '+', 'u', 'v', '0.7', '12', 'x', 'n'];
const UI = 'a,button,input,textarea,select,label,[role=dialog],.pill,.plate,.sheet,.pop,.tagline';
const HEART = new Path2D('M0 .9 C-1.1 .1 -1 -.7 -.45 -.75 C-.2 -.78 0 -.55 0 -.4 C0 -.55 .2 -.78 .45 -.75 C1 -.7 1.1 .1 0 .9Z');
const SPARK = new Path2D('M0 -1 C.12 -.25 .25 -.12 1 0 C.25 .12 .12 .25 0 1 C-.12 .25 -.25 .12 -1 0 C-.25 -.12 -.12 -.25 0 -1Z');
const ANGER = new Path2D('M-.9 -.3 Q-.3 -.3 -.3 -.9 M.9 -.3 Q.3 -.3 .3 -.9 M-.9 .3 Q-.3 .3 -.3 .9 M.9 .3 Q.3 .3 .3 .9');

/* Blossom branches: drawn once as SVG (no image files). side 0 = top-left, 1 = top-right (mirrored). */
function branch(id, side) {
  let seed = side ? 7 : 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const C = [
    [[-10, 26], [110, 6], [214, 66], [306, 188], 11],
    [[112, 24], [152, 74], [166, 112], [150, 176], 6],
    [[212, 64], [262, 40], [304, 62], [350, 46], 5],
    [[246, 118], [260, 158], [296, 176], [338, 238], 4],
  ];
  const at = (c, t) => { const u = 1 - t; return [0, 1].map((k) => u * u * u * c[0][k] + 3 * u * u * t * c[1][k] + 3 * u * t * t * c[2][k] + t * t * t * c[3][k]); };
  let paths = '', flowers = '';
  C.forEach((c, i) => {
    paths += `<path d="M${c[0]} C${c[1]} ${c[2]} ${c[3]}" fill="none" stroke="#3b2230" stroke-width="${c[4]}" stroke-linecap="round"/><path d="M${c[0]} C${c[1]} ${c[2]} ${c[3]}" fill="none" stroke="#7a4a58" stroke-width="${Math.max(1, c[4] * .22)}" stroke-linecap="round" opacity=".55" transform="translate(-1 -1.5)"/>`;
    const n = [9, 5, 5, 4][i];
    for (let k = 0; k < n; k++) {
      const t = .12 + (k / n) * .88, [x, y] = at(c, t), sc = (.45 + rnd() * .5) * (1 - t * .2);
      flowers += `<use href="#bl${id}" transform="translate(${(x + (rnd() - .5) * 34).toFixed(1)} ${(y + (rnd() - .3) * 34).toFixed(1)}) rotate(${(rnd() * 72) | 0}) scale(${sc.toFixed(2)})"/>`;
      if (rnd() < .5) flowers += `<circle cx="${(x + (rnd() - .5) * 46).toFixed(1)}" cy="${(y + rnd() * 30).toFixed(1)}" r="${(2.5 + rnd() * 2.5).toFixed(1)}" fill="#ff93b4"/>`;
    }
  });
  const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cx="0" cy="-11" rx="8.5" ry="13" fill="url(#bg${id})" transform="rotate(${a})"/>`).join('');
  return `<svg class="st-br st-br${side}" viewBox="0 0 400 300" preserveAspectRatio="xMinYMin meet"><defs>
    <radialGradient id="bg${id}" cx=".5" cy=".85" r=".9"><stop offset="0" stop-color="#ff8fb1"/><stop offset=".45" stop-color="#ffd0df"/><stop offset="1" stop-color="#fff6f9"/></radialGradient>
    <g id="bl${id}">${petals}<circle r="3.4" fill="#f2557f"/><g stroke="#f2557f" stroke-width="1" stroke-linecap="round"><path d="M0 0l0-8M0 0l7-4M0 0l-7-4M0 0l4 7M0 0l-4 7"/></g></g></defs>
    <g class="sway">${paths}${flowers}</g></svg>`;
}

export function mountStage(root, opts = {}) {
  const o = Object.assign({ characterUrl: null, expressions: {}, wordmark: 'EQIMAGE', time: 'sunrise', weather: 'rain', life: true, onTime: null, vrmUrl: null, portraits: {}, shape: null, perform: null }, opts);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fine = window.matchMedia('(pointer: fine)');
  const R = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  root.classList.add('st');
  root.dataset.time = o.time;
  root.innerHTML = `
    <div class="st-bg"><i class="st-blob b1"></i><i class="st-blob b2"></i><i class="st-blob b3"></i></div>
    <div class="st-photo"></div>
    <div class="st-guides" aria-hidden="true"><i class="gv v1"></i><i class="gv v2"></i><i class="gh h1"></i><i class="gh h2"></i>
      <b class="gn n1"></b><b class="gn n2"></b><b class="gn n3"></b><b class="gn n4"></b></div>
    <div class="st-word" aria-hidden="true">${o.wordmark}</div>
    <div class="st-dim"></div>
    <canvas class="st-fx-back" aria-hidden="true"></canvas>
    ${o.perform ? '<div class="st-perf" aria-hidden="true"><div class="st-perf-in"></div><i class="st-perf-lit"></i></div>' : ''}
    <div class="st-char-wrap">
      <i class="st-cone"></i>
      <div class="st-portrait" aria-hidden="true"><img alt="" draggable="false"></div>
      <svg class="st-halo" viewBox="-100 -100 200 200" aria-hidden="true">
        <g class="ring r1"><circle r="94"/><circle class="dot" cx="94" cy="0" r="2.4"/></g>
        <g class="ring r2"><circle r="78" stroke-dasharray="1 5"/></g>
        <g class="ring r3"><circle r="62" stroke-dasharray="46 12 3 12"/></g>
      </svg>
      <div class="st-aura"></div>
      <div class="st-body">${o.characterUrl ? '<img class="st-char" alt="" draggable="false" decoding="async"><img class="st-char st-char-x" alt="" draggable="false">' : CHARACTER_SVG}</div>
      <div class="st-mood" aria-hidden="true"><i></i><span></span></div>
      <div class="st-hint" aria-hidden="true"><i></i>Touch · Hold · Drag</div>
    </div>
    <div class="st-branches" aria-hidden="true">${branch('A', 0)}${branch('B', 1)}</div>
    <canvas class="st-fx" aria-hidden="true"></canvas>
    <div class="st-vig"></div>`;
  root.dataset.scene = o.weather;
  if (o.perform) root.classList.add('st-pfm');

  const wrap = root.querySelector('.st-char-wrap');
  const body = root.querySelector('.st-body');
  const charEl = root.querySelector('.st-char');
  const exprEl = root.querySelector('.st-char-x');
  const svgEl = root.querySelector('svg.eqc');
  const aura = root.querySelector('.st-aura');
  const moodEl = root.querySelector('.st-mood');
  const hintEl = root.querySelector('.st-hint');
  /* shapes that differ between the built-in character and a custom picture */
  const SH = o.shape || {};
  const HEAD = svgEl ? { cx: .5, cy: .31, rx: .2, ry: .17 } : (SH.head || { cx: .62, cy: .26, rx: .3, ry: .24 });
  const HAIR_V = svgEl ? .56 : (SH.hairV != null ? SH.hairV : .42), HP = svgEl ? { u: .5, v: .3 } : (SH.hp || { u: .62, v: .2 });
  const portraitEl = root.querySelector('.st-portrait'), portraitImg = portraitEl.querySelector('img');
  Object.values(o.portraits || {}).forEach((u) => { const im = new Image(); im.src = u; });

  /* ---------- character: built-in vector (default) or your own picture ---------- */
  let mask = null, mw = 0, mh = 0;
  function buildMask(src, w, h) {
    const im = new Image();
    im.onload = () => {
      try { /* alpha mask so only her body (not the empty space around her) reacts to touch */
        const w0 = w || im.naturalWidth, h0 = h || im.naturalHeight; mw = Math.round(w0 / 4); mh = Math.round(h0 / 4);
        const c = document.createElement('canvas'); c.width = mw; c.height = mh;
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, mw, mh);
        const d = g.getImageData(0, 0, mw, mh).data; const m = new Uint8Array(mw * mh);
        for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3];
        mask = m;
      } catch (e) { mask = null; /* file:// canvas is tainted: fall back to an approximate shape */ }
    };
    im.src = src;
    return im;
  }
  if (svgEl) {
    root.classList.add('has-char', 'st-svg');
    const flat = CHARACTER_SVG.replace('<svg class="eqc"', '<svg class="eqc still" width="708" height="1069"');
    buildMask('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(flat), 708, 1069);
  } else {
    const probe = buildMask(o.characterUrl, 0, 0);
    probe.addEventListener('load', () => { charEl.src = o.characterUrl; root.classList.add('has-char'); });
  }
  let vrmC = null, vrmAcc = 0, lastSide = 1;
  if (o.vrmUrl && svgEl) {
    fetch(o.vrmUrl, { method: 'HEAD' }).then((r) => { if (!r.ok) throw new Error('no model'); return import('./vrm-character.js'); })
      .then((m) => m.createVrmCharacter(body, o.vrmUrl))
      .then((c) => { vrmC = c; root.classList.add('st-vrm'); c.setLight(time, weather); if (mood) c.setMood(mood, lastSide); })
      .catch(() => { /* keep the built-in character */ });
  }
  const exprReady = {};
  Object.entries(o.expressions || {}).forEach(([name, url]) => { const im = new Image(); im.onload = () => { exprReady[name] = url; }; im.src = url; });

  /* ---------- canvas ---------- */
  const cv = root.querySelector('.st-fx');
  const ctx = cv.getContext('2d');
  const cvB = root.querySelector('.st-fx-back'), ctxB = cvB.getContext('2d');   /* behind her: fireworks, bokeh, dust in the light */
  let W = 0, H = 0, dpr = 1, small = false;
  let weather = o.weather, time = o.time;
  let streaks = [], drops = [], glyphs = [], leaves = [], parts = [], petals = [], bokeh = [], motes = [], rockets = [], fw = [], flashes = [];
  let life = o.life !== false, lookUp = 0, fwGlow = 0, fwT = .4, backDirty = false, ambientOn = false, coneX = 0, coneW = 0;
  let raf = 0, last = 0, acc = 0, active = true, hidden = document.hidden;
  let px = 0, py = 0, tpx = 0, tpy = 0, wind = .2, windKick = 0, rainK = 1;

  const dropSprite = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.translate(32, 32);
    const b = g.createLinearGradient(0, -28, 0, 28);
    b.addColorStop(0, 'rgba(0,0,0,.24)'); b.addColorStop(.45, 'rgba(255,255,255,.07)'); b.addColorStop(1, 'rgba(255,255,255,.42)');
    g.beginPath(); g.ellipse(0, 0, 23, 28, 0, 0, Math.PI * 2); g.fillStyle = b; g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.4)'; g.stroke();
    g.beginPath(); g.ellipse(0, 11, 14, 11, 0, 0, Math.PI); g.fillStyle = 'rgba(255,255,255,.26)'; g.fill();
    g.beginPath(); g.ellipse(-8, -12, 5, 7.5, -.5, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,.95)'; g.fill();
    return c;
  })();
  const leafPath = (() => {
    const lobes = [[-198, .5], [-142, .78], [-90, 1], [-38, .78], [18, .5]];
    const P = new Path2D(); const pts = [];
    const pol = (deg, r) => { const a = deg * Math.PI / 180; return [Math.cos(a) * r, Math.sin(a) * r]; };
    lobes.forEach(([a, L], i) => { pts.push(pol(a - 14, .6 * L), pol(a, L), pol(a + 14, .6 * L)); const n = lobes[i + 1]; if (n) pts.push(pol((a + n[0]) / 2, .3)); });
    pts.push(pol(90, .42)); pts.forEach(([x, y], i) => (i ? P.lineTo(x, y) : P.moveTo(x, y))); P.closePath(); P.moveTo(0, .3); P.lineTo(0, 1.15);
    return P;
  })();

  const bokehSprites = ['255,168,200', '255,236,214', '255,208,120'].map((rgb) => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 62);
    r.addColorStop(0, `rgba(${rgb},.22)`); r.addColorStop(.78, `rgba(${rgb},.32)`); r.addColorStop(.93, `rgba(${rgb},.78)`); r.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); return c;
  });
  const flashSprite = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(.25, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return c; })();

  function seed() {
    const k = Math.max(.5, Math.min(1.6, (W * H) / (1440 * 800))) * (small ? .55 : 1);
    const layer = (n, len, spd, a, w) => Array.from({ length: Math.round(n * k) }, () => ({ x: R(-.3 * W, 1.1 * W), y: R(-H, H), len: R(...len), v: R(...spd), a: a * R(.7, 1.1), w }));
    streaks = [layer(80, [12, 24], [520, 680], .34, .9), layer(54, [26, 46], [760, 980], .46, 1.2), layer(22, [70, 130], [1300, 1700], .62, 1.8)];
    drops = Array.from({ length: Math.min(64, Math.round(46 * k)) }, () => newDrop(true));
    glyphs = Array.from({ length: Math.round(28 * k) }, () => newGlyph(true));
    leaves = Array.from({ length: Math.round(30 * k) }, () => newLeaf(true));
    petals = Array.from({ length: Math.round(54 * k) }, () => newPetal(true));
    bokeh = Array.from({ length: Math.round(20 * k) }, newBokeh);
    motes = Array.from({ length: Math.round(70 * k) }, () => newMote(true));
    rockets = []; fw = []; flashes = [];
  }
  function newPetal(init) { const z = Math.random(); return { x: R(-.1 * W, 1.15 * W), y: init ? R(-30, H) : R(-60, -10), z, s: 5 + z * 11, vy: 34 + z * 70, vx: R(-14, 10), rot: R(0, 6.28), vr: R(-1.6, 1.6), ph: R(0, 6.28), c: PETAL_COLORS[(Math.random() * 5) | 0], a: .45 + z * .5 }; }
  function newBokeh() { return { x: R(0, W), y: R(0, H), r: R(20, 74) * (small ? .6 : 1), vx: R(-7, 7), vy: R(-14, -3), ph: R(0, 6.28), sp: R(.4, 1.1), i: (Math.random() * 3) | 0, a: R(.4, 1) }; }
  function newMote(init) { const y = init ? R(0, H) : H + 10, u = y / H, hw = coneW * (.1 + .7 * u); return { x: coneX + R(-hw, hw), y, r: R(.8, 2.6), vy: R(-14, -4), vx: R(-5, 5), ph: R(0, 6.28), sp: R(.6, 2) }; }
  function newDrop(initial) { const r = 3 + Math.pow(Math.random(), 1.9) * 9; return { x: R(0, W), y: R(0, H), r, a: initial ? R(.4, 1) : 0, fade: 1, age: 0, life: R(16, 40), run: 0, v: 0, t0y: 0, trail: 0 }; }
  function newGlyph(init) { return { x: R(0, W), y: init ? R(-20, H) : R(-60, -10), v: R(40, 95), s: R(12, 19), ch: GLYPHS[(Math.random() * GLYPHS.length) | 0] }; }
  function newLeaf(init) { return { x: R(-.1 * W, 1.1 * W), y: init ? R(-30, H) : R(-60, -20), s: R(9, 22), vy: R(50, 110), vx: R(-20, 20), rot: R(0, 6.28), vr: R(-1.8, 1.8), ph: R(0, 6.28), c: (Math.random() * 4) | 0, a: R(.75, 1) }; }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = root.clientWidth; H = root.clientHeight; small = W < 700;
    cv.width = cvB.width = Math.round(W * dpr); cv.height = cvB.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctxB.setTransform(dpr, 0, 0, dpr, 0, 0);
    const wr = wrap.getBoundingClientRect(); coneW = wr.width * .55; coneX = wr.left + wr.width / 2;
    seed(); if (reduce.matches) draw(0, 0);
  }

  /* ---------- weather ---------- */
  function drawDrops(d) {
    for (const p of drops) {
      p.age += d;
      if (p.age > p.life) p.fade = Math.max(0, p.fade - d * .8); else if (p.a < 1) p.a = Math.min(1, p.a + d * .6);
      if (p.fade <= 0 || p.y > H + 20) { Object.assign(p, newDrop(false)); continue; }
      if (!p.run && p.r > 4.2 && Math.random() < d * .05) { p.run = R(50, 170); p.t0y = p.y; p.trail = 1; p.v = 0; }
      if (p.run > 0) { p.v = Math.min(p.v + 380 * d, R(90, 160)); p.y += p.v * d; p.run -= p.v * d; p.r *= 1 - .015 * d; if (p.run <= 0) { p.run = 0; p.v = 0; } }
      else if (p.trail > 0) p.trail -= d / 5;
      const al = p.a * p.fade;
      if (p.trail > 0 && p.t0y < p.y) { ctx.strokeStyle = `rgba(255,255,255,${(.13 * p.trail * al).toFixed(3)})`; ctx.lineWidth = p.r * .5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(p.x, p.t0y); ctx.lineTo(p.x, p.y); ctx.stroke(); }
      ctx.globalAlpha = al; ctx.drawImage(dropSprite, p.x - p.r * .9, p.y - p.r * 1.1, p.r * 1.8, p.r * 2.2); ctx.globalAlpha = 1;
    }
  }
  function drawStreaks(d, scale) {
    const th = THEMES[time], w = wind + windKick, dx = Math.sin(w), dy = Math.cos(w), sp = rainK;
    ctx.lineCap = 'round';
    streaks.forEach((L) => {
      ctx.strokeStyle = `rgba(${th.streak.join(',')},${(L[0].a * th.k * scale * clamp(.7 + .3 * rainK, .6, 1.4)).toFixed(3)})`; ctx.lineWidth = L[0].w; ctx.beginPath();
      for (const s of L) {
        s.y += s.v * sp * d * dy; s.x += s.v * sp * d * dx;
        if (s.y - s.len > H || s.x > W + 120) { s.y = R(-120, -10); s.x = R(-.35 * W, 1.05 * W); }
        ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - dx * s.len, s.y - dy * s.len);
      }
      ctx.stroke();
    });
  }
  function drawGlyphs(d) {
    const th = THEMES[time]; ctx.textBaseline = 'top';
    for (const g of glyphs) {
      g.y += g.v * d; g.x += Math.sin(wind + windKick) * g.v * d * .4; if (g.y > H + 20) Object.assign(g, newGlyph(false));
      const a = Math.sin(Math.PI * clamp((g.y + 20) / (H + 40), 0, 1)) * .6;
      ctx.font = `${g.s}px "JetBrains Mono", monospace`; ctx.fillStyle = `rgba(${th.glyph.join(',')},${a.toFixed(3)})`; ctx.fillText(g.ch, g.x, g.y);
    }
  }
  function drawLeaves(d, t) {
    const th = THEMES[time];
    for (const l of leaves) {
      l.y += l.vy * d; l.x += (l.vx + Math.sin(t * 1.3 + l.ph) * 38 + Math.sin(wind + windKick) * l.vy * .5) * d; l.rot += l.vr * d;
      if (l.y > H + 30 || l.x > W + 40 || l.x < -60) Object.assign(l, newLeaf(false));
      ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.rot); ctx.scale(l.s, l.s * (.7 + .3 * Math.cos(t * 2 + l.ph)));
      ctx.globalAlpha = l.a; ctx.fillStyle = th.leaves[l.c]; ctx.strokeStyle = th.leaves[l.c]; ctx.lineWidth = 1 / l.s; ctx.fill(leafPath); ctx.stroke(leafPath); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------- scene: cherry blossom ---------- */
  function drawPetals(d, t) {
    const w = Math.sin(wind + windKick);
    petals.sort((a, b) => a.z - b.z);
    for (const p of petals) {
      p.y += p.vy * d; p.x += (p.vx + Math.sin(t * 1.1 + p.ph) * 30 * (.4 + p.z) + w * p.vy * .6) * d; p.rot += p.vr * d;
      if (p.y > H + 24 || p.x > W + 40 || p.x < -60) Object.assign(p, newPetal(false));
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(p.s * .62, p.s * (.45 + .55 * Math.abs(Math.cos(t * 1.7 + p.ph))));
      ctx.globalAlpha = p.a; ctx.fillStyle = p.c; ctx.fill(PETAL); ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  function drawBokeh(d, t) {
    ctxB.globalCompositeOperation = 'lighter';
    for (const b of bokeh) {
      b.x += (b.vx + Math.sin(wind) * 6) * d; b.y += b.vy * d;
      if (b.y < -b.r) { b.y = H + b.r; b.x = R(0, W); } if (b.x < -b.r) b.x = W + b.r; if (b.x > W + b.r) b.x = -b.r;
      ctxB.globalAlpha = clamp(.2 + .5 * (.5 + .5 * Math.sin(t * b.sp + b.ph)), 0, 1) * b.a * (time === 'afternoon' ? .6 : 1);
      ctxB.drawImage(bokehSprites[b.i], b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
    ctxB.globalAlpha = 1; ctxB.globalCompositeOperation = 'source-over';
  }

  /* ---------- scene: fireworks ---------- */
  function burst(x, y) {
    const c = FW_COLORS[(Math.random() * FW_COLORS.length) | 0], c2 = FW_COLORS[(Math.random() * FW_COLORS.length) | 0], r = Math.random();
    const kind = r < .5 ? 'peony' : r < .72 ? 'ring' : r < .88 ? 'willow' : 'heart', k = small ? .62 : 1, n = Math.round((kind === 'peony' ? 76 : kind === 'willow' ? 54 : 50) * k);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + R(-.05, .05); let vx, vy, life = R(1.3, 2.1), g = 80, drag = 1.25, col = i % 3 ? c : c2;
      if (kind === 'peony') { const sp = R(90, 330) * k; vx = Math.cos(a) * sp; vy = Math.sin(a) * sp; }
      else if (kind === 'ring') { vx = Math.cos(a) * 270 * k; vy = Math.sin(a) * 270 * k; col = c; }
      else if (kind === 'willow') { const sp = R(60, 230) * k; vx = Math.cos(a) * sp; vy = Math.sin(a) * sp; life = R(2.2, 3.1); g = 95; drag = .55; col = [255, 206, 120]; }
      else { const q = (i / n) * 6.283; vx = 13 * Math.pow(Math.sin(q), 3) * 17 * k; vy = -(13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q)) * 17 * k; col = [255, 96, 140]; life = 1.7; drag = 1.4; }
      fw.push({ x, y, px: x, py: y, vx, vy, age: 0, life, g, drag, c: col, s: R(1.6, 3.2) });
    }
    if (fw.length > 640) fw.splice(0, fw.length - 640);
    flashes.push({ x, y, c, age: 0 }); if (vrmC) vrmC.flash(c);
    fwGlow = Math.min(1.2, fwGlow + .9); lookUp = 1;
    if (!mood && Math.random() < .3) setMood('happy', 1.3);
  }
  function drawFireworks(d) {
    fwT -= d; if (fwT <= 0 && rockets.length < 4) {
      fwT = R(.4, 1.1);
      rockets.push({ x: R(.1, .9) * W, y: H + 10, vx: R(-16, 16), v: R(560, 720) * clamp(H / 800, .7, 1.3), ty: R(.1, .46) * H, trail: [] });
    }
    ctxB.globalCompositeOperation = 'lighter'; ctxB.lineCap = 'round';
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]; r.v -= 300 * d; r.y -= r.v * d; r.x += r.vx * d; r.trail.push([r.x, r.y]); if (r.trail.length > 9) r.trail.shift();
      for (let j = 1; j < r.trail.length; j++) { ctxB.strokeStyle = `rgba(255,236,200,${(j / r.trail.length * .7).toFixed(2)})`; ctxB.lineWidth = 1 + j * .22; ctxB.beginPath(); ctxB.moveTo(r.trail[j - 1][0], r.trail[j - 1][1]); ctxB.lineTo(r.trail[j][0], r.trail[j][1]); ctxB.stroke(); }
      if (r.v < 70 || r.y <= r.ty) { burst(r.x, r.y); rockets.splice(i, 1); }
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.age += d; if (f.age > .55) { flashes.splice(i, 1); continue; }
      const u = 1 - f.age / .55, R2 = H * (.35 + .25 * (1 - u));
      const gr = ctxB.createRadialGradient(f.x, f.y, 0, f.x, f.y, R2); gr.addColorStop(0, `rgba(${f.c},${(.32 * u).toFixed(3)})`); gr.addColorStop(1, `rgba(${f.c},0)`);
      ctxB.globalAlpha = 1; ctxB.fillStyle = gr; ctxB.fillRect(f.x - R2, f.y - R2, R2 * 2, R2 * 2);
      ctxB.globalAlpha = .9 * u * u; ctxB.drawImage(flashSprite, f.x - 70, f.y - 70, 140, 140);
    }
    for (let i = fw.length - 1; i >= 0; i--) {
      const p = fw[i]; p.age += d; if (p.age >= p.life) { fw.splice(i, 1); continue; }
      p.px = p.x; p.py = p.y; p.vx *= 1 - p.drag * d; p.vy = p.vy * (1 - p.drag * d) + p.g * d; p.x += p.vx * d; p.y += p.vy * d;
      const u = 1 - p.age / p.life, a = Math.pow(u, 1.3);
      ctxB.strokeStyle = `rgba(${p.c},${a.toFixed(3)})`; ctxB.lineWidth = p.s * (.5 + u); ctxB.beginPath(); ctxB.moveTo(p.px, p.py); ctxB.lineTo(p.x, p.y); ctxB.stroke();
      if (u > .6) { ctxB.globalAlpha = a; ctxB.fillStyle = `rgb(${p.c})`; ctxB.beginPath(); ctxB.arc(p.x, p.y, p.s * .8, 0, 6.283); ctxB.fill(); ctxB.globalAlpha = 1; }
    }
    ctxB.globalCompositeOperation = 'source-over';
  }

  /* ---------- scene: spotlight (dust floating in the beam) ---------- */
  function drawMotes(d, t) {
    ctxB.globalCompositeOperation = 'lighter';
    for (const m of motes) {
      m.y += m.vy * d; m.x += (m.vx + Math.sin(t * .8 + m.ph) * 6) * d;
      if (m.y < -10) Object.assign(m, newMote(false));
      ctxB.globalAlpha = .25 + .55 * (.5 + .5 * Math.sin(t * m.sp * 2 + m.ph));
      ctxB.fillStyle = '#ffe9fb'; ctxB.beginPath(); ctxB.arc(m.x, m.y, m.r, 0, 6.283); ctxB.fill();
    }
    ctxB.globalAlpha = 1; ctxB.globalCompositeOperation = 'source-over';
  }

  /* ---------- emotion particles ---------- */
  function emit(type, x, y, n, extra) {
    if (pfOn() && !pf.keyed) return;      /* the opaque clips already have their own effects */
    for (let i = 0; i < n; i++) {
      const base = { type, x: x + R(-14, 14), y: y + R(-10, 10), age: 0, rot: R(-.4, .4), vr: R(-1, 1) };
      if (type === 'heart') parts.push(Object.assign(base, { vx: R(-34, 34), vy: R(-150, -70), life: R(1.5, 2.3), s: R(9, 19), c: ['255,105,150', '255,140,175', '255,70,120'][(Math.random() * 3) | 0] }));
      else if (type === 'spark') parts.push(Object.assign(base, { vx: R(-90, 90), vy: R(-100, 20), life: R(.8, 1.5), s: R(6, 14), c: ['255,226,140', '255,255,255', '255,200,90'][(Math.random() * 3) | 0] }));
      else if (type === 'bang') parts.push(Object.assign(base, { x, y, vx: 0, vy: -26, life: 1.3, s: 46, c: '255,255,255' }));
      else if (type === 'anger') parts.push(Object.assign(base, { x: x + R(-30, 30), y: y + R(-24, 4), vx: 0, vy: -8, life: 1.5, s: R(16, 22), c: '255,60,50' }));
      else if (type === 'zzz') parts.push(Object.assign(base, { vx: R(8, 22), vy: -R(26, 40), life: 2.8, s: R(14, 22), c: '170,185,255' }));
    }
  }
  function drawParts(d, t) {
    if (!parts.length) return;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.age += d;
      if (p.age >= p.life) { parts.splice(i, 1); continue; }
      const u = p.age / p.life, a = Math.sin(Math.PI * Math.min(1, u * 1.15)) * (p.type === 'bang' ? 1 : .95);
      p.x += p.vx * d; p.y += p.vy * d; p.rot += p.vr * d;
      ctx.save(); ctx.translate(p.x, p.y); ctx.globalAlpha = clamp(a, 0, 1);
      if (p.type === 'heart') { ctx.rotate(p.rot * .5); ctx.scale(p.s, p.s); ctx.fillStyle = `rgb(${p.c})`; ctx.fill(HEART); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.ellipse(-.4, -.45, .13, .2, -.6, 0, 6.3); ctx.fill(); }
      else if (p.type === 'spark') { const tw = .65 + .35 * Math.sin(t * 18 + p.rot * 9); ctx.rotate(p.rot); ctx.scale(p.s * tw, p.s * tw); ctx.fillStyle = `rgb(${p.c})`; ctx.fill(SPARK); }
      else if (p.type === 'bang') { const k = 1 + .25 * Math.sin(Math.min(1, u * 3) * Math.PI); ctx.font = `600 ${p.s * k}px "Lexend Zetta", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = 'rgba(229,56,59,.9)'; ctx.lineWidth = 3; ctx.strokeText('!', 0, 0); ctx.fillText('!', 0, 0); }
      else if (p.type === 'anger') { const k = 1 + .22 * Math.sin(t * 16); ctx.scale(p.s * k, p.s * k); ctx.strokeStyle = `rgb(${p.c})`; ctx.lineWidth = .24; ctx.lineCap = 'round'; ctx.stroke(ANGER); }
      else if (p.type === 'zzz') { ctx.font = `300 ${p.s}px "Lexend Zetta", sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = `rgb(${p.c})`; ctx.fillText('z', 0, 0); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function draw(d, t) {
    ctx.clearRect(0, 0, W, H);
    if (weather === 'rain') { drawStreaks(d, 1); drawDrops(d); }
    else if (weather === 'equation') { drawStreaks(d, .45); drawGlyphs(d); drawDrops(d); }
    else if (weather === 'leaves') drawLeaves(d, t);
    else if (weather === 'blossom') drawPetals(d, t);
    drawParts(d, t);
    const needBack = weather === 'fireworks' || weather === 'blossom' || weather === 'spotlight';
    if (needBack || backDirty) ctxB.clearRect(0, 0, W, H);
    backDirty = needBack;
    if (weather === 'fireworks') drawFireworks(d); else if (weather === 'blossom') drawBokeh(d, t); else if (weather === 'spotlight') drawMotes(d, t);
  }

  /* ---------- character physics (springs) ---------- */
  const sp = (x = 0) => ({ x, v: 0, t: x, k: 140, c: 10 });
  const S = { tx: sp(), ty: sp(), rz: sp(), rx: sp(), ry: sp(), sx: sp(1), sy: sp(1) };
  const step = (s, d) => { s.v += (s.k * (s.t - s.x) - s.c * s.v) * d; s.x += s.v * d; };
  let hover = false, dragTx = 0, dragTilt = 0, shakeT = 0;
  let mood = null, moodT = 0, holding = false, lastAct = performance.now();

  /* ---------- perform: she acts in YOUR video clips (idle, story, smile, surprised, angry, shy, wink, cheer) ---------- */
  const PF_NAMES = ['idle', 'story', 'smile', 'surprised', 'angry', 'shy', 'wink', 'cheer'];
  const PF_MOOD = { smile: 'happy', wink: 'happy', cheer: 'happy', surprised: 'surprised', angry: 'annoyed', shy: 'shy' };
  const PF_WIDE = { surprised: 1, angry: 1, cheer: 1 };   /* clips with effects around her: open the soft mask so the effects are not clipped */
  const PF_STORY = [[0, 'numb'], [1.3, 'happy'], [2, 'surprised'], [3.4, 'annoyed'], [4.6, 'shy'], [6.1, 'happy']];
  const PF_STORY_K = [[0, 'happy'], [1.2, 'surprised'], [2.3, 'happy'], [3.5, 'shy'], [4.9, 'numb'], [6.2, 'annoyed'], [7.7, 'happy']];   /* same, for the transparent clips */   /* mood label along the 'story' clip */
  const pfEl = root.querySelector('.st-perf'), pfIn = pfEl && pfEl.firstElementChild;
  const pfOpt = typeof o.perform === 'object' && o.perform ? o.perform : {};
  const pfNoAlpha = (() => { const u = navigator.userAgent || ''; return /iPhone|iPad|iPod/i.test(u) || (/Safari/.test(u) && !/Chrome|Chromium|Edg|OPR|Android|Firefox|FxiOS/.test(u)); })();   /* Safari cannot show the transparent video */
  const pf = pfEl ? { v: {}, cur: '', hold: true, on: false, keyed: false, lean: 0, base: ((typeof o.perform === 'string' ? o.perform : pfOpt.base) || '').replace(/\/*$/, '/') } : null;
  const pfOn = () => !!(pf && pf.on);
  const isStory = (n) => n === 'story' || n === 'story2';
  const isLoop = (n) => isStory(n) || n === 'idle' || n === 'idle2';   /* clips that repeat by cross-fading into a second copy of themselves */
  function pfBuild(keyed) {
    pf.keyed = keyed; pf.on = false; pf.cur = ''; pf.v = {}; pfIn.textContent = '';
    root.classList.toggle('st-keyed', keyed); root.classList.remove('st-perf-on');
    const mk = (key, file) => {
      const v = document.createElement('video');
      v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto'; v.disablePictureInPicture = true; v.dataset.n = key;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.src = pf.base + (keyed ? 'keyed/' + file + '.webm' : file + '.mp4');
      v.addEventListener('ended', () => { if (pf.cur === key) pfRest(); });
      pfIn.appendChild(v); pf.v[key] = v; return v;
    };
    PF_NAMES.forEach((n) => mk(n, n)); mk('story2', 'story'); mk('idle2', 'idle');
    const first = pf.v.idle;
    const good = () => { if (pf.on || pf.v.idle !== first) return; pf.on = true; root.classList.remove('st-perf-fail'); root.classList.add('st-perf-on', 'has-char'); pfPlay('idle'); };
    first.addEventListener('loadeddata', good);
    first.addEventListener('error', () => { if (pf.v.idle !== first) return; if (keyed) pfBuild(false); else if (!pf.on) root.classList.add('st-perf-fail'); });
    if (first.readyState >= 2) good();
  }
  if (pf) { pfBuild(pfOpt.keyed === true || (pfOpt.keyed !== false && !pfNoAlpha)); setTimeout(() => { if (!pf.on) root.classList.add('st-perf-fail'); }, 7000); }
  function pfPlay(n, hold, life) {
    if (!pfOn()) return;
    if (n === pf.cur && isLoop(n)) n = ({ story: 'story2', story2: 'story', idle: 'idle2', idle2: 'idle' })[n];   /* a second copy lets a replay cross-fade instead of jumping */
    else if (n === 'idle' && pf.cur === 'idle2') n = 'idle';
    const v = pf.v[n]; if (!v) return;
    const prev = pf.v[pf.cur];
    pf.cur = n; pf.hold = !!hold; pf.life = !!life;
    if (v.currentTime > .05) { try { v.currentTime = 0; } catch (e) { /* ignore */ } }
    const go = !hold && !reduce.matches && active && !hidden;
    if (go) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause();
    Object.keys(pf.v).forEach((k) => { if (pf.v[k] !== v) pf.v[k].classList.remove('on'); });
    v.classList.add('on');
    pfEl.classList.toggle('st-wide', !!(PF_WIDE[n] || isStory(n)));
    if (prev && prev !== v) setTimeout(() => { if (pf.cur !== prev.dataset.n) { prev.pause(); try { prev.currentTime = 0; } catch (e) { /* ignore */ } } }, 360);
    if (PF_MOOD[n] && go) setMood(PF_MOOD[n], (v.duration || 1.6) + .2);
  }
  function pfRest() {
    if (activity !== 'working') clearMood();
    if (activity === 'working') pfPlay('story');
    else pfPlay('idle');
  }
  /* video frame (16:9) -> screen, and back, with object-fit: cover */
  function pfRect() {
    const r = pfIn.getBoundingClientRect(), s = Math.max(r.width / 1280, r.height / 720), dw = 1280 * s, dh = 720 * s;
    return { x: r.left + (r.width - dw) / 2, y: r.top + (r.height - dh) / 2, w: dw, h: dh, box: r };
  }
  function pfHit(cx, cy) {
    const f = pfRect(), b = f.box;
    if (cx < b.left || cx > b.right || cy < b.top || cy > b.bottom) return null;
    const u = (cx - f.x) / f.w, v = (cy - f.y) / f.h;
    if (((u - .5) / .12) ** 2 + ((v - .34) / .23) ** 2 < 1) return { u, v, region: 'head' };
    if (v >= .62 && u > .26 && u < .78) return { u, v, region: 'body' };
    if (((u - .52) / .29) ** 2 + ((v - .45) / .56) ** 2 < 1) return { u, v, region: 'hair' };
    return null;
  }
  function pfPoint(u, v) { const f = pfRect(); return { x: f.x + f.w * u, y: f.y + f.h * v }; }
  function pfTouch(region, angry) {
    if (!pfOn() || pf.cur === 'cheer' || pf.cur === 'angry') return false;
    if (!angry && PF_MOOD[pf.cur] && !pf.life) return false;      /* let a reaction finish first */
    pfPlay(angry ? 'angry' : region === 'hold' ? 'wink' : region === 'head' ? 'surprised' : region === 'body' ? 'shy' : 'smile');
    pulse(); return true;
  }
  /* transparent clips: she is a cut-out in the scene, so touches also bounce her and throw the little effects */
  function pfFx(kind, hp, x, y, side) {
    if (kind === 'angry') { shakeT = .9; S.sy.v += 1.4; windKick = 1.1; emit('anger', hp.x + 20, hp.y + 20, 2); }
    else if (kind === 'head') { S.sy.v += 2; S.ty.v -= 90; S.rz.v += -40 * side; windKick = .5; emit('bang', hp.x + 10, hp.y - 40, 1); }
    else if (kind === 'hair') { S.rz.v += 70 * side; S.tx.v += 50 * side; emit('spark', x, y, 10); }
    else if (kind === 'hold') { emit('spark', hp.x, hp.y + 20, 6); }
    else { S.sy.v -= 1.6; S.sx.v += .8; S.rz.v += 40 * side; emit('heart', x, y, 7); }
  }

  function headPoint() { if (pfOn()) return pfPoint(.5, .34); const r = body.getBoundingClientRect(); if (vrmC) { const q = vrmC.headUV(); return { x: r.left + r.width * q.u, y: r.top + r.height * q.v }; } return { x: r.left + r.width * HP.u, y: r.top + r.height * HP.v }; }
  function setMood(name, dur) {
    if (!name) return clearMood();
    const m = MOODS[name]; if (!m) return;
    mood = name; moodT = dur != null ? dur : m.dur;
    root.style.setProperty('--aura-rgb', m.rgb); root.style.setProperty('--aura', name === 'sleepy' ? '.45' : name === 'numb' ? '.4' : '.9');
    moodEl.querySelector('span').textContent = 'MOOD · ' + m.label; moodEl.classList.add('on');
    if (vrmC) vrmC.setMood(name, lastSide);
    const pu = (o.portraits || {})[name]; if (pu) { portraitImg.src = pu; portraitEl.dataset.side = lastSide; portraitEl.classList.add('on'); } else portraitEl.classList.remove('on');
    if (svgEl) svgEl.dataset.expr = name === 'numb' ? 'neutral' : name;
    else if (exprEl && exprReady[name]) { exprEl.src = exprReady[name]; exprEl.classList.add('on'); }
  }
  function clearMood() { mood = null; moodT = 0; holding = false; root.style.setProperty('--aura', '0'); moodEl.classList.remove('on'); if (exprEl) exprEl.classList.remove('on'); if (svgEl) svgEl.dataset.expr = 'neutral'; if (vrmC) vrmC.setMood(null); portraitEl.classList.remove('on'); ambientOn = false; }
  function pulse() { root.classList.remove('st-pulse'); void root.offsetWidth; root.classList.add('st-pulse'); }
  function hideHint() { hintEl.classList.remove('on'); hintEl.dataset.gone = '1'; }
  const wake = () => { lastAct = performance.now(); if (mood === 'sleepy') clearMood(); };
  const regionOf = (u, v) => { const e = ((u - HEAD.cx) / HEAD.rx) ** 2 + ((v - HEAD.cy) / HEAD.ry) ** 2; return e < 1 ? 'head' : v < HAIR_V ? 'hair' : 'body'; };

  function hit(cx, cy) {
    if (pfOn()) return pfHit(cx, cy);
    if (vrmC) return vrmC.hit(cx, cy);
    const r = body.getBoundingClientRect();
    if (!r.width || cx < r.left || cx > r.right || cy < r.top || cy > r.bottom) return null;
    const u = (cx - r.left) / r.width, v = (cy - r.top) / r.height;
    if (mask) { if (mask[Math.min(mh - 1, (v * mh) | 0) * mw + Math.min(mw - 1, (u * mw) | 0)] < 60) return null; }
    else if (svgEl ? !(((u - .5) / .32) ** 2 + ((v - .33) / .28) ** 2 < 1 || (v > .55 && u > .08 && u < .92)) : !(((u - HEAD.cx) / (HEAD.rx * 1.7)) ** 2 + ((v - HEAD.cy) / (HEAD.ry * 1.9)) ** 2 < 1 || (v > HAIR_V && u > .08))) return null;
    return { u, v };
  }
  function poke(h, x, y) {
    const now = performance.now(); pokes = pokes.filter((t) => now - t < 2200); pokes.push(now);
    const side = h.u < (vrmC ? .5 : HEAD.cx) ? 1 : -1, hp = headPoint(); lastSide = side;
    if (pfOn()) { const ang = pokes.length >= 4; if (ang) pokes = []; if (pfTouch(h.region, ang) && pf.keyed) pfFx(ang ? 'angry' : h.region, hp, x, y, side); return; }
    if (pokes.length >= 4) { shakeT = .9; S.sy.v += 1.4; windKick = 1.1; emit('anger', hp.x + 20, hp.y + 20, 2); pulse(); setMood('annoyed'); return; }
    const region = h.region || regionOf(h.u, h.v);
    if (vrmC) { if (region === 'head') vrmC.kick(-2.4, 0, side * 1.4); else if (region === 'hair') vrmC.kick(0, side * 2.2, side * 2); else vrmC.kick(1.4, side * 1.6, 0); }
    if (region === 'head') { S.sy.v += 3; S.sx.v -= 1.2; S.ty.v -= 140; S.rz.v += -70 * side; windKick = .5; pulse(); emit('bang', hp.x + 10, hp.y - 40, 1); setMood('surprised'); }
    else if (region === 'hair') { S.rz.v += 120 * side; S.tx.v += 80 * side; emit('spark', x, y, 10); setMood('happy', 1.8); }
    else { S.sy.v -= 2.6; S.sx.v += 1.4; S.rz.v += 60 * side; emit('heart', x, y, 7); setMood('shy'); }
  }
  let down = null, pokes = [];
  const onDown = (e) => {
    if (e.button > 0 || (e.target.closest && e.target.closest(UI))) return;
    const h = hit(e.clientX, e.clientY); if (!h) return;
    wake(); hideHint();
    down = { x: e.clientX, y: e.clientY, h, drag: false, held: false };
    down.timer = setTimeout(() => { if (down && !down.drag) { down.held = true; if (pfOn()) { if (pfTouch('hold', false) && pf.keyed) pfFx('hold', headPoint(), down.x, down.y, 1); } else { holding = true; setMood('happy', 99); } } }, 600);
  };
  const onMove = (e) => {
    if (fine.matches) { tpx = e.clientX / window.innerWidth - .5; tpy = e.clientY / window.innerHeight - .5; lastMove = performance.now(); }
    if (!down) { if (fine.matches) { const hh = !!hit(e.clientX, e.clientY); if (hh !== hover) { hover = hh; document.documentElement.classList.toggle('st-hot', hh); } } return; }
    const dx = e.clientX - down.x;
    if (!down.drag && Math.hypot(dx, e.clientY - down.y) > 10) { down.drag = true; clearTimeout(down.timer); holding = false; if (pfOn()) pfTouch('hair', false); else setMood('happy', 1.4); }
    if (down.drag) { dragTx = clamp(dx * .09, -30, 30); dragTilt = clamp(dx * .025, -5, 5); moodT = Math.max(moodT, .6); }
  };
  const onUp = (e) => {
    if (!down) return; clearTimeout(down.timer); const d = down; down = null; dragTx = 0; dragTilt = 0;
    if (d.held) { holding = false; moodT = 1.2; return; }
    if (d.drag) return;
    poke(d.h, e.clientX, e.clientY);
  };
  const onCancel = () => { if (down) { clearTimeout(down.timer); down = null; dragTx = 0; dragTilt = 0; holding = false; } };

  /* ---------- main loop ---------- */
  /* ---------- live activity: she reacts to what the app is doing ---------- */
  let activity = 'idle', nextMoodT = 0, roamT = 0, roamX = 0, roamTarget = 0, order = [], walk = 0;
  const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  function react(name) {
    const hp = headPoint(); lastSide = Math.random() < .5 ? 1 : -1;
    if (name === 'numb') { S.sy.v -= .5; S.ty.v += 30; }
    else if (name === 'happy') { S.ty.v -= 90; S.sy.v += 1.2; emit('spark', hp.x, hp.y, 8); }
    else if (name === 'annoyed') { shakeT = .8; S.sy.v += .8; emit('anger', hp.x + 20, hp.y + 20, 2); }
    else if (name === 'surprised') { S.ty.v -= 120; S.sy.v += 2.2; emit('bang', hp.x + 10, hp.y - 40, 1); }
    else if (name === 'shy') { S.rz.v += 50 * lastSide; emit('heart', hp.x, hp.y + 40, 5); }
    setMood(name, 2.3);
  }
  function setActivity(a) {
    wake(); activity = a;
    if (pfOn()) {
      const hp0 = headPoint();
      if (a === 'working') { hideHint(); pfPlay('story'); }
      else if (a === 'done') { pfPlay('cheer'); if (pf.keyed) { S.ty.v -= 120; S.sy.v += 1.8; emit('spark', hp0.x, hp0.y, 16); emit('heart', hp0.x, hp0.y + 30, 6); } pulse(); }
      else if (a === 'error') { pfPlay('angry'); if (pf.keyed) { shakeT = 1.3; S.sy.v += 1.2; emit('anger', hp0.x + 20, hp0.y + 20, 3); } pulse(); }
      else pfPlay('idle');
      return;
    }
    const hp = headPoint();
    if (a === 'working') { order = shuffle(['numb', 'happy', 'annoyed', 'surprised', 'shy']); nextMoodT = .3; roamT = 0; hideHint(); }
    else if (a === 'done') { roamTarget = 0; setMood('happy', 3.4); S.ty.v -= 160; S.sy.v += 2.4; emit('spark', hp.x, hp.y, 16); emit('heart', hp.x, hp.y + 30, 6); pulse(); }
    else if (a === 'error') { roamTarget = 0; setMood('annoyed', 3.2); shakeT = 1.3; S.sy.v += 1.4; emit('anger', hp.x + 20, hp.y + 20, 3); pulse(); }
    else { roamTarget = 0; }
  }
  let emitT = 0, zT = 0, glT = 3, sighT = 8, lastMove = 0, glx = 0, gly = 0, gtx = 0, gty = 0, lastVars = '';
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min((ts - last) / 1000, .05); last = ts; if (dt <= 0) return;
    const t = ts / 1000;
    px += (tpx - px) * Math.min(1, dt * 5); py += (tpy - py) * Math.min(1, dt * 5);
    root.style.setProperty('--px', px.toFixed(3)); root.style.setProperty('--py', py.toFixed(3));
    wind += (.2 + px * .24 - wind) * Math.min(1, dt * 2); windKick *= Math.max(0, 1 - dt * 2.2);
    const mr = mood ? MOODS[mood].rain : 1; rainK += (mr - rainK) * Math.min(1, dt * 2.5);
    /* mood timers and idle sleep */
    if (mood && moodT > 0 && !holding) { moodT -= dt; if (moodT <= 0) clearMood(); }
    if (holding && (emitT -= dt) <= 0) { emitT = .16; const hp = headPoint(); emit('spark', hp.x, hp.y + 20, 2); }
    if (activity === 'working' && !reduce.matches) {
      lastAct = performance.now();
      if (pfOn()) { /* the story clip plays; follow it with the mood label */ }
      else if ((nextMoodT -= dt) <= 0) { nextMoodT = R(2.8, 3.9); const m = order.shift(); order.push(m); react(m); }
      if (!pfOn() && (roamT -= dt) <= 0) { roamT = R(2.4, 3.8); const rng = Math.min(body.offsetWidth * .5, window.innerWidth * .32); roamTarget = -R(0, 1) * rng; }
    }
    if (!mood && !pfOn() && performance.now() - lastAct > 35000) setMood('sleepy');
    const prevRoam = roamX; roamX += (roamTarget - roamX) * Math.min(1, dt * 1.2); root.style.setProperty('--roam', roamX.toFixed(1) + 'px');
    walk = Math.min(1, Math.abs(roamX - prevRoam) / Math.max(dt, .001) / 60);
    if (mood === 'sleepy' && (zT -= dt) <= 0) { zT = 1.5; const hp = headPoint(); emit('zzz', hp.x + 30, hp.y, 1); }
    /* spring targets */
    const sl = mood === 'sleepy', L = life ? 1 : 0, br = Math.sin(t * (sl ? 1 : 1.6)) * (sl ? .01 : .004) * L;
    shakeT = Math.max(0, shakeT - dt);
    if (life && (sighT -= dt) <= 0) { sighT = R(7, 12); S.sy.v += .2; S.ty.v -= 16; }
    S.ty.t = -Math.sin(t * 1.1) * 5 * L + (hover ? -5 : 0) + (sl ? 6 : 0);
    S.sy.t = 1 + br + (hover ? .008 : 0); S.sx.t = 1 - br * .5;
    S.ry.t = px * 7; S.rx.t = -py * 3.2;
    S.rz.t = px * 1.3 + Math.sin(t * .7) * .5 * L + dragTilt + (sl ? -2.5 : 0) + (shakeT > 0 ? Math.sin(t * 55) * 2.4 * Math.min(1, shakeT) : 0);
    S.tx.t = dragTx;
    if (walk > .02) { S.ty.t -= Math.abs(Math.sin(t * 7)) * 9 * walk; S.rz.t += Math.sin(t * 3.5) * 1.6 * walk + clamp((roamTarget - roamX) * .01, -4, 4); }
    for (const k in S) step(S[k], dt);
    body.style.transform = `perspective(900px) translate3d(${S.tx.x.toFixed(2)}px,${S.ty.x.toFixed(2)}px,0) rotate(${S.rz.x.toFixed(3)}deg) rotateX(${S.rx.x.toFixed(3)}deg) rotateY(${S.ry.x.toFixed(3)}deg) scale(${S.sx.x.toFixed(4)},${S.sy.x.toFixed(4)})`;
    if (pfOn()) {
      pf.lean += (((activity === 'working' && pf.keyed) ? 1 : 0) - pf.lean) * Math.min(1, dt * 1.4);
      const hv = L2 => L2 * life; const sw = Math.sin(t * .55) * hv(1), sw2 = Math.sin(t * .83 + 1.3) * hv(1);
      pfIn.style.transform = `perspective(1300px) translate3d(${(S.tx.x * 1.4 + sw * 3 - pf.lean * window.innerWidth * .04).toFixed(2)}px,${(S.ty.x + sw2 * 1.5).toFixed(2)}px,0) rotate(${(S.rz.x * .35 + sw * .22).toFixed(3)}deg) rotateX(${(S.rx.x * .8).toFixed(3)}deg) rotateY(${(S.ry.x * .75).toFixed(3)}deg) scale(${(S.sx.x * (1 + pf.lean * .035)).toFixed(4)},${(S.sy.x * (1 + pf.lean * .035) * (1 + Math.sin(t * 1.7) * .0035 * hv(1))).toFixed(4)})`;
      { const cv0 = pf.v[pf.cur]; if (cv0 && isLoop(pf.cur) && !pf.hold && cv0.duration && cv0.currentTime > cv0.duration - .3) pfRest(); }   /* start the next round a little early so the seam is a soft cross-fade */
      if (isStory(pf.cur) && !pf.hold) { const ct = pf.v[pf.cur].currentTime; let m = PF_STORY[0][1]; const TL = pf.keyed ? PF_STORY_K : PF_STORY; m = TL[0][1]; for (const e of TL) if (ct >= e[0]) m = e[1]; if (mood !== m) setMood(m, 1.6); else moodT = Math.max(moodT, .6); }
    }
    /* face: eyes follow the pointer, glance around when left alone, look up at fireworks */
    lookUp = Math.max(0, lookUp - dt * .9);
    if (life && performance.now() - lastMove > 3000 && performance.now() - lastAct > 2500 && (glT -= dt) <= 0) { glT = R(2.4, 5.5); gtx = [-.9, -.5, 0, .5, .9][(Math.random() * 5) | 0]; gty = R(-.35, .35); }
    if (!life || performance.now() - lastMove < 3000) { gtx = 0; gty = 0; }
    glx += (gtx - glx) * Math.min(1, dt * 6); gly += (gty - gly) * Math.min(1, dt * 6);
    if (svgEl) {
      const gx = clamp(px * 2.4 + glx, -1.3, 1.3), gy = clamp(py * 2.4 + gly - lookUp * .9, -1.3, 1.3), hx = px * 16 + glx * 5, hr = px * 2.6 + glx * 1.4;
      const v = gx.toFixed(1) + gy.toFixed(1) + hx.toFixed(0) + hr.toFixed(1);
      if (v !== lastVars) { lastVars = v; svgEl.style.setProperty('--gx', gx.toFixed(2)); svgEl.style.setProperty('--gy', gy.toFixed(2)); svgEl.style.setProperty('--hx', hx.toFixed(1)); svgEl.style.setProperty('--hr', hr.toFixed(2)); }
    }
    if (vrmC) { vrmAcc += dt; if (vrmAcc >= 1 / 40) { vrmC.update(vrmAcc, t, { px, py, glx, gly, lookUp, life }); vrmAcc = 0; } }
    /* ambient light on her when no mood is showing: fireworks flash, spotlight pulse */
    if (!mood) {
      fwGlow = Math.max(0, fwGlow - dt * 1.6);
      if (weather === 'spotlight') { root.style.setProperty('--aura-rgb', '255,70,170'); root.style.setProperty('--aura', (.3 + .2 * Math.sin(t * 1.1)).toFixed(3)); ambientOn = true; }
      else if (weather === 'fireworks' && fwGlow > .03) { const f = flashes.length ? flashes[flashes.length - 1].c : [255, 200, 120]; root.style.setProperty('--aura-rgb', f.join(',')); root.style.setProperty('--aura', Math.min(.55, fwGlow * .45).toFixed(3)); ambientOn = true; }
      else if (ambientOn) { root.style.setProperty('--aura', '0'); ambientOn = false; }
    }
    /* canvas at about 36 fps */
    acc += dt; if (acc >= 1 / 36) { draw(acc, t); acc = 0; }
  }
  function update() {
    const should = active && !hidden && !reduce.matches;
    if (should && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
    else if (!should && raf) { cancelAnimationFrame(raf); raf = 0; }
    if (pfOn()) { const v = pf.v[pf.cur]; if (v) { if (!should || pf.hold) v.pause(); else { const p = v.play(); if (p && p.catch) p.catch(() => {}); } } }
  }
  const onVis = () => { hidden = document.hidden; update(); };
  const onResize = () => resize();
  window.addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onCancel);
  document.addEventListener('visibilitychange', onVis); window.addEventListener('resize', onResize);
  reduce.addEventListener('change', () => { update(); if (reduce.matches) draw(0, 0); });
  setTimeout(() => { if (!hintEl.dataset.gone && root.classList.contains('has-char')) hintEl.classList.add('on'); }, 1800);
  setTimeout(hideHint, 14000);
  if (svgEl && !life) svgEl.classList.add('still');
  resize(); update();

  return {
    setTime(t) { if (THEMES[t]) { time = t; root.dataset.time = t; if (vrmC) vrmC.setLight(time, weather); } },
    setWeather(w) {
      weather = w; root.dataset.scene = w; rockets = []; fw = []; flashes = []; fwT = .3;
      if (NIGHT_ONLY[w] && time !== 'night') { time = 'night'; root.dataset.time = 'night'; if (o.onTime) o.onTime('night'); }
      if (vrmC) vrmC.setLight(time, weather);
      if (reduce.matches) draw(0, 0);
    },
    setLife(v) { life = !!v; if (svgEl) svgEl.classList.toggle('still', !life); },
    setPhoto(url) { root.querySelector('.st-photo').style.backgroundImage = url ? `url("${url}")` : ''; root.classList.toggle('has-photo', !!url); },
    setActive(v) { active = !!v; update(); },
    setMood(name, dur) { wake(); setMood(name, dur); },
    setActivity(a) { setActivity(a); },
    destroy() {
      cancelAnimationFrame(raf); raf = 0; if (vrmC) vrmC.dispose(); if (pf) Object.values(pf.v).forEach((v) => { v.pause(); v.removeAttribute('src'); v.load(); });
      ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((n) => window.removeEventListener(n, { pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onCancel }[n]));
      window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis);
      document.documentElement.classList.remove('st-hot'); root.innerHTML = ''; root.classList.remove('st', 'has-char', 'has-photo', 'st-pfm', 'st-perf-on', 'st-perf-fail');
    },
  };
}
