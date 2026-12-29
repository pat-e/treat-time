import { simulateLevel } from './bot';
import { LEFTOVER_MOVE_BONUS } from './game';
import { Rng, hashSeed } from './rng';
import type { LevelDef, ObjectiveDef, TreatColor, VillainId } from './types';

export const LEVELS_PER_CHAPTER = 5;

export interface Chapter {
  /** 0-based theme index. */
  theme: number;
  name: string;
  villain: VillainId;
}

const THEMES: Omit<Chapter, 'theme'>[] = [
  { name: 'Cozy Kitchen', villain: 'squirrel' },
  { name: 'Sunny Patio', villain: 'hedgehog' },
  { name: 'Garden Patch', villain: 'crow' },
  { name: 'Pondside Picnic', villain: 'frog' },
  { name: 'Midnight Rooftop', villain: 'raccoon' },
];

/** Chapters are 1-based and repeat the five themes forever. */
export function getChapter(chapter: number): Chapter {
  const theme = (chapter - 1) % THEMES.length;
  const lap = Math.floor((chapter - 1) / THEMES.length) + 1;
  const { name, villain } = THEMES[theme];
  return { theme, villain, name: lap === 1 ? name : `${name} ${lap}` };
}

export const chapterOf = (level: number): number => Math.ceil(level / LEVELS_PER_CHAPTER);
export const isBossLevel = (level: number): boolean => level % LEVELS_PER_CHAPTER === 0;

type Handmade = Omit<LevelDef, 'id' | 'chapter' | 'moves' | 'stars'>;

const FISH: TreatColor = 0;
const CHEESE: TreatColor = 1;
const LEAF: TreatColor = 2;
const BERRY: TreatColor = 3;
const YARN: TreatColor = 4;
const SHRIMP: TreatColor = 5;

const collect = (color: TreatColor, count: number): ObjectiveDef => ({
  type: 'collect',
  color,
  count,
});

