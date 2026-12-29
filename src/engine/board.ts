import { Rng } from './rng';
import type {
  Board,
  BoosterKind,
  DropKind,
  Piece,
  Selection,
  TreatColor,
  TreatPiece,
} from './types';

export const MIN_CHAIN = 3;
export const MIN_LOOP_CHAIN = 4;

// ---------------------------------------------------------------- geometry

export const rowOf = (board: Board, index: number): number => Math.floor(index / board.cols);
export const colOf = (board: Board, index: number): number => index % board.cols;
export const indexAt = (board: Board, row: number, col: number): number => row * board.cols + col;

export function inBounds(board: Board, row: number, col: number): boolean {
  return row >= 0 && col >= 0 && row < board.rows && col < board.cols;
}

/** 8-way adjacency: |dr| <= 1 and |dc| <= 1. */
export function areAdjacent(board: Board, a: number, b: number): boolean {
  if (a === b) return false;
  const dr = Math.abs(rowOf(board, a) - rowOf(board, b));
  const dc = Math.abs(colOf(board, a) - colOf(board, b));
  return dr <= 1 && dc <= 1;
}

/** Neighbour lists only depend on the grid size, so they are computed once per size. */
const neighborTables = new Map<string, number[][]>();

function neighborTable(board: Board, diagonal: boolean): number[][] {
  const key = `${board.rows}x${board.cols}${diagonal ? 'd' : ''}`;
  let table = neighborTables.get(key);
  if (!table) {
    table = board.cells.map((_, index) => {
      const row = rowOf(board, index);
      const col = colOf(board, index);
      const out: number[] = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if ((dr === 0 && dc === 0) || (!diagonal && dr !== 0 && dc !== 0)) continue;
          if (inBounds(board, row + dr, col + dc)) out.push(indexAt(board, row + dr, col + dc));
        }
      }
      return out;
    });
    neighborTables.set(key, table);
  }
  return table;
}

const playable = (board: Board, table: number[][], index: number): number[] =>
  table[index].filter((n) => !board.cells[n].blocked);

export const neighbors8 = (board: Board, index: number): number[] =>
  playable(board, neighborTable(board, true), index);
export const neighbors4 = (board: Board, index: number): number[] =>
  playable(board, neighborTable(board, false), index);

// ---------------------------------------------------------------- pieces

export function makeTreat(
  board: Board,
  color: TreatColor | null,
  booster: BoosterKind | null = null,
): TreatPiece {
  return {
    id: board.nextId++,
    type: 'treat',
    color: booster === 'yarn' ? null : color,
    booster,
    tangled: false,
  };
}

/** Crates and yarn-tangled treats ignore gravity. */
export function isStatic(piece: Piece | null): boolean {
  return piece !== null && (piece.type === 'crate' || (piece.type === 'treat' && piece.tangled));
}

export function treatAt(board: Board, index: number): TreatPiece | null {
  const piece = board.cells[index]?.piece;
  return piece && piece.type === 'treat' ? piece : null;
}

export function cloneBoard(board: Board): Board {
  return {
    ...board,
    cells: board.cells.map((c) => ({ ...c, piece: c.piece ? { ...c.piece } : null })),
  };
}

// ---------------------------------------------------------------- selection

/** Colour of a chain, ignoring Super Yarn. `null` when the chain is only Super Yarn. */
export function chainColor(board: Board, path: readonly number[]): TreatColor | null {
  for (const index of path) {
    const color = treatAt(board, index)?.color ?? null;
    if (color !== null) return color;
  }
  return null;
}

export function startSelection(board: Board, index: number): Selection | null {
  return treatAt(board, index) ? { path: [index], loopAt: null } : null;
}

/**
 * Applies the finger moving onto `index`. Always returns a valid selection, and returns the same
 * object when nothing changed so callers can cheaply detect no-ops.
 */
export function advanceSelection(board: Board, selection: Selection, index: number): Selection {
  const { path, loopAt } = selection;
  const last = path[path.length - 1];

  if (index === loopAt) return selection;
  // Dragging back onto the tail opens a closed loop again.
  if (index === last) return loopAt === null ? selection : { path, loopAt: null };
  // Backtracking onto the previous tile drops the tail (and any loop with it).
  if (path.length >= 2 && index === path[path.length - 2]) {
    return { path: path.slice(0, -1), loopAt: null };
  }
  if (!areAdjacent(board, last, index)) return selection;
  if (path.includes(index)) {
    return path.length >= MIN_LOOP_CHAIN ? { path, loopAt: index } : selection;
  }
  const treat = treatAt(board, index);
  if (!treat) return selection;
  const color = chainColor(board, path);
  if (color !== null && treat.color !== null && treat.color !== color) return selection;
  return { path: [...path, index], loopAt: null };
}

