import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { sound } from '../audio/sound';
import {
  MIN_CHAIN,
  advanceSelection,
  chainColor,
  startSelection,
  treatAt,
  treatsOfColor,
} from '../engine/board';
import { boosterForChain } from '../engine/game';
import type { Action, Board, Piece, Selection, TurnResult } from '../engine/types';
import { waveDelay, type BoardView, type Entrance } from '../state/useGamePlay';
import { BurstArt, IceArt, INK, PieceArt, RAINBOW, TREATS } from './art';

/** A cell reacts within this share of its size around the centre, leaving room for diagonals. */
const HIT_RADIUS = 0.43;

interface Props {
  view: BoardView;
  disabled: boolean;
  hint: number[] | null;
  onAction: (action: Action) => void;
  onSelection?: (selection: Selection | null) => void;
}

const pieceTransform = (index: number, cols: number): string =>
  `translate3d(${(index % cols) * 100}%, ${Math.floor(index / cols) * 100}%, 0)`;

const PieceView = memo(function PieceView({
  piece,
  index,
  cols,
  entrance,
  look,
  hintOrder,
}: {
  piece: Piece;
  index: number;
  cols: number;
  entrance: Entrance | undefined;
  look: string;
  hintOrder: number;
}) {
  // Entrances only matter on mount; keeping the first one stops animations from replaying.
  const [enter] = useState(entrance);
  const enterStyle =
    enter?.type === 'drop'
      ? ({
          '--drop': `${-100 * enter.cells}%`,
          animationDelay: `${(index % cols) * 12}ms`,
        } as CSSProperties)
      : undefined;
  return (
    <div className="piece" style={{ transform: pieceTransform(index, cols) }}>
      <div className={enter ? `enter-${enter.type}` : undefined} style={enterStyle}>
        <div
          className={`piece-body ${look}`}
          style={hintOrder >= 0 ? { animationDelay: `${hintOrder * 70}ms` } : undefined}
        >
          <PieceArt piece={piece} />
        </div>
      </div>
    </div>
  );
}, samePiece);

/** Boards are cloned every turn, so pieces are compared by value. */
function samePiece(
  a: { piece: Piece; index: number; cols: number; look: string; hintOrder: number },
  b: { piece: Piece; index: number; cols: number; look: string; hintOrder: number },
): boolean {
  const key = (p: Piece): string =>
    p.type === 'crate'
      ? `c${p.hp}`
      : p.type === 'drop'
        ? p.drop
        : `${p.color}${p.booster}${p.tangled}`;
  return (
    a.index === b.index &&
    a.look === b.look &&
    a.hintOrder === b.hintOrder &&
    a.cols === b.cols &&
    a.piece.id === b.piece.id &&
    key(a.piece) === key(b.piece)
  );
}

function badgeText(selection: Selection): string {
  const n = selection.path.length;
  if (selection.loopAt !== null) return 'SUPER LOOP!';
  const reward = boosterForChain(n);
  if (reward === 'yarn') return `×${n} SUPER YARN!`;
  return reward ? `×${n} ${reward.toUpperCase()}!` : `×${n}`;
}

const cellCentre = (board: Board, index: number): { x: number; y: number } => ({
  x: (index % board.cols) * 100 + 50,
  y: Math.floor(index / board.cols) * 100 + 50,
});

const strokeFor = (board: Board, path: readonly number[]): string => {
  const color = chainColor(board, path);
  return color === null ? RAINBOW[5] : TREATS[color].fill;
};

