"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import {
  Cpu,
  Plus,
  Trash2,
  Play,
  Square,
  Sparkles,
  ExternalLink,
  CheckCircle2,
} from "lucide-react";
import {
  COMMON_BIOMES,
  MC_VERSIONS,
  STRUCTURE_TYPES,
  getMcVersionEnum,
  loHiToSignedSeed,
  seedToLoHi,
} from "@/lib/mc-constants";
import { workerPool } from "@/lib/worker-pool";
import type {
  BiomeConstraint,
  SlimeConstraint,
  StructureConstraint,
} from "@/lib/wasm-types";

export default function SeedCrackerPage() {
  const [mcVersion, setMcVersion] = useState("26.4");
  const [structs, setStructs] = useState<StructureConstraint[]>([
    { type: 5, x: 160, z: -240, tolerance: 0 },
    { type: 1, x: -352, z: 128, tolerance: 0 },
    { type: 11, x: 320, z: 368, tolerance: 0 },
    { type: 3, x: -240, z: -384, tolerance: 0 },
  ]);
  const [biomes, setBiomes] = useState<BiomeConstraint[]>([
    { biomeId: 1, x: 0, z: 0 },
    { biomeId: 185, x: 400, z: -200 },
  ]);
  const [slimes, setSlimes] = useState<SlimeConstraint[]>([]);

  const [known48Input, setKnown48Input] = useState("");
  const [status, setStatus] = useState<string>("Ready");
  const [progress, setProgress] = useState<number>(0);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<string[]>([]);
  const [locatePaste, setLocatePaste] = useState("");

  const abortRef = useRef<AbortController | null>(null);

  const overworldStructs = STRUCTURE_TYPES.filter((s) => s.dim === "overworld");

  const handleLoadVerifiedSample = async () => {
    // Generate real constraints from a known 64-bit seed using cubiomes WASM!
    const sampleSeed = -4172144997902289642n;
    const [seedLo, seedHi] = seedToLoHi(sampleSeed);
    const mc = getMcVersionEnum(mcVersion);
    setStatus("Sampling real features from test seed...");
    try {
      const foundStructs = await workerPool.getStructuresInBox({
        mc,
        dim: 0,
        seedLo,
        seedHi,
        minX: -1200,
        minZ: -1200,
        maxX: 1200,
        maxZ: 1200,
        structMask: (1 << 5) | (1 << 1) | (1 << 7) | (1 << 10) | (1 << 11) | (1 << 3),
      });
      const picked = foundStructs.slice(0, 4).map((s) => ({
        type: s.type,
        x: s.x,
        z: s.z,
        tolerance: 0,
      }));
      const b1 = await workerPool.getBiomeAt({ mc, dim: 0, seedLo, seedHi, x: 64, y: 64, z: 64 });
      const b2 = await workerPool.getBiomeAt({ mc, dim: 0, seedLo, seedHi, x: -320, y: 64, z: 240 });
      const b3 = await workerPool.getBiomeAt({ mc, dim: 0, seedLo, seedHi, x: 512, y: 64, z: -480 });

      if (picked.length > 0) setStructs(picked);
      setBiomes([
        { biomeId: b1.biomeId, x: 64, z: 64 },
        { biomeId: b2.biomeId, x: -320, z: 240 },
        { biomeId: b3.biomeId, x: 512, z: -480 },
      ]);
      // Pre-fill lower 48 bits so user can test 64-bit recovery in <1s
      const lower48 = BigInt.asUintN(48, sampleSeed);
      setKnown48Input(lower48.toString());
      setStatus(
        `Loaded verified features from seed ${sampleSeed.toString()} (lower 48-bit: ${lower48.toString()}). Click "Crack 64-bit Seed" to recover!`
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to sample seed");
    }
  };

  const handlePasteLocate = () => {
    // Parse `/locate structure minecraft:village` output:
    // "The nearest minecraft:village is at [128, ~, -256] (300 blocks away)"
    const m = locatePaste.match(
      /minecraft:([a-z_]+)\s+is\s+at\s+\[\s*(-?\d+)\s*,\s*[~\-\d]+\s*,\s*(-?\d+)\s*\]/i
    );
    if (!m) return;
    const key = m[1].toLowerCase();
    const x = parseInt(m[2], 10);
    const z = parseInt(m[3], 10);
    const st = overworldStructs.find(
      (s) => s.key === key || key.includes(s.key)
    );
    if (st) {
      setStructs((prev) => [...prev, { type: st.id, x, z, tolerance: 0 }]);
      setLocatePaste("");
    }
  };

  const handleStartCrack = async () => {
    setRunning(true);
    setResults([]);
    setProgress(0);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const mc = getMcVersionEnum(mcVersion);

    try {
      let candidates48: [number, number][] = [];

      if (known48Input.trim() !== "") {
        const s48 = BigInt.asUintN(48, BigInt(known48Input.trim()));
        candidates48 = [seedToLoHi(s48)];
        setStatus("Using provided 48-bit structure seed; checking upper 16 bits...");
      } else {
        setStatus("Step 1/2: Filtering 2^20 low-bit structure prefixes...");
        const prefixes = await workerPool.findLow20Prefixes(mc, structs);
        if (prefixes.length === 0) {
          setStatus("No 48-bit seeds match those exact structure constraints.");
          setRunning(false);
          return;
        }
        setStatus(
          `Found ${prefixes.length.toLocaleString()} low-20-bit prefixes. Scanning upper 28 bits across ${workerPool.workerCount} workers...`
        );

        const HI_TOTAL = 1 << 28; // 268,435,456
        const BATCH = 1 << 20; // 1,048,576 per worker task
        const batchesPerPrefix = HI_TOTAL / BATCH;
        const totalTasks = prefixes.length * batchesPerPrefix;
        let doneTasks = 0;

        for (const low20 of prefixes) {
          if (ctrl.signal.aborted) break;
          const promises: Promise<void>[] = [];
          for (let b = 0; b < batchesPerPrefix; b++) {
            const p = workerPool
              .scan48BitBatch(
                {
                  mc,
                  low20,
                  hiStart: b * BATCH,
                  hiCount: BATCH,
                  structs,
                  slimes,
                },
                ctrl.signal
              )
              .then((loHi) => {
                for (let i = 0; i < loHi.length; i += 2) {
                  candidates48.push([loHi[i], loHi[i + 1]]);
                }
                doneTasks++;
                setProgress(Math.round((doneTasks / totalTasks) * 85));
              });
            promises.push(p);
            // Throttle queued tasks to avoid memory spikes
            if (promises.length >= workerPool.workerCount * 2) {
              await Promise.all(promises.splice(0, workerPool.workerCount));
            }
          }
          await Promise.all(promises);
        }
      }

      if (ctrl.signal.aborted) {
        setStatus("Cancelled.");
        setRunning(false);
        return;
      }

      if (candidates48.length === 0) {
        setStatus("No 48-bit structure seed candidates found.");
        setRunning(false);
        return;
      }

      setStatus(
        `Step 2/2: Verifying ${candidates48.length} 48-bit candidate(s) across 65,536 upper-16-bit biome seeds...`
      );
      const finalSeeds: string[] = [];
      for (let i = 0; i < candidates48.length; i++) {
        if (ctrl.signal.aborted) break;
        const [s48Lo, s48Hi] = candidates48[i];
        const loHi = await workerPool.verify64Bit(
          { mc, s48Lo, s48Hi, biomes },
          ctrl.signal
        );
        for (let j = 0; j < loHi.length; j += 2) {
          finalSeeds.push(loHiToSignedSeed(loHi[j], loHi[j + 1]).toString());
        }
        setProgress(85 + Math.round(((i + 1) / candidates48.length) * 15));
      }

      setResults(finalSeeds);
      setProgress(100);
      setStatus(
        finalSeeds.length > 0
          ? `Recovered ${finalSeeds.length} matching 64-bit seed(s)!`
          : "48-bit candidate(s) found, but none matched the biome constraints."
      );
    } catch (err) {
      if (err instanceof Error && err.message === "Aborted") {
        setStatus("Cancelled.");
      } else {
        setStatus(err instanceof Error ? err.message : "Crack failed");
      }
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Cpu className="w-6 h-6 text-emerald-400" />
            <span>Exact 64-Bit Seed Cracker</span>
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Recover a Minecraft Java world seed from exact in-game structure
            coordinates, slime chunks, and biome samples — running 100% locally
            in WebAssembly.
          </p>
        </div>

        <button
          type="button"
          onClick={handleLoadVerifiedSample}
          className="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-medium shrink-0 transition"
        >
          <Sparkles className="w-4 h-4" />
          <span>Load Verified Test Case</span>
        </button>
      </div>

      {/* Version + Optional 48-bit seed + /locate paste */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-zinc-900/60 border border-zinc-800 rounded-xl p-4">
        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1">
            Minecraft Version
          </label>
          <select
            value={mcVersion}
            onChange={(e) => setMcVersion(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-2.5 py-2 text-sm text-zinc-100"
          >
            {MC_VERSIONS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1">
            Optional 48-bit Structure Seed (fast 64-bit solve)
          </label>
          <input
            type="text"
            value={known48Input}
            onChange={(e) => setKnown48Input(e.target.value)}
            placeholder="Leave blank to search from structures"
            className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-2.5 py-2 text-sm font-mono text-zinc-100"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1">
            Quick Paste /locate Output
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={locatePaste}
              onChange={(e) => setLocatePaste(e.target.value)}
              placeholder="The nearest minecraft:village is at [x, ~, z]"
              className="flex-1 min-w-0 bg-zinc-950 border border-zinc-700 rounded-md px-2.5 py-2 text-xs font-mono text-zinc-100"
            />
            <button
              type="button"
              onClick={handlePasteLocate}
              className="px-3 py-2 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs font-medium"
            >
              Add
            </button>
          </div>
        </div>
      </div>

      {/* Constraints Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Structure Constraints */}
        <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-200">
              1. Structure Constraints (48-bit)
            </h2>
            <button
              type="button"
              onClick={() =>
                setStructs((prev) => [
                  ...prev,
                  { type: 5, x: 0, z: 0, tolerance: 0 },
                ])
              }
              className="flex items-center gap-1 text-xs text-emerald-400 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Add Structure
            </button>
          </div>

          <div className="space-y-2">
            {structs.map((st, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center bg-zinc-950/70 p-2 rounded-lg border border-zinc-800"
              >
                <select
                  value={st.type}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setStructs((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, type: v } : item
                      )
                    );
                  }}
                  className="col-span-5 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs"
                >
                  {overworldStructs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={st.x}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setStructs((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, x: v } : item
                      )
                    );
                  }}
                  placeholder="X"
                  className="col-span-3 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono"
                />
                <input
                  type="number"
                  value={st.z}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setStructs((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, z: v } : item
                      )
                    );
                  }}
                  placeholder="Z"
                  className="col-span-3 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    setStructs((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="col-span-1 text-zinc-500 hover:text-rose-400 flex justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Biome & Slime Constraints */}
        <div className="space-y-4">
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-200">
                2. Biome Samples (64-bit)
              </h2>
              <button
                type="button"
                onClick={() =>
                  setBiomes((prev) => [...prev, { biomeId: 1, x: 0, z: 0 }])
                }
                className="flex items-center gap-1 text-xs text-emerald-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Biome
              </button>
            </div>

            <div className="space-y-2">
              {biomes.map((b, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-12 gap-2 items-center bg-zinc-950/70 p-2 rounded-lg border border-zinc-800"
                >
                  <select
                    value={b.biomeId}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setBiomes((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, biomeId: v } : item
                        )
                      );
                    }}
                    className="col-span-5 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs"
                  >
                    {COMMON_BIOMES.map((cb) => (
                      <option key={cb.id} value={cb.id}>
                        {cb.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={b.x}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setBiomes((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, x: v } : item
                        )
                      );
                    }}
                    placeholder="X"
                    className="col-span-3 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono"
                  />
                  <input
                    type="number"
                    value={b.z}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setBiomes((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, z: v } : item
                        )
                      );
                    }}
                    placeholder="Z"
                    className="col-span-3 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setBiomes((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="col-span-1 text-zinc-500 hover:text-rose-400 flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-200">
                3. Slime Chunks (Optional)
              </h2>
              <button
                type="button"
                onClick={() =>
                  setSlimes((prev) => [
                    ...prev,
                    { chunkX: 0, chunkZ: 0, isSlime: true },
                  ])
                }
                className="flex items-center gap-1 text-xs text-emerald-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Add Chunk
              </button>
            </div>
            {slimes.length === 0 ? (
              <p className="text-xs text-zinc-500">
                No slime chunk constraints added.
              </p>
            ) : (
              <div className="space-y-2">
                {slimes.map((sl, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-zinc-950/70 p-2 rounded-lg border border-zinc-800"
                  >
                    <input
                      type="number"
                      value={sl.chunkX}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setSlimes((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, chunkX: v } : item
                          )
                        );
                      }}
                      placeholder="Chunk X"
                      className="col-span-4 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono"
                    />
                    <input
                      type="number"
                      value={sl.chunkZ}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setSlimes((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, chunkZ: v } : item
                          )
                        );
                      }}
                      placeholder="Chunk Z"
                      className="col-span-4 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs font-mono"
                    />
                    <select
                      value={sl.isSlime ? "1" : "0"}
                      onChange={(e) => {
                        const v = e.target.value === "1";
                        setSlimes((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, isSlime: v } : item
                          )
                        );
                      }}
                      className="col-span-3 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-xs"
                    >
                      <option value="1">Slime</option>
                      <option value="0">Not Slime</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setSlimes((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="col-span-1 text-zinc-500 hover:text-rose-400 flex justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Run & Progress */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {!running ? (
              <button
                type="button"
                onClick={handleStartCrack}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition"
              >
                <Play className="w-4 h-4" />
                <span>Crack 64-bit Seed</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold transition"
              >
                <Square className="w-4 h-4" />
                <span>Stop</span>
              </button>
            )}
            <span className="text-sm text-zinc-300">{status}</span>
          </div>
          <span className="text-xs font-mono text-zinc-400">{progress}%</span>
        </div>

        <div className="w-full h-2 bg-zinc-950 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all duration-200"
            style={{ width: `${progress}%` }}
          />
        </div>

        {results.length > 0 && (
          <div className="pt-2 space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>Matching World Seeds</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {results.map((seedStr) => (
                <div
                  key={seedStr}
                  className="flex items-center justify-between bg-zinc-950 border border-emerald-500/30 rounded-lg px-3 py-2"
                >
                  <span className="font-mono text-sm text-zinc-100">
                    {seedStr}
                  </span>
                  <Link
                    href={`/?seed=${encodeURIComponent(seedStr)}&v=${encodeURIComponent(mcVersion)}`}
                    className="flex items-center gap-1 text-xs font-medium text-emerald-400 hover:underline"
                  >
                    <span>Open Map</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
