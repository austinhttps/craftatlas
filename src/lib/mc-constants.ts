export const MC_VERSIONS = [
  { id: "26.4", label: "Java 26.4", enumVal: 28 },
  { id: "26.3", label: "Java 26.3", enumVal: 28 },
  { id: "26.2", label: "Java 26.2", enumVal: 28 },
  { id: "26.1", label: "Java 26.1", enumVal: 28 },
  { id: "1.21.11", label: "Java 1.21.11", enumVal: 28 },
  { id: "1.21.10", label: "Java 1.21.10", enumVal: 28 },
  { id: "1.21.9", label: "Java 1.21.9", enumVal: 28 },
  { id: "1.21.8", label: "Java 1.21.8", enumVal: 28 },
  { id: "1.21.7", label: "Java 1.21.7", enumVal: 28 },
  { id: "1.21.6", label: "Java 1.21.6", enumVal: 28 },
  { id: "1.21.5", label: "Java 1.21.5", enumVal: 28 },
  { id: "1.21.4", label: "Java 1.21.4", enumVal: 28 },
  { id: "1.21.3", label: "Java 1.21.3", enumVal: 27 },
  { id: "1.21.2", label: "Java 1.21.2", enumVal: 27 },
  { id: "1.21.1", label: "Java 1.21.1", enumVal: 26 },
  { id: "1.21", label: "Java 1.21", enumVal: 26 },
  { id: "1.20.6", label: "Java 1.20.6", enumVal: 25 },
  { id: "1.20.5", label: "Java 1.20.5", enumVal: 25 },
  { id: "1.20.4", label: "Java 1.20.4", enumVal: 25 },
  { id: "1.20.3", label: "Java 1.20.3", enumVal: 25 },
  { id: "1.20.2", label: "Java 1.20.2", enumVal: 25 },
  { id: "1.20.1", label: "Java 1.20.1", enumVal: 25 },
  { id: "1.20", label: "Java 1.20", enumVal: 25 },
  { id: "1.19.4", label: "Java 1.19.4", enumVal: 24 },
  { id: "1.19.3", label: "Java 1.19.3", enumVal: 24 },
  { id: "1.19.2", label: "Java 1.19.2", enumVal: 23 },
  { id: "1.19.1", label: "Java 1.19.1", enumVal: 23 },
  { id: "1.19", label: "Java 1.19", enumVal: 23 },
  { id: "1.18.2", label: "Java 1.18.2", enumVal: 22 },
  { id: "1.18.1", label: "Java 1.18.1", enumVal: 22 },
  { id: "1.18", label: "Java 1.18", enumVal: 22 },
  { id: "1.17.1", label: "Java 1.17.1", enumVal: 21 },
  { id: "1.17", label: "Java 1.17", enumVal: 21 },
  { id: "1.16.5", label: "Java 1.16.5", enumVal: 20 },
  { id: "1.16.4", label: "Java 1.16.4", enumVal: 20 },
  { id: "1.16.3", label: "Java 1.16.3", enumVal: 20 },
  { id: "1.16.2", label: "Java 1.16.2", enumVal: 20 },
  { id: "1.16.1", label: "Java 1.16.1", enumVal: 19 },
  { id: "1.16", label: "Java 1.16", enumVal: 19 },
  { id: "1.15", label: "Java 1.15.2", enumVal: 18 },
  { id: "1.14", label: "Java 1.14.4", enumVal: 17 },
  { id: "1.13", label: "Java 1.13.2", enumVal: 16 },
  { id: "1.12", label: "Java 1.12.2", enumVal: 15 },
  { id: "1.11", label: "Java 1.11.2", enumVal: 14 },
  { id: "1.10", label: "Java 1.10.2", enumVal: 13 },
  { id: "1.9", label: "Java 1.9.4", enumVal: 12 },
  { id: "1.8", label: "Java 1.8.9", enumVal: 11 },
  { id: "1.7", label: "Java 1.7.10", enumVal: 10 },
  { id: "1.6", label: "Java 1.6.4", enumVal: 9 },
  { id: "1.5", label: "Java 1.5.2", enumVal: 8 },
  { id: "1.4", label: "Java 1.4.7", enumVal: 7 },
  { id: "1.3", label: "Java 1.3.2", enumVal: 6 },
  { id: "1.2", label: "Java 1.2.5", enumVal: 5 },
  { id: "1.1", label: "Java 1.1.0", enumVal: 4 },
  { id: "1.0", label: "Java 1.0.0", enumVal: 3 },
  { id: "b1.8", label: "Java Beta 1.8", enumVal: 2 },
  { id: "b1.7", label: "Java Beta 1.7", enumVal: 1 },
] as const;

