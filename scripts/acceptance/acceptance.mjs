#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { verifyLandingHitTesting, verifyLandingMotion } from './landing-hit.mjs';

const run = promisify(execFile);
const fixturesDir = dirname(fileURLToPath(import.meta.url));
const scratch = await mkdtemp(join(tmpdir(), 'buymecompute-acceptance-'));
const args = process.argv.slice(2);
const studioOnly = args.includes('--studio-only');
const landingOnly = args.includes('--landing-only');
if (studioOnly && landingOnly) throw new Error('Choose only one acceptance scope.');
const repo = resolve(args.find(arg => !arg.startsWith('--')) ?? join(fixturesDir, '..', '..'));
const site = join(repo, 'site');
const load = name => import(pathToFileURL(join(site, name)).href);
const widget = createRequire(import.meta.url)(join(site, 'widget.js'));
const {parsePayment, paymentDestination} = await load('studio/payments.mjs');
const {normalizeProfile, encodeProfile, decodeProfile} = await load('studio/profile.mjs');
const {galleryArtwork, galleryHighResArtwork} = await load('gallery/sizes.mjs');
const example = JSON.parse(await readFile(join(repo, 'examples/buymecompute.json'), 'utf8'));
const sample = {version:2, name:'Acceptance Creator', badge:{preset:'gallery', gallery:'postit'},
  methods:[{type:'paypal',value:'https://paypal.me/acceptancecreator'}]};
const outcomes = [];

async function check(name, verify) {
  try {
    await verify();
    outcomes.push({name, pass:true});
  } catch (e) {
    outcomes.push({name, pass:false, detail:e.message});
  }
}

function destination(input, rail, persist = false) {
  const parsed = parsePayment(input, rail);
  if (!parsed.method) return parsed;
  if (!persist) return {url:paymentDestination(parsed.method).url};
  const profile = normalizeProfile({...sample, methods:[parsed.method]});
  const method = profile && decodeProfile(encodeProfile(profile))?.methods[0];
  assert.ok(method, 'An accepted payment request disappears when saved or shared');
  return {url:paymentDestination(method).url};
}

function preservesRequest(input, expected, rail) {
  for (const persist of [false, true]) {
    const result = destination(input, rail, persist);
    if (!result.url) {
      assert.match(result.error ?? '', /amount|note|frequency|currency|parameter|modifier|payment request|fixed/i,
        'An unsupported payment request must explain what cannot be preserved');
      continue;
    }
    const source = new URL(input);
    const output = new URL(result.url);
    const fields = Object.fromEntries(Object.keys(expected).map(key => [key,output.searchParams.get(key)]));
    // UPI payee names are case-sensitive here; amounts may normalize scale.
    if (output.protocol === 'upi:' && fields.am !== null) fields.am = String(Number(fields.am));
    assert.equal(output.origin, source.origin, 'Provider changed');
    assert.equal(output.host, source.host, 'Payment destination host changed');
    assert.equal(output.pathname, source.pathname, 'Recipient path changed');
    assert.deepEqual(fields, expected,
      (persist ? 'Shared profile: ' : 'Successful parse: ') + result.url);
  }
}

