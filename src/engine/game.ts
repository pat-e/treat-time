import {
  applyGravity,
  chainColor,
  cloneBoard,
  colOf,
  hasAvailableMove,
  indexAt,
  isStatic,
  isValidChain,
  makeTreat,
  mostAbundantColor,
  neighbors4,
  neighbors8,
  rowOf,
  shuffleBoard,
  treatAt,
  treatsOfColor,
} from './board';
import { Rng, hashSeed } from './rng';
import type {
  Action,
  Board,
  BoosterKind,
  GameState,
  LevelDef,
  Objective,
  PrankEvent,
  TreatColor,
  TurnResult,
} from './types';

export const SCORE_ATTACK_MOVES = 30;
export const FEVER_BONUS_MOVES = 5;
export const FEVER_START = 70;
export const FEVER_STEP = 25;
export const LEFTOVER_MOVE_BONUS = 75;

/** Chains start earning a length bonus beyond this many treats. */
const MIN_SCORED = 3;

/** Pranks stop once this share of the board is already stuck, so bosses never wall players in. */
const MAX_STATIC_SHARE = 0.35;

// ---------------------------------------------------------------- setup

export function boardFromLayout(layout: string[], colors: TreatColor[], rng: Rng): Board {
  const rows = layout.length;
  const cols = layout[0].length;
  const board: Board = { rows, cols, cells: [], nextId: 1 };
  for (const line of layout) {
    if (line.length !== cols) throw new Error('Layout rows must all have the same width');
    for (const ch of line) {
      const cell = { blocked: ch === '#', ice: 0, piece: null } as Board['cells'][number];
      board.cells.push(cell);
      if (ch === '#') continue;
      if (ch === '1' || ch === '2') {
        cell.piece = { id: board.nextId++, type: 'crate', hp: Number(ch) };
        continue;
      }
      if (ch === 'd') {
        cell.piece = { id: board.nextId++, type: 'drop', drop: 'milk' };
        continue;
      }
      const booster = ({ h: 'lineH', v: 'lineV', b: 'bomb', y: 'yarn' } as const)[ch as 'h'];
      const treat = makeTreat(board, rng.pick(colors), booster ?? null);
      if (ch === 't') treat.tangled = true;
      if (ch === 'i') cell.ice = 1;
      if (ch === 'I') cell.ice = 2;
      if (!booster && !'.tiI'.includes(ch)) throw new Error(`Unknown layout character "${ch}"`);
      cell.piece = treat;
    }
  }
  if (!hasAvailableMove(board)) shuffleBoard(board, rng);
  return board;
}

function buildObjectives(def: LevelDef, board: Board): Objective[] {
  const count = (test: (cell: Board['cells'][number]) => number): number =>
    board.cells.reduce((sum, cell) => sum + test(cell), 0);
  return def.objectives.map((o): Objective => {
    switch (o.type) {
      case 'collect':
        return { type: 'collect', color: o.color, target: o.count, progress: 0 };
      case 'drops':
        return { type: 'drops', drop: o.drop, target: o.count, progress: 0 };
      case 'villain':
        return { type: 'villain', villain: o.villain, target: o.hp, progress: 0 };
      case 'crates':
        return {
          type: 'crates',
          target: count((c) => (c.piece?.type === 'crate' ? 1 : 0)),
          progress: 0,
        };
      case 'ice':
        return { type: 'ice', target: count((c) => c.ice), progress: 0 };
      case 'tangles':
        return {
          type: 'tangles',
          target: count((c) => (c.piece?.type === 'treat' && c.piece.tangled ? 1 : 0)),
          progress: 0,
        };
    }
  });
}

/**
 * Starts a campaign level. The opening board depends only on the level; `attempt` varies the
 * refills so that a retry never plays out identically.
 */
