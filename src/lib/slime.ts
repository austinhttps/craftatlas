const MASK48 = (1n << 48n) - 1n;
const LCG_MULT = 0x5deece66dn;
const LCG_ADD = 0xbn;

/**
 * Exact Java Edition slime chunk predicate (matches cubiomes finders.h isSlimeChunk).
 */
export function isSlimeChunkJS(seed: bigint, chunkX: number, chunkZ: number): boolean {
  const cx = BigInt.asIntN(32, BigInt(chunkX));
  const cz = BigInt.asIntN(32, BigInt(chunkZ));

  const term1 = BigInt.asIntN(32, cx * 0x5ac0dbn);
  const term2 = BigInt.asIntN(32, cx * cx * 0x4c1906n);
  const term3 = BigInt.asIntN(32, cz * 0x5f24fn);
  const term4 = BigInt.asIntN(32, cz * cz) * 0x4307a7n;

  let rnd = (seed + term1 + term2 + term3 + term4) ^ 0x3ad8025fn;
  rnd = (rnd ^ LCG_MULT) & MASK48;
  rnd = (rnd * LCG_MULT + LCG_ADD) & MASK48;
  const bits = Number(rnd >> 17n);
  return bits % 10 === 0;
}
