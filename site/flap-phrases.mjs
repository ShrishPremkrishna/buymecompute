export const flapColumns = 18;

export const flapPhrases = [
  'TO-DO LIST', 'MARKET ANALYSIS', 'AI B2B SAAS', 'UNIVERSE FINDER',
  'PROTEIN FOLDING', 'SOURDOUGH TUNER', 'CLIMATE MODEL', 'CAT TRANSLATOR',
  'OPEN-SOURCE LLM', 'CHAT SUMMARIZER', 'DRUG DISCOVERY', 'FANTASY FOOTBALL',
  'BLACK HOLE SIM', 'PLANT BLOCKCHAIN', 'ROBOT DOG POLICY', 'PERFECT PLAYLIST',
  'FUSION PLASMA SIM', 'SOCK MATCHER', 'CHESS ENGINE', 'TRILLION DIGITS π',
  'WEATHER FORECAST', 'PROCRASTINATOR', 'GENOME ASSEMBLY', 'GPU HOROSCOPE',
  'EARTHQUAKE MODEL', 'PIGEON NETWORK', 'MANDELBROT ZOOM', 'VIBE-CHECK API',
  'MATERIALS LAB', 'REDSTONE CPU', 'GALAXY COLLISION'
];

export function flapLetters(phrase) {
  const glyphs = Array.from(phrase);
  const left = Math.floor((flapColumns - glyphs.length) / 2);
  return Array.from({ length: flapColumns }, (_, index) => glyphs[index - left] ?? ' ');
}
