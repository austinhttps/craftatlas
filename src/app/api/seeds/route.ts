import { NextRequest, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { seeds } from "@/db/schema";

const INITIAL_SEEDS = [
  {
    seedStr: "-4172144997902289642",
    mcVersion: "1.21",
    spawnX: 0,
    spawnZ: 0,
    biomeTags: JSON.stringify(["cherry_grove", "meadow", "plains", "forest"]),
    structureTags: JSON.stringify(["village", "ancient_city", "ruined_portal"]),
    title: "Cherry Blossom Valley & Ancient City",
    description: "Scenic meadow & cherry grove ring near spawn with an ancient city underneath.",
  },
  {
    seedStr: "3227028068011494221",
    mcVersion: "1.21",
    spawnX: 16,
    spawnZ: -32,
    biomeTags: JSON.stringify(["mushroom_fields", "warm_ocean", "jungle"]),
    structureTags: JSON.stringify(["monument", "shipwreck", "trail_ruins"]),
    title: "Spawn Ocean & Mushroom Island",
    description: "Rare mushroom fields island within easy boating distance of spawn.",
  },
  {
    seedStr: "-1234567890123456789",
    mcVersion: "1.21",
    spawnX: -48,
    spawnZ: 64,
    biomeTags: JSON.stringify(["pale_garden", "dark_forest", "plains"]),
    structureTags: JSON.stringify(["mansion", "village", "trial_chambers"]),
    title: "Pale Garden & Woodland Mansion",
    description: "Dark forest and Pale Garden near spawn with a nearby village and trial chambers.",
  },
  {
    seedStr: "8675309",
    mcVersion: "1.21",
    spawnX: 0,
    spawnZ: 16,
    biomeTags: JSON.stringify(["desert", "badlands", "savanna"]),
    structureTags: JSON.stringify(["desert_pyramid", "village", "outpost"]),
    title: "Desert Oasis & Twin Temples",
    description: "Classic speedrun-friendly desert & savanna spawn with multiple nearby structures.",
  },
  {
    seedStr: "404",
    mcVersion: "1.21",
    spawnX: 32,
    spawnZ: -16,
    biomeTags: JSON.stringify(["jagged_peaks", "snowy_slopes", "taiga"]),
    structureTags: JSON.stringify(["igloo", "ancient_city", "village"]),
    title: "Alpine Jagged Peaks",
    description: "Dramatic high-altitude mountain peaks overlooking a taiga village.",
  },
  {
    seedStr: "1000000000001",
    mcVersion: "1.21",
    spawnX: -16,
    spawnZ: 48,
    biomeTags: JSON.stringify(["mangrove_swamp", "swamp", "bamboo_jungle"]),
    structureTags: JSON.stringify(["swamp_hut", "jungle_pyramid", "ruined_portal"]),
    title: "Mangrove & Bamboo Basin",
    description: "Lush tropical wetlands with witch huts and jungle temples nearby.",
  },
];

async function ensureSeeded() {
  const db = getDb();
  const existing = await db.select().from(seeds).limit(1);
  if (existing.length === 0) {
    const now = Date.now();
    await db.insert(seeds).values(
      INITIAL_SEEDS.map((s) => ({
        ...s,
        createdAt: now,
      }))
    );
  }
}

export async function GET(req: NextRequest) {
  await ensureSeeded();

  const q = (req.nextUrl.searchParams.get("q") ?? "").toLowerCase().trim();
  const biome = (req.nextUrl.searchParams.get("biome") ?? "").toLowerCase().trim();
  const struct = (req.nextUrl.searchParams.get("struct") ?? "").toLowerCase().trim();

  const all = await getDb().select().from(seeds).orderBy(desc(seeds.id)).limit(200);

  const filtered = all.filter((row) => {
    if (biome) {
      const tags: string[] = JSON.parse(row.biomeTags || "[]");
      if (!tags.some((t) => t.toLowerCase().includes(biome))) return false;
    }
    if (struct) {
      const tags: string[] = JSON.parse(row.structureTags || "[]");
      if (!tags.some((t) => t.toLowerCase().includes(struct))) return false;
    }
    if (q) {
      const hay = `${row.seedStr} ${row.title} ${row.description} ${row.biomeTags} ${row.structureTags}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return NextResponse.json({ seeds: filtered });
}
