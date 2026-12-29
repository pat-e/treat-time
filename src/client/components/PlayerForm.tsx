import { useState } from 'react';
import {
  COATS,
  DEFAULT_CAT_NAME,
  MAX_NAME_LENGTH,
  nameKey,
  type Coat,
  type ProfileInput,
} from '../../server/saveSchema';
import { COAT_STYLES, CatMascot } from './CatMascot';
import { Button } from './ui';

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong.';

/** Name of the player, name of the cat, and its coat. */
export function PlayerForm({
  initial,
  players = [],
  submitLabel,
  onSubmit,
}: {
  initial?: ProfileInput;
  /** Everyone who already plays; typing one of these names continues that game. */
  players?: ProfileInput[];
  submitLabel: string;
  onSubmit: (input: ProfileInput) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [catName, setCatName] = useState(initial?.catName ?? DEFAULT_CAT_NAME);
  const [coat, setCoat] = useState<Coat>(initial?.coat ?? 'tuxedo');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const known = players.find((p) => nameKey(p.name) === nameKey(name.trim()));

  const submit = async (): Promise<void> => {
    if (busy || !name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        catName: catName.trim() || DEFAULT_CAT_NAME,
        coat,
      });
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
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
      {known ? (
        <p className="hint-text">
          {known.name} already plays here with {known.catName}. That game will be continued.
        </p>
      ) : (
        <>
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
        </>
      )}
      {error && <p className="error">{error}</p>}
      <Button tone="primary" disabled={busy || !name.trim()} onClick={() => void submit()}>
        {known ? `Continue as ${known.name}` : submitLabel}
      </Button>
    </form>
  );
}