const HANDMADE: Handmade[] = [
  // ------------------------------------------------ 1 · Cozy Kitchen
  {
    name: 'First Nibbles',
    layout: ['......', '......', '......', '......', '......', '......'],
    colors: [FISH, CHEESE, LEAF, BERRY],
    objectives: [collect(FISH, 12), collect(CHEESE, 12)],
    tip: 'Drag across 3 or more matching treats — diagonals count!',
  },
  {
    name: 'Loop-de-Loop',
    layout: ['......', '......', '......', '......', '......', '......'],
    colors: [FISH, CHEESE, LEAF, BERRY],
    objectives: [collect(LEAF, 25), collect(BERRY, 25)],
    tip: 'Drag back onto your own chain to close a SUPER LOOP and grab every treat of that kind!',
  },
  {
    name: 'Clean Sweep',
    layout: ['#.....#', '.......', '...h...', '.......', '...v...', '.......', '#.....#'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [collect(FISH, 20), collect(BERRY, 20), collect(YARN, 15)],
    tip: 'Chain 6 treats to make a Line Swipe. Tap it, or chain it, to clear a whole line.',
  },
  {
    name: 'Box Fort',
    layout: ['.......', '.......', '.......', '.11.11.', '.1...1.', '.11.11.', '.......'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'crates' }, collect(CHEESE, 20)],
    tip: 'Clear treats right next to a cardboard crate to break it open.',
  },
  {
    name: 'The Biscuit Bandit',
    layout: ['#.....#', '.......', '.......', '.......', '.......', '.......', '#.....#'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'villain', villain: 'squirrel', hp: 110 }],
    tip: 'Every treat you clear bonks the squirrel. Long chains, loops and boosters hit harder!',
  },
  // ------------------------------------------------ 2 · Sunny Patio
  {
    name: 'Iced Biscuits',
    layout: ['.......', '.......', '..iii..', '..iii..', '..iii..', '.......', '.......'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'ice' }, collect(FISH, 18)],
    tip: 'Clear a treat sitting on a frosted tile to crack the frost.',
  },
  {
    name: 'Boom Paws',
    layout: ['.......', '.11111.', '.1...1.', '.1.b.1.', '.1...1.', '.11111.', '.......'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'crates' }, collect(LEAF, 20)],
    tip: 'Chain 8 treats to bake a Paw Bomb. It clears everything around it.',
  },
  {
    name: 'Milk Run',
    layout: ['..d.d..', '.......', '.......', '.......', '.......', '.......', '#.....#'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'drops', drop: 'milk', count: 4 }],
    tip: 'Clear the treats underneath the milk bowls to lower them to the floor.',
  },
  {
    name: 'Frosty Milk',
    layout: ['.d...d.', '.......', 'i.....i', 'ii...ii', 'i.....i', '.......', '.1.1.1.'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'drops', drop: 'milk', count: 4 }, { type: 'ice' }],
  },
  {
    name: 'Prickly Business',
    layout: ['.......', '.......', '.i...i.', '.......', '.i...i.', '.......', '1.....1'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'villain', villain: 'hedgehog', hp: 150 }],
  },
  // ------------------------------------------------ 3 · Garden Patch
  {
    name: 'Tangled Up',
    layout: ['.......', '.......', '.t.t.t.', '.......', '.t.t.t.', '.......', '.......'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'tangles' }, collect(LEAF, 20)],
    tip: 'Tangled treats are stuck. Chain through them, or blast them, to snip the yarn.',
  },
  {
    name: 'Knots & Boxes',
    layout: ['#.....#', '.......', '.1t.t1.', '.......', '.1t.t1.', '.......', '#.....#'],
    colors: [CHEESE, LEAF, BERRY, YARN, SHRIMP],
    objectives: [{ type: 'tangles' }, { type: 'crates' }, collect(SHRIMP, 20)],
  },
  {
    name: 'Golden Catch',
    layout: ['...d...', '.......', '.......', 't.t.t.t', '.......', '.t.t.t.', '.......'],
    colors: [CHEESE, LEAF, BERRY, YARN, SHRIMP],
    objectives: [{ type: 'drops', drop: 'fish', count: 4 }, { type: 'tangles' }],
  },
  {
    name: 'The Cold Frame',
    layout: [
      '.......',
      '.......',
      '.iiiii.',
      '.i...i.',
      '.i.t.i.',
      '.i...i.',
      '.iiiii.',
      '1.....1',
    ],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'ice' }, collect(BERRY, 25)],
  },
  {
    name: 'Caw & Order',
    layout: ['#.....#', '.......', '..t.t..', '.......', '.1...1.', '.......', '#.....#'],
    colors: [CHEESE, LEAF, BERRY, YARN, SHRIMP],
    objectives: [{ type: 'villain', villain: 'crow', hp: 180 }],
  },
  // ------------------------------------------------ 4 · Pondside Picnic
  {
    name: 'Deep Freeze',
    layout: ['.......', '.......', '..III..', '.IIIII.', '..III..', '.......', '.......'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'ice' }, collect(BERRY, 20)],
    tip: 'Thick frost needs two cracks.',
  },
  {
    name: 'Double Boxed',
    layout: ['.......', '.......', '.2...2.', '.21.12.', '.2...2.', '.......', '...1...'],
    colors: [CHEESE, LEAF, BERRY, YARN, SHRIMP],
    objectives: [{ type: 'crates' }, collect(YARN, 20)],
    tip: 'Taped-up crates take two hits.',
  },
  {
    name: 'Rainbow Yarn',
    layout: ['.......', '.......', '...y...', '.......', '.......', '...y...', '.......', '.......'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [collect(FISH, 35), collect(LEAF, 35), collect(YARN, 35)],
    tip: 'Super Yarn joins any chain and gathers that treat from the whole board. Earn one with 10!',
  },
  {
    name: 'Picnic Panic',
    layout: ['..d.d..', '.......', '.i...i.', '.1.2.1.', '.i...i.', '.......', '..1.1..', '.......'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'drops', drop: 'milk', count: 5 }, { type: 'crates' }, { type: 'ice' }],
  },
  {
    name: 'Ribbit Rumble',
    layout: ['#.....#', '.......', '.I...I.', '.......', '...2...', '.......', '.I...I.', '#.....#'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'villain', villain: 'frog', hp: 220 }],
  },
  // ------------------------------------------------ 5 · Midnight Rooftop
  {
    name: 'Chimney Stacks',
    layout: ['.......', '.......', '.2.2.2.', '.1.1.1.', '.......', '.t...t.', '#..#..#'],
    colors: [CHEESE, LEAF, BERRY, YARN, SHRIMP],
    objectives: [{ type: 'crates' }, { type: 'tangles' }, collect(CHEESE, 25)],
  },
  {
    name: 'Moonlit Milk',
    layout: ['.d...d.', '.......', '..t.t..', 'I.....I', '..t.t..', 'I.....I', '.......', '.1.1.1.'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'drops', drop: 'milk', count: 6 }, { type: 'ice' }, { type: 'tangles' }],
  },
  {
    name: 'Six-Snack Medley',
    layout: ['#.....#', '.......', '.......', '...y...', '.......', '.......', '#.....#'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN, SHRIMP],
    objectives: [collect(CHEESE, 18), collect(BERRY, 18), collect(SHRIMP, 18)],
  },
  {
    name: 'The Grand Pantry',
    layout: ['...d...', '.......', '.2i.i2.', '.i...i.', '...t...', '.i...i.', '.2i.i2.', '.......'],
    colors: [CHEESE, LEAF, BERRY, YARN, SHRIMP],
    objectives: [{ type: 'crates' }, { type: 'ice' }, { type: 'drops', drop: 'fish', count: 4 }],
  },
  {
    name: 'Midnight Snack Heist',
    layout: ['#.....#', '.......', '.t...t.', '..2.2..', '.......', '..i.i..', '.t...t.', '#.....#'],
    colors: [FISH, CHEESE, LEAF, BERRY, YARN],
    objectives: [{ type: 'villain', villain: 'raccoon', hp: 280 }],
  },
];

