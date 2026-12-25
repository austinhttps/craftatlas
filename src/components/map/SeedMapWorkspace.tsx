"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  DEFAULT_STRUCTURE_MASK,
  DimensionId,
  STRUCTURE_TYPES,
  generateRandomSeed,
  parseSeedInput,
} from "@/lib/mc-constants";
import { MapPin, SeedMapCanvas } from "./SeedMapCanvas";
import { SeedMap3D } from "./SeedMap3D";
import { MapSidebar } from "./MapSidebar";

export function SeedMapWorkspace() {
  const [seedInput, setSeedInput] = useState("-4172144997902289642");
  const [mcVersion, setMcVersion] = useState("26.4");
  const [dimension, setDimension] = useState<DimensionId>("overworld");

  const [centerX, setCenterX] = useState(0);
  const [centerZ, setCenterZ] = useState(0);
  const [blocksPerPixel, setBlocksPerPixel] = useState(4);

  const [showBiomes, setShowBiomes] = useState(true);
  const [showSlimeChunks, setShowSlimeChunks] = useState(false);
  const [showChunkGrid, setShowChunkGrid] = useState(false);
  const [showRegionGrid, setShowRegionGrid] = useState(false);
  const [showStrongholds, setShowStrongholds] = useState(true);
  const [showSpawn, setShowSpawn] = useState(true);
  const [structMask, setStructMask] = useState(DEFAULT_STRUCTURE_MASK);

  const [pins, setPins] = useState<MapPin[]>([]);
  const [pinMode, setPinMode] = useState(false);
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d");

  // Sync URL query parameters and optional ?map=<id> after mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const qSeed = params.get("seed");
    const qVer = params.get("v");
    const qDim = params.get("dim");
    const qX = params.get("x");
    const qZ = params.get("z");
    const qBpp = params.get("bpp");

    if (qSeed !== null) setSeedInput(qSeed);
    if (qVer !== null) setMcVersion(qVer);
    if (qDim === "overworld" || qDim === "nether" || qDim === "end") {
      setDimension(qDim);
    }
    if (qX !== null && !Number.isNaN(Number(qX))) setCenterX(Number(qX));
    if (qZ !== null && !Number.isNaN(Number(qZ))) setCenterZ(Number(qZ));
    if (qBpp !== null && !Number.isNaN(Number(qBpp))) {
      setBlocksPerPixel(Number(qBpp));
    }

    const mapId = params.get("map");
    if (!mapId) return;
    fetch(`/api/maps?id=${encodeURIComponent(mapId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setSeedInput(data.seedStr);
        setMcVersion(data.mcVersion);
        if (
          data.dimension === "overworld" ||
          data.dimension === "nether" ||
          data.dimension === "end"
        ) {
          setDimension(data.dimension);
        }
        setCenterX(data.centerX);
        setCenterZ(data.centerZ);
        setBlocksPerPixel(data.zoom || 4);
        try {
          setPins(JSON.parse(data.pinsJson || "[]"));
        } catch {}
      })
      .catch(() => {});
  }, []);

  const parsedSeed = parseSeedInput(seedInput);

  const handleViewportChange = useCallback(
    (nx: number, nz: number, nbpp: number) => {
      setCenterX(nx);
      setCenterZ(nz);
      setBlocksPerPixel(nbpp);
    },
    []
  );

  const handleAddPin = useCallback((x: number, z: number) => {
    const label = window.prompt(`Pin label for (${x}, ${z}):`, `Pin ${x}, ${z}`);
    if (label === null) {
      setPinMode(false);
      return;
    }
    setPins((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random()}`, x, z, label: label || `${x}, ${z}` },
    ]);
    setPinMode(false);
  }, []);

  const handleShareMap = async (): Promise<string | null> => {
    try {
      const res = await fetch("/api/maps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seedStr: seedInput,
          mcVersion,
          dimension,
          centerX: Math.round(centerX),
          centerZ: Math.round(centerZ),
          zoom: blocksPerPixel,
          pins,
        }),
      });
      if (!res.ok) return window.location.href;
      const data = await res.json();
      const url = `${window.location.origin}/?map=${data.id}`;
      window.history.replaceState(null, "", `/?map=${data.id}`);
      return url;
    } catch {
      return window.location.href;
    }
  };

  return (
    <div className="flex-1 flex min-h-0 h-full overflow-hidden">
      <MapSidebar
        seedInput={seedInput}
        parsedSeed={parsedSeed}
        mcVersion={mcVersion}
        dimension={dimension}
        showBiomes={showBiomes}
        showSlimeChunks={showSlimeChunks}
        showChunkGrid={showChunkGrid}
        showRegionGrid={showRegionGrid}
        showStrongholds={showStrongholds}
        showSpawn={showSpawn}
        structMask={structMask}
        pins={pins}
        pinMode={pinMode}
        onSeedInputChange={setSeedInput}
        onRandomSeed={() => setSeedInput(generateRandomSeed().toString())}
        onVersionChange={setMcVersion}
        onDimensionChange={setDimension}
        onJumpTo={(x, z, dim) => {
          setCenterX(x);
          setCenterZ(z);
          if (dim) setDimension(dim);
        }}
        onToggleLayer={(layer) => {
          if (layer === "biomes") setShowBiomes((v) => !v);
          if (layer === "slime") setShowSlimeChunks((v) => !v);
          if (layer === "chunkGrid") setShowChunkGrid((v) => !v);
          if (layer === "regionGrid") setShowRegionGrid((v) => !v);
          if (layer === "strongholds") setShowStrongholds((v) => !v);
          if (layer === "spawn") setShowSpawn((v) => !v);
        }}
        onToggleStruct={(id) => setStructMask((m) => m ^ (1 << id))}
        onSetAllStructs={(enabled) => {
          let next = structMask;
          for (const st of STRUCTURE_TYPES) {
            if (st.dim !== dimension) continue;
            if (enabled) next |= 1 << st.id;
            else next &= ~(1 << st.id);
          }
          setStructMask(next);
        }}
        onTogglePinMode={() => setPinMode((v) => !v)}
        onRemovePin={(id) =>
          setPins((prev) => prev.filter((p) => p.id !== id))
        }
        onShareMap={handleShareMap}
      />
      <div className="relative flex-1 flex min-w-0 h-full overflow-hidden">
        <div className="absolute top-3 right-3 z-20 flex items-center bg-zinc-950/90 border border-zinc-800 rounded-lg p-1 shadow-lg">
          <button
            type="button"
            onClick={() => setViewMode("2d")}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
              viewMode === "2d"
                ? "bg-emerald-600 text-white"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            2D Map
          </button>
          <button
            type="button"
            onClick={() => setViewMode("3d")}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
              viewMode === "3d"
                ? "bg-emerald-600 text-white"
                : "text-zinc-400 hover:text-zinc-100"
            }`}
          >
            3D Terrain
          </button>
        </div>

        {viewMode === "2d" ? (
          <SeedMapCanvas
            seed={parsedSeed}
            mcVersion={mcVersion}
            dimension={dimension}
            centerX={centerX}
            centerZ={centerZ}
            blocksPerPixel={blocksPerPixel}
            showBiomes={showBiomes}
            showSlimeChunks={showSlimeChunks}
            showChunkGrid={showChunkGrid}
            showRegionGrid={showRegionGrid}
            showStrongholds={showStrongholds}
            showSpawn={showSpawn}
            structMask={structMask}
            pins={pins}
            pinMode={pinMode}
            onViewportChange={handleViewportChange}
            onAddPin={handleAddPin}
          />
        ) : (
          <SeedMap3D
            seed={parsedSeed}
            mcVersion={mcVersion}
            dimension={dimension}
            centerX={centerX}
            centerZ={centerZ}
            structMask={structMask}
            showSpawn={showSpawn}
          />
        )}
      </div>
    </div>
  );
}
