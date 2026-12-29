import {
  PROFILE_COOKIE,
  emptySave,
  mergeSaves,
  parseSaveInput,
  type ProfileSummary,
  type SaveData,
} from '../../server/saveSchema';

const PROFILE_KEY = 'treat-time:profile';
const PROFILES_KEY = 'treat-time:profiles';
const saveKey = (id: string): string => `treat-time:save:${id}`;

// Storage can throw (private mode, quota); the server copy still works without it.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* ignored on purpose, see above */
  }
}

function readJson(key: string): unknown {
  try {
    return JSON.parse(read(key) ?? 'null');
  } catch {
    return null;
  }
}

export function getActiveProfileId(): string | null {
  const cookie = document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${PROFILE_COOKIE}=`))
    ?.slice(PROFILE_COOKIE.length + 1);
  return cookie ? decodeURIComponent(cookie) : read(PROFILE_KEY);
}

export function setActiveProfileId(id: string | null): void {
  write(PROFILE_KEY, id);
  document.cookie = id
    ? `${PROFILE_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`
    : `${PROFILE_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/** Last known profile list, so the app still opens while the server is unreachable. */
export function readCachedProfiles(): ProfileSummary[] {
  const value = readJson(PROFILES_KEY);
  return Array.isArray(value) ? (value as ProfileSummary[]) : [];
}

export const cacheProfiles = (profiles: ProfileSummary[]): void =>
  write(PROFILES_KEY, JSON.stringify(profiles));

export function readLocalSave(id: string): SaveData | null {
  const value = readJson(saveKey(id));
  if (value === null) return null;
  try {
    return mergeSaves(emptySave(), parseSaveInput(value));
  } catch {
    return null;
  }
}

export const writeLocalSave = (id: string, save: SaveData | null): void =>
  write(saveKey(id), save && JSON.stringify(save));
