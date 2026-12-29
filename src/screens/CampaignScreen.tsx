import { useEffect, useMemo, useState } from 'react';
import { MAX_LEVEL, type ProfileSummary, type SaveData } from '../../server/saveSchema';
import { sound } from '../audio/sound';
import { CatMascot } from '../components/CatMascot';
import { GameStage } from '../components/GameStage';
import { Button, Modal, ObjectiveChip, Stars } from '../components/ui';
import { VILLAINS } from '../components/villains';
import { LEFTOVER_MOVE_BONUS, createCampaignGame } from '../engine/game';
import { chapterOf, getChapter, getLevel, starsForScore } from '../engine/levels';
import type { GameState, TurnResult } from '../engine/types';
import { useGamePlay } from '../state/useGamePlay';

interface Props {
  profile: ProfileSummary;
  save: SaveData;
  level: number;
  onWin: (level: number, stars: 1 | 2 | 3, score: number) => void;
  onNext: () => void;
  onMap: () => void;
  onToggleMute: () => void;
}

const newAttempt = (): number => Math.floor(Math.random() * 0x7fffffff);

const COMFORT = [
  'So close! One more try?',
  'Even cats miss a jump sometimes.',
  'I believe in you. And in treats.',
];

export function CampaignScreen({ profile, save, level, onWin, onNext, onMap, onToggleMute }: Props) {
  const def = useMemo(() => getLevel(level), [level]);
  const [ended, setEnded] = useState<GameState | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [previousBest] = useState(save.progress.levels[level]?.score ?? 0);

  const game = useGamePlay(() => createCampaignGame(def, newAttempt()), {
    // Saved as soon as the level is decided, not when the celebration is over.
    onTurn: ({ state }: TurnResult) => {
      if (state.status === 'won') onWin(level, starsForScore(def, state.score), state.score);
    },
    onEnd: (state) => {
      setEnded(state);
      if (state.status === 'won') sound.victory();
      else sound.outOfMoves();
    },
  });
  const { state } = game;
  const retry = (): void => {
    setEnded(null);
    setConfirming(false);
    game.restart(createCampaignGame(def, newAttempt()));
  };

  // Generated levels take a moment to balance, so the next one is prepared while playing.
  useEffect(() => {
    if (level >= MAX_LEVEL) return;
    const timer = setTimeout(() => getLevel(level + 1), 1500);
    return () => clearTimeout(timer);
  }, [level]);

  const boss = state.objectives.find((o) => o.type === 'villain');
  const goals = state.objectives.filter((o) => o.type !== 'villain');
  const { theme } = getChapter(chapterOf(level));
  const movesLeft = state.movesLeft ?? 0;

  return (
    <main className={`screen game theme-${theme}`}>
      <GameStage
        profile={profile}
        title={`${level}. ${def.name}`}
        {...game}
        muted={save.settings.muted}
        onToggleMute={onToggleMute}
        onBack={onMap}
        onRestart={() => (state.movesUsed > 0 ? setConfirming(true) : retry())}
        greeting={
          boss
            ? { who: 'villain', text: VILLAINS[boss.villain!].intro }
            : { who: 'cat', text: def.tip ?? 'Let’s fill that bowl!' }
        }
        panel={
          <>
            <div className={`moves ${movesLeft <= 3 ? 'moves-low' : ''}`}>
              <b key={movesLeft}>{movesLeft}</b>
              <small>moves</small>
            </div>
            <div className="goals">
              {boss && (
                <div className="boss-bar">
                  <span>
                    {VILLAINS[boss.villain!].name}
                    <b>
                      {boss.target - boss.progress}/{boss.target}
                    </b>
                  </span>
                  <div className="bar">
                    <i style={{ width: `${100 - (boss.progress / boss.target) * 100}%` }} />
                  </div>
                </div>
              )}
              {goals.map((o, i) => (
                <ObjectiveChip key={i} objective={o} />
              ))}
            </div>
          </>
        }
      />

      {confirming && !ended && (
        <Modal title="Start over?" onClose={() => setConfirming(false)}>
          <p>The level starts again from the first move.</p>
          <div className="btn-row">
            <Button onClick={() => setConfirming(false)}>Keep playing</Button>
            <Button tone="primary" onClick={retry}>
              Restart
            </Button>
          </div>
        </Modal>
      )}
      {ended?.status === 'won' && (
        <Victory
          profile={profile}
          game={ended}
          level={level}
          stars={starsForScore(def, ended.score)}
          thresholds={def.stars}
          previousBest={previousBest}
          onNext={level < MAX_LEVEL ? onNext : undefined}
          onMap={onMap}
          onRetry={retry}
        />
      )}
      {ended?.status === 'lost' && (
        <Modal title="Out of moves!">
          <div className="modal-cat">
            <CatMascot coat={profile.coat} mood="sad" />
          </div>
          <p>{COMFORT[ended.score % COMFORT.length]}</p>
          <div className="goals goals-left">
            {ended.objectives.map((o, i) => (
              <ObjectiveChip key={i} objective={o} />
            ))}
          </div>
          <p className="hint-text">Retries are always free. No lives, no waiting.</p>
          <div className="btn-row">
            <Button onClick={onMap}>Map</Button>
            <Button tone="primary" onClick={retry}>
              Try again
            </Button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function Victory({
  profile,
  game,
  level,
  stars,
  thresholds,
  previousBest,
  onNext,
  onMap,
  onRetry,
}: {
  profile: ProfileSummary;
  game: GameState;
  level: number;
  stars: 1 | 2 | 3;
  thresholds: [number, number, number];
  previousBest: number;
  onNext?: () => void;
  onMap: () => void;
  onRetry: () => void;
}) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= stars) return;
    const timer = setTimeout(() => {
      sound.star(shown);
      setShown(shown + 1);
    }, 420);
    return () => clearTimeout(timer);
  }, [shown, stars]);

  const boss = game.objectives.find((o) => o.type === 'villain');
  const bonus = (game.movesLeft ?? 0) * LEFTOVER_MOVE_BONUS;
  const nextStar = stars === 3 ? null : thresholds[stars];
  return (
    <Modal title={boss ? 'Villain defeated!' : 'Treat time!'} className="victory">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 18 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <Stars count={shown} className="stars-big" />
      <div className="modal-cat cat-dance">
        <CatMascot coat={profile.coat} mood="victory" />
      </div>
      {boss && <p className="quote">“{VILLAINS[boss.villain!].defeat}”</p>}
      <dl className="breakdown">
        <dt>Treats munched</dt>
        <dd>{(game.score - bonus).toLocaleString()}</dd>
        <dt>{game.movesLeft} moves to spare</dt>
        <dd>+{bonus.toLocaleString()}</dd>
        <dt className="total">Level {level} score</dt>
        <dd className="total">{game.score.toLocaleString()}</dd>
      </dl>
      {game.score > previousBest && previousBest > 0 && <p className="new-best">New best score!</p>}
      {nextStar && (
        <p className="hint-text">
          {stars + 1} stars from {nextStar.toLocaleString()} points
        </p>
      )}
      <div className="btn-row">
        <Button onClick={onMap}>Map</Button>
        <Button onClick={onRetry}>Again</Button>
        {onNext && (
          <Button tone="primary" onClick={onNext}>
            Next level
          </Button>
        )}
      </div>
    </Modal>
  );
}
