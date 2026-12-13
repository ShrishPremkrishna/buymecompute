// With the site running locally: node scripts/render-gallery.mjs http://localhost:8765/
// Render the original HTML/CSS art with its fonts and effects. Requires agent-browser, FFmpeg and cwebp.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const page = new URL(process.argv[2] || 'http://localhost:8765/');
if (!['localhost', '127.0.0.1', '[::1]'].includes(page.hostname)) {
  throw new Error('Use the local static site server to render the gallery.');
}
page.search = 'stickers&source-art';
const dir = fileURLToPath(new URL('../site/gallery/', import.meta.url));
const scratch = mkdtempSync(join(tmpdir(), 'bmc-gallery-'));
const browserSession = `${process.env.AGENT_BROWSER_SESSION || 'bmc'}-gallery-render-v3`;
const cols = 2;
const gridRows = 2;
// Give the original art room for its shadows, then keep the grid away from the viewport edge.
const cellWidth = 344;
const cellHeight = 284;
const gutter = 16;
// Render the source CSS at triple its normal size on a 2× viewport. Some browsers
// clamp the device scale to 2, so verify the capture size before encoding.
const zoom = 3;
const deviceScale = 2;
const scale = zoom * deviceScale;
const width = (cols * cellWidth + 2 * gutter) * scale;
const height = (gridRows * cellHeight + 2 * gutter) * scale;
const previewDir = 'preview-v3';
const masterDir = scale + 'x';
const previews = [[1, '.webp'], [2, '@2x.webp'], [3, '@3x.webp']];

function browser(...args) {
  return execFileSync('agent-browser', ['--session', browserSession, '--pin-tab', ...args], { encoding: 'utf8' });
}

function readFrame() {
  const png = join(scratch, 'gallery.png');
  browser('screenshot', '--screenshot-format', 'png', png);
  return execFileSync('ffmpeg', ['-v', 'error', '-threads', '1', '-i', png, '-frames:v', '1', '-threads', '1', '-f', 'rawvideo',
    '-pix_fmt', 'rgb24', 'pipe:1'], { maxBuffer: width * height * 3 + 1024 });
}

function artworkPixels(black, white, id, index) {
  const stride = cellWidth * scale;
  const rows = cellHeight * scale;
  const x0 = index % cols * stride + gutter * scale;
  const y0 = Math.floor(index / cols) * rows + gutter * scale;
  const pixels = new Uint8Array(stride * rows * 4);
  let left = stride, top = rows, right = 0, bottom = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < stride; x++) {
      const src = ((y0 + y) * width + x0 + x) * 3;
      const dst = (y * stride + x) * 4;
      // Black and white composites separate the original color from the missing alpha channel.
      const delta = white[src] - black[src] + white[src + 1] - black[src + 1] + white[src + 2] - black[src + 2];
      const alpha = 255 - Math.round(delta / 3);
      if (alpha === 0) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
      for (let channel = 0; channel < 3; channel++) {
        pixels[dst + channel] = Math.min(255, Math.round(black[src + channel] * 255 / alpha));
      }
      pixels[dst + 3] = alpha;
    }
  }
  if (right <= left || bottom <= top) throw new Error(`Gallery design ${id} was blank.`);
  // A bleed, viewport artifact, or clipped shadow changes the matte at the edge of the cell.
  if (left < scale || top < scale || right >= stride - scale || bottom >= rows - scale) {
    throw new Error(`The capture cell for ${id} needs a transparent border on all four sides.`);
  }
  left = Math.floor(left / scale) * scale - scale;
  top = Math.floor(top / scale) * scale - scale;
  const w = Math.ceil((right + 1) / scale) * scale + scale - left;
  const h = Math.ceil((bottom + 1) / scale) * scale + scale - top;
  const crop = Buffer.alloc(w * h * 4);
  for (let row = 0; row < h; row++) {
    const start = ((top + row) * stride + left) * 4;
    crop.set(pixels.subarray(start, start + w * 4), row * w * 4);
  }
  return { w, h, crop };
}

function downsample({ w, h, crop }, factor) {
  const width = w / factor;
  const height = h / factor;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let alpha = 0, red = 0, green = 0, blue = 0;
      for (let row = 0; row < factor; row++) {
        for (let col = 0; col < factor; col++) {
          const i = ((y * factor + row) * w + x * factor + col) * 4;
          const a = crop[i + 3];
          alpha += a;
          red += crop[i] * a;
          green += crop[i + 1] * a;
          blue += crop[i + 2] * a;
        }
      }
      const i = (y * width + x) * 4;
      pixels[i + 3] = Math.round(alpha / (factor * factor));
      // Average colors in premultiplied alpha so transparent pixels do not darken the edges.
      if (pixels[i + 3]) {
        pixels[i] = Math.round(red / alpha);
        pixels[i + 1] = Math.round(green / alpha);
        pixels[i + 2] = Math.round(blue / alpha);
      }
    }
  }
  return { w: width, h: height, crop: pixels };
}

