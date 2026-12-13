import { parsePayment, paymentDestination } from './payments.mjs?v=8';
import { galleryBadgeId } from '../gallery/art.mjs?v=8';

export const defaultBadge = {
  preset: 'classic', text: 'Buy me compute', background: '#2849ec',
  ink: '#ffffff', shape: 'pill', depth: false
};

export const presets = [
  { id: 'classic', name: 'Classic' },
  { id: 'terminal', name: 'Terminal' },
  { id: 'keycap', name: 'Enter key' },
  { id: 'arcade', name: 'Arcade' },
  { id: 'ticket', name: 'Ticket' }
];

function cleanText(value, limit) {
  if (typeof value !== 'string') return '';
  return Array.from(value.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, limit).join('');
}

const color = (value, fallback) => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value) ? value : fallback;

export function normalizeBadge(raw) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const gallery = b.preset === 'gallery' && galleryBadgeId(b.gallery);
  if (gallery) return { ...defaultBadge, preset: 'gallery', gallery };
  return {
    preset: presets.some(preset => preset.id === b.preset) || b.preset === 'custom' ? b.preset : defaultBadge.preset,
    text: cleanText(b.text, 30) || defaultBadge.text,
    background: color(b.background, defaultBadge.background),
    ink: color(b.ink, defaultBadge.ink),
    shape: ['pill', 'rounded', 'square'].includes(b.shape) ? b.shape : defaultBadge.shape,
    depth: b.depth === true
  };
}

export function normalizeProfileMethod(entry) {
  if (!entry || typeof entry.type !== 'string' || !entry.type || typeof entry.value !== 'string') return null;
  return parsePayment(entry.value, entry.type).method ?? null;
}

export function normalizeProfile(raw) {
  if (!raw || raw.version !== 2 || !Array.isArray(raw.methods)) return null;
  const name = cleanText(raw.name, 60);
  const methods = [];
  const keys = new Set();
  for (const entry of raw.methods) {
    const method = normalizeProfileMethod(entry);
    if (!method) return null;
    const key = method.type + ':' + method.value;
    if (!keys.has(key)) methods.push(method);
    keys.add(key);
  }
  if (!methods.length) return null;
  return { version: 2, name, for: cleanText(raw.for, 140), badge: normalizeBadge(raw.badge), methods };
}

// A fragment travels with the embed. Browsers do not send it in HTTP requests.
const MAX_FRAGMENT = 12000;

export function encodeProfile(profile) {
  const bytes = new TextEncoder().encode(JSON.stringify(profile));
  if (bytes.length > MAX_FRAGMENT * 3 / 4) return null;
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
    .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function decodeProfile(fragment) {
  if (fragment.length > MAX_FRAGMENT || !/^[A-Za-z0-9_-]+$/.test(fragment)) return null;
  try {
    const bytes = Uint8Array.from(atob(fragment.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
    return normalizeProfile(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  } catch {
    return null;
  }
}

export function supportUrl(profile, base, repo = '') {
  const url = new URL('support/', base);
  if (repo) {
    url.searchParams.set('gh', repo);
  } else {
    const payload = encodeProfile(profile);
    if (!payload) return null;
    url.hash = payload;
  }
  return url.href;
}

export function checkoutUrl(profile, base, repo = '', { direct = false } = {}) {
  const validated = normalizeProfile(profile);
  if (!validated) return null;
  if (direct && !repo && validated.methods.length === 1) {
    const { capability, url } = paymentDestination(validated.methods[0]);
    if (capability === 'web' && new URL(url).protocol === 'https:') return url;
  }
  return supportUrl(validated, base, repo);
}

export function supporterTitle(profile) {
  return profile.name ? 'Buy ' + profile.name + ' compute' : 'Support this creator’s compute';
}
