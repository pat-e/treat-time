import type { ProfileInput, ProfileSummary, SaveData } from '../../server/saveSchema';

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
  try {
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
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

const profileUrl = (id: string): string => `/api/profiles/${encodeURIComponent(id)}`;

export const api = {
  listProfiles: () => request<ProfileSummary[]>('GET', '/api/profiles'),
  createProfile: (input: ProfileInput) => request<ProfileSummary>('POST', '/api/profiles', input),
  updateProfile: (id: string, patch: Partial<ProfileInput>) =>
    request<ProfileSummary>('PATCH', profileUrl(id), patch),
  deleteProfile: (id: string) => request<void>('DELETE', profileUrl(id)),
  getSave: (id: string) => request<SaveData>('GET', `${profileUrl(id)}/save`),
  putSave: (id: string, save: SaveData, keepalive = false) =>
    request<SaveData>('PUT', `${profileUrl(id)}/save`, save, keepalive),
};
