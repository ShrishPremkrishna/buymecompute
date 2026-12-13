import { orderMethods, paymentDestination } from './payments.mjs?v=7';
import { badgeMarkup } from './badge.mjs?v=7';
import { supporterTitle } from './profile.mjs?v=7';

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  const previousFocus = document.activeElement;
  const target = element('textarea');
  target.value = text;
  target.style.cssText = 'position:fixed;left:-10000px;top:0';
  document.body.append(target);
  target.select();
  let copied = false;
  try { copied = document.execCommand('copy'); } catch {}
  target.remove();
  previousFocus?.focus();
  return copied;
}

function renderMethod(method, preview) {
  const t = paymentDestination(method);
  const row = element('li', 'payment-row' + (t.wallet ? ' wallet-row' : ''));
  row.dataset.method = method.type;
  const canOpen = !preview && t.capability !== 'manual';
  const link = element(canOpen ? 'a' : 'div', 'payment-link');
  if (canOpen) {
    link.href = t.url;
    link.rel = 'noreferrer';
  }
  const icon = element('span', 'provider-mark', t.mark);
  icon.setAttribute('aria-hidden', 'true');
  icon.style.setProperty('--provider', t.color);
  const detail = element('span', 'payment-details');
  const action = t.capability === 'web' ? t.action : t.name;
  detail.append(element('strong', '', action), element('span', 'payment-target', t.target));
  if (t.requestDetails) detail.append(element('span', 'payment-target request-details', t.requestDetails));
  link.append(icon, detail);
  if (t.capability === 'web') {
    const arrow = element('span', 'payment-arrow', '↗');
    arrow.setAttribute('aria-hidden', 'true');
    link.append(arrow);
  }
  row.append(link);
  if (t.checkoutNote) row.append(element('p', 'wallet-note', t.checkoutNote));
  if (t.copyLabel) {
    const note = element('p', 'wallet-note', t.instructions);
    const copy = element('button', 'copy-address', t.copyLabel);
    const status = element('span', 'copy-status');
    status.setAttribute('role', 'status');
    copy.type = 'button';
    copy.disabled = preview;
    copy.addEventListener('click', async () => {
      status.textContent = await copyText(t.target) ? 'Copied' : 'Select and copy the address above.';
    });
    if (canOpen) link.setAttribute('aria-label',
      [t.action + ' for ' + t.name + ': ' + t.target, t.requestDetails].filter(Boolean).join(' · '));
    row.append(note, copy, status);
    if (t.risk) row.append(element('p', 'wallet-note', t.risk));
  }
  return row;
}

export function renderSupporter(container, profile, { preview = false, source } = {}) {
  const title = element(preview ? 'h3' : 'h1', 'support-title', supporterTitle(profile));
  const description = element('p', 'support-description', profile.for);
  const list = element('ul', 'payment-list');
  for (const method of orderMethods(profile.methods)) list.append(renderMethod(method, preview));
  const footer = element('p', 'support-footer', 'Payments go directly to the creator.');
  const sourceLine = source ? element('p', 'support-source', 'Payment links from github.com/' + source.owner + '/' + source.repo) : null;
  container.replaceChildren();
  if (profile.badge && !preview) {
    const artwork = element('div', 'support-badge');
    artwork.innerHTML = badgeMarkup(profile.badge);
    container.append(artwork);
  }
  container.append(title);
  if (profile.for) container.append(description);
  if (sourceLine) container.append(sourceLine);
  if (list.children.length) container.append(list, footer);
  else container.append(element('p', 'support-empty', 'Your payment methods will appear here.'));
}
