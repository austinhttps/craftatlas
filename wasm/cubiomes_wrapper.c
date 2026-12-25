#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <emscripten.h>

#include "vendor/cubiomes/generator.h"
#include "vendor/cubiomes/finders.h"
#include "vendor/cubiomes/util.h"

static unsigned char g_biome_colors[256][3];
static int g_colors_initialized = 0;

static Generator g_gen;
static SurfaceNoise g_sn;
static int g_gen_init = 0;
static int g_sn_init = 0;
static int g_cur_mc = -1;
static int g_cur_dim = 999;
static uint64_t g_cur_seed = 0;
static int g_sn_dim = 999;
static uint64_t g_sn_seed = 0;

static inline uint64_t make_u64(uint32_t lo, uint32_t hi) {
    return ((uint64_t)hi << 32) | (uint64_t)lo;
}

static void ensure_colors(void) {
    if (!g_colors_initialized) {
        initBiomeColors(g_biome_colors);
        g_colors_initialized = 1;
    }
}

static void ensure_generator(int mc, int dim, uint64_t seed) {
    if (!g_gen_init || g_cur_mc != mc) {
        setupGenerator(&g_gen, mc, 0);
        g_gen_init = 1;
        g_cur_mc = mc;
        g_cur_dim = 999;
    }
    if (g_cur_dim != dim || g_cur_seed != seed) {
        applySeed(&g_gen, dim, seed);
        g_cur_dim = dim;
        g_cur_seed = seed;
    }
}

EMSCRIPTEN_KEEPALIVE
void init_wrapper(void) {
    ensure_colors();
}

EMSCRIPTEN_KEEPALIVE
const char* get_biome_name(int mc, int id) {
    const char *s = biome2str(mc, id);
    return s ? s : "unknown";
}

EMSCRIPTEN_KEEPALIVE
const char* get_structure_name(int stype) {
    const char *s = struct2str(stype);
    return s ? s : "unknown";
}

EMSCRIPTEN_KEEPALIVE
int render_biome_tile(
    int mc,
    int dim,
    uint32_t seed_lo,
    uint32_t seed_hi,
    int scale,
    int area_x,
    int area_z,
    int size,
    uint32_t *rgba_out,
    int32_t *biome_out
) {
    ensure_colors();
    uint64_t seed = make_u64(seed_lo, seed_hi);
    ensure_generator(mc, dim, seed);

    int y = (scale == 1) ? 64 : 16;
    if (dim == DIM_END) y = 0;

    Range r = { scale, area_x, area_z, size, size, y, 1 };
    int *cache = allocCache(&g_gen, r);
    if (!cache) return -1;

    int err = genBiomes(&g_gen, cache, r);
    if (err == 0) {
        int total = size * size;
        for (int i = 0; i < total; i++) {
            int id = cache[i];
            if (biome_out) biome_out[i] = id;
            int cid = (id >= 0 && id < 256) ? id : 0;
            uint32_t red = g_biome_colors[cid][0];
            uint32_t green = g_biome_colors[cid][1];
            uint32_t blue = g_biome_colors[cid][2];
            rgba_out[i] = 0xFF000000u | (blue << 16) | (green << 8) | red;
        }
    }

    free(cache);
    return err;
}

