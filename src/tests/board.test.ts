import { describe, expect, it } from 'vitest';
import {
  advanceSelection,
  applyGravity,
  areAdjacent,
  findAvailableMove,
  hasAvailableMove,
  isValidChain,
  makeTreat,
  shuffleBoard,
  startSelection,
} from '../client/engine/board';
import { Rng } from '../client/engine/rng';
import type { Board, Selection } from '../client/engine/types';
import { parseBoard } from './helpers';

const drag = (board: Board, ...cells: number[]): Selection =>
  cells.slice(1).reduce((s, i) => advanceSelection(board, s, i), startSelection(board, cells[0])!);

/** Every cell different enough that no chain of three exists. */
const STUCK = `
  0 1 2 3
  2 3 0 1
  0 1 2 3
  2 3 0 1`;

describe('adjacency', () => {
  const board = parseBoard(STUCK);
  it('accepts all eight directions and nothing else', () => {
    expect([0, 1, 2, 4, 6, 8, 9, 10].every((i) => areAdjacent(board, 5, i))).toBe(true);
    expect([3, 5, 7, 11, 13, 15].some((i) => areAdjacent(board, 5, i))).toBe(false);
  });
  it('does not wrap around the edges', () => {
    expect(areAdjacent(board, 3, 4)).toBe(false);
  });
});

describe('selection', () => {
  const board = parseBoard(`
    0 0 0 1
    0 0 2 1
    D C1 0 3
    # Y 1 1`);

  it('extends horizontally, vertically and diagonally', () => {
    expect(drag(board, 0, 1, 2).path).toEqual([0, 1, 2]);
    expect(drag(board, 0, 4, 1).path).toEqual([0, 4, 1]);
    expect(drag(board, 0, 5, 10).path).toEqual([0, 5, 10]);
  });

  it('ignores other colours, distant cells, crates, drops and cut-outs', () => {
    expect(drag(board, 2, 6).path).toEqual([2]);
    expect(drag(board, 0, 2).path).toEqual([0]);
    expect(drag(board, 4, 8).path).toEqual([4]);
    expect(drag(board, 4, 9).path).toEqual([4]);
    for (const i of [8, 9, 12]) expect(startSelection(board, i)).toBeNull();
  });

  it('removes the tail when backtracking', () => {
    const s = drag(board, 0, 1, 2);
    expect(advanceSelection(board, s, 1)).toEqual({ path: [0, 1], loopAt: null });
    expect(drag(board, 0, 1, 2, 1, 0).path).toEqual([0]);
  });

  it('closes a loop only from four tiles on', () => {
    expect(drag(board, 0, 1, 4, 0)).toEqual({ path: [0, 1, 4], loopAt: null });
    expect(drag(board, 0, 1, 5, 4, 0)).toEqual({ path: [0, 1, 5, 4], loopAt: 0 });
    // Any earlier tile will do, except the previous one.
    expect(drag(board, 0, 1, 5, 4, 1)).toEqual({ path: [0, 1, 5, 4], loopAt: 1 });
    expect(drag(board, 0, 1, 5, 4, 5)).toEqual({ path: [0, 1, 5], loopAt: null });
  });

  it('cancels a loop cleanly', () => {
    const loop = drag(board, 0, 1, 5, 4, 0);
    expect(advanceSelection(board, loop, 4)).toEqual({ path: [0, 1, 5, 4], loopAt: null });
    expect(advanceSelection(board, loop, 5)).toEqual({ path: [0, 1, 5], loopAt: null });
    expect(advanceSelection(board, loop, 0)).toBe(loop);
  });

  it('lets Super Yarn join any single colour', () => {
    expect(drag(board, 10, 13).path).toEqual([10, 13]);
    // 0 -> yarn -> 1 would mix colours.
    expect(drag(board, 10, 13, 14).path).toEqual([10, 13]);
    expect(drag(board, 13, 14, 15).path).toEqual([13, 14, 15]);
  });
});

describe('isValidChain', () => {
  const board = parseBoard(`
    0 0 0
    0 0 1
    1 1 0`);
  it('checks length, colour, adjacency and repeats', () => {
    expect(isValidChain(board, [0, 1])).toBe(false);
    expect(isValidChain(board, [0, 1, 2])).toBe(true);
    expect(isValidChain(board, [1, 2, 5])).toBe(false);
    expect(isValidChain(board, [0, 2, 1])).toBe(false);
    expect(isValidChain(board, [0, 1, 0])).toBe(false);
    expect(isValidChain(board, [0, 1, 99])).toBe(false);
  });
  it('checks where a loop closes', () => {
    expect(isValidChain(board, [0, 1, 4, 3], 0)).toBe(true);
    expect(isValidChain(board, [0, 1, 4, 3], 4)).toBe(false);
    expect(isValidChain(board, [0, 1, 3], 0)).toBe(false);
    expect(isValidChain(board, [2, 1, 0, 3], 2)).toBe(false);
  });
});

