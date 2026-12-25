import path from "node:path";
import { pathToFileURL } from "node:url";
import { describe, it, expect } from "vitest";
import {
  DEFAULT_STRUCTURE_MASK,
  getMcVersionEnum,
  loHiToSignedSeed,
  seedToLoHi,
} from "../mc-constants";
import { isSlimeChunkJS } from "../slime";

async function loadCubiomes() {
  const wasmJsPath = path.join(process.cwd(), "public", "wasm", "cubiomes.js");
  const factory = (await import(pathToFileURL(wasmJsPath).href)).default;
  const mod = await factory({
    locateFile: (file: string) => path.join(process.cwd(), "public", "wasm", file),
  });
  mod._init_wrapper();
  return mod;
}

describe("cubiomes WASM integration", () => {
  it("renders biome tiles, finds structures, matches slime chunks, and recovers 64-bit seed", async () => {
    const mod = await loadCubiomes();
    const mc = getMcVersionEnum("1.21");
    const seed = -4172144997902289642n;
    const [sLo, sHi] = seedToLoHi(seed);

    // 1. Render 16x16 biome tile
    const size = 16;
    const rgbaPtr = mod._malloc(size * size * 4);
    const biomePtr = mod._malloc(size * size * 4);
    const err = mod._render_biome_tile(mc, 0, sLo, sHi, 4, 0, 0, size, rgbaPtr, biomePtr);
    expect(err).toBe(0);
    expect(mod.HEAPU32[rgbaPtr >> 2]).not.toBe(0);
    mod._free(rgbaPtr);
    mod._free(biomePtr);

    // 1b. Render 16x16 3D height mesh + biome IDs
    const hPtr = mod._malloc(size * size * 4);
    const hRgbaPtr = mod._malloc(size * size * 4);
    const hBiomePtr = mod._malloc(size * size * 4);
    const hErr = mod._render_height_mesh(mc, 0, sLo, sHi, 0, 0, size, hPtr, hRgbaPtr, hBiomePtr);
    expect(hErr).toBe(0);
    expect(mod.HEAPF32).toBeDefined();
    expect(Number.isFinite(mod.HEAPF32[hPtr >> 2])).toBe(true);
    expect(mod.HEAP32[hBiomePtr >> 2]).toBeGreaterThanOrEqual(0);
    mod._free(hPtr);
    mod._free(hRgbaPtr);
    mod._free(hBiomePtr);

    // 2. Verify JS slime chunk matches WASM C slime chunk
    for (let cx = -3; cx <= 3; cx++) {
      for (let cz = -3; cz <= 3; cz++) {
        expect(isSlimeChunkJS(seed, cx, cz) ? 1 : 0).toBe(
          mod._check_slime_chunk(sLo, sHi, cx, cz)
        );
      }
    }

    // 3. Find structures in [-1000..1000]
    const stPtr = mod._malloc(128 * 12);
    const stCount = mod._get_structures_in_box(
      mc,
      0,
      sLo,
      sHi,
      -1000,
      -1000,
      1000,
      1000,
      DEFAULT_STRUCTURE_MASK,
      stPtr,
      128
    );
    expect(stCount).toBeGreaterThan(0);
    mod._free(stPtr);

    // 4. Verify 64-bit seed recovery from lower 48 bits + 6 spread-out biome samples
    const samples = [
      { x: 64, z: 64 },
      { x: -320, z: 240 },
      { x: 512, z: -480 },
      { x: -1200, z: 900 },
      { x: 1500, z: -1100 },
      { x: 2400, z: 1800 },
    ];
    const biomesPtr = mod._malloc(samples.length * 12);
    for (let i = 0; i < samples.length; i++) {
      const bid = mod._get_biome_at_pos(mc, 0, sLo, sHi, 1, samples[i].x, 64, samples[i].z);
      mod.HEAP32[(biomesPtr >> 2) + i * 3 + 0] = bid;
      mod.HEAP32[(biomesPtr >> 2) + i * 3 + 1] = samples[i].x;
      mod.HEAP32[(biomesPtr >> 2) + i * 3 + 2] = samples[i].z;
    }

    const lower48 = BigInt.asUintN(48, seed);
    const [l48Lo, l48Hi] = seedToLoHi(lower48);
    const maxOut = 64;
    const outPtr = mod._malloc(maxOut * 8);
    const found = mod._verify_64bit_from_48(
      mc,
      l48Lo,
      l48Hi,
      biomesPtr,
      samples.length,
      outPtr,
      maxOut
    );
    expect(found).toBeGreaterThanOrEqual(1);
    const recovered: bigint[] = [];
    for (let i = 0; i < Math.min(found, maxOut); i++) {
      recovered.push(
        loHiToSignedSeed(
          mod.HEAPU32[(outPtr >> 2) + i * 2],
          mod.HEAPU32[(outPtr >> 2) + i * 2 + 1]
        )
      );
    }
    expect(recovered).toContain(seed);
    mod._free(biomesPtr);
    mod._free(outPtr);
  });
});
