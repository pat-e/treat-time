import { useCallback, useEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { hasAvailableMove } from '../engine/board';
import { resolveTurn } from '../engine/game';
import type { Action, Board, GameState, TurnResult } from '../engine/types';

/** How a piece makes its first appearance. */
export type Entrance = { type: 'drop'; cells: number } | { type: 'pop' };

export interface BoardView {
  board: Board;
  /** The turn currently being animated; its clears, blasts and hits are shown as effects. */
  turn: TurnResult | null;
  entrances: Map<number, Entrance>;
  /** Cells the villain just messed with. */
  pranked: number[];
}

export type Phase = 'idle' | 'clearing' | 'falling' | 'prank' | 'shuffling';

const WAVE_MS = 55;
export const waveDelay = (wave: number): number => Math.min(520, Math.round(wave * WAVE_MS));

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** New pieces fall in from above the board, by as many cells as their column gained. */
function dropEntrances(before: Board | null, after: Board): Map<number, Entrance> {
  const known = new Set(before?.cells.flatMap((c) => (c.piece ? [c.piece.id] : [])));
  const entrances = new Map<number, Entrance>();
  for (let col = 0; col < after.cols; col++) {
    const fresh: number[] = [];
    let lowest = 0;
    for (let row = 0; row < after.rows; row++) {
      const piece = after.cells[row * after.cols + col].piece;
      if (piece && !known.has(piece.id)) {
        fresh.push(piece.id);
        lowest = row + 1;
      }
    }
    for (const id of fresh) entrances.set(id, { type: 'drop', cells: lowest });
  }
  return entrances;
}

function popEntrances(before: Board, after: Board): Map<number, Entrance> {
  const map = dropEntrances(before, after);
  for (const id of map.keys()) map.set(id, { type: 'pop' });
  return map;
}

const stillView = (board: Board): BoardView => ({
  board,
  turn: null,
  entrances: dropEntrances(null, board),
  pranked: [],
});

interface Options {
  /** Called right away with the final state, so progress is safe even if the app is closed. */
  onTurn?: (turn: TurnResult) => void;
  /** Called after the last animation of a won or lost game. */
  onEnd?: (state: GameState) => void;
}

/** Runs a game and turns every resolved turn into a short sequence of board views. */
export function useGamePlay(initial: () => GameState, { onTurn, onEnd }: Options) {
  const [state, setState] = useState(initial);
  const [view, setView] = useState<BoardView>(() => stillView(state.board));
  const [phase, setPhase] = useState<Phase>('idle');
  const [lastTurn, setLastTurn] = useState<TurnResult | null>(null);

  const stateRef = useRef(state);
  const busy = useRef(false);
  // Bumped whenever a running animation must be abandoned (restart, unmount).
  const run = useRef(0);
  const callbacks = useRef({ onTurn, onEnd });
  useEffect(() => {
    callbacks.current = { onTurn, onEnd };
  });
  useEffect(
    () => () => {
      run.current++;
    },
    [],
  );

  const restart = useCallback((next: GameState) => {
    run.current++;
    busy.current = false;
    stateRef.current = next;
    setState(next);
    setLastTurn(null);
    setPhase('idle');
    setView(stillView(next.board));
  }, []);

  const play = useCallback(async (action: Action): Promise<void> => {
    if (busy.current) return;
    const turn = resolveTurn(stateRef.current, action);
    if (!turn) return;
    busy.current = true;
    const id = run.current;
    const alive = (): boolean => run.current === id;
    const before = stateRef.current.board;

    stateRef.current = turn.state;
    setState(turn.state);
    setLastTurn(turn);
    callbacks.current.onTurn?.(turn);

    setPhase('clearing');
    setView({
      board: turn.boardCleared,
      turn,
      entrances: popEntrances(before, turn.boardCleared),
      pranked: [],
    });
    sound.crunch(turn.cleared.length);
    for (const blast of turn.blasts) {
      const at = waveDelay(blast.wave) / 1000;
      if (blast.kind === 'bomb' || blast.kind === 'yarn') sound.boom(at);
      else sound.swoosh(at);
    }
    if (turn.spawned.length > 0) sound.booster();
    const lastWave = Math.max(0, ...turn.cleared.map((c) => c.wave));
    await wait(waveDelay(lastWave) + (turn.blasts.length > 0 ? 300 : 230));
    if (!alive()) return;

    setPhase('falling');
    setView({
      board: turn.boardSettled,
      turn: null,
      entrances: dropEntrances(turn.boardCleared, turn.boardSettled),
      pranked: [],
    });
    if (turn.collectedDrops.length > 0 || turn.feverMoves > 0 || turn.zenLevelUp) sound.collect();
    await wait(340);
    if (!alive()) return;

    if (turn.prank) {
      setPhase('prank');
      setView({
        board: turn.state.board,
        turn: null,
        entrances: popEntrances(turn.boardSettled, turn.state.board),
        pranked: turn.prank.cells,
      });
      sound.prank();
      await wait(420);
      if (!alive()) return;
    }
    if (turn.shuffled) {
      setPhase('shuffling');
      setView({ board: turn.state.board, turn: null, entrances: new Map(), pranked: [] });
      sound.swoosh();
      await wait(520);
      if (!alive()) return;
    }
    if (turn.state.status !== 'playing') {
      await wait(350);
      if (!alive()) return;
      callbacks.current.onEnd?.(turn.state);
    }
    busy.current = false;
    setPhase('idle');
  }, []);

  return {
    state,
    view,
    phase,
    lastTurn,
    play,
    restart,
    canPlay: phase === 'idle' && state.status === 'playing' && hasAvailableMove(state.board),
  };
}
