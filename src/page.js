// Everything on the page that is not an agent: the big word, the filters, the slider, the small card.
import gsap from 'gsap';

export function setupPage(still) {
  const $ = s => document.querySelector(s);

  // PORTFOLIO fills the full width at any size.
  const word = $('.word');
  const fit = () => {
    word.style.fontSize = '100px';
    const r = document.createRange();
    r.selectNodeContents(word);
    const w = r.getBoundingClientRect().width;
    word.style.fontSize = `${(100 * (document.documentElement.clientWidth - (innerWidth < 760 ? 24 : 72))) / w}px`;
  };
  fit();
  document.fonts.ready.then(fit);
  addEventListener('resize', fit);

  // Filters and search
  const cards = [...document.querySelectorAll('.card')], tabs = [...document.querySelectorAll('[data-f]')], search = $('#search');
  let tag = 'all';
  const filter = () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const c of cards) {
      const text = (c.dataset.words + ' ' + c.querySelector('.meta').textContent + ' ' + c.querySelector(':scope > p').textContent).toLowerCase();
      c.hidden = !((tag === 'all' || c.dataset.tags.split(' ').includes(tag)) && text.includes(q));
      if (!c.hidden) shown++;
    }
    $('#none').hidden = shown > 0;
  };
  tabs.forEach(t => t.addEventListener('click', () => {
    tag = t.dataset.f;
    tabs.forEach(x => x.setAttribute('aria-pressed', x === t));
    filter();
  }));
  search.addEventListener('input', filter);

  // Launch videos: nothing downloads until someone presses the button.
  const player = $('#player'), video = player.querySelector('video');
  document.querySelectorAll('[data-video]').forEach(b => b.addEventListener('click', () => {
    video.src = b.dataset.video;
    player.querySelector('b').textContent = b.dataset.title;
    player.showModal();
    video.play().catch(() => {});
  }));
  player.addEventListener('click', e => { if (e.target === player) player.close(); });
  player.addEventListener('close', () => { video.pause(); video.removeAttribute('src'); video.load(); });
  player.addEventListener('keydown', e => e.stopPropagation()); // F would start film mode behind the video

  // Draft-to-live slider: the draft is the finished screen again, drawn as grey boxes.
  const cmp = $('#cmp'), range = cmp.querySelector('input');
  cmp.querySelector('.draft').append(cmp.querySelector('.app').cloneNode(true));
  const set = v => { cmp.style.setProperty('--p', v + '%'); range.value = v; };
  let tween = null, swept = false;
  range.addEventListener('input', () => { tween?.kill(); tween = null; swept = true; set(+range.value); });
  const sweep = {
    el: cmp,
    get active() { return !!tween?.isActive(); },
    tick() {
      if (swept || !cmp.classList.contains('on')) return;
      const r = cmp.getBoundingClientRect();
      if (r.top + r.height / 2 > innerHeight * .66 || r.bottom < 0) return;
      swept = true;
      const o = { v: 0 };
      tween = gsap.to(o, { v: 82, duration: 3.4, ease: 'power1.inOut', onUpdate: () => set(o.v) });
    },
  };
  if (still) set(60);

  // The small build in the "Built live." card
  const mini = $('.mini'), bits = [...mini.querySelectorAll('i')], cur = mini.querySelector('svg');
  const at = [[6, 10, 20, 7], [70, 10, 24, 7], [6, 25, 88, 24], [6, 57, 27, 22], [36.5, 57, 27, 22], [67, 57, 27, 22], [6, 86, 30, 6], [40, 86, 20, 6], [74, 86, 20, 6]];
  bits.forEach((b, i) => { const [l, t, w, h] = at[i]; Object.assign(b.style, { left: l + '%', top: t + '%', width: w + '%', height: h + '%' }); });
  const paint = i => (i === 2 ? '#E3261B' : i % 4 === 3 ? '#FF5B1F' : '#3a3a40');
  if (still) { bits.forEach((b, i) => { b.style.background = b.style.borderColor = paint(i); }); cur.remove(); }
  else {
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.6, paused: true });
    bits.forEach((b, i) => {
      const [l, t, w, h] = at[i], px = p => () => (mini.clientWidth * p) / 100, py = p => () => (mini.clientHeight * p) / 100;
      tl.to(cur, { x: px(l), y: py(t), duration: .22, ease: 'power2.inOut' })
        .fromTo(b, { scale: 0, background: 'rgba(76,141,255,.12)', borderColor: '#4C8DFF' }, { scale: 1, duration: .24, ease: 'power1.inOut' })
        .to(cur, { x: px(l + w), y: py(t + h), duration: .24, ease: 'power1.inOut' }, '<')
        .to(b, { background: paint(i), borderColor: paint(i), duration: .12 });
    });
    new IntersectionObserver(([e]) => (e.isIntersecting ? tl.play() : tl.pause())).observe(mini);
  }

  return {
    fit, sweep,
    reset() {
      tween?.kill(); tween = null; swept = false; set(0);
      search.value = ''; tabs[0].click();
      document.querySelectorAll('details').forEach((d, i) => { d.open = i === 0; });
    },
  };
}
