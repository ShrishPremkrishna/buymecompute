# Address validation primitives

`address-primitives.mjs` is a browser ESM bundle of scoped exports from these pinned MIT packages. The adjacent files contain their original licenses.

| Package | Registry tarball | Tarball SHA-256 |
| --- | --- | --- |
| [@noble/hashes 1.8.0](https://github.com/paulmillr/noble-hashes/tree/1.8.0) | [hashes-1.8.0.tgz](https://registry.npmjs.org/@noble/hashes/-/hashes-1.8.0.tgz) | `e8a765d92c04faaccba8776411c5038cb195f812ee629fce07e1d2e6aec80ea0` |
| [@scure/base 1.2.6](https://github.com/paulmillr/scure-base/tree/1.2.6) | [base-1.2.6.tgz](https://registry.npmjs.org/@scure/base/-/base-1.2.6.tgz) | `09c1bdef467fd38e0d6a96dd56511c0b8d8d5cff6d4c6bd387dae6b31048e82c` |

Both archives were checked against the registry’s published SHA-512 integrity before extracting them. A local Bun 1.4.5 executable bundled these exports. The scratch checkout had `noble-hashes/package` and `scure-base/package` extraction directories linked to the corresponding scoped names under `node_modules`. The build ran no package installation or lifecycle scripts.

```js
export { sha256 } from '@noble/hashes/sha2';
export { keccak_256 } from '@noble/hashes/sha3';
export { base58, createBase58check, bech32, bech32m } from '@scure/base';
```

```sh
bun build verified-address-primitives.mjs --target browser --format esm --minify-syntax --outfile address-primitives.mjs
```

Bundle SHA-256 `10b8d3a0aa3627ac20493e3aafc1b043a1eed83b6aa2772c464c5e48edce45f1`.

The bundle has no runtime imports or network access. Buy Me Compute supplies the Bitcoin version, network and witness checks, the Solana decoded-length check, and the [EIP-55 mixed-case check](https://eips.ethereum.org/EIPS/eip-55).
