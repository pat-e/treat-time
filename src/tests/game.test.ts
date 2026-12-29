import { describe, expect, it } from 'vitest';
import { hasAvailableMove, treatAt } from '../client/engine/board';
import { chooseTurn } from '../client/engine/bot';
import {
  FEVER_BONUS_MOVES,
  LEFTOVER_MOVE_BONUS,
  SCORE_ATTACK_MOVES,
  createCampaignGame,
  createEndlessGame,
  resolveTurn,
} from '../client/engine/game';
import { getLevel } from '../client/engine/levels';
import type { GameState, Objective, TurnResult } from '../client/engine/types';
import { gameWith } from './helpers';

const chain = (state: GameState, path: number[], loopAt: number | null = null): TurnResult => {
  const turn = resolveTurn(state, { type: 'chain', path, loopAt });
  if (!turn) throw new Error('illegal chain');
  return turn;
};
const tap = (state: GameState, index: number): TurnResult => {
  const turn = resolveTurn(state, { type: 'activate', index });
  if (!turn) throw new Error('illegal tap');
  return turn;
};
const cleared = (turn: TurnResult): number[] =>
  turn.cleared.map((c) => c.index).sort((a, b) => a - b);
const objective = (o: Partial<Objective> & Pick<Objective, 'type'>): Objective => ({
  target: 99,
  progress: 0,
  ...o,
});