EMSCRIPTEN_KEEPALIVE
int render_height_mesh(
    int mc,
    int dim,
    uint32_t seed_lo,
    uint32_t seed_hi,
    int area_x,
    int area_z,
    int size,
    float *height_out,
    uint32_t *rgba_out,
    int32_t *biome_out
) {
    ensure_colors();
    uint64_t seed = make_u64(seed_lo, seed_hi);
    ensure_generator(mc, dim, seed);

    if (!g_sn_init || g_sn_dim != dim || g_sn_seed != seed) {
        initSurfaceNoise(&g_sn, dim, seed);
        g_sn_init = 1;
        g_sn_dim = dim;
        g_sn_seed = seed;
    }

    int total = size * size;
    int *ids = (int *)malloc((size_t)total * sizeof(int));
    if (!ids) return -1;

    int err = 0;
    if (dim == DIM_OVERWORLD && mc >= MC_1_18) {
        err = mapApproxHeight(height_out, ids, &g_gen, &g_sn, area_x, area_z, size, size);
    } else {
        Range r = { 4, area_x, area_z, size, size, 16, 1 };
        if (dim == DIM_END) r.y = 0;
        int *cache = allocCache(&g_gen, r);
        if (!cache) { free(ids); return -1; }
        err = genBiomes(&g_gen, cache, r);
        if (err == 0) {
            memcpy(ids, cache, (size_t)total * sizeof(int));
            if (dim == DIM_END) {
                mapEndSurfaceHeight(height_out, &g_gen.en, &g_sn, area_x, area_z, size, size, 4, 0);
            } else {
                for (int i = 0; i < total; i++) {
                    int b = ids[i];
                    height_out[i] = (b == ocean || b == deep_ocean || b == river) ? 58.0f : 66.0f;
                }
            }
        }
        free(cache);
    }

    if (err == 0) {
        if (biome_out) {
            memcpy(biome_out, ids, (size_t)total * sizeof(int));
        }
        for (int i = 0; i < total; i++) {
            int id = ids[i];
            int cid = (id >= 0 && id < 256) ? id : 0;
            uint32_t red = g_biome_colors[cid][0];
            uint32_t green = g_biome_colors[cid][1];
            uint32_t blue = g_biome_colors[cid][2];
            rgba_out[i] = 0xFF000000u | (blue << 16) | (green << 8) | red;
        }
    }

    free(ids);
    return err;
}

EMSCRIPTEN_KEEPALIVE
int get_biome_at_pos(
    int mc,
    int dim,
    uint32_t seed_lo,
    uint32_t seed_hi,
    int scale,
    int x,
    int y,
    int z
) {
    uint64_t seed = make_u64(seed_lo, seed_hi);
    ensure_generator(mc, dim, seed);
    return getBiomeAt(&g_gen, scale, x, y, z);
}

EMSCRIPTEN_KEEPALIVE
int get_structures_in_box(
    int mc,
    int dim,
    uint32_t seed_lo,
    uint32_t seed_hi,
    int min_x,
    int min_z,
    int max_x,
    int max_z,
    uint32_t struct_mask,
    int32_t *out_triples,
    int max_out
) {
    uint64_t seed = make_u64(seed_lo, seed_hi);
    ensure_generator(mc, dim, seed);

    int count = 0;
    for (int st = 0; st < FEATURE_NUM && count < max_out; st++) {
        if ((struct_mask & (1u << st)) == 0) continue;

        StructureConfig sconf;
        if (!getStructureConfig(st, mc, &sconf)) continue;
        if (sconf.dim != dim) continue;
        if (sconf.regionSize <= 0) continue;

        int reg_blocks = sconf.regionSize * 16;
        int rx_min = (int)floor((double)min_x / reg_blocks) - 1;
        int rz_min = (int)floor((double)min_z / reg_blocks) - 1;
        int rx_max = (int)floor((double)max_x / reg_blocks) + 1;
        int rz_max = (int)floor((double)max_z / reg_blocks) + 1;

        for (int rx = rx_min; rx <= rx_max && count < max_out; rx++) {
            for (int rz = rz_min; rz <= rz_max && count < max_out; rz++) {
                Pos pos;
                if (!getStructurePos(st, mc, seed, rx, rz, &pos)) continue;
                if (pos.x < min_x || pos.x > max_x || pos.z < min_z || pos.z > max_z) continue;
                if (!isViableStructurePos(st, &g_gen, pos.x, pos.z, 0)) continue;

                out_triples[count * 3 + 0] = st;
                out_triples[count * 3 + 1] = pos.x;
                out_triples[count * 3 + 2] = pos.z;
                count++;
            }
        }
    }
    return count;
}

EMSCRIPTEN_KEEPALIVE
void get_spawn_pos(int mc, uint32_t seed_lo, uint32_t seed_hi, int32_t *out_xz) {
    uint64_t seed = make_u64(seed_lo, seed_hi);
    ensure_generator(mc, DIM_OVERWORLD, seed);
    Pos p = estimateSpawn(&g_gen, NULL);
    out_xz[0] = p.x;
    out_xz[1] = p.z;
}

