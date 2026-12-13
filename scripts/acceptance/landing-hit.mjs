import assert from 'node:assert/strict';
import { flapPhrases } from '../../site/flap-phrases.mjs';

// Put a real gallery button across the chip boundary so randomized sticker
// positions and animation phases cannot make an overlap check pass by chance.
function placeOverlappingBadge() {
  const chip = document.getElementById('chip');
  const field = document.getElementById('field');
  const badge = field.querySelector('.sticker-front');
  const lane = badge.closest('.lane');
  const panel = chip.getBoundingClientRect();
  const heading = document.getElementById('title');
  const glyphs = document.createRange();
  glyphs.selectNodeContents(heading);
  const text = glyphs.getBoundingClientRect();
  const cta = document.getElementById('cta').getBoundingClientRect();
  const middle = Math.round(panel.left + panel.width / 2);
  const board = document.getElementById('slot').getBoundingClientRect();
  const halfway = Math.round(panel.top + panel.height / 2);
  const onText = Math.round(text.top + text.height / 2);
  lane.replaceChildren(badge);
  field.replaceChildren(lane);
  Object.assign(lane.style, {
    left: Math.max(0, panel.left - 20) + 'px',
    top: Math.max(0, panel.top - 16) + 'px',
    width: panel.width + Math.min(panel.left, 20) + 8 + 'px',
    height: panel.height + 20 + 'px'
  });
  Object.assign(badge.style, { width: '100%', height: '100%', transform: 'none' });
  window.lastLandingClick = null;
  document.addEventListener('click', event => {
    window.lastLandingClick = {
      trusted: event.isTrusted,
      chip: Boolean(event.target.closest('#chip')),
      badge: event.target.closest('.sticker-front')?.dataset.badge ?? null
    };
  }, { capture: true });
  return {
    badge: badge.dataset.badge,
    title: [middle, onText],
    aperture: [middle, Math.round(board.top + board.height / 2)],
    padding: [middle, Math.ceil(panel.top) + 6],
    rim: [Math.ceil(panel.left) + 3, halfway],
    corner: [Math.ceil(panel.left) + 2, Math.ceil(panel.top) + 2],
    exposed: [Math.ceil(panel.left) - 8, halfway],
    empty: [Math.ceil(panel.left) - 12, Math.ceil(panel.bottom) + 26],
    action: [Math.round(cta.left + cta.width / 2), Math.round(cta.top + cta.height / 2)],
    selection: [[Math.ceil(text.left) + 3, onText], [Math.floor(text.right) - 3, onText]]
  };
}

// Seek a real running pane through both edges and its clear reverse face.
// The assertions describe the allowed timing envelope, independent of the draw.
async function inspectSwing() {
  const slot = document.querySelector('#slot');
  const panes = [...slot.querySelectorAll('.pane')];
  const before = panes.map(p => p.querySelector('.letter').textContent);
  const until = performance.now() + 6500;
  while (!panes[0]?.getAnimations().length && performance.now() < until) {
    await new Promise(requestAnimationFrame);
  }
  const motions = panes.map(pane => pane.getAnimations()[0]);
  if (!motions.every(Boolean) || !motions.length) throw new Error('Missing pane motion');
  const timings = motions.map(a => {
    const { delay, duration } = a.effect.getTiming();
    return { delay, duration };
  });
  const incoming = panes.map(p => p.querySelector('.incoming').textContent);
  const target = incoming.join('').trim();
  const pane = panes[8];
  const shaft = pane.parentElement.querySelector('.shaft');
  const center = el => {
    const rect = el.getBoundingClientRect();
    return rect.top + rect.height / 2;
  };
  const pivot = center(shaft);
  const { delay, duration } = timings[8];
  const animations = slot.getAnimations({ subtree: true });
  animations.forEach(a => a.pause());
  let offset = 0;
  const angles = [];
  const faces = [];
  for (let i = 0; i <= 80; i++) {
    for (const animation of pane.getAnimations({ subtree: true })) {
      animation.currentTime = delay + duration * i / 80;
    }
    const normal = new DOMMatrix(getComputedStyle(pane).transform).m22;
    angles.push(normal);
    const incoming = Number(getComputedStyle(pane.querySelector('.incoming')).opacity);
    const outgoing = Number(getComputedStyle(pane.querySelector('.letter')).opacity);
    if (incoming !== 1 - outgoing) throw new Error('Letter faces overlap');
    if (faces.at(-1) !== incoming) {
      if (i && normal >= 0) throw new Error('Visible letter swap');
      faces.push(incoming);
    }
    offset = Math.max(offset, Math.abs(center(shaft) - pivot));
  }
  const origin = parseFloat(getComputedStyle(pane).transformOrigin.split(' ')[1]);
  const pivotError = Math.abs(origin - parseFloat(getComputedStyle(pane).height) / 2);
  animations.forEach(a => a.finish());
  await new Promise(requestAnimationFrame);
  return { before, incoming, target, after: slot.textContent.trim(), timings, angles, faces, offset, pivotError,
    remaining: slot.getAnimations({ subtree: true }).length };
}

