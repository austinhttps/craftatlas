import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

let cachedDb: BetterSQLite3Database<typeof schema> | null = null;

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (cachedDb) return cachedDb;

  const dataDir = path.join(process.cwd(), "data");
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, "mcseed.db");
  const sqlite = new Database(dbPath, { timeout: 5000 });
  sqlite.pragma("busy_timeout = 5000");
  try {
    sqlite.pragma("journal_mode = WAL");
  } catch {
    // Ignore WAL lock contention during parallel worker startup
  }

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS seeds (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      seed_str TEXT NOT NULL,
      mc_version TEXT NOT NULL DEFAULT '1.21',
      spawn_x INTEGER NOT NULL,
      spawn_z INTEGER NOT NULL,
      biome_tags TEXT NOT NULL,
      structure_tags TEXT NOT NULL,
      title TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS seeds_version_idx ON seeds(mc_version);
    CREATE INDEX IF NOT EXISTS seeds_seed_str_idx ON seeds(seed_str);

    CREATE TABLE IF NOT EXISTS saved_maps (
      id TEXT PRIMARY KEY,
      seed_str TEXT NOT NULL,
      mc_version TEXT NOT NULL DEFAULT '1.21',
      dimension TEXT NOT NULL DEFAULT 'overworld',
      center_x INTEGER NOT NULL DEFAULT 0,
      center_z INTEGER NOT NULL DEFAULT 0,
      zoom INTEGER NOT NULL DEFAULT 2,
      pins_json TEXT NOT NULL DEFAULT '[]',
      created_at INTEGER NOT NULL
    );
  `);

  cachedDb = drizzle(sqlite, { schema });
  return cachedDb;
}
