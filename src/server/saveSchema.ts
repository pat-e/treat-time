/**
 * Save format shared by the server and the client. This module must stay free of Node and DOM
 * imports: the browser bundles it too, so both sides validate and merge saves identically.
 */

export const COATS = ['tuxedo', 'tabby', 'calico', 'ginger', 'snowball'] as const;
export type Coat = (typeof COATS)[number];

export const MAX_NAME_LENGTH = 20;
export const DEFAULT_CAT_NAME = 'Mochi';
export const MAX_LEVEL = 1_000_000;

export interface LevelResult {
  stars: 1 | 2 | 3;
  score: number;
}

export interface SaveData {
  progress: {
    /** Highest unlocked level, starting at 1. */
    highestLevel: number;
    levels: Record<string, LevelResult>;
  };
  endless: {
    zenBestScore: number;
    zenBestLevel: number;
    scoreAttackBest: number;
    longestChain: number;
    totalLoops: number;
  };
  settings: { muted: boolean };
  settingsUpdatedAt: number;
  /** Snapshot of the running Zen board, or `null` when there is none. */
  zen: ZenSnapshot | null;
  /** Client clock (ms) of the last Zen change; the newer snapshot wins when saves are merged. */
  zenUpdatedAt: number;
  /** Counts progress resets. Progress from an older epoch is never merged into a newer one. */
  resetEpoch: number;
}

export interface ZenSnapshot {
  mode: 'zen';
  [key: string]: unknown;
}

export interface ProfileSummary {
  id: string;
  name: string;
  catName: string;
  coat: Coat;
  createdAt: number;
  lastPlayedAt: number;
  highestLevel: number;
  totalStars: number;
  zenBestScore: number;
  scoreAttackBest: number;
}

/** Answer of every `/api/session` endpoint: who plays on this device, or who could. */
export type Session =
  | { profile: ProfileSummary; save: SaveData; deviceToken: string }
  | { profile: null; profiles: ProfileSummary[] };

export interface AdminProfile extends ProfileSummary {
  zenBestLevel: number;
  /** Last game or last visit of a linked device, whichever is newer. */
  lastActiveAt: number;
  devices: { label: string; createdAt: string; lastSeenAt: string }[];
}

export class ValidationError extends Error {}

export function emptySave(): SaveData {
  return {
    progress: { highestLevel: 1, levels: {} },
    endless: {
      zenBestScore: 0,
      zenBestLevel: 0,
      scoreAttackBest: 0,
      longestChain: 0,
      totalLoops: 0,
    },
    settings: { muted: false },
    settingsUpdatedAt: 0,
    zen: null,
    zenUpdatedAt: 0,
    resetEpoch: 0,
  };
}

/** Clears levels, stars, records and the Zen board, but keeps the settings. Starts a new epoch. */
export const clearProgress = (save: SaveData): SaveData => ({
  ...emptySave(),
  settings: save.settings,
  settingsUpdatedAt: save.settingsUpdatedAt,
  resetEpoch: save.resetEpoch + 1,
});

// ---------------------------------------------------------------- validation helpers

type Json = Record<string, unknown>;

function asObject(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ValidationError(`${path} must be an object`);
  }
  return value as Json;
}

function asInt(value: unknown, path: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new ValidationError(`${path} must be an integer between ${min} and ${max}`);
  }
  return value;
}

function asBool(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') throw new ValidationError(`${path} must be a boolean`);
  return value;
}

function asOneOf<T>(value: unknown, options: readonly T[], path: string): T {
  if (!options.includes(value as T)) {
    throw new ValidationError(`${path} must be one of ${options.join(', ')}`);
  }
  return value as T;
}

export function parseName(value: unknown, path: string, max = MAX_NAME_LENGTH): string {
  if (typeof value !== 'string') throw new ValidationError(`${path} must be a string`);
  const name = value.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length === 0) throw new ValidationError(`${path} must not be empty`);
  if ([...name].length > max) {
    throw new ValidationError(`${path} must be at most ${max} characters`);
  }
  return name;
}

/** Names that differ only in upper and lower case belong to the same player. */
export const nameKey = (name: string): string => name.normalize('NFKC').toLowerCase();

export const parseCoat = (value: unknown): Coat => asOneOf(value, COATS, 'coat');

export interface ProfileInput {
  name: string;
  catName: string;
  coat: Coat;
}

