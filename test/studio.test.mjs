import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { badgeDownload, badgeMarkup, badgeSvg } from '../site/studio/badge.mjs';
import { agentPrompt, codeFor, platforms } from '../site/studio/exports.mjs';
import { galleryBadgeImage } from '../site/gallery/art.mjs';
import { galleryArtwork } from '../site/gallery/sizes.mjs';
import { amountMode, customCents, dollars, suggestions, tipHandoff } from '../site/studio/tips.mjs';
import { orderMethods, parsePayment, paymentDestination } from '../site/studio/payments.mjs';
import { checkoutUrl, decodeProfile, encodeProfile, normalizeBadge, normalizeProfile, supportUrl } from '../site/studio/profile.mjs';
import { classicSupportUrl, loadRepoConfig } from '../site/studio/repo.mjs';

test('detects public checkout paths and typed handles across providers', () => {
  const examples = [
    ['buy.stripe.com/test_example', 'stripe'],
    ['https://www.paypal.com/ncp/payment/example', 'paypal'],
    ['venmo.com/u/demo', 'venmo'],
    ['$example', 'cashapp'],
    ['github.com/sponsors/demo', 'github'],
    ['ko-fi.com/demo', 'kofi'],
    ['patreon.com/user?u=12345', 'patreon'],
    ['liberapay.com/demo/donate', 'liberapay'],
    ['opencollective.com/demo/contribute/support', 'opencollective'],
    ['wise.com/pay/r/test123', 'wise'],
    ['revolut.me/demo', 'revolut'],
    ['buymeacoffee.com/demo', 'bmac'],
    ['upi://pay?pa=demo%40bank&am=10', 'upi'],
    ['1BoatSLRHtKNngkdXEeobR76b53LETtpyT', 'bitcoin'],
    ['ethereum:0x1111111111111111111111111111111111111111', 'ethereum'],
    ['solana:So11111111111111111111111111111111111111112', 'solana']
  ];
  for (const [input, type] of examples) {
    assert.equal(parsePayment(input).method?.type, type, input);
  }
  assert.equal(parsePayment('@demo', 'venmo').method.value, 'https://venmo.com/u/demo');
  assert.equal(parsePayment('demo@bank', 'upi').method.value, 'demo@bank');
  assert.equal(paymentDestination(parsePayment(examples[14][0]).method).url, examples[14][0] + '@1');
  assert.equal(paymentDestination(parsePayment(examples[0][0]).method).testMode, true);
});

test('an explicit Cash App Cashtag cannot turn into another provider’s handle', () => {
  const cashtag = '$ExampleCreator';
  const destination = { type: 'cashapp', value: 'https://cash.app/$ExampleCreator' };
  assert.deepEqual(parsePayment(cashtag).method, destination);
  assert.deepEqual(parsePayment(cashtag, 'cashapp').method, destination);
  for (const selected of ['venmo', 'paypal', 'github', 'kofi', 'upi', 'zelle']) {
    const result = parsePayment(cashtag, selected);
    assert.equal(result.method, undefined, selected);
    assert.match(result.error, /uses Cash App/, selected);
  }
  assert.equal(parsePayment('venmo:' + cashtag).method, undefined);
  assert.equal(parsePayment('ExampleCreator', 'venmo').method.value, 'https://venmo.com/u/ExampleCreator');
  assert.equal(parsePayment('$creator@example.com', 'zelle').method.value, '$creator@example.com');
});

test('Apple Pay is a conditional Stripe checkout option, never a separate payment URL', () => {
  for (const host of ['buy.stripe.com', 'donate.stripe.com']) {
    const url = 'https://' + host + '/Example123?client_reference_id=creator-25';
    const { method } = parsePayment(url);
    const target = paymentDestination(method);
    assert.equal(method.type, 'stripe');
    assert.equal(target.url, url);
    assert.match(target.checkoutNote, /may offer Apple Pay/);
    assert.equal(checkoutUrl(normalizeProfile({ version: 2, methods: [method] }), 'https://example.org/', '', { direct: true }), url);
    const sandbox = paymentDestination(parsePayment('https://' + host + '/test_Example123').method);
    assert.equal(sandbox.testMode, true);
    assert.match(sandbox.checkoutNote, /cannot accept real payments/);
  }
  assert.ok(!parsePayment('applepay://pay/recipient').method);
  assert.ok(!parsePayment('https://buy.stripe.com/Example123', 'applepay').method);
  assert.ok(!parsePayment('https://paypal.me/example', 'stripe').method);
  assert.equal(paymentDestination(parsePayment('paypal.me/example').method).checkoutNote, undefined);
});

