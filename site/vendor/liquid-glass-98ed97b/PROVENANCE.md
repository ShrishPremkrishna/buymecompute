# Liquid Glass by Deepika Rao

- Upstream [deepika-builds/liquid-glass](https://github.com/deepika-builds/liquid-glass/tree/98ed97bd99def529493fd37177228810f6422f6d)
- Pinned commit `98ed97bd99def529493fd37177228810f6422f6d`
- MIT license, with the original copyright and terms in [LICENSE](LICENSE)
- `liquid-glass.js` SHA-256 `dfadcbd3e72646a156bab4f0bde4bfa3baae6ea7ebd54659ccb71fcb6ecfd752`
- `LICENSE` SHA-256 `b79a118386f46c7ef7469df5abcc0d3b49b19e6497d6788642247d9a109d4341`

The two files are byte-for-byte upstream. The landing page loads the script locally and supplies fixed numeric settings to `window.liquidGlass`. The source review found a generated canvas gradient, local SVG construction, browser capability checks and a resize observer. The canvas contains the displacement map. The browser compositor applies it directly to the live backdrop. The script has no dependencies, external requests, storage access, or page screenshot capture.

Chromium supports the SVG backdrop lens. Safari and Firefox use the library’s frosted fallback. The landing page disables backdrop effects when reduced transparency is requested.