export async function verifyLandingMotion(browser, url) {
  await browser('set', 'media', 'dark');
  await browser('open', url);
  await browser('snapshot', '-i');
  await browser('wait', '.pane', '--state', 'attached', '--timeout', '5000');
  const swing = JSON.parse(await browser('eval', '(' + inspectSwing + ')()'));
  assert.equal(swing.timings.length, 18);
  const leaders = swing.timings.flatMap(({delay}, i) => delay < 190 ? [i] : []);
  assert.equal(leaders.length, 3);
  const opening = !swing.before.join('').trim();
  const occupied = opening ? swing.incoming : swing.before;
  assert.ok(leaders.every(i => occupied[i].trim()));
  assert.ok(leaders.at(-1) - leaders[0] >= 5, 'The first turns must be scattered');
  assert.ok(swing.timings.every(({delay}) => delay >= 0 && delay < 550));
  const end = Math.max(...swing.timings.map(({delay, duration}) => delay + duration));
  assert.ok(end > 1350 && end < 1600);
  const back = swing.angles.findIndex(normal => normal < -.98);
  assert.ok(back > 0, 'A pane must fully expose its clear reverse face');
  for (const half of [swing.angles.slice(0, back), swing.angles.slice(back)]) {
    assert.ok(half.some(normal => Math.abs(normal) < .1), 'A pane must pass edge-on twice');
  }
  assert.deepEqual(swing.faces, [0, 1]);
  assert.ok(swing.offset < .1 && swing.pivotError < .1, 'The axle must stay fixed at mid-height');
  assert.equal(swing.angles.at(-1), 1, 'The inscribed face must land upright');
  if (opening) {
    assert.equal(swing.target, 'PROTEIN FOLDING');
  } else {
    const word = flapPhrases.indexOf(swing.before.join('').trim());
    assert.ok(word >= 0);
    assert.equal(swing.target, flapPhrases[(word + 1) % flapPhrases.length]);
  }
  assert.equal(swing.after, swing.target);
  assert.equal(swing.remaining, 0);
}

export async function verifyLandingHitTesting(browser, url) {
  const evalJson = async expression => JSON.parse(await browser('eval', expression));
  const clickAt = async ([x, y]) => {
    await browser('mouse', 'move', String(x), String(y));
    await browser('mouse', 'down', 'left');
    await browser('mouse', 'up', 'left');
    const click = await evalJson('window.lastLandingClick');
    assert.equal(click?.trusted, true, 'Expected a real coordinate click at ' + [x, y]);
    return click;
  };
  const state = () => evalJson(`({
    open: !document.getElementById('sticker-inspector').hidden,
    focused: document.activeElement?.id,
    destination: new URL(document.getElementById('add-badge').href).searchParams.get('badge')
  })`);

  await browser('set', 'viewport', '1100', '820', '1');
  await browser('set', 'media', 'reduced-motion');
  await browser('open', url);
  await browser('snapshot', '-i');
  await browser('wait', '#field .sticker-front', '--state', 'attached', '--timeout', '5000');
  assert.equal(await evalJson(`matchMedia('(prefers-reduced-motion: reduce)').matches &&
    document.querySelectorAll('#slot .pane').length === 18 &&
    document.getElementById('slot').textContent.trim() === 'PROTEIN FOLDING' &&
    document.getElementById('slot').getAnimations({ subtree: true }).length === 0`), true);
  const header = await evalJson(`(() => {
    const star = document.querySelector('#star-link');
    const nav = document.querySelector('header.top nav');
    return { repository: window.BMC_LANDING.publicRepository, hidden: star.hidden,
      href: star.getAttribute('href'), leftOfNav: star.nextElementSibling === nav &&
        star.getBoundingClientRect().right < nav.getBoundingClientRect().left,
      requests: performance.getEntriesByType('resource').filter(e => ['github.com', 'api.github.com'].includes(new URL(e.name, location.href).hostname)).length,
      previewOnly: [...document.querySelectorAll('.field img')].every(img =>
        !img.currentSrc || img.currentSrc.includes('/gallery/preview-v3/')) };
  })()`);
  assert.equal(header.requests, 0, 'The home page contacted GitHub without activation');
  assert.equal(header.previewOnly, true, 'The drifting field requested full artwork');
  if (header.repository) {
    assert.equal(header.href, 'https://github.com/' + header.repository);
    assert.ok(!header.hidden && header.leftOfNav);
  } else {
    assert.equal(header.href, null);
    assert.equal(header.hidden, true);
  }
  const probes = await evalJson('(' + placeOverlappingBadge + ')()');

  for (const area of ['title', 'padding', 'rim', 'aperture']) {
    const click = await clickAt(probes[area]);
    assert.equal(click.chip, true, area + ' passed the pointer through to ' + click.badge);
    assert.equal((await state()).open, false, area + ' opened a background badge');
  }

  const [[fromX, fromY], [toX, toY]] = probes.selection;
  await browser('mouse', 'move', String(fromX), String(fromY));
  await browser('mouse', 'down', 'left');
  await browser('mouse', 'move', String(toX), String(toY));
  await browser('mouse', 'up', 'left');
  assert.match(await evalJson('String(window.getSelection())'), /Buy Me Compute/);
  assert.equal((await state()).open, false, 'Selecting hero text opened a badge');

  for (const area of ['corner', 'exposed']) {
    const click = await clickAt(probes[area]);
    assert.equal(click.badge, probes.badge, area + ' blocked the exposed badge');
    assert.deepEqual(await state(), { open: true, focused: 'add-badge', destination: probes.badge });
    assert.equal(await evalJson(`(() => {
      const bounds = document.getElementById('sticker-inspector').getBoundingClientRect();
      return bounds.left >= 0 && bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight;
    })()`), true, 'Inspector must stay in the viewport');
    if (area === 'corner') await browser('press', 'Escape');
    else await clickAt(probes.empty);
    assert.equal((await state()).open, false, area + ' left the inspector open after dismissal');
  }

  await browser('mouse', 'move', ...probes.action.map(String));
  await browser('mouse', 'down', 'left');
  await browser('mouse', 'up', 'left');
  await browser('wait', '--url', '**/start/', '--timeout', '5000');
  await browser('wait', '.preset-button', '--timeout', '5000');
}
