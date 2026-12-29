import { useState } from 'react';
import {
  COATS,
  DEFAULT_CAT_NAME,
  MAX_NAME_LENGTH,
  type Coat,
  type ProfileInput,
  type ProfileSummary,
} from '../../server/saveSchema';
import { Star } from '../components/art';
import { COAT_STYLES, CatMascot } from '../components/CatMascot';
import { Button, IconButton, Modal } from '../components/ui';
import { api } from '../state/api';

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong.';

function ProfileForm({
  profile,
  onClose,
  onSaved,
  onDeleted,
}: {
  profile: ProfileSummary | null;
  onClose?: () => void;
  onSaved: (profile: ProfileSummary, isNew: boolean) => void;
  onDeleted: (id: string) => void;
}) {
  const [name, setName] = useState(profile?.name ?? '');
  const [catName, setCatName] = useState(profile?.catName ?? DEFAULT_CAT_NAME);
  const [coat, setCoat] = useState<Coat>(profile?.coat ?? 'tuxedo');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attempt = async (work: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };

  const save = (): void => {
    if (busy || !name.trim()) return;
    const input: ProfileInput = {
      name: name.trim(),
      catName: catName.trim() || DEFAULT_CAT_NAME,
      coat,
    };
    void attempt(async () => {
      const saved = profile
        ? await api.updateProfile(profile.id, input)
        : await api.createProfile(input);
      onSaved(saved, !profile);
    });
  };

  if (profile && confirming) {
    return (
      <Modal title="Delete profile?" onClose={() => setConfirming(false)}>
        <div className="modal-cat">
          <CatMascot coat={profile.coat} mood="sad" />
        </div>
        <p>
          All levels, stars and records of <b>{profile.name}</b> will be gone for good.
        </p>
        {error && <p className="error">{error}</p>}
        <div className="btn-row">
          <Button onClick={() => setConfirming(false)}>Keep it</Button>
          <Button
            tone="danger"
            disabled={busy}
            onClick={() =>
              void attempt(async () => {
                await api.deleteProfile(profile.id);
                onDeleted(profile.id);
              })
            }
          >
            Delete
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={profile ? 'Edit profile' : 'New player'} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="modal-cat">
          <CatMascot coat={coat} mood="happy" />
        </div>
        <label className="field">
          Your name
          <input
            value={name}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="field">
          Your cat’s name
          <input
            value={catName}
            maxLength={MAX_NAME_LENGTH}
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => setCatName(e.target.value)}
          />
        </label>
        <div className="coats" role="radiogroup" aria-label="Cat coat">
          {COATS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={c === coat}
              className={`coat ${c === coat ? 'coat-on' : ''}`}
              onClick={() => setCoat(c)}
            >
              <CatMascot coat={c} portrait />
              {COAT_STYLES[c].name}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        <div className="btn-row">
          {profile && (
            <Button tone="danger" onClick={() => setConfirming(true)}>
              Delete
            </Button>
          )}
          <Button tone="primary" disabled={busy || !name.trim()} onClick={save}>
            {profile ? 'Save' : 'Start playing'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

interface Props {
  profiles: ProfileSummary[];
  offline: boolean;
  onSelect: (id: string) => void;
  onChange: (profiles: ProfileSummary[]) => void;
  onRetry: () => void;
}

export function ProfileScreen({ profiles, offline, onSelect, onChange, onRetry }: Props) {
  const [editing, setEditing] = useState<ProfileSummary | 'new' | null>(null);
  return (
    <main className="screen profiles">
      <div className="profiles-hero">
        <CatMascot coat="tuxedo" mood="happy" />
        <h1>Who’s hungry?</h1>
      </div>
      {offline && (
        <div className="notice">
          The server is not answering.
          <Button size="small" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
      <ul className="profile-list">
        {profiles.map((p) => (
          <li key={p.id} className="profile-card">
            <button type="button" className="profile-main" onClick={() => onSelect(p.id)}>
              <span className="avatar">
                <CatMascot coat={p.coat} portrait />
              </span>
              <span className="profile-text">
                <b>{p.name}</b>
                <small>with {p.catName}</small>
                <small className="profile-stats">
                  Level {p.highestLevel} · <Star filled /> {p.totalStars}
                </small>
              </span>
            </button>
            <IconButton icon="pencil" label={`Edit ${p.name}`} onClick={() => setEditing(p)} />
          </li>
        ))}
      </ul>
      {profiles.length === 0 && !offline && (
        <p className="empty">No players yet. Create the first one!</p>
      )}
      <Button tone="primary" size="big" onClick={() => setEditing('new')}>
        + New player
      </Button>
      {editing && (
        <ProfileForm
          profile={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(saved, isNew) => {
            setEditing(null);
            onChange(
              isNew ? [saved, ...profiles] : profiles.map((p) => (p.id === saved.id ? saved : p)),
            );
            if (isNew) onSelect(saved.id);
          }}
          onDeleted={(id) => {
            setEditing(null);
            onChange(profiles.filter((p) => p.id !== id));
          }}
        />
      )}
    </main>
  );
}