describe('gravity', () => {
  const colors = (board: Board): (string | number | null)[] =>
    board.cells.map(({ blocked, piece }) =>
      blocked ? '#' : !piece ? null : piece.type === 'treat' ? piece.color : piece.type,
    );

  it('drops pieces past crates, tangles and cut-outs and refills from the top', () => {
    const board = parseBoard(`
      0 1
      C1 2t
      3 #
      4 5`);
    board.cells[6].piece = null;
    board.cells[7].piece = null;
    const calls: number[] = [];
    applyGravity(board, (col, below) => {
      calls.push(col, below);
      return makeTreat(board, 2);
    });
    expect(colors(board)).toEqual([2, 2, 'crate', 2, 0, '#', 3, 1]);
    expect(calls).toEqual([0, 2, 1, 1]);
  });

  it('keeps piece identities so the UI can animate falls', () => {
    const board = parseBoard('0\n1\n2');
    const id = board.cells[0].piece!.id;
    board.cells[2].piece = null;
    applyGravity(board, () => makeTreat(board, 3));
    expect(board.cells[1].piece!.id).toBe(id);
  });

  it('collects drop items on the bottom playable cell', () => {
    const board = parseBoard(`
      1 1
      D D
      0 0
      # 0`);
    board.cells[4].piece = null;
    board.cells[5].piece = null;
    const { collected } = applyGravity(board, () => makeTreat(board, 3));
    expect(collected).toEqual([{ index: 4, drop: 'milk' }]);
    expect(colors(board)).toEqual([3, 3, 3, 1, 1, 'drop', '#', 0]);
  });

  it('holds drop items above a crate in the last cell', () => {
    const board = parseBoard('1\nD\n0\nC1');
    board.cells[2].piece = null;
    expect(applyGravity(board, () => makeTreat(board, 3)).collected).toEqual([]);
    expect(colors(board)).toEqual([3, 1, 'drop', 'crate']);
  });
});

describe('move finder', () => {
  it('reports a stuck board', () => {
    const board = parseBoard(STUCK);
    expect(findAvailableMove(board)).toBeNull();
    expect(hasAvailableMove(board)).toBe(false);
  });

  it('returns a playable chain', () => {
    const board = parseBoard(`
      0 1 2 3
      2 0 3 1
      1 2 0 3`);
    const move = findAvailableMove(board);
    expect(move?.type).toBe('chain');
    if (move?.type === 'chain') expect(isValidChain(board, move.path)).toBe(true);
  });

  it('falls back to a tappable booster', () => {
    const board = parseBoard(STUCK.replace('3', '3h'));
    expect(findAvailableMove(board)).toEqual({ type: 'booster', index: 3 });
  });

  it('agrees with the quick check on random boards', () => {
    const rng = new Rng(99);
    let stuck = 0;
    for (let i = 0; i < 400; i++) {
      const cells = Array.from({ length: 4 }, () =>
        Array.from({ length: 4 }, () => rng.pick(['0', '1', '2', '3', '4', '5', 'C1', '#'])),
      );
      const board = parseBoard(cells.map((r) => r.join(' ')).join('\n'));
      const quick = hasAvailableMove(board);
      if (!quick) stuck++;
      expect(findAvailableMove(board) !== null).toBe(quick);
    }
    expect(stuck).toBeGreaterThan(0);
  });
});

describe('shuffleBoard', () => {
  it('frees a stuck board while keeping every piece', () => {
    const board = parseBoard(STUCK);
    const ids = (b: Board): number[] => b.cells.map((c) => c.piece!.id).sort((a, z) => a - z);
    const before = ids(board);
    shuffleBoard(board, new Rng(5));
    expect(hasAvailableMove(board)).toBe(true);
    expect(ids(board)).toEqual(before);
  });

  it('rescues boards that rearranging alone cannot fix', () => {
    const sameColorsMissing = parseBoard(`
      0 1 2
      3 4 5`);
    shuffleBoard(sameColorsMissing, new Rng(1));
    expect(hasAvailableMove(sameColorsMissing)).toBe(true);

    const walledIn = parseBoard(`
      0 C1 1
      C1 C1 C1
      2 C1 3`);
    shuffleBoard(walledIn, new Rng(1));
    expect(hasAvailableMove(walledIn)).toBe(true);
  });

  it('leaves crates, tangles and drop items where they are', () => {
    const board = parseBoard(`
      0 1 2 D
      2t 3 0 1
      0 1 C2 3
      2 3 0 1`);
    shuffleBoard(board, new Rng(8));
    expect(board.cells[3].piece?.type).toBe('drop');
    expect(board.cells[4].piece).toMatchObject({ color: 2, tangled: true });
    expect(board.cells[10].piece).toMatchObject({ type: 'crate', hp: 2 });
  });
});
