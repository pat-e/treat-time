import Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  emptySave,
  mergeSaves,
  totalStars,
  type ProfileInput,
  type ProfileSummary,
  type SaveData,
  type SaveInput,
} from './saveSchema.js';

/** Ordered schema migrations; `PRAGMA user_version` records how many have been applied. */
const MIGRATIONS = [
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
];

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
      for (let v = current; v < MIGRATIONS.length; v++) this.db.exec(MIGRATIONS[v]);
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

  createProfile(input: ProfileInput): ProfileSummary {
    const id = randomUUID();
    const now = Date.now();
    this.db
      .prepare(
        `INSERT INTO profiles (id, name, cat_name, coat, created_at, last_played_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(id, input.name, input.catName, input.coat, now, now);
    return this.getProfile(id)!;
  }

  updateProfile(id: string, patch: Partial<ProfileInput>): ProfileSummary | null {
    this.db
      .prepare(
        `UPDATE profiles SET name = COALESCE(@name, name), cat_name = COALESCE(@catName, cat_name),
           coat = COALESCE(@coat, coat) WHERE id = @id`,
      )
      .run({
        id,
        name: patch.name ?? null,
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
    };
  }

  /** Merges `input` into the stored save, so a stale device can never erase progress. */
  putSave(id: string, input: SaveInput): SaveData | null {
    return this.db.transaction(() => {
      const existing = this.getSave(id);
      if (!existing) return null;
      const save = mergeSaves(existing, input);
      const now = Date.now();
      this.db
        .prepare(
          `INSERT OR REPLACE INTO saves (
             profile_id, highest_level, total_stars, levels, zen_best_score, zen_best_level,
             score_attack_best, longest_chain, total_loops, settings, settings_updated_at,
             zen, zen_updated_at, updated_at
           ) VALUES (
             @id, @highestLevel, @totalStars, @levels, @zenBestScore, @zenBestLevel,
             @scoreAttackBest, @longestChain, @totalLoops, @settings, @settingsUpdatedAt,
             @zen, @zenUpdatedAt, @now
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
          now,
        });
      this.db.prepare('UPDATE profiles SET last_played_at = ? WHERE id = ?').run(now, id);
      return save;
    })();
  }
}
