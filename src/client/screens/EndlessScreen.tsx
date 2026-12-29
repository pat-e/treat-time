import { useState } from 'react';
import type { ProfileSummary, SaveData, ZenSnapshot } from '../../server/saveSchema';
import { sound } from '../audio/sound';
import { CatMascot } from '../components/CatMascot';
import { GameStage } from '../components/GameStage';
import { Button, Modal } from '../components/ui';
import { createEndlessGame, zenThreshold } from '../engine/game';
import type { GameState, TurnResult } from '../engine/types';
import { useGamePlay } from '../state/useGamePlay';

interface Props {
  profile: ProfileSummary;
  save: SaveData;
  mode: 'zen' | 'score';
  updateSave: (change: (save: SaveData) => SaveData) => void;
  onBack: () => void;
  onToggleMute: () => void;
}

const newGame = (mode: 'zen' | 'score'): GameState =>
  createEndlessGame(mode, Math.floor(Math.random() * 0xffffffff));

/** Adds one endless turn to the records and, in Zen, stores the board itself. */
export function recordEndlessTurn(save: SaveData, turn: TurnResult): SaveData {
  const { state } = turn;
  const { endless } = save;
  const zen = state.mode === 'zen';
  return {
    ...save,
    endless: {
      zenBestScore: zen ? Math.max(endless.zenBestScore, state.score) : endless.zenBestScore,
      zenBestLevel: zen ? Math.max(endless.zenBestLevel, state.zenLevel) : endless.zenBestLevel,
      scoreAttackBest: zen
        ? endless.scoreAttackBest
        : Math.max(endless.scoreAttackBest, state.score),
      longestChain: Math.max(endless.longestChain, turn.chainLength),
      totalLoops: endless.totalLoops + (turn.loop ? 1 : 0),
    },
    ...(zen && {
      zen: state as unknown as ZenSnapshot,
      zenUpdatedAt: Math.max(Date.now(), save.zenUpdatedAt + 1),
    }),
  };
}

export function EndlessScreen({ profile, save, mode, updateSave, onBack, onToggleMute }: Props) {
  const zen = mode === 'zen';
  const [ended, setEnded] = useState<GameState | null>(null);
  const [confirming, setConfirming] = useState(false);
  // The record to beat is the one from before this run started.
  const [best, setBest] = useState(save.endless.scoreAttackBest);
  const [resumed] = useState(zen && save.zen !== null);

  const game = useGamePlay(
    // Saves are validated on load (parseZen), so the snapshot is known to be a real game state.
    () => (zen && save.zen ? (save.zen as unknown as GameState) : newGame(mode)),
    {
      onTurn: (turn) => updateSave((s) => recordEndlessTurn(s, turn)),
      onEnd: (state) => {
        setEnded(state);
        if (state.score > best) sound.victory();
        else sound.outOfMoves();
      },
    },
  );
  const { state } = game;

  const restart = (): void => {
    setEnded(null);
    setConfirming(false);
    setBest(save.endless.scoreAttackBest);
    game.restart(newGame(mode));
    if (zen) {
      updateSave((s) => ({ ...s, zen: null, zenUpdatedAt: Math.max(Date.now(), s.zenUpdatedAt + 1) }));
    }
  };

  const movesLeft = state.movesLeft ?? 0;
  const zenFrom = state.zenLevel > 1 ? zenThreshold(state.zenLevel - 1) : 0;
  const zenTo = zenThreshold(state.zenLevel);
  const record = ended !== null && ended.score > best;

  return (
    <main className={`screen game ${zen ? 'theme-2' : 'theme-1'}`}>
      <GameStage
        profile={profile}
        title={zen ? 'Zen' : 'Score Attack'}
        {...game}
        muted={save.settings.muted}
        onToggleMute={onToggleMute}
        onBack={onBack}
        onRestart={() => (state.movesUsed > 0 ? setConfirming(true) : restart())}
        greeting={{
          who: 'cat',
          text: zen
            ? resumed
              ? 'Right where we left off. Purr…'
              : 'No rush. Just treats.'
            : 'Fill the Treat Fever meter for extra moves!',
        }}
        panel={
          zen ? (
            <>
              <div className="moves">
                <b key={state.zenLevel}>{state.zenLevel}</b>
                <small>level</small>
              </div>
              <div className="goals">
                <div className="boss-bar meter">
                  <span>
                    Next milestone
                    <b>{(zenTo - state.score).toLocaleString()} to go</b>
                  </span>
                  <div className="bar bar-zen">
                    <i style={{ width: `${((state.score - zenFrom) / (zenTo - zenFrom)) * 100}%` }} />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className={`moves ${movesLeft <= 3 ? 'moves-low' : ''}`}>
                <b key={movesLeft}>{movesLeft}</b>
                <small>moves</small>
              </div>
              <div className="goals">
                <div className="boss-bar meter">
                  <span>
                    Treat Fever
                    <b>best {best.toLocaleString()}</b>
                  </span>
                  <div className="bar bar-fever">
                    <i style={{ width: `${(state.fever!.value / state.fever!.max) * 100}%` }} />
                  </div>
                </div>
              </div>
            </>
          )
        }
      />

      {confirming && (
        <Modal title="Start over?" onClose={() => setConfirming(false)}>
          <p>Your current board will be replaced. Records are kept.</p>
          <div className="btn-row">
            <Button onClick={() => setConfirming(false)}>Keep playing</Button>
            <Button tone="primary" onClick={restart}>
              New board
            </Button>
          </div>
        </Modal>
      )}
      {ended && (
        <Modal title={record ? 'New record!' : 'Time for a nap!'} className="victory">
          <div className={`modal-cat ${record ? 'cat-dance' : ''}`}>
            <CatMascot coat={profile.coat} mood={record ? 'victory' : 'happy'} />
          </div>
          <dl className="breakdown">
            <dt className="total">Score</dt>
            <dd className="total">{ended.score.toLocaleString()}</dd>
            <dt>Best before</dt>
            <dd>{best.toLocaleString()}</dd>
            <dt>Longest chain</dt>
            <dd>{ended.longestChain}</dd>
            <dt>Super Loops</dt>
            <dd>{ended.loops}</dd>
            <dt>Treat Fevers</dt>
            <dd>{ended.fever?.fills ?? 0}</dd>
          </dl>
          <div className="btn-row">
            <Button onClick={onBack}>Home</Button>
            <Button tone="primary" onClick={restart}>
              Play again
            </Button>
          </div>
        </Modal>
      )}
    </main>
  );
}
