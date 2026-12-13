import { flapColumns, flapLetters, flapPhrases } from './flap-phrases.mjs?v=4';

const hold = 3400;

// Start with separated, occupied panes so the departure is visible even on a
// short phrase. The intervals compress as the rest of the board catches up.
export function planTurn(letters, random = Math.random) {
  const order = letters.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const leaders = [];
  for (const gap of [0, 5, 3]) {
    const spaced = distance => order.findIndex(i =>
      letters[i] !== ' ' && leaders.every(j => Math.abs(i - j) >= distance));
    // A short, widely spaced phrase may have no third letter three cells away.
    let rank = spaced(gap);
    if (rank < 0) rank = spaced(2);
    if (rank >= 0) leaders.push(...order.splice(rank, 1));
  }
  const timings = [];
  [...leaders, ...order].forEach((column, rank) => {
    const phase = rank / (letters.length - 1);
    timings[column] = {
      delay: rank ? Math.round(535 * phase ** .55 + 14 * (random() - .5)) : 0,
      duration: Math.round(960 + random() * 175 - 110 * phase)
    };
  });
  return timings;
}

function part(name) {
  const element = document.createElement('span');
  element.className = name;
  return element;
}

function makePane() {
  const aperture = part('aperture');
  const pane = part('pane');
  const front = part('face');
  const back = part('face reverse');
  const outgoing = part('letter');
  const incoming = part('letter incoming');
  const light = part('reflection');
  const glint = part('reflection');
  front.append(outgoing, incoming, light);
  back.append(glint);
  pane.append(front, back, part('edge top-edge'), part('edge bottom-edge'));
  aperture.append(part('shaft'), pane, part('bearing left'), part('bearing right'));
  return { aperture, pane, outgoing, incoming, light, glint };
}

// A full revolution takes the old inscription out of sight, exposes clear
// glass, then brings the new inscription into view with a small rebound.
const swing = [
  { offset: 0, transform: 'rotateX(0deg)', easing: 'cubic-bezier(.35,0,.57,1)' },
  { offset: .76, transform: 'rotateX(-373deg)', easing: 'ease-in-out' },
  { offset: .9, transform: 'rotateX(-357deg)', easing: 'ease-in-out' },
  { offset: 1, transform: 'rotateX(-360deg)' }
];

function rotate({ pane, outgoing, incoming, light, glint }, letter, timing) {
  incoming.textContent = letter;
  const options = { ...timing, fill: 'both' };
  const motion = pane.animate(swing, options);
  // Swap on the hidden side of the turn. All effects share the pane's clock,
  // so a missed frame cannot expose the wrong letter.
  outgoing.animate([{ opacity: 1, easing: 'steps(1)' }, { offset: .35, opacity: 0 }, { opacity: 0 }], options);
  incoming.animate([{ opacity: 0, easing: 'steps(1)' }, { offset: .35, opacity: 1 }, { opacity: 1 }], options);
  const flash = (peak, brightness) => [
    { opacity: 0, transform: 'translateY(-100%)', offset: peak - .12 },
    { opacity: brightness, transform: 'translateY(0)', offset: peak },
    { opacity: 0, transform: 'translateY(100%)', offset: peak + .12 }
  ];
  light.animate([...flash(.16, .42), ...flash(.62, .68)], options);
  glint.animate(flash(.36, .6), options);
  return motion.finished;
}

// A visibility or preference change ends the current turn immediately. Its
// eventual animation promises must never start a second clock on resume.
export function scheduleTurns(page, reduced, turn, settle) {
  let timer;
  let generation = 0;
  let entrance = true;
  function sync() {
    const current = ++generation;
    clearTimeout(timer);
    // A background tab gets its first turn when first shown. Interruptions
    // after that settle the current target and resume with a full hold.
    if (reduced.matches) entrance = false;
    if (!entrance) settle();
    if (page.hidden || reduced.matches) return;

    async function play(initial) {
      try {
        await turn(initial);
      } catch (error) {
        if (error.name !== 'AbortError') throw error;
      }
      if (generation === current) sync();
    }
    if (entrance) {
      entrance = false;
      play(true);
    } else {
      timer = setTimeout(() => play(false), hold);
    }
  }
  page.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  sync();
}

export function mountBoard(slot, reduced) {
  const row = part('pane-row');
  const cells = Array.from({ length: flapColumns }, makePane);
  row.append(...cells.map(cell => cell.aperture));
  let word = Math.max(0, flapPhrases.indexOf(slot.textContent.trim()));
  slot.replaceChildren(row);

  function settle() {
    slot.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    const letters = flapLetters(flapPhrases[word]);
    cells.forEach(({ outgoing, incoming }, i) => {
      outgoing.textContent = letters[i];
      incoming.textContent = '';
    });
  }

  function turn(initial) {
    // On entry the first idea supplies the occupied positions to lead with.
    // Later turns use the departing idea. The first frame has bare glass.
    const timings = planTurn(flapLetters(flapPhrases[word]));
    if (!initial) word = (word + 1) % flapPhrases.length;
    const letters = flapLetters(flapPhrases[word]);
    return Promise.all(cells.map((cell, i) => rotate(cell, letters[i], timings[i])));
  }
  scheduleTurns(slot.ownerDocument, reduced, turn, settle);
  return row;
}
