import { isBitcoinAddress, isEthereumAddress, isSolanaAddress } from './crypto-addresses.mjs?v=8';

const slug = '[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}';
const account = '[A-Za-z0-9][A-Za-z0-9_-]{0,79}';
const token = '[A-Za-z0-9_-]{1,180}';

// Check NANP syntax only. The +1 prefix does not verify location, line type, or enrollment.
const mobileFormat = /^(?:(?:\+1|1)[ .-]?)?(?:\([2-9]\d{2}\)|[2-9]\d{2})[ .-]?[2-9]\d{2}[ .-]?\d{4}$/;
const emailPart = /^[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]+(?:\.[A-Za-z0-9!#$%&'*+\-/=?^_`{|}~]+)*$/;
const emailDomain = /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])$/;
const upiId = /^[A-Za-z0-9._-]{2,128}@[A-Za-z0-9][A-Za-z0-9.-]{1,63}$/;
const ethereumFormatError = 'Enter a valid Ethereum mainnet address. Mixed-case addresses must have the correct checksum.';
// PayPal.Me uses the account currency unless a three-letter code follows the amount.
// https://www.paypal.com/us/cshelp/article/paypalme-frequently-asked-questions-help432
const paypalMeAmount = /^(\d+(?:\.\d{1,2})?)([A-Z]{3})?$/;

function looksLikePhone(value) {
  const number = value.replace(/(?:ext\.?|x)[ .-]*\d+$/i, '');
  return /^\d{7,15}$/.test(number.replace(/[+(). -]/g, ''));
}

function looksLikeWallet(value) {
  // Recognize likely typos as well as valid addresses. A full payment URL
  // disambiguates web handles that happen to share one of these shapes.
  return /^0x(?:[a-f\d]{12,}|[a-z\d_-]{36,44})$/i.test(value) ||
    /^(?:bc1|tb1|bcrt1)[a-z\d._-]{6,87}$/i.test(value) ||
    /^[13mn2][a-z\d._-]{24,36}$/i.test(value) ||
    (value.length >= 31 && value.length <= 45 && /^[a-z\d]*[._-]?[a-z\d]*$/i.test(value));
}

function normalizeNanpNumber(value) {
  if (!mobileFormat.test(value)) return '';
  return '+1' + value.replace(/\D/g, '').slice(-10);
}

function normalizeEmail(value) {
  const [local, domain, extra] = value.split('@');
  if (extra !== undefined || !domain || value.length > 254 || local.length > 64 ||
    !emailPart.test(local) || !emailDomain.test(domain)) return '';
  return local + '@' + domain.toLowerCase();
}

