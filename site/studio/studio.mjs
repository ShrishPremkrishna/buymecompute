import { badgeDownload, badgeMarkup } from './badge.mjs?v=8';
import { agentPrompt, codeFor, exportNote, platforms } from './exports.mjs?v=8';
import { parsePayment, paymentDestination, providers } from './payments.mjs?v=8';
import { checkoutUrl, defaultBadge, normalizeBadge, normalizeProfile, normalizeProfileMethod, presets } from './profile.mjs?v=8';
import { classicSupportUrl, loadRepoConfig, parseRepoRef } from './repo.mjs?v=8';
import { copyText, element, renderSupporter } from './supporter.mjs?v=8';
import { galleryBadgeId } from '../gallery/art.mjs?v=8';
import { badgeName, createGallery, galleryImage } from '../gallery/catalog.mjs?v=8';
import { shapeCrystal } from '../crystal.mjs?v=8';

const $ = id => document.getElementById(id);
const base = new URL('../', import.meta.url);
const draftKey = 'buy-me-compute-studio-v2';
let methods = [];
let badge = { ...defaultBadge };
let mode = 'link';
let profile = null;
let currentUrl = '';
let repoCheck = null;
let unreadableDraft = false;
const platformChoice = { prompt: 'auto', code: 'html' };

const fields = {
  text: $('badge-text'), background: $('badge-background'), ink: $('badge-ink'),
  shape: $('badge-shape'), depth: $('badge-depth')
};

function getRawProfile(options = methods) {
  return { version: 2, name: $('creator-name').value, for: $('creator-for').value, badge, methods: options };
}

function restore() {
  let saved;
  try {
    saved = localStorage.getItem(draftKey);
  } catch { return; }
  if (saved === null) return;
  let raw;
  try { raw = JSON.parse(saved); } catch {}
  const pending = raw?.pendingPayment;
  const selected = raw?.paymentType;
  if (raw?.version !== 2 || !Array.isArray(raw.methods) ||
      (pending !== undefined && typeof pending !== 'string') ||
      (selected !== undefined && selected !== '' && (typeof selected !== 'string' || !Object.hasOwn(providers, selected)))) {
    unreadableDraft = true;
    $('discard-draft').hidden = false;
    return;
  }
  $('creator-name').value = typeof raw.name === 'string' ? raw.name : '';
  $('creator-for').value = typeof raw.for === 'string' ? raw.for : '';
  badge = normalizeBadge(raw.badge);
  // Preserve invalid rows until the creator removes them explicitly.
  methods = raw.methods.map(entry => normalizeProfileMethod(entry) ?? entry);
  $('repo').value = typeof raw.repo === 'string' ? raw.repo : '';
  $('payment-input').value = pending ?? '';
  $('payment-type').value = selected ?? '';
  $('direct-link').checked = raw.direct === true;
  $('customize').open = badge.preset === 'custom';
  if (['code', 'prompt'].includes(raw.mode)) mode = raw.mode;
  for (const key of Object.keys(platformChoice)) {
    const choice = raw.platformChoice?.[key];
    if (typeof choice === 'string' && Object.hasOwn(platforms, choice) && (key === 'prompt' || choice !== 'auto')) platformChoice[key] = choice;
  }
}

function save() {
  if (unreadableDraft) return;
  try {
    localStorage.setItem(draftKey, JSON.stringify({
      ...getRawProfile(),
      repo: $('repo').value,
      pendingPayment: $('payment-input').value,
      paymentType: $('payment-type').value, mode, platformChoice, direct: $('direct-link').checked
    }));
  } catch {}
}

function setBadgeFields() {
  const isGallery = badge.preset === 'gallery';
  const canStyle = badge.preset === 'classic' || badge.preset === 'custom';
  for (const [key, input] of Object.entries(fields)) {
    input.value = key === 'depth' ? (badge.depth ? 'raised' : 'flat') : badge[key];
    input.disabled = isGallery || (!canStyle && key !== 'text');
  }
  $('customize-note').textContent = isGallery
    ? 'Gallery artwork is fixed. Create a custom design to edit its text, colors or shape.'
    : 'This preset keeps its original style. Edit the text here, or create a custom design to change the colors or shape.';
  $('customize-note').hidden = canStyle;
  $('custom-design').hidden = canStyle;
}

function drawBadge() {
  drawGalleryChoice();
  $('badge-preview').innerHTML = badgeMarkup(badge);
  const { href, filename } = badgeDownload(badge);
  $('download-badge').href = href;
  $('download-badge').download = filename;
  for (const button of $('presets').children) {
    button.setAttribute('aria-pressed', String(button.dataset.preset === badge.preset));
  }
}

