import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planTurn, scheduleTurns } from '../site/pivot-board.mjs';
import { flapColumns, flapLetters, flapPhrases } from '../site/flap-phrases.mjs';

test('all rotating phrases fit the single 18-cell board without truncation', () => {
  assert.equal(flapColumns, 18);
  assert.equal(flapPhrases.length, 31);
  for (const phrase of flapPhrases) {
    const letters = flapLetters(phrase);
    assert.equal(letters.length, flapColumns);
    assert.equal(letters.join('').trim(), phrase);
    const first = letters.findIndex(letter => letter !== ' ');
    const last = letters.findLastIndex(letter => letter !== ' ');
    assert.ok(Math.abs(first - (letters.length - last - 1)) <= 1, phrase);
  }
});

test('scattered departures accelerate into a bounded full-board turn for every idea', () => {
  let seed = 13;
  const next = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 2 ** 32;
  for (const phrase of flapPhrases) {
    const letters = flapLetters(phrase);
    for (const random of [() => 0, () => .999999, next, next, next]) {
      const plan = planTurn(letters, random);
      const order = plan.map((timing, i) => ({ ...timing, i })).sort((a, b) => a.delay - b.delay);
      assert.equal(order.length, flapColumns);
      assert.equal(order[0].delay, 0);
      assert.ok(order[1].delay >= 90 && order[2].delay < 190 && order[3].delay > 190);
      const first = order.slice(0, 3).map(t => t.i);
      assert.ok(first.every(i => letters[i] !== ' '));
      assert.ok(Math.abs(first[0] - first[1]) >= 5);
      assert.ok(first.slice(0, 2).every(i => Math.abs(first[2] - i) >= 2));
      assert.ok(order.filter(t => t.delay < 365).length >= 8);
      assert.ok(order.at(-1).delay < 550);
      assert.ok(order.at(-1).delay - order.at(-5).delay < order[1].delay);
      const end = Math.max(...plan.map(t => t.delay + t.duration));
      assert.ok(end > 1350 && end < 1600);
    }
  }
});

test('new draws can change the leaders and the landing order', () => {
  const letters = flapLetters('PROTEIN FOLDING');
  const a = planTurn(letters, () => .2);
  const b = planTurn(letters, () => .8);
  assert.notEqual(a.findIndex(t => !t.delay), b.findIndex(t => !t.delay));
  assert.notDeepEqual(a.map(t => t.duration), b.map(t => t.duration));
});

test('the opening turn runs immediately, then holds the first idea before advancing', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calls = [];
  const play = async initial => { calls.push(initial ? 'entrance' : 'advance'); };
  scheduleTurns(new EventTarget(), new EventTarget(), play, () => calls.push('settle'));
  assert.deepEqual(calls, ['entrance']);
  await Promise.resolve();
  t.mock.timers.tick(3399);
  assert.deepEqual(calls, ['entrance', 'settle']);
  t.mock.timers.tick(1);
  assert.deepEqual(calls, ['entrance', 'settle', 'advance']);
});

test('a background load waits for visibility and reduced motion bypasses the opening turn', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const prefersReduced of [true, false]) {
    const page = Object.assign(new EventTarget(), { hidden: true });
    const reduced = Object.assign(new EventTarget(), { matches: prefersReduced });
    const calls = [];
    scheduleTurns(page, reduced, first => calls.push(first), () => calls.push('static'));
    t.mock.timers.tick(5000);
    assert.deepEqual(calls, prefersReduced ? ['static'] : []);
    page.hidden = false;
    page.dispatchEvent(new Event('visibilitychange'));
    assert.deepEqual(calls, prefersReduced ? ['static', 'static'] : [true]);
  }
});

test('interruptions settle immediately and leave only one readable hold on resume', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const page = new EventTarget();
  const reduced = new EventTarget();
  const turns = [];
  let settled = 0;
  scheduleTurns(page, reduced, () => new Promise((resolve, reject) => {
    turns.push({ resolve, reject });
  }), () => settled++);
  const tick = ms => t.mock.timers.tick(ms);
  assert.equal(turns.length, 1);
  tick(490);
  page.hidden = true;
  page.dispatchEvent(new Event('visibilitychange'));
  assert.equal(settled, 1);
  turns[0].reject(new DOMException('Interrupted', 'AbortError'));
  await Promise.resolve();
  tick(10000);
  assert.equal(turns.length, 1);
  page.hidden = false;
  page.dispatchEvent(new Event('visibilitychange'));
  tick(3400);
  assert.equal(turns.length, 2);
  reduced.matches = true;
  reduced.dispatchEvent(new Event('change'));
  assert.equal(settled, 3);
  turns[1].resolve();
  await Promise.resolve();
  tick(10000);
  assert.equal(settled, 3);
  assert.equal(turns.length, 2);
  reduced.matches = false;
  reduced.dispatchEvent(new Event('change'));
  tick(3399);
  assert.equal(turns.length, 2);
  tick(1);
  assert.equal(turns.length, 3);
  turns[2].resolve();
  await Promise.resolve();
  assert.equal(settled, 5);
  tick(3400);
  assert.equal(turns.length, 4);
});
