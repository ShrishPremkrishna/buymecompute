import { galleryBadgeImage } from './art.mjs?v=8';
import { galleryArtwork } from './sizes.mjs?v=8';

const names = {
  term: 'Terminal', termlight: 'Light terminal', gpu: 'Graphics card', pcb: 'Circuit board',
  cpu: 'Processor', neonp: 'Pink neon', neonc: 'Blue neon', pixel: 'Arcade', hp: 'Health bar',
  keycap: 'Keycap', enter: 'Enter key', floppy: 'Floppy disk', receipt: 'Receipt', barcode: 'Barcode',
  json: 'JSON', jupyter: 'Notebook', winerr: 'Error dialog', progress: 'Progress bar',
  glitch: 'Glitch', matrix: 'Digital rain', blueprint: 'Blueprint', scope: 'Oscilloscope',
  htop: 'System monitor', ascii: 'ASCII art', badge: 'Status badge', coin: 'Gold coin',
  hex: 'Hexagon', progressring: 'Progress ring', holo: 'Hologram', chrome: 'Chrome',
  nabla: 'Nabla', diecut: 'Die-cut', aurora: 'Aurora', glasspill: 'Glass', brutal: 'Bold arrow',
  caution: 'Caution', starburst: 'Starburst', seal: 'Seal', seal2: 'Lightning seal',
  stamp: 'Postage stamp', ticket: 'Ticket', postit: 'Sticky note', cassette: 'Cassette',
  facts: 'Compute facts', paper: 'Research paper', cloud: 'Cloud', starry: 'Starry night',
  moon: 'Moon', vapor: 'Sunset', riso: 'Risograph', riso2: 'Halftone', bauhaus: 'Bauhaus',
  swiss: 'Swiss', pop: 'Pop art', topo: 'Contours', seigaiha: 'Waves'
};

export const badgeName = id => names[id] || id;

export function galleryImage(id) {
  const art = galleryBadgeImage(id);
  const image = new Image(art.width, art.height);
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.sizes = '(max-width: 640px) 42vw, 232px';
  image.srcset = art.previewSrcset;
  image.src = art.src;
  return image;
}

// Direct visits inspect a design before adding. In setup, selection is
// immediate because the destination and the editing context already exist.
export function createGallery({ selected, onSelect, onCancel } = {}) {
  const page = document.createElement('main');
  page.id = 'gallery';
  page.className = 'product-page';
  page.innerHTML = `<header class="page-intro">
    <div><h1 tabindex="-1">Badge gallery</h1><p></p></div>
  </header><div class="badge-grid"></div>`;
  const heading = page.querySelector('header');
  heading.querySelector('p').textContent = onSelect
    ? 'Choose a design to use in your setup.'
    : 'Choose a design to see it up close, then add it to your setup.';
  if (onCancel) {
    const cancel = document.createElement('button');
    cancel.className = 'glass-button';
    cancel.id = 'gallery-cancel';
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', onCancel);
    heading.append(cancel);
  }
  const grid = page.querySelector('.badge-grid');
  for (const id of Object.keys(galleryArtwork)) {
    const button = document.createElement('button');
    button.className = 'sticker-front';
    button.type = 'button';
    button.dataset.badge = id;
    button.setAttribute('aria-label', (onSelect ? 'Choose ' : 'View ') + badgeName(id));
    if (onSelect) {
      button.setAttribute('aria-pressed', String(id === selected));
      button.addEventListener('click', () => onSelect(id));
    }
    const label = document.createElement('span');
    label.textContent = badgeName(id);
    button.append(galleryImage(id), label);
    grid.append(button);
  }
  return page;
}
