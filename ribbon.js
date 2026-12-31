/* =====================================================================
   FLOWIK AUTOMATION — RAZOR-SHARP 3D HELICAL LIGHT STREAM
   - Native HiDPI crisp filaments (up to 1.5x / 2200px, N=110 smooth spline)
   - Tight, subtle bilinear halo (0.20x -> 0.10x, zero blocky 0.03x smudge)
   - Crisp fiber-optic bundle stays refined and legible in EVERY section
   - Zero ctx.filter blur stalls; zero layout reads inside rAF loop
   ===================================================================== */
(() => {
  'use strict';
  const cv = document.getElementById('flow');
  if (!cv) return;
  const ctx = cv.getContext('2d');

  // Offscreen optical pipeline canvases (3 total, zero ctx.filter)
  const sharp = document.createElement('canvas');
  const sctx = sharp.getContext('2d');
  const nebulaA = document.createElement('canvas');
  const nactx = nebulaA.getContext('2d');
  const nebulaB = document.createElement('canvas');
  const nbctx = nebulaB.getContext('2d');

  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = t => t * t * (3 - 2 * t);

  let VW = 0, VH = 0, DPR = 1, W = 0, H = 0, MOB = false;
  let DOC_H = 1;

  function resize() {
    if (innerWidth < 1 || innerHeight < 1) return;
    if (VW && innerWidth === VW && Math.abs(innerHeight - VH) < 2) return;
    DPR = Math.min(window.devicePixelRatio || 1, 1.5, 2200 / Math.max(1, innerWidth));
    VW = innerWidth;
    VH = innerHeight;
    MOB = VW < 900;
    W = cv.width = Math.max(1, Math.round(VW * DPR));
    H = cv.height = Math.max(1, Math.round(VH * DPR));

    sharp.width = W;
    sharp.height = H;

    nebulaA.width = Math.max(1, Math.round(W * 0.20));
    nebulaA.height = Math.max(1, Math.round(H * 0.20));
    nebulaB.width = Math.max(1, Math.round(W * 0.10));
    nebulaB.height = Math.max(1, Math.round(H * 0.10));

    nbctx.imageSmoothingEnabled = true;
    nbctx.imageSmoothingQuality = 'high';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    buildKeys();
    if (REDUCED) scheduleStaticFrame();
  }

  /* ---------- deterministic PRNG ---------- */
  let seed = 2026;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  /* ---------- page-space spine keyframes ---------- */
  let K = [];
  let M = [];
  let SECTIONS = [];
  let SEC_BOUNDS = [];
  const docTop = el => el.getBoundingClientRect().top + scrollY;
  const q = s => document.querySelector(s);

  function buildKeys() {
    const vh = VH;
    DOC_H = Math.max(vh * 1.4, document.documentElement.scrollHeight);
    const k = (Y, x, w, g = 1) => ({ Y, x, w, g });
    const m = MOB;
    const isHome = !!q('#plateWrap');

    if (isHome) {
      const el = {
        hero: q('.hero'),
        prod: q('#product'),
        future: q('#ai-future'),
        pillars: q('#services-pillars'),
        how: q('#how'),
        plate: q('#plateWrap'),
        rel: q('.reliab'),
        tue: q('.tuesday'),
        num: q('#customers'),
        cta: q('#cta'),
        foot: q('.foot')
      };
      const T = n => (el[n] ? docTop(el[n]) : 0);
      const Hh = n => (el[n] ? el[n].offsetHeight : vh);

      K = [
        k(-1.20 * vh, m ? 0.62 : 0.60, 0.036, 1.00),
        k(-0.10 * vh, m ? 0.56 : 0.56, 0.034, 1.25),
        k(0.44 * vh, m ? 0.42 : 0.43, 0.026, 1.75),
        k(1.00 * vh, m ? 0.70 : 0.66, 0.082, 1.30),
        k(T('prod') + Hh('prod') * 0.55, m ? 0.78 : 0.76, 0.088, 1.28),
        k(T('future') + Hh('future') * 0.48, m ? 0.28 : 0.28, 0.105, 1.22),
        k(T('pillars') + Hh('pillars') * 0.5, m ? 0.60 : 0.62, 0.102, 1.15),
        k(T('how') + 0.36 * vh, m ? 0.24 : 0.22, 0.112, 1.28),
        k(T('how') + Hh('how') * 0.80, m ? 0.38 : 0.40, 0.118, 1.25),
        k(T('plate') + Hh('plate') * 0.50, 0.54, 0.105, 1.05),
        k(T('rel') + 0.35 * vh, m ? 0.78 : 0.82, 0.115, 1.25),
        k(T('tue') + Hh('tue') * 0.35, m ? 0.74 : 0.78, 0.118, 1.26),
        k(T('tue') + Hh('tue') * 0.90, m ? 0.46 : 0.44, 0.120, 1.24),
        k(T('num') + Hh('num') * 0.38, m ? 0.22 : 0.20, 0.110, 1.28),
        k(T('num') + Hh('num') * 0.94, m ? 0.76 : 0.78, 0.080, 1.38),
        k(T('cta') + Hh('cta') * 0.55, m ? 0.56 : 0.56, 0.076, 1.22),
        k(DOC_H + 1.20 * vh, 0.44, 0.078, 0.82)
      ].sort((a, b) => a.Y - b.Y);

      SECTIONS = [];
      const f = (nName, focus) => el[nName] && SECTIONS.push({ el: el[nName], focus });
      f('hero', 0);
      f('prod', 0);
      f('future', 1);
      f('pillars', 1);
      f('how', 1);
      f('plate', 0.85);
      f('rel', 1);
      f('tue', 1);
      f('num', 0.92);
      f('cta', 0);
      f('foot', 0.22);
    } else {
      K = [k(-1.20 * vh, m ? 0.60 : 0.58, 0.055, 1.00)];
      const step = 0.68 * vh;
      let y = 0.25 * vh;
      let idx = 0;
      const targets = m ? [0.68, 0.32] : [0.68, 0.28, 0.64, 0.34];
      while (y < DOC_H + 0.6 * vh) {
        const x = targets[idx % targets.length];
        const isTop = idx === 0;
        K.push(k(y, x, isTop ? 0.068 : 0.095, isTop ? 1.38 : 1.18));
        y += step;
        idx++;
      }
      K.push(k(DOC_H + 1.20 * vh, 0.48, 0.080, 0.78));

      SECTIONS = [];
      document.querySelectorAll('[data-ribbon]').forEach(sec => {
        const mode = sec.getAttribute('data-ribbon');
        const focus = mode === 'aurora' ? 1 : (mode === 'soft' ? 0.7 : 0);
        SECTIONS.push({ el: sec, focus });
      });
    }

    SEC_BOUNDS = SECTIONS.map(s => {
      const r = s.el.getBoundingClientRect();
      return { top: r.top + scrollY, bottom: r.bottom + scrollY, focus: s.focus };
    });

    const n = K.length;
    const d = new Array(n - 1);
    const h = new Array(n - 1);
    for (let i = 0; i < n - 1; i++) {
      h[i] = Math.max(1, K[i + 1].Y - K[i].Y);
      d[i] = (K[i + 1].x - K[i].x) / h[i];
    }
    M = new Array(n).fill(0);
    M[0] = d[0];
    M[n - 1] = d[n - 2];
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) {
        M[i] = 0;
      } else {
        const w1 = 2 * h[i] + h[i - 1];
        const w2 = h[i] + 2 * h[i - 1];
        M[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
      }
    }
    for (let i = 0; i < n; i++) M[i] *= 0.88;
  }

  function at(Y) {
    if (!K.length) return { x: 0.5, w: 0.09, g: 1 };
    const n = K.length - 1;
    if (Y <= K[0].Y) return K[0];
    if (Y >= K[n].Y) return K[n];
    let i = 0;
    while (i < n - 1 && K[i + 1].Y < Y) i++;
    const a = K[i], b = K[i + 1];
    const span = b.Y - a.Y || 1;
    const t = (Y - a.Y) / span;
    const t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const x = h00 * a.x + h10 * span * M[i] + h01 * b.x + h11 * span * M[i + 1];
    const s = smooth(t);
    return { x, w: lerp(a.w, b.w, s), g: lerp(a.g, b.g, s) };
  }

  function focusAtDocY(docY) {
    let f = 0.2, best = 1e9;
    const edgeSpan = VH * 0.34;
    for (let i = 0; i < SEC_BOUNDS.length; i++) {
      const o = SEC_BOUNDS[i];
      if (docY >= o.top && docY <= o.bottom) {
        const edge = Math.min(docY - o.top, o.bottom - docY);
        const m = smooth(clamp(edge / edgeSpan));
        let nb = o.focus;
        for (let j = 0; j < SEC_BOUNDS.length; j++) {
          const p = SEC_BOUNDS[j];
          if (p === o) continue;
          if (Math.abs(p.bottom - o.top) < 14 && docY - o.top < o.bottom - docY) nb = p.focus;
          if (Math.abs(p.top - o.bottom) < 14 && docY - o.top >= o.bottom - docY) nb = p.focus;
        }
        return lerp((o.focus + nb) * 0.5, o.focus, m);
      }
      const d = docY < o.top ? o.top - docY : docY - o.bottom;
      if (d < best) { best = d; f = o.focus; }
    }
    return f;
  }

  /* ---------- 4 razor-sharp cohesive helical ribbon sheets ---------- */
  const SHEETS = [
    { // Sheet 0: Crisp electric blue core
      id: 0,
      countD: 7, countM: 4,
      helicalFreq: 0.0020, helicalSpeed: 0.34, helicalPhase: 0.0,
      helicalAmp: 0.10,
      fanSpread: 0.36,
      lw: [0.65, 1.35],
      alpha: 0.56,
      pal: [[56, 165, 255], [104, 212, 255]],
      crestCol: [216, 244, 255]
    },
    { // Sheet 1: Crisp bright cyan vein
      id: 1,
      countD: 5, countM: 3,
      helicalFreq: 0.0020, helicalSpeed: 0.34, helicalPhase: 1.15,
      helicalAmp: 0.14,
      fanSpread: 0.34,
      lw: [0.60, 1.25],
      alpha: 0.54,
      pal: [[0, 210, 255], [96, 238, 255]],
      crestCol: [224, 250, 255]
    },
    { // Sheet 2: Royal blue companion braid
      id: 2,
      countD: 5, countM: 3,
      helicalFreq: 0.0018, helicalSpeed: 0.28, helicalPhase: -1.35,
      helicalAmp: 0.16,
      fanSpread: 0.44,
      lw: [0.55, 1.15],
      alpha: 0.44,
      pal: [[34, 112, 245], [76, 178, 255]],
      crestCol: [200, 234, 255]
    },
    { // Sheet 3: Fine outer & beaded filaments
      id: 3,
      countD: 4, countM: 2,
      helicalFreq: 0.0015, helicalSpeed: 0.23, helicalPhase: 2.20,
      helicalAmp: 0.18,
      fanSpread: 0.54,
      lw: [0.50, 0.90],
      alpha: 0.38,
      pal: [[88, 196, 255], [148, 224, 255]],
      crestCol: [232, 248, 255]
    }
  ];

  const STRANDS = [];
  const isMobInit = innerWidth < 900;
  SHEETS.forEach(sh => {
    const cnt = isMobInit ? sh.countM : sh.countD;
    for (let j = 0; j < cnt; j++) {
      const u = cnt > 1 ? (j / (cnt - 1)) * 2 - 1 : 0;
      const mixT = rnd();
      const rgb = [
        Math.round(lerp(sh.pal[0][0], sh.pal[1][0], mixT)),
        Math.round(lerp(sh.pal[0][1], sh.pal[1][1], mixT)),
        Math.round(lerp(sh.pal[0][2], sh.pal[1][2], mixT))
      ];
      const isBeaded = sh.id === 3 && j % 2 === 1;
      STRANDS.push({
        shId: sh.id,
        u,
        baseOffset: u * sh.fanSpread + (rnd() - 0.5) * 0.08,
        waveFreq: 0.0016 + rnd() * 0.0014,
        wavePhase: rnd() * Math.PI * 2,
        waveSpeed: 0.22 + rnd() * 0.24,
        waveAmp: sh.id === 3 ? (2.2 + rnd() * 5.0) : (1.5 + rnd() * 3.8),
        lw: lerp(sh.lw[0], sh.lw[1], 1 - Math.abs(u) * 0.65),
        alpha: sh.alpha * (0.72 + (1 - Math.abs(u)) * 0.44),
        rgb,
        crestCol: sh.crestCol,
        beaded: isBeaded,
        pulseFreq: 0.0018 + rnd() * 0.0014,
        pulseSpeed: 0.85 + rnd() * 0.80,
        pulsePhase: rnd() * Math.PI * 2
      });
    }
  });

  /* ---------- sprites (spark, matte bokeh, subtle hero caustic) ---------- */
  function makeSparkSprite(r, g, b) {
    const sz = 40;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const x = c.getContext('2d');
    const h = sz * 0.5;
    const gr = x.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0.00, 'rgba(255,255,255,1)');
    gr.addColorStop(0.14, `rgba(${Math.min(255, r + 40)},${Math.min(255, g + 40)},${Math.min(255, b + 40)},.95)`);
    gr.addColorStop(0.35, `rgba(${r},${g},${b},.36)`);
    gr.addColorStop(1.00, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr;
    x.fillRect(0, 0, sz, sz);
    return c;
  }

  function makeMatteBokehSprite(r, g, b) {
    const sz = 48;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const x = c.getContext('2d');
    const h = sz * 0.5;
    const gr = x.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0.00, `rgba(${r},${g},${b},.36)`);
    gr.addColorStop(0.76, `rgba(${r},${g},${b},.26)`);
    gr.addColorStop(0.90, `rgba(${Math.min(255, r + 24)},${Math.min(255, g + 24)},${Math.min(255, b + 24)},.32)`);
    gr.addColorStop(1.00, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr;
    x.fillRect(0, 0, sz, sz);
    return c;
  }

  function makeCausticSprite() {
    const sz = 256;
    const c = document.createElement('canvas');
    c.width = c.height = sz;
    const x = c.getContext('2d');
    const h = sz * 0.5;
    const gr = x.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0.00, 'rgba(236,248,255,0.78)');
    gr.addColorStop(0.14, 'rgba(140,222,255,0.48)');
    gr.addColorStop(0.36, 'rgba(56,165,255,0.16)');
    gr.addColorStop(0.68, 'rgba(24,104,210,0.04)');
    gr.addColorStop(1.00, 'rgba(0,0,0,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, sz, sz);
    return c;
  }

  const SP_LIME = makeSparkSprite(56, 178, 255);
  const SP_CYAN = makeSparkSprite(96, 232, 255);
  const SP_WHITE = makeSparkSprite(228, 246, 255);
  const BK_OLIVE = makeMatteBokehSprite(56, 146, 236);
  const BK_SLATE = makeMatteBokehSprite(88, 186, 245);
  const CAUSTIC = makeCausticSprite();

  const SPARKS = Array.from({ length: isMobInit ? 40 : 88 }, () => ({
    shId: Math.floor(rnd() * 3),
    t: rnd(),
    u: (rnd() - 0.5) * 1.65,
    s: 0.010 + rnd() * 0.032,
    r: 0.60 + rnd() * 1.15,
    kind: rnd() < 0.28 ? 'c' : (rnd() < 0.24 ? 'w' : 'l'),
    twFreq: 1.6 + rnd() * 3.0,
    ph: rnd() * Math.PI * 2
  }));

  const ORBS = Array.from({ length: isMobInit ? 6 : 12 }, () => ({
    y: rnd(),
    o: (rnd() - 0.5) * 2.0,
    r: 8 + Math.pow(rnd(), 1.3) * 10,
    a: 0.04 + rnd() * 0.055,
    blue: rnd() < 0.42,
    ph: rnd() * Math.PI * 2,
    sp: 0.16 + rnd() * 0.30
  }));

  /* ---------- sampling buffers (N=110 smooth spline) ---------- */
  const N = 110;
  const cx = new Float32Array(N + 1);
  const cy = new Float32Array(N + 1);
  const cw = new Float32Array(N + 1);
  const cg = new Float32Array(N + 1);
  const YY = new Float32Array(N + 1);
  const sheetOff = SHEETS.map(() => new Float32Array(N + 1));

  let pmx = 0, pmy = 0, tmx = 0, tmy = 0, lastY = scrollY, velSm = 0;
  addEventListener('pointermove', e => {
    tmx = e.clientX / Math.max(1, VW) - 0.5;
    tmy = e.clientY / Math.max(1, VH) - 0.5;
  }, { passive: true });

  function traceSpine(g, sc, offArr = null) {
    g.beginPath();
    let px = 0, py = 0;
    for (let i = 0; i <= N; i++) {
      const off = offArr ? offArr[i] : 0;
      const x = (cx[i] + off) * sc;
      const y = cy[i] * sc;
      if (i === 0) g.moveTo(x, y);
      else g.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5);
      px = x; py = y;
    }
  }

  function sampleSpine(T, sy) {
    const yTop = -0.35 * VH;
    const yBot = 1.35 * VH;
    for (let i = 0; i <= N; i++) {
      const yv = lerp(yTop, yBot, i / N);
      const Y = sy + yv;
      const a = at(Y);
      const sway = Math.sin(Y * 0.0009 + T * 0.30) * VW * 0.008;
      cx[i] = a.x * VW + sway + pmx * 10;
      cy[i] = yv + pmy * 4;
      cw[i] = a.w * VW * (MOB ? 1.05 : 0.88);
      cg[i] = a.g;
      YY[i] = Y;
    }
    for (let s = 0; s < SHEETS.length; s++) {
      const sh = SHEETS[s];
      const arr = sheetOff[s];
      for (let i = 0; i <= N; i++) {
        arr[i] = Math.sin(YY[i] * sh.helicalFreq + sh.helicalPhase + T * sh.helicalSpeed) * sh.helicalAmp * cw[i];
      }
    }
  }

  function drawNebula() {
    // Tight subtle bilinear halo: nebulaA (0.20x) -> nebulaB (0.10x), zero smudge
    const aScale = nebulaA.width / Math.max(1, VW);
    nactx.setTransform(1, 0, 0, 1, 0, 0);
    nactx.clearRect(0, 0, nebulaA.width, nebulaA.height);
    nactx.globalCompositeOperation = 'lighter';
    nactx.lineCap = 'round';
    nactx.lineJoin = 'round';

    const drawGlow = (col, cssWidth, alpha, offArr = null) => {
      traceSpine(nactx, aScale, offArr);
      nactx.strokeStyle = `rgba(${col},${alpha.toFixed(3)})`;
      nactx.lineWidth = cssWidth * aScale;
      nactx.stroke();
    };

    drawGlow('20,86,196', 110, 0.080);
    drawGlow('56,165,255', 56, 0.090);
    drawGlow('0,204,255', 46, 0.070, sheetOff[1]);

    nbctx.setTransform(1, 0, 0, 1, 0, 0);
    nbctx.clearRect(0, 0, nebulaB.width, nebulaB.height);
    nbctx.drawImage(nebulaA, 0, 0, nebulaB.width, nebulaB.height);
  }

  function drawSharpFilaments(g, T, dt) {
    const sc = DPR;
    const yTop = -0.35 * VH;
    const yBot = 1.35 * VH;

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    g.lineJoin = 'round';

    const STOP = 10;
    for (let si = 0; si < STRANDS.length; si++) {
      const st = STRANDS[si];
      const shOff = sheetOff[st.shId];
      const rgb = st.rgb;
      const cr = st.crestCol;
      const grad = g.createLinearGradient(0, yTop * sc, 0, yBot * sc);
      let px = 0, py = 0;

      g.beginPath();
      for (let i = 0; i <= N; i++) {
        const Y = YY[i];
        const wave = Math.sin(Y * st.waveFreq + st.wavePhase + T * st.waveSpeed) * st.waveAmp;
        const across = shOff[i] + st.baseOffset * cw[i] + wave;
        const x = (cx[i] + across) * sc;
        const y = cy[i] * sc;
        if (i === 0) g.moveTo(x, y);
        else g.quadraticCurveTo(px, py, (px + x) * 0.5, (py + y) * 0.5);
        px = x; py = y;

        if (i % STOP === 0) {
          const p1 = 0.5 + 0.5 * Math.sin(Y * st.pulseFreq - T * st.pulseSpeed + st.pulsePhase);
          const p2 = 0.5 + 0.5 * Math.cos(Y * 0.0012 + T * 0.52 - st.u * 1.6);
          const pinch = clamp(0.068 * VW / Math.max(18, cw[i]), 0.85, 2.25);
          const pulse = 0.22 + 0.78 * (p1 * p1 * (0.45 + 0.55 * p2));
          const al = clamp(st.alpha * pulse * pinch * cg[i] * (1 + velSm), 0.04, 0.96);
          const hot = clamp((pulse * pinch * cg[i] - 0.95) / 1.15);
          const r = Math.round(lerp(rgb[0], cr[0], hot));
          const gg = Math.round(lerp(rgb[1], cr[1], hot));
          const b = Math.round(lerp(rgb[2], cr[2], hot));
          grad.addColorStop(i / N, `rgba(${r},${gg},${b},${al.toFixed(3)})`);
        }
      }

      if (st.beaded) g.setLineDash([2 * sc, 9 * sc]);
      g.strokeStyle = grad;
      g.lineWidth = st.lw * sc;
      g.stroke();
      if (st.beaded) g.setLineDash([]);
    }

    const sparkStep = dt * 0.132;
    for (let i = 0; i < SPARKS.length; i++) {
      const p = SPARKS[i];
      p.t = (p.t + p.s * sparkStep) % 1;
      const idx = Math.min(N, Math.floor(p.t * N));
      const sh = SHEETS[p.shId];
      const across = sheetOff[p.shId][idx] + p.u * sh.fanSpread * cw[idx] * 0.55;
      const x = (cx[idx] + across) * sc;
      const y = cy[idx] * sc;
      const tw = 0.5 + 0.5 * Math.sin(T * p.twFreq + p.ph);
      const sz = p.r * (2.6 + tw * 1.8) * sc;
      g.globalAlpha = clamp((0.30 + 0.70 * tw * tw) * cg[idx] * 0.85);
      const spr = p.kind === 'c' ? SP_CYAN : (p.kind === 'w' ? SP_WHITE : SP_LIME);
      g.drawImage(spr, x - sz * 0.5, y - sz * 0.5, sz, sz);
    }
    g.globalAlpha = 1;
  }

  function drawHeroCaustic(sy, focus) {
    if (sy > VH * 0.92 || focus > 0.75) return;
    const apexDocY = 0.44 * VH;
    const yv = apexDocY - sy;
    if (yv < -VH * 0.3 || yv > VH * 1.1) return;
    const a = at(apexDocY);
    const px = (a.x * VW + pmx * 10) * DPR;
    const py = (yv + pmy * 4) * DPR;
    const fade = clamp(1 - sy / (VH * 0.85)) * clamp(1 - focus);
    const sz = (MOB ? 180 : 220) * DPR;
    ctx.globalAlpha = 0.36 * fade;
    ctx.drawImage(CAUSTIC, px - sz * 0.5, py - sz * 0.5, sz, sz);
    ctx.globalAlpha = 1;
  }

  function drawOrbs(T, sy, focus) {
    const docH = DOC_H + VH;
    ctx.globalCompositeOperation = 'lighter';
    const fScale = lerp(1.0, 0.55, focus);
    for (let i = 0; i < ORBS.length; i++) {
      const o = ORBS[i];
      const Y = o.y * docH - VH * 0.4 + Math.sin(T * o.sp + o.ph) * 24;
      const pSpeed = 0.86 + o.r * 0.008;
      const yv = Y - sy * pSpeed;
      if (yv < -70 || yv > VH + 70) continue;
      const a = at(Y + sy * (1 - pSpeed));
      const x = (a.x * VW + o.o * a.w * VW * 0.95 + Math.cos(T * o.sp * 0.6 + o.ph) * 12) * DPR;
      const r = o.r * DPR * (MOB ? 0.8 : 1.0);
      ctx.globalAlpha = o.a * fScale * (0.65 + 0.35 * Math.sin(T * 0.8 + o.ph));
      ctx.drawImage(o.blue ? BK_SLATE : BK_OLIVE, x - r, yv * DPR - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  let rafId = 0;
  let prevMs = 0;
  let staticQueued = false;

  function renderFrame(ms) {
    if (W < 1 || H < 1 || sharp.width < 1 || sharp.height < 1) {
      resize();
      return;
    }
    const dt = prevMs ? Math.min(0.05, Math.max(0.001, (ms - prevMs) / 1000)) : 1 / 60;
    prevMs = ms;
    const T = REDUCED ? 0 : ms / 1000;
    const sy = scrollY;
    const v = Math.abs(sy - lastY);
    lastY = sy;
    velSm += (clamp(v * 0.011, 0, 0.36) - velSm) * 0.1;
    pmx += (tmx - pmx) * 0.08;
    pmy += (tmy - pmy) * 0.08;

    const focus = focusAtDocY(sy + VH * 0.5);
    sampleSpine(T, sy);
    drawNebula();
    drawSharpFilaments(sctx, T, REDUCED ? 0 : dt);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    // Tight clean halo (zero blurry smudge)
    ctx.globalAlpha = lerp(0.26, 0.42, focus);
    ctx.drawImage(nebulaB, 0, 0, W, H);

    // Razor-sharp filaments stay crisp in EVERY section
    ctx.globalAlpha = lerp(0.96, 0.52, focus);
    ctx.drawImage(sharp, 0, 0);

    // Subtle Hero caustic fold
    drawHeroCaustic(sy, focus);

    drawOrbs(T, sy, focus);
  }

  function loop(ms) {
    rafId = 0;
    if (document.hidden || REDUCED) return;
    renderFrame(ms);
    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (REDUCED || document.hidden || rafId) return;
    prevMs = 0;
    rafId = requestAnimationFrame(loop);
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function scheduleStaticFrame() {
    if (staticQueued) return;
    staticQueued = true;
    requestAnimationFrame(ms => {
      staticQueued = false;
      renderFrame(ms);
    });
  }

  let lastDocH = 0;
  let lastKeySig = '';

  function measureKeySig() {
    const h = document.documentElement.scrollHeight;
    const sels = ['#product', '#ai-future', '#services-pillars', '#how', '#plateWrap', '.reliab', '.tuesday', '#customers', '#cta', '.foot'];
    const parts = [h];
    for (let i = 0; i < sels.length; i++) {
      const el = q(sels[i]);
      if (el) parts.push(Math.round(docTop(el)));
    }
    return { h, sig: parts.join('|'), parts };
  }

  function rebuildKeysIfChanged() {
    const cur = measureKeySig();
    if (lastKeySig) {
      const prevParts = lastKeySig.split('|').map(Number);
      let moved = Math.abs(cur.h - lastDocH) > 2;
      if (!moved && prevParts.length === cur.parts.length) {
        for (let i = 1; i < cur.parts.length; i++) {
          if (Math.abs(cur.parts[i] - prevParts[i]) > 2) { moved = true; break; }
        }
      } else if (!moved) {
        moved = true;
      }
      if (!moved) return;
    }
    lastDocH = cur.h;
    lastKeySig = cur.sig;
    buildKeys();
    if (REDUCED) scheduleStaticFrame();
  }

  resize();
  const initSig = measureKeySig();
  lastDocH = initSig.h;
  lastKeySig = initSig.sig;
  addEventListener('resize', () => {
    resize();
    const cur = measureKeySig();
    lastDocH = cur.h;
    lastKeySig = cur.sig;
  });
  addEventListener('load', rebuildKeysIfChanged);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(rebuildKeysIfChanged);
  }
  addEventListener('flowik:lang', () => setTimeout(rebuildKeysIfChanged, 60));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (REDUCED) scheduleStaticFrame();
    else startLoop();
  });

  if (REDUCED) {
    addEventListener('scroll', scheduleStaticFrame, { passive: true });
    scheduleStaticFrame();
  } else {
    startLoop();
  }
})();