test('wallet addresses and likely typos require a full URL for an ambiguous web handle', () => {
  for (const address of [
    '0x0000000000000000000000000000000000000001',
    '0x000000000000000000000000000000000000000G',
    '0x52908400098527886E0F7030069857D2E4169ee7',
    '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
    '1BoatSLRHtKNngkdXEeobR76b53LETtpyU',
    'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kemeawh',
    'tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7',
    '11111111111111111111111111111111',
    '11111111111111111111111111111112',
    '1111111111111111111111111111110O'
  ]) {
    for (const provider of ['venmo', 'github', 'kofi', 'patreon']) {
      const result = parsePayment(address, provider);
      assert.equal(result.method, undefined, address);
      assert.match(result.error, /wallet address.*full .*payment link/, address);
    }
  }
  const walletLikeHandle = 'https://venmo.com/u/1BoatSLRHtKNngkdXEeobR76b53LETtpyU';
  assert.equal(parsePayment(walletLikeHandle, 'venmo').method.value, walletLikeHandle);
  assert.equal(parsePayment('https://venmo.com/u/creator', 'venmo').method.value, 'https://venmo.com/u/creator');
});

test('phone-like input requires Zelle or an explicit web payment URL', () => {
  for (const number of ['2025550123', '@2025550123', '12025550123', '+1 202 555 0123', '102-155-0123', '202.555.0123', '202-555-0123x9']) {
    for (const provider of ['venmo', 'paypal', 'kofi', 'patreon']) {
      const result = parsePayment(number, provider);
      assert.equal(result.method, undefined, number);
      assert.match(result.error, /phone number.*full .*payment link/, number);
    }
  }
  assert.equal(parsePayment('2025550123', 'zelle').method.value, '+12025550123');
  assert.equal(parsePayment('https://paypal.me/2025550123', 'paypal').method.value, 'https://paypal.me/2025550123');
  assert.equal(parsePayment('202creator', 'venmo').method.value, 'https://venmo.com/u/202creator');
});

test('Bitcoin checks mainnet checksums and Solana requires exactly 32 decoded bytes', () => {
  // Native SegWit vectors are from https://github.com/bitcoin/bips/blob/master/bip-0350.mediawiki.
  const validBitcoin = [
    '1BoatSLRHtKNngkdXEeobR76b53LETtpyT',
    '3J98t1WpEZ73CNmQviecrnyiWrnqRhWNLy',
    'BC1QW508D6QEJXTDG4Y5R3ZARVARY0C5XW7KV8F3T4',
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqzk5jj0'
  ];
  for (const address of validBitcoin) {
    assert.deepEqual(parsePayment(address).method, { type: 'bitcoin', value: address });
    assert.equal(parsePayment('bitcoin:' + address).method.value, address);
  }
  const invalidBitcoin = [
    '1BoatSLRHtKNngkdXEeobR76b53LETtpyU',
    'mipcBbFg9gMiCh81Kj8tqqdgoZub1ZJRfn',
    'tb1qrp33g0q5c5txsp9arysrx4k6zdkfs4nce4xj0gdcccefvpysxf3q0sl5k7',
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7vqh2y7hd',
    'bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kemeawh',
    'bc1pw5dgrnzv',
    'bc1p0xlxvlhemja6c4dqv22uapctqupfhlxm9h8z3k2e72q4k9hcz7v07qwwzcrf',
    '11111111111111111111111111111112'
  ];
  for (const address of invalidBitcoin) {
    assert.equal(parsePayment(address).method, undefined, address);
    assert.equal(parsePayment(address, 'bitcoin').method, undefined, address);
  }
  const solana = '11111111111111111111111111111112';
  assert.deepEqual(parsePayment('solana:' + solana).method, { type: 'solana', value: solana });
  assert.equal(parsePayment('1' + solana, 'solana').method, undefined);
  assert.equal(parsePayment(solana.slice(1), 'solana').method, undefined);
  const systemProgram = '11111111111111111111111111111111';
  assert.equal(parsePayment(systemProgram, 'solana').method, undefined);
  assert.equal(parsePayment('solana:' + systemProgram).method, undefined);
  assert.equal(parsePayment(systemProgram).method, undefined);
});

