export type WeatherMode = 'clear' | 'rain' | 'maple';
export type RainController = {
  setEnabled: (on: boolean) => void; // back-compat
  setMode: (mode: WeatherMode) => void;
  destroy: () => void;
};

const GLYPHS = ['0','1','2','3','4','5','6','7','8','9','cos','π','+','-','·','∑'];
type Drop = { x:number; y:number; speed:number; char:string; size:number; alpha:number; drift:number; rot:number; vr:number; kind:'glyph'|'drop'|'leaf'; r?:number; };

export function setupRain(canvas: HTMLCanvasElement): RainController {
  const context = canvas.getContext('2d');
  if (!context) return { setEnabled: () => {}, setMode: () => {}, destroy: () => {} };
  const ctx = context;

  let mode: WeatherMode = 'clear';
  let raf = 0;
  let last = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let drops: Drop[] = [];

  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = () => window.matchMedia('(max-width: 600px)').matches;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.floor(rect.width));
    height = Math.max(1, Math.floor(rect.height));
    const nextW = Math.floor(width * dpr);
    const nextH = Math.floor(height * dpr);
    if (canvas.width !== nextW || canvas.height !== nextH) { canvas.width = nextW; canvas.height = nextH; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function rand(min:number,max:number){ return min + Math.random()*(max-min); }
  function makeGlyph(randomY:boolean): Drop {
    return { kind:'glyph', x: Math.random()*width, y: randomY?Math.random()*height:-20-rand(0,120), speed: 18+Math.random()*28, char: GLYPHS[Math.floor(Math.random()*GLYPHS.length)], size: 10+Math.random()*6, alpha: 0.12+Math.random()*0.18, drift: 0, rot:0, vr:0 };
  }
  function makeDrop(randomY:boolean): Drop {
    return { kind:'drop', x: Math.random()*width, y: randomY?Math.random()*height:-20-rand(0,200), speed: 12+Math.random()*18, char:'', size: 0, alpha: 0.10+Math.random()*0.12, drift: rand(-4,4), rot:0, vr:0, r: 3+Math.random()*5 };
  }
  function makeLeaf(randomY:boolean): Drop {
    return { kind:'leaf', x: Math.random()*width, y: randomY?Math.random()*height:-30-rand(0,160), speed: 14+Math.random()*20, char:'', size: 10+Math.random()*10, alpha: 0.35+Math.random()*0.25, drift: rand(-18,18), rot: rand(0,Math.PI*2), vr: rand(-0.8,0.8) };
  }

  function seed() {
    drops = [];
    if (mode === 'rain') {
      const count = Math.min(60, Math.max(20, Math.floor(width / 18)));
      for (let i=0;i<count;i++) drops.push(makeGlyph(true));
      for (let i=0;i<20;i++) drops.push(makeDrop(true));
    } else if (mode === 'maple') {
      const count = Math.min(40, Math.max(16, Math.floor(width / 28)));
      for (let i=0;i<count;i++) drops.push(makeLeaf(true));
    }
  }

  function drawLeaf(d: Drop) {
    const s = d.size;
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.rot);
    ctx.globalAlpha = d.alpha;
    const colors = ['#d97745','#c85a3a','#e3a15a','#a94a32','#d88b52'];
    ctx.fillStyle = colors[Math.floor((d.x + d.y) % colors.length)];
    ctx.beginPath();
    // simple 5-lobe maple-like shape
    for (let i=0;i<5;i++) {
      const a = (i/5)*Math.PI*2 - Math.PI/2;
      const a2 = a + Math.PI/5;
      const r1 = s;
      const r2 = s*0.45;
      ctx.lineTo(Math.cos(a)*r1, Math.sin(a)*r1);
      ctx.lineTo(Math.cos(a2)*r2, Math.sin(a2)*r2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(60,20,10,0.25)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    // stem
    ctx.beginPath(); ctx.moveTo(0,s*0.2); ctx.lineTo(0,s*1.2); ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawDrop(d: Drop) {
    const r = d.r || 4;
    ctx.save();
    ctx.globalAlpha = d.alpha;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(d.x, d.y, r, 0, Math.PI*2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    // highlight
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(d.x - r*0.3, d.y - r*0.3, Math.max(0.8, r*0.25), 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
  }

  function frame(ts: number) {
    raf = 0;
    if (mode === 'clear' || document.hidden) return;
    if (reduce()) { ctx.clearRect(0,0,width,height); return; }
    if (ts - last < 1000/30) { raf = requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (ts-last)/1000 || 0.016);
    last = ts;
    ctx.clearRect(0,0,width,height);
    ctx.textBaseline = 'top';
    for (let i=0;i<drops.length;i++) {
      const d = drops[i];
      d.y += d.speed * dt;
      d.x += (d.drift || 0) * dt * 0.4;
      d.rot += (d.vr || 0) * dt;
      if (d.kind === 'glyph') {
        if (d.y > height + 20) drops[i] = makeGlyph(false);
        ctx.font = `${d.size}px Consolas, "Courier New", monospace`;
        ctx.fillStyle = `rgba(255, 246, 225, ${d.alpha})`;
        ctx.fillText(d.char, d.x, d.y);
      } else if (d.kind === 'drop') {
        if (d.y > height + 20) drops[i] = makeDrop(false);
        drawDrop(d);
      } else {
        if (d.y > height + 30) drops[i] = makeLeaf(false);
        if (d.x < -40) d.x = width + 40;
        if (d.x > width + 40) d.x = -40;
        drawLeaf(d);
      }
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf || mode === 'clear' || reduce()) return;
    resize();
    if (drops.length === 0) seed();
    last = 0;
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,canvas.width,canvas.height);
  }
  let inView = true;
  function onVis() {
    if (document.hidden || !inView) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    else if (mode !== 'clear') start();
  }
  const onResize = () => {
    if (mode === 'clear') return;
    const oldW = width; resize();
    if (oldW !== width) seed();
    if (!raf && !document.hidden && inView) { last = 0; raf = requestAnimationFrame(frame); }
  };
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVis);
  // pause when hero is off screen
  const io = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
    inView = entries.some(e => e.isIntersecting);
    onVis();
  }, { threshold: 0.05 }) : null;
  if (io) io.observe(canvas);

  return {
    setEnabled(on: boolean) { this.setMode(on ? 'rain' : 'clear'); },
    setMode(next: WeatherMode) {
      // allow explicit clear always; for rain/maple on small/reduced force clear
      const resolved: WeatherMode = (next === 'clear') ? 'clear' : (reduce() || small() ? 'clear' : next);
      mode = resolved;
      drops = [];
      stop();
      if (mode !== 'clear') { seed(); start(); }
    },
    destroy() { mode = 'clear'; stop(); window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis); if (io) io.disconnect(); },
  };
}
