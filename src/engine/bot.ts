import { MIN_LOOP_CHAIN, areAdjacent, listChains, treatAt } from './board';
import { createCampaignGame, resolveTurn } from './game';
import type { Action, GameState, LevelDef, TurnResult } from './types';

/**
 * A simple one-turn-lookahead player. It is used to balance generated levels and to prove that
 * they can be finished; it never plays for the user.
 */

export function listActions(state: GameState, limit = 14): Action[] {
  const { board } = state;
  const ranked: { action: Action; rank: number }[] = [];
  const seen = new Set<string>();
  for (const path of listChains(board, 40)) {
    const key = path.slice().sort((a, b) => a - b).join();
    if (seen.has(key)) continue;
    seen.add(key);
    const last = path[path.length - 1];
    const loopAt =
      path.length >= MIN_LOOP_CHAIN
        ? path.slice(0, -2).find((i) => areAdjacent(board, i, last))
        : undefined;
    ranked.push({
      action: { type: 'chain', path, loopAt: loopAt ?? null },
      rank: path.length + (loopAt === undefined ? 0 : 6),
    });
  }
  board.cells.forEach((_, index) => {
    if (treatAt(board, index)?.booster) ranked.push({ action: { type: 'activate', index }, rank: 6 });
  });
  ranked.sort((a, b) => b.rank - a.rank);
  // Keep a few short chains too: they are often the ones next to a blocker.
  return ranked.length <= limit
    ? ranked.map((r) => r.action)
    : [
        ...ranked.slice(0, limit - 5),
        ...ranked.slice(limit - 5).filter((_, i, rest) => i % Math.ceil(rest.length / 5) === 0),
      ].map((r) => r.action);
}

function rate(before: GameState, turn: TurnResult): number {
  let value = turn.scoreGain / 400 + turn.spawned.length * 0.6;
  turn.state.objectives.forEach((o, i) => {
    value += ((o.progress - before.objectives[i].progress) / o.target) * 30;
  });
  // Nudge drop items towards the floor.
  if (turn.state.drops) {
    const { cells, cols } = turn.state.board;
    cells.forEach((c, i) => {
      if (c.piece?.type === 'drop') value += Math.floor(i / cols) * 0.5;
    });
  }
  return turn.state.status === 'won' ? value + 1000 : value;
}

export function chooseTurn(state: GameState): TurnResult | null {
  let best: TurnResult | null = null;
  let bestValue = -Infinity;
  for (const action of listActions(state)) {
    const turn = resolveTurn(state, action);
    if (!turn) continue;
    const value = rate(state, turn);
    if (value > bestValue) {
      best = turn;
      bestValue = value;
    }
  }
  return best;
}

export function playOut(start: GameState, maxTurns: number): GameState {
  let state = start;
  for (let i = 0; i < maxTurns && state.status === 'playing'; i++) {
    const turn = chooseTurn(state);
    if (!turn) break;
    state = turn.state;
  }
  return state;
}

/** Lets the bot play a level attempt with the level's real move limit (or a custom one). */
export function simulateLevel(def: LevelDef, attempt = 0, moves = def.moves): GameState {
  return playOut(createCampaignGame({ ...def, moves }, attempt), moves);
}