export type McVersionId = (typeof MC_VERSIONS)[number]["id"];

export function getMcVersionEnum(id: string): number {
  const found = MC_VERSIONS.find((v) => v.id === id);
  return found ? found.enumVal : 28; // MC_1_21
}

export const DIMENSIONS = {
  overworld: { id: "overworld", label: "Overworld", enumVal: 0 },
  nether: { id: "nether", label: "Nether", enumVal: -1 },
  end: { id: "end", label: "The End", enumVal: 1 },
} as const;

export type DimensionId = keyof typeof DIMENSIONS;

// Matches enum StructureType in cubiomes/finders.h
export const STRUCTURE_TYPES = [
  { id: 5, key: "village", name: "Village", dim: "overworld", color: "#d97706", short: "V" },
  { id: 1, key: "desert_pyramid", name: "Desert Pyramid", dim: "overworld", color: "#eab308", short: "DP" },
  { id: 2, key: "jungle_pyramid", name: "Jungle Temple", dim: "overworld", color: "#16a34a", short: "JT" },
  { id: 3, key: "swamp_hut", name: "Witch Hut", dim: "overworld", color: "#7c3aed", short: "WH" },
  { id: 4, key: "igloo", name: "Igloo", dim: "overworld", color: "#e0f2fe", short: "IG" },
  { id: 6, key: "ocean_ruin", name: "Ocean Ruin", dim: "overworld", color: "#0284c7", short: "OR" },
  { id: 7, key: "shipwreck", name: "Shipwreck", dim: "overworld", color: "#92400e", short: "SW" },
  { id: 8, key: "monument", name: "Ocean Monument", dim: "overworld", color: "#0d9488", short: "OM" },
  { id: 9, key: "mansion", name: "Woodland Mansion", dim: "overworld", color: "#78350f", short: "WM" },
  { id: 10, key: "outpost", name: "Pillager Outpost", dim: "overworld", color: "#475569", short: "PO" },
  { id: 11, key: "ruined_portal", name: "Ruined Portal", dim: "overworld", color: "#9333ea", short: "RP" },
  { id: 13, key: "ancient_city", name: "Ancient City", dim: "overworld", color: "#06b6d4", short: "AC" },
  { id: 14, key: "treasure", name: "Buried Treasure", dim: "overworld", color: "#f59e0b", short: "BT" },
  { id: 23, key: "trail_ruins", name: "Trail Ruins", dim: "overworld", color: "#b45309", short: "TR" },
  { id: 24, key: "trial_chambers", name: "Trial Chambers", dim: "overworld", color: "#ea580c", short: "TC" },
  { id: 12, key: "ruined_portal_nether", name: "Ruined Portal (Nether)", dim: "nether", color: "#a855f7", short: "RP" },
  { id: 18, key: "fortress", name: "Nether Fortress", dim: "nether", color: "#991b1b", short: "NF" },
  { id: 19, key: "bastion", name: "Bastion Remnant", dim: "nether", color: "#52525b", short: "BR" },
  { id: 20, key: "end_city", name: "End City", dim: "end", color: "#c084fc", short: "EC" },
] as const;

export const STRUCTURE_BY_ID = new Map<number, (typeof STRUCTURE_TYPES)[number]>(
  STRUCTURE_TYPES.map((s) => [s.id, s])
);

export const DEFAULT_STRUCTURE_MASK =
  (1 << 5) | // Village
  (1 << 1) | // Desert Pyramid
  (1 << 2) | // Jungle Temple
  (1 << 3) | // Witch Hut
  (1 << 4) | // Igloo
  (1 << 7) | // Shipwreck
  (1 << 8) | // Monument
  (1 << 9) | // Mansion
  (1 << 10) | // Outpost
  (1 << 11) | // Ruined Portal
  (1 << 13) | // Ancient City
  (1 << 14) | // Treasure
  (1 << 24) | // Trial Chambers
  (1 << 18) | // Fortress
  (1 << 19) | // Bastion
  (1 << 20); // End City

