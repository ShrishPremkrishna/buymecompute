// Runpod Secure Cloud, on-demand SXM 80 GB Pods, 2026-12-12.
// Snapshot in USD cents. Neither the checkout amount nor an exchange rate.
export const pricing = 'https://www.runpod.io/pricing';
export const rates = { A100: 219, H100: 439 };
export const suggestions = [
  { gpu: 'A100', hours: 1, caption: 'Just one more run.' },
  { gpu: 'H100', hours: 2, caption: 'This time with the right seed.' },
  { gpu: 'H100', hours: 5, caption: 'Let the fans sing.' }
].map(tip => ({ ...tip, cents: Math.round(tip.hours * rates[tip.gpu] / 100) * 100 }));

export function customCents(text) {
  const match = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return cents > 0 && cents <= 1000000 ? cents : null;
}

export function dollars(cents) {
  return (cents / 100).toFixed(cents % 100 ? 2 : 0);
}

// Classify only validated destinations. Opaque links can encode fixed amounts,
// subscriptions or non-USD currencies that their public URL doesn't reveal.
export function amountMode(t) {
  if (t.requestAmount || t.frequency === 'recurring') return 'locked';
  if (t.capability === 'manual') return 'manual';
  if (t.capability === 'app') return 'native';
  if (t.sponsor) return 'github';
  if (new URL(t.url).hostname === 'paypal.me') return 'paypal';
  return 'checkout';
}

// A null selection leaves the original route available. An invalid draft
// removes the action altogether so it cannot submit a previous amount.
export function tipHandoff(t, cents) {
  const mode = amountMode(t);
  const original = { url: t.url, mode };
  if (mode === 'locked') {
    if (t.sponsor && !t.frequency) return { ...original, note: 'Creator’s request. Check whether this sponsorship is monthly or one-time on GitHub.' };
    return { ...original, note: t.frequency === 'recurring'
      ? 'Recurring sponsorship. Review the monthly amount on GitHub.'
      : 'This link keeps the creator’s requested amount.' };
  }
  if (cents != null && (!Number.isInteger(cents) || cents <= 0 || cents > 1000000)) {
    return { mode, note: 'Choose a valid USD amount or clear Custom.' };
  }
  const amount = cents == null ? '' : dollars(cents);
  const usd = '$' + amount + ' USD';
  if (cents && t.minimumCents && cents < t.minimumCents) {
    return { mode, blocked: true, note: t.name + ' requires at least $' + dollars(t.minimumCents) + '. Choose a larger amount or another method.' };
  }
  if (mode === 'native') {
    return { ...original, note: 'Enter ' + t.unit + ' in your app. ' + (amount ? usd : 'USD') + ' is a guide only. No conversion is applied.' };
  }
  if (mode === 'manual') {
    return { ...original, note: amount ? 'Enter ' + usd + ' in your bank app.' : '' };
  }
  if (mode === 'paypal' && amount) {
    // PayPal.Me documents /amountCURRENCY. Never inherit an account's default currency.
    return { mode, url: t.url + '/' + amount + 'USD', note: 'Request ' + usd + ' on PayPal. Confirm the amount and currency there.' };
  }
  if (mode === 'github' && amount) {
    if (cents % 100) return { mode, blocked: true, note: 'GitHub needs whole dollars. Choose another amount or clear Custom.' };
    const url = new URL(t.url);
    url.searchParams.set('amount', amount);
    url.searchParams.set('frequency', 'one-time');
    url.searchParams.sort();
    return { mode, url: url.href, note: usd + ' · One-time request. Confirm the tier on GitHub.' };
  }
  const note = t.tipNote || (mode === 'github' ? 'Check whether the sponsorship is one-time or monthly on GitHub.'
    : mode === 'paypal' ? 'Choose an amount above or enter it on PayPal.'
    : 'Check the price, currency and frequency at checkout.');
  return { ...original, note: amount ? usd + ' is a guide only. ' + note : note };
}
