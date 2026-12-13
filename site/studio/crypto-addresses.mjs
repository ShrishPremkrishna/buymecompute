import { base58, bech32, bech32m, createBase58check, keccak_256, sha256 } from './vendor/address-primitives.mjs?v=8';

const bitcoinBase58check = createBase58check(sha256);
const base58Address = /^[1-9A-HJ-NP-Za-km-z]+$/;

export function isBitcoinAddress(value) {
  try {
    if (/^[13][1-9A-HJ-NP-Za-km-z]{25,34}$/.test(value)) {
      const payload = bitcoinBase58check.decode(value);
      return payload.length === 21 && (payload[0] === 0 || payload[0] === 5);
    }
    if (!/^bc1/i.test(value) || value.length > 90) return false;

    // BIP 350 uses Bech32 for witness v0 and Bech32m for v1 through v16.
    const encoding = value[3]?.toLowerCase() === 'q' ? bech32 : bech32m;
    const { prefix, words: [version, ...words] } = encoding.decode(value);
    if (prefix !== 'bc' || version === undefined || version > 16) return false;
    const { length } = encoding.fromWords(words);
    return version === 0 ? length === 20 || length === 32 : length >= 2 && length <= 40;
  } catch {
    return false;
  }
}

export function isSolanaAddress(value) {
  // The all-zero public key is the System Program on Solana, a native program.
  // https://solana.com/developers/docs/core/programs/builtin-programs
  return value !== '11111111111111111111111111111111' &&
    value.length >= 32 && value.length <= 44 && base58Address.test(value) && base58.decode(value).length === 32;
}

export function isEthereumAddress(value) {
  if (!/^0x(?!0{40}$)[A-Fa-f0-9]{40}$/.test(value)) return false;
  const address = value.slice(2);
  const lowercase = address.toLowerCase();
  if (address === lowercase || address === address.toUpperCase()) return true;

  // EIP-55 hashes the lowercase hex characters without the 0x prefix.
  const hash = keccak_256(lowercase);
  for (let index = 0; index < address.length; index++) {
    const letter = lowercase[index];
    if (!/[a-f]/.test(letter)) continue;
    const byte = hash[Math.floor(index / 2)];
    const nibble = index % 2 === 0 ? byte >>> 4 : byte & 15;
    if (address[index] !== (nibble >= 8 ? letter.toUpperCase() : letter)) return false;
  }
  return true;
}
