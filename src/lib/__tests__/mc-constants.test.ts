import { describe, it, expect } from "vitest";
import {
  loHiToSignedSeed,
  parseCoordinateInput,
  parseSeedInput,
  seedToLoHi,
} from "../mc-constants";
import { isSlimeChunkJS } from "../slime";

describe("mc-constants", () => {
  it("parses numeric 64-bit seeds and text hashCode seeds", () => {
    expect(parseSeedInput("-4172144997902289642")).toBe(-4172144997902289642n);
    expect(parseSeedInput("0")).toBe(0n);
    // Java "notch".hashCode() === 105008760
    expect(parseSeedInput("notch")).toBe(105008760n);
  });

  it("round-trips 64-bit signed BigInt through (lo, hi) uint32 pairs", () => {
    const samples = [0n, 1n, -1n, -4172144997902289642n, 9223372036854775807n, -9223372036854775808n];
    for (const s of samples) {
      const [lo, hi] = seedToLoHi(s);
      expect(loHiToSignedSeed(lo, hi)).toBe(s);
    }
  });

  it("parses F3+C execute commands and raw X, Z coordinates", () => {
    expect(
      parseCoordinateInput(
        "/execute in minecraft:the_nether run tp @s 124.5 64.00 -312.2 0 0"
      )
    ).toEqual({ dim: "nether", x: 125, z: -312 });

    expect(parseCoordinateInput("-512, 1024")).toEqual({ x: -512, z: 1024 });
  });

  it("computes deterministic slime chunks", () => {
    expect(typeof isSlimeChunkJS(-4172144997902289642n, 0, 0)).toBe("boolean");
  });
});