export function createCampaignGame(def: LevelDef, attempt = 0): GameState {
  const board = boardFromLayout(def.layout, def.colors, new Rng(hashSeed(def.id, 7919)));
  const rng = new Rng(hashSeed(def.id, attempt, 104729));
  const dropsDef = def.objectives.find((o) => o.type === 'drops');
  const villainDef = def.objectives.find((o) => o.type === 'villain');
  let onBoard = 0;
  for (const cell of board.cells) {
    if (cell.piece?.type === 'drop') {
      onBoard++;
      if (dropsDef) cell.piece.drop = dropsDef.drop;
    }
  }
  const pranksIn = villainDef ? rng.int(3, 4) : 0;
  return {
    mode: 'campaign',
    level: def.id,
    colors: def.colors.slice(),
    objectives: buildObjectives(def, board),
    board,
    rng: rng.state,
    movesLeft: def.moves,
    movesUsed: 0,
    score: 0,
    status: 'playing',
    villain: villainDef ? { id: villainDef.villain, pranksIn } : null,
    drops: dropsDef
      ? {
          kind: dropsDef.drop,
          pending: Math.max(0, dropsDef.count - onBoard),
          maxOnBoard: Math.max(1, Math.min(2, dropsDef.count)),
        }
      : null,
    fever: null,
    zenLevel: 1,
    longestChain: 0,
    loops: 0,
  };
}

export function createEndlessGame(mode: 'zen' | 'score', seed: number): GameState {
  const rng = new Rng(hashSeed(seed, mode === 'zen' ? 11 : 13));
  const colors: TreatColor[] = [0, 1, 2, 3, 4];
  const rows = mode === 'zen' ? 8 : 7;
  const board = boardFromLayout(Array.from({ length: rows }, () => '.......'), colors, rng);
  return {
    mode,
    level: 0,
    colors,
    objectives: [],
    board,
    rng: rng.state,
    movesLeft: mode === 'zen' ? null : SCORE_ATTACK_MOVES,
    movesUsed: 0,
    score: 0,
    status: 'playing',
    villain: null,
    drops: null,
    fever: mode === 'score' ? { value: 0, max: FEVER_START, fills: 0 } : null,
    zenLevel: 1,
    longestChain: 0,
    loops: 0,
  };
}

/** Total score at which Zen level `level` is completed. */
export function zenThreshold(level: number): number {
  return 1500 * level + 500 * level * (level - 1);
}

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    colors: state.colors.slice(),
    board: cloneBoard(state.board),
    objectives: state.objectives.map((o) => ({ ...o })),
    villain: state.villain && { ...state.villain },
    drops: state.drops && { ...state.drops },
    fever: state.fever && { ...state.fever },
  };
}

// ---------------------------------------------------------------- turn rules

/** Booster earned by a chain of this length, if any. */
export function boosterForChain(length: number): 'line' | 'bomb' | 'yarn' | null {
  if (length >= 10) return 'yarn';
  if (length >= 8) return 'bomb';
  if (length >= 6) return 'line';
  return null;
}

/** Line boosters point along the last stroke of the chain; diagonal strokes flip a coin. */
function lineDirection(board: Board, path: readonly number[], rng: Rng): BoosterKind {
  const a = path[path.length - 2];
  const b = path[path.length - 1];
  if (rowOf(board, a) === rowOf(board, b)) return 'lineH';
  if (colOf(board, a) === colOf(board, b)) return 'lineV';
  return rng.chance(0.5) ? 'lineH' : 'lineV';
}

export function blastCells(
  board: Board,
  kind: BoosterKind,
  index: number,
  color: TreatColor | null,
): number[] {
  const row = rowOf(board, index);
  const col = colOf(board, index);
  const out: number[] = [];
  const add = (i: number): void => {
    if (!board.cells[i].blocked) out.push(i);
  };
  if (kind === 'lineH') for (let c = 0; c < board.cols; c++) add(indexAt(board, row, c));
  if (kind === 'lineV') for (let r = 0; r < board.rows; r++) add(indexAt(board, r, col));
  if (kind === 'bomb') [index, ...neighbors8(board, index)].forEach(add);
  if (kind === 'yarn' && color !== null) treatsOfColor(board, color).forEach(add);
  return out;
}

