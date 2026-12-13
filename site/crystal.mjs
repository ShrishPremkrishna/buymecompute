// The plate has a rounded, polished perimeter. Shade only that narrow band,
// once per size, leaving the moving backdrop to the browser's compositor.
function paintRim(canvas, width, height, radius) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.width = Math.round(width * scale);
  const h = canvas.height = Math.round(height * scale);
  const r = radius * scale;
  const bevel = Math.max(7, Math.min(15, width * .015)) * scale;
  const picture = ctx.createImageData(w, h);
  const pixels = picture.data;
  const bell = x => Math.exp(-x * x);

  for (let y = 0; y < h; y++) {
    const dy = Math.min(y + .5, h - y - .5);
    const py = Math.max(0, r - dy);
    const v = (y + .5) / h;
    for (let x = 0; x < w; x++) {
      if (dy >= r && x > bevel * 1.65 && x < w / 2) x = Math.floor(w - bevel * 1.65);
      const dx = Math.min(x + .5, w - x - .5);
      const px = Math.max(0, r - dx);
      const length = Math.sqrt(px * px + py * py);
      const t = (r - length) / bevel;
      if (t < 0 || t > 1.65) continue;

      // The normal sweeps through two strip lights and a broad softbox at
      // each corner. Grazing rays also catch the back edge through the bevel.
      const nx = px / length;
      const ny = py / length;
      const u = (x + .5) / w;
      const angle = nx * ny * 2;
      const key = bell((nx - (u < .5 ? .63 : .72)) / .105);
      const strip = nx * (.48 * bell((v - .28) * 8) + .94 * bell((v - .79) * 13));
      const side = nx * (.66 + .28 * Math.cos(v * 24 + (u < .5 ? 1.5 : 0)));
      const sparkle = nx * (bell((v - (u < .5 ? .45 : .69)) * 42) +
        1.4 * bell((v - (u < .5 ? .81 : .15)) * 40) + .65 * bell((v - .22) * 54));
      const sky = ny * (.34 + .3 * Math.cos(10 * u + 1.4));
      const horizon = ny * (v < .5 ? .75 : .47) * (.38 + .62 * bell((u - .54) * 4));
      const light = .21 + sky + strip + .82 * angle + key + side * .53;
      const lip = bell((t - .055) / .053);
      const roll = bell((t - .23) / .15);
      const inside = bell((t - .8) / .24);
      const glint = bell((t - .31 - .12 * nx) / .046);
      const reflected = bell((t - .91) / .046);
      const caustic = (strip + angle + side) * (glint + .5 * reflected);
      const flare = sparkle * (bell((t - .34) / .12) + .4 * bell((t - .83) / .23));
      const value = 14 + (115 + 126 * light + 125 * horizon) * lip + 113 * light * roll +
        49 * light * inside + 120 * caustic + (62 * light + 37 * horizon) * reflected + 154 * flare;
      const dispersion = 76 * (angle + strip + .5 * side + sparkle) * (bell((t - .30) / .074) - bell((t - .46) / .086));
      const i = (y * w + x) * 4;
      pixels[i] = value + dispersion;
      pixels[i+1] = value + 16;
      pixels[i+2] = value + 27 - dispersion;
      pixels[i+3] = 255 * Math.min(1, .84 * lip + .42 * roll + .3 * inside + .28 * caustic + .48 * flare + value / 320) *
        Math.min(1, (1.65 - t) * 3);
    }
  }
  ctx.putImageData(picture, 0, 0);
}

// Cut the lens itself away at the bearings. Edge-on panes reveal the actual
// field behind each opening, independent of the plate's refraction.
export function shapeCrystal(lens, canvas, row) {
  const reshape = () => {
    const plate = lens.getBoundingClientRect();
    if (!plate.width || !plate.height) return;
    const radius = parseFloat(getComputedStyle(lens).borderTopLeftRadius);
    paintRim(canvas, lens.offsetWidth, lens.offsetHeight, radius);
    if (!row) return;
    let path = `M0 0 H${plate.width} V${plate.height} H0 Z`;
    for (const aperture of row.children) {
      const rect = aperture.getBoundingClientRect();
      const x = rect.left - plate.left, y = rect.top - plate.top;
      const w = rect.width, h = rect.height, r = w * .13;
      path += ` M${x+r} ${y} h${w-2*r} q${r} 0 ${r} ${r} v${h-2*r} q0 ${r} ${-r} ${r} h${2*r-w} q${-r} 0 ${-r} ${-r} v${2*r-h} q0 ${-r} ${r} ${-r} Z`;
    }
    lens.style.clipPath = `path(evenodd, "${path}")`;
  };
  const observer = new ResizeObserver(reshape);
  observer.observe(lens);
  if (row) observer.observe(row);
}
