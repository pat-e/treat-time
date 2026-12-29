import { describeDevice } from '../../server/device';
import {
  clearProgress,
  emptySave,
  mergeSaves,
  nameKey,
  parseNewProfile,
  parseProfilePatch,
  totalStars,
  type ProfileInput,
  type ProfileSummary,
  type SaveData,
  type Session,
} from '../../server/saveSchema';
import type { ClientSession, GameApi } from './api';
import { ApiError, isUnreachable, request, type RequestOptions } from './http';
import {
  cacheProfile,
  readCachedProfile,
  readLocalProfiles,
  readLocalSave,
  readRelink,
  readServerUrl,
  writeDeviceToken,
  writeLocalProfiles,
  writeLocalSave,
  writeRelink,
  writeServerUrl,
  type LocalProfile,
} from './storage';

/**
 * API of the mobile apps. Players and savegames live on this device, so the game needs no server.
 * With a home server connected, the same calls go there first. Whatever happens while it is
 * unreachable is kept here and handed over by `reconcile` as soon as it answers again.
 *
 * Players keep their local id for good; `remoteId` is only used in requests to the home server.
 */

const SERVER_TIMEOUT = 5000;

// ---------------------------------------------------------------- players on this device

const findProfile = (id: string): LocalProfile | undefined =>
  readLocalProfiles().find((p) => p.id === id);

function patchProfile(id: string, patch: Partial<LocalProfile>): void {
  writeLocalProfiles(readLocalProfiles().map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

function summary({ id, name, catName, coat, createdAt, lastPlayedAt }: LocalProfile): ProfileSummary {
  const save = readLocalSave(id) ?? emptySave();
  return {
    id,
    name,
    catName,
    coat,
    createdAt,
    lastPlayedAt,
    highestLevel: save.progress.highestLevel,
    totalStars: totalStars(save),
    zenBestScore: save.endless.zenBestScore,
    scoreAttackBest: save.endless.scoreAttackBest,
  };
}

const currentProfile = (): LocalProfile | undefined => findProfile(readCachedProfile()?.id ?? '');

function localSession(): Session {
  const current = currentProfile();
  if (current) {
    const save = readLocalSave(current.id) ?? emptySave();
    return { profile: summary(current), save, deviceToken: '' };
  }
  const profiles = readLocalProfiles().sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);
  return { profile: null, profiles: profiles.map(summary) };
}

/** `crypto.randomUUID` is missing on older devices and outside of secure contexts. */
const newId = (): string =>
  `local-${[...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')}`;

function localSelect(choice: { profileId: string } | ProfileInput): Session {
  const now = Date.now();
  let profile: LocalProfile | undefined;
  if ('profileId' in choice) {
    profile = findProfile(choice.profileId);
    if (!profile) throw new ApiError(404, 'This player has not played on this device yet.');
  } else {
    const input = parseNewProfile(choice);
    const profiles = readLocalProfiles();
    profile = profiles.find((p) => nameKey(p.name) === nameKey(input.name));
    if (!profile) {
      profile = { id: newId(), ...input, createdAt: now, lastPlayedAt: now };
      writeLocalProfiles([...profiles, profile]);
    }
  }
  patchProfile(profile.id, { lastPlayedAt: now });
  cacheProfile(summary(profile));
  return localSession();
}

function localUpdate(id: string, input: Partial<ProfileInput>): ProfileSummary {
  const patch = parseProfilePatch(input);
  const key = patch.name === undefined ? null : nameKey(patch.name);
  const owner = readLocalProfiles().find((p) => p.id !== id && nameKey(p.name) === key);
  if (owner) throw new ApiError(409, `Somebody already plays as ${owner.name}`);
  patchProfile(id, { ...patch, edited: true });
  const profile = findProfile(id);
  if (!profile) throw new ApiError(404, 'Profile not found');
  return summary(profile);
}

function localPutSave(id: string, save: SaveData): SaveData {
  if (!findProfile(id)) throw new ApiError(404, 'Profile not found');
  const merged = mergeSaves(readLocalSave(id) ?? emptySave(), save);
  writeLocalSave(id, merged);
  patchProfile(id, { lastPlayedAt: Date.now() });
  return merged;
}

// ---------------------------------------------------------------- home server

/** Returns the address without trailing slashes. Throws an error that can be shown as it is. */
export function parseServerUrl(input: string): string {
  const text = input.trim();
  if (!/^https?:\/\//i.test(text)) {
    throw new Error('The address must start with http:// or https://');
  }
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new Error('This is not a valid address.');
  }
  if (url.username || url.password) {
    throw new Error('The address must not contain a username or password.');
  }
  return url.origin + url.pathname.replace(/\/+$/, '');
}

async function server<T>(method: string, path: string, options?: RequestOptions): Promise<T> {
  const url = readServerUrl();
  const answer = await request<T>(method, `${url}${path}`, {
    timeout: SERVER_TIMEOUT,
    credentials: 'omit',
    ...options,
  });
  // Too late: the server was disconnected in the meantime.
  if (readServerUrl() !== url) throw new ApiError(0, 'The home server was disconnected.');
  return answer;
}