export function objectivesComplete(objectives: readonly Objective[]): boolean {
  return objectives.length > 0 && objectives.every((o) => o.progress >= o.target);
}

/** Damage a turn deals to a villain. Long chains, loops and boosters land critical hits. */
export function villainDamage(
  cleared: number,
  chainLength: number,
  loop: boolean,
  blasts: number,
): { damage: number; critical: boolean } {
  let bonus = 0;
  if (chainLength >= 10) bonus += 10;
  else if (chainLength >= 8) bonus += 6;
  else if (chainLength >= 6) bonus += 3;
  if (loop) bonus += 8;
  bonus += blasts * 3;
  return { damage: cleared + bonus, critical: bonus > 0 };
}

function playPrank(state: GameState, rng: Rng): PrankEvent | null {
  const { board, villain } = state;
  if (!villain) return null;
  const active = board.cells.filter((c) => !c.blocked).length;
  const stuck = board.cells.filter((c) => isStatic(c.piece)).length;
  const room = Math.floor(active * MAX_STATIC_SHARE) - stuck;
  if (room <= 0) return null;
  const kind = rng.chance(0.5) ? 'tangle' : 'crate';
  const open = board.cells
    .map((_, i) => i)
    .filter((i) => {
      const treat = treatAt(board, i);
      return treat && !treat.tangled && !treat.booster && board.cells[i].ice === 0;
    });
  const cells = rng.shuffle(open).slice(0, Math.min(room, rng.int(1, 2)));
  if (cells.length === 0) return null;
  for (const i of cells) {
    if (kind === 'tangle') treatAt(board, i)!.tangled = true;
    else board.cells[i].piece = { id: board.nextId++, type: 'crate', hp: 1 };
  }
  return { villain: villain.id, kind, cells };
}

