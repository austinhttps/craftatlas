import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { getDb } from "../src/db";
import { seeds } from "../src/db/schema";
import {
  DEFAULT_STRUCTURE_MASK,
  STRUCTURE_BY_ID,
  getMcVersionEnum,
  loHiToSignedSeed,
  seedToLoHi,
} from "../src/lib/mc-constants";

async function main() {
  const count = Number(process.argv[2] ?? 20);
  const wasmJsPath = path.join(process.cwd(), "public", "wasm", "cubiomes.js");
  const factory = (await import(pathToFileURL(wasmJsPath).href)).default;
  const mod = await factory({
    locateFile: (file: string) => path.join(process.cwd(), "public", "wasm", file),
  });
  mod._init_wrapper();

  const mc = getMcVersionEnum("1.21");
  const spawnPtr = mod._malloc(8);
  const structPtr = mod._malloc(512 * 3 * 4);

  const batch = [];
  for (let i = 0; i < count; i++) {
    const buf = crypto.randomBytes(8);
    const lo = buf.readUInt32LE(0);
    const hi = buf.readUInt32LE(4);
    const seed = loHiToSignedSeed(lo, hi);
    const [sLo, sHi] = seedToLoHi(seed);

    mod._get_spawn_pos(mc, sLo, sHi, spawnPtr);
    const spawnX = mod.HEAP32[(spawnPtr >> 2) + 0];
    const spawnZ = mod.HEAP32[(spawnPtr >> 2) + 1];

    // Sample 9 points around spawn for biome tags
    const biomeSet = new Set<string>();
    for (let dx = -512; dx <= 512; dx += 512) {
      for (let dz = -512; dz <= 512; dz += 512) {
        const bid = mod._get_biome_at_pos(mc, 0, sLo, sHi, 1, spawnX + dx, 64, spawnZ + dz);
        const name = mod.UTF8ToString(mod._get_biome_name(mc, bid));
        if (name && name !== "unknown") biomeSet.add(name);
      }
    }

    const sCount = mod._get_structures_in_box(
      mc,
      0,
      sLo,
      sHi,
      spawnX - 750,
      spawnZ - 750,
      spawnX + 750,
      spawnZ + 750,
      DEFAULT_STRUCTURE_MASK,
      structPtr,
      512
    );
    const structSet = new Set<string>();
    const sBase = structPtr >> 2;
    for (let k = 0; k < sCount; k++) {
      const stId = mod.HEAP32[sBase + k * 3];
      const meta = STRUCTURE_BY_ID.get(stId);
      if (meta) structSet.add(meta.key);
    }

    batch.push({
      seedStr: seed.toString(),
      mcVersion: "1.21",
      spawnX,
      spawnZ,
      biomeTags: JSON.stringify(Array.from(biomeSet)),
      structureTags: JSON.stringify(Array.from(structSet)),
      title: `Indexed Seed #${i + 1}`,
      description: `Auto-indexed around spawn (${spawnX}, ${spawnZ}).`,
      createdAt: Date.now(),
    });
  }

  mod._free(spawnPtr);
  mod._free(structPtr);

  await getDb().insert(seeds).values(batch);
  console.log(`Indexed ${batch.length} seeds into SQLite.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
