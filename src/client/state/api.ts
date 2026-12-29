import { describeDevice } from '../../server/device';
import type { ProfileInput, ProfileSummary, SaveData, Session } from '../../server/saveSchema';
import { cacheProfile, readDeviceToken, writeDeviceToken } from './storage';

/** `status` is 0 when the server could not be reached at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  method: string,
  url: string,
  body?: unknown,
  keepalive = false,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = readDeviceToken();
  if (token) headers['X-Device-Token'] = token;
  try {
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        keepalive,
      });
    } catch {
      throw new ApiError(0, 'The Treat Time server cannot be reached right now.');
    }
    if (!res.ok) {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      // A proxy without a running backend answers 502–504: that is "offline" to us.
      const status = res.status >= 502 ? 0 : res.status;
      throw new ApiError(status, data?.error ?? `Request failed (${res.status})`);
    }
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  } finally {
    clearTimeout(timer);
  }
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

export const api = {
  session: () => session(request<Session>('GET', '/api/session')),
  /** Plays as an existing profile, or as the one with this name, which is created if needed. */
  selectProfile: (choice: { profileId: string } | ProfileInput) =>
    session(
      request<Session>('POST', '/api/session/select', { ...choice, deviceLabel: deviceLabel() }),
    ),
  unlink: () => session(request<Session>('POST', '/api/session/unlink')),
  updateProfile: (id: string, patch: Partial<ProfileInput>) =>
    request<ProfileSummary>('PATCH', profileUrl(id), patch),
  resetProgress: (id: string) => request<SaveData>('POST', `${profileUrl(id)}/reset`),
  putSave: (id: string, save: SaveData, keepalive = false) =>
    request<SaveData>('PUT', `${profileUrl(id)}/save`, save, keepalive),
};
