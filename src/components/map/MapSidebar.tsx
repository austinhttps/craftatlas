"use client";

import React, { useState } from "react";
import {
  Dices,
  MapPin,
  Share2,
  Trash2,
  Layers,
  Crosshair,
  Check,
} from "lucide-react";
import {
  DIMENSIONS,
  DimensionId,
  MC_VERSIONS,
  STRUCTURE_TYPES,
  parseCoordinateInput,
} from "@/lib/mc-constants";
import type { MapPin as MapPinType } from "./SeedMapCanvas";

interface MapSidebarProps {
  seedInput: string;
  parsedSeed: bigint;
  mcVersion: string;
  dimension: DimensionId;
  showBiomes: boolean;
  showSlimeChunks: boolean;
  showChunkGrid: boolean;
  showRegionGrid: boolean;
  showStrongholds: boolean;
  showSpawn: boolean;
  structMask: number;
  pins: MapPinType[];
  pinMode: boolean;
  onSeedInputChange: (val: string) => void;
  onRandomSeed: () => void;
  onVersionChange: (v: string) => void;
  onDimensionChange: (d: DimensionId) => void;
  onJumpTo: (x: number, z: number, dim?: DimensionId) => void;
  onToggleLayer: (
    layer:
      | "biomes"
      | "slime"
      | "chunkGrid"
      | "regionGrid"
      | "strongholds"
      | "spawn"
  ) => void;
  onToggleStruct: (id: number) => void;
  onSetAllStructs: (enabled: boolean) => void;
  onTogglePinMode: () => void;
  onRemovePin: (id: string) => void;
  onShareMap: () => Promise<string | null>;
}

