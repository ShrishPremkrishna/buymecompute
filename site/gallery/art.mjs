import * as sizes from './sizes.mjs?v=8';

export function galleryBadgeId(value) {
  return typeof value === 'string' && Object.hasOwn(sizes.galleryArtwork, value) ? value : '';
}

export function galleryBadgeImage(value, base = import.meta.url) {
  const id = galleryBadgeId(value);
  if (!id) return null;
  const src = new URL(id + '.png', base).href;
  const dimensions = sizes.galleryHighResArtwork?.[id];
  const [width, height] = dimensions || sizes.galleryArtwork[id];
  const highResSrc = new URL((dimensions ? '6x/' : '4x/') + id + '.png', base).href;
  const folder = dimensions ? 'preview-v3/' : 'preview/';
  const previews = [new URL(folder + id + '.webp', base).href, new URL(folder + id + '@2x.webp', base).href];
  if (dimensions) previews.push(new URL(folder + id + '@3x.webp', base).href);
  return {
    src, highResSrc, width, height, alt: 'Buy Me Compute (' + id + ' badge)',
    srcset: dimensions
      ? previews[1] + ' 2x, ' + previews[2] + ' 3x, ' + highResSrc + ' 6x'
      : src + ' 2x, ' + highResSrc + ' 4x',
    previewSrcset: previews.map((url, index) => url + ' ' + width * (index + 1) + 'w').join(', ')
  };
}