/** Effects of the turn being resolved: bursts, shock waves and score popups. */
function TurnEffects({ turn, board }: { turn: TurnResult; board: Board }) {
  const at = (index: number): CSSProperties => ({ transform: pieceTransform(index, board.cols) });
  const tail =
    turn.action.type === 'chain' ? turn.action.path[turn.action.path.length - 1] : turn.action.index;
  const { x, y } = cellCentre(board, tail);
  return (
    <>
      {turn.cleared.map(({ index, piece, wave }) => {
        const delay = { animationDelay: `${waveDelay(wave)}ms` };
        const color = piece.color === null ? '#ffd84f' : TREATS[piece.color].light;
        return (
          <div key={piece.id} className="piece" style={at(index)}>
            <div className="fx-burst" style={delay}>
              <BurstArt color={color} />
            </div>
            <div className="fx-pop" style={delay}>
              <PieceArt piece={piece} />
            </div>
          </div>
        );
      })}
      {[...turn.crateHits, ...turn.iceHits].map(({ index }, i) => (
        <div key={`hit-${i}`} className="piece" style={at(index)}>
          <div className="fx-burst fx-burst-small">
            <BurstArt color="#fffaf0" />
          </div>
        </div>
      ))}
      {turn.blasts.map((blast, i) => {
        const row = Math.floor(blast.index / board.cols);
        const col = blast.index % board.cols;
        const w = 100 / board.cols;
        const h = 100 / board.rows;
        const style: CSSProperties = { animationDelay: `${waveDelay(blast.wave)}ms` };
        if (blast.kind === 'lineH') Object.assign(style, { top: `${row * h}%`, height: `${h}%` });
        if (blast.kind === 'lineV') Object.assign(style, { left: `${col * w}%`, width: `${w}%` });
        if (blast.kind === 'bomb') {
          Object.assign(style, {
            left: `${(col - 1) * w}%`,
            top: `${(row - 1) * h}%`,
            width: `${3 * w}%`,
            height: `${3 * h}%`,
          });
        }
        return <div key={i} className={`fx-blast fx-${blast.kind}`} style={style} />;
      })}
      <div
        className="fx-score"
        style={{
          left: `${Math.min(86, Math.max(14, x / board.cols))}%`,
          top: `${Math.max(8, y / board.rows)}%`,
        }}
      >
        +{turn.scoreGain}
        {turn.critical && turn.villainDamage > 0 && <small>CRIT −{turn.villainDamage}</small>}
      </div>
    </>
  );
}

/** Larger treats would make swipes tiring on tablets and look clumsy on big monitors. */
const MAX_CELL = 114;