export function MapSidebar({
  seedInput,
  parsedSeed,
  mcVersion,
  dimension,
  showBiomes,
  showSlimeChunks,
  showChunkGrid,
  showRegionGrid,
  showStrongholds,
  showSpawn,
  structMask,
  pins,
  pinMode,
  onSeedInputChange,
  onRandomSeed,
  onVersionChange,
  onDimensionChange,
  onJumpTo,
  onToggleLayer,
  onToggleStruct,
  onSetAllStructs,
  onTogglePinMode,
  onRemovePin,
  onShareMap,
}: MapSidebarProps) {
  const [coordText, setCoordText] = useState("");
  const [coordError, setCoordError] = useState<string | null>(null);
  const [shareStatus, setShareStatus] = useState<string | null>(null);

  const dimStructs = STRUCTURE_TYPES.filter((s) => s.dim === dimension);

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseCoordinateInput(coordText);
    if (!parsed) {
      setCoordError("Enter 'X, Z' or paste F3+C (/execute in ...)");
      return;
    }
    setCoordError(null);
    onJumpTo(parsed.x, parsed.z, parsed.dim);
  };

  const handleShare = async () => {
    const url = await onShareMap();
    if (url) {
      await navigator.clipboard?.writeText(url);
      setShareStatus("Link copied!");
      setTimeout(() => setShareStatus(null), 2500);
    }
  };

  return (
    <aside className="w-80 shrink-0 border-r border-zinc-800 bg-zinc-950 flex flex-col overflow-y-auto h-full">
      {/* Seed & Version */}
      <div className="p-3 border-b border-zinc-800 space-y-2.5">
        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1.5">
            World Seed (number or text)
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={seedInput}
              onChange={(e) => onSeedInputChange(e.target.value)}
              placeholder="e.g. -4172144997902289642"
              className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded-md px-2.5 py-1.5 text-sm font-mono text-zinc-100 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={onRandomSeed}
              title="Random Seed"
              className="px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 transition"
            >
              <Dices className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-1 text-[11px] font-mono text-zinc-500 truncate">
            Numeric: {parsedSeed.toString()}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1">
              Version
            </label>
            <select
              value={mcVersion}
              onChange={(e) => onVersionChange(e.target.value)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-2 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
            >
              {MC_VERSIONS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1">
              Dimension
            </label>
            <select
              value={dimension}
              onChange={(e) => onDimensionChange(e.target.value as DimensionId)}
              className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-2 py-1.5 text-xs text-zinc-100 focus:outline-none focus:border-emerald-500"
            >
              {Object.values(DIMENSIONS).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Go To Coordinates / F3+C */}
      <form onSubmit={handleJumpSubmit} className="p-3 border-b border-zinc-800 space-y-1.5">
        <label className="flex items-center gap-1.5 text-xs font-medium text-zinc-400">
          <Crosshair className="w-3.5 h-3.5" />
          <span>Jump to Coordinates / Paste F3+C</span>
        </label>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={coordText}
            onChange={(e) => setCoordText(e.target.value)}
            placeholder="X, Z or /execute in ..."
            className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-zinc-100 focus:outline-none focus:border-emerald-500"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition"
          >
            Go
          </button>
        </div>
        {coordError && <p className="text-[11px] text-rose-400">{coordError}</p>}
      </form>

      {/* Overlays & Layers */}
      <div className="p-3 border-b border-zinc-800 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 uppercase tracking-wider">
          <Layers className="w-3.5 h-3.5 text-emerald-400" />
          <span>Map Layers</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showBiomes}
              onChange={() => onToggleLayer("biomes")}
              className="accent-emerald-500"
            />
            Biomes
          </label>
          <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showSlimeChunks}
              onChange={() => onToggleLayer("slime")}
              className="accent-emerald-500"
            />
            Slime Chunks
          </label>
          <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showChunkGrid}
              onChange={() => onToggleLayer("chunkGrid")}
              className="accent-emerald-500"
            />
            Chunk Grid
          </label>
          <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showRegionGrid}
              onChange={() => onToggleLayer("regionGrid")}
              className="accent-emerald-500"
            />
            Region Grid
          </label>
          {dimension === "overworld" && (
            <>
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showStrongholds}
                  onChange={() => onToggleLayer("strongholds")}
                  className="accent-emerald-500"
                />
                Strongholds
              </label>
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSpawn}
                  onChange={() => onToggleLayer("spawn")}
                  className="accent-emerald-500"
                />
                World Spawn
              </label>
            </>
          )}
        </div>
      </div>

      {/* Structures */}
      <div className="p-3 border-b border-zinc-800 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
            Structures
          </span>
          <div className="flex gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => onSetAllStructs(true)}
              className="text-emerald-400 hover:underline"
            >
              All
            </button>
            <button
              type="button"
              onClick={() => onSetAllStructs(false)}
              className="text-zinc-400 hover:underline"
            >
              None
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto pr-1">
          {dimStructs.map((st) => {
            const enabled = (structMask & (1 << st.id)) !== 0;
            return (
              <label
                key={st.id}
                className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer hover:bg-zinc-900 px-1.5 py-1 rounded"
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={enabled}
                    onChange={() => onToggleStruct(st.id)}
                    className="accent-emerald-500"
                  />
                  <span>{st.name}</span>
                </span>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-white"
                  style={{ backgroundColor: st.color }}
                >
                  {st.short}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Pins & Share */}
      <div className="p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">
            Pins ({pins.length})
          </span>
          <button
            type="button"
            onClick={onTogglePinMode}
            className={`flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition ${
              pinMode
                ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>{pinMode ? "Click Map..." : "Drop Pin"}</span>
          </button>
        </div>

        {pins.length > 0 && (
          <div className="space-y-1 max-h-36 overflow-y-auto">
            {pins.map((pin) => (
              <div
                key={pin.id}
                className="flex items-center justify-between bg-zinc-900 border border-zinc-800 rounded px-2 py-1 text-xs"
              >
                <button
                  type="button"
                  onClick={() => onJumpTo(pin.x, pin.z)}
                  className="text-left truncate hover:text-emerald-400 transition"
                >
                  <span className="font-medium text-zinc-200">{pin.label}</span>{" "}
                  <span className="font-mono text-zinc-500">
                    ({pin.x}, {pin.z})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onRemovePin(pin.id)}
                  className="text-zinc-500 hover:text-rose-400 ml-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleShare}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-md bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-medium text-zinc-100 transition"
        >
          {shareStatus ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-400">{shareStatus}</span>
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5" />
              <span>Save & Share Map Link</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
