import { amountMode, customCents, dollars, pricing, rates, suggestions, tipHandoff } from './tips.mjs?v=8';
import { shapeCrystal } from '../crystal.mjs?v=8';
import { orderMethods, paymentDestination } from './payments.mjs?v=8';
import { badgeMarkup } from './badge.mjs?v=8';
import { supporterTitle } from './profile.mjs?v=8';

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

function button(className, text) {
  const control = element('button', className, text);
  control.type = 'button';
  return control;
}

// The bank app has one clipboard. Keep only the most recent copy confirmation.
function copyFeedback() {
  let current;
  return async (status, value, success, fallback) => {
    if (current) current.status.textContent = '';
    const request = status ? { status } : null;
    current = request;
    if (!request) return;
    const copied = await copyText(value);
    if (current === request) status.textContent = copied ? success : fallback;
  };
}

function renderMethod(list, method, preview, confirmCopy) {
  const t = paymentDestination(method);
  const row = element('li', 'payment-row' + (t.wallet ? ' wallet-row' : ''));
  row.dataset.method = method.type;
  const canOpen = !preview && t.capability !== 'manual';
  const link = element(canOpen ? 'a' : 'div', 'payment-link');
  const icon = element('span', 'provider-mark', t.mark);
  icon.setAttribute('aria-hidden', 'true');
  icon.style.setProperty('--provider', t.color);
  const detail = element('span', 'payment-details');
  const action = t.capability === 'web' ? t.action : t.name;
  detail.append(element('strong', '', action), element('span', 'payment-target', t.target));
  if (t.requestDetails) detail.append(element('span', 'payment-target request-details', t.requestDetails));
  link.append(icon, detail);
  if (canOpen) {
    link.rel = 'noreferrer';
    const arrow = element('span', 'payment-arrow', t.capability === 'app' ? t.action + ' ↗' : '↗');
    arrow.setAttribute('aria-hidden', 'true');
    link.append(arrow);
  }
  row.append(link);
  const note = element('p', 'tip-handoff');
  if (!preview) {
    note.id = 'handoff-' + list.children.length;
    link.setAttribute('aria-describedby', note.id);
    row.append(note);
  }
  if (t.checkoutNote) row.append(element('p', 'wallet-note', t.checkoutNote));
  if (t.copyLabel) {
    const instructions = element('p', 'wallet-note', t.instructions);
    const copy = button('copy-address', t.copyLabel);
    const status = element('span', 'copy-status');
    status.setAttribute('role', 'status');
    copy.disabled = preview;
    copy.addEventListener('click', () => confirmCopy(status, t.target, 'Recipient copied', 'Select and copy the recipient above.'));
    if (canOpen) link.setAttribute('aria-label',
      [t.action + ' for ' + t.name + ': ' + t.target, t.requestDetails].filter(Boolean).join(' · '));
    row.append(copy);
    if (method.type === 'upi' && t.requestAmount) {
      const inr = button('copy-address', 'Copy INR ' + t.requestAmount);
      inr.disabled = preview;
      inr.addEventListener('click', () => confirmCopy(status, t.requestAmount, 'INR amount copied', 'Select the INR amount above.'));
      row.append(inr);
    }
    row.append(status, instructions);
    if (t.risk) row.append(element('p', 'wallet-note', t.risk));
  }
  list.append(row);
  return {
    mode: amountMode(t),
    note,
    update(cents) {
      const handoff = tipHandoff(t, cents);
      note.textContent = handoff.note;
      note.hidden = !handoff.note;
      if (!canOpen) return false;
      if (handoff.url) link.href = handoff.url;
      else link.removeAttribute('href');
      link.setAttribute('aria-disabled', String(!handoff.url));
      return handoff.blocked;
    }
  };
}