test('PayPal.Me preserves positive amount requests and the optional three-letter currency suffix', () => {
  const base = 'https://paypal.me/DiaRusso/';
  for (const [amount, details] of [
    ['25', '25 · creator’s default currency'], ['25AUD', 'AUD 25'], ['0.01USD', 'USD 0.01'], ['47.50', '47.50 · creator’s default currency']
  ]) {
    const value = base + amount;
    const method = parsePayment(value).method;
    assert.deepEqual(method, { type: 'paypal', value });
    const saved = decodeProfile(encodeProfile({ version: 2, methods: [method] }));
    assert.equal(checkoutUrl(saved, 'https://example.com/', '', { direct: true }), value);
    assert.equal(paymentDestination(saved.methods[0]).requestDetails, details);
  }
  for (const amount of ['0USD', '00.00', '0.0AUD', '-1USD', '12U', '12US', '12USDA', '25aud', '1.001USD', '1e2USD']) {
    const result = parsePayment(base + amount);
    assert.equal(result.method, undefined, amount);
    assert.match(result.error, /positive PayPal.Me amount.*three-letter code/);
  }
  assert.equal(parsePayment(base + '25AUD/..').method, undefined);
  assert.equal(parsePayment('https://paypal.me/DiaRusso/../someoneelse').method, undefined);
});

test('payment requests preserve supported fields through a shared profile', () => {
  const requests = [
    ['https://github.com/sponsors/demo?frequency=one-time&amount=10',
      { amount: '10', frequency: 'one-time' }],
    ['upi://pay?pa=demo%40bank&am=47.50&cu=INR&tn=GPU%20time',
      { am: '47.50', cu: 'INR', pa: 'demo@bank', tn: 'GPU time' }]
  ];
  for (const [input, fields] of requests) {
    const { method } = parsePayment(input);
    assert.ok(method, input);
    const saved = decodeProfile(encodeProfile({ version: 2, name: 'Demo', methods: [method] }));
    const destination = new URL(paymentDestination(saved.methods[0]).url);
    assert.deepEqual(Object.fromEntries(destination.searchParams), fields);
  }
  for (const input of [
    'https://github.com/sponsors/demo?amount=10&amount=20',
    'https://github.com/sponsors/demo?quantity=10',
    'upi://pay?pa=demo%40bank&am=10&cu=USD',
    'bitcoin:1BoatSLRHtKNngkdXEeobR76b53LETtpyT?amount=0.125'
  ]) {
    const result = parsePayment(input);
    assert.equal(result.method, undefined, input);
    assert.match(result.error, /unsupported parameters/i, input);
  }
});

test('payment request labels distinguish amounts and recipients without changing the copy target', () => {
  const cases = [
    ['https://github.com/sponsors/demo?amount=5&frequency=one-time', '$5 · one-time'],
    ['https://github.com/sponsors/demo?amount=50&frequency=recurring', '$50 · recurring'],
    ['https://patreon.com/user?u=12345', 'Recipient ID 12345'],
    ['upi://pay?pa=demo%40bank&am=47.50&cu=INR&tn=GPU%20time', 'INR 47.50 · Note: GPU time']
  ];
  for (const [input, detail] of cases) {
    const { method } = parsePayment(input);
    const dest = paymentDestination(method);
    assert.equal(dest.requestDetails, detail);
    assert.equal(dest.url, method.value);
    if (method.type === 'upi') assert.equal(dest.target, 'demo@bank');
  }
});