export function isValidChain(
  board: Board,
  path: readonly number[],
  loopAt: number | null = null,
): boolean {
  if (path.length < MIN_CHAIN || new Set(path).size !== path.length) return false;
  let color: TreatColor | null = null;
  for (let i = 0; i < path.length; i++) {
    const treat = treatAt(board, path[i]);
    if (!treat) return false;
    if (i > 0 && !areAdjacent(board, path[i - 1], path[i])) return false;
    if (treat.color !== null) {
      if (color !== null && color !== treat.color) return false;
      color = treat.color;
    }
  }
  if (loopAt === null) return true;
  const at = path.indexOf(loopAt);
  return (
    path.length >= MIN_LOOP_CHAIN &&
    at >= 0 &&
    at < path.length - 2 &&
    areAdjacent(board, path[path.length - 1], loopAt)
  );
}

export function treatsOfColor(board: Board, color: TreatColor): number[] {
  const out: number[] = [];
  board.cells.forEach((cell, i) => {
    if (cell.piece?.type === 'treat' && cell.piece.color === color) out.push(i);
  });
  return out;
}

export function mostAbundantColor(board: Board): TreatColor | null {
  const counts = new Map<TreatColor, number>();
  for (const { piece } of board.cells) {
    if (piece?.type === 'treat' && piece.color !== null) {
      counts.set(piece.color, (counts.get(piece.color) ?? 0) + 1);
    }
  }
  let best: TreatColor | null = null;
  for (const [color, count] of counts) {
    const top = best === null ? 0 : (counts.get(best) ?? 0);
    if (count > top || (count === top && best !== null && color < best)) best = color;
  }
  return best;
}

// ---------------------------------------------------------------- gravity

export interface GravityResult {
  collected: { index: number; drop: DropKind }[];
}

/** Last playable cell of a column, i.e. where drop items get collected. */
export function bottomCell(board: Board, col: number): number | null {
  for (let row = board.rows - 1; row >= 0; row--) {
    const index = indexAt(board, row, col);
    if (!board.cells[index].blocked) return index;
  }
  return null;
}

/**
 * Lets every movable piece fall within its column and refills from the top. Movable pieces slide
 * past static ones (crates, tangles, cut-outs), so a board never ends up with unreachable holes.
 * `spawn` receives how many open slots lie below the new piece.
 */
export function applyGravity(
  board: Board,
  spawn: (col: number, slotsBelow: number) => Piece,
): GravityResult {
  const collected: GravityResult['collected'] = [];
  for (let col = 0; col < board.cols; col++) {
    const slots: number[] = [];
    for (let row = 0; row < board.rows; row++) {
      const index = indexAt(board, row, col);
      const cell = board.cells[index];
      if (!cell.blocked && !isStatic(cell.piece)) slots.push(index);
    }
    const falling = slots.map((i) => board.cells[i].piece).filter((p): p is Piece => p !== null);
    const bottom = bottomCell(board, col);
    if (slots.length > 0 && slots[slots.length - 1] === bottom) {
      while (falling.length > 0) {
        const lowest = falling[falling.length - 1];
        if (lowest.type !== 'drop') break;
        falling.pop();
        collected.push({ index: bottom, drop: lowest.drop });
      }
    }
    const empty = slots.length - falling.length;
    // Existing pieces go first so that spawners see an up-to-date board.
    falling.forEach((piece, i) => (board.cells[slots[empty + i]].piece = piece));
    for (let i = 0; i < empty; i++) board.cells[slots[i]].piece = null;
    for (let i = empty - 1; i >= 0; i--) {
      board.cells[slots[i]].piece = spawn(col, slots.length - 1 - i);
    }
  }
  return { collected };
}

// ---------------------------------------------------------------- move finder

export type AvailableMove =
  | { type: 'chain'; path: number[] }
  | { type: 'booster'; index: number };