await check('Plain GitHub Sponsors and known tracking retain the creator destination', () => {
  assert.equal(destination('https://github.com/sponsors/ada?utm_source=example').url,
    'https://github.com/sponsors/ada');
});
await check('PayPal fixed amount survives profile sharing', () => {
  assert.equal(destination('https://paypal.me/acceptancecreator/47.50USD', '', true).url,
    'https://paypal.me/acceptancecreator/47.50USD');
});
await check('Legacy GitHub amount and frequency survive, or setup rejects the modifiers explicitly', () => {
  const {config} = widget.normalize(example);
  const input = widget.payTarget(config, 'github', 4, '').url;
  const expected = new URL(input).searchParams;
  assert.equal(expected.get('frequency'), 'one-time');
  assert.equal(expected.get('amount'), '10');
  preservesRequest(input, {frequency:'one-time', amount:'10'});
});
await check('UPI request keeps payee, amount, currency and note, or explains why it is rejected', () => {
  const input = 'upi://pay?pa=acceptance%40bank&am=47.50&cu=INR&tn=GPU%20time';
  preservesRequest(input, {pa:'acceptance@bank', am:'47.5', cu:'INR', tn:'GPU time'});
});
await check('Explicit UPI ID and scheme still work', () => {
  for (const input of ['acceptance@bank','upi://pay?pa=acceptance%40bank&cu=INR']) {
    const result = destination(input, input.includes(':') ? '' : 'upi', true);
    assert.ok(result.url, result.error);
    assert.equal(new URL(result.url).searchParams.get('pa'), 'acceptance@bank');
  }
});
await check('An email in Auto-detect does not become a UPI transfer', () => {
  const result = parsePayment('creator@example.com');
  assert.equal(result.method?.type, undefined, 'Auto-detect accepted ' + JSON.stringify(result.method));
  assert.ok(result.error, 'A creator needs a provider choice or validation message');
});
await check('Ethereum mainnet round-trips the destination the app generates', () => {
  const address = '0x1111111111111111111111111111111111111111';
  const first = destination(address, 'ethereum', true);
  assert.equal(first.url, 'ethereum:' + address + '@1');
  assert.equal(destination(first.url).url, first.url);
});
await check('Bad provider hosts and JavaScript URLs are rejected from paste and saved config', () => {
  for (const [value,type] of [
    ['https://buy.stripe.com.example.invalid/demo','stripe'],
    ['https://buy.stripe.com@example.invalid/demo','stripe'],
    ['http://paypal.me/acceptancecreator','paypal'],
    ['javascript:void(0)','paypal']
  ]) {
    assert.ok(!parsePayment(value).method, value);
    assert.ok(!parsePayment(value,type).method, value);
    assert.equal(normalizeProfile({...sample,methods:[{type,value}]}), null, value);
  }
});
await check('Both published widget pins keep their exact bytes', async () => {
  for (const [version, hash] of [
    ['0.1.0','70f311637c2a405cd9b375664b778f9a2056040b391a7a509ecaeb9675f6a8cf'],
    ['0.1.1','0d00c6a0fdbe30dca62443a025cb3deb979da87a7f0c5f88e8a1139be2e4082e']
  ]) {
    assert.equal(createHash('sha256').update(await readFile(join(site,'v',version,'widget.js'))).digest('hex'),hash,version);
  }
});

const browserFixture = function (fixtures) {
  const fixture = new URL(location.href).searchParams.get('fixture');
  if (new URL(location.href).searchParams.has('reset')) localStorage.clear();
  const requests = [];
  const pending = [];
  const originalFetch = window.fetch.bind(window);
  function answer(which) {
    const [status, raw] = fixtures[which] ?? fixtures.missing;
    return {status,ok:status >= 200 && status < 300,json:async () => structuredClone(raw)};
  }
  window.__repoFixture = {requests, release(which, index = 0) {
    pending.splice(index, 1)[0]?.(answer(which));
  }};
  window.fetch = function (input, options) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href);
    if (url.origin === location.origin) return originalFetch(input, options);
    requests.push(url.href);
    if (url.hostname !== 'raw.githubusercontent.com') return Promise.reject(new Error('Fixture blocked non-local fetch'));
    return fixture === 'manual' ? new Promise(resolve => pending.push(resolve)) : Promise.resolve(answer(fixture));
  };
};
const fixtures = {good:[200,sample], legacy:[200,example], missing:[404,null],
  invalid:[200,{version:2,name:'Acceptance Creator',methods:[]}],
  mixed:[200,{...sample,methods:[...sample.methods,{type:'stripe',value:'https://example.invalid/pay'}]}],
  different:[200,{...sample,name:'Different Creator'}]};