/** `[moves, two-star score, three-star score]`, produced by `npm run calibrate`. */
const TUNING: [number, number, number][] = [
  [12, 1150, 1650], // 1 First Nibbles
  [23, 2600, 3800], // 2 Loop-de-Loop
  [21, 2200, 3250], // 3 Clean Sweep
  [20, 2450, 3550], // 4 Box Fort
  [16, 1850, 2650], // 5 The Biscuit Bandit
  [14, 2150, 3150], // 6 Iced Biscuits
  [16, 2250, 3300], // 7 Boom Paws
  [19, 3100, 4550], // 8 Milk Run
  [20, 3950, 5800], // 9 Frosty Milk
  [16, 2250, 3250], // 10 Prickly Business
  [15, 1650, 2450], // 11 Tangled Up
  [18, 2650, 3900], // 12 Knots & Boxes
  [21, 3800, 5500], // 13 Golden Catch
  [15, 2750, 4000], // 14 The Cold Frame
  [14, 2350, 3400], // 15 Caw & Order
  [15, 2300, 3350], // 16 Deep Freeze
  [13, 1800, 2600], // 17 Double Boxed
  [20, 4300, 6250], // 18 Rainbow Yarn
  [23, 5400, 7850], // 19 Picnic Panic
  [14, 3050, 4450], // 20 Ribbit Rumble
  [16, 2200, 3200], // 21 Chimney Stacks
  [27, 6500, 9450], // 22 Moonlit Milk
  [27, 2750, 3950], // 23 Six-Snack Medley
  [17, 4300, 6250], // 24 The Grand Pantry
  [18, 3750, 5450], // 25 Midnight Snack Heist
];

export const HANDMADE_COUNT = HANDMADE.length;

// ---------------------------------------------------------------- balancing

export interface Balance {
  moves: number;
  stars: [number, number, number];
}

/**
 * Lets the bot finish a level a few times and derives the move limit and star scores from what it
 * needed. Returns `null` when the bot cannot reliably finish, i.e. the level is not good enough.
 */
