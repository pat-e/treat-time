import { useState } from 'react';
import type { ProfileSummary } from '../../server/saveSchema';
import { Star } from '../components/art';
import { CatMascot } from '../components/CatMascot';
import { PlayerForm, messageOf } from '../components/PlayerForm';
import { Button, Modal } from '../components/ui';
import { api, type ClientSession } from '../state/api';

interface Props {
  profiles: ProfileSummary[];
  offline: boolean;
  onSession: (session: ClientSession) => void;
  onRetry: () => void;
}

/** First screen on a device the server does not know yet. */
export function PlayerScreen({ profiles, offline, onSession, onRetry }: Props) {
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (profileId: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onSession(await api.selectProfile({ profileId }));
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  const form = (
    <PlayerForm
      players={profiles}
      submitLabel="Start playing"
      onSubmit={async (input) => onSession(await api.selectProfile(input))}
    />
  );

  if (offline && profiles.length === 0) {
    return (
      <main className="screen players">
        <div className="card">
          <div className="modal-cat">
            <CatMascot coat="tuxedo" mood="sad" />
          </div>
          <h1>The treat jar is closed</h1>
          <p>The Treat Time server is not answering. Is it switched on and in the same network?</p>
          <Button tone="primary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </main>
    );
  }

  if (profiles.length === 0) {
    return (
      <main className="screen players">
        <div className="card">
          <div className="modal-cat">
            <CatMascot coat="tuxedo" mood="happy" />
          </div>
          <h1>Welcome to Treat Time!</h1>
          <p>Tell us who is playing and pick a cat to keep you company.</p>
          {form}
        </div>
      </main>
    );
  }

  return (
    <main className="screen players">
      <div className="card">
        <div className="modal-cat">
          <CatMascot coat="tuxedo" mood="happy" />
        </div>
        <h1>Who’s playing?</h1>
        <p>Tap your name to continue where you left off.</p>
        {error && <p className="error">{error}</p>}
        <ul className="player-list">
          {profiles.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                className="btn player"
                disabled={busy}
                onClick={() => void pick(p.id)}
              >
                <span className="avatar">
                  <CatMascot coat={p.coat} portrait />
                </span>
                <span className="player-text">
                  <b>{p.name}</b>
                  <small>with {p.catName}</small>
                </span>
                <span className="player-stats">
                  <span>Level {p.highestLevel}</span>
                  <span>
                    <Star filled /> {p.totalStars}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <Button tone="mint" onClick={() => setCreating(true)}>
          + New Player
        </Button>
      </div>
      {creating && (
        <Modal title="New player" onClose={() => setCreating(false)}>
          {form}
        </Modal>
      )}
    </main>
  );
}
