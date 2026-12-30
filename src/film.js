// Film mode: the page scrolls itself while the agents build. Add ?film to the address, or press F.
export function createFilm({ lenis, build, page }) {
  const root = document.documentElement;
  let active = false, speed = 0, pos = 0;
  const on = () => { active = true; speed = 0; pos = scrollY; root.classList.add('film'); lenis.stop(); };
  const off = () => { if (!active) return; active = false; root.classList.remove('film'); lenis.start(); };

  addEventListener('keydown', e => {
    if (e.target.matches('input') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === 'f') active ? off() : on();
    else if (e.key === 'Escape') off();
  });
  // Touching the wheel or the screen hands control back.
  addEventListener('wheel', off, { passive: true });
  addEventListener('touchstart', off, { passive: true });

  return {
    on, off,
    rewind() { pos = 0; speed = 0; },
    tick(dt) {
      if (!active) return;
      const max = root.scrollHeight - innerHeight;
      if (pos >= max - 1) { if (build.finished) off(); return; }
      if (!build.heroDone && pos < innerHeight * .2) return;
      const want = page.sweep.active ? 10 : build.busy ? 110 : 190;
      speed += (want - speed) * Math.min(1, dt * 3.5);
      pos = Math.min(max, pos + speed * dt);
      lenis.scrollTo(pos, { immediate: true, force: true });
    },
  };
}
