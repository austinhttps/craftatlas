/// <reference lib="webworker" />

import type { WorkerRequest, WorkerResponse } from "../lib/wasm-types";

interface CubiomesModule {
  _malloc(bytes: number): number;
  _free(ptr: number): void;
  _init_wrapper(): void;
  _get_biome_name(mc: number, id: number): number;
  _render_biome_tile(
    mc: number,
    dim: number,
    seedLo: number,
    seedHi: number,
    scale: number,
    areaX: number,
    areaZ: number,
    size: number,
    rgbaOut: number,
    biomeOut: number
  ): number;
  _render_height_mesh(
    mc: number,
    dim: number,
    seedLo: number,
    seedHi: number,
    areaX: number,
    areaZ: number,
    size: number,
    heightOut: number,
    rgbaOut: number,
    biomeOut: number
  ): number;
  _get_biome_at_pos(
    mc: number,
    dim: number,
    seedLo: number,
    seedHi: number,
    scale: number,
    x: number,
    y: number,
    z: number
  ): number;
  _get_structures_in_box(
    mc: number,
    dim: number,
    seedLo: number,
    seedHi: number,
    minX: number,
    minZ: number,
    maxX: number,
    maxZ: number,
    structMask: number,
    outTriples: number,
    maxOut: number
  ): number;
  _get_spawn_pos(mc: number, seedLo: number, seedHi: number, outXz: number): void;
  _get_strongholds_pos(
    mc: number,
    seedLo: number,
    seedHi: number,
    maxCount: number,
    outXz: number
  ): number;
  _find_low20_prefixes(
    mc: number,
    structsPtr: number,
    numStructs: number,
    outPrefixesPtr: number,
    maxOut: number
  ): number;
  _scan_48bit_batch(
    mc: number,
    low20: number,
    hiStart: number,
    hiCount: number,
    structsPtr: number,
    numStructs: number,
    slimesPtr: number,
    numSlimes: number,
    outSeedsPtr: number,
    maxOut: number
  ): number;
  _verify_64bit_from_48(
    mc: number,
    s48Lo: number,
    s48Hi: number,
    biomesPtr: number,
    numBiomes: number,
    outSeedsPtr: number,
    maxOut: number
  ): number;
  UTF8ToString(ptr: number): string;
  HEAPU8: Uint8Array;
  HEAP32: Int32Array;
  HEAPU32: Uint32Array;
  HEAPF32: Float32Array;
}

const WASM_CACHE_VERSION = "3";
let modPromise: Promise<CubiomesModule> | null = null;