export function balanceLevel(
  def: LevelDef,
  { attempts = 3, slack = 1.45, extra = 3, cap = 60 } = {},
): Balance | null {
  let turns = 0;
  let worst = 0;
  let score = 0;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const end = simulateLevel(def, attempt, cap);
    if (end.status !== 'won') return null;
    turns += end.movesUsed;
    worst = Math.max(worst, end.movesUsed);
    score += end.score - (cap - end.movesUsed) * LEFTOVER_MOVE_BONUS;
  }
  const average = turns / attempts;
  const moves = Math.max(worst + 1, Math.ceil(average * slack) + extra);
  const typical = score / attempts + (moves - average) * LEFTOVER_MOVE_BONUS;
  const round = (n: number): number => Math.round(n / 50) * 50;
  return { moves, stars: [round(typical * 0.25), round(typical * 0.55), round(typical * 0.8)] };
}

// ---------------------------------------------------------------- endless campaign

const NAME_A = ['Whisker', 'Biscuit', 'Pawprint', 'Catnip', 'Velvet', 'Sardine', 'Moonbeam'];
const NAME_B = ['Parade', 'Shuffle', 'Tumble', 'Picnic', 'Caper', 'Waltz', 'Scramble', 'Nap'];

const CUTOUTS: ((r: number, c: number, rows: number, cols: number) => boolean)[] = [
  () => false,
  // Rounded corners.
  (r, c, rows, cols) => (r === 0 || r === rows - 1) && (c === 0 || c === cols - 1),
  // Bottom corners only.
  (r, c, rows, cols) => r === rows - 1 && (c === 0 || c === cols - 1),
  // Big diagonal corners at the top.
  (r, c, _rows, cols) => r + Math.min(c, cols - 1 - c) < 2,
];

/** Builds one candidate stage. Later attempts ease off when earlier ones proved too tough. */
function draftLevel(level: number, attempt: number): LevelDef {
  const rng = new Rng(hashSeed(level, attempt, 31337));
  const chapter = chapterOf(level);
  const { villain } = getChapter(chapter);
  const boss = isBossLevel(level);
  // Difficulty climbs slowly and levels off; within a chapter it builds towards the boss.
  const lap = Math.min(1, (level - HANDMADE_COUNT) / 150);
  const step = ((level - 1) % LEVELS_PER_CHAPTER) / (LEVELS_PER_CHAPTER - 1);
  const ease = Math.max(0.5, 1 - attempt * 0.12);
  const heat = (0.45 + lap * 0.3 + step * 0.25) * ease;

  const [rows, cols] = rng.pick([[7, 7], [7, 7], [8, 7], [8, 7], [6, 6]] as const);
  const cut = rng.pick(CUTOUTS);
  const grid: string[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => (cut(r, c, rows, cols) ? '#' : '.')),
  );
  const colorCount = cols === 6 ? 4 : lap > 0.2 && rng.chance(0.25) ? 6 : 5;
  const colors = rng
    .shuffle<TreatColor>([0, 1, 2, 3, 4, 5])
    .slice(0, colorCount)
    .sort((a, b) => a - b);

  /** Places `ch` on random open cells below `minRow`, mirrored left/right. */
  const scatter = (ch: string, amount: number, minRow: number): void => {
    const half: [number, number][] = [];
    for (let r = minRow; r < rows; r++) {
      for (let c = 0; c < Math.ceil(cols / 2); c++) if (grid[r][c] === '.') half.push([r, c]);
    }
    let left = amount;
    for (const [r, c] of rng.shuffle(half)) {
      if (left <= 0) break;
      const mirror = cols - 1 - c;
      grid[r][c] = ch;
      left--;
      if (mirror !== c && grid[r][mirror] === '.') {
        grid[r][mirror] = ch;
        left--;
      }
    }
  };

  const objectives: ObjectiveDef[] = [];
  if (boss) {
    if (rng.chance(0.7)) scatter(rng.pick(['1', 't', 'i']), 2 + Math.round(heat * 4), 2);
    objectives.push({ type: 'villain', villain, hp: Math.round((150 + heat * 170) / 10) * 10 });
  } else {
    const kinds = rng.shuffle(['crates', 'ice', 'tangles', 'drops', 'collect'] as const);
    const picked = kinds.slice(0, 1 + (rng.chance(0.4 + heat * 0.5) ? 1 : 0));
    if (picked.includes('crates')) {
      scatter('1', 3 + Math.round(heat * 5), 2);
      if (heat > 0.5) scatter('2', Math.round(heat * 4), 2);
      objectives.push({ type: 'crates' });
    }
    if (picked.includes('ice')) {
      scatter('i', 6 + Math.round(heat * 6), 1);
      if (heat > 0.55) scatter('I', Math.round(heat * 4), 1);
      objectives.push({ type: 'ice' });
    }
    if (picked.includes('tangles')) {
      scatter('t', 4 + Math.round(heat * 6), 1);
      objectives.push({ type: 'tangles' });
    }
    if (picked.includes('drops')) {
      const open = grid[0].map((ch, c) => (ch === '.' ? c : -1)).filter((c) => c >= 0);
      grid[0][rng.pick(open)] = 'd';
      objectives.push({
        type: 'drops',
        drop: rng.pick(['milk', 'fish'] as const),
        count: 3 + Math.round(heat * 3),
      });
    }
    if (picked.includes('collect') || objectives.length < 2) {
      const kindsToCollect = picked.length === 1 && picked[0] === 'collect' ? rng.int(2, 3) : 1;
      for (const color of rng.shuffle(colors).slice(0, kindsToCollect)) {
        objectives.push(collect(color, Math.round((16 + heat * 20) / 5) * 5));
      }
    }
  }
  if (rng.chance(0.25)) scatter(rng.pick(['h', 'v', 'b']), 1, 2);

  return {
    id: level,
    name: `${NAME_A[level % NAME_A.length]} ${NAME_B[level % NAME_B.length]}`,
    chapter,
    layout: grid.map((r) => r.join('')),
    colors,
    moves: 1,
    objectives,
    stars: [0, 0, 0],
  };
}

