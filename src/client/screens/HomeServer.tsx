import { useState } from 'react';
import { messageOf } from '../components/PlayerForm';
import { Button } from '../components/ui';
import type { SyncStatus } from '../state/saveSync';
import { connectServer, disconnectServer } from '../state/standalone';
import { readServerUrl } from '../state/storage';

/** Optional sync with a self-hosted server. Part of the settings in the mobile apps only. */
export function HomeServer({ status, onChange }: { status: SyncStatus; onChange: () => void }) {
  const [url, setUrl] = useState(readServerUrl);
  const [draft, setDraft] = useState(url ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = async (): Promise<void> => {
    if (busy || !draft.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await connectServer(draft);
      setUrl(readServerUrl());
      onChange();
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  };

  const disconnect = (): void => {
    disconnectServer();
    setUrl(null);
    onChange();
  };

  return (
    <section>
      <h3>Home Server Sync</h3>
      {url ? (
        <>
          <p className="hint-text server-url">
            Connected to <b>{url}</b>
          </p>
          <p className="hint-text" role="status">
            {status === 'offline'
              ? 'The server cannot be reached right now. Keep playing: your progress is sent as soon as it is back.'
              : 'Your progress is shared with all devices of your household.'}
          </p>
          <Button onClick={disconnect}>Disconnect Server (Stay Offline)</Button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void connect();
          }}
        >
          <p className="hint-text">
            Optional. Everything stays on this device unless you connect your own Treat Time server.
            Players with the same name are combined.
          </p>
          <label className="field">
            Server address
            <input
              value={draft}
              type="text"
              inputMode="url"
              placeholder="https://treats.example.com"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          {error && <p className="error">{error}</p>}
          <Button tone="sky" disabled={busy || !draft.trim()} onClick={() => void connect()}>
            {busy ? 'Connecting…' : 'Test & Connect'}
          </Button>
        </form>
      )}
    </section>
  );
}
