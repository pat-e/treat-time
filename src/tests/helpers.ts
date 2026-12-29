import { makeTreat } from '../client/engine/board';
import { createEndlessGame } from '../client/engine/game';
import type { Board, BoosterKind, GameState, TreatColor } from '../client/engine/types';

/**
 * Builds a board from text. Cells are separated by spaces:
 * `0`–`5` treat · `#` cut-out · `C1`/`C2` crate · `D` milk bowl · `Y` Super Yarn
 * Treat suffixes: `h`/`v`/`b` booster, `t` tangled, `*`/`**` frost layers.
 */
export function parseBoard(text: string): Board {
  const lines = text.trim().split('\n').map((l) => l.trim().split(/\s+/));
  const board: Board = { rows: lines.length, cols: lines[0].length, cells: [], nextId: 1 };
  for (const token of lines.flat()) {
    const ice = token.split('*').length - 1;
    const core = token.replaceAll('*', '');
    const cell = { blocked: core === '#', ice, piece: null } as Board['cells'][number];
    board.cells.push(cell);
    if (core === '#') continue;
    if (core[0] === 'C') {
      cell.piece = { id: board.nextId++, type: 'crate', hp: Number(core[1]) };
    } else if (core === 'D') {
      cell.piece = { id: board.nextId++, type: 'drop', drop: 'milk' };
    } else if (core === 'Y') {
      cell.piece = makeTreat(board, null, 'yarn');
    } else {
      const boosters: Record<string, BoosterKind> = { h: 'lineH', v: 'lineV', b: 'bomb' };
      const treat = makeTreat(board, Number(core[0]) as TreatColor, boosters[core[1]] ?? null);
      treat.tangled = core.includes('t');
      cell.piece = treat;
    }
  }
  return board;
}

/** Game state around a hand-written board, with plenty of moves. */
export function gameWith(text: string, overrides: Partial<GameState> = {}): GameState {
  return {
    ...createEndlessGame('score', 1),
    mode: 'campaign',
    level: 1,
    fever: null,
    movesLeft: 20,
    board: parseBoard(text),
    ...overrides,
  };
}
