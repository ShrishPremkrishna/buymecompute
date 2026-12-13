/* Buy Me Compute landing page: drifting badges, pivot board, and glass optics. */
import { galleryBadgeImage } from './gallery/art.mjs?v=7';
import { mountBoard } from './pivot-board.mjs?v=3';
import { shapeCrystal } from './crystal.mjs?v=7';
import { createGallery, badgeName } from './gallery/catalog.mjs?v=7';

(function () {
  'use strict';

  var CFG = window.BMC_LANDING || {};
  var LINKS = CFG.links || { buy: 'pay/?demo', setup: 'start/' };
  var reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  var root = document.documentElement;

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* ---------- generated textures (canvas, made once) ---------- */

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

  // Van Gogh-ish swirling sky: short brush strokes following a flow field with two vortices.
  function starryTexture(density) {
    var W = 520, H = 320, r = canvas(W * density, H * density), c = r[0], g = r[1];
    g.scale(density, density);
    var sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0d2257'); sky.addColorStop(1, '#16367a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    var vort = [[W * 0.36, H * 0.34, 1], [W * 0.66, H * 0.42, -1], [W * 0.15, H * 0.18, 1]];
    function angle(x, y) {
      var a = Math.sin(x * 0.012) * 0.6 + Math.cos(y * 0.018) * 0.5;
      var vx = Math.cos(a), vy = Math.sin(a) * 0.35;
      for (var i = 0; i < vort.length; i++) {
        var dx = x - vort[i][0], dy = y - vort[i][1], d2 = dx * dx + dy * dy, k = 5200 / (d2 + 1800);
        vx += -dy / Math.sqrt(d2 + 1) * k * vort[i][2]; vy += dx / Math.sqrt(d2 + 1) * k * vort[i][2];
      }
      return Math.atan2(vy, vx);
    }
    var pal = ['#1c3f94', '#2a58b5', '#3f72c9', '#6f9ee0', '#9fc4ec', '#cfe3f2', '#2a58b5', '#16367a'];
    g.lineCap = 'round';
    for (var s = 0; s < 2600; s++) {
      var x = Math.random() * W, y = Math.random() * H * 0.82;
      g.strokeStyle = pick(pal); g.lineWidth = rand(1.6, 3.2); g.globalAlpha = rand(0.55, 0.95);
      g.beginPath(); g.moveTo(x, y);
      for (var k = 0; k < 7; k++) { var a = angle(x, y); x += Math.cos(a) * 3.2; y += Math.sin(a) * 3.2; g.lineTo(x, y); }
      g.stroke();
    }
    // stars with halos
    g.globalAlpha = 1;
    [[0.08, 0.5, 9], [0.3, 0.12, 7], [0.52, 0.2, 10], [0.74, 0.12, 7], [0.92, 0.3, 8], [0.45, 0.6, 6]].forEach(function (s) {
      var x = s[0] * W, y = s[1] * H, rr = s[2];
      for (var i = 4; i > 0; i--) {
        g.beginPath(); g.arc(x, y, rr + i * 4, 0, 7);
        g.strokeStyle = i % 2 ? 'rgba(244,226,120,.55)' : 'rgba(190,220,240,.45)'; g.lineWidth = 2.4; g.stroke();
      }
      var gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, '#fffbe0'); gr.addColorStop(0.6, '#f6d955'); gr.addColorStop(1, '#e0a92c');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill();
    });
    // crescent moon
    var mx = W * 0.86, my = H * 0.16;
    for (var i2 = 5; i2 > 0; i2--) { g.beginPath(); g.arc(mx, my, 20 + i2 * 5, 0, 7); g.strokeStyle = 'rgba(245,215,90,' + (0.12 * i2) + ')'; g.lineWidth = 3; g.stroke(); }
    g.fillStyle = '#f7d44a'; g.beginPath(); g.arc(mx, my, 20, 0, 7); g.fill();
    g.fillStyle = '#e8a630'; g.beginPath(); g.arc(mx + 8, my - 5, 16, 0, 7); g.fill();
    // hills and a dark cypress
    g.fillStyle = '#0f2440';
    g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.8);
    for (var hx = 0; hx <= W; hx += 20) g.lineTo(hx, H * 0.8 + Math.sin(hx * 0.02) * 10 - hx * 0.03);
    g.lineTo(W, H); g.fill();
    g.strokeStyle = '#0a1a12'; g.lineCap = 'round';
    for (var cy = 0; cy < 60; cy++) {
      var t = cy / 60, w = (1 - t) * 26 + 3, yy = H - t * H * 0.92;
      g.lineWidth = rand(3, 6); g.strokeStyle = cy % 3 ? '#0c2216' : '#1d3a1f';
      g.beginPath(); g.moveTo(W * 0.08 - w * rand(0.4, 1), yy); g.quadraticCurveTo(W * 0.08, yy - 14, W * 0.08 + w * rand(0.4, 1), yy + 4); g.stroke();
    }
    return density > 1 ? c.toDataURL() : c.toDataURL('image/jpeg', 0.86);
  }

  function matrixTexture(density) {
    var W = 240, H = 160, r = canvas(W * density, H * density), c = r[0], g = r[1];
    g.scale(density, density);
    g.fillStyle = '#020a04'; g.fillRect(0, 0, W, H);
    g.font = '12px "Geist Mono", ui-monospace, monospace';
    var chars = '01アイウエオカキクケコサシスセソ$#{}<>=';
    for (var x = 4; x < W; x += 12) {
      var head = rand(0, H), len = rand(40, 150);
      for (var y = 0; y < H; y += 13) {
        var d = (head - y + H) % H;
        var a = d < len ? 1 - d / len : 0.06;
        g.fillStyle = d < 13 ? 'rgba(210,255,220,' + a + ')' : 'rgba(40,255,110,' + a * 0.9 + ')';
        g.fillText(pick(chars.split('')), x, y);
      }
    }
    return c.toDataURL('image/png');
  }

  function topoTexture(density) {
    var W = 300 * density, H = 190 * density;
    var r = canvas(W, H), c = r[0], g = r[1], img = g.createImageData(W, H), d = img.data;
    for (var row = 0; row < H; row++) for (var col = 0; col < W; col++) {
      var x = col / density, y = row / density;
      var v = Math.sin(x * 0.021 + Math.sin(y * 0.03) * 1.6) + Math.cos(y * 0.025 - Math.sin(x * 0.017) * 1.3) +
        0.5 * Math.sin((x + y) * 0.04) + 0.9 * Math.exp(-((x - 200) * (x - 200) + (y - 70) * (y - 70)) / 2600) * 3;
      var f = (v * 3.2) % 1; if (f < 0) f += 1;
      var line = f < 0.07 ? 1 : 0, major = ((v * 3.2) % 5 + 5) % 5 < 0.12;
      var i = (row * W + col) * 4;
      d[i] = 236 - line * (major ? 120 : 80); d[i + 1] = 226 - line * (major ? 140 : 95); d[i + 2] = 203 - line * (major ? 160 : 110); d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  var textures = { starry: starryTexture, matrix: matrixTexture, topo: topoTexture };
  var made = new Set();
  function prepareTexture(id) {
    var key = id === 'moon' ? 'starry' : id;
    if (!textures[key] || made.has(key)) return;
    root.style.setProperty('--tex-' + key, 'url(' + textures[key](sourceArt ? 3 : 1) + ')');
    made.add(key);
  }

  /* ---------- sticker designs ---------- */

  var uid = 0;
  function starPoints(n, r1, r2) {
    var p = [];
    for (var i = 0; i < n * 2; i++) {
      var a = Math.PI * i / n - Math.PI / 2, r = i % 2 ? r2 : r1;
      p.push((50 + Math.cos(a) * r).toFixed(1) + '% ' + (50 + Math.sin(a) * r).toFixed(1) + '%');
    }
    return 'polygon(' + p.join(',') + ')';
  }
  function barcode() {
    var x = 0, s = '';
    while (x < 118) { var w = pick([1, 1, 1.5, 2, 3]); if (Math.random() < 0.62) s += '<rect x="' + x + '" width="' + w + '" height="34"/>'; x += w + pick([1, 1, 1.5, 2]); }
    return '<svg viewBox="0 0 120 34" preserveAspectRatio="none">' + s + '</svg>';
  }
  function seal(fill, ink, bolt) {
    var id = 'sp' + (uid++);
    return '<svg viewBox="0 0 120 120"><defs><path id="' + id + '" d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0"/></defs>' +
      '<circle cx="60" cy="60" r="59" fill="' + fill + '"/><circle cx="60" cy="60" r="33" fill="none" stroke="' + ink + '" stroke-opacity=".35"/>' +
      '<g class="spin"><text font-family="Geist Mono, monospace" font-weight="600" font-size="10.5" fill="' + ink + '"><textPath href="#' + id + '" textLength="280" lengthAdjust="spacing">BUY ME COMPUTE • BUY ME COMPUTE • </textPath></text></g>' +
      '<path d="M64 36 47 63h12l-4 21 17-28H60z" fill="' + bolt + '"/></svg>';
  }

  var D = {
    term: function () { return '<div class="win"><i></i><i></i><i></i><b>zsh</b></div><pre><em>$</em> buy --me compute\n<span>✓ 1× H100-hour queued</span>\n<em>$</em> <u></u></pre>'; },
    termlight: function () { return '<div class="win"><i></i><i></i><i></i></div><pre><b>~/dev</b> npx buy-me-compute\n<span>→ thanks, compute acquired</span></pre>'; },
    gpu: function () { return '<div class="fans"><div class="fan"><i></i></div><div class="fan"><i></i></div></div><div class="plate"><b>BUY ME COMPUTE</b><span>80GB</span></div>'; },
    pcb: function () {
      return '<svg viewBox="0 0 220 104"><rect width="220" height="104" rx="9" fill="#0b5a3a"/><rect x="4" y="4" width="212" height="96" rx="7" fill="none" stroke="#0e7048" stroke-width="2"/>' +
        '<g fill="none" stroke="#d6a93a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18h36l10 10h44l8-8h24"/><path d="M14 88h50l12-12h44l10 10h30"/><path d="M206 20h-26l-10 10v14"/><path d="M206 86h-24"/><path d="M150 30v-12"/></g>' +
        '<g fill="#e8c460"><circle cx="14" cy="18" r="4"/><circle cx="14" cy="88" r="4"/><circle cx="136" cy="20" r="4"/><circle cx="206" cy="20" r="4"/><circle cx="206" cy="86" r="4"/><circle cx="150" cy="16" r="3.4"/><circle cx="170" cy="46" r="3.4"/></g>' +
        '<rect x="160" y="54" width="38" height="24" rx="2" fill="#151515"/><g stroke="#cfcfcf" stroke-width="1.6"><path d="M164 54v-4M170 54v-4M176 54v-4M182 54v-4M188 54v-4M194 54v-4M164 78v4M170 78v4M176 78v4M182 78v4M188 78v4M194 78v4"/></g>' +
        '<text x="16" y="56" fill="#f4f1e8" font-family="Space Mono, monospace" font-weight="700" font-size="15.5">BUY ME</text><text x="16" y="73" fill="#f4f1e8" font-family="Space Mono, monospace" font-weight="700" font-size="15.5">COMPUTE</text>' +
        '<text x="164" y="69" fill="#bbb" font-family="Space Mono, monospace" font-size="7">U1</text></svg>';
    },
    cpu: function () { return '<div class="die"><div class="ihs"><b>BMC‑9000</b><span>BUY ME COMPUTE</span><small>made of sand · 2026</small></div></div>'; },
    neonp: function () { return '<span>BUY ME<br>COMPUTE</span>'; },
    neonc: function () { return '<span>buy me compute</span>'; },
    pixel: function () { return '<b>▶ BUY ME COMPUTE</b><span>INSERT COIN</span>'; },
    hp: function () { return '<b>BUY ME COMPUTE</b><div class="row"><span>GPU</span><div class="bar"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i class="e"></i><i class="e"></i><i class="e"></i></div></div><small>LV 99 · HP LOW</small>'; },
    keycap: function () { return '<div class="top"><b>⌘</b><span>buy me<br>compute</span></div>'; },
    enter: function () { return '<div class="top"><span>BUY ME COMPUTE</span><b>↵</b></div>'; },
    floppy: function () { return '<div class="shutter"><i></i></div><div class="label"><span>buy_me_compute.exe</span></div>'; },
    receipt: function () { return '<pre><b>COMPUTE MART</b>\n- - - - - - - - - -\n1× H100-HOUR   2.50\n1× GOOD VIBES   0.00\n- - - - - - - - - -\nTOTAL         $2.50\n\n<b>BUY ME COMPUTE</b>\n  thank you &lt;3</pre>'; },
    barcode: function () { return barcode() + '<span>BUY-ME-COMPUTE · 0 42069 13370</span>'; },
    json: function () { return '<div class="tab">bmc.json</div><pre>{\n  <k>"buy"</k>: <s>"me"</s>,\n  <k>"compute"</k>: <n>true</n>,\n  <k>"gpus"</k>: <n>8</n>\n}</pre>'; },
    jupyter: function () { return '<pre><i>In [1]:</i> buy_me(compute=<n>True</n>)\n<o>Out[1]:</o> ✓ 1 GPU-hour</pre>'; },
    winerr: function () { return '<div class="bar"><span>compute.exe</span><i>×</i></div><div class="body"><div class="x">×</div><p>Not enough compute<br>to continue.</p></div><div class="btns"><span>Buy Me Compute</span></div>'; },
    progress: function () { return '<div class="lbl"><span>buy me compute</span><b>87%</b></div><div class="pt"><i></i></div><small>computing… ETA: your support</small>'; },
    glitch: function () { return '<span data-t="BUY ME COMPUTE">BUY ME COMPUTE</span>'; },
    matrix: function () { return '<span>buy_me_compute()</span>'; },
    blueprint: function () { return '<span class="t">buy me compute</span><div class="dim"><i></i><span>2.50 usd</span><i></i></div><small>sheet 1/1 · rev a</small>'; },
    scope: function () { return '<svg viewBox="0 0 200 90"><rect width="200" height="90" rx="8" fill="#03140b"/><g stroke="#1b4a30" stroke-width="1"><path d="M0 22.5h200M0 45h200M0 67.5h200M40 0v90M80 0v90M120 0v90M160 0v90"/></g><path d="M0 45 C 12 5, 25 5, 33 45 S 54 85, 66 45 S 88 5, 100 45 S 122 85, 133 45 S 155 5, 166 45 S 188 85, 200 45" fill="none" stroke="#38ff8b" stroke-opacity=".25" stroke-width="7"/><path d="M0 45 C 12 5, 25 5, 33 45 S 54 85, 66 45 S 88 5, 100 45 S 122 85, 133 45 S 155 5, 166 45 S 188 85, 200 45" fill="none" stroke="#b9ffd6" stroke-width="1.8"/><text x="10" y="82" fill="#5dffa0" font-family="Geist Mono, monospace" font-size="8.5">BUY ME COMPUTE · 2.5 GHz</text></svg>'; },
    htop: function () { return '<pre>CPU[<g>||||||||||||</g><r>|||</r> 98%]\nGPU[<g>||||||||||||</g><r>||||</r>100%]\nMem[<y>||||||||</y>      54G]\n<b>need: BUY ME COMPUTE</b></pre>'; },
    ascii: function () { return '<pre>+------------------+\n|  BUY ME COMPUTE  |\n+------------------+\n&gt; _</pre>'; },
    badge: function () { return '<img src="badge.svg" alt="" draggable="false">'; },
    coin: function () { return '<div class="face"><b>1M</b><span>TOKENS</span><small>buy me compute</small></div>'; },
    hex: function () { return '<div class="o"><div class="in"><b>BUY ME<br>COMPUTE</b></div></div>'; },
    progressring: function () { return '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" fill="#0c0f16"/><circle cx="50" cy="50" r="38" fill="none" stroke="#1d2433" stroke-width="7"/><circle cx="50" cy="50" r="38" fill="none" stroke="url(#rg' + uid + ')" stroke-width="7" stroke-linecap="round" stroke-dasharray="225 239" transform="rotate(-90 50 50)"/><defs><linearGradient id="rg' + (uid++) + '"><stop offset="0" stop-color="#5eead4"/><stop offset="1" stop-color="#a78bfa"/></linearGradient></defs><text x="50" y="49" text-anchor="middle" fill="#fff" font-family="Geist, sans-serif" font-weight="650" font-size="17">94%</text><text x="50" y="63" text-anchor="middle" fill="#8a93a6" font-family="Geist Mono, monospace" font-size="6.4">BUY ME COMPUTE</text></svg>'; },
    holo: function () { return '<span>BUY ME COMPUTE</span>'; },
    chrome: function () { return '<i>✦</i><span>BUY ME<br>COMPUTE</span><i>✧</i>'; },
    nabla: function () { return '<span>BUY ME<br>COMPUTE</span>'; },
    diecut: function () { return '<span>buy me<br>compute</span>'; },
    aurora: function () { return '<span>Buy me compute</span><i>→</i>'; },
    glasspill: function () { return '<i></i><span>buy me compute</span>'; },
    brutal: function () { return '<span>BUY ME COMPUTE →</span>'; },
    caution: function () { return '<span>COMPUTE REQUIRED · BUY ME COMPUTE</span>'; },
    starburst: function () { return '<div class="b" style="clip-path:' + starPoints(14, 50, 41) + '"><span>Buy me<br>compute!</span></div>'; },
    seal: function () { return seal('#101113', '#e9ff5b', '#e9ff5b'); },
    seal2: function () { return seal('#e5372b', '#fff4e6', '#ffd23f'); },
    stamp: function () { return '<div class="in"><small>RÉPUBLIQUE DU CALCUL</small><svg viewBox="0 0 60 40"><rect x="14" y="6" width="32" height="28" rx="3" fill="#1b2238"/><rect x="20" y="12" width="20" height="16" rx="1.5" fill="#f2b84b"/><g stroke="#1b2238" stroke-width="2"><path d="M18 2v4M24 2v4M30 2v4M36 2v4M42 2v4M18 34v4M24 34v4M30 34v4M36 34v4M42 34v4M10 10h4M10 16h4M10 22h4M10 28h4M46 10h4M46 16h4M46 22h4M46 28h4"/></g></svg><b>BUY ME COMPUTE</b><em>1 GPU·h</em></div>'; },
    ticket: function () { return '<div class="main"><small>ADMIT ONE</small><b>BUY ME COMPUTE</b><span>1 GPU-HOUR · SEAT ∞</span></div><div class="stub"><span>No. 0042</span></div>'; },
    postit: function () { return '<span>pls buy me<br>compute :)</span>'; },
    cassette: function () { return '<div class="lab"><span>compute mix vol.1</span><div class="win"><i></i><i></i></div></div><div class="foot"></div>'; },
    facts: function () { return '<b class="h">Compute Facts</b><div class="r">Serving size <b>1 GPU-hour</b></div><div class="thick"></div><div class="r"><b>Calories</b> <b>0</b></div><div class="r">FLOPs <span>3.6e18</span></div><div class="r">Vibes <span>200%</span></div><div class="r">Server <span>0g</span></div><small>BUY ME COMPUTE</small>'; },
    paper: function () { return '<small>arXiv:2612.00042</small><b>Buy Me Compute Is All You Need</b><span>S. Premkrishna · et al.</span><div class="l"></div><div class="l"></div><div class="l s"></div>'; },
    cloud: function () { return '<span>buy me (cloud) compute</span>'; },
    starry: function () { return '<div class="paint"><span>Buy me compute</span></div>'; },
    moon: function () { return '<span>buy me<br>compute</span>'; },
    vapor: function () { return '<div class="sun"></div><div class="floor"></div><span>B U Y &nbsp;M E<br>C O M P U T E</span><small>計算機</small>'; },
    riso: function () { return '<i class="dot"></i><div class="ink"><span class="a">BUY ME<br>COMPUTE</span><span class="b">BUY ME<br>COMPUTE</span></div><small>2-colour riso \u00b7 ed. of \u221e</small>'; },
    riso2: function () { return '<i></i><span>compute?</span>'; },
    bauhaus: function () { return '<i class="c"></i><i class="q"></i><i class="t"></i><i class="bar"></i><span>buy me<br>compute</span>'; },
    swiss: function () { return '<b>Buy<br>Me<br>Compute</b><small>01<br>static<br>no server<br>MIT</small>'; },
    pop: function () { return '<div class="bubble"><span>BUY ME COMPUTE!</span></div>'; },
    topo: function () { return '<span>buy me compute</span><small>elev. 2.5 GPU-h</small>'; },
    seigaiha: function () { return '<span>buy me compute</span>'; }
  };
  var IDS = Object.keys(D);

  var DEPTH = new Set(['gpu', 'pcb', 'cpu', 'keycap', 'enter', 'floppy', 'coin', 'hex',
    'progressring', 'cassette', 'glasspill', 'starry', 'moon', 'holo', 'neonp', 'neonc']);
  var params = new URLSearchParams(location.search);

  function artwork(id) {
    prepareTexture(id);
    var art = document.createElement('div');
    art.className = 'st s-' + id;
    art.innerHTML = D[id]();
    return art;
  }

  function stickerArt(id, fontSize, selected = false) {
    if (sourceArt) return artwork(id); // The original artwork also supplies the asset renderer.
    var image = document.createElement('img');
    var art = galleryBadgeImage(id);
    image.className = 'gallery-art';
    image.alt = '';
    image.width = art.width;
    image.height = art.height;
    var width = Math.min(280, innerWidth * .78, art.width * fontSize / 13);
    image.style.width = width + 'px';
    image.decoding = 'async';
    image.loading = selected ? 'eager' : 'lazy';
    image.draggable = false;
    if (selected && art.srcset) image.srcset = art.srcset;
    if (!selected && art.previewSrcset) {
      image.sizes = width + 'px';
      image.srcset = art.previewSrcset;
    }
    image.src = art.src;
    return image;
  }

  var badge = params.get('badge');
  if (IDS.includes(badge)) {
    var repo = params.get('gh') || '';
    var checkout = new URL('pay/', location.href);
    checkout.search = /^[\w-]+\/[\w.-]+$/.test(repo) && repo !== 'you/repo'
      ? new URLSearchParams({ gh: repo }) : '?demo';
    var link = document.createElement('a');
    link.className = 'embedded-badge';
    link.href = checkout.href;
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-label', 'Buy Me Compute (' + badge + ' badge)');
    link.appendChild(artwork(badge));
    root.classList.add('embed-mode');
    document.body.appendChild(link);
    return;
  }

  /* ---------- the drifting field ---------- */

  var field = document.getElementById('field');
  var lanes = [];
  var builtWidth = 0, builtHeight = 0;
  var builtReduced = false;
  var sheetMode = params.has('stickers');
  var sourceArt = sheetMode && params.has('source-art');
  var active = null;

  // No remote script, API counter, or request to GitHub before activation.
  if (!sheetMode && /^[a-z0-9-]+\/[a-z0-9_-][a-z0-9_.-]*$/i.test(CFG.publicRepository)) {
    const star = document.getElementById('star-link');
    star.href = 'https://github.com/' + CFG.publicRepository;
    star.hidden = false;
  }

  // Reuse this tab's choice of public artwork, while independently varying
  // lane positions, angles, speed and phase on every visit. No tracking ID.
  function stickerOrder() {
    const key = 'bmc-sticker-order';
    try {
      const list = JSON.parse(sessionStorage.getItem(key));
      if (Array.isArray(list) && list.length === IDS.length && new Set(list).size === IDS.length &&
          list.every(id => IDS.includes(id))) return list;
    } catch {}
    const list = shuffle(IDS);
    try { sessionStorage.setItem(key, JSON.stringify(list)); } catch {}
    return list;
  }
  const overscan = 150;

  // Animate individual raised stickers only while they can be seen.
  var visible = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      entry.target.classList.toggle('in-view', entry.isIntersecting);
    });
  }, { rootMargin: '80px' });

  function makeSticker(id, interactive, fontSize = 13) {
    var pin = document.createElement('div');
    pin.className = 'sticker' + (DEPTH.has(id) ? ' raised' : '');
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'sticker-front';
    button.dataset.badge = id;
    button.setAttribute('aria-label', 'Flip ' + id + ' badge');
    button.setAttribute('aria-expanded', 'false');
    button.tabIndex = interactive ? 0 : -1;
    var art = stickerArt(id, fontSize);
    art.setAttribute('aria-hidden', 'true');
    button.appendChild(art);
    pin.appendChild(button);
    if (!interactive) {
      var straight = /term|json|jupyter|htop|ascii|progress|winerr|badge|scope/.test(id);
      pin.style.setProperty('--r', rand(straight ? -3 : -9, straight ? 3 : 9).toFixed(1) + 'deg');
      pin.style.setProperty('--x', rand(-12, 12).toFixed(0) + 'px');
      pin.style.setProperty('--gap', rand(1.35, 3.8).toFixed(2) + 'em');
      pin.style.setProperty('--tilt-delay', rand(-12, 0).toFixed(2) + 's');
    }
    return pin;
  }

  function build() {
    builtWidth = window.innerWidth;
    builtHeight = window.innerHeight;
    builtReduced = reduceMQ.matches;
    var count = Math.max(2, Math.min(12, Math.round(builtWidth / 248)));
    var width = builtWidth / count;
    var base = Math.min(13, width / 19.5);
    var pool = stickerOrder(), next = 0;
    var need = builtHeight + (builtReduced ? 0 : overscan);
    var fragment = document.createDocumentFragment();
    visible.disconnect();
    lanes = [];

    for (var i = 0; i < count; i++) {
      var lane = document.createElement('div');
      lane.className = 'lane';
      var depth = rand(0.86, 1.08);
      lane.style.left = (i * width).toFixed(1) + 'px';
      lane.style.width = width.toFixed(1) + 'px';
      var fontSize = Math.min(13, base * depth);
      lane.style.fontSize = fontSize + 'px';
      lane.style.opacity = (0.72 + (depth - 0.86)).toFixed(2);
      var track = document.createElement('div');
      track.className = 'track';
      var copy = document.createElement('div');
      copy.className = 'copy';
      track.appendChild(copy);
      lane.appendChild(track);
      fragment.appendChild(lane);
      lanes.push({ track: track, copy: copy, fontSize: fontSize, speed: rand(16, 34) * depth, phase: Math.random() });
    }
    field.replaceChildren(fragment);

    // Measure all columns together, then add the next row in a single write pass.
    var short = lanes;
    while (short.length) {
      short.forEach(function (lane) {
        if (next === pool.length) { pool = shuffle(IDS); next = 0; }
        lane.copy.appendChild(makeSticker(pool[next++], false, lane.fontSize));
      });
      short = short.filter(function (lane) { return lane.copy.offsetHeight < need; });
    }
    if (builtReduced) return;
    lanes.forEach(function (lane) {
      var repeat = lane.copy.cloneNode(false);
      Array.from(lane.copy.children).forEach(function (pin) {
        var clone = pin.cloneNode(false);
        var front = pin.firstElementChild.cloneNode(false);
        var art = stickerArt(front.dataset.badge, lane.fontSize);
        art.setAttribute('aria-hidden', 'true');
        front.appendChild(art);
        clone.appendChild(front);
        repeat.appendChild(clone);
      });
      lane.track.appendChild(repeat);
    });
    field.querySelectorAll('.sticker').forEach(function (pin) { visible.observe(pin); });
    measure();
  }

  function measure() {
    var heights = lanes.map(function (lane) { return lane.copy.offsetHeight; });
    lanes.forEach(function (lane, i) {
      var h = heights[i], duration = h / lane.speed;
      lane.track.style.setProperty('--h', h + 'px');
      lane.track.style.setProperty('--o', lane.phase);
      lane.track.style.animationDuration = duration.toFixed(2) + 's';
      lane.track.style.animationDelay = (-lane.phase * duration).toFixed(2) + 's';
    });
  }

  if (sheetMode) {
    root.classList.add('sheet-mode');
    document.querySelector('a[href="?stickers"]').setAttribute('aria-current', 'page');
  }
  if (sheetMode && !sourceArt) {
    document.title = 'Badge gallery · Buy Me Compute';
    document.body.classList.add('product');
    document.getElementById('sticker-inspector').before(createGallery());
  } else if (sourceArt) {
    var sheet = document.createElement('main');
    sheet.className = 'sheet';
    var heading = document.createElement('h1');
    heading.className = 'sr';
    heading.textContent = 'Buy Me Compute badges';
    sheet.appendChild(heading);
    IDS.forEach(function (id) {
      var cell = document.createElement('figure');
      var caption = document.createElement('figcaption');
      caption.textContent = id;
      cell.append(makeSticker(id, true), caption);
      sheet.appendChild(cell);
    });
    document.body.appendChild(sheet);
  } else {
    build();
  }

  /* ---------- badge flip and setup ---------- */

  var inspector = document.getElementById('sticker-inspector');
  var mounted = inspector.querySelector('.mounted-art');
  shapeCrystal(inspector, inspector.querySelector('.glass-rim'));
  var add = document.getElementById('add-badge');

  // Assets have different transparent margins. Locate the top of the actual
  // sticker beneath the tape, ignoring shadows and empty space in the PNG.
  function mountArtwork(id) {
    const image = stickerArt(id, 13, true);
    mounted.style.removeProperty('--tape-edge');
    mounted.replaceChildren(image);
    if (!(image instanceof HTMLImageElement)) return;
    image.decode().then(() => {
      if (mounted.firstChild !== image) return;
      const [, context] = canvas(48, 96);
      context.drawImage(image, 0, 0, 48, 96);
      const pixels = context.getImageData(14, 0, 20, 96).data;
      for (let y = 0; y < 48; y++) {
        let opaque = 0;
        for (let x = 0; x < 20; x++) {
          if (pixels[(y * 20 + x) * 4 + 3] > 160) opaque++;
        }
        if (opaque >= 6) {
          mounted.style.setProperty('--tape-edge', (y / 96 * 100) + '%');
          break;
        }
      }
    }).catch(() => {}); // The glass and Add link also work without a pixel read.
  }


  function placeInspector() {
    var rect = active.button.getBoundingClientRect();
    var width = inspector.offsetWidth, height = inspector.offsetHeight;
    inspector.style.left = Math.max(12, Math.min(innerWidth - width - 12, rect.x + (rect.width - width) / 2)) + 'px';
    inspector.style.top = Math.max(12, Math.min(innerHeight - height - 12, rect.y + (rect.height - height) / 2)) + 'px';
  }

  function releaseSticker() {
    inspector.hidden = true;
    if (!active) return;
    active.button.setAttribute('aria-expanded', 'false');
    active.button.classList.remove('picked');
    active.lane?.classList.remove('held');
    active = null;
    refreshField();
  }

  function closeSticker(restoreFocus) {
    if (!active) return;
    var button = active.button;
    inspector.classList.remove('flipped');
    add.inert = true;
    if (restoreFocus) {
      var focusTarget = active.lane ? document.querySelector('a[href="?stickers"]') : button;
      focusTarget.focus({ preventScroll: true });
    }
    releaseSticker();
  }

  function flipSticker(button, keyboard) {
    if (active?.button === button && inspector.classList.contains('flipped')) {
      closeSticker(true);
      return;
    }
    closeSticker(false);
    var lane = button.closest('.lane');
    active = { button: button, lane: lane };
    lane?.classList.add('held');
    var id = button.dataset.badge;
    mountArtwork(id);
    inspector.classList.toggle('from-pointer', !keyboard);
    button.setAttribute('aria-expanded', 'true');
    button.classList.add('picked');
    inspector.setAttribute('aria-label', badgeName(id) + ' badge');
    var destination = new URL(LINKS.setup, location.href);
    destination.searchParams.set('badge', id);
    add.href = destination.href;
    // Keep the Add link beside its opener in the catalog tab order.
    if (sheetMode) button.after(inspector);
    inspector.hidden = false;
    placeInspector();
    inspector.classList.add('flipped');
    add.inert = false;
    add.focus({ preventScroll: true });
  }

  field.addEventListener('pointerdown', function (event) {
    if (event.target.closest('.sticker-front')) event.preventDefault();
  });
  window.addEventListener('resize', function () {
    if (active) placeInspector();
  });
  if (sheetMode) window.addEventListener('scroll', function () {
    if (!active) return;
    const rect = active.button.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight) closeSticker(false);
    else placeInspector();
  }, { passive: true });
  document.addEventListener('click', function (event) {
    var button = event.target.closest('.sticker-front');
    if (button) flipSticker(button, event.detail === 0);
    else if (!event.target.closest('#sticker-inspector')) closeSticker(false);
  });
  inspector.addEventListener('focusout', function (event) {
    if (sheetMode && active && event.relatedTarget && !inspector.contains(event.relatedTarget)) closeSticker(false);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && active) {
      event.preventDefault();
      closeSticker(true);
    }
  });
  window.addEventListener('pagehide', function () { closeSticker(false); });

  var cta = document.getElementById('cta');
  cta.href = LINKS[CFG.mainButton] || LINKS.setup;
  if (sheetMode) return;

  const row = mountBoard(document.getElementById('slot'), reduceMQ);
  reduceMQ.addEventListener('change', refreshField);

  /* ---------- glass optics ---------- */

  var lens = document.querySelector('.glass-lens');
  shapeCrystal(lens, document.querySelector('.glass-rim'), row);
  var transparencyMQ = window.matchMedia('(prefers-reduced-transparency: reduce)');
  var glass;

  function syncGlass() {
    if (transparencyMQ.matches) {
      glass?.destroy();
      glass = null;
    } else if (!glass && window.liquidGlass) {
      glass = window.liquidGlass(lens, {
        scale: -38, chroma: .68, border: .032, mapBlur: 7,
        blur: 1.05, saturate: .91, fallbackBlur: 1.1
      });
    }
  }
  // The CSS material is available before the local lens loads and when it cannot load.
  import('./vendor/liquid-glass-98ed97b/liquid-glass.js').then(syncGlass).catch(() => {});
  transparencyMQ.addEventListener('change', syncGlass);

  var resizeTimer;
  window.addEventListener('resize', function () {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(refreshField, 160);
  });

  function refreshField() {
    if (!sheetMode && !active && (builtReduced !== reduceMQ.matches ||
        Math.abs(innerWidth - builtWidth) > 40 || Math.abs(innerHeight - builtHeight) > overscan)) build();
  }
})();