/** Depth-first search for a long same-colour path from `start`, bounded by a step budget. */
export function longestPathFrom(
  board: Board,
  start: number,
  color: TreatColor | null,
  budget = 160,
  maxLength = 14,
): number[] {
  const table = neighborTable(board, true);
  // `open[i]` is true while cell i matches and is not yet part of the path.
  const open = board.cells.map(({ piece }) => {
    return piece?.type === 'treat' && (piece.color === null || piece.color === color);
  });
  const exits = (i: number): number => {
    let count = 0;
    for (const n of table[i]) if (open[n]) count++;
    return count;
  };
  let best: number[] = [start];
  const path = [start];
  open[start] = false;
  const visit = (at: number): void => {
    if (path.length > best.length) best = path.slice();
    const options: { n: number; exits: number }[] = [];
    for (const n of table[at]) if (open[n]) options.push({ n, exits: exits(n) });
    // Visit tight corners first (Warnsdorff) — this finds long paths quickly.
    options.sort((a, b) => a.exits - b.exits || a.n - b.n);
    for (const { n } of options) {
      if (best.length >= maxLength || budget-- <= 0) return;
      path.push(n);
      open[n] = false;
      visit(n);
      path.pop();
      open[n] = true;
    }
  };
  visit(start);
  return best;
}

function colorsPresent(board: Board): TreatColor[] {
  const set = new Set<TreatColor>();
  for (const { piece } of board.cells) {
    if (piece?.type === 'treat' && piece.color !== null) set.add(piece.color);
  }
  return [...set].sort();
}

/** All good chains worth considering: the best path found from every starting cell. */
export function listChains(board: Board, budget = 160): number[][] {
  const colors = colorsPresent(board);
  const chains: number[][] = [];
  for (let i = 0; i < board.cells.length; i++) {
    const treat = treatAt(board, i);
    if (!treat) continue;
    for (const color of treat.color === null ? colors : [treat.color]) {
      const path = longestPathFrom(board, i, color, budget);
      if (path.length >= MIN_CHAIN) chains.push(path);
    }
  }
  return chains;
}

/**
 * Finds a legal move for hints and deadlock detection: the longest chain it can see, otherwise a
 * booster that can be tapped, otherwise `null` (the board is stuck).
 */
export function findAvailableMove(board: Board): AvailableMove | null {
  let best: number[] | null = null;
  for (const chain of listChains(board, 60)) {
    if (!best || chain.length > best.length) best = chain;
  }
  if (best) return { type: 'chain', path: best };
  const index = board.cells.findIndex((c) => c.piece?.type === 'treat' && c.piece.booster !== null);
  return index >= 0 ? { type: 'booster', index } : null;
}

/**
 * Same answer as `findAvailableMove(board) !== null`, but much cheaper: a chain of three exists
 * exactly when some treat has two neighbours of its colour.
 */
export function hasAvailableMove(board: Board): boolean {
  const table = neighborTable(board, true);
  for (let i = 0; i < board.cells.length; i++) {
    const treat = treatAt(board, i);
    if (!treat) continue;
    if (treat.booster) return true;
    let same = 0;
    for (const n of table[i]) {
      if (treatAt(board, n)?.color === treat.color) same++;
    }
    // Super Yarn is a booster, so any board containing one already returned true above.
    if (same >= 2) return true;
  }
  return false;
}

/**
 * Rearranges the loose treats until a move exists. If the board cannot be rescued by rearranging
 * alone it recolours a neighbourhood, and as a last resort hands out a free line booster — so the
 * player can never be stuck.
 */
export function shuffleBoard(board: Board, rng: Rng): void {
  const loose = board.cells
    .map((_, i) => i)
    .filter((i) => {
      const t = treatAt(board, i);
      return t !== null && !t.tangled;
    });
  for (let attempt = 0; attempt < 30; attempt++) {
    const pieces = rng.shuffle(loose.map((i) => board.cells[i].piece));
    loose.forEach((cell, i) => (board.cells[cell].piece = pieces[i]));
    if (hasAvailableMove(board)) return;
  }
  const plain = loose.filter((i) => treatAt(board, i)?.booster === null);
  const plainSet = new Set(plain);
  for (const middle of rng.shuffle(plain)) {
    const around = neighbors8(board, middle).filter((n) => plainSet.has(n));
    if (around.length < 2) continue;
    const color = treatAt(board, middle)!.color;
    for (const n of rng.shuffle(around).slice(0, 2)) treatAt(board, n)!.color = color;
    return;
  }
  const target = board.cells.findIndex((c) => !c.blocked && c.piece?.type === 'treat');
  if (target >= 0) {
    const treat = treatAt(board, target)!;
    treat.tangled = false;
    treat.booster = 'lineH';
  }
}