test('ambiguous UPI IDs require confirmation and Ethereum keeps its specified network', () => {
  const ambiguous = parsePayment('creator@example.com');
  assert.equal(ambiguous.method, undefined);
  assert.match(ambiguous.error, /Choose UPI/);
  assert.equal(parsePayment('creator@example.com', 'upi').method.value, 'creator@example.com');
  const eth = 'ethereum:0x1111111111111111111111111111111111111111';
  assert.equal(paymentDestination(parsePayment(eth + '@1').method).url, eth + '@1');
  assert.match(parsePayment(eth + '@137').error, /mainnet/i);
  assert.equal(parsePayment(eth + '@137').method, undefined);
});

test('Ethereum checks EIP-55 mixed case and accepts plain lower- or uppercase mainnet addresses', () => {
  // https://eips.ethereum.org/EIPS/eip-55#test-cases
  const official = [
    '0x52908400098527886E0F7030069857D2E4169EE7',
    '0x8617E340B3D01FA5F11F306F4090FD50E238070D',
    '0xde709f2102306220921060314715629080e2fb77',
    '0x27b1fdb04752bbc536007a920d24acb045561c26',
    '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed',
    '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359',
    '0xdbF03B407c01E7cD3CBea99509d93f8DDDC8C6FB',
    '0xD1220A0cf47c7B9Be7A2E6BA89F429762e7b9aDb'
  ];
  const checksumAddress = official[4];
  const compatible = ['0x' + checksumAddress.slice(2).toLowerCase(), '0x' + checksumAddress.slice(2).toUpperCase()];
  for (const address of [...official, ...compatible]) {
    const expected = { type: 'ethereum', value: address };
    assert.equal(parsePayment(address).method, undefined);
    assert.deepEqual(parsePayment(address, 'ethereum').method, expected);
    assert.deepEqual(parsePayment('ethereum:' + address).method, expected);
    const uri = 'ethereum:' + address + '@1';
    assert.equal(paymentDestination(parsePayment(uri).method).url, uri);
  }
  const badCase = '0x5aaeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
  for (const result of [parsePayment(badCase), parsePayment(badCase, 'ethereum'), parsePayment('ethereum:' + badCase + '@1')]) {
    assert.equal(result.method, undefined);
    assert.match(result.error, /checksum/);
  }
  assert.match(parsePayment('ethereum:' + checksumAddress + '@137').error, /mainnet/);
  assert.equal(parsePayment('0x' + '0'.repeat(40), 'ethereum').method, undefined);
});

test('Zelle is copy-only and validates an explicitly selected number or email', () => {
  const fixtures = [
    ['Acceptance+qa@EXAMPLE.COM', 'Acceptance+qa@example.com', 'Copy email'],
    ['+1 (202) 555-0123', '+12025550123', 'Copy number'],
    ['202.555.0123', '+12025550123', 'Copy number']
  ];
  for (const [input, recipient, label] of fixtures) {
    assert.equal(parsePayment(input).method, undefined, input);
    const { method } = parsePayment(input, 'zelle');
    assert.deepEqual(method, { type: 'zelle', value: recipient });
    const profile = normalizeProfile({ version: 2, methods: [method] });
    const dest = paymentDestination(profile.methods[0]);
    assert.equal(dest.capability, 'manual');
    assert.equal(dest.target, recipient);
    assert.equal(dest.copyLabel, label);
    assert.equal(dest.url, undefined);
    const url = new URL(checkoutUrl(profile, 'https://example.invalid/'));
    assert.equal(url.pathname, '/support/');
    assert.deepEqual(decodeProfile(url.hash.slice(1)).methods, [method]);
  }
  for (const input of ['no-domain@', 'a..b@example.com', 'a@example', '+44 20 7946 0958',
    '(102) 555-0123', '(202) 155-0123', '20255501234', '(202) 555-0123 ext 9',
    'https://example.invalid/pay', 'zelle:creator@example.com']) {
    assert.equal(parsePayment(input, 'zelle').method, undefined, input);
  }
});