/**
 * Deterministic endless stages: the level number is the seed. A stage is only accepted once the
 * bot has actually finished it several times, and its move limit comes from those runs.
 */
export function generateLevel(level: number): LevelDef {
  for (let attempt = 0; attempt < 8; attempt++) {
    const def = draftLevel(level, attempt);
    const balance = balanceLevel(def);
    if (balance) return { ...def, ...balance };
  }
  // Practically unreachable: a plain collecting stage that can always be finished.
  const colors: TreatColor[] = [0, 1, 2, 3];
  const plain: LevelDef = {
    ...draftLevel(level, 0),
    layout: Array.from({ length: 7 }, () => '.......'),
    colors,
    objectives: isBossLevel(level)
      ? [{ type: 'villain', villain: getChapter(chapterOf(level)).villain, hp: 120 }]
      : [collect(0, 15), collect(1, 15)],
    moves: 30,
    stars: [500, 1500, 2500],
  };
  return plain;
}

// ---------------------------------------------------------------- lookup

/** A handmade level without its tuning; used by the calibration script. */
export function handmadeDraft(level: number): LevelDef {
  return {
    ...HANDMADE[level - 1],
    id: level,
    chapter: chapterOf(level),
    moves: 1,
    stars: [0, 0, 0],
  };
}

const cache = new Map<number, LevelDef>();

export function getLevel(level: number): LevelDef {
  if (!Number.isInteger(level) || level < 1) throw new Error(`Invalid level ${level}`);
  const cached = cache.get(level);
  if (cached) return cached;
  let def: LevelDef;
  if (level <= HANDMADE_COUNT) {
    const [moves, two, three] = TUNING[level - 1];
    def = { ...handmadeDraft(level), moves, stars: [Math.round(two * 0.4), two, three] };
  } else {
    def = generateLevel(level);
  }
  cache.set(level, def);
  return def;
}

/** Stars for a finished level: always at least one. */
export function starsForScore(def: Pick<LevelDef, 'stars'>, score: number): 1 | 2 | 3 {
  if (score >= def.stars[2]) return 3;
  if (score >= def.stars[1]) return 2;
  return 1;
}