export const providers = {
  stripe: {
    name: 'Stripe', tipNote: 'Check the total and billing frequency on Stripe. Enter a tip there if offered.', mark: 'S', color: '#5a4ce5',
    hosts: ['buy.stripe.com', 'donate.stripe.com'], path: '/' + token, example: 'buy.stripe.com/…',
    // Wallet eligibility is determined on the creator's hosted checkout.
    wallet: {
      name: 'Apple Pay',
      createLink: 'https://dashboard.stripe.com/payment-links/create/customer-chooses-pricing',
      note: 'Stripe may offer Apple Pay or Google Pay at checkout on eligible devices.'
    }
  },
  paypal: { name: 'PayPal', mark: 'P', color: '#16499c', hosts: ['paypal.me', 'paypal.com'], paths: { 'paypal.me': '/[A-Za-z0-9]{1,20}(?:/[^/]+)?', 'paypal.com': '/(?:paypalme/[A-Za-z0-9]{1,20}|ncp/payment/' + token + ')' }, handle: 'https://paypal.me/', example: 'paypal.me/yourname' },
  venmo: { tipNote: 'Enter the amount in Venmo.', name: 'Venmo', mark: 'V', color: '#146cb4', hosts: ['venmo.com', 'account.venmo.com'], path: '/u/' + account, handle: 'https://venmo.com/u/', example: 'venmo.com/u/yourname or @yourname' },
  cashapp: { minimumCents: 100, tipNote: 'Enter the amount in Cash App.', name: 'Cash App', mark: '$', color: '#137143', hosts: ['cash.app'], path: '/\\$[A-Za-z0-9_]{1,20}', handle: 'https://cash.app/$', example: '$YourCashtag' },
  zelle: { name: 'Zelle', mark: 'Z', color: '#6133a7', example: 'Enrolled email or US mobile number', manual: {
    normalize: value => normalizeEmail(value) || normalizeNanpNumber(value),
    copyLabel: value => value.startsWith('+1') ? 'Copy number' : 'Copy email',
    publicationNotice: 'Anyone with the badge link or public config can see the email or number you enter for Zelle.',
    instructions: 'Open your bank or credit union’s app, choose Zelle, and enter this recipient. Check the name your bank shows before sending.',
    risk: 'Send only to people you know and trust. Payments to enrolled recipients can’t be canceled and Zelle offers no purchase protection.'
  } },
  github: { sponsor: true, name: 'GitHub Sponsors', mark: '♥', color: '#26263b', hosts: ['github.com'], path: '/sponsors/[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}', handle: 'https://github.com/sponsors/', example: 'github.com/sponsors/yourname' },
  kofi: { tipNote: 'Check the unit price and total on Ko-fi.', name: 'Ko-fi', mark: 'K', color: '#ac304a', hosts: ['ko-fi.com'], path: '/' + account, handle: 'https://ko-fi.com/', example: 'ko-fi.com/yourname' },
  patreon: { tipNote: 'Review membership pricing and renewal on Patreon.', name: 'Patreon', mark: 'P', color: '#26263b', hosts: ['patreon.com'], path: '/(?:c/|user/)?' + slug, handle: 'https://www.patreon.com/c/', example: 'patreon.com/c/yourname' },
  liberapay: { tipNote: 'Choose an amount, period and renewal on Liberapay.', name: 'Liberapay', mark: 'L', color: '#815300', hosts: ['liberapay.com'], path: '/' + account + '(?:/donate)?', handle: 'https://liberapay.com/', example: 'liberapay.com/yourname' },
  opencollective: { tipNote: 'Check the currency and frequency on Open Collective.', name: 'Open Collective', mark: 'O', color: '#2459bb', hosts: ['opencollective.com'], path: '/' + account + '(?:/donate|/contribute(?:/' + slug + ')?)?', handle: 'https://opencollective.com/', example: 'opencollective.com/yourcollective/donate' },
  wise: { tipNote: 'Check the request and currency on Wise.', name: 'Wise', mark: 'W', color: '#3b6424', hosts: ['wise.com'], path: '/pay/(?:me/' + slug + '|r/' + token + ')', handle: 'https://wise.com/pay/me/', example: 'wise.com/pay/me/yourname' },
  revolut: { name: 'Revolut', mark: 'R', color: '#26263b', hosts: ['revolut.me'], path: '/' + slug, handle: 'https://revolut.me/', example: 'revolut.me/yourname' },
  bmac: { tipNote: 'Check the price per coffee and total at checkout.', name: 'Buy Me a Coffee', mark: 'B', color: '#805200', hosts: ['buymeacoffee.com'], path: '/' + account, handle: 'https://buymeacoffee.com/', example: 'buymeacoffee.com/yourname' },
  upi: { unit: 'INR', name: 'UPI', mark: 'U', color: '#585545', address: input => upiId.test(input), scheme: 'upi://pay?cu=INR&pa=', example: 'yourname@bank' },
  bitcoin: { unit: 'BTC', name: 'Bitcoin', mark: '₿', color: '#9e500a', address: isBitcoinAddress, scheme: 'bitcoin:', example: 'bc1… or 1… / 3…' },
  ethereum: { unit: 'ETH', name: 'Ethereum', mark: 'Ξ', color: '#4c55a0', address: isEthereumAddress, scheme: 'ethereum:', example: '0x… on Ethereum mainnet', invalidAddress: ethereumFormatError },
  solana: { unit: 'SOL', name: 'Solana', mark: 'S', color: '#6850b6', address: isSolanaAddress, scheme: 'solana:', example: 'Your Solana mainnet wallet address', invalidAddress: 'Enter your Solana mainnet wallet address.' }
};

const aliases = {
  paypal: 'paypal', venmo: 'venmo', cashapp: 'cashapp', github: 'github', kofi: 'kofi',
  patreon: 'patreon', liberapay: 'liberapay', opencollective: 'opencollective', wise: 'wise',
  revolut: 'revolut', bmac: 'bmac', upi: 'upi', bitcoin: 'bitcoin', btc: 'bitcoin',
  ethereum: 'ethereum', eth: 'ethereum', solana: 'solana', sol: 'solana'
};

const requestError = 'This payment request has unsupported parameters. Use a plain payment link or remove the unsupported modifiers.';
const webParameters = {
  github: { amount: /^[1-9]\d{0,11}$/, frequency: /^(one-time|recurring)$/ },
  stripe: { client_reference_id: /^[A-Za-z0-9_-]{1,200}$/ },
  patreon: { u: /^\d{1,25}$/ }
};
const ignoredWebParameter = /^(?:utm_[a-z_]+|gclid|fbclid|redirect|redirect_uri|return_url)$/i;

