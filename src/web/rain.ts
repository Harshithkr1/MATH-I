export type RainController = {
  setEnabled: (on: boolean) => void;
  destroy: () => void;
};

const GLYPHS = ['0','1','2','3','4','5','6','7','8','9','c','o','s','π','+','-','·'];

export function setupRain(canvas: HTMLCanvasElement): RainController {
  const context = canvas.getContext('2d');
  if (!context) return { setEnabled: () => {}, destroy: () => {} };
  const ctx = context;

  let enabled = false;
  let raf = 0;
  let last = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let drops: { x: number; y: number; speed: number; char: string; size: number; alpha: number }[] = [];

  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = () => window.matchMedia('(max-width: 600px)').matches;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.floor(rect.width));
    height = Math.max(1, Math.floor(rect.height));
    const nextW = Math.floor(width * dpr);
    const nextH = Math.floor(height * dpr);
    if (canvas.width !== nextW || canvas.height !== nextH) {
      canvas.width = nextW;
      canvas.height = nextH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seed() {
    const count = Math.min(60, Math.max(20, Math.floor(width / 18)));
    drops = Array.from({ length: count }, () => makeDrop(true));
  }

  function makeDrop(randomY: boolean) {
    return {
      x: Math.random() * width,
      y: randomY ? Math.random() * height : -20 - Math.random() * 120,
      speed: 18 + Math.random() * 28,
      char: GLYPHS[Math.floor(Math.random() * GLYPHS.length)],
      size: 10 + Math.random() * 6,
      alpha: 0.12 + Math.random() * 0.18,
    };
  }

  function frame(ts: number) {
    raf = 0;
    if (!enabled || document.hidden) return;
    if (reduce()) { ctx.clearRect(0, 0, width, height); return; }
    if (ts - last < 1000 / 30) { // cap ~30fps
      raf = requestAnimationFrame(frame);
      return;
    }
    const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
    last = ts;

    ctx.clearRect(0, 0, width, height);
    ctx.textBaseline = 'top';
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      d.y += d.speed * dt;
      if (d.y > height + 20) drops[i] = makeDrop(false);
      ctx.font = `${d.size}px Consolas, "Courier New", monospace`;
      ctx.fillStyle = `rgba(255, 246, 225, ${d.alpha})`;
      ctx.fillText(d.char, d.x, d.y);
    }
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (raf || !enabled || reduce()) return;
    resize();
    if (drops.length === 0) seed();
    last = 0;
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function onVis() {
    if (document.hidden) { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    else if (enabled) start();
  }

  const onResize = () => {
    if (!enabled) return;
    const oldW = width;
    resize();
    if (oldW !== width) seed();
    if (!raf && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); }
  };

  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVis);

  return {
    setEnabled(on: boolean) {
      enabled = on && !reduce() && !small();
      if (enabled) start();
      else stop();
    },
    destroy() {
      enabled = false;
      stop();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}