test('repo validation reads the public default branch and keeps classic tier links separate', async t => {
  const expected = 'https://raw.githubusercontent.com/demo/project/HEAD/buymecompute.json';
  const fixtures = [
    new Response(JSON.stringify({ name: 'Classic', unit: { price: 2.5 }, tiers: [1, 4, 10], pay: { github: 'demo' } })),
    new Response(JSON.stringify({ version: 1, name: 'Classic v1', pay: { paypal: 'demo' } })),
    new Response(JSON.stringify({ version: 2, name: 'Studio', methods: [{ type: 'paypal', value: 'paypal.me/demo' }] })),
    new Response(JSON.stringify({ version: 2, name: 'Studio', methods: [{ type: 'paypal', value: 'paypal.me/different' }] })),
    new Response(JSON.stringify({ version: 2, name: 'Mixed', methods: [
      { type: 'paypal', value: 'paypal.me/demo' }, { type: 'stripe', value: 'https://example.invalid/pay' }
    ] })),
    new Response(JSON.stringify({ name: 'Hybrid', methods: [null], pay: { paypal: 'demo' } })),
    new Response(null, { status: 404 }),
    new Response(null, { status: 403 }),
    new Response('not json'),
    new TypeError('Failed to fetch')
  ];
  const controller = new AbortController();
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, expected);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.signal, controller.signal);
    options.signal.throwIfAborted();
    const fixture = fixtures.shift();
    if (fixture instanceof Error) throw fixture;
    return fixture;
  });
  await assert.rejects(loadRepoConfig('demo/..'), /owner\/repository/);
  assert.equal(fetch.mock.callCount(), 0);
  const options = { signal: controller.signal };
  const classic = await loadRepoConfig('demo/project', options);
  assert.equal(classic.kind, 'classic');
  assert.equal(classicSupportUrl(classic.source, 'https://example.invalid/'), 'https://example.invalid/pay/?gh=demo%2Fproject');
  assert.equal((await loadRepoConfig('demo/project', options)).kind, 'classic');
  const studio = await loadRepoConfig('demo/project', options);
  assert.equal(studio.profile.methods[0].value, 'https://paypal.me/demo');
  const updated = await loadRepoConfig('demo/project', options);
  assert.equal(updated.profile.methods[0].value, 'https://paypal.me/different');
  await assert.rejects(loadRepoConfig('demo/project', options), /valid payment methods/);
  await assert.rejects(loadRepoConfig('demo/project', options), /valid payment methods/);
  await assert.rejects(loadRepoConfig('demo/project', options), /No buymecompute.json/);
  await assert.rejects(loadRepoConfig('demo/project', options), /HTTP 403/);
  await assert.rejects(loadRepoConfig('demo/project', options), /not valid JSON/);
  await assert.rejects(loadRepoConfig('demo/project', options), /Could not reach GitHub/);
  controller.abort();
  await assert.rejects(loadRepoConfig('demo/project', options), { name: 'AbortError' });
});

test('rejects ambiguous handles, incorrect payment paths and deceptive destinations', () => {
  const rejected = [
    '@demo', '0x1111111111111111111111111111111111111111',
    'https://buy.stripe.com.bad.example/test', 'https://buy.stripe.com@bad.example/test',
    'https://buy.stripe.com/%2Fexample', 'http://paypal.me/demo', 'https://github.com/demo',
    'https://buy.stripe.com/', 'https://wise.com/send-money', 'javascript:alert(1)',
    'https://www.patreon.com/user', 'https://venmo.com/u/', 'https://venmo.com:1234/u/demo'
  ];
  for (const input of rejected) assert.ok(parsePayment(input).error, input);
  assert.ok(parsePayment('upi://pay?pa=user@bank', 'bitcoin').error);
  assert.equal(parsePayment('https://venmo.com/u/demo?redirect=https://bad.example').method.value,
    'https://venmo.com/u/demo');
  assert.equal(parsePayment('https://patreon.com/user?u=12345&redirect=https://bad.example').method.value,
    'https://www.patreon.com/user?u=12345');
});

