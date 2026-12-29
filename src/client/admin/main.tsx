import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { AdminProfile } from '../../server/saveSchema';
import { Star } from '../components/art';
import { COAT_STYLES, CatMascot } from '../components/CatMascot';
import './admin.css';

async function call<T>(method: string, path: string): Promise<T> {
  const res = await fetch(`/api/admin/profiles${path}`, { method });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(data?.error ?? `Request failed (${res.status})`);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'Something went wrong.';

const formatDate = (value: number | string): string =>
  new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const countDevices = (n: number): string => `${n} linked device${n === 1 ? '' : 's'}`;

interface Task {
  title: string;
  text: string;
  confirm: string;
  done: string;
  method: 'POST' | 'DELETE';
  path: string;
}

const deletion = (p: AdminProfile): Task => ({
  title: `Delete ${p.name}?`,
  text: `The profile, its savegame and ${countDevices(p.devices.length)} will be removed for good.`,
  confirm: 'Delete account',
  done: `${p.name} was deleted.`,
  method: 'DELETE',
  path: `/${p.id}`,
});
const reset = (p: AdminProfile): Task => ({
  title: `Reset progress of ${p.name}?`,
  text: `All levels, stars, endless records and the saved Zen board will be cleared on every device. The name and ${p.catName} stay.`,
  confirm: 'Reset progress',
  done: `The progress of ${p.name} was reset.`,
  method: 'POST',
  path: `/${p.id}/reset`,
});
const unlink = (p: AdminProfile): Task => ({
  title: `Unlink the devices of ${p.name}?`,
  text: `${countDevices(p.devices.length)} will ask “Who’s playing?” on the next visit. No progress is lost.`,
  confirm: 'Unlink devices',
  done: `The devices of ${p.name} were unlinked.`,
  method: 'POST',
  path: `/${p.id}/unlink`,
});

function Confirm({ task, onClose }: { task: Task; onClose: (done: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => ref.current?.showModal(), []);
  const run = async (): Promise<void> => {
    setBusy(true);
    try {
      await call(task.method, task.path);
      onClose(true);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <dialog ref={ref} aria-labelledby="confirm-title" onCancel={() => onClose(false)}>
      <h2 id="confirm-title">{task.title}</h2>
      <p>{task.text}</p>
      {error && <p className="notice bad">{error}</p>}
      <div className="actions">
        <button type="button" onClick={() => onClose(false)}>
          Cancel
        </button>
        <button type="button" className="danger" disabled={busy} onClick={() => void run()}>
          {task.confirm}
        </button>
      </div>
    </dialog>
  );
}

function Profile({ profile: p, onTask }: { profile: AdminProfile; onTask: (task: Task) => void }) {
  return (
    <li className="card">
      <header>
        <span className="avatar">
          <CatMascot coat={p.coat} portrait />
        </span>
        <div>
          <h2>{p.name}</h2>
          <p className="muted">
            {p.catName} · {COAT_STYLES[p.coat].name}
          </p>
        </div>
        <p className="muted active">
          Last active
          <br />
          {formatDate(p.lastActiveAt)}
        </p>
      </header>
      <dl>
        <div>
          <dt>Highest level</dt>
          <dd>{p.highestLevel.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Stars</dt>
          <dd>
            <Star filled /> {p.totalStars.toLocaleString()}
          </dd>
        </div>
        <div>
          <dt>Zen best</dt>
          <dd>
            {p.zenBestScore.toLocaleString()}
            {p.zenBestLevel > 0 && <small> level {p.zenBestLevel}</small>}
          </dd>
        </div>
        <div>
          <dt>Score Attack best</dt>
          <dd>{p.scoreAttackBest.toLocaleString()}</dd>
        </div>
      </dl>
      <div className="devices">
        <b>{countDevices(p.devices.length)}</b>
        <ul>
          {p.devices.map((d, i) => (
            <li key={i} title={`Linked ${formatDate(d.createdAt)}`}>
              {d.label || 'Unknown device'} <small>{formatDate(d.lastSeenAt)}</small>
            </li>
          ))}
        </ul>
      </div>
      <div className="actions">
        <button type="button" disabled={p.devices.length === 0} onClick={() => onTask(unlink(p))}>
          Unlink Devices
        </button>
        <button type="button" onClick={() => onTask(reset(p))}>
          Reset Progress
        </button>
        <button type="button" className="danger" onClick={() => onTask(deletion(p))}>
          Delete Account
        </button>
      </div>
    </li>
  );
}

function Admin() {
  const [profiles, setProfiles] = useState<AdminProfile[] | null>(null);
  const [notice, setNotice] = useState<{ text: string; bad?: boolean } | null>(null);
  const [task, setTask] = useState<Task | null>(null);

  const load = useCallback(async (): Promise<void> => {
    try {
      setProfiles(await call<AdminProfile[]>('GET', ''));
    } catch (e) {
      setNotice({ text: messageOf(e), bad: true });
    }
  }, []);
  useEffect(() => void load(), [load]);

  return (
    <main>
      <h1>Treat Time household</h1>
      {notice && (
        <p className={`notice ${notice.bad ? 'bad' : ''}`} role="status">
          {notice.text}
        </p>
      )}
      {profiles?.length === 0 && <p className="muted">Nobody has played yet.</p>}
      <ul className="profiles">
        {profiles?.map((p) => <Profile key={p.id} profile={p} onTask={setTask} />)}
      </ul>
      <a href="/">Open the game</a>
      {task && (
        <Confirm
          task={task}
          onClose={(done) => {
            setTask(null);
            if (!done) return;
            setNotice({ text: task.done });
            void load();
          }}
        />
      )}
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Admin />
  </StrictMode>,
);