async function getModule(): Promise<CubiomesModule> {
  if (!modPromise) {
    modPromise = (async () => {
      const url = `${self.location.origin}/wasm/cubiomes.js?v=${WASM_CACHE_VERSION}`;
      const factory = (await import(/* webpackIgnore: true */ url)).default as (
        opts?: Record<string, unknown>
      ) => Promise<CubiomesModule>;
      const mod = await factory({
        locateFile: (file: string) =>
          `${self.location.origin}/wasm/${file}?v=${WASM_CACHE_VERSION}`,
      });
      mod._init_wrapper();
      return mod;
    })();
  }
  return modPromise;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    const mod = await getModule();

    if (req.type === "RENDER_TILE") {
      const total = req.size * req.size;
      const rgbaPtr = mod._malloc(total * 4);
      const biomePtr = mod._malloc(total * 4);
      try {
        const err = mod._render_biome_tile(
          req.mc,
          req.dim,
          req.seedLo >>> 0,
          req.seedHi >>> 0,
          req.scale,
          req.areaX | 0,
          req.areaZ | 0,
          req.size | 0,
          rgbaPtr,
          biomePtr
        );
        if (err !== 0) {
          throw new Error(`genBiomes failed with code ${err}`);
        }
        const rgbaCopy = mod.HEAPU8.slice(rgbaPtr, rgbaPtr + total * 4).buffer;
        const biomeCopy = mod.HEAP32.slice(
          biomePtr >> 2,
          (biomePtr >> 2) + total
        ).buffer;

        const res: WorkerResponse = {
          id: req.id,
          ok: true,
          type: "RENDER_TILE",
          rgbaBuffer: rgbaCopy,
          biomeBuffer: biomeCopy,
          size: req.size,
        };
        self.postMessage(res, [rgbaCopy, biomeCopy]);
      } finally {
        mod._free(rgbaPtr);
        mod._free(biomePtr);
      }
      return;
    }

    if (req.type === "RENDER_HEIGHT_MESH") {
      const total = req.size * req.size;
      const heightPtr = mod._malloc(total * 4);
      const rgbaPtr = mod._malloc(total * 4);
      const biomePtr = mod._malloc(total * 4);
      try {
        const err = mod._render_height_mesh(
          req.mc,
          req.dim,
          req.seedLo >>> 0,
          req.seedHi >>> 0,
          req.areaX | 0,
          req.areaZ | 0,
          req.size | 0,
          heightPtr,
          rgbaPtr,
          biomePtr
        );
        if (err !== 0) {
          throw new Error(`render_height_mesh failed with code ${err}`);
        }
        const heightCopy = mod.HEAPF32.slice(
          heightPtr >> 2,
          (heightPtr >> 2) + total
        ).buffer;
        const rgbaCopy = mod.HEAPU8.slice(rgbaPtr, rgbaPtr + total * 4).buffer;
        const biomeCopy = mod.HEAP32.slice(
          biomePtr >> 2,
          (biomePtr >> 2) + total
        ).buffer;

        const res: WorkerResponse = {
          id: req.id,
          ok: true,
          type: "RENDER_HEIGHT_MESH",
          heightBuffer: heightCopy,
          rgbaBuffer: rgbaCopy,
          biomeBuffer: biomeCopy,
          size: req.size,
        };
        self.postMessage(res, [heightCopy, rgbaCopy, biomeCopy]);
      } finally {
        mod._free(heightPtr);
        mod._free(rgbaPtr);
        mod._free(biomePtr);
      }
      return;
    }

    if (req.type === "GET_STRUCTURES") {
      const maxOut = 2048;
      const outPtr = mod._malloc(maxOut * 3 * 4);
      try {
        const count = mod._get_structures_in_box(
          req.mc,
          req.dim,
          req.seedLo >>> 0,
          req.seedHi >>> 0,
          req.minX | 0,
          req.minZ | 0,
          req.maxX | 0,
          req.maxZ | 0,
          req.structMask >>> 0,
          outPtr,
          maxOut
        );
        const base = outPtr >> 2;
        const structures = [];
        for (let i = 0; i < count; i++) {
          structures.push({
            type: mod.HEAP32[base + i * 3 + 0],
            x: mod.HEAP32[base + i * 3 + 1],
            z: mod.HEAP32[base + i * 3 + 2],
          });
        }
        self.postMessage({
          id: req.id,
          ok: true,
          type: "GET_STRUCTURES",
          structures,
        } satisfies WorkerResponse);
      } finally {
        mod._free(outPtr);
      }
      return;
    }

    if (req.type === "GET_SPAWN_AND_STRONGHOLDS") {
      const spawnPtr = mod._malloc(8);
      const shPtr = mod._malloc(req.strongholdCount * 8);
      try {
        mod._get_spawn_pos(req.mc, req.seedLo >>> 0, req.seedHi >>> 0, spawnPtr);
        const sBase = spawnPtr >> 2;
        const spawn = { x: mod.HEAP32[sBase], z: mod.HEAP32[sBase + 1] };

        const found = mod._get_strongholds_pos(
          req.mc,
          req.seedLo >>> 0,
          req.seedHi >>> 0,
          req.strongholdCount,
          shPtr
        );
        const shBase = shPtr >> 2;
        const strongholds = [];
        for (let i = 0; i < found; i++) {
          strongholds.push({
            x: mod.HEAP32[shBase + i * 2],
            z: mod.HEAP32[shBase + i * 2 + 1],
          });
        }
        self.postMessage({
          id: req.id,
          ok: true,
          type: "GET_SPAWN_AND_STRONGHOLDS",
          spawn,
          strongholds,
        } satisfies WorkerResponse);
      } finally {
        mod._free(spawnPtr);
        mod._free(shPtr);
      }
      return;
    }

    if (req.type === "GET_BIOME_AT") {
      const biomeId = mod._get_biome_at_pos(
        req.mc,
        req.dim,
        req.seedLo >>> 0,
        req.seedHi >>> 0,
        1,
        req.x | 0,
        req.y | 0,
        req.z | 0
      );
      const namePtr = mod._get_biome_name(req.mc, biomeId);
      const biomeName = mod.UTF8ToString(namePtr);
      self.postMessage({
        id: req.id,
        ok: true,
        type: "GET_BIOME_AT",
        biomeId,
        biomeName,
      } satisfies WorkerResponse);
      return;
    }

    if (req.type === "FIND_LOW20_PREFIXES") {
      const maxPrefixes = 1 << 20;
      const structsPtr = mod._malloc(Math.max(1, req.structs.length) * 16);
      const outPtr = mod._malloc(maxPrefixes * 4);
      try {
        const sBase = structsPtr >> 2;
        for (let i = 0; i < req.structs.length; i++) {
          mod.HEAP32[sBase + i * 4 + 0] = req.structs[i].type | 0;
          mod.HEAP32[sBase + i * 4 + 1] = req.structs[i].x | 0;
          mod.HEAP32[sBase + i * 4 + 2] = req.structs[i].z | 0;
          mod.HEAP32[sBase + i * 4 + 3] = req.structs[i].tolerance | 0;
        }
        const count = mod._find_low20_prefixes(
          req.mc,
          structsPtr,
          req.structs.length,
          outPtr,
          maxPrefixes
        );
        const oBase = outPtr >> 2;
        const prefixes = Array.from(mod.HEAPU32.subarray(oBase, oBase + count));
        self.postMessage({
          id: req.id,
          ok: true,
          type: "FIND_LOW20_PREFIXES",
          prefixes,
        } satisfies WorkerResponse);
      } finally {
        mod._free(structsPtr);
        mod._free(outPtr);
      }
      return;
    }

    if (req.type === "SCAN_48BIT_BATCH") {
      const maxOut = 256;
      const structsPtr = mod._malloc(Math.max(1, req.structs.length) * 16);
      const slimesPtr = mod._malloc(Math.max(1, req.slimes.length) * 12);
      const outPtr = mod._malloc(maxOut * 8);
      try {
        const sBase = structsPtr >> 2;
        for (let i = 0; i < req.structs.length; i++) {
          mod.HEAP32[sBase + i * 4 + 0] = req.structs[i].type | 0;
          mod.HEAP32[sBase + i * 4 + 1] = req.structs[i].x | 0;
          mod.HEAP32[sBase + i * 4 + 2] = req.structs[i].z | 0;
          mod.HEAP32[sBase + i * 4 + 3] = req.structs[i].tolerance | 0;
        }
        const slBase = slimesPtr >> 2;
        for (let i = 0; i < req.slimes.length; i++) {
          mod.HEAP32[slBase + i * 3 + 0] = req.slimes[i].chunkX | 0;
          mod.HEAP32[slBase + i * 3 + 1] = req.slimes[i].chunkZ | 0;
          mod.HEAP32[slBase + i * 3 + 2] = req.slimes[i].isSlime ? 1 : 0;
        }
        const count = Math.min(
          maxOut,
          mod._scan_48bit_batch(
            req.mc,
            req.low20 >>> 0,
            req.hiStart >>> 0,
            req.hiCount >>> 0,
            structsPtr,
            req.structs.length,
            slimesPtr,
            req.slimes.length,
            outPtr,
            maxOut
          )
        );
        const oBase = outPtr >> 2;
        const seedsLoHi = Array.from(
          mod.HEAPU32.subarray(oBase, oBase + count * 2)
        );
        self.postMessage({
          id: req.id,
          ok: true,
          type: "SCAN_48BIT_BATCH",
          seedsLoHi,
        } satisfies WorkerResponse);
      } finally {
        mod._free(structsPtr);
        mod._free(slimesPtr);
        mod._free(outPtr);
      }
      return;
    }

    if (req.type === "VERIFY_64BIT") {
      const maxOut = 64;
      const biomesPtr = mod._malloc(Math.max(1, req.biomes.length) * 12);
      const outPtr = mod._malloc(maxOut * 8);
      try {
        const bBase = biomesPtr >> 2;
        for (let i = 0; i < req.biomes.length; i++) {
          mod.HEAP32[bBase + i * 3 + 0] = req.biomes[i].biomeId | 0;
          mod.HEAP32[bBase + i * 3 + 1] = req.biomes[i].x | 0;
          mod.HEAP32[bBase + i * 3 + 2] = req.biomes[i].z | 0;
        }
        const count = Math.min(
          maxOut,
          mod._verify_64bit_from_48(
            req.mc,
            req.s48Lo >>> 0,
            req.s48Hi >>> 0,
            biomesPtr,
            req.biomes.length,
            outPtr,
            maxOut
          )
        );
        const oBase = outPtr >> 2;
        const seedsLoHi = Array.from(
          mod.HEAPU32.subarray(oBase, oBase + count * 2)
        );
        self.postMessage({
          id: req.id,
          ok: true,
          type: "VERIFY_64BIT",
          seedsLoHi,
        } satisfies WorkerResponse);
      } finally {
        mod._free(biomesPtr);
        mod._free(outPtr);
      }
      return;
    }
  } catch (err) {
    self.postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    } satisfies WorkerResponse);
  }
};
