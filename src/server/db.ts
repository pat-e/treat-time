import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  MAX_NAME_LENGTH,
  emptySave,
  mergeSaves,
  nameKey,
  totalStars,
  type AdminProfile,
  type ProfileInput,
  type ProfileSummary,
  type SaveData,
  type SaveInput,
} from './saveSchema.js';

type Migration = string | ((db: Database.Database) => void);

/** Ordered schema migrations; `PRAGMA user_version` records how many have been applied. */
const MIGRATIONS: Migration[] = [
  `CREATE TABLE profiles (
     id             TEXT PRIMARY KEY,
     name           TEXT NOT NULL,
     cat_name       TEXT NOT NULL,
     coat           TEXT NOT NULL,
     created_at     INTEGER NOT NULL,
     last_played_at INTEGER NOT NULL
   );
   CREATE TABLE saves (
     profile_id          TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
     highest_level       INTEGER NOT NULL,
     total_stars         INTEGER NOT NULL,
     levels              TEXT NOT NULL,
     zen_best_score      INTEGER NOT NULL,
     zen_best_level      INTEGER NOT NULL,
     score_attack_best   INTEGER NOT NULL,
     longest_chain       INTEGER NOT NULL,
     total_loops         INTEGER NOT NULL,
     settings            TEXT NOT NULL,
     settings_updated_at INTEGER NOT NULL,
     zen                 TEXT,
     zen_updated_at      INTEGER NOT NULL,
     updated_at          INTEGER NOT NULL
   );`,
  (db) => {
    db.exec(`
      ALTER TABLE saves ADD COLUMN reset_epoch INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE profiles ADD COLUMN name_key TEXT NOT NULL DEFAULT '';
      CREATE TABLE device_links (
        device_token TEXT PRIMARY KEY,
        profile_id   TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        device_label TEXT NOT NULL DEFAULT '',
        created_at   TEXT NOT NULL,
        last_seen_at TEXT NOT NULL
      );
      CREATE INDEX device_links_profile ON device_links (profile_id);`);
    // Names were not unique before: the oldest profile keeps its name, later ones get a number.
    const rows = db.prepare('SELECT id, name FROM profiles ORDER BY created_at, rowid').all() as {
      id: string;
      name: string;
    }[];
    const taken = new Set(rows.map((row) => nameKey(row.name)));
    const used = new Set<string>();
    const update = db.prepare('UPDATE profiles SET name = ?, name_key = ? WHERE id = ?');
    for (const { id, name } of rows) {
      let unique = name;
      for (let n = 2; used.has(nameKey(unique)) || (n > 2 && taken.has(nameKey(unique))); n++) {
        const suffix = ` ${n}`;
        unique = [...name].slice(0, MAX_NAME_LENGTH - suffix.length).join('') + suffix;
      }
      used.add(nameKey(unique));
      update.run(unique, nameKey(unique), id);
    }
    // SQLite's NOCASE only knows ASCII, so uniqueness is enforced on a normalized copy.
    db.exec('CREATE UNIQUE INDEX profiles_name_key ON profiles (name_key)');
  },
];

/** Another player already uses the requested name. */
export class NameTakenError extends Error {}

interface SaveRow {
  highest_level: number;
  levels: string;
  zen_best_score: number;
  zen_best_level: number;
  score_attack_best: number;
  longest_chain: number;
  total_loops: number;
  settings: string;
  settings_updated_at: number;
  zen: string | null;
  zen_updated_at: number;
  reset_epoch: number;
}

const PROFILE_SQL = `
  SELECT p.id, p.name, p.cat_name AS catName, p.coat,
         p.created_at AS createdAt, p.last_played_at AS lastPlayedAt,
         COALESCE(s.highest_level, 1) AS highestLevel,
         COALESCE(s.total_stars, 0) AS totalStars,
         COALESCE(s.zen_best_score, 0) AS zenBestScore,
         COALESCE(s.score_attack_best, 0) AS scoreAttackBest
  FROM profiles p LEFT JOIN saves s ON s.profile_id = p.id`;