test('unsupported checkout paths and request modifiers stay blocked', () => {
  for (const [input, provider, message] of [
    ['https://www.sandbox.paypal.com/paypalme/demo', 'paypal', /PayPal payment link/],
    ['https://www.paypal.com/donate/?hosted_button_id=example', '', /PayPal payment link/],
    ['https://cash.app/$demo/5', '', /Cash App payment link/],
    ['https://venmo.com/u/demo?txn=pay&amount=5', '', /unsupported parameters/],
    ['upi://pay?pa=creator@bank&tr=example', '', /unsupported parameters/],
    ['bitcoin:1BoatSLRHtKNngkdXEeobR76b53LETtpyT?amount=5', '', /unsupported parameters/],
    ['https://payment.example/stripe', 'stripe', /Stripe payment link/]
  ]) {
    const result = parsePayment(input, provider);
    assert.equal(result.method, undefined, input);
    assert.match(result.error, message, input);
  }
});

const profile = normalizeProfile({
  version: 2, name: '阿里 👋', for: 'Local ML',
  badge: { preset: 'custom', text: '<{Hello}> & bye', ink: 'url(evil)', depth: true },
  methods: [
    { type: 'paypal', value: 'paypal.me/demo' },
    { type: 'stripe', value: 'buy.stripe.com/example' },
    { type: 'paypal', value: 'https://paypal.me/demo' }
  ]
});

