# Buy Me Compute

[![Buy Me Compute badge](site/badge.svg)](https://buymecompute.dev/start/)

Make a badge so people can tip you for compute through a payment provider you already use. You don’t need a Buy Me Compute account or a server.

1. Pick a design in the [badge studio](https://buymecompute.dev/start/).
2. Add your public payment link or payment address.
3. Copy a share link or embed the badge in a website or GitHub README.

New badges open a tip page with GPU-hour estimates and a custom USD option. A single web link can skip that page. PayPal.Me and one-time GitHub Sponsors links can request a suggested amount. Existing price and renewal terms stay intact. Other providers set the amount or ask supporters to enter it.

Tips go to the creator through the selected payment method. Buy Me Compute never handles the money or issues compute credits. Use your provider for fees, receipts, and refunds.

[Creator guide](https://buymecompute.dev/docs/) · [Badge gallery](https://buymecompute.dev/?stickers) · [Demo checkout](https://buymecompute.dev/pay/?demo)

## Run locally

Use Node.js 22 or newer and Python 3. There are no dependencies to install.

```sh
npm run dev
```

Open [127.0.0.1:8765](http://127.0.0.1:8765/). The demo checkout uses test data. Run `npm test` in a separate terminal for the Node.js tests. To self-host, serve [`site/`](site/) on any static host.

For browser and gallery acceptance checks, install FFmpeg and keep `agent-browser` with a local browser session on your PATH. Run `node scripts/acceptance/acceptance.mjs`. The gallery renderer also needs `cwebp`. With the local server running, run `node scripts/render-gallery.mjs http://127.0.0.1:8765/` to regenerate the artwork.

## License

[MIT](LICENSE). The [font licenses](site/fonts/LICENSE.md) and vendored dependency notices are included alongside their files.
