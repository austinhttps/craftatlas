import { sqliteTable, text, integer, index } from "drizzle-orm/sqlite-core";

export const seeds = sqliteTable(
  "seeds",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    seedStr: text("seed_str").notNull(),
    mcVersion: text("mc_version").notNull().default("1.21"),
    spawnX: integer("spawn_x").notNull(),
    spawnZ: integer("spawn_z").notNull(),
    biomeTags: text("biome_tags").notNull(), // JSON array of biome names near spawn
    structureTags: text("structure_tags").notNull(), // JSON array of nearby structures
    title: text("title").notNull().default(""),
    description: text("description").notNull().default(""),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    index("seeds_version_idx").on(table.mcVersion),
    index("seeds_seed_str_idx").on(table.seedStr),
  ]
);

export const savedMaps = sqliteTable("saved_maps", {
  id: text("id").primaryKey(),
  seedStr: text("seed_str").notNull(),
  mcVersion: text("mc_version").notNull().default("1.21"),
  dimension: text("dimension").notNull().default("overworld"),
  centerX: integer("center_x").notNull().default(0),
  centerZ: integer("center_z").notNull().default(0),
  zoom: integer("zoom").notNull().default(2),
  pinsJson: text("pins_json").notNull().default("[]"),
  createdAt: integer("created_at").notNull(),
});

export type SeedRecord = typeof seeds.$inferSelect;
export type SavedMapRecord = typeof savedMaps.$inferSelect;