function feedback(showEmpty = false) {
  const value = $('payment-input').value;
  const selected = $('payment-type').value;
  const result = parsePayment(value, selected);
  const destination = result.method && paymentDestination(result.method);
  const stripe = destination?.wallet || providers[selected]?.wallet;
  $('setup-apple-pay').hidden = Boolean(selected || value.trim() ||
    methods.some(item => typeof item?.type === 'string' && providers[item.type]?.wallet));
  $('stripe-help').hidden = !stripe;
  $('stripe-create').hidden = Boolean(destination);
  const duplicate = result.method && methods.some(method => method?.type === result.method.type && method.value === result.method.value);
  const invalid = Boolean((value.trim() || (showEmpty && !methods.length)) && !result.method);
  $('payment-input').setAttribute('aria-invalid', String(invalid));
  $('payment-feedback').dataset.state = invalid ? 'error' : destination && !destination.testMode ? 'valid' : 'idle';
  let message = methods.length ? 'Add another destination or share your badge.' : 'Paste a public link or choose a provider.';
  if (stripe) message = 'Apple Pay is available through eligible Stripe checkouts.';
  if (invalid) message = result.error;
  else if (duplicate) message = 'This payment method is already added.';
  else if (destination) message = destination.testMode ? destination.checkoutNote : destination.name + ' · Ready to share';
  $('payment-feedback').textContent = message;
  $('add-payment').hidden = !result.method || duplicate;
  return result.method;
}

function refresh(showEmpty = false) {
  const pending = feedback(showEmpty);
  profile = unreadableDraft || ($('payment-input').value.trim() && !pending)
    ? null
    : normalizeProfile(getRawProfile(pending ? [...methods, pending] : methods));
  drawExport();
  save();
}

function drawMethods() {
  $('methods').replaceChildren();
  let invalid = false;
  for (const [index, entry] of methods.entries()) {
    const method = normalizeProfileMethod(entry);
    const t = method && paymentDestination(method);
    const row = element('li');
    const description = element('span', 'added-description');
    const label = t?.name ?? 'Invalid saved payment method';
    const target = t?.target ?? (typeof entry?.value === 'string' ? entry.value : '');
    description.append(element('strong', '', label));
    if (target) description.append(element('span', '', target));
    if (t?.requestDetails) description.append(element('span', 'request-details', t.requestDetails));
    const remove = element('button', 'remove-method', '×');
    remove.type = 'button';
    remove.setAttribute('aria-label', t
      ? ['Remove ' + t.name + ' payment method for ' + t.target, t.requestDetails].filter(Boolean).join(' · ')
      : 'Remove invalid saved payment method ' + (index + 1));
    remove.addEventListener('click', () => {
      methods.splice(index, 1);
      drawMethods();
      refresh();
      const buttons = $('methods').querySelectorAll('button');
      (buttons[Math.min(index, buttons.length - 1)] || $('payment-input')).focus();
    });
    row.append(description, remove);
    $('methods').append(row);
    if (!method) invalid = true;
  }
  const message = unreadableDraft ? 'This saved draft could not be read. Discard it to start a new draft.'
    : invalid ? 'Remove any invalid saved payment methods before sharing. You can add the corrected links below.' : '';
  $('draft-error').textContent = message;
  $('draft-error').hidden = !message;
}

function addPayment() {
  const method = parsePayment($('payment-input').value, $('payment-type').value).method;
  if (!method || methods.some(item => item?.type === method.type && item.value === method.value)) return;
  methods.push(method);
  $('payment-input').value = '';
  $('payment-type').value = '';
  describePaymentInput();
  drawMethods();
  refresh();
  $('payment-input').focus();
}

function populatePlatforms() {
  if (mode === 'link') return;
  const choices = Object.entries(platforms).filter(([key]) => mode === 'prompt' || key !== 'auto');
  $('platform').replaceChildren(...choices.map(([id, platform]) => new Option(platform.name, id)));
  $('platform').value = platformChoice[mode];
}