EMSCRIPTEN_KEEPALIVE
int get_strongholds_pos(
    int mc,
    uint32_t seed_lo,
    uint32_t seed_hi,
    int max_count,
    int32_t *out_xz
) {
    uint64_t seed = make_u64(seed_lo, seed_hi);
    ensure_generator(mc, DIM_OVERWORLD, seed);

    StrongholdIter sh;
    initFirstStronghold(&sh, mc, seed);
    int found = 0;
    while (found < max_count && nextStronghold(&sh, &g_gen) > 0) {
        out_xz[found * 2 + 0] = sh.pos.x;
        out_xz[found * 2 + 1] = sh.pos.z;
        found++;
    }
    // Note: last stronghold returns 0 from nextStronghold after updating sh.pos
    if (found < max_count && sh.pos.x != 0 && sh.pos.z != 0) {
        out_xz[found * 2 + 0] = sh.pos.x;
        out_xz[found * 2 + 1] = sh.pos.z;
        found++;
    }
    return found;
}

EMSCRIPTEN_KEEPALIVE
int check_slime_chunk(uint32_t seed_lo, uint32_t seed_hi, int chunk_x, int chunk_z) {
    uint64_t seed = make_u64(seed_lo, seed_hi);
    return isSlimeChunk(seed, chunk_x, chunk_z);
}

// ============================================================================
// Seed Cracker: 48-bit Structure/Slime/Stronghold + 64-bit Biome Verifier
// ============================================================================

// Structure constraint: [structType, blockX, blockZ, toleranceBlocks]
// Slime constraint: [chunkX, chunkZ, isSlime(0|1)]
// Biome constraint: [biomeId, blockX, blockZ]

static int check_struct_constraints_48(
    int mc,
    uint64_t s48,
    const int32_t *structs,
    int num_structs,
    const int32_t *slimes,
    int num_slimes
) {
    for (int i = 0; i < num_slimes; i++) {
        int cx = slimes[i * 3 + 0];
        int cz = slimes[i * 3 + 1];
        int expected = slimes[i * 3 + 2];
        if (isSlimeChunk(s48, cx, cz) != expected) return 0;
    }

    for (int i = 0; i < num_structs; i++) {
        int st = structs[i * 4 + 0];
        int tx = structs[i * 4 + 1];
        int tz = structs[i * 4 + 2];
        int tol = structs[i * 4 + 3];

        StructureConfig sconf;
        if (!getStructureConfig(st, mc, &sconf)) return 0;
        int reg_blocks = sconf.regionSize * 16;
        int rx = (int)floor((double)tx / reg_blocks);
        int rz = (int)floor((double)tz / reg_blocks);

        Pos p;
        if (!getStructurePos(st, mc, s48, rx, rz, &p)) return 0;
        int dx = p.x - tx;
        int dz = p.z - tz;
        if (dx < 0) dx = -dx;
        if (dz < 0) dz = -dz;
        if (dx > tol || dz > tol) return 0;
    }
    return 1;
}

// Fast low-bit filter (0..2^20) for exact chunk-aligned structure constraints
// (only applies when tolerance < 16 so chunk mod 2^k is exact).
EMSCRIPTEN_KEEPALIVE
int find_low20_prefixes(
    int mc,
    const int32_t *structs,
    int num_structs,
    uint32_t *out_prefixes,
    int max_out
) {
    const uint64_t K = 0x5deece66dULL;
    const uint64_t B = 0xbULL;

    // Precompute per-structure low-bit check parameters
    int active = 0;
    uint64_t k_const[16];
    uint32_t mod_mask[16];
    uint32_t target_cx[16];
    uint32_t target_cz[16];

    for (int i = 0; i < num_structs && active < 16; i++) {
        int st = structs[i * 4 + 0];
        int tx = structs[i * 4 + 1];
        int tz = structs[i * 4 + 2];
        int tol = structs[i * 4 + 3];
        if (tol >= 16) continue;

        StructureConfig sconf;
        if (!getStructureConfig(st, mc, &sconf)) continue;
        // Only standard uniform-feature structures (not monuments/mansions/mineshafts)
        if (st == Monument || st == Mansion || st == Mineshaft) continue;

        int cr = sconf.chunkRange;
        if (cr <= 0 || (cr & 1) != 0) continue; // need factor of 2

        int p2 = 1;
        while ((cr % (p2 * 2)) == 0 && p2 < 8) p2 *= 2; // up to 8 (bits 17..19)
        int reg_blocks = sconf.regionSize * 16;
        int rx = (int)floor((double)tx / reg_blocks);
        int rz = (int)floor((double)tz / reg_blocks);
        int cx = ((tx >> 4) - rx * sconf.regionSize);
        int cz = ((tz >> 4) - rz * sconf.regionSize);
        if (cx < 0 || cz < 0 || cx >= cr || cz >= cr) continue;

        k_const[active] = ((uint64_t)(int64_t)rx * 341873128712ULL +
                           (uint64_t)(int64_t)rz * 132897987541ULL +
                           (uint64_t)(uint32_t)sconf.salt);
        mod_mask[active] = (uint32_t)(p2 - 1);
        target_cx[active] = (uint32_t)(cx & (p2 - 1));
        target_cz[active] = (uint32_t)(cz & (p2 - 1));
        active++;
    }

    int count = 0;
    for (uint32_t low20 = 0; low20 < (1u << 20); low20++) {
        int ok = 1;
        for (int i = 0; i < active; i++) {
            uint64_t s = ((low20 + k_const[i]) ^ K) & 0xFFFFFULL;
            s = (s * K + B) & 0xFFFFFULL;
            if (((uint32_t)(s >> 17) & mod_mask[i]) != target_cx[i]) { ok = 0; break; }
            s = (s * K + B) & 0xFFFFFULL;
            if (((uint32_t)(s >> 17) & mod_mask[i]) != target_cz[i]) { ok = 0; break; }
        }
        if (ok) {
            if (count < max_out) out_prefixes[count] = low20;
            count++;
        }
    }
    return count;
}