export function GameBoard({ view, disabled, hint, onAction, onSelection }: Props) {
  const { board } = view;
  const frameRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const tailRef = useRef<SVGPathElement>(null);
  const tailInkRef = useRef<SVGPathElement>(null);
  const [cell, setCell] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);

  /** Everything about the running gesture that must not wait for a React render. */
  const drag = useRef<{
    pointerId: number;
    selection: Selection;
    x: number;
    y: number;
    rect: DOMRect;
    moved: boolean;
  } | null>(null);

  // The board is as large as fits, in whole pixels so that the art stays crisp.
  useLayoutEffect(() => {
    const frame = frameRef.current!;
    const measure = (): void => {
      const size = Math.min(frame.clientWidth / board.cols, frame.clientHeight / board.rows);
      // Tolerate the sub-pixel rounding of the aspect ratio.
      setCell(Math.min(MAX_CELL, Math.max(24, Math.floor(size + 0.1))));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [board.cols, board.rows]);

  // Safari ignores `touch-action` for some edge gestures, so scrolling is blocked here as well.
  useEffect(() => {
    const el = boardRef.current!;
    const block = (e: TouchEvent): void => {
      if (e.cancelable) e.preventDefault();
    };
    el.addEventListener('touchstart', block, { passive: false });
    el.addEventListener('touchmove', block, { passive: false });
    return () => {
      el.removeEventListener('touchstart', block);
      el.removeEventListener('touchmove', block);
    };
  }, []);

  const select = useCallback(
    (next: Selection | null) => {
      setSelection(next);
      onSelection?.(next);
    },
    [onSelection],
  );

  // A gesture never outlives the moment the board becomes unplayable.
  useEffect(() => {
    if (disabled && drag.current) {
      drag.current = null;
      select(null);
    }
  }, [disabled, select]);

  /** Stretches the free end of the connector towards the finger, like a rubber band. */
  const drawTail = (): void => {
    const d = drag.current;
    let path = '';
    if (d && d.selection.loopAt === null) {
      const from = cellCentre(board, d.selection.path[d.selection.path.length - 1]);
      const scale = 100 / (d.rect.width / board.cols);
      let dx = d.x * scale - from.x;
      let dy = d.y * scale - from.y;
      const length = Math.hypot(dx, dy);
      if (length > 28) {
        const reach = Math.min(length, 45 + 18 * Math.log2(length / 28)) / length;
        dx *= reach;
        dy *= reach;
        const bend = Math.sin(performance.now() / 90) * 5;
        const mx = from.x + dx / 2 - (dy / length) * bend;
        const my = from.y + dy / 2 + (dx / length) * bend;
        path = `M${from.x} ${from.y} Q${mx} ${my} ${from.x + dx} ${from.y + dy}`;
      }
    }
    tailRef.current?.setAttribute('d', path);
    tailInkRef.current?.setAttribute('d', path);
  };

  /** Cell whose hit circle contains the point (in board pixels), or -1. */
  const cellAt = (x: number, y: number, rect: DOMRect, radius: number): number => {
    const size = rect.width / board.cols;
    const col = Math.floor(x / size);
    const row = Math.floor(y / size);
    if (row < 0 || col < 0 || row >= board.rows || col >= board.cols) return -1;
    const distance = Math.hypot(x - (col + 0.5) * size, y - (row + 0.5) * size);
    return distance <= radius * size ? row * board.cols + col : -1;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (disabled || drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const rect = boardRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    // The first touch may land anywhere in a cell, corners included.
    const index = cellAt(x, y, rect, 1);
    const start = index < 0 ? null : startSelection(board, index);
    if (!start) return;
    try {
      boardRef.current!.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone; pointerup or pointercancel will still clean up.
    }
    drag.current = { pointerId: e.pointerId, selection: start, x, y, rect, moved: false };
    sound.chain(1);
    select(start);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const x = e.clientX - d.rect.left;
    const y = e.clientY - d.rect.top;
    // Fast swipes skip pixels: walk the whole segment so no treat on the way is missed.
    const steps = Math.max(1, Math.ceil(Math.hypot(x - d.x, y - d.y) / (cell * 0.18)));
    let next = d.selection;
    for (let i = 1; i <= steps; i++) {
      const px = d.x + ((x - d.x) * i) / steps;
      const py = d.y + ((y - d.y) * i) / steps;
      const index = cellAt(px, py, d.rect, HIT_RADIUS);
      if (index < 0) continue;
      if (index !== d.selection.path[0]) d.moved = true;
      const before = next;
      next = advanceSelection(board, next, index);
      if (next === before) continue;
      if (next.loopAt !== null) sound.loop();
      else if (next.path.length > before.path.length) sound.chain(next.path.length);
      else sound.backtrack(next.path.length);
    }
    d.x = x;
    d.y = y;
    if (next !== d.selection) {
      d.selection = next;
      select(next);
    }
    drawTail();
  };

  const finish = (e: ReactPointerEvent<HTMLDivElement>, commit: boolean): void => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    drag.current = null;
    drawTail();
    select(null);
    if (!commit) return;
    const { path, loopAt } = d.selection;
    if (path.length >= MIN_CHAIN) onAction({ type: 'chain', path, loopAt });
    else if (path.length === 1 && !d.moved && treatAt(board, path[0])?.booster) {
      onAction({ type: 'activate', index: path[0] });
    }
  };

  const looped = selection !== null && selection.loopAt !== null;
  const looks = useMemo(() => {
    const map = new Map<number, string>();
    if (!selection) return map;
    if (looped) {
      const color = chainColor(board, selection.path);
      if (color !== null) treatsOfColor(board, color).forEach((i) => map.set(i, 'is-loop'));
    }
    selection.path.forEach((i) => map.set(i, looped ? 'is-selected is-loop' : 'is-selected'));
    return map;
  }, [board, selection, looped]);

  // Stable order keeps React from moving DOM nodes, which would interrupt transitions.
  const pieces = useMemo(
    () =>
      board.cells
        .flatMap((c, index) => (c.piece ? [{ piece: c.piece, index }] : []))
        .sort((a, b) => a.piece.id - b.piece.id),
    [board],
  );

  const width = cell * board.cols;
  const height = cell * board.rows;
  let connector: string | null = null;
  let badge: { x: number; y: number } | null = null;
  if (selection) {
    const points = selection.path.map((i) => cellCentre(board, i));
    connector = 'M' + points.map((p) => `${p.x} ${p.y}`).join(' L');
    if (selection.loopAt !== null) {
      const p = cellCentre(board, selection.loopAt);
      connector += ` L${p.x} ${p.y}`;
    }
    const tip =
      selection.loopAt === null
        ? points[points.length - 1]
        : cellCentre(board, selection.loopAt);
    badge = { x: tip.x / board.cols, y: tip.y / board.rows };
  }
  const color = selection ? strokeFor(board, selection.path) : undefined;

  return (
    <div
      className="board-frame"
      ref={frameRef}
      style={{
        aspectRatio: `${board.cols} / ${board.rows}`,
        maxWidth: board.cols * MAX_CELL,
      }}
    >
      <div
        ref={boardRef}
        className={`board ${selection ? 'is-dragging' : ''} ${looped ? 'is-looping' : ''}`}
        style={{ width, height, '--cell': `${cell}px` } as CSSProperties}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finish(e, true)}
        onPointerCancel={(e) => finish(e, false)}
        onLostPointerCapture={(e) => finish(e, false)}
        onContextMenu={(e) => e.preventDefault()}
        role="application"
        aria-label="Game board: drag across three or more matching treats"
      >
        <div className="cells">
          {board.cells.map((c, i) => {
            const row = Math.floor(i / board.cols);
            const open = (r: number, k: number): boolean =>
              r >= 0 &&
              k >= 0 &&
              r < board.rows &&
              k < board.cols &&
              !board.cells[r * board.cols + k].blocked;
            const col = i % board.cols;
            const corner = (dr: number, dc: number): string =>
              open(row + dr, col) || open(row, col + dc) ? '0' : 'calc(var(--cell) * .34)';
            return (
              <div
                key={i}
                className={
                  c.blocked ? 'cell cell-blocked' : `cell ${(row + col) % 2 ? 'cell-odd' : ''}`
                }
                style={
                  c.blocked
                    ? undefined
                    : {
                        borderRadius: `${corner(-1, -1)} ${corner(-1, 1)} ${corner(1, 1)} ${corner(1, -1)}`,
                      }
                }
              />
            );
          })}
        </div>

        {selection && connector && (
          <svg
            className="connector"
            viewBox={`0 0 ${board.cols * 100} ${board.rows * 100}`}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path ref={tailInkRef} stroke={INK} strokeWidth="30" />
            <path d={connector} stroke={INK} strokeWidth="42" />
            <path ref={tailRef} stroke={color} strokeWidth="18" />
            <path className="connector-line" d={connector} stroke={color} strokeWidth="29" />
            <path className="connector-shine" d={connector} stroke="#fffaf0" strokeWidth="6" />
          </svg>
        )}

        <div className="pieces">
          {pieces.map(({ piece, index }) => (
            <PieceView
              key={piece.id}
              piece={piece}
              index={index}
              cols={board.cols}
              entrance={view.entrances.get(piece.id)}
              look={[
                looks.get(index) ?? '',
                hint?.includes(index) ? 'is-hint' : '',
                view.pranked.includes(index) ? 'is-pranked' : '',
              ]
                .join(' ')
                .trim()}
              hintOrder={hint ? hint.indexOf(index) : -1}
            />
          ))}
          {board.cells.map(
            (c, i) =>
              c.ice > 0 && (
                <div key={`ice-${i}`} className="piece ice" style={{ transform: pieceTransform(i, board.cols) }}>
                  <IceArt layers={c.ice} />
                </div>
              ),
          )}
        </div>

        <div className="effects">
          {view.turn && <TurnEffects key={view.turn.state.movesUsed} turn={view.turn} board={board} />}
          {selection && badge && (selection.path.length >= MIN_CHAIN || looped) && (
            <div
              key={badgeText(selection)}
              className={`chain-badge ${looped ? 'badge-loop' : ''}`}
              style={{
                left: `${Math.min(looped ? 72 : 80, Math.max(looped ? 28 : 20, badge.x))}%`,
                top: `calc(${badge.y}% - var(--cell) * 1.15)`,
              }}
            >
              {badgeText(selection)}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
