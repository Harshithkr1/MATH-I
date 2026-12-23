export function setupParallax(stage: HTMLElement, card: HTMLElement, backdrop: HTMLElement, character?: HTMLElement | null): () => void {
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!finePointer || reduce) return () => {};

  let raf = 0;
  let tx = 0;
  let ty = 0;

  const apply = () => {
    raf = 0;
    card.style.translate = `${tx * 12}px ${ty * 12}px`;
    backdrop.style.translate = `${-tx * 24}px ${-ty * 24}px`;
    if (character && !character.classList.contains('hidden')) {
      const base = stage.classList.contains('has-photo') ? 'translateX(-50%) scale(0.94)' : 'translateX(-50%)';
      character.style.transform = `${base} translate3d(${tx * 10}px, ${ty * 6}px, 0)`;
    }
  };

  const onMove = (e: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    tx = Math.max(-1, Math.min(1, tx));
    ty = Math.max(-1, Math.min(1, ty));
    if (!raf) raf = requestAnimationFrame(apply);
  };

  const onLeave = () => {
    tx = 0;
    ty = 0;
    if (!raf) raf = requestAnimationFrame(apply);
  };

  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerleave', onLeave);
  return () => {
    stage.removeEventListener('pointermove', onMove);
    stage.removeEventListener('pointerleave', onLeave);
    if (raf) cancelAnimationFrame(raf);
    card.style.translate = '';
    backdrop.style.translate = '';
    if (character) character.style.transform = '';
  };
}