describe('chains', () => {
  const state = gameWith(`
    0 0 0 1
    1 2 1 2
    2 1 2 1`);

  it('clears the chain, spends a move and refills the board', () => {
    const before = JSON.stringify(state);
    const turn = chain(state, [0, 1, 2]);
    expect(cleared(turn)).toEqual([0, 1, 2]);
    expect(turn.state.movesLeft).toBe(19);
    expect(turn.state.score).toBeGreaterThan(0);
    expect(turn.state.board.cells.every((c) => c.piece)).toBe(true);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('rejects illegal actions', () => {
    expect(resolveTurn(state, { type: 'chain', path: [0, 1], loopAt: null })).toBeNull();
    expect(resolveTurn(state, { type: 'chain', path: [0, 1, 3], loopAt: null })).toBeNull();
    expect(resolveTurn(state, { type: 'activate', index: 0 })).toBeNull();
    expect(
      resolveTurn({ ...state, status: 'won' }, { type: 'chain', path: [0, 1, 2], loopAt: null }),
    ).toBeNull();
  });

  it('is deterministic', () => {
    expect(chain(state, [0, 1, 2])).toEqual(chain(state, [0, 1, 2]));
  });

  it('counts collected treats per colour', () => {
    const turn = chain({ ...state, objectives: [objective({ type: 'collect', color: 0 })] }, [
      0, 1, 2,
    ]);
    expect(turn.state.objectives[0].progress).toBe(3);
  });
});

describe('booster rewards', () => {
  const rows = `
    0 0 0 0 0 0
    0 0 0 0 0 0
    1 2 1 2 1 2`;
  it.each([
    [5, null],
    [6, 'lineH'],
    [7, 'lineV'],
    [8, 'bomb'],
    [9, 'bomb'],
    [10, 'yarn'],
    [12, 'yarn'],
  ])('a chain of %i earns %s', (length, booster) => {
    const snake = [0, 1, 2, 3, 4, 5, 11, 10, 9, 8, 7, 6].slice(0, length);
    const turn = chain(gameWith(rows), snake);
    expect(turn.spawned).toEqual(booster ? [{ index: snake[length - 1], booster }] : []);
    if (booster) {
      expect(treatAt(turn.boardCleared, snake[length - 1])).toMatchObject({
        booster,
        color: booster === 'yarn' ? null : 0,
      });
    }
  });
});

describe('super loop', () => {
  const state = gameWith(`
    0 0 1 2 0
    0 0 2 1 2
    C1 2 1 2 0
    1 0* 2* 1 2`);

  it('clears every treat of the colour and leaves a bonus booster', () => {
    const turn = chain(state, [0, 1, 6, 5], 0);
    expect(turn.loop).toBe(true);
    expect(cleared(turn)).toEqual([0, 1, 4, 5, 6, 14, 16]);
    expect(turn.state.loops).toBe(1);
    expect(turn.spawned).toHaveLength(1);
    expect(turn.spawned[0].index).toBe(0);
    expect(['lineH', 'lineV']).toContain(turn.spawned[0].booster);
  });

  it('damages neighbouring crates and frost', () => {
    const turn = chain(state, [0, 1, 6, 5], 0);
    expect(turn.crateHits).toEqual([{ index: 10, hpLeft: 0 }]);
    expect(turn.iceHits).toEqual([{ index: 16, left: 0 }]);
  });

  it('adds the bonus booster on top of a long chain reward', () => {
    const turn = chain(
      gameWith(`
        0 0 0
        0 0 0
        1 2 1`),
      [0, 1, 2, 5, 4, 3],
      0,
    );
    expect(turn.spawned.map((s) => s.index)).toEqual([3, 0]);
  });
});

describe('boosters', () => {
  it('a tapped line clears its whole row and costs a move', () => {
    const turn = tap(
      gameWith(`
        1 2 1 2
        0 3h 4 0
        2 1 2 1`),
      5,
    );
    expect(cleared(turn)).toEqual([4, 5, 6, 7]);
    expect(turn.state.movesLeft).toBe(19);
  });

  it('a line inside a chain fires too', () => {
    const turn = chain(
      gameWith(`
        1 0v 2
        0 3 0
        1 2 1`),
      [3, 1, 5],
    );
    expect(cleared(turn)).toEqual([1, 3, 4, 5, 7]);
  });

  it('bombs clear 3x3', () => {
    const turn = tap(
      gameWith(`
        1 2 1 2
        2 3b 2 1
        1 2 1 2
        3 1 2 1`),
      5,
    );
    expect(cleared(turn)).toEqual([0, 1, 2, 4, 5, 6, 8, 9, 10]);
  });

  it('chain-detonates other boosters', () => {
    const turn = tap(
      gameWith(`
        1h 2 1 3v
        2 3 2 1
        1 2 1 2b
        3 1 2 1`),
      0,
    );
    expect(turn.blasts.map((b) => b.kind)).toEqual(['lineH', 'lineV', 'bomb']);
    expect(cleared(turn)).toEqual([0, 1, 2, 3, 6, 7, 10, 11, 14, 15]);
  });

  it('a tapped Super Yarn clears the most common treat', () => {
    const turn = tap(
      gameWith(`
        1 2 1
        3 Y 1
        2 1 4`),
      4,
    );
    expect(cleared(turn)).toEqual([0, 2, 4, 5, 7]);
  });

  it('a chained Super Yarn gathers the chain colour', () => {
    const turn = chain(
      gameWith(`
        2 1 1 1
        2 Y 1 3
        3 1 2 4
        1 3 4 2`),
      [0, 4, 5],
    );
    expect(cleared(turn)).toEqual([0, 4, 5, 10, 15]);
  });
});

describe('blockers', () => {
  it('crates break from neighbouring clears, one hit per turn', () => {
    const turn = chain(
      gameWith(
        `
        0 0 0
        C2 C1 1
        1 2 C1`,
        { objectives: [objective({ type: 'crates' })] },
      ),
      [0, 1, 2],
    );
    expect(turn.crateHits).toEqual([
      { index: 3, hpLeft: 1 },
      { index: 4, hpLeft: 0 },
    ]);
    expect(turn.state.objectives[0].progress).toBe(1);
  });

  it('boosters hit crates directly', () => {
    const turn = tap(gameWith('1h 2 C1 C2\n2 1 2 1\n1 2 1 2'), 0);
    expect(turn.crateHits).toEqual([
      { index: 2, hpLeft: 0 },
      { index: 3, hpLeft: 1 },
    ]);
  });

  it('frost loses one layer per clear and stays with its cell', () => {
    const state = gameWith('0** 0* 0\n1 2 1\n2 1 2', { objectives: [objective({ type: 'ice' })] });
    const turn = chain(state, [0, 1, 2]);
    expect(turn.state.board.cells.slice(0, 3).map((c) => c.ice)).toEqual([1, 0, 0]);
    expect(turn.state.objectives[0].progress).toBe(2);
  });

  it('the first hit on a tangled treat frees it without clearing it', () => {
    const state = gameWith('0 0t 0\n1 2 1\n2 1 2', {
      objectives: [objective({ type: 'tangles' }), objective({ type: 'collect', color: 0 })],
    });
    const id = state.board.cells[1].piece!.id;
    const turn = chain(state, [0, 1, 2]);
    expect(turn.freed).toEqual([1]);
    expect(turn.boardCleared.cells[1].piece).toMatchObject({ id, tangled: false });
    expect(turn.state.objectives.map((o) => o.progress)).toEqual([1, 2]);
  });

  it('blasts free tangled treats as well', () => {
    const turn = tap(gameWith('1h 2t 3\n2 1 2\n1 2 1'), 0);
    expect(turn.freed).toEqual([1]);
    expect(cleared(turn)).toEqual([0, 2]);
  });

  it('drop items survive blasts and score at the bottom', () => {
    const state = gameWith('1 D 2\n3h 1 2\n2 C1 1', {
      objectives: [objective({ type: 'drops', drop: 'milk' })],
      drops: { kind: 'milk', pending: 0, maxOnBoard: 1 },
    });
    // The crate below is broken by the blast next to it, so the bowl falls all the way.
    const turn = tap(state, 3);
    expect(turn.collectedDrops).toEqual([{ index: 7, drop: 'milk' }]);
    expect(turn.state.objectives[0].progress).toBe(1);
  });
});

describe('win and lose', () => {
  const board = '0 0 0\n1 2 1\n2 1 2';
  it('wins as soon as every goal is met and rewards spare moves', () => {
    const state = gameWith(board, {
      movesLeft: 5,
      objectives: [objective({ type: 'collect', color: 0, target: 3 })],
    });
    const turn = chain(state, [0, 1, 2]);
    expect(turn.state.status).toBe('won');
    expect(turn.movesBonus).toBe(4 * LEFTOVER_MOVE_BONUS);
    expect(turn.state.score).toBe(turn.scoreGain + turn.movesBonus);
  });

  it('winning on the last move is still a win; missing the goal is a loss', () => {
    const goal = (target: number): Objective[] => [
      objective({ type: 'collect', color: 0, target }),
    ];
    const won = chain(gameWith(board, { movesLeft: 1, objectives: goal(3) }), [0, 1, 2]);
    expect(won.state.status).toBe('won');
    const lost = chain(gameWith(board, { movesLeft: 1, objectives: goal(4) }), [0, 1, 2]);
    expect(lost.state.status).toBe('lost');
  });
});

describe('villains', () => {
  const state = gameWith('0 0 0 0 0 0 0\n0 1 2 1 2 1 2\n1 2 1 2 1 2 1\n2 1 2 1 2 1 2', {
    objectives: [objective({ type: 'villain', villain: 'crow', target: 100 })],
    villain: { id: 'crow', pranksIn: 2 },
  });

  it('take one damage per treat, and more from long chains', () => {
    const short = chain(state, [0, 1, 2]);
    expect(short).toMatchObject({ villainDamage: 3, critical: false });
    const long = chain(state, [0, 1, 2, 3, 4, 5]);
    expect(long.villainDamage).toBeGreaterThan(6);
    expect(long.critical).toBe(true);
    expect(long.state.objectives[0].progress).toBe(long.villainDamage);
  });

  it('play a prank when their countdown ends', () => {
    const quiet = chain(state, [0, 1, 2]);
    expect(quiet.prank).toBeNull();
    const { prank, state: after } = chain({ ...state, villain: { id: 'crow', pranksIn: 1 } }, [
      0, 1, 2,
    ]);
    expect(prank).not.toBeNull();
    expect(prank!.cells.length).toBeGreaterThanOrEqual(1);
    expect(prank!.cells.length).toBeLessThanOrEqual(2);
    for (const i of prank!.cells) {
      const piece = after.board.cells[i].piece!;
      if (prank!.kind === 'crate') expect(piece).toMatchObject({ type: 'crate', hp: 1 });
      else expect(piece).toMatchObject({ type: 'treat', tangled: true });
    }
    expect([3, 4]).toContain(after.villain!.pranksIn);
  });

  it('never wall the player in', () => {
    const crowded = gameWith('0 0 0 1\nC1 C1 C1 C1\nC1 C1 1 2\n2 1 2 1', {
      objectives: state.objectives,
      villain: { id: 'crow', pranksIn: 1 },
      board: undefined,
    });
    crowded.board = gameWith('0 0 0 1\n2 1 2 1\nC2 C2 C2 C2\nC2 C2 2 1').board;
    expect(chain(crowded, [0, 1, 2]).prank).toBeNull();
  });
});

describe('endless modes', () => {
  it('Zen never runs out of moves and gives a bomb per milestone', () => {
    let state = createEndlessGame('zen', 5);
    let milestones = 0;
    for (let i = 0; i < 40; i++) {
      const turn = chooseTurn(state)!;
      if (turn.zenLevelUp) milestones++;
      state = turn.state;
    }
    expect(state).toMatchObject({ status: 'playing', movesLeft: null, movesUsed: 40 });
    expect(milestones).toBeGreaterThan(0);
    expect(state.zenLevel).toBeGreaterThan(1);
  });

  it('Score Attack awards extra moves through Treat Fever but always ends', () => {
    let state = createEndlessGame('score', 9);
    expect(state.movesLeft).toBe(SCORE_ATTACK_MOVES);
    let bonus = 0;
    for (let i = 0; i < 1000 && state.status === 'playing'; i++) {
      const turn = chooseTurn(state)!;
      if (turn.feverMoves) expect(turn.feverMoves).toBe(FEVER_BONUS_MOVES);
      bonus += turn.feverMoves;
      state = turn.state;
    }
    expect(state.status).toBe('lost');
    expect(bonus).toBeGreaterThan(0);
    expect(state.movesUsed).toBe(SCORE_ATTACK_MOVES + bonus);
  });
});

describe('invariants over long random games', () => {
  it.each([4, 9, 13, 19, 20, 22, 25])('level %i keeps a full, playable board', (level) => {
    let state = createCampaignGame({ ...getLevel(level), moves: 40 }, 3);
    while (state.status === 'playing') {
      const { board } = state;
      expect(board.cells.every((c) => c.blocked !== (c.piece !== null))).toBe(true);
      const ids = board.cells.flatMap((c) => (c.piece ? [c.piece.id] : []));
      expect(new Set(ids).size).toBe(ids.length);
      expect(hasAvailableMove(board)).toBe(true);
      state = chooseTurn(state)!.state;
    }
  });
});
