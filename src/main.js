import '@fontsource-variable/archivo/standard.css';
import '@fontsource-variable/instrument-sans';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/caveat-brush';
import './style.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { setupPage } from './page.js';
import { createBuild } from './agents.js';
import { createFilm } from './film.js';

gsap.registerPlugin(ScrollTrigger);
const still = document.documentElement.classList.contains('still');
const page = setupPage(still);

if (!still) {
  history.scrollRestoration = 'manual';
  const lenis = new Lenis({ lerp: .11, anchors: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.lagSmoothing(0);

  const build = createBuild({ page });
  const film = createFilm({ lenis, build, page });

  gsap.ticker.add(time => lenis.raf(time * 1000));
  gsap.ticker.add((time, ms) => {
    const dt = Math.min(ms / 1000, .05);
    build.tick(dt);
    film.tick(dt);
  });

  const replay = () => {
    page.reset();
    lenis.scrollTo(0, { immediate: true, force: true });
    build.reset();
    film.rewind();
  };
  document.querySelectorAll('[data-replay]').forEach(b => b.addEventListener('click', replay));
  document.getElementById('skip').addEventListener('click', build.skip);

  // Boxes are measured from the page, so wait for the fonts (but never for long).
  const fonts = Promise.all(['800 40px "Archivo Variable"', '16px "Instrument Sans Variable"', '40px "Caveat Brush"', '12px "JetBrains Mono Variable"'].map(f => document.fonts.load(f)));
  Promise.race([fonts, new Promise(r => setTimeout(r, 2500))]).catch(() => {}).then(() => {
    page.fit();
    build.start();
    document.querySelectorAll('[data-sec]').forEach((el, i) => {
      if (i) ScrollTrigger.create({ trigger: el, start: 'clamp(top 80%)', onEnter: () => build.open(el) });
    });
    document.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => ScrollTrigger.refresh()));
    if (new URLSearchParams(location.search).has('film') || location.hash === '#film') film.on();
  });
  if (import.meta.env.DEV) window.__p = { build, film, lenis };
}
