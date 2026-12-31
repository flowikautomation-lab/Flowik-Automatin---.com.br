/* =====================================================================
   FLOWIK CRM — FUNNEL PIXEL, UTM CAPTURE, CONSENT CENTER & ROUTES
   Offer / Funnel: "Flowik Automation"
   - Non-blocking (async / deferred / keepalive)
   - Cookie-consent gated pixel loading (localStorage)
   - Hardened sanitization for UTMs, visitor_id & strict PIXEL_URL
   - Named routes registry + interactive cookies.html preference center
   - Dispatches lead_form, initiate_checkout & purchase events
   ===================================================================== */
(() => {
  'use strict';

  const OFFER_KEY = 'ba7dcd82a7a449e49cd55c117ce2c11f23a2ffc32ddf406696665e4b28d34123';
  const PIXEL_URL = `https://flowik.online/api/offers/pixel.js?key=${OFFER_KEY}`;
  const EVENTS_URL = 'https://flowik.online/api/offers/events';
  const UTM_KEYS = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term',
    'fbclid',
    'ad_id',
    'adset_id',
    'campaign_id'
  ];
  const CONSENT_KEY = 'flowik_cookie_consent';
  const VISITOR_KEY = 'flowik_visitor_id';
  const UTM_STORAGE_KEY = 'flowik_utm_params';
  const VISITOR_RE = /^[a-zA-Z0-9_-]{8,64}$/;

  const ROUTES = Object.freeze({
    home: { path: '/', file: 'index.html' },
    services: { path: '/servicos', file: 'services.html' },
    'service-automation': { path: '/automacao-ia', file: 'service-automation.html' },
    'service-websites': { path: '/sites-ia', file: 'service-websites.html' },
    'service-consulting': { path: '/consultoria-ia', file: 'service-consulting.html' },
    'how-it-works': { path: '/como-funciona', file: 'how-it-works.html' },
    customers: { path: '/clientes', file: 'customers.html' },
    about: { path: '/sobre-nos', file: 'about.html' },
    diagnosis: { path: '/diagnostico', file: 'diagnosis.html' },
    cookies: { path: '/cookies', file: 'cookies.html' },
    privacy: { path: '/privacidade', file: 'privacy.html' },
    terms: { path: '/termos', file: 'terms.html' }
  });

  let pixelLoaded = false;
  let purchaseSent = false;
  let pageViewSent = false;
  let bannerEl = null;
  let savedMsgTimer = 0;
  const pendingEvents = [];

  /* ---------- Safe storage & sanitization helpers ---------- */
  function safeGet(storage, key) {
    try { return storage.getItem(key); } catch (_) { return null; }
  }
  function safeSet(storage, key, val) {
    try { storage.setItem(key, val); } catch (_) { /* ignore quota / privacy errors */ }
  }
  function safeRemove(storage, key) {
    try { storage.removeItem(key); } catch (_) { /* ignore */ }
  }
  function safeJsonParse(raw) {
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }
  function sanitizeParam(val) {
    if (typeof val !== 'string') return '';
    return val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 200);
  }
  function readCookie(name) {
    try {
      const match = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.$?*|{}()[\]\\/+^]/g, '\\$&') + '=([^;]*)'));
      return match ? decodeURIComponent(match[1]) : null;
    } catch (_) {
      return null;
    }
  }
  function tr(key, fb) {
    return window.FlowikI18n && window.FlowikI18n.t(key) !== key ? window.FlowikI18n.t(key) : fb;
  }

  /* ---------- Consent ---------- */
  function getConsent() {
    const val = safeGet(localStorage, CONSENT_KEY);
    return val === 'accepted' || val === 'declined' ? val : null;
  }

  function loadPixel() {
    if (pixelLoaded) return;
    pixelLoaded = true;
    try {
      const live = document.createElement('script');
      live.async = true;
      live.src = PIXEL_URL; // strict constant URL (never trust DOM attributes)
      live.setAttribute('data-flowik-pixel-loaded', '1');
      (document.head || document.documentElement).appendChild(live);
    } catch (_) { /* never break host page */ }
  }

  /* ---------- Visitor ID ---------- */
  function generateVisitorId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
    } catch (_) { /* fallback below */ }
    return `fw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }

  function getVisitorId() {
    const consented = getConsent() === 'accepted';
    const candidates = [
      consented ? safeGet(localStorage, VISITOR_KEY) : null,
      safeGet(sessionStorage, VISITOR_KEY),
      readCookie(VISITOR_KEY)
    ];
    let vid = candidates.find(c => typeof c === 'string' && VISITOR_RE.test(c)) || generateVisitorId();
    safeSet(sessionStorage, VISITOR_KEY, vid);
    if (consented) safeSet(localStorage, VISITOR_KEY, vid);
    return vid;
  }

  /* ---------- UTM / Ad Parameter Capture ---------- */
  function readStoredUtms() {
    const fromLocal = getConsent() === 'accepted' ? safeJsonParse(safeGet(localStorage, UTM_STORAGE_KEY)) : {};
    const fromSession = safeJsonParse(safeGet(sessionStorage, UTM_STORAGE_KEY));
    const merged = Object.assign({}, fromLocal, fromSession);
    const clean = {};
    UTM_KEYS.forEach(k => {
      const v = sanitizeParam(merged[k]);
      if (v) clean[k] = v;
    });
    return clean;
  }

  function captureUtms() {
    const stored = readStoredUtms();
    const fresh = {};
    try {
      const params = new URLSearchParams(window.location.search);
      UTM_KEYS.forEach(k => {
        const v = sanitizeParam(params.get(k) || '');
        if (v) fresh[k] = v;
      });
    } catch (_) { /* ignore malformed URL */ }

    const merged = Object.assign({}, stored, fresh);
    if (Object.keys(merged).length > 0) {
      const raw = JSON.stringify(merged);
      safeSet(sessionStorage, UTM_STORAGE_KEY, raw);
      if (getConsent() === 'accepted') safeSet(localStorage, UTM_STORAGE_KEY, raw);
    }
    return merged;
  }

  let currentUtms = captureUtms();

  function getUtms() {
    return Object.assign({}, currentUtms);
  }

  function injectUtmsIntoForm(form) {
    if (!form) return;
    const utms = getUtms();
    UTM_KEYS.forEach(key => {
      const val = utms[key];
      if (!val) return;
      let input = form.querySelector(`input[type="hidden"][name="${key}"]`);
      if (!input) {
        input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        form.appendChild(input);
      }
      input.value = val;
    });
  }

  function injectUtmsIntoForms() {
    document.querySelectorAll('form').forEach(injectUtmsIntoForm);
  }

  /* ---------- Event Dispatcher ---------- */
  function sendEvent(eventName, extraData = {}, options = {}) {
    const requireConsent = options.requireConsent !== false;
    if (requireConsent && getConsent() !== 'accepted') {
      if (options.queueUntilConsent) {
        pendingEvents.push({ eventName, extraData });
      }
      return Promise.resolve({ ok: false, skipped: true });
    }

    const payload = Object.assign(
      {},
      getUtms(),
      extraData,
      {
        event_name: eventName,
        page_url: window.location.href,
        visitor_id: getVisitorId()
      }
    );

    try {
      return fetch(EVENTS_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-offer-key': OFFER_KEY
        },
        body: JSON.stringify(payload),
        keepalive: true
      }).then(res => ({ ok: !!res.ok, status: res.status })).catch(() => ({ ok: false, status: 0 }));
    } catch (_) {
      return Promise.resolve({ ok: false, status: 0 });
    }
  }

  function flushPendingEvents() {
    while (pendingEvents.length > 0) {
      const ev = pendingEvents.shift();
      sendEvent(ev.eventName, ev.extraData, { requireConsent: true });
    }
  }

  /* ---------- Cookie Consent Banner (PT / EN / ES) ---------- */
  const COPY = {
    pt: {
      pill: 'cookies · coleta de dados',
      title: 'Sua privacidade em primeiro lugar',
      text: 'Usamos cookies essenciais e, ao aceitar, você autoriza também o script de coleta de dados e atribuição (Flowik CRM) para melhorar seu atendimento e campanhas.',
      manage: 'Personalizar',
      accept: 'Aceitar todos',
      decline: 'Apenas essenciais'
    },
    en: {
      pill: 'cookies · data collection',
      title: 'Your privacy comes first',
      text: 'We use essential cookies and, by accepting, you also authorize the Flowik CRM data-collection and attribution script to improve support and campaigns.',
      manage: 'Customize',
      accept: 'Accept all',
      decline: 'Essential only'
    },
    es: {
      pill: 'cookies · recopilación',
      title: 'Tu privacidad primero',
      text: 'Usamos cookies esenciales y, al aceptar, también autorizas el script de recopilación de datos y atribución (Flowik CRM) para mejorar la atención y campañas.',
      manage: 'Personalizar',
      accept: 'Aceptar todas',
      decline: 'Solo esenciales'
    }
  };

  function getLangKey() {
    const raw = (document.documentElement.lang || 'pt').toLowerCase();
    if (raw.startsWith('en')) return 'en';
    if (raw.startsWith('es')) return 'es';
    return 'pt';
  }

  function updateBannerCopy() {
    if (!bannerEl) return;
    const c = COPY[getLangKey()];
    const pillEl = bannerEl.querySelector('[data-ck-pill]');
    const titleEl = bannerEl.querySelector('[data-ck-title]');
    const textEl = bannerEl.querySelector('[data-ck-text]');
    const manageEl = bannerEl.querySelector('.ck-manage');
    const acceptBtn = bannerEl.querySelector('#ckAccept');
    const declineBtn = bannerEl.querySelector('#ckDecline');
    if (pillEl) pillEl.textContent = c.pill;
    if (titleEl) titleEl.textContent = c.title;
    if (textEl) textEl.textContent = c.text;
    if (manageEl) manageEl.textContent = c.manage;
    if (acceptBtn) acceptBtn.textContent = c.accept;
    if (declineBtn) declineBtn.textContent = c.decline;
  }

  function hideBanner() {
    if (bannerEl) bannerEl.classList.remove('open');
  }

  function syncCookieCenterUI() {
    const toggle = document.getElementById('ckAnalyticsToggle');
    const status = document.getElementById('ckPageStatus');
    const accepted = getConsent() === 'accepted';
    if (toggle) toggle.checked = accepted;
    if (status) {
      status.classList.toggle('on', accepted);
      status.textContent = accepted
        ? tr('ckp.statusOn', 'Análise ativa')
        : tr('ckp.statusOff', 'Análise desativada');
    }
  }

  function showCenterToast(accepted) {
    const msg = document.getElementById('ckSavedMsg');
    if (!msg) return;
    msg.textContent = accepted
      ? tr('ckp.savedOn', '✓ Preferências salvas — análise ativada.')
      : tr('ckp.savedOff', '✓ Preferências salvas — apenas essenciais ativos.');
    msg.classList.add('show');
    clearTimeout(savedMsgTimer);
    savedMsgTimer = setTimeout(() => msg.classList.remove('show'), 3600);
  }

  function setConsent(value) {
    const normalized = value === 'accepted' ? 'accepted' : 'declined';
    safeSet(localStorage, CONSENT_KEY, normalized);
    hideBanner();
    if (normalized === 'accepted') {
      currentUtms = captureUtms();
      if (Object.keys(currentUtms).length > 0) {
        safeSet(localStorage, UTM_STORAGE_KEY, JSON.stringify(currentUtms));
      }
      safeSet(localStorage, VISITOR_KEY, getVisitorId());
      loadPixel();
      if (!pageViewSent) {
        pageViewSent = true;
        sendEvent('page_view', {}, { requireConsent: true });
      }
      flushPendingEvents();
    } else {
      safeRemove(localStorage, UTM_STORAGE_KEY);
      safeRemove(localStorage, VISITOR_KEY);
    }
    syncCookieCenterUI();
  }

  function openConsentBanner() {
    if (!bannerEl) {
      bannerEl = document.createElement('aside');
      bannerEl.className = 'ck-banner';
      bannerEl.id = 'ckBanner';
      bannerEl.setAttribute('role', 'dialog');
      bannerEl.setAttribute('aria-live', 'polite');
      bannerEl.innerHTML =
        '<div class="ck-top"><span class="ck-pill"><i class="ck-dot" aria-hidden="true"></i><span data-ck-pill></span></span></div>' +
        '<strong class="ck-title" data-ck-title></strong>' +
        '<p data-ck-text></p>' +
        '<div class="ck-actions">' +
        '<a class="ck-manage" href="cookies.html"></a>' +
        '<div class="ck-btns">' +
        '<button type="button" class="btn ghost sm" id="ckDecline"></button>' +
        '<button type="button" class="btn lime sm" id="ckAccept"></button>' +
        '</div></div>';
      document.body.appendChild(bannerEl);
      bannerEl.querySelector('#ckAccept').addEventListener('click', () => setConsent('accepted'));
      bannerEl.querySelector('#ckDecline').addEventListener('click', () => setConsent('declined'));
    }
    updateBannerCopy();
    requestAnimationFrame(() => bannerEl.classList.add('open'));
  }

  function wireCookieCenter() {
    const toggle = document.getElementById('ckAnalyticsToggle');
    const saveBtn = document.getElementById('ckSavePrefs');
    const acceptAllBtn = document.getElementById('ckAcceptAll');
    const essentialBtn = document.getElementById('ckEssentialOnly');
    if (!toggle && !saveBtn && !acceptAllBtn && !essentialBtn) return;

    syncCookieCenterUI();

    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const next = toggle && toggle.checked ? 'accepted' : 'declined';
        setConsent(next);
        showCenterToast(next === 'accepted');
      });
    }
    if (acceptAllBtn) {
      acceptAllBtn.addEventListener('click', () => {
        setConsent('accepted');
        showCenterToast(true);
      });
    }
    if (essentialBtn) {
      essentialBtn.addEventListener('click', () => {
        setConsent('declined');
        showCenterToast(false);
      });
    }
  }

  /* ---------- Automatic Funnel Triggers ---------- */
  function extractField(form, selectors) {
    for (const sel of selectors) {
      const el = form.querySelector(sel);
      if (el && typeof el.value === 'string' && el.value.trim() !== '') {
        return el.value.trim().slice(0, 254);
      }
    }
    return '';
  }

  function hasAnyField(form, selectors) {
    return selectors.some(sel => !!form.querySelector(sel));
  }

  const NAME_SELS = ['#diagName', '[name="name"]', '[name="nome"]'];
  const PHONE_SELS = ['#diagPhone', '[name="phone"]', '[name="telefone"]', '[name="whatsapp"]'];
  const EMAIL_SELS = ['#diagEmail', '[name="email"]', 'input[type="email"]'];
  const COMPANY_SELS = ['#diagCompany', '[name="company"]', '[name="empresa"]'];
  const TEAM_SELS = ['#diagTeam', '[name="team"]', '[name="equipe"]'];
  const MSG_SELS = ['#diagMsg', '[name="message"]', '[name="mensagem"]'];

  document.addEventListener('submit', event => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.id === 'aiForm' || form.id === 'aiBookForm') return; // handled by AI assistant widget
    injectUtmsIntoForm(form);
    if (
      hasAnyField(form, NAME_SELS) ||
      hasAnyField(form, PHONE_SELS) ||
      hasAnyField(form, EMAIL_SELS)
    ) {
      const lead_nome = extractField(form, NAME_SELS);
      const lead_telefone = extractField(form, PHONE_SELS);
      const lead_email = extractField(form, EMAIL_SELS);
      const lead_empresa = extractField(form, COMPANY_SELS);
      const lead_equipe = extractField(form, TEAM_SELS);
      const lead_mensagem = extractField(form, MSG_SELS);
      const checkedSvcs = [...form.querySelectorAll('input[name="service"]:checked')].map(el => el.value).filter(Boolean);
      const lead_servicos = checkedSvcs.join(', ');
      const payload = { lead_nome, lead_telefone, lead_email, lead_origem: form.id === 'diagForm' ? 'diagnosis_form' : 'web_form' };
      if (lead_empresa) payload.lead_empresa = lead_empresa;
      if (lead_equipe) payload.lead_equipe = lead_equipe;
      if (lead_servicos) payload.lead_servicos = lead_servicos;
      if (lead_mensagem) payload.lead_mensagem = lead_mensagem;
      sendEvent('lead_form', payload, { requireConsent: false });
    }
  }, true);

  const CHECKOUT_SELECTOR = [
    '[data-flowik-event="initiate_checkout"]',
    '[data-checkout]',
    '.js-checkout',
    'a[href*="checkout"]',
    'a[href*="comprar"]',
    'a[href*="pagar"]',
    'a[href*="buy.stripe.com"]'
  ].join(',');

  document.addEventListener('click', event => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const reopenBtn = target.closest('[data-open-cookies]');
    if (reopenBtn) {
      event.preventDefault();
      openConsentBanner();
      return;
    }

    const checkoutEl = target.closest(CHECKOUT_SELECTOR);
    if (checkoutEl) {
      sendEvent('initiate_checkout', {}, { requireConsent: true });
    }
  });

  function checkPurchasePage() {
    if (purchaseSent) return;
    const isMarked = document.body && document.body.dataset.flowikPage === 'purchase';
    const matchesUrl = /obrigado|thank[-_]?you|compra[-_]?confirmada|purchase/i.test(
      window.location.pathname + window.location.search
    );
    if (isMarked || matchesUrl) {
      purchaseSent = true;
      sendEvent('purchase', {}, { requireConsent: true, queueUntilConsent: true });
    }
  }

  /* ---------- Convenience API ---------- */
  function trackLead(data = {}) {
    return sendEvent('lead_form', data, { requireConsent: false });
  }
  function trackCheckout(data = {}) {
    return sendEvent('initiate_checkout', data, { requireConsent: true });
  }
  function trackPurchase(data = {}) {
    return sendEvent('purchase', data, { requireConsent: true, queueUntilConsent: true });
  }

  window.FlowikCRM = {
    OFFER_KEY,
    PIXEL_URL,
    EVENTS_URL,
    UTM_KEYS,
    ROUTES,
    getUtms,
    getVisitorId,
    getConsent,
    setConsent,
    openConsentBanner,
    sendEvent,
    trackLead,
    trackCheckout,
    trackPurchase
  };

  /* ---------- Init ---------- */
  function init() {
    injectUtmsIntoForms();
    wireCookieCenter();
    const consent = getConsent();
    const isCookiesPage = document.body && document.body.dataset.route === 'cookies';
    if (consent === 'accepted') {
      loadPixel();
    } else if (consent === null && !isCookiesPage) {
      openConsentBanner();
    }
    checkPurchasePage();
  }

  window.addEventListener('flowik:lang', () => {
    updateBannerCopy();
    syncCookieCenterUI();
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