// Common 1.18+ Overworld biomes (subset for Seed Cracker & Finder UI)
export const COMMON_BIOMES = [
  { id: 1, name: "Plains" },
  { id: 2, name: "Desert" },
  { id: 3, name: "Windswept Hills" },
  { id: 4, name: "Forest" },
  { id: 5, name: "Taiga" },
  { id: 6, name: "Swamp" },
  { id: 7, name: "River" },
  { id: 12, name: "Snowy Plains" },
  { id: 14, name: "Mushroom Fields" },
  { id: 16, name: "Beach" },
  { id: 21, name: "Jungle" },
  { id: 27, name: "Birch Forest" },
  { id: 29, name: "Dark Forest" },
  { id: 30, name: "Snowy Taiga" },
  { id: 32, name: "Old Growth Pine Taiga" },
  { id: 35, name: "Savanna" },
  { id: 37, name: "Badlands" },
  { id: 129, name: "Sunflower Plains" },
  { id: 132, name: "Flower Forest" },
  { id: 140, name: "Ice Spikes" },
  { id: 168, name: "Bamboo Jungle" },
  { id: 177, name: "Meadow" },
  { id: 178, name: "Grove" },
  { id: 179, name: "Snowy Slopes" },
  { id: 180, name: "Frozen Peaks" },
  { id: 181, name: "Jagged Peaks" },
  { id: 182, name: "Stony Peaks" },
  { id: 184, name: "Mangrove Swamp" },
  { id: 185, name: "Cherry Grove" },
  { id: 186, name: "Pale Garden" },
  { id: 0, name: "Ocean" },
  { id: 24, name: "Deep Ocean" },
  { id: 44, name: "Warm Ocean" },
  { id: 45, name: "Lukewarm Ocean" },
  { id: 46, name: "Cold Ocean" },
  { id: 10, name: "Frozen Ocean" },
] as const;

/**
 * Parses a Minecraft Java seed string (either signed 64-bit integer or text via Java String.hashCode()).
 */
export function parseSeedInput(raw: string): bigint {
  const trimmed = raw.trim();
  if (!trimmed) return 0n;

  if (/^-?\d+$/.test(trimmed)) {
    try {
      // Wrap to signed 64-bit integer
      return BigInt.asIntN(64, BigInt(trimmed));
    } catch {
      // Fall back to hashCode if out of range
    }
  }

  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = (Math.imul(31, hash) + trimmed.charCodeAt(i)) | 0;
  }
  return BigInt(hash);
}

/**
 * Converts a signed/unsigned 64-bit BigInt to unsigned [lo, hi] 32-bit integers for WASM.
 */
export function seedToLoHi(seed: bigint): [number, number] {
  const u64 = BigInt.asUintN(64, seed);
  const lo = Number(u64 & 0xffffffffn);
  const hi = Number((u64 >> 32n) & 0xffffffffn);
  return [lo, hi];
}

export function loHiToSignedSeed(lo: number, hi: number): bigint {
  const u64 = (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
  return BigInt.asIntN(64, u64);
}

export function generateRandomSeed(): bigint {
  const arr = new Uint32Array(2);
  crypto.getRandomValues(arr);
  return loHiToSignedSeed(arr[0], arr[1]);
}

/**
 * Parses Minecraft F3+C `/execute in <dim> run tp @s <x> <y> <z> ...` or raw `x, z` coordinates.
 */
export function parseCoordinateInput(input: string): {
  x: number;
  z: number;
  dim?: DimensionId;
} | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const f3c = trimmed.match(
    /\/execute\s+in\s+minecraft:(overworld|the_nether|the_end)\s+run\s+tp\s+\S+\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/i
  );
  if (f3c) {
    const dimMap: Record<string, DimensionId> = {
      overworld: "overworld",
      the_nether: "nether",
      the_end: "end",
    };
    return {
      dim: dimMap[f3c[1].toLowerCase()],
      x: Math.round(parseFloat(f3c[2])),
      z: Math.round(parseFloat(f3c[4])),
    };
  }

  const pair = trimmed.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
  if (pair) {
    return {
      x: Math.round(parseFloat(pair[1])),
      z: Math.round(parseFloat(pair[2])),
    };
  }

  return null;
}
