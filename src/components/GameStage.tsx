import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ProfileSummary } from '../../server/saveSchema';
import { sound } from '../audio/sound';
import { findAvailableMove } from '../engine/board';
import type { Action, GameState, Selection, TurnResult } from '../engine/types';
import type { BoardView, Phase } from '../state/useGamePlay';
import { CatMascot, type CatMood } from './CatMascot';
import { GameBoard } from './GameBoard';
import { HowToPlay } from './HowToPlay';
import { Icon } from './art';
import { IconButton, SpeechBubble } from './ui';
import { VILLAINS, VillainArt } from './villains';

const LOW_MOVES = 3;

const pick = <T,>(items: readonly T[], seed: number): T => items[seed % items.length];

const PRAISE = {
  loop: ['Loop-tastic!', 'Round and round!', 'All of them! Nom!'],
  huge: ['Meow-nificent!', 'Is this heaven?!', 'What a feast!'],
  big: ['Purrfect!', 'Nom nom nom!', 'Ooh, crunchy!'],
};

interface Speech {
  who: 'cat' | 'villain';
  text: string;
}

function speechForTurn(turn: TurnResult): Speech | null {
  const { state } = turn;
  const n = state.movesUsed;
  if (turn.feverMoves > 0) return { who: 'cat', text: `TREAT FEVER! +${turn.feverMoves} moves!` };
  if (turn.zenLevelUp) return { who: 'cat', text: `Level ${state.zenLevel}! Have a Paw Bomb.` };
  if (turn.collectedDrops.length > 0) return { who: 'cat', text: 'Got it! Slurp!' };
  if (turn.critical && state.villain && turn.villainDamage >= 12) {
    return { who: 'villain', text: pick(VILLAINS[state.villain.id].hurt, n) };
  }
  if (turn.loop) return { who: 'cat', text: pick(PRAISE.loop, n) };
  if (turn.chainLength >= 10) return { who: 'cat', text: pick(PRAISE.huge, n) };
  if (turn.chainLength >= 6) return { who: 'cat', text: pick(PRAISE.big, n) };
  if (state.status === 'playing' && state.movesLeft === LOW_MOVES) {
    return { who: 'cat', text: `Only ${LOW_MOVES} moves left!` };
  }
  return null;
}

interface Props {
  profile: ProfileSummary;
  title: string;
  state: GameState;
  view: BoardView;
  phase: Phase;
  lastTurn: TurnResult | null;
  canPlay: boolean;
  play: (action: Action) => void;
  /** What the cat (or villain) says when the game opens. */
  greeting: Speech;
  muted: boolean;
  onToggleMute: () => void;
  onBack: () => void;
  onRestart: () => void;
  /** Goals, meters and counters above the cat. */
  panel: ReactNode;
}

export function GameStage({
  profile,
  title,
  state,
  view,
  phase,
  lastTurn,
  canPlay,
  play,
  greeting,
  muted,
  onToggleMute,
  onBack,
  onRestart,
  panel,
}: Props) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [hint, setHint] = useState<number[] | null>(null);
  const [speech, setSpeech] = useState<Speech | null>(greeting);
  const [glow, setGlow] = useState(false);
  const [guide, setGuide] = useState(false);
  const { villain } = state;

  // Speech and moods react to turns, then fade by themselves.
  const opening = useRef(greeting);
  useEffect(() => {
    opening.current = greeting;
  });
  useEffect(() => {
    const next = lastTurn ? speechForTurn(lastTurn) : opening.current;
    setSpeech(next);
    setGlow(lastTurn !== null && (lastTurn.loop || lastTurn.cleared.length >= 5));
    const timers = [
      setTimeout(() => setGlow(false), 1300),
      setTimeout(() => setSpeech((s) => (s === next ? null : s)), lastTurn ? 2200 : 6500),
    ];
    return () => timers.forEach(clearTimeout);
  }, [lastTurn]);
  useEffect(() => {
    const prank = lastTurn?.prank;
    if (phase !== 'prank' || !prank) return;
    const lines = VILLAINS[prank.villain][prank.kind];
    const next: Speech = { who: 'villain', text: pick(lines, lastTurn.state.movesUsed) };
    setSpeech(next);
    const timer = setTimeout(() => setSpeech((s) => (s === next ? null : s)), 2600);
    return () => clearTimeout(timer);
  }, [phase, lastTurn]);

  // Hints disappear once the board changes, and after a while on their own.
  useEffect(() => setHint(null), [view.board]);
  useEffect(() => {
    if (!hint) return;
    const timer = setTimeout(() => setHint(null), 3500);
    return () => clearTimeout(timer);
  }, [hint]);

  const showHint = (): void => {
    const move = findAvailableMove(state.board);
    if (!move) return;
    sound.tap();
    setHint(move.type === 'chain' ? move.path : [move.index]);
  };

  const bossGoal = state.objectives.find((o) => o.type === 'villain');
  const hurt = phase === 'clearing' && (lastTurn?.villainDamage ?? 0) > 0;
  const mood = useMemo((): CatMood => {
    if (state.status === 'won') return 'victory';
    if (state.status === 'lost') return 'sad';
    if (selection && selection.loopAt !== null) return 'loop';
    if (selection && selection.path.length >= 3) return 'excited';
    if (glow) return 'happy';
    if (state.movesLeft !== null && state.movesLeft <= LOW_MOVES) return 'worried';
    if (villain) return 'boss';
    return 'idle';
  }, [state.status, state.movesLeft, selection, glow, villain]);

  return (
    <>
      <header className="topbar">
        <IconButton icon="back" label="Leave game" onClick={onBack} />
        <h1 className="game-title">{title}</h1>
        <IconButton icon={muted ? 'muted' : 'sound'} label={muted ? 'Turn sound on' : 'Mute'} onClick={onToggleMute} />
        <IconButton icon="help" label="How to play" onClick={() => setGuide(true)} />
      </header>

      <section className="panel">{panel}</section>

      <section className={`stage ${bossGoal ? 'stage-boss' : ''}`}>
        <div className="stage-cat">
          <CatMascot coat={profile.coat} mood={mood} />
        </div>
        <div className="stage-talk" aria-live="polite">
          {speech && (
            <SpeechBubble key={speech.text} side={speech.who === 'cat' ? 'left' : 'right'}>
              {speech.text}
            </SpeechBubble>
          )}
          {phase === 'shuffling' && <SpeechBubble>Shuffle time!</SpeechBubble>}
        </div>
        {villain && bossGoal && (
          <div className="stage-villain">
            <div className={`villain ${hurt ? 'villain-hurt' : ''} ${phase === 'prank' ? 'villain-prank' : ''}`}>
              <VillainArt id={villain.id} hurt={hurt || state.status === 'won'} />
            </div>
          </div>
        )}
      </section>

      <GameBoard
        view={view}
        disabled={!canPlay || guide}
        hint={hint}
        onAction={play}
        onSelection={(next) => {
          setSelection(next);
          if (next) setHint(null);
        }}
      />

      <footer className="toolbar">
        <button type="button" className="tool" onClick={showHint} disabled={!canPlay}>
          <Icon name="bulb" /> Hint
        </button>
        <span className="score" aria-label={`Score ${state.score}`}>
          <small>Score</small>
          <b>{state.score.toLocaleString()}</b>
        </span>
        <button
          type="button"
          className="tool"
          onClick={() => {
            sound.tap();
            onRestart();
          }}
        >
          <Icon name="retry" /> Restart
        </button>
      </footer>
      {guide && <HowToPlay onClose={() => setGuide(false)} />}
    </>
  );
}