export function parseNewProfile(body: unknown): ProfileInput {
  const o = asObject(body, 'body');
  const blankCat = o.catName === undefined || o.catName === '';
  return {
    name: parseName(o.name, 'name'),
    catName: blankCat ? DEFAULT_CAT_NAME : parseName(o.catName, 'catName'),
    coat: o.coat === undefined ? 'tuxedo' : parseCoat(o.coat),
  };
}

export function parseProfilePatch(body: unknown): Partial<ProfileInput> {
  const o = asObject(body, 'body');
  const patch: Partial<ProfileInput> = {};
  if (o.name !== undefined) patch.name = parseName(o.name, 'name');
  if (o.catName !== undefined) patch.catName = parseName(o.catName, 'catName');
  if (o.coat !== undefined) patch.coat = parseCoat(o.coat);
  if (Object.keys(patch).length === 0) {
    throw new ValidationError('body must contain name, catName or coat');
  }
  return patch;
}

// ---------------------------------------------------------------- save validation

/** Checks a Zen board thoroughly enough that the game can always resume it safely. */
export function parseZen(value: unknown): ZenSnapshot | null {
  if (value === null) return null;
  const o = asObject(value, 'zen');
  asOneOf(o.mode, ['zen'], 'zen.mode');
  const status = asOneOf(o.status, ['playing'] as const, 'zen.status');
  if (!Array.isArray(o.colors) || o.colors.length < 3 || o.colors.length > 6) {
    throw new ValidationError('zen.colors must list 3 to 6 colors');
  }
  const colors = o.colors.map((c, i) => asInt(c, `zen.colors[${i}]`, 0, 5));
  const b = asObject(o.board, 'zen.board');
  const rows = asInt(b.rows, 'zen.board.rows', 3, 12);
  const cols = asInt(b.cols, 'zen.board.cols', 3, 12);
  const nextId = asInt(b.nextId, 'zen.board.nextId', 1);
  if (!Array.isArray(b.cells) || b.cells.length !== rows * cols) {
    throw new ValidationError('zen.board.cells must match the board size');
  }
  const ids = new Set<number>();
  const cells = b.cells.map((raw, i) => {
    const path = `zen.board.cells[${i}]`;
    const cell = asObject(raw, path);
    const blocked = asBool(cell.blocked, `${path}.blocked`);
    const ice = asInt(cell.ice, `${path}.ice`, 0, 2);
    if (blocked) return { blocked, ice: 0, piece: null };
    // Zen boards only ever hold treats, and settled boards have no holes.
    const p = asObject(cell.piece, `${path}.piece`);
    asOneOf(p.type, ['treat'], `${path}.piece.type`);
    const id = asInt(p.id, `${path}.piece.id`, 1, nextId - 1);
    if (ids.has(id)) throw new ValidationError(`${path}.piece.id must be unique`);
    ids.add(id);
    const booster = asOneOf(
      p.booster,
      [null, 'lineH', 'lineV', 'bomb', 'yarn'],
      `${path}.piece.booster`,
    );
    const color = booster === 'yarn' ? null : asInt(p.color, `${path}.piece.color`, 0, 5);
    const tangled = asBool(p.tangled, `${path}.piece.tangled`);
    return { blocked, ice, piece: { id, type: 'treat', color, booster, tangled } };
  });
  return {
    mode: 'zen',
    level: 0,
    colors,
    board: { rows, cols, cells, nextId },
    rng: asInt(o.rng, 'zen.rng', 0, 0xffffffff),
    movesLeft: null,
    movesUsed: asInt(o.movesUsed, 'zen.movesUsed'),
    score: asInt(o.score, 'zen.score'),
    objectives: [],
    status,
    villain: null,
    drops: null,
    fever: null,
    zenLevel: asInt(o.zenLevel, 'zen.zenLevel', 1),
    longestChain: asInt(o.longestChain, 'zen.longestChain'),
    loops: asInt(o.loops, 'zen.loops'),
  };
}

/** A missing `resetEpoch` counts as 0, i.e. as progress from before the first reset. */
export type SaveInput = Partial<SaveData>;

