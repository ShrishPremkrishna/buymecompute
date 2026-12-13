/*!
 * Buy Me Compute v0.1.1 - MIT License - https://buymecompute.dev/
 * One static file, no backend. Every payment goes straight from the buyer to the creator,
 * on a rail the creator already uses (GitHub Sponsors, a Stripe Payment Link, PayPal.me).
 */
(function (root) {
  'use strict';

  var VERSION = '0.1.1';
  var CANONICAL_URL = 'https://buymecompute.dev/';

  var RAILS = {
    github: 'GitHub Sponsors',
    stripe: 'card',
    paypal: 'PayPal',
    demo: 'demo checkout'
  };
  var RAIL_ORDER = ['github', 'stripe', 'paypal', 'demo'];

  var HANDLE = {
    github: /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/,
    paypal: /^[A-Za-z0-9]{1,20}$/
  };
  var GH_REF = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/;

  function str(v, max) {
    if (typeof v === 'number') v = String(v);
    if (typeof v !== 'string') return '';
    v = v.replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, ' ').replace(/\s+/g, ' ').trim();
    return v.length > max ? v.slice(0, max) : v;
  }
  function num(v) {
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) ? n : NaN;
  }
  function cents(n) { return Math.round(n * 100) / 100; }
  function money(n) {
    var c = cents(n);
    return '$' + (c % 1 === 0 ? String(c) : c.toFixed(2));
  }
  function plural(label, n) {
    return n === 1 || /s$/i.test(label) ? label : label + 's';
  }

  /** A Stripe Payment Link. Only Stripe's own hosts, so a config can't label some other site "card". */
  var STRIPE_HOSTS = ['buy.stripe.com', 'donate.stripe.com'];
  function cleanLink(v) {
    var s = str(v, 300);
    try {
      var u = new URL(s);
      if (u.protocol !== 'https:' || u.username || u.password || u.port || STRIPE_HOSTS.indexOf(u.hostname) === -1) return null;
      return u.href;
    } catch (e) { return null; }
  }

  /**
   * Validate a raw config object. Never throws.
   * Returns { config, errors }; config is null when it can't be used at all.
   */
  function normalize(raw) {
    var errors = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { config: null, errors: ['Config must be a JSON object.'] };
    }
    var c = {
      name: str(raw.name, 60),
      for: str(raw.for, 140),
      unit: { label: 'GPU-hour', price: 2 },
      tiers: [1, 3, 10],
      pay: {},
      ran: []
    };
    if (!c.name) errors.push('Add your name.');

    var unit = raw.unit && typeof raw.unit === 'object' ? raw.unit : {};
    var label = str(unit.label, 30);
    if (label) c.unit.label = label;
    if (unit.price !== undefined && unit.price !== '') {
      var price = num(unit.price);
      if (!(price >= 0.01 && price <= 10000)) errors.push('Price per unit must be between $0.01 and $10,000.');
      else c.unit.price = cents(price);
    }

    if (raw.tiers !== undefined) {
      var list = Array.isArray(raw.tiers) ? raw.tiers : String(raw.tiers).split(',');
      var tiers = [];
      list.map(num).forEach(function (t) {
        if (t >= 1 && t <= 1000 && t % 1 === 0 && tiers.indexOf(t) === -1) tiers.push(t);
      });
      tiers = tiers.sort(function (a, b) { return a - b; }).slice(0, 4);
      if (tiers.length) c.tiers = tiers;
      else errors.push('Amounts must be whole numbers from 1 to 1000.');
    }

    var pay = raw.pay && typeof raw.pay === 'object' ? raw.pay : {};
    Object.keys(HANDLE).forEach(function (k) {
      if (pay[k] === undefined || pay[k] === '') return;
      var h = str(pay[k], 60).replace(/^@/, '');
      if (HANDLE[k].test(h)) c.pay[k] = h;
      else errors.push(RAILS[k] + ': "' + str(pay[k], 40) + '" is not a valid username.');
    });
    if (pay.stripe !== undefined && pay.stripe !== '') {
      var link = cleanLink(pay.stripe);
      if (link) c.pay.stripe = link;
      else errors.push('Card: use a Stripe Payment Link (https://buy.stripe.com/...).');
    }
    if (pay.demo === true || pay.demo === 'true' || pay.demo === '1') c.pay.demo = true;

    if (Array.isArray(raw.ran)) {
      c.ran = raw.ran.slice(0, 5).map(function (r) {
        r = r && typeof r === 'object' ? r : {};
        var u = num(r.units);
        return { date: str(r.date, 10), units: u > 0 ? cents(u) : null, what: str(r.what, 120) };
      }).filter(function (r) { return r.what; });
    }

    if (!Object.keys(c.pay).length) errors.push('Add at least one way to get paid.');
    return { config: c.name ? c : null, errors: errors };
  }

  /** Build a raw config from flat key/value pairs (a script tag's data-* attributes). */
  function fromFlat(get) {
    var raw = { name: get('name'), for: get('for'), unit: {}, pay: {} };
    if (get('unit')) raw.unit.label = get('unit');
    if (get('price')) raw.unit.price = get('price');
    if (get('tiers')) raw.tiers = get('tiers');
    ['github', 'paypal', 'stripe', 'demo'].forEach(function (k) { if (get(k)) raw.pay[k] = get(k); });
    return raw;
  }

  function parseGh(ref) {
    var m = GH_REF.exec(String(ref || '').trim());
    return m ? { owner: m[1], repo: m[2] } : null;
  }
  /** buymecompute.json at the default branch of a public GitHub repo. raw.githubusercontent.com sends CORS headers. */
  function ghRawUrl(ref) {
    var g = parseGh(ref);
    return g ? 'https://raw.githubusercontent.com/' + g.owner + '/' + g.repo + '/HEAD/buymecompute.json' : null;
  }

  /**
   * Where a rail sends the buyer for `units` units.
   * Returns { rail, label, url, amount, dest, note } or null if that rail isn't set up.
   */
  function payTarget(c, rail, units, base) {
    var total = cents(units * c.unit.price);
    var t = { rail: rail, label: RAILS[rail], amount: total, url: '', dest: '', note: '' };
    var p = c.pay;
    if (rail === 'github' && p.github) {
      var whole = Math.max(1, Math.ceil(total));
      t.amount = whole;
      t.url = 'https://github.com/sponsors/' + p.github + '?frequency=one-time&amount=' + whole;
      t.dest = 'github.com/sponsors/' + p.github;
      if (whole !== total) t.note = 'GitHub takes whole dollars, so this rounds up to ' + money(whole) + '.';
    } else if (rail === 'stripe' && p.stripe) {
      var u = new URL(p.stripe);
      u.searchParams.set('client_reference_id', ('bmc_' + units + '_' + c.unit.label).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 200));
      t.url = u.href;
      t.dest = u.hostname;
      t.note = 'On the next page, enter ' + money(total) + ' (or a quantity of ' + units + ').';
    } else if (rail === 'paypal' && p.paypal) {
      t.url = 'https://paypal.me/' + p.paypal + '/' + total + 'USD';
      t.dest = 'paypal.me/' + p.paypal;
    } else if (rail === 'demo' && p.demo) {
      var q = new URLSearchParams({ name: c.name, units: String(units), unit: c.unit.label, amount: String(total) });
      t.url = (base || '') + 'demo-checkout/?' + q.toString();
      t.dest = 'no money moves';
    } else {
      return null;
    }
    return t;
  }

  function targets(c, units, base) {
    return RAIL_ORDER.map(function (r) { return payTarget(c, r, units, base); }).filter(Boolean);
  }

  /** Warnings a buyer should see, e.g. a GitHub config paying a different GitHub account. */
  function warnings(c, source) {
    var w = [];
    if (source && source.owner && c.pay.github && c.pay.github.toLowerCase() !== source.owner.toLowerCase()) {
      w.push('This page comes from github.com/' + source.owner + ' but GitHub Sponsors pays ' + c.pay.github + '.');
    }
    if (source && (c.pay.paypal || c.pay.stripe)) {
      w.push('Only the GitHub account above is checked. Whoever owns it chose the name and the PayPal or Stripe pages below.');
    }
    return w;
  }

  // ---------------------------------------------------------------- browser UI
  var CSS = [
    ':host{all:initial;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#111;-webkit-font-smoothing:antialiased}',
    '*{box-sizing:border-box;font-family:inherit}',
    '.btn{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 16px;border:0;border-radius:999px;background:#111;color:#fff;font-size:15px;font-weight:600;cursor:pointer;letter-spacing:-.01em}',
    '.btn:hover{background:#333}.btn:focus-visible,.tier:focus-visible,.rail:focus-visible{outline:2px solid #2f6feb;outline-offset:2px}',
    '.btn[disabled]{opacity:.5;cursor:not-allowed}.btn svg{width:18px;height:18px}',
    '.float{position:fixed;right:20px;bottom:20px;z-index:2147483000;box-shadow:0 4px 14px rgba(0,0,0,.18)}',
    '.backdrop{position:fixed;inset:0;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;z-index:2147483001;padding:16px}',
    '.panel{width:100%;max-width:380px;background:#fff;border-radius:16px;padding:20px;box-shadow:0 10px 40px rgba(0,0,0,.2);max-height:calc(100vh - 32px);overflow:auto;text-align:left}',
    '.inline .panel{box-shadow:none;border:1px solid #e5e5e5;max-height:none;margin:0 auto}',
    '.top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}',
    'h2{margin:0;font-size:18px;font-weight:650;letter-spacing:-.01em;line-height:1.3}',
    '.src{margin:0 0 4px;font-size:13px;color:#555}.src b{color:#111;font-weight:600}',
    '.for{margin:6px 0 0;color:#555;font-size:14px;line-height:1.4}',
    '.warn{margin:10px 0 0;padding:8px 10px;border-radius:8px;background:#fff4e5;color:#7a4a00;font-size:12px;line-height:1.4}',
    '.x{border:0;background:none;font-size:22px;line-height:1;cursor:pointer;color:#888;padding:0 2px}',
    '.rate{margin:16px 0 8px;font-size:13px;color:#555}',
    '.tiers{display:flex;gap:8px}',
    '.tier{flex:1;min-width:0;padding:10px 6px;border:1px solid #ddd;border-radius:10px;background:#fff;cursor:pointer;font-size:12px;color:#555;text-align:center}',
    '.tier b{display:block;font-size:17px;color:#111}',
    '.tier[aria-pressed=true]{border-color:#111;box-shadow:inset 0 0 0 1px #111}',
    '.custom{display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px;color:#555}',
    '.custom input{width:72px;height:32px;border:1px solid #ddd;border-radius:8px;padding:0 8px;font-size:14px}',
    '.total{margin:16px 0 10px;font-size:14px;color:#555}.total b{color:#111;font-size:22px;margin-right:6px}',
    '.rails{display:flex;flex-direction:column;gap:8px}',
    '.rail{display:flex;flex-direction:column;gap:2px;padding:10px 14px;border:1px solid #ddd;border-radius:10px;text-decoration:none;color:#111;font-size:14px}',
    '.rail:hover{border-color:#111}.rail span{color:#777;font-size:12px;word-break:break-all}',
    '.note{margin:6px 2px 0;font-size:12px;color:#777;line-height:1.4}',
    '.ran{margin-top:16px;border-top:1px solid #eee;padding-top:12px;font-size:13px;color:#555}',
    '.ran b{color:#111}.ran ul{margin:6px 0 0;padding-left:18px}.ran li{margin:3px 0}',
    '.foot{margin-top:16px;font-size:11px;color:#999;line-height:1.5}.foot a{color:#999}'
  ].join('');

  var ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>';

  // Every config value reaches the page through textContent or a validated URL, never as HTML.
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (attrs[k] === null || attrs[k] === undefined) return;
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'on') Object.keys(attrs.on).forEach(function (ev) { e.addEventListener(ev, attrs.on[ev]); });
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (k) { if (k) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k); });
    return e;
  }

  /** Render the buy panel into `host`. opts: { base, source: {owner, repo}|null, onClose, inline } */
  function renderPanel(host, c, opts) {
    opts = opts || {};
    var base = opts.base || '';
    var units = c.tiers[Math.min(1, c.tiers.length - 1)];
    var panel = el('div', { class: 'panel', role: opts.inline ? 'region' : 'dialog', 'aria-modal': opts.inline ? null : 'true', 'aria-label': 'Buy ' + c.name + ' compute' });
    var tiersBox = el('div', { class: 'tiers', role: 'group', 'aria-label': 'How much' });
    var custom = el('input', { type: 'number', min: '1', max: '1000', step: '1', inputmode: 'numeric', 'aria-label': 'Other amount, in ' + plural(c.unit.label, 2) });
    var totalBox = el('div', { class: 'total', 'aria-live': 'polite' });
    var railsBox = el('div', { class: 'rails' });

    var bad = false;
    function draw() {
      [].forEach.call(tiersBox.children, function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-u') === units)); });
      totalBox.textContent = '';
      totalBox.appendChild(el('b', { text: money(units * c.unit.price) }));
      totalBox.appendChild(document.createTextNode('≈ ' + units + ' ' + plural(c.unit.label, units)));
      railsBox.textContent = '';
      if (bad) {
        totalBox.textContent = 'Enter a whole number from 1 to 1000.';
        return;
      }
      targets(c, units, base).forEach(function (t) {
        var wrap = el('div');
        wrap.appendChild(el('a', { class: 'rail', href: t.url, target: '_blank', rel: 'noopener noreferrer' }, [
          el('b', { text: 'Pay ' + money(t.amount) + ' with ' + t.label }),
          el('span', { text: t.dest })
        ]));
        if (t.note) wrap.appendChild(el('p', { class: 'note', text: t.note }));
        railsBox.appendChild(wrap);
      });
    }

    c.tiers.forEach(function (n) {
      tiersBox.appendChild(el('button', { type: 'button', class: 'tier', 'data-u': String(n), on: { click: function () { units = n; bad = false; custom.value = ''; draw(); } } }, [
        el('b', { text: String(n) }), plural(c.unit.label, n)
      ]));
    });
    custom.addEventListener('input', function () {
      var raw = custom.value.trim();
      var v = Number(raw);
      if (!raw) { bad = false; units = c.tiers[Math.min(1, c.tiers.length - 1)]; }
      else if (v >= 1 && v <= 1000 && v % 1 === 0) { bad = false; units = v; }
      else bad = true;
      draw();
    });

    var head = el('div');
    if (opts.source) head.appendChild(el('p', { class: 'src' }, ['From ', el('b', { text: 'github.com/' + opts.source.owner + '/' + opts.source.repo })]));
    head.appendChild(el('h2', { text: 'Buy ' + c.name + ' compute' }));
    if (c.for) head.appendChild(el('p', { class: 'for', text: 'For ' + c.for }));
    panel.appendChild(el('div', { class: 'top' }, [
      head,
      opts.onClose ? el('button', { class: 'x', type: 'button', 'aria-label': 'Close', text: '×', on: { click: opts.onClose } }) : null
    ]));
    warnings(c, opts.source).forEach(function (w) { panel.appendChild(el('p', { class: 'warn', text: w })); });
    panel.appendChild(el('div', { class: 'rate', text: '1 ' + c.unit.label + ' ≈ ' + money(c.unit.price) + ', priced by ' + c.name }));
    panel.appendChild(tiersBox);
    panel.appendChild(el('label', { class: 'custom' }, ['or', custom, plural(c.unit.label, 2)]));
    panel.appendChild(totalBox);
    panel.appendChild(railsBox);
    if (c.ran.length) {
      var ul = el('ul');
      c.ran.forEach(function (r) {
        ul.appendChild(el('li', { text: (r.date ? r.date + ': ' : '') + r.what + (r.units ? ' (' + r.units + ' ' + plural(c.unit.label, r.units) + ')' : '') }));
      });
      panel.appendChild(el('div', { class: 'ran' }, [el('b', { text: 'What supporters’ compute ran' }), ul]));
    }
    panel.appendChild(el('div', { class: 'foot' }, [
      'Your payment goes straight to ' + c.name + ' on the service you pick. It’s a tip priced in compute, not provider credit. ',
      el('a', { href: CANONICAL_URL, target: '_blank', rel: 'noopener noreferrer', text: 'Buy Me Compute' })
    ]));
    draw();
    host.appendChild(panel);
    return panel;
  }

  /** Resolve a config from gh="user/repo" or flat attributes. Returns Promise<{ raw, source }>. */
  function loadConfig(get) {
    var gh = get('gh');
    if (gh) {
      var g = parseGh(gh);
      if (!g) return Promise.reject(new Error('gh must look like user/repo'));
      return fetch(ghRawUrl(gh), { credentials: 'omit' }).then(function (r) {
        if (!r.ok) throw new Error('No buymecompute.json found in github.com/' + gh + ' (' + r.status + ')');
        return r.json();
      }).then(function (raw) { return { raw: raw, source: g }; });
    }
    return Promise.resolve({ raw: fromFlat(get), source: null });
  }

  function shadowWith(host) {
    var shadow = host.attachShadow({ mode: 'open' });
    shadow.appendChild(el('style', { text: CSS }));
    return shadow;
  }

  /** Mount a button into `mount` (an element), or a floating one when mount is null. */
  function mountButton(mount, get, base) {
    var holder = el('span');
    var shadow = shadowWith(holder);
    var btn = el('button', { class: 'btn' + (mount ? '' : ' float'), type: 'button' });
    btn.innerHTML = ICON; // static markup above, never config
    btn.appendChild(document.createTextNode(str(get('label'), 40) || 'Buy me compute'));
    shadow.appendChild(btn);
    (mount || document.body).appendChild(holder);

    var ready = loadConfig(get).then(function (res) {
      var n = normalize(res.raw);
      if (!n.config || !Object.keys(n.config.pay).length) throw new Error(n.errors.join(' '));
      if (n.errors.length && root.console) root.console.warn('[buymecompute]', n.errors.join(' '));
      return { config: n.config, source: res.source };
    });
    ready.catch(function (e) {
      btn.disabled = true;
      btn.title = e.message;
      if (root.console) root.console.error('[buymecompute]', e.message);
    });

    var open = null;
    function close() {
      if (!open) return;
      open.remove(); open = null;
      document.removeEventListener('keydown', onKey, true);
      btn.focus();
    }
    function onKey(e) { if (e.key === 'Escape') close(); }
    btn.addEventListener('click', function () {
      ready.then(function (res) {
        if (open) return;
        open = el('div', { class: 'backdrop', on: { click: function (e) { if (e.target === open) close(); } } });
        renderPanel(open, res.config, { base: base, source: res.source, onClose: close });
        shadow.appendChild(open);
        document.addEventListener('keydown', onKey, true);
        var first = open.querySelector('.tier[aria-pressed=true]');
        if (first) first.focus();
      });
    });
    return { button: btn, ready: ready };
  }

  var api = {
    version: VERSION,
    canonicalUrl: CANONICAL_URL,
    RAILS: RAILS,
    normalize: normalize,
    fromFlat: fromFlat,
    parseGh: parseGh,
    ghRawUrl: ghRawUrl,
    payTarget: payTarget,
    targets: targets,
    warnings: warnings,
    money: money,
    plural: plural
  };

  if (typeof document !== 'undefined') {
    var script = document.currentScript;
    // Pinned copies live at <site>/v/<version>/widget.js; the site root is two levels up.
    var base = script && script.src ? new URL('.', script.src).href.replace(/v\/[^\/]+\/$/, '') : CANONICAL_URL;
    api.base = base;
    api.loadConfig = loadConfig;
    api.mountButton = function (mount, get) { return mountButton(mount, get, base); };
    api.renderPanel = function (host, c, opts) {
      var shadow = shadowWith(host);
      var wrap = el('div', { class: 'inline' });
      shadow.appendChild(wrap);
      return renderPanel(wrap, c, Object.assign({ base: base, inline: true }, opts));
    };

    // <script src=".../widget.js" data-gh="user/repo"></script> puts a button right after the tag.
    // data-float puts it in the bottom-right corner instead.
    if (script && (script.hasAttribute('data-gh') || script.hasAttribute('data-name'))) {
      var get = function (k) { return script.getAttribute('data-' + k); };
      var place = function () {
        var target = null;
        if (!script.hasAttribute('data-float')) {
          target = document.createElement('span');
          script.parentNode.insertBefore(target, script.nextSibling);
        }
        mountButton(target, get, base);
      };
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', place); else place();
    }
  }

  root.BuyMeCompute = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
