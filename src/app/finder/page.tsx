"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Search, ExternalLink, Compass } from "lucide-react";
import { COMMON_BIOMES, STRUCTURE_TYPES } from "@/lib/mc-constants";

interface SeedEntry {
  id: number;
  seedStr: string;
  mcVersion: string;
  spawnX: number;
  spawnZ: number;
  biomeTags: string;
  structureTags: string;
  title: string;
  description: string;
}

export default function SeedFinderPage() {
  const [query, setQuery] = useState("");
  const [biome, setBiome] = useState("");
  const [struct, setStruct] = useState("");
  const [items, setItems] = useState<SeedEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (biome) params.set("biome", biome);
    if (struct) params.set("struct", struct);

    setLoading(true);
    fetch(`/api/seeds?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => setItems(d.seeds ?? []))
      .finally(() => setLoading(false));
  }, [query, biome, struct]);

  return (
    <div className="max-w-5xl mx-auto w-full p-6 space-y-6">
      <div className="border-b border-zinc-800 pb-5">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
          <Search className="w-6 h-6 text-emerald-400" />
          <span>Seed Finder</span>
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Search and filter indexed Minecraft Java seeds by spawn biomes and
          nearby structures.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-900/60 border border-zinc-800 rounded-xl p-4">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search seed, title, or tag..."
          className="bg-zinc-950 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-emerald-500"
        />

        <select
          value={biome}
          onChange={(e) => setBiome(e.target.value)}
          className="bg-zinc-950 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100"
        >
          <option value="">Any Biome</option>
          {COMMON_BIOMES.map((b) => (
            <option
              key={b.id}
              value={b.name.toLowerCase().replace(/\s+/g, "_")}
            >
              {b.name}
            </option>
          ))}
        </select>

        <select
          value={struct}
          onChange={(e) => setStruct(e.target.value)}
          className="bg-zinc-950 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100"
        >
          <option value="">Any Structure</option>
          {STRUCTURE_TYPES.filter((s) => s.dim === "overworld").map((s) => (
            <option key={s.id} value={s.key}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Results */}
      {loading ? (
        <p className="text-sm text-zinc-400">Searching indexed seeds...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-zinc-500">
          No matching seeds found. Try clearing filters or running the seed
          indexer.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {items.map((item) => {
            const bTags: string[] = JSON.parse(item.biomeTags || "[]");
            const sTags: string[] = JSON.parse(item.structureTags || "[]");
            return (
              <div
                key={item.id}
                className="bg-zinc-900/50 border border-zinc-800 hover:border-zinc-700 rounded-xl p-4 flex flex-col justify-between gap-3 transition"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-semibold text-zinc-100">
                      {item.title || `Seed ${item.seedStr}`}
                    </h2>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-400">
                      {item.mcVersion}
                    </span>
                  </div>

                  <div className="text-xs font-mono text-emerald-400 bg-zinc-950 border border-zinc-800 rounded px-2.5 py-1.5 select-all">
                    {item.seedStr}
                  </div>

                  {item.description && (
                    <p className="text-xs text-zinc-400">{item.description}</p>
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {bTags.map((t) => (
                      <span
                        key={t}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 capitalize"
                      >
                        {t.replace(/_/g, " ")}
                      </span>
                    ))}
                    {sTags.map((t) => (
                      <span
                        key={t}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 capitalize"
                      >
                        {t.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80 text-xs">
                  <span className="text-zinc-500 flex items-center gap-1 font-mono">
                    <Compass className="w-3.5 h-3.5" />
                    Spawn ({item.spawnX}, {item.spawnZ})
                  </span>
                  <Link
                    href={`/?seed=${encodeURIComponent(item.seedStr)}&v=${encodeURIComponent(item.mcVersion)}&x=${item.spawnX}&z=${item.spawnZ}`}
                    className="flex items-center gap-1 font-medium text-emerald-400 hover:underline"
                  >
                    <span>Explore Map</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