function png({ w, h, crop }) {
  return execFileSync('ffmpeg', ['-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgba',
    '-video_size', w + 'x' + h, '-i', 'pipe:0', '-frames:v', '1', '-c:v', 'png',
    '-pred', 'mixed', '-threads', '1', '-f', 'image2pipe', 'pipe:1'], { input: crop, maxBuffer: w * h * 4 + 1024 });
}

function preview(input, file) {
  execFileSync('cwebp', ['-quiet', '-z', '6', input, '-o', file]);
}

try {
  browser('set', 'viewport', String(width / deviceScale), String(height / deviceScale), String(deviceScale));
  browser('open', page.href);
  browser('snapshot', '-i');
  browser('wait', '.sheet figure:last-child', '--timeout', '5000');
  const ids = JSON.parse(browser('eval', `(async () => {
    const sheet = document.querySelector('.sheet');
    sheet.id = 'badge-capture';
    document.body.replaceChildren(sheet);
    const style = document.createElement('style');
    style.textContent = \`
      html { overflow: hidden; background: #000; }
      body { overflow: hidden; background: transparent; }
      #badge-capture { zoom: ${zoom}; grid-template-columns: repeat(${cols}, ${cellWidth}px);
        grid-auto-rows: ${cellHeight}px; width: ${width / scale}px; height: ${height / scale}px;
        padding: ${gutter}px; gap: 0; background: transparent; }
      #badge-capture figure { margin: 0; min-height: 0; padding: 0; border: 0;
        border-radius: 0; box-shadow: none; background: transparent; contain: paint; }
      #badge-capture :is(h1, figcaption) { display: none; }
      #badge-capture * { animation: none !important; }
      #badge-capture .sticker-front { transform: none; }
    \`;
    document.head.append(style);
    await document.fonts.ready;
    await Promise.all(Array.from(sheet.querySelectorAll('img'), image => image.decode()));
    const figures = Array.from(sheet.querySelectorAll('figure'));
    window.captureGalleryBatch = (offset) => {
      const batch = figures.slice(offset, offset + ${cols * gridRows});
      sheet.replaceChildren(...batch);
    };
    return figures.map(figure => figure.querySelector('button[data-badge]').dataset.badge);
  })()`));
  if (ids.length === 0 || new Set(ids).size !== ids.length || ids.some(id => !/^[a-z0-9]+$/.test(id))) {
    throw new Error('The gallery must contain distinct, valid design IDs.');
  }
  mkdirSync(join(scratch, masterDir));
  mkdirSync(join(scratch, previewDir));
  const sizes = {};
  for (let offset = 0; offset < ids.length; offset += cols * gridRows) {
    browser('eval', `window.captureGalleryBatch(${offset}); document.documentElement.style.background = "#000"`);
    const black = readFrame();
    browser('eval', 'document.documentElement.style.background = "#fff"');
    const white = readFrame();
    if (black.length !== width * height * 3 || white.length !== black.length) {
      throw new Error('The renderer did not capture the requested pixel density.');
    }
    ids.slice(offset, offset + cols * gridRows).forEach((id, index) => {
      const master = artworkPixels(black, white, id, index);
      const input = join(scratch, 'preview-input.png');
      writeFileSync(join(scratch, masterDir, id + '.png'), png(master));
      for (const [density, suffix] of previews) {
        writeFileSync(input, png(downsample(master, scale / density)));
        preview(input, join(scratch, previewDir, id + suffix));
      }
      sizes[id] = [master.w / scale, master.h / scale];
    });
  }
  // Keep installed 2× and 4× artwork URLs immutable. Publish this generation
  // only once every capture and encode succeeds.
  mkdirSync(join(dir, masterDir), { recursive: true });
  mkdirSync(join(dir, previewDir), { recursive: true });
  for (const id of ids) {
    const files = [join(masterDir, id + '.png'), ...previews.map(([, suffix]) => join(previewDir, id + suffix))];
    for (const file of files) {
      copyFileSync(join(scratch, file), join(dir, file));
    }
  }
  const entries = Object.entries(sizes).map(([id, size]) => '  ' + JSON.stringify(id) + ': [' + size.join(', ') + ']');
  writeFileSync(join(dir, 'sizes-v3.mjs'), '// Generated by scripts/render-gallery.mjs. Dimensions are CSS pixels.\n' +
    'export const galleryHighResArtwork = {\n' + entries.join(',\n') + '\n};\n');
  console.log('Rendered ' + ids.length + ' gallery designs with 6× masters and 1×/2×/3× previews.');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