const deviceLabel = (): string =>
  describeDevice(navigator.userAgent, navigator.maxTouchPoints, true);

const profilePath = (remoteId: string): string => `/api/profiles/${encodeURIComponent(remoteId)}`;

/** Players that never played here have no local entry; the server's id is their id then. */
const remoteIdOf = (id: string): string => findProfile(id)?.remoteId ?? id;

const linkedTo = (remoteId: string): LocalProfile | undefined =>
  readLocalProfiles().find((p) => p.linked && p.remoteId === remoteId);

const withLocalId = (profile: ProfileSummary): ProfileSummary => ({
  ...profile,
  id: linkedTo(profile.id)?.id ?? profile.id,
});

/** Keeps the server's version of a player here, so that the game goes on without the server. */
function keep(remote: ProfileSummary, save?: SaveData): ProfileSummary {
  const profile = withLocalId(remote);
  const { id, name, catName, coat, createdAt, lastPlayedAt } = profile;
  if (!findProfile(id)) {
    const entry = { id, name, catName, coat, createdAt, lastPlayedAt };
    writeLocalProfiles([...readLocalProfiles(), entry]);
  }
  patchProfile(id, { name, catName, coat, remoteId: remote.id, linked: true, edited: false });
  if (save) writeLocalSave(id, mergeSaves(save, readLocalSave(id) ?? {}));
  return profile;
}

/** Applies the server's answer about who plays on this device. */
function welcome(answer: Session): Session {
  // The player was switched while this answer was on its way.
  if (readRelink()) throw new ApiError(0, 'The player was switched.');
  writeDeviceToken(answer.profile ? answer.deviceToken : null);
  if (answer.profile) {
    const profile = keep(answer.profile, answer.save);
    cacheProfile(profile);
    return { ...answer, profile };
  }
  cacheProfile(null);
  // Players deleted by the household admin must not come back from this device.
  const alive = new Set(answer.profiles.map((p) => p.id));
  const deleted = readLocalProfiles().filter((p) => p.linked && !alive.has(p.remoteId!));
  deleted.forEach((p) => writeLocalSave(p.id, null));
  writeLocalProfiles(readLocalProfiles().filter((p) => !deleted.some((d) => d.id === p.id)));
  return { profile: null, profiles: answer.profiles.map(withLocalId) };
}

/** Finds or creates this player on the server and combines the progress of both sides. */
async function link(local: LocalProfile, known: ProfileSummary[]): Promise<void> {
  const { name, catName, coat } = local;
  const same = known.find((p) => p.id === local.remoteId);
  const remote =
    same ?? (await server<ProfileSummary>('POST', '/api/profiles', { body: { name, catName, coat } }));
  const path = `${profilePath(remote.id)}/save`;
  const theirs = await server<SaveData>('GET', path);
  const ours = readLocalSave(local.id) ?? emptySave();
  // Both sides counted their resets independently. That must not make one replace the other.
  const resetEpoch = Math.max(theirs.resetEpoch, ours.resetEpoch);
  const body = mergeSaves({ ...theirs, resetEpoch }, { ...ours, resetEpoch });
  const merged = await server<SaveData>('PUT', path, { body });
  patchProfile(local.id, { remoteId: remote.id, linked: true, unsent: false });
  if (same && local.edited) await pushEdit(local.id);
  else keep(remote);
  writeLocalSave(local.id, mergeSaves(merged, readLocalSave(local.id) ?? {}));
}

async function pushEdit(id: string): Promise<void> {
  const { name, catName, coat, remoteId } = findProfile(id)!;
  try {
    const body = { name, catName, coat };
    await server('PATCH', profilePath(remoteId!), { body });
  } catch (error) {
    // Refused, e.g. because the name is taken: the server's version comes back with the session.
    if (isUnreachable(error)) throw error;
  }
  patchProfile(id, { edited: false });
}

async function pushSave(id: string): Promise<void> {
  try {
    const body = readLocalSave(id) ?? emptySave();
    const path = `${profilePath(remoteIdOf(id))}/save`;
    const merged = await server<SaveData>('PUT', path, { body });
    writeLocalSave(id, mergeSaves(merged, readLocalSave(id) ?? {}));
  } catch (error) {
    // Anything else than a missing connection means that the player was deleted on the server.
    if (isUnreachable(error)) throw error;
  }
  patchProfile(id, { unsent: false });
}

async function handOver(): Promise<void> {
  const waiting = readLocalProfiles().filter((p) => !p.linked || p.edited || p.unsent);
  if (waiting.length > 0) {
    const known = await server<ProfileSummary[]>('GET', '/api/profiles');
    for (const profile of waiting) {
      if (!profile.linked) await link(profile, known);
      else {
        if (profile.edited) await pushEdit(profile.id);
        if (profile.unsent) await pushSave(profile.id);
      }
    }
  }
  while (readRelink()) {
    const id = currentProfile()?.id;
    if (id && !findProfile(id)!.linked) await link(findProfile(id)!, []);
    try {
      const answer = id
        ? await server<Session>('POST', '/api/session/select', {
            body: { profileId: remoteIdOf(id), deviceLabel: deviceLabel() },
          })
        : await server<Session>('POST', '/api/session/unlink');
      writeDeviceToken(answer.profile ? answer.deviceToken : null);
      // Switched once more in the meantime? Then the server has to hear about that, too.
      if (currentProfile()?.id === id) writeRelink(false);
    } catch (error) {
      if (!id || isUnreachable(error)) throw error;
      // The household admin deleted this player: ask again who is playing.
      cacheProfile(null);
    }
  }
}

