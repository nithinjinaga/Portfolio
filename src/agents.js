// The agents. Every element with data-b is a "layer". Cursors fly to it, drag out a box, and the element appears.
// Positions are in page coordinates, so everything on the stage moves with the page when it scrolls.
const COLORS = ['#FFA94D', '#3BD9EC', '#A98BFF', '#FF7EB3', '#5EE6B0', '#FFD43B', '#FF8A80', '#7AA8FF'];
const ARROW = 'M3 2v17.2l4.7-3.9 3 6.9 4-1.8-3-6.7 6.5-.5z';
const small = matchMedia('(max-width:760px)').matches;
const START = small ? 9 : 12, MAX = small ? 12 : 15;
const SPEED = 1.45; // how fast agents build; 1 is the original pace

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const inOut = p => (p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const soft = p => (p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
const PENDING = 0, BUILDING = 1, DONE = 2;

export function createBuild({ page }) {
  const $ = id => document.getElementById(id);
  const stage = $('stage'), dock = $('dock');
  const secs = [...document.querySelectorAll('[data-sec]')];
  const layers = [...document.querySelectorAll('[data-b]')].map(el => ({
    el, kind: el.dataset.b, crew: +el.dataset.crew || 1, sec: el.closest('[data-sec]'), state: PENDING, r: null,
  }));
  const byEl = new Map(layers.map(l => [l.el, l]));
  layers.forEach(l => { l.parent = byEl.get(l.el.parentElement.closest('[data-b]')); });

  let agents = [], jobs = [], open = new Set(), pool = [], built = 0;
  let clock = 0, lastScan = -1, lastStart = -1, running = false, finale = null, colour = 0;

  /* ---------- helpers ---------- */
  const rect = el => {
    const b = el.getBoundingClientRect();
    return { x: b.left - 3 + scrollX, y: b.top - 2 + scrollY, w: b.width + 6, h: b.height + 4, empty: !b.width || !b.height };
  };
  const onScreen = r => r.y < scrollY + innerHeight * .98 && r.y + r.h > scrollY;

  function addAgent(x, y) {
    const c = COLORS[colour++ % COLORS.length];
    const el = document.createElement('div'), tr = document.createElement('div');
    el.className = 'cur'; tr.className = 'trail';
    el.innerHTML = `<svg class="ar" viewBox="0 0 22 24"><path d="${ARROW}" fill="${c}" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/></svg><svg class="ib" viewBox="0 0 22 24"><path d="M-4 1h3m2 0h3M0 2v20M-4 23h3m2 0h3" stroke="#fff" stroke-width="2" fill="none"/></svg>`;
    tr.innerHTML = `<svg viewBox="0 0 22 24"><path d="${ARROW}" fill="${c}"/></svg>`;
    stage.append(el, tr);
    agents.push({ el, tr, x, y, lx: x, ly: y, busy: null, home: null, next: 0, seed: rnd(0, 9) });
  }

  function dockText() {
    $('nA').textContent = agents.length;
    $('wA').textContent = agents.length === 1 ? 'agent' : 'agents';
    $('nL').textContent = `${built} / ${layers.length}`;
    $('pr').style.transform = `scaleX(${built / layers.length})`;
  }

  /* ---------- how each kind of layer appears ---------- */
  function reveal(l) {
    const { el, kind } = l;
    el.classList.add('on');
    if (kind === 'text') return typer(el);
    if (kind === 'num') return counter(el);
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420 / SPEED, easing: 'ease-out' });
    return { time: .34, step() {}, end() {} };
  }

  // Types letter by letter. The untyped rest stays in place but unseen, so nothing on the page shifts.
  function typer(el) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
    while (walk.nextNode()) if (walk.currentNode.data.trim()) nodes.push(walk.currentNode);
    const parts = nodes.map(n => {
      const rest = document.createElement('span'), full = n.data;
      rest.style.cssText = 'opacity:0;display:inline;padding:0;margin:0;background:none';
      rest.textContent = full; n.data = ''; n.after(rest);
      return { n, rest, full };
    });
    const total = parts.reduce((s, p) => s + p.full.length, 0);
    let shown = -1;
    return {
      caret: null,
      time: clamp(total * .021, .18, 1.35),
      step(p) {
        let k = Math.floor(total * p);
        if (k === shown) return;
        shown = k;
        for (const q of parts) {
          const c = clamp(k, 0, q.full.length); k -= q.full.length;
          q.n.data = q.full.slice(0, c); q.rest.textContent = q.full.slice(c);
          if (c < q.full.length && k <= 0) {
            const b = q.rest.getClientRects()[0];
            if (b) this.caret = { x: b.left + scrollX, y: b.top + scrollY, h: b.height };
            if (k <= 0) { for (const z of parts.slice(parts.indexOf(q) + 1)) { z.n.data = ''; z.rest.textContent = z.full; } break; }
          }
        }
      },
      end() { for (const q of parts) { q.rest.remove(); q.n.data = q.full; } },
    };
  }

  function counter(el) {
    const full = el.dataset.full ??= el.textContent;
    const [, a, n, z] = full.match(/^(\D*)([\d,]+)(.*)$/), to = +n.replace(/,/g, '');
    el.style.minWidth = el.offsetWidth + 'px';
    return {
      time: .7,
      step(p) {
        const v = Math.round(to * (1 - (1 - p) ** 3));
        el.textContent = a + (n[0] === '0' ? String(v).padStart(n.length, '0') : v.toLocaleString('en-US')) + z;
      },
      end() { el.textContent = full; el.style.minWidth = ''; },
    };
  }

  /* ---------- jobs ---------- */
  function startJob(l) {
    const r = l.r;
    const near = agents.filter(a => !a.busy).sort((a, b) => Math.hypot(a.x - r.x, a.y - r.y) - Math.hypot(b.x - r.x, b.y - r.y));
    if (!near.length) return false;
    const team = near.slice(0, Math.min(l.crew, near.length));
    const job = { l, team, phase: 'fly', t: 0, box: null, from: team.map(a => ({ x: a.x, y: a.y })), dist: Math.hypot(team[0].x - r.x, team[0].y - r.y) };
    team.forEach(a => { a.busy = job; });
    l.state = BUILDING;
    jobs.push(job);
    return true;
  }

  function complete(l) {
    if (l.state === DONE) return;
    l.state = DONE; built++;
    l.el.classList.add('on');
    l.el.style.clipPath = '';
  }

  function endJob(job) {
    job.fx?.end(); job.box?.remove();
    job.team.forEach(a => { a.busy = null; a.next = 0; a.el.classList.remove('type'); });
    complete(job.l);
    jobs.splice(jobs.indexOf(job), 1);
  }

  const next = (job, phase) => { job.phase = phase; job.t = 0; };

  function runJob(job, dt) {
    const { l, team } = job, r = (l.r = rect(l.el)), lead = team[0];
    if (r.empty) return endJob(job);
    job.t += dt;
    // Helpers wait around the box while the lead draws it.
    const spots = [[1, 0], [0, 1], [.5, 1]];
    if (job.phase !== 'fly') team.slice(1).forEach((a, i) => {
      const [sx, sy] = spots[i], w = Math.sin(clock * 3 + a.seed) * 7;
      chase(a, r.x + r.w * sx + w, r.y + r.h * sy + w, dt, 7);
    });

    if (job.phase === 'fly') {
      const p = clamp(job.t / clamp(job.dist / 1500, .2, .62), 0, 1), e = inOut(p), bow = Math.sin(Math.PI * p) * Math.min(60, job.dist * .1);
      team.forEach((a, i) => {
        const [sx, sy] = i ? spots[i - 1] : [0, 0], f = job.from[i];
        a.x = f.x + (r.x + r.w * sx - f.x) * e + bow * (i % 2 ? 1 : -1);
        a.y = f.y + (r.y + r.h * sy - f.y) * e - bow;
      });
      if (p < 1) return;
      if (l.kind === 'word') { l.el.classList.add('on'); return next(job, 'wipe'); }
      job.box = document.createElement('div');
      job.box.className = 'bx' + (l.kind === 'num' ? ' red' : '');
      job.box.innerHTML = '<b></b>';
      stage.prepend(job.box);
      return next(job, 'drag');
    }

    if (job.phase === 'wipe') {
      const p = clamp(job.t / 1.5, 0, 1);
      l.el.style.clipPath = `inset(-4% -2% ${(1 - p) * 100}% -2%)`;
      lead.x = r.x + r.w * (.5 - .48 * Math.cos(p * Math.PI * 5));
      lead.y = r.y + r.h * p;
      if (p < 1) return;
      l.el.style.clipPath = '';
      flicker(l.el);
      return endJob(job);
    }

    let w = r.w, h = r.h;
    if (job.phase === 'drag') {
      const p = clamp(job.t / clamp((r.w + r.h) / 2200, .2, .6), 0, 1), e = soft(p);
      w = Math.max(2, r.w * e); h = Math.max(2, r.h * e);
      lead.x = r.x + w; lead.y = r.y + h;
      if (p === 1) { job.box.classList.add('fill'); next(job, 'fill'); }
    } else if (job.phase === 'fill') {
      lead.x = r.x + r.w; lead.y = r.y + r.h;
      if (job.t > .13) {
        job.box.classList.add('show');
        job.fx = reveal(l);
        if (l.kind === 'text') lead.el.classList.add('type');
        next(job, 'show');
      }
    } else {
      const p = clamp(job.t / job.fx.time, 0, 1);
      job.fx.step(p);
      const c = job.fx.caret;
      if (c) { lead.x = c.x; lead.y = c.y + c.h / 2 - 12; }
      if (p === 1) return endJob(job);
    }
    job.box.style.width = w + 'px'; job.box.style.height = h + 'px';
    job.box.style.transform = `translate(${r.x}px,${r.y - scrollY}px)`;
    job.box.firstChild.textContent = `${Math.round(w)} × ${Math.round(h)}`;
  }

  let flickT = [];
  function flicker(el) {
    el.classList.add('flick');
    flickT.push(setTimeout(() => {
      el.classList.remove('flick');
      [1, 4, 7].forEach((i, k) => {
        const s = el.children[i];
        s.style.animationDelay = k * .16 + 's';
        s.classList.add('blink');
        s.addEventListener('animationend', () => s.classList.remove('blink'), { once: true });
      });
    }, 1000));
  }

  /* ---------- idle agents ---------- */
  function chase(a, x, y, dt, k = 3) {
    const e = 1 - Math.exp(-dt * k);
    a.x += (x - a.x) * e; a.y += (y - a.y) * e;
  }

  function idle(a, dt) {
    if (clock > a.next || (a.home?.l && a.home.l.state === DONE)) {
      a.next = clock + rnd(.8, 2);
      const seen = pool.filter(l => l.r && onScreen(l.r)), work = jobs.length && Math.random() < .6 ? jobs.map(j => j.l) : seen.length ? seen : jobs.map(j => j.l);
      const l = work[(Math.random() * work.length) | 0];
      // With nothing to do, wait along the bottom of the screen, where the next section comes in.
      a.home = l ? { l, u: rnd(-.05, 1.05), v: rnd(-.2, 1.2), ox: rnd(-26, 26), oy: rnd(-22, 22) } : { sx: rnd(.04, .96), sy: rnd(.84, .95) };
    }
    const h = a.home, wx = Math.sin(clock * 1.7 + a.seed) * 9, wy = Math.cos(clock * 1.3 + a.seed * 2) * 8;
    if (h.l) chase(a, clamp(h.l.r.x + h.l.r.w * h.u + h.ox, 10, innerWidth - 30) + wx, h.l.r.y + h.l.r.h * h.v + h.oy + wy, dt);
    else chase(a, innerWidth * h.sx + wx, scrollY + innerHeight * h.sy + wy, dt, 2.4);
  }

  /* ---------- the end: everyone meets in the middle, one stays ---------- */
  function runFinale(dt) {
    const f = finale; f.t += dt;
    const cx = innerWidth / 2, cy = scrollY + innerHeight / 2;
    if (!f.merged) {
      agents.forEach((a, i) => {
        const ang = (i / agents.length) * Math.PI * 2 + f.t * 2.2, rad = Math.max(0, 120 * (1 - f.t / 1.5));
        chase(a, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, dt, 6);
      });
      if (f.t > 1.3) while (agents.length > 1 && f.t > f.drop) { const a = agents.pop(); a.el.remove(); a.tr.remove(); f.drop += .045; dockText(); }
      if (agents.length === 1 && f.t > 1.5) {
        f.merged = f.t;
        agents[0].el.querySelector('.ar path').setAttribute('fill', '#fff');
        agents[0].tr.classList.add('off');
        dock.classList.add('done'); $('st').textContent = 'Live';
      }
    } else {
      const b = dock.getBoundingClientRect(), wait = f.t - f.merged < 1.3;
      wait ? chase(agents[0], cx, cy, dt, 6) : chase(agents[0], b.right - 26, scrollY + b.top - 30 + Math.sin(clock * 1.6) * 3, dt, f.t - f.merged > 3 ? 30 : 4);
    }
  }

  /* ---------- the loop ---------- */
  function scan() {
    lastScan = clock;
    pool = [];
    for (const l of layers) {
      if (l.state !== PENDING || !open.has(l.sec)) continue;
      l.r = rect(l.el);
      // Hidden by a filter, or already scrolled past: no need to act it out.
      if (l.r.empty || l.r.y + l.r.h < scrollY - 30) complete(l);
      else pool.push(l);
    }
  }

  function tick(dt) {
    if (!running) return;
    clock += dt;
    // At the very bottom nothing further can reach its start line, so open whatever is left.
    if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) secs.forEach(openSec);
    if (!finale) {
      if (clock - lastScan > .15) scan();
      while (clock - lastStart > .032) {
        const l = pool.find(q => q.state === PENDING && (!q.parent || q.parent.state === DONE) && onScreen(q.r));
        if (!l || !startJob(l)) { lastStart = clock; break; }
        lastStart = Math.max(lastStart + .032, clock - .1);
      }
      for (const j of [...jobs]) runJob(j, dt * SPEED);
      for (const a of agents) if (!a.busy) idle(a, dt);
      if (built === layers.length && !jobs.length) finale = { t: 0, drop: 1.3, merged: 0 };
    } else runFinale(dt);

    for (const a of agents) {
      const e = 1 - Math.exp(-dt * 16);
      a.lx += (a.x - a.lx) * e; a.ly += (a.y - a.ly) * e;
      a.el.style.transform = `translate(${a.x - 3}px,${a.y - 2 - scrollY}px)`;
      a.tr.style.transform = `translate(${a.lx - 1}px,${a.ly + 1 - scrollY}px)`;
    }
    page.sweep.tick();
    dockText();
  }

  function openSec(el) {
    if (open.has(el) || !running) return;
    open.add(el);
    lastScan = -1;
    if (finale) return;
    for (let i = 0; i < 2 && agents.length < MAX; i++) addAgent(rnd(0, 1) < .5 ? -30 : innerWidth + 30, scrollY + innerHeight * rnd(.4, .9));
  }

  function start() {
    running = true;
    open.add(secs[0]);
    for (let i = 0; i < START; i++) addAgent(innerWidth * rnd(.1, .9), scrollY + innerHeight * rnd(.25, .85));
    dockText();
  }

  return {
    tick, start, open: openSec,
    get busy() { return jobs.length > 0; },
    get finished() { return !!finale?.merged; },
    get heroDone() { return running && !jobs.length && layers.every(l => l.sec !== secs[0] || l.state === DONE || (l.r && !onScreen(l.r))); },
    get counts() { return { built, total: layers.length, agents: agents.length }; },
    skip() {
      [...jobs].forEach(endJob);
      secs.forEach(s => open.add(s));
      layers.forEach(complete);
    },
    reset() {
      flickT.forEach(clearTimeout); flickT = [];
      [...jobs].forEach(endJob);
      agents.forEach(a => { a.el.remove(); a.tr.remove(); });
      agents = []; pool = []; built = 0; finale = null; colour = 0; clock = 0; lastScan = lastStart = -1;
      layers.forEach(l => { l.state = PENDING; l.r = null; l.el.classList.remove('on', 'flick'); });
      open = new Set();
      dock.classList.remove('done'); $('st').textContent = 'Building';
      start();
    },
  };
}