test('share links round-trip UTF-8 and sanitize decoded or repo-backed input', () => {
  assert.equal(profile.methods.length, 2);
  assert.deepEqual(decodeProfile(encodeProfile(profile)), profile);
  assert.deepEqual(orderMethods(profile.methods).map(method => method.type), ['stripe', 'paypal']);
  assert.equal(profile.badge.ink, '#ffffff');
  assert.equal(decodeProfile('a'.repeat(12001)), null);
  assert.equal(decodeProfile('invalid'), null);
  assert.match(supportUrl(profile, 'https://example.com/install/'), /^https:\/\/example\.com\/install\/support\/#/);
  assert.equal(supportUrl(profile, 'https://example.com/', 'demo/project'), 'https://example.com/support/?gh=demo%2Fproject');
});

test('mixed valid and invalid profile methods never produce an export or a partial chooser', () => {
  for (const bad of [
    null,
    { type: 'stripe', value: 'https://evil.example/pay' },
    { type: 'venmo', value: '2025550123' },
    { type: 'paypal', value: 'https://paypal.me/demo/0USD' },
    { type: 'solana', value: '11111111111111111111111111111111' }
  ]) {
    const mixed = { ...profile, methods: [profile.methods[0], bad] };
    assert.equal(normalizeProfile(mixed), null);
    assert.equal(decodeProfile(encodeProfile(mixed)), null);
    assert.equal(checkoutUrl(mixed, 'https://example.com/'), null);
    assert.equal(checkoutUrl(mixed, 'https://example.com/', 'demo/project'), null);
  }
});

test('tips are the default and only a single web destination can opt into direct routing', () => {
  const site = 'https://tool.example/';
  const value = 'https://github.com/sponsors/demo?amount=10&frequency=one-time';
  const single = normalizeProfile({ version: 2, methods: [{ type: 'github', value }] });
  assert.equal(single.name, '');
  assert.equal(checkoutUrl(single, site), supportUrl(single, site));
  const direct = { direct: true };
  assert.equal(checkoutUrl(single, site, '', direct), value);
  assert.equal(checkoutUrl(single, site, 'demo/project', direct), site + 'support/?gh=demo%2Fproject');
  assert.equal(checkoutUrl(profile, site, '', direct), supportUrl(profile, site));
  assert.equal(checkoutUrl(single, site, 'demo/project'), site + 'support/?gh=demo%2Fproject');
  assert.equal(checkoutUrl(profile, site), supportUrl(profile, site));
  const wallet = normalizeProfile({ version: 2, methods: [{ type: 'upi', value: 'creator@bank' }] });
  assert.equal(checkoutUrl(wallet, site), supportUrl(wallet, site));
  assert.equal(checkoutUrl(wallet, site, '', direct), supportUrl(wallet, site));
  for (const unsupported of ['javascript:void(0)', 'https://github.com.example.invalid/sponsors/demo']) {
    assert.equal(checkoutUrl({ ...single, methods: [{ type: 'github', value: unsupported }] }, site), null);
  }
});

test('each export preserves the destination and escapes creator-controlled SVG text', () => {
  const url = supportUrl(profile, 'https://example.com/');
  const svg = badgeSvg(profile.badge);
  assert.match(svg, /&lt;&#123;Hello&#125;&gt; &amp; bye/);
  for (const platform of Object.keys(platforms)) {
    assert.ok(codeFor(platform, profile, url).includes(url), platform);
    assert.ok(agentPrompt(platform, profile, url, '').includes('Do not send a payment.'), platform);
  }
  assert.match(codeFor('react', profile, url), /strokeWidth=/);
  assert.match(codeFor('markdown', profile, url), /\.\/buymecompute-badge\.svg/);
  assert.match(codeFor('framer', profile, url), /target="_blank"/);
});

test('gallery art exists at 2× density for each selectable badge', () => {
  for (const [id, [width, height]] of Object.entries(galleryArtwork)) {
    const png = readFileSync(new URL('../site/gallery/' + id + '.png', import.meta.url));
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', id);
    assert.equal(Math.ceil(png.readUInt32BE(16) / 2), width, id);
    assert.equal(Math.ceil(png.readUInt32BE(20) / 2), height, id);
  }
});

test('gallery selection survives profile sharing and preserves the same art in every export', () => {
  const assetBase = 'https://example.com/install/gallery/';
  for (const id of ['keycap', 'ticket', 'pcb']) {
    const art = galleryBadgeImage(id, assetBase);
    assert.ok(art, id);
    const selected = normalizeProfile({ ...profile, badge: { preset: 'gallery', gallery: id } });
    assert.equal(decodeProfile(encodeProfile(selected)).badge.gallery, id);
    assert.match(badgeSvg({ preset: id }), /^<svg/);
    assert.ok(badgeMarkup(selected.badge, assetBase).includes(art.src));
    const share = 'https://github.com/sponsors/demo?amount=10&frequency=one-time';
    for (const platform of Object.keys(platforms)) {
      const source = platform === 'markdown' ? art.highResSrc : art.src;
      assert.ok(codeFor(platform, selected, share, assetBase).includes(source), platform);
      assert.ok(agentPrompt(platform, selected, share, '', assetBase).includes(source), platform);
    }
    assert.ok(codeFor('markdown', selected, share, assetBase).includes('width="' + art.width + '" height="' + art.height + '"'));
    const jsx = codeFor('react', selected, share, assetBase);
    assert.doesNotMatch(jsx, /<svg|style="|github\.com\/gallery/);
    assert.match(jsx, /srcSet=/);
    assert.match(jsx, /amount=10&amp;frequency=one-time/);
    assert.equal(badgeDownload(selected.badge, assetBase).href, art.highResSrc);
    assert.doesNotMatch(agentPrompt('markdown', selected, share, ''), /buymecompute-badge.svg/);
  }
  for (const value of ['__proto__', '../ticket', 'https://example.com/badge.png']) {
    assert.equal(galleryBadgeImage(value, assetBase), null);
    assert.equal(normalizeBadge({ preset: 'gallery', gallery: value }).preset, 'classic');
  }
});

test('compute suggestions are rounded USD estimates, custom input is exact whole cents', () => {
  assert.deepEqual(suggestions.map(({ gpu, hours, cents }) => [gpu, hours, cents]),
    [['A100', 1, 200], ['H100', 2, 900], ['H100', 5, 2200]]);
  for (const [text, cents] of [['2', 200], [' 05.7 ', 570], ['0.01', 1], ['9999.99', 999999], ['10000', 1000000]]) {
    assert.equal(customCents(text), cents);
    assert.equal(customCents(dollars(cents)), cents);
  }
  for (const text of ['', '0', '0.00', '-1', '12.', '0.001', '3,50', '1e2', 'NaN', 'Infinity', '$10', '10000.01', '123456789']) {
    assert.equal(customCents(text), null, text);
  }
});

const destinationFor = (value, type) => paymentDestination(parsePayment(value, type).method);
test('only flexible PayPal.Me and one-time GitHub profiles receive dollar amounts', () => {
  const paypal = destinationFor('https://paypal.me/CaseTest/');
  const github = destinationFor('https://github.com/sponsors/CaseTest');
  const once = destinationFor(github.url + '?frequency=one-time');
  for (const { cents } of suggestions) {
    const value = dollars(cents);
    assert.equal(tipHandoff(paypal, cents).url, paypal.url + '/' + value + 'USD');
    for (const profile of [github, once]) {
      assert.equal(tipHandoff(profile, cents).url, github.url + '?amount=' + value + '&frequency=one-time');
      assert.equal(tipHandoff(profile, null).url, profile.url);
    }
  }
  assert.equal(tipHandoff(paypal, 1250).url, paypal.url + '/12.50USD');
  assert.equal(tipHandoff(github, 1250).url, undefined);
  assert.match(tipHandoff(github, 1250).note, /whole dollars/);
  for (const cents of [0, NaN, Infinity, -1, 200.5, 1000001]) {
    assert.equal(tipHandoff(paypal, cents).url, undefined);
    assert.equal(tipHandoff(github, cents).url, undefined);
  }
});

test('existing amounts, notes, non-USD currencies and recurring requests are locked', () => {
  for (const value of [
    'https://paypal.me/demo/47.50', 'https://paypal.me/demo/25AUD', 'https://paypal.me/demo/10USD',
    'https://github.com/sponsors/demo?amount=8', 'https://github.com/sponsors/demo?frequency=recurring',
    'https://github.com/sponsors/demo?amount=10&frequency=one-time',
    'upi://pay?pa=demo%40bank&cu=INR&am=17.50&tn=For%20compute'
  ]) {
    const target = destinationFor(value);
    assert.equal(amountMode(target), 'locked');
    for (const { cents } of suggestions) assert.equal(tipHandoff(target, cents).url, target.url);
  }
});

test('provider-controlled checkout, manual and native transfers cannot inherit a USD request', () => {
  for (const value of [
    'buy.stripe.com/demo?client_reference_id=code10', 'donate.stripe.com/test_example', 'paypal.com/ncp/payment/abc',
    'paypal.com/paypalme/demo', 'venmo.com/u/demo', '$demo', 'patreon.com/user?u=1234', 'liberapay.com/demo',
    'opencollective.com/demo/donate', 'ko-fi.com/demo', 'wise.com/pay/r/demo', 'revolut.me/demo', 'buymeacoffee.com/demo'
  ]) {
    const target = destinationFor(value);
    for (const { cents } of suggestions) {
      const result = tipHandoff(target, cents);
      assert.equal(result.url, target.url);
      assert.equal(result.mode, 'checkout');
      assert.match(result.note, /guide only/);
    }
  }
  const zelle = destinationFor('creator@example.com', 'zelle');
  assert.equal(tipHandoff(zelle, 100).url, undefined);
  assert.match(tipHandoff(zelle, 100).note, /\$1 USD.*bank app/);
  for (const [input, unit] of [
    ['upi://pay?pa=demo%40bank&cu=INR&tn=Note', 'INR'], ['1BoatSLRHtKNngkdXEeobR76b53LETtpyT', 'BTC'],
    ['ethereum:0x1111111111111111111111111111111111111111', 'ETH'], ['solana:So11111111111111111111111111111111111111112', 'SOL']
  ]) {
    const target = destinationFor(input);
    const result = tipHandoff(target, 2200);
    assert.equal(result.url, target.url);
    assert.match(result.note, new RegExp(unit + '.*No conversion'));
  }
});

test('billing frequency and documented payment minimums remain visible', () => {
  const github = destinationFor('github.com/sponsors/demo?amount=9');
  assert.match(tipHandoff(github, null).note, /monthly or one-time/);
  assert.match(tipHandoff(destinationFor('buy.stripe.com/demo'), 900).note, /billing frequency/);
  const cash = destinationFor('$demo');
  assert.equal(tipHandoff(cash, 99).url, undefined);
  assert.match(tipHandoff(cash, 99).note, /at least \$1/);
  assert.equal(tipHandoff(cash, 100).url, cash.url);
});
