import { useState } from 'react';
import type { ProfileSummary } from '../../server/saveSchema';
import { CatMascot } from '../components/CatMascot';
import { PlayerForm, messageOf } from '../components/PlayerForm';
import { Button, Modal, Switch } from '../components/ui';
import { api } from '../state/api';
import { edgeMarginEnabled, setEdgeMargin } from '../state/edgeMargin';
import { isStandalone } from '../state/platform';
import type { SyncStatus } from '../state/saveSync';
import { readServerUrl } from '../state/storage';
import { HomeServer } from './HomeServer';

interface Props {
  profile: ProfileSummary;
  muted: boolean;
  status: SyncStatus;
  onToggleMute: () => void;
  onProfile: (profile: ProfileSummary) => void;
  onSwitch: () => Promise<void>;
  onReset: () => Promise<void>;
  /** The mobile app was connected to a home server, or disconnected from it. */
  onServerChange: () => void;
  onClose: () => void;
}

export function SettingsModal(props: Props) {
  const { profile, muted, status, onToggleMute, onProfile, onSwitch, onReset } = props;
  const { onServerChange, onClose } = props;
  const [page, setPage] = useState<'main' | 'reset' | 'confirm'>('main');
  const [edgeMargin, setMargin] = useState(edgeMarginEnabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attempt = async (work: () => Promise<void>, done?: () => void): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await work();
      done?.();
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };
  const back = (): void => {
    setError(null);
    setPage('main');
  };

  if (page === 'reset') {
    return (
      <Modal key="reset" title="Reset your progress?" onClose={back}>
        <p>
          This clears, on {isStandalone() && !readServerUrl() ? 'this device' : 'all your devices'}:
        </p>
        <ul className="plain-list">
          <li>every campaign level and star</li>
          <li>your Zen and Score Attack records</li>
          <li>the saved Zen board</li>
        </ul>
        <p>
          You keep your name and {profile.catName}. You will be asked once more before anything
          happens.
        </p>
        <Button tone="mint" onClick={back}>
          Keep my progress
        </Button>
        <Button onClick={() => setPage('confirm')}>Continue…</Button>
      </Modal>
    );
  }

  if (page === 'confirm') {
    return (
      <Modal key="confirm" title="Are you sure?" onClose={back}>
        <div className="modal-cat">
          <CatMascot coat={profile.coat} mood="worried" />
        </div>
        <p>
          All levels, stars and records of <b>{profile.name}</b> will be gone for good.
        </p>
        {error && <p className="error">{error}</p>}
        {/* Swapped on purpose: a hurried double tap on "Continue" lands on the safe button. */}
        <Button tone="danger" disabled={busy} onClick={() => void attempt(onReset, onClose)}>
          Yes, Reset All Progress
        </Button>
        <Button tone="mint" onClick={back}>
          Keep my progress
        </Button>
      </Modal>
    );
  }

  return (
    <Modal title="Settings" onClose={onClose} className="settings">
      <section>
        <Switch on={!muted} onClick={onToggleMute}>
          Sound
        </Switch>
      </section>
      <section>
        <h3>You and your cat</h3>
        <PlayerForm
          initial={profile}
          submitLabel="Save changes"
          onSubmit={async (input) => {
            onProfile(await api.updateProfile(profile.id, input));
            onClose();
          }}
        />
      </section>
      <section>
        <h3>This device</h3>
        <div>
          <Switch
            on={edgeMargin}
            onClick={() => {
              setEdgeMargin(!edgeMargin);
              setMargin(!edgeMargin);
            }}
          >
            Edge-swipe safety margin
          </Switch>
          <p className="hint-text">
            Adds extra space on the left and right of the board so Android’s edge Back gesture
            doesn’t trigger mid-swipe.
          </p>
        </div>
        <Button tone="sky" disabled={busy} onClick={() => void attempt(onSwitch)}>
          Switch Player
        </Button>
        {error && <p className="error">{error}</p>}
      </section>
      {isStandalone() && <HomeServer status={status} onChange={onServerChange} />}
      <section className="danger-zone">
        <h3>Danger Zone</h3>
        <p className="hint-text">Start the whole game from the beginning.</p>
        <Button tone="danger" onClick={() => setPage('reset')}>
          Reset My Progress
        </Button>
      </section>
    </Modal>
  );
}