// Scans a batch of upper 28-bit values [hi_start, hi_start + hi_count) for a given low20 prefix.
EMSCRIPTEN_KEEPALIVE
int scan_48bit_batch(
    int mc,
    uint32_t low20,
    uint32_t hi_start,
    uint32_t hi_count,
    const int32_t *structs,
    int num_structs,
    const int32_t *slimes,
    int num_slimes,
    uint32_t *out_seeds_lo_hi,
    int max_out
) {
    int found = 0;
    uint32_t hi_end = hi_start + hi_count;
    for (uint32_t hi = hi_start; hi < hi_end; hi++) {
        uint64_t s48 = ((uint64_t)hi << 20) | (uint64_t)low20;
        if (check_struct_constraints_48(mc, s48, structs, num_structs, slimes, num_slimes)) {
            if (found < max_out) {
                out_seeds_lo_hi[found * 2 + 0] = (uint32_t)(s48 & 0xFFFFFFFFu);
                out_seeds_lo_hi[found * 2 + 1] = (uint32_t)(s48 >> 32);
            }
            found++;
        }
    }
    return found;
}

// Verifies upper 16 bits [0..65535] for a candidate 48-bit seed against biome constraints.
EMSCRIPTEN_KEEPALIVE
int verify_64bit_from_48(
    int mc,
    uint32_t s48_lo,
    uint32_t s48_hi,
    const int32_t *biomes,
    int num_biomes,
    uint32_t *out_seeds_lo_hi,
    int max_out
) {
    uint64_t lower48 = make_u64(s48_lo, s48_hi) & MASK48;
    int found = 0;

    if (!g_gen_init || g_cur_mc != mc) {
        setupGenerator(&g_gen, mc, 0);
        g_gen_init = 1;
        g_cur_mc = mc;
    }

    for (uint32_t top16 = 0; top16 <= 0xFFFFu; top16++) {
        uint64_t seed = ((uint64_t)top16 << 48) | lower48;
        applySeed(&g_gen, DIM_OVERWORLD, seed);
        g_cur_dim = DIM_OVERWORLD;
        g_cur_seed = seed;

        int ok = 1;
        for (int i = 0; i < num_biomes; i++) {
            int expected_id = biomes[i * 3 + 0];
            int bx = biomes[i * 3 + 1];
            int bz = biomes[i * 3 + 2];
            int actual = getBiomeAt(&g_gen, 1, bx, 64, bz);
            if (actual != expected_id) {
                ok = 0;
                break;
            }
        }
        if (ok) {
            if (found < max_out) {
                out_seeds_lo_hi[found * 2 + 0] = (uint32_t)(seed & 0xFFFFFFFFu);
                out_seeds_lo_hi[found * 2 + 1] = (uint32_t)(seed >> 32);
            }
            found++;
        }
    }
    return found;
}