/** Validates a full or partial save. Unknown fields are dropped; omitted sections stay omitted. */
export function parseSaveInput(body: unknown): SaveInput {
  const o = asObject(body, 'body');
  const out: SaveInput = {};
  if (o.progress !== undefined) {
    const p = asObject(o.progress, 'progress');
    const levels: Record<string, LevelResult> = {};
    for (const [key, raw] of Object.entries(asObject(p.levels, 'progress.levels'))) {
      if (!/^[1-9]\d{0,6}$/.test(key)) {
        throw new ValidationError('progress.levels keys must be level numbers');
      }
      const r = asObject(raw, `progress.levels.${key}`);
      levels[key] = {
        stars: asInt(r.stars, `progress.levels.${key}.stars`, 1, 3) as LevelResult['stars'],
        score: asInt(r.score, `progress.levels.${key}.score`),
      };
    }
    out.progress = {
      highestLevel: asInt(p.highestLevel, 'progress.highestLevel', 1, MAX_LEVEL),
      levels,
    };
  }
  if (o.endless !== undefined) {
    const e = asObject(o.endless, 'endless');
    out.endless = {
      zenBestScore: asInt(e.zenBestScore, 'endless.zenBestScore'),
      zenBestLevel: asInt(e.zenBestLevel, 'endless.zenBestLevel'),
      scoreAttackBest: asInt(e.scoreAttackBest, 'endless.scoreAttackBest'),
      longestChain: asInt(e.longestChain, 'endless.longestChain'),
      totalLoops: asInt(e.totalLoops, 'endless.totalLoops'),
    };
  }
  if (o.settings !== undefined) {
    const s = asObject(o.settings, 'settings');
    out.settings = { muted: asBool(s.muted, 'settings.muted') };
    out.settingsUpdatedAt = asInt(o.settingsUpdatedAt ?? 0, 'settingsUpdatedAt');
  }
  if (o.zen !== undefined) {
    out.zen = parseZen(o.zen);
    out.zenUpdatedAt = asInt(o.zenUpdatedAt ?? 0, 'zenUpdatedAt');
  }
  if (Object.keys(out).length === 0) {
    throw new ValidationError('body must contain progress, endless, settings or zen');
  }
  out.resetEpoch = asInt(o.resetEpoch ?? 0, 'resetEpoch');
  return out;
}

// ---------------------------------------------------------------- merging

/**
 * Combines two saves without ever losing progress: records keep their best value, while settings
 * and the Zen board follow whichever side changed last. Ties go to `incoming`.
 *
 * After a reset the two sides are in different epochs. Their progress is not comparable then, so
 * the newer epoch replaces the older one as a whole. Only the settings are still merged.
 */
export function mergeSaves(base: SaveData, incoming: SaveInput): SaveData {
  const settingsAt = incoming.settingsUpdatedAt ?? 0;
  const useSettings = incoming.settings !== undefined && settingsAt >= base.settingsUpdatedAt;
  const settings = {
    settings: useSettings ? incoming.settings! : base.settings,
    settingsUpdatedAt: useSettings ? settingsAt : base.settingsUpdatedAt,
  };
  const resetEpoch = incoming.resetEpoch ?? 0;
  if (resetEpoch < base.resetEpoch) return { ...base, ...settings };
  if (resetEpoch > base.resetEpoch) return { ...emptySave(), ...incoming, ...settings };

  const levels = { ...base.progress.levels };
  for (const [key, result] of Object.entries(incoming.progress?.levels ?? {})) {
    const old = levels[key];
    levels[key] = old
      ? {
          stars: Math.max(old.stars, result.stars) as LevelResult['stars'],
          score: Math.max(old.score, result.score),
        }
      : result;
  }
  const endless = { ...base.endless };
  for (const key of Object.keys(endless) as (keyof SaveData['endless'])[]) {
    endless[key] = Math.max(endless[key], incoming.endless?.[key] ?? 0);
  }
  const zenAt = incoming.zenUpdatedAt ?? 0;
  const useZen = incoming.zen !== undefined && zenAt >= base.zenUpdatedAt;
  return {
    progress: {
      highestLevel: Math.max(base.progress.highestLevel, incoming.progress?.highestLevel ?? 1),
      levels,
    },
    endless,
    ...settings,
    zen: useZen ? incoming.zen! : base.zen,
    zenUpdatedAt: useZen ? zenAt : base.zenUpdatedAt,
    resetEpoch,
  };
}

export function totalStars(save: Pick<SaveData, 'progress'>): number {
  return Object.values(save.progress.levels).reduce((sum, r) => sum + r.stars, 0);
}