export class Store {
  private readonly db: Database.Database;

  /** `file` may be `:memory:` for tests. */
  constructor(file: string) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new Database(file);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 3000');
    this.migrate();
  }

  private migrate(): void {
    const current = this.db.pragma('user_version', { simple: true }) as number;
    if (current > MIGRATIONS.length) {
      throw new Error('The database was created by a newer version of Treat Time');
    }
    this.db.transaction(() => {
      for (const migration of MIGRATIONS.slice(current)) {
        if (typeof migration === 'string') this.db.exec(migration);
        else migration(this.db);
      }
      this.db.pragma(`user_version = ${MIGRATIONS.length}`);
    })();
  }

  isHealthy(): boolean {
    try {
      return this.db.prepare('SELECT 1 FROM profiles LIMIT 1').all() !== undefined;
    } catch {
      return false;
    }
  }

  close(): void {
    this.db.close();
  }

  listProfiles(): ProfileSummary[] {
    return this.db
      .prepare(`${PROFILE_SQL} ORDER BY p.last_played_at DESC, p.created_at DESC`)
      .all() as ProfileSummary[];
  }

  getProfile(id: string): ProfileSummary | null {
    const row = this.db.prepare(`${PROFILE_SQL} WHERE p.id = ?`).get(id);
    return (row as ProfileSummary | undefined) ?? null;
  }

  findProfileByName(name: string): ProfileSummary | null {
    const row = this.db.prepare(`${PROFILE_SQL} WHERE p.name_key = ?`).get(nameKey(name));
    return (row as ProfileSummary | undefined) ?? null;
  }

  /** Returns the existing profile, unchanged, when somebody already plays under this name. */
  findOrCreateProfile(input: ProfileInput): { profile: ProfileSummary; created: boolean } {
    const existing = this.findProfileByName(input.name);
    if (existing) return { profile: existing, created: false };
    const id = randomUUID();
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO profiles (id, name, name_key, cat_name, coat, created_at, last_played_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.name, nameKey(input.name), input.catName, input.coat, now, now);
    return { profile: this.getProfile(id)!, created: true };
  }

  updateProfile(id: string, patch: Partial<ProfileInput>): ProfileSummary | null {
    if (patch.name !== undefined) {
      const owner = this.findProfileByName(patch.name);
      if (owner && owner.id !== id) {
        throw new NameTakenError(`Somebody already plays as ${owner.name}`);
      }
    }
    this.db
      .prepare(
        `UPDATE profiles SET name = COALESCE(@name, name),
           name_key = COALESCE(@nameKey, name_key), cat_name = COALESCE(@catName, cat_name),
           coat = COALESCE(@coat, coat) WHERE id = @id`,
      )
      .run({
        id,
        name: patch.name ?? null,
        nameKey: patch.name === undefined ? null : nameKey(patch.name),
        catName: patch.catName ?? null,
        coat: patch.coat ?? null,
      });
    return this.getProfile(id);
  }

  deleteProfile(id: string): boolean {
    return this.db.prepare('DELETE FROM profiles WHERE id = ?').run(id).changes > 0;
  }

  /** Returns `null` for an unknown profile and an empty save for one that never played. */
  getSave(id: string): SaveData | null {
    if (!this.getProfile(id)) return null;
    const row = this.db.prepare('SELECT * FROM saves WHERE profile_id = ?').get(id) as
      | SaveRow
      | undefined;
    if (!row) return emptySave();
    return {
      progress: { highestLevel: row.highest_level, levels: JSON.parse(row.levels) },
      endless: {
        zenBestScore: row.zen_best_score,
        zenBestLevel: row.zen_best_level,
        scoreAttackBest: row.score_attack_best,
        longestChain: row.longest_chain,
        totalLoops: row.total_loops,
      },
      settings: JSON.parse(row.settings),
      settingsUpdatedAt: row.settings_updated_at,
      zen: row.zen === null ? null : JSON.parse(row.zen),
      zenUpdatedAt: row.zen_updated_at,
      resetEpoch: row.reset_epoch,
    };
  }

  /** Merges `input` into the stored save, so a stale device can never erase progress. */
  putSave(id: string, input: SaveInput): SaveData | null {
    return this.db.transaction(() => {
      const existing = this.getSave(id);
      if (!existing) return null;
      const save = mergeSaves(existing, input);
      this.writeSave(id, save);
      this.db.prepare('UPDATE profiles SET last_played_at = ? WHERE id = ?').run(Date.now(), id);
      return save;
    })();
  }

  /**
   * Clears levels, stars, records and the Zen board but keeps the settings. The new epoch makes
   * every device drop its own copy instead of merging it back in.
   */
  resetProgress(id: string): SaveData | null {
    return this.db.transaction(() => {
      const existing = this.getSave(id);
      if (!existing) return null;
      const save: SaveData = {
        ...emptySave(),
        settings: existing.settings,
        settingsUpdatedAt: existing.settingsUpdatedAt,
        resetEpoch: existing.resetEpoch + 1,
      };
      this.writeSave(id, save);
      return save;
    })();
  }

  private writeSave(id: string, save: SaveData): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO saves (
           profile_id, highest_level, total_stars, levels, zen_best_score, zen_best_level,
           score_attack_best, longest_chain, total_loops, settings, settings_updated_at,
           zen, zen_updated_at, reset_epoch, updated_at
         ) VALUES (
           @id, @highestLevel, @totalStars, @levels, @zenBestScore, @zenBestLevel,
           @scoreAttackBest, @longestChain, @totalLoops, @settings, @settingsUpdatedAt,
           @zen, @zenUpdatedAt, @resetEpoch, @now
         )`,
      )
      .run({
        id,
        highestLevel: save.progress.highestLevel,
        totalStars: totalStars(save),
        levels: JSON.stringify(save.progress.levels),
        ...save.endless,
        settings: JSON.stringify(save.settings),
        settingsUpdatedAt: save.settingsUpdatedAt,
        zen: save.zen === null ? null : JSON.stringify(save.zen),
        zenUpdatedAt: save.zenUpdatedAt,
        resetEpoch: save.resetEpoch,
        now: Date.now(),
      });
  }

  // ---------------------------------------------------------------- devices

  /** Profile this device plays as. Counts as a visit. */
  touchDevice(token: string): string | null {
    const row = this.db
      .prepare('UPDATE device_links SET last_seen_at = ? WHERE device_token = ? RETURNING profile_id')
      .get(new Date().toISOString(), token) as { profile_id: string } | undefined;
    return row?.profile_id ?? null;
  }

  linkDevice(token: string, profileId: string, label: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO device_links (device_token, profile_id, device_label, created_at, last_seen_at)
         VALUES (@token, @profileId, @label, @now, @now)
         ON CONFLICT (device_token) DO UPDATE SET
           profile_id = @profileId, device_label = @label, last_seen_at = @now`,
      )
      .run({ token, profileId, label, now });
  }

  unlinkDevice(token: string): void {
    this.db.prepare('DELETE FROM device_links WHERE device_token = ?').run(token);
  }

  /** Returns the number of devices that must pick a player again. */
  unlinkAllDevices(profileId: string): number {
    return this.db.prepare('DELETE FROM device_links WHERE profile_id = ?').run(profileId).changes;
  }

  listAdminProfiles(): AdminProfile[] {
    const levels = this.db.prepare('SELECT zen_best_level FROM saves WHERE profile_id = ?').pluck();
    const links = this.db.prepare(
      `SELECT device_label AS label, created_at AS createdAt, last_seen_at AS lastSeenAt
       FROM device_links WHERE profile_id = ? ORDER BY last_seen_at DESC`,
    );
    return this.listProfiles().map((profile) => {
      const devices = links.all(profile.id) as AdminProfile['devices'];
      return {
        ...profile,
        zenBestLevel: (levels.get(profile.id) as number | undefined) ?? 0,
        lastActiveAt: Math.max(
          profile.lastPlayedAt,
          ...devices.map((device) => Date.parse(device.lastSeenAt)),
        ),
        devices,
      };
    });
  }
}