let running: Promise<void> | null = null;

/** Hands over everything that happened without the server. Only one run at a time. */
function reconcile(): Promise<void> {
  running ??= handOver().finally(() => {
    running = null;
  });
  return running;
}

async function serverSession(): Promise<Session> {
  await reconcile();
  return welcome(await server<Session>('GET', '/api/session'));
}

/** Connects to a home server and uploads the players of this device to it. */
export async function connectServer(input: string): Promise<ClientSession> {
  const url = parseServerUrl(input);
  await running?.catch(() => undefined);
  writeDeviceToken(null);
  const health = await request<{ status?: string } | null>('GET', `${url}/api/health`, {
    timeout: SERVER_TIMEOUT,
    credentials: 'omit',
  }).catch(() => null);
  if (health?.status !== 'ok') {
    throw new Error(
      `No Treat Time server answers at ${url}. Is it switched on, up to date and in the same network?`,
    );
  }
  writeLocalProfiles(readLocalProfiles().map((p) => ({ ...p, linked: false })));
  writeRelink(true);
  writeServerUrl(url);
  try {
    return await serverSession();
  } catch (error) {
    forgetServer();
    throw error;
  }
}

/** Everything stays on this device from now on. Nothing is deleted on either side. */
export function disconnectServer(): void {
  // Best effort, so that the device also disappears from the admin panel.
  if (readServerUrl()) server('POST', '/api/session/unlink').catch(() => undefined);
  forgetServer();
}

function forgetServer(): void {
  writeServerUrl(null);
  writeDeviceToken(null);
  writeRelink(false);
  writeLocalProfiles(readLocalProfiles().map((p) => ({ ...p, linked: false })));
}

// ---------------------------------------------------------------- API

/** Asks the home server, or this device when none is connected or it cannot be reached. */
async function preferServer<T>(ask: () => Promise<T>, fallback: () => T): Promise<T> {
  if (!readServerUrl()) return fallback();
  try {
    return await ask();
  } catch (error) {
    if (!isUnreachable(error)) throw error;
    return fallback();
  }
}

/** Switches the player here; the home server, if any, learns about it later. */
function switchLocally(change: () => Session): ClientSession {
  const session = change();
  if (!readServerUrl()) return session;
  writeRelink(true);
  return { ...session, offline: true };
}

export const standaloneApi: GameApi = {
  async session() {
    if (!readServerUrl()) return localSession();
    try {
      return await serverSession();
    } catch (error) {
      // Whoever is playing already just keeps playing, and SaveSync tries again later.
      if (currentProfile()) throw error;
      return { ...localSession(), offline: true };
    }
  },

  selectProfile: (choice) =>
    preferServer<ClientSession>(
      async () => {
        await reconcile();
        const who = 'profileId' in choice ? { profileId: remoteIdOf(choice.profileId) } : choice;
        const body = { ...who, deviceLabel: deviceLabel() };
        return welcome(await server<Session>('POST', '/api/session/select', { body }));
      },
      () => switchLocally(() => localSelect(choice)),
    ),

  unlink: () =>
    preferServer<ClientSession>(
      async () => {
        await reconcile();
        return welcome(await server<Session>('POST', '/api/session/unlink'));
      },
      () =>
        switchLocally(() => {
          cacheProfile(null);
          return localSession();
        }),
    ),

  updateProfile: (id, patch) =>
    preferServer(
      async () => {
        await reconcile();
        return keep(await server('PATCH', profilePath(remoteIdOf(id)), { body: patch }));
      },
      () => localUpdate(id, patch),
    ),

  /** SaveSync takes care of a reset while the home server is unreachable. */
  async resetProgress(id) {
    if (!readServerUrl()) return localPutSave(id, clearProgress(readLocalSave(id) ?? emptySave()));
    await reconcile();
    return server('POST', `${profilePath(remoteIdOf(id))}/reset`);
  },

  async putSave(id, save, keepalive) {
    if (!readServerUrl()) return localPutSave(id, save);
    try {
      // The page is going away, so there is no time to introduce a new player to the server.
      if (!keepalive) await reconcile();
      else if (!findProfile(id)?.linked) throw new ApiError(0, 'Not uploaded yet.');
      const path = `${profilePath(remoteIdOf(id))}/save`;
      const merged = await server<SaveData>('PUT', path, { body: save, keepalive });
      patchProfile(id, { lastPlayedAt: Date.now(), unsent: false });
      return merged;
    } catch (error) {
      if (isUnreachable(error)) patchProfile(id, { unsent: true });
      throw error;
    }
  },
};
