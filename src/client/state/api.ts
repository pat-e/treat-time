import { describeDevice } from '../../server/device';
import type { ProfileInput, ProfileSummary, SaveData, Session } from '../../server/saveSchema';
import { request } from './http';
import { isStandalone } from './platform';
import { standaloneApi } from './standalone';
import { cacheProfile, writeDeviceToken } from './storage';

export { ApiError, isUnreachable } from './http';

/** `offline` marks an answer that this device gave in place of its unreachable home server. */
export type ClientSession = Session & { offline?: boolean };

export interface GameApi {
  session(): Promise<ClientSession>;
  /** Plays as an existing profile, or as the one with this name, which is created if needed. */
  selectProfile(choice: { profileId: string } | ProfileInput): Promise<ClientSession>;
  unlink(): Promise<ClientSession>;
  updateProfile(id: string, patch: Partial<ProfileInput>): Promise<ProfileSummary>;
  resetProgress(id: string): Promise<SaveData>;
  putSave(id: string, save: SaveData, keepalive?: boolean): Promise<SaveData>;
}

/** Remembers what the server said about this device, for reloads without cookie or server. */
async function session(answer: Promise<Session>): Promise<Session> {
  const result = await answer;
  cacheProfile(result.profile);
  writeDeviceToken(result.profile ? result.deviceToken : null);
  return result;
}

const deviceLabel = (): string =>
  describeDevice(
    navigator.userAgent,
    navigator.maxTouchPoints,
    window.matchMedia('(display-mode: standalone)').matches,
  );

const profileUrl = (id: string): string => `/api/profiles/${encodeURIComponent(id)}`;

/** The website: everything goes to the server it was loaded from. */
const webApi: GameApi = {
  session: () => session(request('GET', '/api/session')),
  selectProfile: (choice) =>
    session(
      request('POST', '/api/session/select', { body: { ...choice, deviceLabel: deviceLabel() } }),
    ),
  unlink: () => session(request('POST', '/api/session/unlink')),
  updateProfile: (id, patch) => request('PATCH', profileUrl(id), { body: patch }),
  resetProgress: (id) => request('POST', `${profileUrl(id)}/reset`),
  putSave: (id, save, keepalive) =>
    request('PUT', `${profileUrl(id)}/save`, { body: save, keepalive }),
};

export const api: GameApi = isStandalone() ? standaloneApi : webApi;
