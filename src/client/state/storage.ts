import {
  emptySave,
  mergeSaves,
  parseSaveInput,
  type ProfileInput,
  type ProfileSummary,
  type SaveData,
} from '../../server/saveSchema';

const DEVICE_KEY = 'treat-time:device';
const PROFILE_KEY = 'treat-time:player';
const PROFILES_KEY = 'treat-time:players';
const SERVER_KEY = 'treat-time:server';
const RELINK_KEY = 'treat-time:relink';
const EDGE_MARGIN_KEY = 'treat-time:edge-margin';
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

/** Space for Android's Back gesture beside the board, or `null` if nobody chose anything yet. */
export function readEdgeMargin(): boolean | null {
  const value = read(EDGE_MARGIN_KEY);
  return value === null ? null : value === 'on';
}
export const writeEdgeMargin = (on: boolean): void => write(EDGE_MARGIN_KEY, on ? 'on' : 'off');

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

// ---------------------------------------------------------------- mobile apps only

/** A player who is stored on this device. */
export interface LocalProfile extends ProfileInput {
  id: string;
  createdAt: number;
  lastPlayedAt: number;
  /** Id of the same player on the home server, also kept after disconnecting from it. */
  remoteId?: string;
  /** The home server that is connected right now has this player and the progress made before. */
  linked?: boolean;
  /** Renamed on this device, which the home server does not know yet. */
  edited?: boolean;
  /** Progress of this player could not be uploaded, and somebody else may be playing by now. */
  unsent?: boolean;
}

export function readLocalProfiles(): LocalProfile[] {
  const value = readJson(PROFILES_KEY);
  return Array.isArray(value) ? (value as LocalProfile[]) : [];
}
export const writeLocalProfiles = (profiles: LocalProfile[]): void =>
  write(PROFILES_KEY, JSON.stringify(profiles));

/** Address of the optional home server, or `null` while everything stays on this device. */
export const readServerUrl = (): string | null => read(SERVER_KEY);
export const writeServerUrl = (url: string | null): void => write(SERVER_KEY, url);

/** Set when the player was switched without the home server, which has to follow later. */
export const readRelink = (): boolean => read(RELINK_KEY) !== null;
export const writeRelink = (relink: boolean): void => write(RELINK_KEY, relink ? '1' : null);