/** Plays one turn. Pure: `state` is left untouched. Returns `null` for an illegal action. */
export function resolveTurn(state: GameState, action: Action): TurnResult | null {
  if (state.status !== 'playing') return null;
  if (action.type === 'chain') {
    if (!isValidChain(state.board, action.path, action.loopAt)) return null;
  } else if (!treatAt(state.board, action.index)?.booster) {
    return null;
  }

  const next = cloneState(state);
  const { board } = next;
  const rng = new Rng(next.rng);

  const cleared: TurnResult['cleared'] = [];
  const blasts: TurnResult['blasts'] = [];
  const crateHits: TurnResult['crateHits'] = [];
  const iceHits: TurnResult['iceHits'] = [];
  const freed: number[] = [];
  const detonations: { kind: BoosterKind; index: number; color: TreatColor | null; wave: number }[] =
    [];
  let cratesBroken = 0;

  const hitIce = (index: number): void => {
    const cell = board.cells[index];
    if (cell.ice > 0) {
      cell.ice--;
      iceHits.push({ index, left: cell.ice });
    }
  };
  const hitCrate = (index: number): void => {
    const cell = board.cells[index];
    if (cell.piece?.type !== 'crate') return;
    cell.piece.hp--;
    crateHits.push({ index, hpLeft: cell.piece.hp });
    if (cell.piece.hp <= 0) {
      cell.piece = null;
      cratesBroken++;
    }
  };
  /** The first hit on a tangled treat only frees it; it then survives the rest of the turn. */
  const hit = (index: number, blast: boolean, wave: number, yarnColor: TreatColor | null): void => {
    const cell = board.cells[index];
    const piece = cell.piece;
    if (piece?.type === 'treat' && !freed.includes(index)) {
      if (piece.tangled) {
        piece.tangled = false;
        freed.push(index);
        if (blast) hitIce(index);
        return;
      }
      cell.piece = null;
      cleared.push({ index, piece, wave });
      hitIce(index);
      if (piece.booster) {
        detonations.push({
          kind: piece.booster,
          index,
          color: piece.booster === 'yarn' ? yarnColor : piece.color,
          wave: wave + 1,
        });
      }
      return;
    }
    if (blast) {
      hitCrate(index);
      hitIce(index);
    }
  };

  // --- 1. The chain, loop or tapped booster itself.
  const path = action.type === 'chain' ? action.path : [];
  const loop = action.type === 'chain' && action.loopAt !== null;
  const color =
    action.type === 'chain'
      ? chainColor(board, path)
      : (treatAt(board, action.index)?.color ?? mostAbundantColor(board));
  if (action.type === 'chain') {
    path.forEach((index, i) => hit(index, false, i * 0.35, color));
    if (loop && color !== null) {
      const wave = path.length * 0.35 + 0.5;
      for (const index of treatsOfColor(board, color)) hit(index, false, wave, color);
    }
  } else {
    hit(action.index, false, 0, null);
  }

  // --- 2. Booster chain reactions.
  while (detonations.length > 0) {
    const d = detonations.shift()!;
    const burst = d.kind === 'yarn' ? (d.color ?? mostAbundantColor(board)) : d.color;
    const cells = blastCells(board, d.kind, d.index, burst);
    blasts.push({ kind: d.kind, index: d.index, color: burst, wave: d.wave, cells });
    for (const index of cells) {
      if (index === d.index) continue;
      const distance = Math.max(
        Math.abs(rowOf(board, index) - rowOf(board, d.index)),
        Math.abs(colOf(board, index) - colOf(board, d.index)),
      );
      hit(index, true, d.wave + distance * 0.4, null);
    }
  }

  // --- 3. Shock waves onto neighbouring blockers, at most one hit per blocker.
  const crateDone = new Set(crateHits.map((h) => h.index));
  for (const { index } of cleared.slice()) {
    for (const n of neighbors4(board, index)) {
      if (board.cells[n].piece?.type === 'crate' && !crateDone.has(n)) {
        crateDone.add(n);
        hitCrate(n);
      }
    }
  }
  if (loop) {
    const iceDone = new Set(iceHits.map((h) => h.index));
    for (const n of new Set(path.flatMap((i) => neighbors8(board, i)))) {
      if (!crateDone.has(n)) {
        crateDone.add(n);
        hitCrate(n);
      }
      if (!iceDone.has(n)) hitIce(n);
    }
  }

  // --- 4. Rewards: boosters for long chains, plus a line booster where a loop was closed.
  const spawned: TurnResult['spawned'] = [];
  const spawnBooster = (index: number, booster: BoosterKind): void => {
    board.cells[index].piece = makeTreat(board, color ?? rng.pick(next.colors), booster);
    spawned.push({ index, booster });
  };
  if (action.type === 'chain') {
    const reward = boosterForChain(path.length);
    if (reward) {
      spawnBooster(
        path[path.length - 1],
        reward === 'line' ? lineDirection(board, path, rng) : reward,
      );
    }
    if (action.loopAt !== null) {
      const at = path.indexOf(action.loopAt);
      spawnBooster(action.loopAt, lineDirection(board, [path[at + 1], path[at]], rng));
    }
  }
  const boardCleared = cloneBoard(board);

  // --- 5. Gravity and refill.
  const { drops } = next;
  let dropsOnBoard = board.cells.filter((c) => c.piece?.type === 'drop').length;
  const gravity = applyGravity(board, (_col, slotsBelow) => {
    if (
      drops &&
      drops.pending > 0 &&
      dropsOnBoard < drops.maxOnBoard &&
      slotsBelow >= 3 &&
      rng.chance(0.35)
    ) {
      drops.pending--;
      dropsOnBoard++;
      return { id: board.nextId++, type: 'drop', drop: drops.kind };
    }
    return makeTreat(board, rng.pick(next.colors));
  });

  // --- 6. Score, objectives and villain damage.
  const chainLength = path.length;
  let scoreGain = 0;
  if (action.type === 'chain') {
    scoreGain += chainLength * 10 + Math.max(0, chainLength - MIN_SCORED) * chainLength * 5;
    if (loop) scoreGain += 150;
  }
  const extra = cleared.filter((c) => !path.includes(c.index)).length;
  scoreGain += extra * 15 + blasts.length * 40;
  scoreGain += crateHits.length * 25 + iceHits.length * 25 + freed.length * 25;
  scoreGain += gravity.collected.length * 250;
  const { damage, critical } = villainDamage(cleared.length, chainLength, loop, blasts.length);
  for (const o of next.objectives) {
    let gain = 0;
    if (o.type === 'collect') gain = cleared.filter((c) => c.piece.color === o.color).length;
    if (o.type === 'crates') gain = cratesBroken;
    if (o.type === 'ice') gain = iceHits.length;
    if (o.type === 'tangles') gain = freed.length;
    if (o.type === 'drops') gain = gravity.collected.filter((c) => c.drop === o.drop).length;
    if (o.type === 'villain') gain = damage;
    o.progress = Math.min(o.target, o.progress + gain);
  }

  next.movesUsed++;
  next.longestChain = Math.max(next.longestChain, chainLength);
  if (loop) next.loops++;
  if (next.movesLeft !== null) next.movesLeft--;
  next.score += scoreGain;

  // --- 7. Mode specifics.
  let feverMoves = 0;
  if (next.fever) {
    next.fever.value += Math.max(0, cleared.length - 2) + (loop ? 8 : 0) + blasts.length * 3;
    if (next.fever.value >= next.fever.max) {
      next.fever.value -= next.fever.max;
      next.fever.fills++;
      next.fever.max = FEVER_START + FEVER_STEP * next.fever.fills;
      next.fever.value = Math.min(next.fever.value, next.fever.max - 1);
      feverMoves = FEVER_BONUS_MOVES;
      next.movesLeft = (next.movesLeft ?? 0) + feverMoves;
    }
  }
  let zenLevelUp = false;
  if (next.mode === 'zen') {
    while (next.score >= zenThreshold(next.zenLevel)) {
      next.zenLevel++;
      zenLevelUp = true;
    }
    if (zenLevelUp) {
      const plain = board.cells.map((_, i) => i).filter((i) => treatAt(board, i)?.booster === null);
      if (plain.length > 0) treatAt(board, rng.pick(plain))!.booster = 'bomb';
    }
  }
  const boardSettled = cloneBoard(board);

  // --- 8. Win / lose, then whatever keeps the board alive.
  let movesBonus = 0;
  let prank: PrankEvent | null = null;
  let shuffled = false;
  if (objectivesComplete(next.objectives)) {
    next.status = 'won';
    movesBonus = (next.movesLeft ?? 0) * LEFTOVER_MOVE_BONUS;
    next.score += movesBonus;
  } else if (next.movesLeft !== null && next.movesLeft <= 0) {
    next.status = 'lost';
  } else {
    if (next.villain && --next.villain.pranksIn <= 0) {
      prank = playPrank(next, rng);
      next.villain.pranksIn = rng.int(3, 4);
    }
    if (!hasAvailableMove(board)) {
      shuffleBoard(board, rng);
      shuffled = true;
    }
  }
  next.rng = rng.state;

  return {
    state: next,
    action,
    color,
    chainLength,
    loop,
    cleared,
    blasts,
    crateHits,
    iceHits,
    freed,
    spawned,
    collectedDrops: gravity.collected,
    scoreGain,
    movesBonus,
    villainDamage: next.villain ? damage : 0,
    critical,
    feverMoves,
    zenLevelUp,
    prank,
    shuffled,
    boardCleared,
    boardSettled,
  };
}