function tipPicker(rows, confirmCopy) {
  const picker = element('section', 'tip-picker');
  picker.setAttribute('aria-label', 'Suggested tips in US dollars');
  const caption = element('p', 'tip-caption');
  const grid = element('div', 'tip-grid');
  const custom = button('custom-tip', 'Custom · USD');
  const input = element('input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.placeholder = '0.00';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', 'Custom amount in US dollars');
  input.setAttribute('aria-describedby', 'amount-error');
  const field = element('div', 'tip-field');
  const clear = button('clear-tip', '×');
  clear.setAttribute('aria-label', 'Clear custom amount');
  field.append(element('span', '', '$'), input, clear);
  const copy = button('copy-amount');
  const status = element('p', 'amount-status');
  status.setAttribute('role', 'status');
  const error = element('p', 'amount-error');
  error.id = 'amount-error';
  error.setAttribute('role', 'alert');
  const controls = element('div', 'tip-controls');
  controls.append(custom, field, copy);
  const flexible = rows.filter(row => row.mode !== 'locked');

  // History entry only. A reload or return from checkout can restore the
  // donor's draft without putting it in the shared URL or creator storage.
  const draft = history.state?.computeTip;
  let choice = draft?.choice === 'custom' || suggestions.some(s => s.cents === draft?.choice) ? draft.choice : null;
  input.value = typeof draft?.value === 'string' ? draft.value : '';
  const presets = suggestions.map(tip => {
    const preset = button('tip-preset');
    preset.setAttribute('aria-label', '$' + dollars(tip.cents) + ' USD, about ' + tip.hours + ' ' + tip.gpu +
      (tip.hours === 1 ? ' hour' : ' hours'));
    const chip = element('span', 'tip-chip');
    chip.setAttribute('aria-hidden', 'true');
    preset.append(chip, element('strong', '', '$' + dollars(tip.cents)),
      element('span', 'tip-hours', '≈ ' + tip.hours + ' hr' + (tip.hours === 1 ? '' : 's')),
      element('span', 'tip-gpu', tip.gpu));
    preset.addEventListener('click', () => {
      choice = tip.cents === choice ? null : tip.cents;
      draw();
    });
    grid.append(preset);
    return preset;
  });
  const selection = () => choice === 'custom' ? customCents(input.value) : choice;

  function draw() {
    const editing = choice === 'custom';
    const cents = selection();
    const invalid = editing && !cents;
    caption.textContent = suggestions.find(s => s.cents === choice)?.caption || 'How hungry is the GPU?';
    presets.forEach((preset, i) => preset.setAttribute('aria-pressed', String(suggestions[i].cents === choice)));
    custom.hidden = editing;
    field.hidden = !editing;
    const blocked = rows.filter(row => row.update(invalid ? 0 : cents));
    copy.hidden = !cents || !flexible.some(row => row.mode !== 'native' && !blocked.includes(row));
    copy.textContent = cents ? 'Copy $' + dollars(cents) : '';
    confirmCopy();
    const unavailable = blocked.length === flexible.length;
    input.setAttribute('aria-invalid', String(unavailable || (invalid && !!input.value)));
    input.setAttribute('aria-describedby', ['amount-error', ...blocked.map(row => row.note.id)].join(' '));
    error.textContent = invalid && input.value ? 'Enter $0.01 to $10,000 with up to two decimal places.'
      : unavailable ? 'This amount isn’t available for the selected payment options.' : '';
    try { history.replaceState({ ...history.state, computeTip: { choice, value: customCents(input.value) ? input.value.trim() : '' } }, ''); } catch {}
  }
  custom.addEventListener('click', () => {
    choice = 'custom';
    draw();
    input.focus();
  });
  clear.addEventListener('click', () => {
    input.value = '';
    choice = null;
    draw();
    custom.focus();
  });
  input.addEventListener('input', draw);
  copy.addEventListener('click', () => {
    const cents = selection();
    if (!cents || copy.hidden) return;
    const amount = dollars(cents);
    confirmCopy(status, amount, 'Copied $' + amount + ' USD', 'Copy this amount manually: ' + amount);
  });
  picker.append(caption, grid, controls, error, status);
  draw();
  return picker;
}

function priceNote() {
  const details = element('details', 'tip-source');
  const link = element('a', '', 'Runpod Secure Cloud');
  link.href = pricing;
  link.rel = 'noreferrer';
  link.target = '_blank';
  const info = element('p');
  info.append(link, ' · Dec 12, 2026. One on-demand 80 GB SXM GPU per hour. A100 $' + dollars(rates.A100) +
    ', H100 $' + dollars(rates.H100) + '. Presets are rounded to whole dollars. Rates and availability vary by region. Storage, taxes and payment fees may apply. Your tip doesn’t purchase GPU credits.');
  details.append(element('summary', '', 'How we estimate GPU time'), info);
  return details;
}

export function renderSupporter(container, profile, { preview = false, source } = {}) {
  const title = element(preview ? 'h3' : 'h1', 'support-title', supporterTitle(profile));
  const description = element('p', 'support-description', profile.for);
  const list = element('ul', 'payment-list');
  list.setAttribute('aria-label', 'Payment options');
  const confirmCopy = copyFeedback();
  const rows = orderMethods(profile.methods).map(method => renderMethod(list, method, preview, confirmCopy));
  const offersTips = rows.some(row => row.mode !== 'locked');
  const sourceLine = source ? element('p', 'support-source', 'Payment links from github.com/' + source.owner + '/' + source.repo) : null;
  container.replaceChildren();
  if (profile.badge && !preview) {
    const artwork = element('div', 'support-badge badge-stage');
    const rim = element('canvas', 'glass-rim');
    rim.setAttribute('aria-hidden', 'true');
    artwork.innerHTML = badgeMarkup(profile.badge);
    artwork.append(rim);
    container.append(artwork);
    shapeCrystal(artwork, rim);
  }
  container.append(title);
  if (profile.for) container.append(description);
  if (sourceLine) container.append(sourceLine);
  if (preview && offersTips) container.append(element('p', 'support-description', 'Compute suggestions and custom tips in USD'));
  if (offersTips && !preview) container.append(tipPicker(rows, confirmCopy));
  else for (const row of rows) row.update(null);
  container.append(list);
  if (!preview) {
    container.append(element('p', 'support-footer', offersTips
      ? 'GPU time is an estimate. Your tip goes to the creator.' : 'Payments go directly to the creator.'));
    if (offersTips) container.append(priceNote());
  }
}