function verifiedRepo(profile) {
  const input = $('repo').value.trim();
  const valid = Boolean(input && parseRepoRef(input));
  const check = repoCheck?.ref === input ? repoCheck : null;
  const classic = check?.status === 'classic';
  const matches = check?.status === 'verified' && JSON.stringify(profile) === JSON.stringify(check.profile);
  $('verify-repo').disabled = !valid || check?.status === 'pending';
  $('repo-classic').hidden = !classic;
  if (classic) $('repo-classic').href = classicSupportUrl(check.source, base);
  let message = '';
  if (input) {
    if (!valid) message = 'Enter a public repository as owner/repository.';
    else if (!check) message = 'Verify this repository to use it for your payment page.';
    else if (check.status === 'pending') message = 'Checking buymecompute.json on GitHub…';
    else if (check.status === 'error') message = check.message;
    else if (classic) message = 'This repo uses the classic compute-tier setup. Your badge export still uses your current destination.';
    else if (!matches) message = 'The repo config differs from your badge or payment details. Upload the current download and verify again.';
    else message = 'This repo matches your current badge and payment details. Review each destination before sharing.';
  }
  $('repo-error').textContent = message;
  $('repo-error').dataset.state = matches ? 'valid' : 'idle';
  return matches ? input : '';
}

async function verifyRepo() {
  const ref = $('repo').value.trim();
  if (!parseRepoRef(ref)) return;
  repoCheck?.controller.abort();
  const check = { ref, status: 'pending', controller: new AbortController() };
  repoCheck = check;
  drawExport();
  try {
    const { kind, profile, source } = await loadRepoConfig(ref, { signal: check.controller.signal });
    Object.assign(check, { status: kind === 'classic' ? 'classic' : 'verified', profile, source });
  } catch (error) {
    Object.assign(check, { status: 'error', message: error.message });
  }
  if (repoCheck === check) drawExport();
}

function drawExport() {
  const repo = verifiedRepo(profile);
  const single = !repo && profile?.methods.length === 1 ? paymentDestination(profile.methods[0]) : null;
  $('direct-option').hidden = single?.capability !== 'web';
  $('direct-name').textContent = single?.name || '';
  const share = profile ? checkoutUrl(profile, base, repo, { direct: $('direct-link').checked }) : null;
  const direct = share && new URL(share).origin !== base.origin;
  const destination = direct ? paymentDestination(profile.methods[0]) : null;
  const platform = $('platform').value;
  currentUrl = share || '';
  $('exporter').hidden = !profile;
  $('review-share').hidden = !profile;
  $('preview-hint').hidden = Boolean(profile);
  $('preview-hint').textContent = !profile && ($('payment-input').value.trim() || !$('draft-error').hidden)
    ? 'Check your payment details before sharing.' : 'Add a payment link to share your badge.';
  document.querySelector('.advanced-export').hidden = !profile;
  $('destination').hidden = mode !== 'link';
  $('install').hidden = mode === 'link' || !share;
  $('copy-link').hidden = mode !== 'link';
  $('copy-export').hidden = mode === 'link';
  $('link-mode').setAttribute('aria-pressed', String(mode === 'link'));
  $('export-error').hidden = Boolean(share) || !profile;
  $('export-error').textContent = !share && profile
    ? 'This link is too long. Download and verify a public repository config for this list of methods.' : '';
  const disclosures = new Set(profile?.methods.map(method => providers[method.type].manual?.publicationNotice).filter(Boolean));
  $('publication-notice').textContent = [...disclosures].join(' ');
  $('publication-notice').hidden = !disclosures.size;
  $('output').parentElement.dataset.format = mode;
  $('output').textContent = share && mode !== 'link'
    ? mode === 'prompt' ? agentPrompt(platform, profile, share, repo) : codeFor(platform, profile, share)
    : '';
  $('export-note').textContent = mode === 'link' ? '' : mode === 'prompt'
    ? 'Paste the prompt into the AI tool that has access to your project.'
    : exportNote(platform, profile?.badge);
  $('download-badge').textContent = badge.preset === 'gallery' ? 'Download 6× PNG' : 'Download badge SVG';
  $('open-support').hidden = !share;
  $('open-support').textContent = destination ? 'Open ↗' : 'Preview ↗';
  if (share) $('open-support').href = share;
  else $('open-support').removeAttribute('href');
  $('copy-export').disabled = !share;
  $('copy-link').disabled = !share;
  $('copy-export').textContent = mode === 'prompt' ? 'Copy prompt' : 'Copy code';
  $('prompt-mode').setAttribute('aria-pressed', String(mode === 'prompt'));
  $('code-mode').setAttribute('aria-pressed', String(mode === 'code'));
  $('copy-status').textContent = '';
  const preview = $('support-preview');
  preview.replaceChildren();
  if (destination) {
    preview.replaceChildren(element('h3', 'support-title', destination.name),
      element('p', 'support-description', destination.target));
    if (destination.checkoutNote) preview.append(element('p', 'support-description', destination.checkoutNote));
    if (destination.requestDetails) preview.append(element('p', 'payment-target request-details', destination.requestDetails));
  } else if (profile) {
    renderSupporter(preview, profile, { preview: true });
  }
}

