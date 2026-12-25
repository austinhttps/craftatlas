export interface StructurePoint {
  type: number;
  x: number;
  z: number;
}

export interface TileResult {
  rgba: Uint8ClampedArray;
  biomes: Int32Array;
  size: number;
}

export interface HeightMeshResult {
  heights: Float32Array;
  rgba: Uint8ClampedArray;
  biomes: Int32Array;
  size: number;
}

export interface StructureConstraint {
  type: number;
  x: number;
  z: number;
  tolerance: number;
}

export interface SlimeConstraint {
  chunkX: number;
  chunkZ: number;
  isSlime: boolean;
}

export interface BiomeConstraint {
  biomeId: number;
  x: number;
  z: number;
}

export type WorkerRequest =
  | {
      id: number;
      type: "RENDER_TILE";
      mc: number;
      dim: number;
      seedLo: number;
      seedHi: number;
      scale: number;
      areaX: number;
      areaZ: number;
      size: number;
    }
  | {
      id: number;
      type: "RENDER_HEIGHT_MESH";
      mc: number;
      dim: number;
      seedLo: number;
      seedHi: number;
      areaX: number;
      areaZ: number;
      size: number;
    }
  | {
      id: number;
      type: "GET_STRUCTURES";
      mc: number;
      dim: number;
      seedLo: number;
      seedHi: number;
      minX: number;
      minZ: number;
      maxX: number;
      maxZ: number;
      structMask: number;
    }
  | {
      id: number;
      type: "GET_SPAWN_AND_STRONGHOLDS";
      mc: number;
      seedLo: number;
      seedHi: number;
      strongholdCount: number;
    }
  | {
      id: number;
      type: "GET_BIOME_AT";
      mc: number;
      dim: number;
      seedLo: number;
      seedHi: number;
      x: number;
      y: number;
      z: number;
    }
  | {
      id: number;
      type: "FIND_LOW20_PREFIXES";
      mc: number;
      structs: StructureConstraint[];
    }
  | {
      id: number;
      type: "SCAN_48BIT_BATCH";
      mc: number;
      low20: number;
      hiStart: number;
      hiCount: number;
      structs: StructureConstraint[];
      slimes: SlimeConstraint[];
    }
  | {
      id: number;
      type: "VERIFY_64BIT";
      mc: number;
      s48Lo: number;
      s48Hi: number;
      biomes: BiomeConstraint[];
    };

export type WorkerResponse =
  | {
      id: number;
      ok: true;
      type: "RENDER_TILE";
      rgbaBuffer: ArrayBuffer;
      biomeBuffer: ArrayBuffer;
      size: number;
    }
  | {
      id: number;
      ok: true;
      type: "RENDER_HEIGHT_MESH";
      heightBuffer: ArrayBuffer;
      rgbaBuffer: ArrayBuffer;
      biomeBuffer: ArrayBuffer;
      size: number;
    }
  | {
      id: number;
      ok: true;
      type: "GET_STRUCTURES";
      structures: StructurePoint[];
    }
  | {
      id: number;
      ok: true;
      type: "GET_SPAWN_AND_STRONGHOLDS";
      spawn: { x: number; z: number };
      strongholds: { x: number; z: number }[];
    }
  | {
      id: number;
      ok: true;
      type: "GET_BIOME_AT";
      biomeId: number;
      biomeName: string;
    }
  | {
      id: number;
      ok: true;
      type: "FIND_LOW20_PREFIXES";
      prefixes: number[];
    }
  | {
      id: number;
      ok: true;
      type: "SCAN_48BIT_BATCH";
      seedsLoHi: number[];
    }
  | {
      id: number;
      ok: true;
      type: "VERIFY_64BIT";
      seedsLoHi: number[];
    }
  | {
      id: number;
      ok: false;
      error: string;
    };