const fixtureScript = '<script>(' + browserFixture + ')(' + JSON.stringify(fixtures).replaceAll('<','\\u003c') + ')</script>';
const types = {'.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript',
  '.css':'text/css', '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp', '.woff2':'font/woff2'};
const csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; frame-src 'self'; form-action 'none'";

const browserPromise = check('Local browser acceptance ran to completion', async () => {
  const server = createServer(async (req,res) => {
    try {
      const url = new URL(req.url,'http://localhost');
      const route = url.pathname;
      let file;
      if (route === '/__acceptance.html') {
        file = join(fixturesDir, 'browser.html');
      } else {
        file = resolve(site, '.' + route + (route.endsWith('/') ? 'index.html' : ''));
        if (!file.startsWith(site + sep)) { res.writeHead(403).end(); return; }
      }
      let body = await readFile(file);
      if (route === '/start/' || route === '/support/' || route === '/pay/') {
        body = body.toString('utf8').replace('</head>',fixtureScript+'</head>');
      }
      res.writeHead(200,{'Content-Type':types[extname(file)] ?? 'application/octet-stream',
        'Cache-Control':'no-store','Content-Security-Policy':csp}).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((done,reject) => {
    server.once('error',reject);
    server.listen(0,'127.0.0.1',done);
  });
  try {
    const browserFor = suffix => async (...args) => {
      const session = (process.env.AGENT_BROWSER_SESSION || 'buymecompute') + suffix;
      return (await run('agent-browser', ['--session',session,'--pin-tab',...args],{maxBuffer:1024*1024})).stdout;
    };
    const origin = 'http://127.0.0.1:' + server.address().port;
    if (!landingOnly) {
      const browser = browserFor('-studio-acceptance');
      const url = origin + '/__acceptance.html' + (studioOnly ? '?scope=studio' : '');
      try {
        await browser('open',url);
      } catch (error) {
        if (!/tab_gone/.test(error.stderr ?? '')) throw error;
        await browser('tab','new',url);
      }
      await writeFile(join(scratch,'browser-snapshot.txt'),await browser('snapshot','-i'));
      await browser('wait','#results[data-state="done"]');
      const output = await browser('get','text','#results');
      const results = JSON.parse(output.trim());
      assert.ok(results.length >= 9, 'Browser returned fewer checks than specified');
      outcomes.push(...results);
    }
    if (!studioOnly) await check('Glass panes pivot through the center and settle to the next phrase', () =>
      verifyLandingMotion(browserFor('-landing-acceptance'), origin + '/'));
    if (!studioOnly) await check('Trusted pointer clicks respect the rounded chip boundary', () =>
      verifyLandingHitTesting(browserFor('-landing-acceptance'), origin + '/'));
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});

const assetsPromise = studioOnly || landingOnly ? Promise.resolve() : check('Gallery pixel acceptance ran to completion', async () => {
  const {stdout} = await run('python3',[join(fixturesDir,'gallery.py'),site,JSON.stringify(galleryArtwork),JSON.stringify(galleryHighResArtwork)]);
  outcomes.push(...JSON.parse(stdout));
});

await browserPromise;
await assetsPromise;
const passed = outcomes.filter(result => result.pass).length;
for(const item of outcomes) {
  console.log((item.pass ? 'PASS ' : 'FAIL ') + item.name + (item.detail ? '\n  ' + item.detail.split('\n').join('\n  ') : ''));
}
console.log(passed + ' passed, ' + (outcomes.length-passed) + ' failed, ' + outcomes.length + ' total');
const resultsFile = studioOnly ? 'studio-results.json' : landingOnly ? 'landing-results.json' : 'results.json';
await writeFile(join(scratch,resultsFile),JSON.stringify(outcomes,null,2)+'\n');
console.log('Acceptance results and browser snapshot: ' + scratch);
process.exitCode = passed === outcomes.length ? 0 : 1;