function describePaymentInput() {
  const provider = providers[$('payment-type').value];
  $('payment-input-label').textContent = provider?.wallet ? 'Stripe Payment Link'
    : provider?.manual ? 'Enrolled email or U.S. mobile'
    : provider?.address ? provider.name + ' address' : 'Payment link or handle';
  $('payment-input').placeholder = provider?.example || 'paypal.me/yourname';
}

function downloadFile(name, data, mime) {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = element('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function chooseBadge(next) {
  badge = next;
  const url = new URL(location.href);
  if (badge.gallery !== (url.searchParams.get('badge') ?? undefined)) {
    if (badge.gallery) url.searchParams.set('badge', badge.gallery);
    else url.searchParams.delete('badge');
    history.replaceState(history.state, '', url);
  }
  drawBadge();
  refresh();
}

function addPreset(id, name, design) {
  const button = element('button', 'preset-button');
  button.type = 'button';
  button.dataset.preset = id;
  button.setAttribute('aria-label', name);
  const art = element('span', 'preset-art');
  art.setAttribute('aria-hidden', 'true');
  art.innerHTML = badgeMarkup(design);
  button.append(art, element('span', 'preset-name', name));
  button.addEventListener('click', () => {
    if (badge.preset === id) return;
    chooseBadge(design);
    $('customize').open = false;
    setBadgeFields();
  });
  $('presets').append(button);
}

for (const [id, provider] of Object.entries(providers)) {
  const label = provider.wallet ? provider.name + ' · ' + provider.wallet.name : provider.name;
  $('payment-type').add(new Option(label, id));
}
$('create-stripe-link').href = providers.stripe.wallet.createLink;
$('setup-apple-pay').addEventListener('click', () => {
  $('payment-type').value = 'stripe';
  describePaymentInput();
  refresh();
  $('payment-input').focus();
});
restore();
const gallery = galleryBadgeId(new URLSearchParams(location.search).get('badge'));
if (gallery) {
  badge = normalizeBadge({ preset: 'gallery', gallery });
  $('customize').open = false;
}
for (const preset of presets) addPreset(preset.id, preset.name, { ...defaultBadge, preset: preset.id });
// Keep the editor mounted for the entire round trip. The picker history
// entry contains no draft or return URL. Reloading it opens the public
// gallery, where adding a badge always goes to this site's own setup.
function connectGallery() {
  const editor = $('studio');
  const opener = $('gallery-choice');
  const galleryNav = $('studio-gallery');
  const setupNav = $('studio-home');
  const url = galleryNav.href;
  const title = document.title;
  // Keep navigation relative to the installation root even during pushState.
  for (const link of document.querySelectorAll('header.top a')) link.href = new URL(link.getAttribute('href'), location.href);
  let page;
  let selection;
  let returnFocus;
  let scroll;
  let leaving = false;

  function finish(id) {
    if (!page || leaving) return;
    leaving = true;
    selection = galleryBadgeId(id);
    history.back();
  }

  function showPicker() {
    if (page) return;
    scroll = window.scrollY;
    page = createGallery({ selected: badge.gallery, onSelect: finish, onCancel: () => finish() });
    editor.hidden = true;
    editor.after(page);
    setupNav.removeAttribute('aria-current');
    galleryNav.setAttribute('aria-current', 'page');
    document.title = 'Choose a badge · Buy Me Compute';
    window.scrollTo(0, 0);
    page.querySelector('h1').focus({ preventScroll: true });
  }

  function showEditor() {
    if (!page) return;
    page.remove();
    page = null;
    editor.hidden = false;
    galleryNav.removeAttribute('aria-current');
    setupNav.setAttribute('aria-current', 'page');
    document.title = title;
    if (selection) {
      chooseBadge(normalizeBadge({ preset: 'gallery', gallery: selection }));
      $('customize').open = false;
      setBadgeFields();
    }
    window.scrollTo(0, scroll);
    (selection ? opener : returnFocus).focus({ preventScroll: true });
    selection = null;
    leaving = false;
  }

  function open(event) {
    if (event.currentTarget === galleryNav && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
    event.preventDefault();
    if (page) return;
    returnFocus = event.currentTarget;
    history.pushState({ galleryPicker: true }, '', url);
    showPicker();
  }
  opener.addEventListener('click', open);
  galleryNav.addEventListener('click', open);
  setupNav.addEventListener('click', event => {
    if (!page || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    finish();
  });
  window.addEventListener('popstate', event => {
    if (event.state?.galleryPicker && location.href === url) showPicker();
    else showEditor();
  });
  document.addEventListener('keydown', event => {
    if (page && event.key === 'Escape') {
      event.preventDefault();
      finish();
    }
  });
}

const galleryChoice = element('button', 'preset-button');
galleryChoice.type = 'button';
galleryChoice.id = 'gallery-choice';
galleryChoice.dataset.preset = 'gallery';
galleryChoice.innerHTML = `<span class="preset-art" aria-hidden="true"></span><span class="preset-name">Gallery</span>`;
$('presets').append(galleryChoice);

function drawGalleryChoice() {
  const id = badge.gallery;
  const art = galleryChoice.firstElementChild;
  if (id) {
    art.replaceChildren(galleryImage(id));
    galleryChoice.setAttribute('aria-label', badgeName(id) + ' selected. Change in Gallery');
    galleryChoice.lastElementChild.replaceChildren('Gallery', element('span', 'gallery-title', ' · ' + badgeName(id)));
  } else {
    art.innerHTML = '<svg class="gallery-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>';
    galleryChoice.setAttribute('aria-label', 'Gallery');
    galleryChoice.lastElementChild.textContent = 'Gallery';
  }
}
connectGallery();
shapeCrystal(document.querySelector('.badge-stage'), document.querySelector('.glass-rim'));

setBadgeFields();
for (const [key, input] of Object.entries(fields)) {
  input.addEventListener('input', () => {
    if (input.disabled) return;
    chooseBadge(normalizeBadge({ ...badge, [key]: key === 'depth' ? input.value === 'raised' : input.value }));
  });
}
$('custom-design').addEventListener('click', () => {
  chooseBadge(normalizeBadge({ ...badge, preset: 'custom' }));
  setBadgeFields();
  fields.text.focus();
});

function focusSharing() {
  $('export-title').focus({ preventScroll: true });
  $('export-title').scrollIntoView({ block: 'start' });
}
$('review-share').addEventListener('click', focusSharing);
$('setup-form').addEventListener('submit', event => {
  event.preventDefault();
  refresh(true);
  if (profile) focusSharing();
});
$('creator-name').addEventListener('input', () => refresh());
$('creator-for').addEventListener('input', () => refresh());
$('payment-input').addEventListener('input', () => refresh());
$('payment-input').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing) {
    event.preventDefault();
    refresh(true);
    if (profile) focusSharing();
  }
});
$('payment-type').addEventListener('change', () => {
  describePaymentInput();
  refresh();
});
$('add-payment').addEventListener('click', () => addPayment());
$('direct-link').addEventListener('change', () => refresh());
$('discard-draft').addEventListener('click', () => {
  unreadableDraft = false;
  $('discard-draft').hidden = true;
  drawMethods();
  refresh();
  $('payment-input').focus();
});
$('platform').addEventListener('change', () => {
  platformChoice[mode] = $('platform').value;
  drawExport();
  save();
});
for (const id of ['link', 'prompt', 'code']) {
  $(id + '-mode').addEventListener('click', () => {
    mode = id;
    populatePlatforms();
    drawExport();
    save();
  });
}
$('repo').addEventListener('input', () => {
  repoCheck?.controller.abort();
  repoCheck = null;
  save();
  drawExport();
});
$('verify-repo').addEventListener('click', verifyRepo);
$('copy-export').addEventListener('click', async () => {
  const text = $('output').textContent;
  const copied = await copyText(text);
  if (text === $('output').textContent) $('copy-status').textContent = copied ? 'Copied' : 'Select and copy the text above.';
});
$('copy-link').addEventListener('click', async () => {
  const url = currentUrl;
  const copied = await copyText(url);
  if (url === currentUrl && mode === 'link') $('copy-status').textContent = copied ? 'Link copied' : 'Open the payment link and copy its address.';
});
$('download-config').addEventListener('click', () => {
  if (profile) downloadFile('buymecompute.json', JSON.stringify(profile, null, 2) + '\n', 'application/json');
});
populatePlatforms();
drawMethods();
drawBadge();
describePaymentInput();
refresh();
