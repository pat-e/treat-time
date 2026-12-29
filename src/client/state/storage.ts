import {
  emptySave,
  mergeSaves,
  parseSaveInput,
  type ProfileSummary,
  type SaveData,
} from '../../server/saveSchema';

const DEVICE_KEY = 'treat-time:device';
const PROFILE_KEY = 'treat-time:player';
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

/** Backup of the HttpOnly device cookie, for the case that Safari drops cookies. */
export const readDeviceToken = (): string | null => read(DEVICE_KEY);
export const writeDeviceToken = (token: string | null): void => write(DEVICE_KEY, token);

/** Last known player of this device, so the app still opens while the server is unreachable. */
export const readCachedProfile = (): ProfileSummary | null =>
  readJson(PROFILE_KEY) as ProfileSummary | null;
export const cacheProfile = (profile: ProfileSummary | null): void =>
  write(PROFILE_KEY, profile && JSON.stringify(profile));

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
