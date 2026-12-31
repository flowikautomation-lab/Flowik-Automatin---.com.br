(() => {
  'use strict';

  const $ = (s, ctx = document) => ctx.querySelector(s);
  const $$ = (s, ctx = document) => [...ctx.querySelectorAll(s)];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* =========================================================
     1. UTILITIES & EASING (Rule 1: fast-in, hard brake)
     ========================================================= */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutExpo = t => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeInOutQuart = t => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);

  function springStep(state, target, stiffness = 0.14, damping = 0.78) {
    state.v = (state.v + (target - state.x) * stiffness) * damping;
    state.x += state.v;
    return state.x;
  }

  function svgEl(tag, attrs = {}, parent = null) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    if (parent) parent.appendChild(el);
    return el;
  }

  function flashClass(el, cls, ms = 420) {
    if (!el) return;
    el.classList.remove(cls);
    clearTimeout(el['_t_' + cls]);
    if (el['_r_' + cls]) cancelAnimationFrame(el['_r_' + cls]);
    el['_r_' + cls] = requestAnimationFrame(() => {
      el['_r_' + cls] = 0;
      el.classList.add(cls);
      el['_t_' + cls] = setTimeout(() => el.classList.remove(cls), ms);
    });
  }

  const tr = (k, fb) => (window.FlowikI18n && window.FlowikI18n.t(k) !== k ? window.FlowikI18n.t(k) : fb);

  /* =========================================================
     2. TEXT SPLITTING & TYPEWRITER (Rule 5.1, re-entrant for i18n)
     ========================================================= */
  function splitTextNodes() {
    $$('[data-split]').forEach(root => {
      const wasIn = root.classList.contains('in');
      let wordIdx = 0;
      const walk = node => {
        if (node.nodeType === Node.TEXT_NODE) {
          const text = node.textContent;
          if (!text || !text.trim()) return document.createTextNode(text);
          const frag = document.createDocumentFragment();
          const tokens = text.split(/(\s+)/);
          for (const tok of tokens) {
            if (!tok) continue;
            if (/^\s+$/.test(tok)) {
              frag.appendChild(document.createTextNode(' '));
            } else {
              const wrap = document.createElement('span');
              wrap.className = 'w';
              const inner = document.createElement('span');
              inner.style.setProperty('--i', wordIdx++);
              inner.textContent = tok;
              wrap.appendChild(inner);
              frag.appendChild(wrap);
            }
          }
          return frag;
        }
        if (node.nodeType === Node.ELEMENT_NODE) {
          if (node.tagName === 'BR') return node.cloneNode(false);
          const clone = node.cloneNode(false);
          [...node.childNodes].forEach(ch => {
            const out = walk(ch);
            if (out) clone.appendChild(out);
          });
          return clone;
        }
        return null;
      };
      const outFrag = document.createDocumentFragment();
      [...root.childNodes].forEach(ch => {
        const out = walk(ch);
        if (out) outFrag.appendChild(out);
      });
      root.innerHTML = '';
      root.appendChild(outFrag);
      if (wasIn) root.classList.add('in');
    });
  }

  const typeEls = $$('[data-type]');
  typeEls.forEach(el => {
    el.dataset.full = el.textContent.trim();
    if (!REDUCED) el.textContent = '';
  });

  function runTypewriter(el) {
    if (el.dataset.typed) return;
    el.dataset.typed = '1';
    const full = el.dataset.full || '';
    if (REDUCED) {
      el.textContent = full;
      return;
    }
    let i = 0;
    const step = () => {
      i++;
      el.textContent = full.slice(0, i) + (i < full.length ? '▌' : '');
      if (i < full.length) {
        setTimeout(step, 8 + Math.random() * 6);
      }
    };
    step();
  }

  splitTextNodes();

  /* =========================================================
     3. COUNTERS, DIAL & HEATMAP SETUP
     ========================================================= */
  function animateCount(el) {
    if (el.dataset.counted) return;
    el.dataset.counted = '1';
    const to = parseFloat(el.dataset.count) || 0;
    const dec = parseInt(el.dataset.dec || '0', 10);
    const suf = el.dataset.suf || '';
    if (REDUCED) {
      el.textContent = to.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;
      return;
    }
    const dur = 700;
    const t0 = performance.now();
    const tick = now => {
      const p = clamp((now - t0) / dur);
      const val = to * easeOutExpo(p);
      el.textContent = val.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;
      if (p < 1) requestAnimationFrame(tick);
      else el.textContent = to.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + suf;
    };
    requestAnimationFrame(tick);
  }

  // Stagger .blocks i delays
  $$('.blocks').forEach(b => {
    [...b.children].forEach((bar, i) => {
      bar.style.transitionDelay = `${0.06 + i * 0.025}s`;
    });
  });

  // Hands-off dial (0% -> 82%)
  let dialStarted = false;
  function startDial() {
    if (dialStarted) return;
    dialStarted = true;
    const fg = $('#dialFg');
    const txt = $('#dialTxt');
    if (!fg || !txt) return;
    const C = 314.16;
    const target = 82;
    if (REDUCED) {
      fg.style.strokeDashoffset = String(C * (1 - target / 100));
      txt.textContent = `${target}%`;
      return;
    }
    const t0 = performance.now();
    const dur = 750;
    const tick = now => {
      const p = clamp((now - t0) / dur);
      const v = target * easeOutExpo(p);
      fg.style.strokeDashoffset = String(C * (1 - v / 100));
      txt.textContent = `${Math.round(v)}%`;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // Tuesday Heatmap 7 x 6 = 42 cells
  const hmEl = $('#hm');
  let hmNowCell = null;
  if (hmEl) {
    const pattern = [
      '', 'l1', '', '', 'l1', '', '',
      'l1', 'l2', 'l1', 'l1', '', '', '',
      'l2', 'now', 'l2', 'l1', 'l1', '', '',
      'l1', 'l2', 'l2', 'l2', 'l1', '', '',
      '', 'l1', 'l1', 'l1', '', '', '',
      '', '', 'l1', '', '', '', ''
    ];
    for (let i = 0; i < 42; i++) {
      const r = Math.floor(i / 7);
      const c = i % 7;
      const cell = document.createElement('i');
      const cls = pattern[i];
      if (cls) cell.className = cls;
      cell.style.transitionDelay = `${(r * 7 + c) * 6}ms`;
      if (cls === 'now') hmNowCell = cell;
      hmEl.appendChild(cell);
    }
  }

  // Next run countdown
  const nextRunEl = $('#nextRun');
  if (nextRunEl) {
    let sec = 4;
    setInterval(() => {
      sec--;
      if (sec <= 0) {
        nextRunEl.textContent = tr('tue.live', 'live');
        if (hmNowCell) {
          hmNowCell.style.boxShadow = '0 0 18px rgba(88,196,255,.95)';
          setTimeout(() => { hmNowCell.style.boxShadow = ''; }, 600);
        }
        sec = 6;
      } else {
        nextRunEl.textContent = `${sec}s`;
      }
    }, 1000);
  }

  /* =========================================================
     4. INTERSECTION OBSERVER (REVEAL & OVERLAP)
     ========================================================= */
  let slackStarted = false;
  let io = null;

  function reveal() {
    if (io) return;
    if (REDUCED || !('IntersectionObserver' in window)) {
      $$('.rv, [data-split]').forEach(el => el.classList.add('in'));
      $$('[data-count]').forEach(animateCount);
      typeEls.forEach(runTypewriter);
      startDial();
      startSlackLoop();
      return;
    }

    io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.classList.add('in');

        if (el.hasAttribute('data-type')) runTypewriter(el);
        el.querySelectorAll('[data-type]').forEach(runTypewriter);
        el.querySelectorAll('[data-count]').forEach(animateCount);
        if (el.hasAttribute('data-count')) animateCount(el);

        if (el.id === 'ringc') startDial();
        if (el.id === 'slack' && !slackStarted) {
          slackStarted = true;
          startSlackLoop();
        }
        io.unobserve(el);
      });
    }, { threshold: 0.02, rootMargin: '0px 0px 12% 0px' });

    $$('.rv, [data-split]').forEach(el => io.observe(el));
  }

  /* =========================================================
     4b. VIEWPORT VISIBILITY TRACKING (skip off-screen work)
     ========================================================= */
  const hasIO = 'IntersectionObserver' in window;
  const vis = {
    hero: !hasIO,
    strip: !hasIO,
    hub: !hasIO,
    waves: !hasIO
  };

  function observeVis(el, key) {
    if (!el || !hasIO) return;
    const obs = new IntersectionObserver(entries => {
      vis[key] = entries[0].isIntersecting;
    }, { rootMargin: '200px 0px' });
    obs.observe(el);
  }

  /* =========================================================
     5. INTRO SEQUENCE (Ring counts -> folds into logo)
     ========================================================= */
  const intro = $('#intro');
  const ringFg = $('#ringFg');
  const countEl = $('#count');
  const iplate = $('#iplate');
  const logo = $('#logo');

  function finishIntroImmediate() {
    if (intro) intro.style.display = 'none';
    if (logo) logo.classList.remove('ghost');
    document.body.classList.remove('loading');
    document.body.classList.add('ready');
    reveal();
  }

  finishIntroImmediate();

  /* =========================================================
     6. SHARED CIRCUIT ENHANCER (Rule 5: Living wires + comets)
     ========================================================= */
  const activeComets = [];

  let circuitUid = 0;

  function ensureCircuitDefs(svg) {
    if (svg.dataset.wgId && svg.dataset.gdId) {
      return { wgId: svg.dataset.wgId, gdId: svg.dataset.gdId };
    }
    let defs = svg.querySelector('defs');
    if (!defs) defs = svgEl('defs', {}, svg);
    const uid = ++circuitUid;
    const wgId = `wg-${uid}`;
    const gdId = `glowDot-${uid}`;
    svg.dataset.wgId = wgId;
    svg.dataset.gdId = gdId;
    // Gradient along wire
    const wg = svgEl('linearGradient', { id: wgId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, defs);
    svgEl('stop', { offset: '0%', 'stop-color': '#1b74e4' }, wg);
    svgEl('stop', { offset: '48%', 'stop-color': '#38a5ff' }, wg);
    svgEl('stop', { offset: '100%', 'stop-color': '#58c4ff' }, wg);
    // Soft radial halo for glowing packets
    const gd = svgEl('radialGradient', { id: gdId, cx: '50%', cy: '50%', r: '50%' }, defs);
    svgEl('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': '0.95' }, gd);
    svgEl('stop', { offset: '30%', 'stop-color': '#58c4ff', 'stop-opacity': '0.85' }, gd);
    svgEl('stop', { offset: '100%', 'stop-color': '#38a5ff', 'stop-opacity': '0' }, gd);
    return { wgId, gdId };
  }

  function enhanceCircuit(svg, pathIds) {
    if (!svg) return null;
    const { wgId, gdId } = ensureCircuitDefs(svg);
    const layer = svgEl('g', { class: 'circuit-fx' }, svg);
    const map = {};

    pathIds.forEach(id => {
      const base = svg.querySelector('#' + id);
      if (!base) return;
      base.classList.add('wire-base');
      const d = base.getAttribute('d');

      const flow = svgEl('path', { d, class: 'wire-flow', stroke: `url(#${wgId})` }, layer);
      const draw = svgEl('path', { d, class: 'wire-draw', opacity: 0 }, layer);
      const startPt = base.getPointAtLength(0);
      const len = base.getTotalLength();
      const endPt = base.getPointAtLength(len);
      const pStart = svgEl('circle', { cx: startPt.x, cy: startPt.y, r: 2.8, class: 'wire-port' }, layer);
      const pEnd = svgEl('circle', { cx: endPt.x, cy: endPt.y, r: 2.8, class: 'wire-port' }, layer);
      const halo = svgEl('circle', { r: 10, class: 'wire-halo', fill: `url(#${gdId})`, opacity: 0 }, layer);
      const comet = svgEl('circle', { r: 3.1, class: 'wire-comet', opacity: 0 }, layer);

      map[id] = { base, flow, draw, pStart, pEnd, halo, comet, len };
    });

    function syncPath(id, d) {
      const w = map[id];
      if (!w) return;
      w.base.setAttribute('d', d);
      w.flow.setAttribute('d', d);
      w.draw.setAttribute('d', d);
      w.len = w.base.getTotalLength();
      const s = w.base.getPointAtLength(0);
      const e = w.base.getPointAtLength(w.len);
      w.pStart.setAttribute('cx', s.x);
      w.pStart.setAttribute('cy', s.y);
      w.pEnd.setAttribute('cx', e.x);
      w.pEnd.setAttribute('cy', e.y);
    }

    function launch(id, dur = 680, reverse = false, onArrive = null) {
      const w = map[id];
      if (!w) return;
      w.pStart.classList.add('active');
      activeComets.push({
        w,
        t0: performance.now(),
        dur,
        reverse,
        onArrive,
        arrived: false
      });
    }

    return { map, syncPath, launch };
  }

  function tickComets(now) {
    for (let i = activeComets.length - 1; i >= 0; i--) {
      const c = activeComets[i];
      const p = clamp((now - c.t0) / c.dur);
      const ep = easeOutCubic(p);
      const len = c.w.len;
      const dist = c.reverse ? len * (1 - ep) : len * ep;
      const pt = c.w.base.getPointAtLength(dist);
      const seg = Math.max(24, len * 0.3);

      // Update comet & halo
      const fade = p < 0.1 ? p / 0.1 : p > 0.85 ? (1 - p) / 0.15 : 1;
      c.w.comet.setAttribute('cx', pt.x);
      c.w.comet.setAttribute('cy', pt.y);
      c.w.comet.setAttribute('opacity', fade.toFixed(2));
      c.w.halo.setAttribute('cx', pt.x);
      c.w.halo.setAttribute('cy', pt.y);
      c.w.halo.setAttribute('opacity', (fade * 0.85).toFixed(2));

      // Active glowing trail segment
      c.w.draw.setAttribute('opacity', (fade * 0.95).toFixed(2));
      c.w.draw.style.strokeDasharray = `${seg} ${len + seg}`;
      c.w.draw.style.strokeDashoffset = String(c.reverse ? -(len - dist - seg) : -(dist - seg));

      if (p >= 0.88 && !c.arrived) {
        c.arrived = true;
        c.w.pEnd.classList.add('active');
        setTimeout(() => {
          c.w.pStart.classList.remove('active');
          c.w.pEnd.classList.remove('active');
        }, 320);
        if (c.onArrive) c.onArrive();
      }

      if (p >= 1) {
        c.w.comet.setAttribute('opacity', 0);
        c.w.halo.setAttribute('opacity', 0);
        c.w.draw.setAttribute('opacity', 0);
        activeComets.splice(i, 1);
      }
    }
  }

  /* =========================================================
     7. HERO GLASS WINDOW (Tilt + Dynamic Wires + Live Runs)
     ========================================================= */
  const heroWiresSvg = $('#heroWires');
  const canvasArea = $('.canvas-area');
  const nA = $('#nA'), nB = $('#nB'), nC = $('#nC'), nD = $('#nD');
  const heroCircuit = enhanceCircuit(heroWiresSvg, ['w1', 'w2', 'w3', 'w4']);

  function updateHeroWires() {
    if (!heroCircuit || !canvasArea || !nA || !nB || !nC || !nD) return;
    const ar = canvasArea.getBoundingClientRect();
    if (!ar.width || !ar.height) return;
    const toSvg = (el, edge) => {
      const r = el.getBoundingClientRect();
      const x = edge === 'right' ? (r.right - ar.left) : (r.left - ar.left);
      const y = (r.top + r.height / 2) - ar.top;
      return {
        x: +(x / ar.width * 600).toFixed(1),
        y: +(y / ar.height * 300).toFixed(1)
      };
    };
    const curve = (p1, p2) => {
      const dx = Math.max(28, (p2.x - p1.x) * 0.52);
      return `M${p1.x} ${p1.y} C ${+(p1.x + dx).toFixed(1)} ${p1.y}, ${+(p2.x - dx).toFixed(1)} ${p2.y}, ${p2.x} ${p2.y}`;
    };
    const aR = toSvg(nA, 'right');
    const bL = toSvg(nB, 'left'), bR = toSvg(nB, 'right');
    const cL = toSvg(nC, 'left'), cR = toSvg(nC, 'right');
    const dL = toSvg(nD, 'left');
    heroCircuit.syncPath('w1', curve(aR, bL));
    heroCircuit.syncPath('w2', curve(aR, cL));
    heroCircuit.syncPath('w3', curve(bR, dL));
    heroCircuit.syncPath('w4', curve(cR, dL));
  }

  // Fallback node positioning on resize & after layout
  requestAnimationFrame(updateHeroWires);
  setTimeout(updateHeroWires, 250);
  window.addEventListener('resize', updateHeroWires);

  // Live runs list (i18n aware)
  const runsUl = $('#runs');
  const getRunKinds = () => [
    tr('js.run1', 'Refunds over 5000'),
    tr('js.run2', 'Weekly export → Slack'),
    tr('js.run3', 'Invoice reconcile'),
    tr('js.run4', 'Refund #re_9k2a ($6,400)')
  ];
  let runIdx = 0;

  function prependRun(label) {
    if (!runsUl) return;
    const t = new Date().toTimeString().slice(0, 8);
    const li = document.createElement('li');
    const timeEl = document.createElement('time');
    timeEl.textContent = t;
    const spanEl = document.createElement('span');
    spanEl.textContent = String(label || '');
    const sEl = document.createElement('s');
    sEl.textContent = tr('js.runDone', 'concluído');
    li.append(timeEl, spanEl, sEl);
    runsUl.prepend(li);
    while (runsUl.children.length > 3) runsUl.lastChild.remove();
  }

  function resetRuns() {
    if (!runsUl) return;
    runsUl.innerHTML = '';
    const rk = getRunKinds();
    prependRun(rk[2]);
    prependRun(rk[1]);
    prependRun(rk[0]);
  }
  resetRuns();

  function fireHeroFlow() {
    if (!heroCircuit || !vis.hero || document.hidden) return;
    const dual = (runIdx % 2 === 1);
    const kindIdx = runIdx % 4;
    runIdx++;
    flashClass(nA, 'hit', 520);

    // Overlap: launch comet right after trigger hit
    setTimeout(() => {
      heroCircuit.launch('w1', 620, false, () => {
        flashClass(nB, 'hit', 500);
        setTimeout(() => {
          heroCircuit.launch('w3', 560, false, () => {
            flashClass(nD, 'hit', 650);
            prependRun(getRunKinds()[kindIdx]);
          });
        }, 90);
      });

      if (dual) {
        setTimeout(() => {
          heroCircuit.launch('w2', 660, false, () => {
            flashClass(nC, 'hit', 500);
            setTimeout(() => {
              heroCircuit.launch('w4', 560, false, () => {
                flashClass(nD, 'hit', 480);
              });
            }, 90);
          });
        }, 140);
      }
    }, 110);
  }
  setTimeout(fireHeroFlow, 1400);
  setInterval(fireHeroFlow, 3200);

  // Spring 3D tilt & luminous mouse spotlight on Hero Glass Window
  const tilt = $('#tilt');
  observeVis($('.hero') || tilt, 'hero');
  const tiltState = {
    tx: -5, ty: 2,
    cx: { x: -5, v: 0 },
    cy: { x: 2, v: 0 }
  };
  let lastTiltScroll = -1;
  let pointerX = 0.5, pointerY = 0.5;
  window.addEventListener('pointermove', e => {
    if (!vis.hero) return;
    pointerX = e.clientX / (innerWidth || 1);
    pointerY = e.clientY / (innerHeight || 1);
    tiltState.tx = -5 + (pointerX - 0.5) * 14;
    tiltState.ty = 2 + (0.5 - pointerY) * 10;
    if (tilt) {
      const r = tilt.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const gx = clamp(((e.clientX - r.left) / r.width) * 100, -10, 110);
        const gy = clamp(((e.clientY - r.top) / r.height) * 100, -10, 110);
        tilt.style.setProperty('--gx', `${gx.toFixed(1)}%`);
        tilt.style.setProperty('--gy', `${gy.toFixed(1)}%`);
      }
    }
  }, { passive: true });

  /* =========================================================
     8. CONNECTS STRIP (Velocity-stretched runner)
     ========================================================= */
  const strip = $('#strip');
  observeVis(strip, 'strip');
  const runner = $('#runner');
  const appItems = $$('.app', strip || document);
  let activeApp = 0;
  let runnerStartX = 0;
  let runnerTargetX = 0;
  let runnerT0 = performance.now();
  let runnerDur = 750;
  let runnerMoving = false;
  let runnerLastX = 0;
  let autoStripTimer = null;

  function getAppCenterX(idx) {
    const el = appItems[idx];
    if (!el || !strip) return 0;
    const sr = strip.getBoundingClientRect();
    const box = el.querySelector('b') || el;
    const br = box.getBoundingClientRect();
    const baseLeft = runner ? runner.offsetLeft : 28;
    return (br.left - sr.left) + br.width / 2 - baseLeft;
  }

  function activateApp(idx, userTriggered = false) {
    if (!appItems.length) return;
    idx = (idx + appItems.length) % appItems.length;
    runnerStartX = runnerLastX;
    runnerTargetX = getAppCenterX(idx);
    runnerT0 = performance.now();
    runnerDur = 720;
    runnerMoving = true;
    activeApp = idx;

    appItems.forEach((a, i) => {
      if (i !== idx) a.classList.remove('on', 'settle');
    });

    if (userTriggered) {
      clearInterval(autoStripTimer);
      autoStripTimer = setInterval(() => {
      if (vis.strip && !document.hidden) activateApp(activeApp + 1);
    }, 1850);
    }
  }

  function tickRunner(now) {
    if (!runner || !appItems.length) return;
    if (runnerMoving) {
      const p = clamp((now - runnerT0) / runnerDur);
      const ep = easeOutExpo(p);
      const x = lerp(runnerStartX, runnerTargetX, ep);
      const vel = Math.abs(x - runnerLastX);
      runnerLastX = x;
      const sx = 1 + clamp(vel * 0.16, 0, 2.2);
      const sy = 1 - clamp(vel * 0.03, 0, 0.25);
      runner.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0) scale(${sx.toFixed(2)}, ${sy.toFixed(2)})`;

      if (p >= 0.85) {
        const el = appItems[activeApp];
        if (el && !el.classList.contains('on')) {
          el.classList.add('on');
          setTimeout(() => el.classList.add('settle'), 160);
        }
      }
      if (p >= 1) {
        runnerMoving = false;
        runner.style.transform = `translate3d(${runnerTargetX.toFixed(1)}px, 0, 0) scale(1,1)`;
      }
    }
  }

  appItems.forEach((el, i) => {
    el.addEventListener('pointerenter', () => activateApp(i, true));
    el.addEventListener('click', () => activateApp(i, true));
  });

  if (appItems.length) {
    const syncRunnerPos = () => {
      runnerLastX = getAppCenterX(activeApp);
      runnerTargetX = runnerLastX;
      runnerMoving = false;
      if (runner) runner.style.transform = `translate3d(${runnerLastX.toFixed(1)}px, 0, 0)`;
    };
    requestAnimationFrame(() => {
      syncRunnerPos();
      appItems[0].classList.add('on', 'settle');
    });
    window.addEventListener('resize', syncRunnerPos);
    autoStripTimer = setInterval(() => {
      if (vis.strip && !document.hidden) activateApp(activeApp + 1);
    }, 2100);
  }

  /* =========================================================
     9. GLUE: 02 SLACK LOOP + 03 ISOMETRIC 3D COLUMNS
     ========================================================= */
  const msgsEl = $('#msgs');
  let slackTimer = null;

  function startSlackLoop() {
    if (!msgsEl) return;
    clearTimeout(slackTimer);
    const seq = () => {
      msgsEl.innerHTML = '';

      // 1. Typing indicator
      const ty1 = document.createElement('div');
      ty1.className = 'typing';
      ty1.innerHTML = '<i></i><i></i><i></i>';
      msgsEl.appendChild(ty1);

      // 2. Flowik bot approval message
      slackTimer = setTimeout(() => {
        ty1.remove();
        const m1 = document.createElement('div');
        m1.className = 'msg';
        m1.innerHTML =
          `<div class="av">FW</div><div class="bd">` +
          `<div class="msg-head"><b>Flowik</b><time>09:41</time></div>` +
          `<div>${tr('js.sl1', 'New quote ready for <b>Grupo Horizonte</b>. Waiting for quick team sign-off to send.')}</div>` +
          `<div class="msg-attach">` +
          `<div class="msg-attach-row"><span>${tr('js.slK1', 'cliente')}</span><strong>${tr('js.slV1', 'Grupo Horizonte')}</strong></div>` +
          `<div class="msg-attach-row"><span>${tr('js.slK2', 'ação')}</span><strong>${tr('js.slV2', 'Envio de proposta')}</strong></div>` +
          `<div class="msg-attach-row"><span>${tr('js.slK3', 'regra')}</span><strong>${tr('js.slV3', 'acima de R$ 5k exige aprovação')}</strong></div>` +
          `</div>` +
          `<div class="acts"><span class="y">${tr('js.slYes', 'Approve')}</span><span>${tr('js.slNo', 'Adjust')}</span></div>` +
          `</div>`;
        msgsEl.appendChild(m1);

        // 3. Overlap: typing dots before Marina replies
        slackTimer = setTimeout(() => {
          const ty2 = document.createElement('div');
          ty2.className = 'typing';
          ty2.innerHTML = '<i></i><i></i><i></i>';
          msgsEl.appendChild(ty2);

          slackTimer = setTimeout(() => {
            ty2.remove();
            const m2 = document.createElement('div');
            m2.className = 'msg';
            m2.innerHTML = `<div class="av p">MA</div><div class="bd"><b>Marina</b>${tr('js.sl2', 'Approved — great scope, please send it now.')}</div>`;
            msgsEl.appendChild(m2);

            // 4. Flowik confirms execution
            slackTimer = setTimeout(() => {
              const m3 = document.createElement('div');
              m3.className = 'msg';
              m3.innerHTML = `<div class="av">FW</div><div class="bd"><b>Flowik</b>${tr('js.sl3', '✓ Proposal sent · follow-up scheduled')}</div>`;
              msgsEl.appendChild(m3);

              // 5. Loop after pause
              slackTimer = setTimeout(seq, 5000);
            }, 900);
          }, 950);
        }, 1250);
      }, 850);
    };
    seq();
  }

  // 03 Isometric 3D Columns
  const isoSvg = $('#isoSvg');
  if (isoSvg) {
    const initDays = tr('js.days', ['mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
    const days = [
      { label: initDays[0] || 'mon', h: 52, lime: false },
      { label: initDays[1] || 'tue', h: 66, lime: false },
      { label: initDays[2] || 'wed', h: 86, lime: false },
      { label: initDays[3] || 'thu', h: 102, lime: false },
      { label: initDays[4] || 'fri', h: 120, lime: false },
      { label: initDays[5] || 'sat', h: 96, lime: true }
    ];
    const startX = 76;
    const gap = 74;
    const baseY = 172;
    const rx = 20;
    const ry = 10;

    const isoDefs = svgEl('defs', {}, isoSvg);
    const lDark = svgEl('linearGradient', { id: 'isoLD', x1: '0', y1: '0', x2: '0', y2: '1' }, isoDefs);
    svgEl('stop', { offset: '0%', 'stop-color': '#263142' }, lDark);
    svgEl('stop', { offset: '100%', 'stop-color': '#141b26' }, lDark);
    const rDark = svgEl('linearGradient', { id: 'isoRD', x1: '0', y1: '0', x2: '0', y2: '1' }, isoDefs);
    svgEl('stop', { offset: '0%', 'stop-color': '#192230' }, rDark);
    svgEl('stop', { offset: '100%', 'stop-color': '#0c111a' }, rDark);
    const lLime = svgEl('linearGradient', { id: 'isoLL', x1: '0', y1: '0', x2: '0', y2: '1' }, isoDefs);
    svgEl('stop', { offset: '0%', 'stop-color': '#38a5ff' }, lLime);
    svgEl('stop', { offset: '100%', 'stop-color': '#1662b8' }, lLime);
    const rLime = svgEl('linearGradient', { id: 'isoRL', x1: '0', y1: '0', x2: '0', y2: '1' }, isoDefs);
    svgEl('stop', { offset: '0%', 'stop-color': '#2178d6' }, rLime);
    svgEl('stop', { offset: '100%', 'stop-color': '#0d3c7a' }, rLime);

    days.forEach((d, i) => {
      const cx = startX + i * gap;
      const topY = baseY - d.h;

      // Ground shadow
      svgEl('polygon', {
        points: `${cx},${baseY - ry + 2} ${cx + rx},${baseY + 2} ${cx},${baseY + ry + 2} ${cx - rx},${baseY + 2}`,
        fill: d.lime ? 'rgba(56,165,255,0.10)' : 'rgba(255,255,255,0.03)'
      }, isoSvg);

      const g = svgEl('g', { class: 'iso-col' }, isoSvg);
      g.style.transitionDelay = `${i * 40}ms`;

      // Left face
      svgEl('polygon', {
        points: `${cx - rx},${topY} ${cx},${topY + ry} ${cx},${baseY + ry} ${cx - rx},${baseY}`,
        fill: d.lime ? 'url(#isoLL)' : 'url(#isoLD)'
      }, g);

      // Right face (darker)
      svgEl('polygon', {
        points: `${cx + rx},${topY} ${cx},${topY + ry} ${cx},${baseY + ry} ${cx + rx},${baseY}`,
        fill: d.lime ? 'url(#isoRL)' : 'url(#isoRD)'
      }, g);

      // Top diamond cap (floats 6px above the column like Relay)
      const capY = topY - 6;
      const cap = svgEl('polygon', {
        class: 'iso-cap',
        points: `${cx},${capY - ry} ${cx + rx},${capY} ${cx},${capY + ry} ${cx - rx},${capY}`,
        fill: d.lime ? '#6cd0ff' : '#3e4e66',
        stroke: d.lime ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.2)',
        'stroke-width': '0.9'
      }, isoSvg);
      cap.style.transitionDelay = `${90 + i * 45}ms`;

      // Label
      const txt = svgEl('text', {
        x: cx,
        y: baseY + 30,
        'text-anchor': 'middle',
        fill: d.lime ? '#38a5ff' : '#8692a4',
        'font-family': 'JetBrains Mono, monospace',
        'font-size': '10'
      }, isoSvg);
      txt.textContent = d.label;
    });
  }

  /* =========================================================
     10. RELIABILITY HUB (Continuous packets + squash kick)
     ========================================================= */
  const hubSvg = $('#hub');
  observeVis(hubSvg, 'hub');
  const hcore = $('#hcore');
  const hnList = $$('.hn', hubSvg || document);
  const hubCircuit = enhanceCircuit(hubSvg, ['h1', 'h2', 'h3', 'h4']);

  if (hubCircuit) {
    const hubIds = ['h1', 'h2', 'h3', 'h4'];
    let hi = 0;
    const fireHub = () => {
      if (!vis.hub || document.hidden) return;
      const idx = hi % hubIds.length;
      const id = hubIds[idx];
      const reverse = (hi % 5 === 4);
      hi++;
      const node = hnList[idx];
      if (node && !reverse) flashClass(node, 'hit', 520);
      hubCircuit.launch(id, 780, reverse, () => {
        if (reverse) {
          if (node) flashClass(node, 'hit', 520);
        } else {
          flashClass(hcore, 'kick', 360);
        }
      });
    };
    setInterval(fireHub, 1100);
    setTimeout(fireHub, 400);
  }

  /* =========================================================
     11. TUESDAY: DUAL RECOVERY WAVES & WORLD DOT MAP
     ========================================================= */
  const wv1 = $('#wv1');
  const wv2 = $('#wv2');
  observeVis(wv1 ? wv1.closest('svg') : null, 'waves');
  let lastWaveMs = 0;

  function updateWaves(nowMs, t) {
    if (!wv1 || !wv2 || !vis.waves) return;
    if (nowMs - lastWaveMs < 33) return;
    lastWaveMs = nowMs;
    let d1 = '';
    let d2 = '';
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * 300;
      const env = Math.sin((i / N) * Math.PI);
      const y1 = 45 + Math.sin(i * 0.46 - t * 2.2) * (10 + 18 * env);
      const y2 = 45 + Math.cos(i * 0.40 - t * 1.5 + 1.1) * (8 + 16 * env);
      d1 += (i ? 'L' : 'M') + `${x.toFixed(1)} ${y1.toFixed(1)}`;
      d2 += (i ? 'L' : 'M') + `${x.toFixed(1)} ${y2.toFixed(1)}`;
    }
    wv1.setAttribute('d', d1);
    wv2.setAttribute('d', d2);
  }

  // World Dot Map
  const mapSvg = $('#map');
  if (mapSvg) {
    const blobs = [
      // North America
      { x0: 26, x1: 88, y0: 22, y1: 58, d: 0.78 },
      // South America
      { x0: 66, x1: 96, y0: 62, y1: 104, d: 0.72 },
      // Europe
      { x0: 132, x1: 174, y0: 20, y1: 48, d: 0.8 },
      // Africa
      { x0: 136, x1: 178, y0: 50, y1: 96, d: 0.74 },
      // Asia
      { x0: 176, x1: 256, y0: 20, y1: 68, d: 0.72 },
      // Australia
      { x0: 232, x1: 274, y0: 76, y1: 102, d: 0.78 }
    ];
    let seed = 42;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 16; y <= 108; y += 8) {
      for (let x = 18; x <= 284; x += 8) {
        const hit = blobs.some(b => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && rand() < b.d);
        if (hit) svgEl('circle', { cx: x, cy: y, r: 1.55 }, mapSvg);
      }
    }

    // Subtle curved arcs between Virginia, Frankfurt, Sydney
    const hubs = [
      { x: 74, y: 42, label: 'AMÉRICAS', dx: 8, dy: 3, anchor: 'start' },
      { x: 152, y: 34, label: 'EUROPA', dx: 8, dy: 3, anchor: 'start' },
      { x: 262, y: 92, label: 'APAC', dx: -8, dy: 3, anchor: 'end' }
    ];
    svgEl('path', {
      d: `M${hubs[0].x} ${hubs[0].y} Q 113 10 ${hubs[1].x} ${hubs[1].y}`,
      fill: 'none', stroke: 'rgba(56,165,255,0.34)', 'stroke-width': '1', 'stroke-dasharray': '3 4'
    }, mapSvg);
    svgEl('path', {
      d: `M${hubs[1].x} ${hubs[1].y} Q 222 24 ${hubs[2].x} ${hubs[2].y}`,
      fill: 'none', stroke: 'rgba(56,165,255,0.30)', 'stroke-width': '1', 'stroke-dasharray': '3 4'
    }, mapSvg);

    hubs.forEach(h => {
      svgEl('circle', { cx: h.x, cy: h.y, r: 7, fill: 'rgba(56,165,255,0.24)' }, mapSvg);
      svgEl('circle', { cx: h.x, cy: h.y, r: 3.1, class: 'hot' }, mapSvg);
      const lb = svgEl('text', {
        x: h.x + h.dx,
        y: h.y + h.dy,
        'text-anchor': h.anchor,
        fill: '#d6e2f0',
        'font-family': 'JetBrains Mono, monospace',
        'font-size': '8.5'
      }, mapSvg);
      lb.textContent = h.label;
    });
  }

  /* =========================================================
     12. PLATE -> #hcore CONTINUOUS MINIMIZE-AND-DOCK ANIMATION
     ========================================================= */
  const plateWrap = $('#plateWrap');
  const plate = $('#plate');
  const plateIn = $('#plateIn');
  const plateLogo = $('#plateLogo');
  let plateDocked = false;
  let plateMode = 'before';
  let lastPlateScroll = -1;
  let plateDirty = true;
  let hcoreRefreshedForFly = false;
  const plateMetrics = { wrapTop: 0, wrapH: 0, hcoreX: 0, hcoreY: 0, hcoreSide: 48 };

  function measurePlate() {
    if (!plateWrap) return;
    const sy = window.scrollY;
    const wr = plateWrap.getBoundingClientRect();
    plateMetrics.wrapTop = wr.top + sy;
    plateMetrics.wrapH = wr.height;
    if (hcore) {
      const hr = hcore.getBoundingClientRect();
      if (hr.width > 8) {
        plateMetrics.hcoreX = hr.left + hr.width * 0.5;
        plateMetrics.hcoreY = hr.top + sy + hr.height * 0.5;
        plateMetrics.hcoreSide = hr.width;
      } else {
        plateMetrics.hcoreX = innerWidth * 0.30;
        plateMetrics.hcoreY = plateMetrics.wrapTop + plateMetrics.wrapH + innerHeight * 0.45;
        plateMetrics.hcoreSide = 48;
      }
    } else {
      plateMetrics.hcoreX = innerWidth * 0.30;
      plateMetrics.hcoreY = plateMetrics.wrapTop + plateMetrics.wrapH + innerHeight * 0.45;
      plateMetrics.hcoreSide = 48;
    }
    plateDirty = true;
  }

  measurePlate();
  window.addEventListener('resize', () => {
    hcoreRefreshedForFly = false;
    measurePlate();
  });
  window.addEventListener('load', measurePlate);

  function burstHubWires() {
    if (!hubCircuit) return;
    ['h1', 'h2', 'h3', 'h4'].forEach((id, i) => {
      setTimeout(() => {
        if (hnList[i]) flashClass(hnList[i], 'hit', 620);
        hubCircuit.launch(id, 680, true, () => {
          if (hnList[i]) flashClass(hnList[i], 'hit', 520);
        });
      }, i * 55);
    });
  }

  function updatePlate(sy) {
    if (!plateWrap || !plate || !plateIn || !plateLogo) return;
    if (sy === lastPlateScroll && !plateDirty) return;
    lastPlateScroll = sy;
    plateDirty = false;

    const vw = innerWidth;
    const vh = innerHeight;
    const { wrapTop, wrapH } = plateMetrics;

    const openStart = wrapTop - vh * 0.22;
    const openEnd = wrapTop + vh * 0.22;
    const flyStart = wrapTop + Math.max(vh * 0.42, (wrapH - vh) * 0.72);

    // Before plate enters view
    if (sy < openStart - vh * 0.28) {
      if (plateMode !== 'before') {
        plateMode = 'before';
        plate.style.opacity = '0';
        plate.classList.remove('open');
        if (hcore) hcore.classList.add('dock-wait');
        plateDocked = false;
        hcoreRefreshedForFly = false;
      }
      return;
    }

    // Ensure #hub's parent .rv card settles & refresh cached hcore rect once
    if (sy >= flyStart - vh * 0.1 && hcore && !hcoreRefreshedForFly) {
      const hubCard = hcore.closest('.rv');
      if (hubCard && !hubCard.classList.contains('in')) hubCard.classList.add('in');
      const hrNow = hcore.getBoundingClientRect();
      if (hrNow.width > 8) {
        plateMetrics.hcoreX = hrNow.left + hrNow.width * 0.5;
        plateMetrics.hcoreY = hrNow.top + sy + hrNow.height * 0.5;
        plateMetrics.hcoreSide = hrNow.width;
      }
      hcoreRefreshedForFly = true;
    }

    const side = plateMetrics.hcoreSide;
    const hcoreDocCenterY = plateMetrics.hcoreY;
    const flyEnd = Math.max(flyStart + vh * 0.62, hcoreDocCenterY - vh * 0.56);

    const maxW = Math.min(vw * 0.92, 1180);
    const maxH = Math.min(vh * 0.74, 620);

    // Phase 1: 1:1 dark logo badge -> fades logo out -> expands lime plate
    if (sy < flyStart) {
      plateMode = 'active';
      const rawOpen = clamp((sy - openStart) / Math.max(1, openEnd - openStart));
      const visA = clamp((sy - (openStart - vh * 0.16)) / Math.max(1, vh * 0.16));

      let w, h, rad, textVis, logoVis;
      if (rawOpen < 0.22) {
        const pBadge = easeOutCubic(rawOpen / 0.22);
        w = h = lerp(84, 96, pBadge);
        rad = lerp(22, 24, pBadge);
        logoVis = clamp(1 - (rawOpen - 0.04) / 0.18);
        textVis = 0;
      } else {
        const eExpand = easeInOutQuart(clamp((rawOpen - 0.18) / 0.82));
        w = lerp(96, maxW, eExpand);
        h = lerp(96, maxH, eExpand);
        rad = lerp(24, 28, eExpand);
        logoVis = 0;
        textVis = clamp((eExpand - 0.30) / 0.48);
      }

      const cx = vw * 0.5;
      const cy = vh * 0.5;

      plate.style.width = `${w.toFixed(1)}px`;
      plate.style.height = `${h.toFixed(1)}px`;
      plate.style.borderRadius = `${rad.toFixed(1)}px`;
      plate.style.transform = `translate3d(${(cx - w * 0.5).toFixed(1)}px, ${(cy - h * 0.5).toFixed(1)}px, 0)`;
      plate.style.opacity = visA.toFixed(3);
      plate.classList.toggle('open', textVis > 0.45);

      plateIn.style.opacity = textVis.toFixed(3);
      plateIn.style.transform = `translate3d(0, ${((1 - textVis) * 18).toFixed(1)}px, 0)`;

      plateLogo.style.opacity = logoVis.toFixed(3);

      if (hcore) hcore.classList.add('dock-wait');
      plateDocked = false;
      return;
    }

    // Phase 3: Two-stage collapse to 72x72 dark Flowik badge -> glide precisely into #hcore
    const fly = clamp((sy - flyStart) / Math.max(1, flyEnd - flyStart));
    if (fly >= 0.985) {
      if (plateMode !== 'docked') {
        plateMode = 'docked';
        plate.style.opacity = '0';
        plate.classList.remove('open');
        if (hcore) {
          hcore.classList.remove('dock-wait');
          if (!plateDocked) {
            plateDocked = true;
            flashClass(hcore, 'kick', 420);
            burstHubWires();
          }
        }
      }
      return;
    }

    plateMode = 'active';
    plateDocked = false;
    if (hcore) hcore.classList.add('dock-wait');

    const tx = plateMetrics.hcoreX;
    const ty = plateMetrics.hcoreY - sy;

    let w, h, rad, cx, cy;
    if (fly <= 0.52) {
      const pCollapse = easeInOutQuart(clamp(fly / 0.52));
      w = lerp(maxW, 72, pCollapse);
      h = lerp(maxH, 72, pCollapse);
      rad = lerp(28, 18, pCollapse);
      cx = vw * 0.5;
      cy = lerp(vh * 0.50, Math.min(vh * 0.54, vh - 60), pCollapse);
    } else {
      const pGlide = easeInOutQuart(clamp((fly - 0.52) / 0.48));
      w = h = lerp(72, side, pGlide);
      rad = lerp(18, side * 0.25, pGlide);
      const startY = Math.min(vh * 0.54, vh - 60);
      const arcX = Math.sin(pGlide * Math.PI) * -22;
      cx = lerp(vw * 0.5, tx, pGlide) + arcX;
      cy = lerp(startY, ty, pGlide);
    }

    plate.style.width = `${w.toFixed(1)}px`;
    plate.style.height = `${h.toFixed(1)}px`;
    plate.style.borderRadius = `${rad.toFixed(1)}px`;
    plate.style.transform = `translate3d(${(cx - w * 0.5).toFixed(1)}px, ${(cy - h * 0.5).toFixed(1)}px, 0)`;
    plate.style.opacity = '1';
    plate.classList.toggle('open', fly < 0.16);

    const textVis = clamp(1 - fly / 0.20);
    plateIn.style.opacity = textVis.toFixed(3);
    plateIn.style.transform = `translate3d(0, ${((1 - textVis) * -14).toFixed(1)}px, 0)`;

    const logoVis = clamp((fly - 0.45) / 0.13);
    plateLogo.style.opacity = logoVis.toFixed(3);
  }

  /* =========================================================
     13. PRICING SLIDER (Log scale + squash/stretch thumb)
     ========================================================= */
  const range = $('#range');
  const fill = $('#fill');
  const thumb = $('#thumb');
  const tickNow = $('#tickNow');
  const planName = $('#planName');
  const ePrice = $('#ePrice');
  const eRuns = $('#eRuns');
  const planCards = $$('.plan');

  let curTier = '';
  let sliderTargetPct = 50;
  let sliderCurPct = 50;
  let sliderVel = 0;
  let sliderAnimId = null;

  function applySliderUI(val) {
    const v = clamp(val / 1000);
    const runs = Math.round(3000 * Math.pow(100, v));
    sliderTargetPct = v * 100;

    let tier = 'team';
    const incWord = tr('pr.runsInc', 'runs included');
    let info = { name: 'Team', price: '$89', inc: `30,000 ${incWord}` };
    if (runs <= 7500) {
      tier = 'starter';
      info = { name: 'Starter', price: '$29', inc: `3,000 ${incWord}` };
    } else if (runs > 90000) {
      tier = 'scale';
      info = { name: 'Scale', price: '$290', inc: `300,000 ${incWord}` };
    }

    if (fill) fill.style.width = `${(v * 100).toFixed(2)}%`;
    if (tickNow) tickNow.textContent = runs.toLocaleString('en-US');
    if (planName) planName.textContent = info.name;
    if (eRuns) eRuns.textContent = info.inc;

    if (ePrice) {
      ePrice.textContent = info.price;
      if (curTier && curTier !== tier) flashClass(ePrice, 'bump', 460);
    }
    curTier = tier;
    planCards.forEach(c => c.classList.toggle('match', c.dataset.plan === tier));
  }

  function tickThumb() {
    if (!thumb) return;
    const prev = sliderCurPct;
    sliderCurPct += (sliderTargetPct - sliderCurPct) * 0.28;
    const v = sliderCurPct - prev;
    sliderVel = lerp(sliderVel, Math.abs(v), 0.35);
    const stretch = clamp(sliderVel * 0.08, 0, 0.38);
    thumb.style.left = `${sliderCurPct.toFixed(2)}%`;
    thumb.style.transform = `scale(${(1 + stretch).toFixed(3)}, ${(1 - stretch * 0.45).toFixed(3)})`;
  }

  if (range) {
    range.addEventListener('input', () => applySliderUI(Number(range.value)));
    applySliderUI(Number(range.value));
  }

  const tierTargets = { starter: 0, team: 500, scale: 1000 };
  planCards.forEach(card => {
    card.addEventListener('click', e => {
      if (e.target.closest('a')) return;
      if (!range) return;
      const target = tierTargets[card.dataset.plan] ?? 500;
      const start = Number(range.value);
      const t0 = performance.now();
      cancelAnimationFrame(sliderAnimId);
      const step = now => {
        const p = clamp((now - t0) / 520);
        const val = Math.round(lerp(start, target, easeOutExpo(p)));
        range.value = String(val);
        applySliderUI(val);
        if (p < 1) sliderAnimId = requestAnimationFrame(step);
      };
      sliderAnimId = requestAnimationFrame(step);
    });
  });

  /* =========================================================
     14. FORM & MOBILE NAV
     ========================================================= */
  const form = $('#form');
  const okEl = $('#ok');
  if (form && okEl) {
    form.addEventListener('submit', e => {
      e.preventDefault();
      okEl.textContent = tr('cta.ok', '✓ received — our team will reply within 24h.');
      form.reset();
    });
  }

  // Dedicated Free Diagnosis Form (diagnosis.html)
  const diagForm = $('#diagForm');
  const diagOk = $('#diagOk');
  const diagUserName = $('#diagUserName');
  if (diagForm && diagOk) {
    const qs = new URLSearchParams(location.search);
    const qEmail = qs.get('email');
    const qSvc = qs.get('service');
    const allowedSvcs = ['auto', 'web', 'cons', 'crm', 'other'];
    const emailInp = $('#diagEmail');
    if (qEmail && emailInp) emailInp.value = qEmail.trim().slice(0, 254);
    if (qSvc && allowedSvcs.includes(qSvc)) {
      diagForm.querySelectorAll('input[name="service"]').forEach(box => {
        if (box.value === qSvc) box.checked = true;
      });
    }
    diagForm.addEventListener('submit', e => {
      e.preventDefault();
      if (diagForm.dataset.submitted === '1') return;
      diagForm.dataset.submitted = '1';
      const nameInp = $('#diagName');
      const rawName = (nameInp && nameInp.value ? nameInp.value.trim().slice(0, 120) : '');
      const firstName = rawName.split(/\s+/)[0] || '';
      if (diagUserName) diagUserName.textContent = firstName ? `, ${firstName}` : '';
      diagForm.style.display = 'none';
      diagOk.classList.add('show');
    });
  }

  /* =========================================================
     14b. SUBPAGE WIDGETS (ROI Calculator & AI Web Concierge)
     ========================================================= */
  const roiTeam = $('#roiTeam');
  const roiHours = $('#roiHours');
  const roiTeamVal = $('#roiTeamVal');
  const roiHoursVal = $('#roiHoursVal');
  const roiSaved = $('#roiSaved');
  const roiAnnual = $('#roiAnnual');

  function updateROI() {
    if (!roiTeam || !roiHours || !roiSaved || !roiAnnual) return;
    const people = Number(roiTeam.value) || 8;
    const hrs = Number(roiHours.value) || 6;
    if (roiTeamVal) roiTeamVal.textContent = String(people);
    if (roiHoursVal) roiHoursVal.textContent = `${hrs}h`;
    const savedMo = Math.round(people * hrs * 4.2 * 0.72);
    const annualUsd = Math.round(savedMo * 12 * 38);
    roiSaved.textContent = `${savedMo.toLocaleString('en-US')}h`;
    roiAnnual.textContent = `$${annualUsd.toLocaleString('en-US')}`;
  }
  if (roiTeam && roiHours) {
    roiTeam.addEventListener('input', updateROI);
    roiHours.addEventListener('input', updateROI);
    updateROI();
  }

  const aiChat = $('#aiChatDemo');
  if (aiChat) {
    const msgs = $('.ai-msgs', aiChat);
    $$('.ai-chips button', aiChat).forEach(btn => {
      btn.addEventListener('click', () => {
        if (!msgs) return;
        const qKey = btn.getAttribute('data-q');
        const aKey = btn.getAttribute('data-a');
        const u = document.createElement('div');
        u.className = 'ai-b usr';
        u.textContent = qKey ? tr(qKey, btn.textContent) : btn.textContent;
        msgs.appendChild(u);
        msgs.scrollTop = msgs.scrollHeight;
        setTimeout(() => {
          const b = document.createElement('div');
          b.className = 'ai-b bot';
          b.textContent = aKey ? tr(aKey, '') : '';
          msgs.appendChild(b);
          msgs.scrollTop = msgs.scrollHeight;
        }, 360);
      });
    });
  }

  /* =========================================================
     14c. LIVE LANGUAGE SWITCH RE-SYNC (flowik:lang)
     ========================================================= */
  window.addEventListener('flowik:lang', () => {
    splitTextNodes();
    $$('[data-type]').forEach(el => {
      if (el.dataset.full && el.dataset.typed) el.textContent = el.dataset.full;
    });
    const daysArr = tr('js.days', null);
    if (Array.isArray(daysArr)) {
      $$('.hm-days span').forEach((sp, i) => { if (daysArr[i]) sp.textContent = daysArr[i]; });
      $$('#isoSvg text').forEach((tx, i) => { if (daysArr[i]) tx.textContent = daysArr[i]; });
    }
    resetRuns();
    if (slackStarted) startSlackLoop();
    if (range) applySliderUI(Number(range.value));
    updateROI();
    setTimeout(measurePlate, 60);
  });

  const nav = $('#nav');
  const burger = $('.burger');
  if (nav && burger) {
    burger.addEventListener('click', () => {
      const open = nav.classList.toggle('open');
      burger.setAttribute('aria-expanded', String(open));
    });
    $$('.links a', nav).forEach(a => {
      a.addEventListener('click', () => {
        nav.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  /* =========================================================
     16. MASTER rAF LOOP (Tilt, Runner, Waves, Plate,
         Slider Thumb, SVG Comets)
     ========================================================= */
  let masterRafId = 0;

  function frame(now) {
    masterRafId = 0;
    if (document.hidden) return;
    const T = now / 1000;
    const curScroll = window.scrollY;

    // Hero spring 3D tilt (only when visible and still moving)
    if (tilt && vis.hero) {
      const scrollPitch = clamp(curScroll / (innerHeight || 1), 0, 1) * 6;
      const settled = Math.abs(tiltState.cx.v) < 0.002 &&
        Math.abs(tiltState.cy.v) < 0.002 &&
        Math.abs(tiltState.tx - tiltState.cx.x) < 0.02 &&
        Math.abs(tiltState.ty + scrollPitch - tiltState.cy.x) < 0.02 &&
        curScroll === lastTiltScroll;
      if (!settled) {
        lastTiltScroll = curScroll;
        const rx = springStep(tiltState.cy, tiltState.ty + scrollPitch, 0.18, 0.74);
        const ry = springStep(tiltState.cx, tiltState.tx, 0.18, 0.74);
        const lift = Math.min(curScroll, innerHeight) * -0.07;
        tilt.style.transform = `translate3d(0,${lift.toFixed(1)}px,0) rotateY(${ry.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg)`;
      }
    }

    // Runner, waves, plate, slider thumb, comets
    tickRunner(now);
    updateWaves(now, T);
    updatePlate(curScroll);
    if (thumb && (Math.abs(sliderTargetPct - sliderCurPct) > 0.02 || sliderVel > 0.01)) {
      tickThumb();
    }
    tickComets(now);

    masterRafId = requestAnimationFrame(frame);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (masterRafId) {
        cancelAnimationFrame(masterRafId);
        masterRafId = 0;
      }
    } else if (!masterRafId) {
      masterRafId = requestAnimationFrame(frame);
    }
  });

  /* =========================================================
     17. CINEMA SCROLL PROGRESS, NAV FROST & CARD SPECULAR SHEEN
     ========================================================= */
  const scrollProg = document.createElement('div');
  scrollProg.className = 'scroll-prog';
  scrollProg.setAttribute('aria-hidden', 'true');
  document.body.appendChild(scrollProg);

  let scrollTick = false;
  function updateScrollChrome() {
    scrollTick = false;
    const y = window.scrollY || 0;
    document.body.classList.toggle('scrolled', y > 18);
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollProg.style.transform = `scaleX(${clamp(y / max, 0, 1).toFixed(4)})`;
  }
  window.addEventListener('scroll', () => {
    if (!scrollTick) {
      scrollTick = true;
      requestAnimationFrame(updateScrollChrome);
    }
  }, { passive: true });
  updateScrollChrome();

  if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let activeCard = null;
    document.addEventListener('pointermove', e => {
      const card = e.target && e.target.closest ? e.target.closest('.card:not(.lime-card)') : null;
      if (!card) { activeCard = null; return; }
      activeCard = card;
      const r = activeCard.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        const mx = (((e.clientX - r.left) / r.width) * 100).toFixed(1);
        const my = (((e.clientY - r.top) / r.height) * 100).toFixed(1);
        activeCard.style.setProperty('--mx', `${mx}%`);
        activeCard.style.setProperty('--my', `${my}%`);
      }
    }, { passive: true });
  }

  /* =========================================================
     18. FLOATING AI ASSISTANT WIDGET WITH MASCOT (All Pages)
     ========================================================= */
  function initAiWidget() {
    if (document.getElementById('aiFab')) return;

    const wrap = document.createElement('div');
    wrap.className = 'ai-fab-wrap';
    wrap.innerHTML =
      `<span class="ai-fab-tip" id="aiFabTip"></span>` +
      `<button type="button" class="ai-fab" id="aiFab" aria-expanded="false" aria-controls="aiPop">` +
      `<span class="ai-fab-dot" aria-hidden="true"></span>` +
      `<span class="ai-mascot-frame"><img class="ai-mascot-img" src="mascote-flowik.png?v=13" alt="Flowik AI" width="58" height="58" decoding="async"></span>` +
      `<svg class="ai-ic-close" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>` +
      `</button>`;

    const pop = document.createElement('aside');
    pop.className = 'ai-pop';
    pop.id = 'aiPop';
    pop.setAttribute('aria-label', 'Flowik AI Assistant');
    pop.innerHTML =
      `<div class="ai-pop-head">` +
      `<div class="ai-pop-id">` +
      `<span class="ai-pop-orb" aria-hidden="true"><img src="mascote-flowik.png?v=13" alt="Flowik AI" width="38" height="38" decoding="async"></span>` +
      `<div><b id="aiTitle"></b><small><i></i><span id="aiStatus"></span></small></div>` +
      `</div>` +
      `<button type="button" class="ai-pop-x" id="aiClose" aria-label="Close">` +
      `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>` +
      `</button>` +
      `</div>` +
      `<div class="ai-pop-feed" id="aiFeed"></div>` +
      `<div class="ai-pop-chips" id="aiChips"></div>` +
      `<form class="ai-pop-form" id="aiForm" autocomplete="off">` +
      `<input type="text" id="aiInput" maxlength="260">` +
      `<button type="submit" class="ai-pop-send" aria-label="Send">` +
      `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/></svg>` +
      `</button>` +
      `</form>`;

    document.body.appendChild(wrap);
    document.body.appendChild(pop);

    const fab = document.getElementById('aiFab');
    const closeBtn = document.getElementById('aiClose');
    const feed = document.getElementById('aiFeed');
    const chips = document.getElementById('aiChips');
    const formEl = document.getElementById('aiForm');
    const inputEl = document.getElementById('aiInput');
    const tipEl = document.getElementById('aiFabTip');
    const titleEl = document.getElementById('aiTitle');
    const statusEl = document.getElementById('aiStatus');
    let initialized = false;
    let leadStep = 0; // 0 = idle, 1 = name, 2 = contact, 3 = goal
    const leadData = { name: '', contact: '', goal: '' };

    function addMsg(role, text, actions = null) {
      const div = document.createElement('div');
      div.className = `ai-pop-msg ${role}`;
      div.textContent = text;
      if (Array.isArray(actions) && actions.length) {
        const box = document.createElement('div');
        box.className = 'ai-pop-actions';
        actions.forEach(a => {
          const link = document.createElement('a');
          link.href = a.href;
          link.textContent = a.label;
          if (a.ext) {
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
          }
          if (a.sec) link.className = 'sec';
          box.appendChild(link);
        });
        div.appendChild(box);
      }
      feed.appendChild(div);
      feed.scrollTop = feed.scrollHeight;
    }

    function replyWithTyping(text, actions = null, delay = 360) {
      const ty = document.createElement('div');
      ty.className = 'ai-pop-typing';
      ty.innerHTML = '<i></i><i></i><i></i>';
      feed.appendChild(ty);
      feed.scrollTop = feed.scrollHeight;
      setTimeout(() => {
        ty.remove();
        addMsg('bot', text, actions);
      }, delay);
    }

    function startLeadFlow() {
      leadStep = 1;
      leadData.name = '';
      leadData.contact = '';
      leadData.goal = '';
      inputEl.placeholder = tr('aiw.leadPhName', 'Digite seu nome...');
      replyWithTyping(tr('aiw.leadAskName', 'Vamos agendar seu diagnóstico gratuito! Qual é o seu nome?'));
    }

    function diagActions() {
      return [
        { label: tr('aiw.cta', 'Agendar diagnóstico grátis →'), href: 'diagnosis.html' }
      ];
    }

    function crmActions() {
      return [
        { label: tr('aiw.ctaCrm', 'Conhecer Flowik CRM →'), href: 'https://flowik.online/?landing=1', ext: true },
        { label: tr('aiw.cta', 'Agendar diagnóstico grátis →'), href: 'diagnosis.html', sec: true }
      ];
    }

    function handleLeadInput(val) {
      if (leadStep === 1) {
        leadData.name = val.slice(0, 100);
        leadStep = 2;
        inputEl.placeholder = tr('aiw.leadPhContact', 'WhatsApp ou e-mail');
        replyWithTyping(tr('aiw.leadAskContact', 'Prazer, {name}! Qual é o seu melhor WhatsApp ou e-mail?').replace('{name}', leadData.name));
        return;
      }
      if (leadStep === 2) {
        leadData.contact = val.slice(0, 160);
        leadStep = 3;
        inputEl.placeholder = tr('aiw.leadPhGoal', 'Ex.: Automação n8n, site ou Flowik CRM');
        replyWithTyping(tr('aiw.leadAskGoal', 'Anotado! O que você gostaria de automatizar ou explorar?'));
        return;
      }
      if (leadStep === 3) {
        leadData.goal = val.slice(0, 260);
        leadStep = 0;
        inputEl.placeholder = tr('aiw.ph', 'Pergunte sobre automação, CRM ou IA...');
        const isEmail = leadData.contact.includes('@');
        const payload = {
          lead_nome: leadData.name,
          lead_email: isEmail ? leadData.contact : '',
          lead_telefone: isEmail ? '' : leadData.contact,
          lead_mensagem: leadData.goal,
          lead_origem: 'ai_assistant'
        };
        const sender = window.FlowikCRM && typeof window.FlowikCRM.trackLead === 'function'
          ? window.FlowikCRM.trackLead(payload)
          : Promise.resolve({ ok: false });
        const ty = document.createElement('div');
        ty.className = 'ai-pop-typing';
        ty.innerHTML = '<i></i><i></i><i></i>';
        feed.appendChild(ty);
        feed.scrollTop = feed.scrollHeight;
        Promise.resolve(sender).then(res => {
          ty.remove();
          if (res && res.ok) {
            addMsg('bot', tr('aiw.leadDone', 'Recebido, {name}!').replace('{name}', leadData.name), crmActions());
          } else {
            addMsg('bot', tr('aiw.leadErr', 'Finalize no formulário abaixo ou escreva para contact@flowik.com.br.'), diagActions());
          }
        });
      }
    }

    function renderLabels() {
      tipEl.textContent = tr('aiw.tip', 'Falar com Flowik AI');
      fab.setAttribute('aria-label', tr('aiw.tip', 'Falar com Flowik AI'));
      titleEl.textContent = tr('aiw.title', 'Flowik AI');
      statusEl.textContent = tr('aiw.status', 'online agora');
      if (leadStep === 0) inputEl.placeholder = tr('aiw.ph', 'Pergunte sobre automação, CRM ou IA...');
      chips.innerHTML = '';
      [
        { key: 'aiw.q1', run: () => replyWithTyping(tr('aiw.aCrm', ''), crmActions()) },
        { key: 'aiw.q2', run: () => replyWithTyping(tr('aiw.a1', ''), diagActions()) },
        { key: 'aiw.q3', run: () => replyWithTyping(tr('aiw.a2', ''), diagActions()) },
        { key: 'aiw.q4', run: () => startLeadFlow() }
      ].forEach(item => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = tr(item.key, item.key);
        b.addEventListener('click', () => {
          leadStep = 0;
          addMsg('usr', b.textContent);
          item.run();
        });
        chips.appendChild(b);
      });
      if (!initialized) {
        initialized = true;
        addMsg('bot', tr('aiw.hello', 'Olá! Sou o assistente de IA da Flowik.'));
      }
    }

    function setOpen(next) {
      pop.classList.toggle('open', next);
      fab.classList.toggle('open', next);
      fab.setAttribute('aria-expanded', String(next));
      wrap.classList.remove('pulse');
      if (next) setTimeout(() => inputEl.focus(), 180);
    }

    function answerFor(q) {
      const s = q.toLowerCase();
      if (/crm|saas|meta|calendar|agenda|p[oó]s[- ]?atendimento|funil|pipeline|flowik\.online|audio|áudio|voz/.test(s)) {
        return { text: tr('aiw.aCrm', ''), actions: crmActions() };
      }
      if (/n8n|auto|fluxo|workflow|whatsapp|api|integra/.test(s)) {
        return { text: tr('aiw.a1', ''), actions: diagActions() };
      }
      if (/site|web|landing|p[aá]gina|pagina/.test(s)) {
        return { text: tr('aiw.a2', ''), actions: diagActions() };
      }
      if (/pre[cç]o|valor|or[cç]amento|quanto|custa|price|cost|quote|presupuesto/.test(s)) {
        return { text: tr('aiw.a3', ''), actions: diagActions() };
      }
      if (/agendar|marcar|quero|book|schedule|demo|reuni[aã]o|diag/.test(s)) {
        return { lead: true };
      }
      if (/contato|email|e-mail|falar|equipe|instagram|linkedin|contact|team|hablar/.test(s)) {
        return { text: tr('aiw.a4', ''), actions: diagActions() };
      }
      return { text: tr('aiw.fallback', ''), actions: crmActions() };
    }

    fab.addEventListener('click', () => setOpen(!pop.classList.contains('open')));
    closeBtn.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && pop.classList.contains('open')) setOpen(false);
    });

    formEl.addEventListener('submit', e => {
      e.preventDefault();
      const val = (inputEl.value || '').trim();
      if (!val) return;
      inputEl.value = '';
      addMsg('usr', val);
      if (leadStep > 0) {
        handleLeadInput(val);
        return;
      }
      const res = answerFor(val);
      if (res.lead) startLeadFlow();
      else replyWithTyping(res.text, res.actions);
    });

    renderLabels();
    window.addEventListener('flowik:lang', renderLabels);

    setTimeout(() => {
      if (!pop.classList.contains('open')) {
        wrap.classList.add('pulse');
        setTimeout(() => wrap.classList.remove('pulse'), 4800);
      }
    }, 1800);
  }

  initAiWidget();
  masterRafId = requestAnimationFrame(frame);
})();
