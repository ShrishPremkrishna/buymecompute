'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../site/widget.js');

const base = { name: 'Ada', unit: { label: 'H100-hour', price: 2.5 }, tiers: [1, 4, 10], pay: { github: 'ada', paypal: 'adal', stripe: 'https://buy.stripe.com/test_abc123' } };

test('normalize keeps a good config', () => {
  const { config, errors } = B.normalize(base);
  assert.deepEqual(errors, []);
  assert.equal(config.name, 'Ada');
  assert.deepEqual(config.tiers, [1, 4, 10]);
  assert.equal(config.pay.stripe, 'https://buy.stripe.com/test_abc123');
});

test('normalize rejects bad handles, links and prices', () => {
  const { config, errors } = B.normalize({ name: 'x', unit: { price: -1 }, pay: { github: 'a b', paypal: 'x/../y', stripe: 'javascript:alert(1)' } });
  assert.equal(errors.length, 5); // price, github, paypal, stripe, no rail left
  assert.deepEqual(config.pay, {});
  assert.equal(B.normalize({ name: 'x', pay: { stripe: 'http://buy.stripe.com/a' } }).config.pay.stripe, undefined);
  assert.equal(B.normalize({ name: 'x', pay: { github: 'trailing-' } }).config.pay.github, undefined);
});

test('normalize strips control and bidi characters and caps length', () => {
  const { config } = B.normalize({ name: 'A‮B\n' + 'z'.repeat(100), pay: { paypal: 'a' } });
  assert.ok(!/[‮\n]/.test(config.name));
  assert.equal(config.name.length, 60);
});

test('normalize: tiers are deduped, sorted, capped at 4, whole numbers only', () => {
  assert.deepEqual(B.normalize({ name: 'x', tiers: '10, 1, 1, 2.5, 5, 3, 7', pay: { paypal: 'a' } }).config.tiers, [1, 3, 5, 7]);
});

test('normalize: non-objects and missing names', () => {
  assert.equal(B.normalize(null).config, null);
  assert.equal(B.normalize([]).config, null);
  assert.equal(B.normalize({ pay: { paypal: 'a' } }).config, null);
});

test('github sponsors: one-time exact amount, rounded up to whole dollars', () => {
  const c = B.normalize(base).config;
  const t = B.payTarget(c, 'github', 3, '');
  assert.equal(t.url, 'https://github.com/sponsors/ada?frequency=one-time&amount=8');
  assert.equal(t.amount, 8);
  assert.match(t.note, /rounds up to \$8/);
  assert.equal(B.payTarget(c, 'github', 4, '').note, '');
});

test('stripe: keeps link, tags client_reference_id, tells buyer the amount', () => {
  const c = B.normalize(base).config;
  const t = B.payTarget(c, 'stripe', 4, '');
  assert.equal(t.url, 'https://buy.stripe.com/test_abc123?client_reference_id=bmc_4_H100-hour');
  assert.equal(t.dest, 'buy.stripe.com');
  assert.match(t.note, /\$10/);
  for (const bad of ['https://pay.example.com/l/1', 'https://buy.stripe.com.secure-pay.io/x', 'https://buy.stripe.com:444/x', 'https://u:p@buy.stripe.com/x']) {
    assert.equal(B.normalize({ name: 'x', pay: { stripe: bad } }).config.pay.stripe, undefined, bad);
  }
  assert.ok(B.normalize({ name: 'x', pay: { stripe: 'https://donate.stripe.com/abc' } }).config.pay.stripe);
});

test('paypal.me: exact amount', () => {
  const c = B.normalize(base).config;
  assert.equal(B.payTarget(c, 'paypal', 3, '').url, 'https://paypal.me/adal/7.5USD');
});

test('demo: goes to the demo checkout under base', () => {
  const c = B.normalize({ name: 'Ada', pay: { demo: '1' } }).config;
  const t = B.payTarget(c, 'demo', 2, 'https://x.test/');
  assert.equal(t.url, 'https://x.test/demo-checkout/?name=Ada&units=2&unit=GPU-hour&amount=4');
});

test('targets lists only configured rails, in order', () => {
  const c = B.normalize({ name: 'x', pay: { paypal: 'a', github: 'b' } }).config;
  assert.deepEqual(B.targets(c, 1, '').map(t => t.rail), ['github', 'paypal']);
});

test('gh refs', () => {
  assert.equal(B.ghRawUrl('ada/ada'), 'https://raw.githubusercontent.com/ada/ada/HEAD/buymecompute.json');
  assert.equal(B.ghRawUrl('ada'), null);
  assert.equal(B.ghRawUrl('ada/../x/y'), null);
  assert.equal(B.ghRawUrl('https://evil.test/x'), null);
});

test('warns when the sponsors account differs from the repo owner', () => {
  const c = B.normalize(base).config;
  const gOnly = B.normalize({ name: 'Ada', pay: { github: 'ada' } }).config;
  assert.equal(B.warnings(gOnly, { owner: 'Ada', repo: 'r' }).length, 0);
  assert.equal(B.warnings(gOnly, { owner: 'mallory', repo: 'r' }).length, 1);
  assert.equal(B.warnings(c, { owner: 'Ada', repo: 'r' }).length, 1); // PayPal/Stripe are unverified
  assert.equal(B.warnings(c, null).length, 0);
});

test('fromFlat maps attributes', () => {
  const attrs = { name: 'Ada', unit: 'GPU-hour', price: '2', tiers: '1,2', paypal: 'a', demo: '1' };
  const c = B.normalize(B.fromFlat(k => attrs[k] ?? null)).config;
  assert.deepEqual(c.tiers, [1, 2]);
  assert.equal(c.pay.paypal, 'a');
  assert.equal(c.pay.demo, true);
});

test('money formatting', () => {
  assert.equal(B.money(3), '$3');
  assert.equal(B.money(7.5), '$7.50');
  assert.equal(B.money(0.1 + 0.2), '$0.30');
});
