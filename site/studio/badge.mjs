import { normalizeBadge } from './profile.mjs?v=7';
import { galleryBadgeImage } from '../gallery/art.mjs?v=7';

export function badgeMarkup(input, galleryBase) {
  const badge = normalizeBadge(input);
  const image = galleryBadgeImage(badge.gallery, galleryBase);
  if (!image) return badgeSvg(badge);
  const { src, srcset, alt, width, height } = image;
  const sources = srcset ? ' srcset="' + escapeHtml(srcset) + '"' : '';
  return '<img src="' + escapeHtml(src) + '"' + sources + ' alt="' + escapeHtml(alt) +
    '" width="' + width + '" height="' + height + '" />';
}

export function badgeDownload(input, galleryBase) {
  const badge = normalizeBadge(input);
  const image = galleryBadgeImage(badge.gallery, galleryBase);
  return image
    ? { href: image.highResSrc || image.src, filename: 'buy-me-compute-' + badge.gallery + '.png' }
    : { href: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(badgeSvg(badge)), filename: 'buymecompute-badge.svg' };
}

export function escapeHtml(text) {
  return String(text).replace(/[&<>"'{}]/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '{': '&#123;', '}': '&#125;'
  })[char]);
}

const chip = '<g fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="4" y="4" width="13" height="13" rx="3"/><rect x="8" y="8" width="5" height="5" rx="1"/><path d="M8 1v3m5-3v3m-5 13v3m5-3v3M1 8h3m-3 5h3m13-5h3m-3 5h3"/></g>';
const mono = 'ui-monospace, SFMono-Regular, Menlo, monospace';
const sans = 'system-ui, -apple-system, sans-serif';

function label(text, x, y, width, fill, size, family = sans) {
  const length = Array.from(text).length;
  const fit = length * size * 0.67 > width ? ' textLength="' + width + '" lengthAdjust="spacingAndGlyphs"' : '';
  return '<text x="' + x + '" y="' + y + '" fill="' + fill + '" font-family="' + family + '" font-weight="700" font-size="' + size + '"' + fit + '>' + escapeHtml(text) + '</text>';
}

export function badgeSvg(input) {
  const b = normalizeBadge(input);
  const rectangle = (x, y, w, h, rx, fill) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + rx + '" fill="' + fill + '"/>';
  const text = (x, y, width, ink, size, family) => label(b.text, x, y, width, ink, size, family);
  let art;
  switch (b.preset) {
    case 'terminal':
      art = rectangle(1, 1, 222, 62, 12, '#111926') + rectangle(2, 2, 220, 18, 10, '#273244') +
        '<path d="M2 19H222" stroke="#3a4a5d"/><circle cx="13" cy="11" r="2.7" fill="#ff6a62"/><circle cx="23" cy="11" r="2.7" fill="#ffbd55"/><circle cx="33" cy="11" r="2.7" fill="#42d884"/>' +
        label('$', 13, 46, 16, '#80edaa', 17, mono) + text(32, 46, 179, '#ecf5f1', 15, mono);
      break;
    case 'keycap':
      art = rectangle(1, 9, 222, 53, 13, '#131526') + rectangle(1, 2, 222, 53, 13, '#3a415b') +
        rectangle(7, 7, 210, 40, 9, '#272e45') + text(20, 33, 155, '#aafed2', 15, mono) +
        label('↵', 186, 35, 24, '#aafed2', 23, mono);
      break;
    case 'arcade':
      art = '<path d="M8 2h208v7h7v44h-7v8H8v-8H1V9h7z" fill="#101529"/><path d="M11 5h202v7h7v35h-7v7H11v-7H4V12h7z" fill="#2b5bff"/><path d="M11 8h202v4H11z" fill="#79a2ff"/><path d="M12 47h200v5H12z" fill="#143bba"/><path d="m14 22 10 6-10 6z" fill="#fff"/>' +
        text(32, 32, 175, '#ffffff', 15, mono) + label('INSERT COIN', 33, 44, 100, '#fff69f', 8, mono);
      break;
    case 'ticket':
      art = '<path d="M7 3h210v19a10 10 0 0 0 0 20v19H7V42a10 10 0 0 0 0-20z" fill="#ffcf89"/><path d="M171 5v54" stroke="#9a633d" stroke-dasharray="3 4"/>' +
        label('ADMIT ONE', 21, 20, 100, '#754426', 9, mono) + text(21, 41, 138, '#352117', 15, mono) +
        label('GPU·h', 177, 35, 34, '#754426', 10, mono);
      break;
    default: {
      const radius = { pill: 31, rounded: 11, square: 2 }[b.shape];
      const depth = b.depth ? 8 : 0;
      art = (depth ? rectangle(1, 2 + depth, 222, 52, radius, '#151c36') : '') +
        rectangle(1, depth ? 2 : 5, 222, depth ? 52 : 54, radius, b.background) +
        '<g color="' + b.ink + '" transform="translate(16 ' + (depth ? 17 : 21) + ')">' + chip + '</g>' +
        text(48, depth ? 34 : 38, 162, b.ink, 16);
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="224" height="64" viewBox="0 0 224 64" role="img" aria-label="' + escapeHtml(b.text) + '"><title>' + escapeHtml(b.text) + '</title>' + art + '</svg>';
}