function copyParameters(input, output, allowed, ignore = () => false) {
  for (const [key, value] of input) {
    if (ignore(key)) continue;
    if (!Object.hasOwn(allowed, key) || !allowed[key].test(value) || output.has(key)) return false;
    output.set(key, value);
  }
  output.sort();
  return true;
}

function parsedUrl(input) {
  if (/[%\\]|\/\.{1,2}(?:\/|$)/.test(input.split(/[?#]/, 1)[0])) return null;
  const candidate = /^(?:https?:\/\/|[a-z][a-z\d+.-]*:)/i.test(input) ? input : 'https://' + input;
  try {
    const url = new URL(candidate);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.port) return url;
  } catch {}
  return null;
}

function webFormatError(service) {
  return { error: 'Use your ' + service.name + ' payment link, for example ' + service.example + '.' };
}

function normalizeWeb(url, kind) {
  const host = url.hostname.replace(/^www\./, '');
  const candidates = kind ? [[kind, providers[kind]]] : Object.entries(providers);
  for (const [type, service] of candidates) {
    if (!service?.hosts?.includes(host)) continue;
    const path = url.pathname.replace(/\/$/, '');
    const pattern = service.paths?.[host] ?? service.path;
    if (!new RegExp('^' + pattern + '$').test(path)) return webFormatError(service);

    const amount = host === 'paypal.me' ? path.split('/')[2] : undefined;
    if (amount) {
      const parts = paypalMeAmount.exec(amount);
      if (!parts || !/[1-9]/.test(parts[1])) {
        return { error: 'Use a positive PayPal.Me amount. To include a currency, append its three-letter code, as in 25AUD.' };
      }
    }

    // Only known payment fields are carried. Unknown fields can change what the creator requested.
    const result = new URL('https://' + (type === 'patreon' ? 'www.' : '') + host + path);
    const allowed = type === 'patreon' && path !== '/user' ? {} : webParameters[type] ?? {};
    if (url.hash || !copyParameters(url.searchParams, result.searchParams, allowed, key => ignoredWebParameter.test(key))) {
      return { error: requestError };
    }
    if (type === 'patreon' && path === '/user' && !result.searchParams.has('u')) return webFormatError(service);
    return { method: { type, value: result.href } };
  }
  return null;
}

function parseUpi(input) {
  if (!input.startsWith('//pay?')) return null;
  if (input.includes('#')) return { error: requestError };
  const parameters = new URLSearchParams();
  const label = /^[^\p{Cc}\p{Cf}\ufffd]{1,100}$/u;
  const allowed = { pa: upiId, cu: /^INR$/, am: /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, pn: label, tn: label };
  if (!copyParameters(new URLSearchParams(input.slice(6)), parameters, allowed) ||
      !parameters.has('pa') || (parameters.has('am') && Number(parameters.get('am')) === 0)) {
    return { error: requestError };
  }
  parameters.set('cu', 'INR');
  parameters.sort();
  const value = parameters.size === 2 ? parameters.get('pa') : 'upi://pay?' + parameters;
  return { method: { type: 'upi', value } };
}

export function parsePayment(value, selected = '') {
  let input = typeof value === 'string' ? value.trim() : '';
  if (!input) return { error: 'Paste a payment link or handle.' };
  if (input.length > 2048 || /[\x00-\x1f\x7f]/.test(input)) return { error: 'Paste a single payment link, handle, or address.' };

  const tagged = /^([a-z-]+):(.*)$/i.exec(input);
  if (tagged && Object.hasOwn(aliases, tagged[1].toLowerCase())) {
    const detected = aliases[tagged[1].toLowerCase()];
    if (selected && selected !== detected) return { error: 'The link or address uses a different payment provider.' };
    selected = detected;
    input = tagged[2];
  }

  if (selected && !Object.hasOwn(providers, selected)) return { error: 'Choose a supported payment method.' };
  if (/^\$[A-Za-z0-9_]{1,20}$/.test(input)) {
    if (selected && selected !== 'cashapp') return { error: 'This Cashtag uses Cash App. Choose Cash App to add it.' };
    selected = 'cashapp';
    input = input.slice(1);
  }
  const service = providers[selected];
  if (service?.manual) {
    const normalized = service.manual.normalize(input);
    return normalized ? { method: { type: selected, value: normalized } }
      : { error: 'Enter the email address or US mobile number enrolled in ' + service.name + '.' };
  }
  if (!selected && normalizeNanpNumber(input)) return { error: 'Choose Zelle to use an enrolled US mobile number.' };
  if (service?.handle && looksLikePhone(input.replace(/^@/, ''))) {
    return { error: 'This looks like a phone number. Choose Zelle for an enrolled U.S. number or paste your full ' + service.name + ' payment link.' };
  }
  if (input.includes(' ')) return { error: 'Paste a single link, handle, or address without spaces.' };
  if (selected === 'upi' && input.startsWith('//pay?')) return parseUpi(input);
  if (service?.address && /[?#]/.test(input)) return { error: requestError };
  if (selected === 'ethereum' && input.includes('@')) {
    if (!/^0x[A-Fa-f0-9]{40}@1$/.test(input)) return { error: 'Use an Ethereum mainnet address or a payment link with chain ID 1.' };
    input = input.slice(0, -2);
  }
  if (service?.address) {
    if (service.address(input)) return { method: { type: selected, value: input } };
    return { error: service.invalidAddress ?? 'Enter a ' + service.name + ' address in this format: ' + service.example + '.' };
  }

  const url = parsedUrl(input);
  const web = url && normalizeWeb(url, selected);
  if (web) return web;
  if (service?.handle && /^@?[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(input)) {
    const handle = input.replace(/^@/, '');
    if (looksLikeWallet(handle)) {
      return { error: 'This looks like a wallet address. Choose its network or paste your full ' + service.name + ' payment link.' };
    }
    const match = normalizeWeb(new URL(service.handle + handle), selected);
    if (match) return match;
  }
  if (selected) return webFormatError(service);
  if (upiId.test(input) || normalizeEmail(input)) {
    return { error: 'Choose Zelle for an enrolled email. Choose UPI if this is a UPI ID, or paste an explicit upi://pay link.' };
  }
  if (isBitcoinAddress(input)) return { method: { type: 'bitcoin', value: input } };
  if (isSolanaAddress(input)) {
    return { error: 'Choose Solana only if this is a Solana mainnet address.' };
  }
  if (/^0x[0-9a-f]{40}$/i.test(input)) {
    if (!isEthereumAddress(input)) return { error: ethereumFormatError };
    return { hint: 'ethereum', error: 'This address works on several networks. Choose Ethereum only if you receive on Ethereum mainnet.' };
  }
  if (/^@?[A-Za-z0-9_][A-Za-z0-9_.-]{0,79}$/.test(input)) {
    return { error: 'Choose the service this handle or address belongs to.' };
  }
  return { error: 'Use a supported provider’s payment link or choose a provider for an example.' };
}

export function paymentDestination(method) {
  const provider = providers[method.type];
  if (provider.manual) {
    const { copyLabel, instructions, risk } = provider.manual;
    return { ...provider, capability: 'manual', target: method.value, copyLabel: copyLabel(method.value), instructions, risk };
  }
  if (provider.address) {
    const upi = method.type === 'upi' && method.value.startsWith('upi://pay?') ? new URL(method.value).searchParams : null;
    const amount = upi?.get('am');
    const note = upi?.get('tn');
    return {
      ...provider,
      url: upi ? method.value : provider.scheme + encodeURIComponent(method.value) + (method.type === 'ethereum' ? '@1' : ''),
      target: upi ? upi.get('pa') : method.value,
      requestAmount: amount,
      requestDetails: [amount && upi.get('cu') + ' ' + amount, note && 'Note: ' + note].filter(Boolean).join(' · '),
      capability: 'app',
      copyLabel: 'Copy address',
      instructions: provider.name + (method.type === 'upi' ? ' transfer' : ' mainnet') + ' · Check the recipient before sending.',
      action: method.type === 'upi' ? 'Open UPI app' : 'Open wallet'
    };
  }
  const { hostname, pathname, searchParams } = new URL(method.value);
  let requestDetails = '';
  let requestAmount, frequency;
  if (method.type === 'github') {
    const amount = searchParams.get('amount');
    requestAmount = amount;
    frequency = searchParams.get('frequency');
    requestDetails = [amount && '$' + amount, frequency].filter(Boolean).join(' · ');
  }
  if (method.type === 'patreon' && searchParams.has('u')) {
    requestDetails = 'Recipient ID ' + searchParams.get('u');
  }
  if (hostname === 'paypal.me') {
    const amount = paypalMeAmount.exec(pathname.split('/')[2] ?? '');
    requestAmount = amount?.[1];
    if (amount) requestDetails = amount[2] ? amount[2] + ' ' + amount[1] : amount[1] + ' · creator’s default currency';
  }
  const testMode = method.type === 'stripe' && pathname.startsWith('/test_');
  return {
    ...provider,
    capability: 'web',
    url: method.value,
    target: hostname + pathname,
    requestDetails, requestAmount, frequency,
    testMode,
    checkoutNote: testMode ? 'Stripe test link. It cannot accept real payments.' : provider.wallet?.note,
    action: 'Continue with ' + provider.name
  };
}

export function orderMethods(methods) {
  return [...methods].sort((a, b) => Number(!!providers[b.type].wallet) - Number(!!providers[a.type].wallet));
}
