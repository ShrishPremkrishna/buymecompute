import { normalizeProfile } from './profile.mjs?v=8';

export function parseRepoRef(value) {
  if (typeof value !== 'string') return null;
  const match = /^([A-Za-z0-9][A-Za-z0-9-]{0,38})\/(?!\.{1,2}$)([A-Za-z0-9._-]{1,100})$/.exec(value.trim());
  return match ? { owner: match[1], repo: match[2] } : null;
}

export function classicSupportUrl(source, base) {
  const url = new URL('pay/', base);
  url.searchParams.set('gh', source.owner + '/' + source.repo);
  return url.href;
}

export async function loadRepoConfig(ref, { signal } = {}) {
  const source = parseRepoRef(ref);
  if (!source) throw new Error('Enter a public repository as owner/repository.');
  const url = 'https://raw.githubusercontent.com/' + source.owner + '/' + source.repo + '/HEAD/buymecompute.json';
  let response;
  try {
    response = await fetch(url, { credentials: 'omit', cache: 'no-store', signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Could not reach GitHub. Check your connection and try again.');
  }
  if (response.status === 404) throw new Error('No buymecompute.json found at the root of the public repository.');
  if (!response.ok) throw new Error('Could not read buymecompute.json from GitHub (HTTP ' + response.status + ').');
  let raw;
  try {
    raw = await response.json();
  } catch {
    throw new Error('The repository’s buymecompute.json is not valid JSON.');
  }
  if (raw && (raw.version === undefined || raw.version === 1) && !Object.hasOwn(raw, 'methods') &&
    typeof raw.name === 'string' && raw.name.trim() &&
    raw.pay && typeof raw.pay === 'object' && !Array.isArray(raw.pay)) {
    // The classic page owns validation and rendering of compute units and tiers.
    return { kind: 'classic', source };
  }
  const profile = normalizeProfile(raw);
  if (!profile) throw new Error('The repository’s buymecompute.json needs a Studio badge profile with valid payment methods.');
  return { kind: 'studio', source, profile };
}
