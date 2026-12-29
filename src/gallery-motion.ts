// Cache stationary button geometry; animated contents never affect these positions.
export function setupGalleryMotion(gallery: HTMLElement) {
  let pendingFrame = 0, needsMeasure = true, nearby = false;
  let cards: HTMLElement[] = [], tops: number[] = [], values: number[] = [];
  function update() {
    pendingFrame = 0;
    if (needsMeasure) {
      cards = [...gallery.querySelectorAll<HTMLElement>('.gallery-card')];
      // All layout reads happen only after layout/filter changes, before any writes.
      tops = cards.map(card => card.getBoundingClientRect().top + scrollY);
      values = cards.map(() => -1);
      needsMeasure = false;
    }
    const entranceLine = scrollY + innerHeight * .97;
    const distance = Math.min(220, innerHeight * .24);
    cards.forEach((card, index) => {
      const progress = Math.max(0, Math.min(1, (entranceLine - tops[index]) / distance));
      const eased = Math.round(progress * progress * (3 - 2 * progress) * 10000) / 10000;
      if (values[index] === eased) return;
      values[index] = eased;
      card.style.setProperty('--gallery-progress', String(eased));
    });
    gallery.classList.add('gallery-motion-ready');
  }
  function schedule() { if (!pendingFrame) pendingFrame = requestAnimationFrame(update); }
  function refresh() { needsMeasure = true; schedule(); }
  window.addEventListener('scroll', () => { if (nearby) schedule(); }, { passive: true });
  window.addEventListener('resize', refresh, { passive: true });
  window.addEventListener('pageshow', refresh);
  const resize = new ResizeObserver(refresh);
  resize.observe(gallery);
  resize.observe(document.body);
  new IntersectionObserver(entries => {
    nearby = entries[0].isIntersecting;
    // Settle endpoint values even after a large jump; reverse entry remains responsive.
    schedule();
  }, { rootMargin: '240px 0px' }).observe(gallery);
  void document.fonts.ready.then(refresh);
  refresh();
  return refresh;
}
