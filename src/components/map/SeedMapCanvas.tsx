"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { workerPool } from "@/lib/worker-pool";
import {
  DIMENSIONS,
  DimensionId,
  STRUCTURE_BY_ID,
  getMcVersionEnum,
  seedToLoHi,
} from "@/lib/mc-constants";
import type { StructurePoint } from "@/lib/wasm-types";
import { isSlimeChunkJS } from "@/lib/slime";

export interface MapPin {
  id: string;
  x: number;
  z: number;
  label: string;
  color?: string;
}

export interface SeedMapCanvasProps {
  seed: bigint;
  mcVersion: string;
  dimension: DimensionId;
  centerX: number;
  centerZ: number;
  blocksPerPixel: number;
  showBiomes: boolean;
  showSlimeChunks: boolean;
  showChunkGrid: boolean;
  showRegionGrid: boolean;
  showStrongholds: boolean;
  showSpawn: boolean;
  structMask: number;
  pins: MapPin[];
  pinMode: boolean;
  onViewportChange: (centerX: number, centerZ: number, blocksPerPixel: number) => void;
  onAddPin: (x: number, z: number) => void;
}

interface CachedTile {
  canvas: HTMLCanvasElement;
  biomes: Int32Array;
  size: number;
  scale: number;
  tx: number;
  tz: number;
  lastUsed: number;
}

const TILE_CELLS = 128;
const MAX_CACHED_TILES = 350;

function pickScale(blocksPerPixel: number): 1 | 4 | 16 | 64 {
  if (blocksPerPixel <= 1.25) return 1;
  if (blocksPerPixel <= 5) return 4;
  if (blocksPerPixel <= 20) return 16;
  return 64;
}

export function SeedMapCanvas({
  seed,
  mcVersion,
  dimension,
  centerX,
  centerZ,
  blocksPerPixel,
  showBiomes,
  showSlimeChunks,
  showChunkGrid,
  showRegionGrid,
  showStrongholds,
  showSpawn,
  structMask,
  pins,
  pinMode,
  onViewportChange,
  onAddPin,
}: SeedMapCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const tilesRef = useRef<Map<string, CachedTile>>(new Map());
  const inFlightRef = useRef<Map<string, AbortController>>(new Map());
  const structuresRef = useRef<StructurePoint[]>([]);
  const spawnRef = useRef<{ x: number; z: number } | null>(null);
  const strongholdsRef = useRef<{ x: number; z: number }[]>([]);

  const [size, setSize] = useState({ width: 800, height: 600 });
  const [cursorInfo, setCursorInfo] = useState<{
    x: number;
    z: number;
    biomeName: string;
    hoveredStruct: StructurePoint | null;
  } | null>(null);
  const [copiedToast, setCopiedToast] = useState<string | null>(null);

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origCenterX: number;
    origCenterZ: number;
    moved: boolean;
  } | null>(null);

  const mcEnum = getMcVersionEnum(mcVersion);
  const dimEnum = DIMENSIONS[dimension].enumVal;
  const [seedLo, seedHi] = seedToLoHi(seed);
  const worldKey = `${mcEnum}:${dimEnum}:${seed.toString()}`;

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setSize({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Clear tile cache & fetch spawn/strongholds when world changes
  useEffect(() => {
    for (const ctrl of inFlightRef.current.values()) {
      ctrl.abort();
    }
    inFlightRef.current.clear();
    tilesRef.current.clear();
    structuresRef.current = [];
    spawnRef.current = null;
    strongholdsRef.current = [];

    if (dimension === "overworld") {
      let cancelled = false;
      workerPool
        .getSpawnAndStrongholds({
          mc: mcEnum,
          seedLo,
          seedHi,
          strongholdCount: 12,
        })
        .then((res) => {
          if (cancelled) return;
          spawnRef.current = res.spawn;
          strongholdsRef.current = res.strongholds;
          drawFrame();
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worldKey]);

  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.floor(size.width * dpr);
    const targetH = Math.floor(size.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#09090b";
    ctx.fillRect(0, 0, size.width, size.height);

    const halfW = size.width / 2;
    const halfH = size.height / 2;
    const minBlockX = centerX - halfW * blocksPerPixel;
    const maxBlockX = centerX + halfW * blocksPerPixel;
    const minBlockZ = centerZ - halfH * blocksPerPixel;
    const maxBlockZ = centerZ + halfH * blocksPerPixel;

    const scale = pickScale(blocksPerPixel);
    const tileBlocks = TILE_CELLS * scale;
    const minTx = Math.floor(minBlockX / tileBlocks);
    const maxTx = Math.floor(maxBlockX / tileBlocks);
    const minTz = Math.floor(minBlockZ / tileBlocks);
    const maxTz = Math.floor(maxBlockZ / tileBlocks);

    if (showBiomes) {
      ctx.imageSmoothingEnabled = blocksPerPixel < scale;
      for (let tx = minTx; tx <= maxTx; tx++) {
        for (let tz = minTz; tz <= maxTz; tz++) {
          const key = `${worldKey}:${scale}:${tx}:${tz}`;
          const cached = tilesRef.current.get(key);
          const wx = tx * tileBlocks;
          const wz = tz * tileBlocks;
          const sx = (wx - centerX) / blocksPerPixel + halfW;
          const sy = (wz - centerZ) / blocksPerPixel + halfH;
          const sw = tileBlocks / blocksPerPixel;

          if (cached) {
            cached.lastUsed = performance.now();
            ctx.drawImage(cached.canvas, sx, sy, sw + 0.5, sw + 0.5);
          } else {
            // Draw placeholder grid
            ctx.fillStyle = "#18181b";
            ctx.fillRect(sx, sy, sw, sw);

            if (!inFlightRef.current.has(key)) {
              const ctrl = new AbortController();
              inFlightRef.current.set(key, ctrl);
              workerPool
                .renderTile(
                  {
                    mc: mcEnum,
                    dim: dimEnum,
                    seedLo,
                    seedHi,
                    scale,
                    areaX: tx * TILE_CELLS,
                    areaZ: tz * TILE_CELLS,
                    size: TILE_CELLS,
                  },
                  ctrl.signal
                )
                .then((res) => {
                  inFlightRef.current.delete(key);
                  const off = document.createElement("canvas");
                  off.width = res.size;
                  off.height = res.size;
                  const octx = off.getContext("2d");
                  if (octx) {
                    const img = new ImageData(
                      new Uint8ClampedArray(res.rgba),
                      res.size,
                      res.size
                    );
                    octx.putImageData(img, 0, 0);
                  }
                  if (tilesRef.current.size >= MAX_CACHED_TILES) {
                    let oldestKey = "";
                    let oldestTime = Infinity;
                    for (const [k, v] of tilesRef.current.entries()) {
                      if (v.lastUsed < oldestTime) {
                        oldestTime = v.lastUsed;
                        oldestKey = k;
                      }
                    }
                    if (oldestKey) tilesRef.current.delete(oldestKey);
                  }
                  tilesRef.current.set(key, {
                    canvas: off,
                    biomes: res.biomes,
                    size: res.size,
                    scale,
                    tx,
                    tz,
                    lastUsed: performance.now(),
                  });
                  drawFrame();
                })
                .catch(() => {
                  inFlightRef.current.delete(key);
                });
            }
          }
        }
      }
    }

    // Slime chunks overlay (Overworld, zoomed in)
    if (showSlimeChunks && dimension === "overworld" && blocksPerPixel <= 4) {
      const minCx = Math.floor(minBlockX / 16);
      const maxCx = Math.floor(maxBlockX / 16);
      const minCz = Math.floor(minBlockZ / 16);
      const maxCz = Math.floor(maxBlockZ / 16);
      const chunkPx = 16 / blocksPerPixel;
      ctx.fillStyle = "rgba(34, 197, 94, 0.36)";
      ctx.strokeStyle = "rgba(74, 222, 128, 0.55)";
      ctx.lineWidth = 1;
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          if (isSlimeChunkJS(seed, cx, cz)) {
            const sx = (cx * 16 - centerX) / blocksPerPixel + halfW;
            const sy = (cz * 16 - centerZ) / blocksPerPixel + halfH;
            ctx.fillRect(sx, sy, chunkPx, chunkPx);
            if (chunkPx >= 6) {
              ctx.strokeRect(sx, sy, chunkPx, chunkPx);
            }
          }
        }
      }
    }

    // Chunk grid (16x16)
    if (showChunkGrid && blocksPerPixel <= 2.5) {
      const minCx = Math.floor(minBlockX / 16);
      const maxCx = Math.floor(maxBlockX / 16);
      const minCz = Math.floor(minBlockZ / 16);
      const maxCz = Math.floor(maxBlockZ / 16);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let cx = minCx; cx <= maxCx; cx++) {
        const sx = (cx * 16 - centerX) / blocksPerPixel + halfW;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, size.height);
      }
      for (let cz = minCz; cz <= maxCz; cz++) {
        const sy = (cz * 16 - centerZ) / blocksPerPixel + halfH;
        ctx.moveTo(0, sy);
        ctx.lineTo(size.width, sy);
      }
      ctx.stroke();
    }

    // Region grid (512x512)
    if (showRegionGrid && blocksPerPixel <= 32) {
      const minRx = Math.floor(minBlockX / 512);
      const maxRx = Math.floor(maxBlockX / 512);
      const minRz = Math.floor(minBlockZ / 512);
      const maxRz = Math.floor(maxBlockZ / 512);
      ctx.strokeStyle = "rgba(251, 191, 36, 0.25)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let rx = minRx; rx <= maxRx; rx++) {
        const sx = (rx * 512 - centerX) / blocksPerPixel + halfW;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, size.height);
      }
      for (let rz = minRz; rz <= maxRz; rz++) {
        const sy = (rz * 512 - centerZ) / blocksPerPixel + halfH;
        ctx.moveTo(0, sy);
        ctx.lineTo(size.width, sy);
      }
      ctx.stroke();
    }

    // World origin crosshair
    const originX = (0 - centerX) / blocksPerPixel + halfW;
    const originY = (0 - centerZ) / blocksPerPixel + halfH;
    if (
      originX >= -10 &&
      originX <= size.width + 10 &&
      originY >= -10 &&
      originY <= size.height + 10
    ) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(originX - 8, originY);
      ctx.lineTo(originX + 8, originY);
      ctx.moveTo(originX, originY - 8);
      ctx.lineTo(originX, originY + 8);
      ctx.stroke();
    }

    // Structures
    for (const st of structuresRef.current) {
      if ((structMask & (1 << st.type)) === 0) continue;
      const sx = (st.x - centerX) / blocksPerPixel + halfW;
      const sy = (st.z - centerZ) / blocksPerPixel + halfH;
      if (sx < -24 || sx > size.width + 24 || sy < -24 || sy > size.height + 24) {
        continue;
      }
      const meta = STRUCTURE_BY_ID.get(st.type);
      const color = meta?.color ?? "#e4e4e7";
      const short = meta?.short ?? "?";

      ctx.fillStyle = "rgba(9, 9, 11, 0.88)";
      ctx.beginPath();
      ctx.arc(sx, sy, 10, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#fafafa";
      ctx.font = "bold 9px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(short, sx, sy + 0.5);
    }

    // Strongholds
    if (showStrongholds && dimension === "overworld") {
      for (const sh of strongholdsRef.current) {
        const sx = (sh.x - centerX) / blocksPerPixel + halfW;
        const sy = (sh.z - centerZ) / blocksPerPixel + halfH;
        if (sx < -24 || sx > size.width + 24 || sy < -24 || sy > size.height + 24) {
          continue;
        }
        ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
        ctx.beginPath();
        ctx.arc(sx, sy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = "#7dd3fc";
        ctx.font = "bold 9px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("SH", sx, sy + 0.5);
      }
    }

    // World Spawn
    if (showSpawn && dimension === "overworld" && spawnRef.current) {
      const sx = (spawnRef.current.x - centerX) / blocksPerPixel + halfW;
      const sy = (spawnRef.current.z - centerZ) / blocksPerPixel + halfH;
      if (sx >= -24 && sx <= size.width + 24 && sy >= -24 && sy <= size.height + 24) {
        ctx.fillStyle = "#10b981";
        ctx.beginPath();
        ctx.arc(sx, sy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ecfdf5";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#ecfdf5";
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Spawn", sx, sy - 13);
      }
    }

    // Custom Pins
    for (const pin of pins) {
      const sx = (pin.x - centerX) / blocksPerPixel + halfW;
      const sy = (pin.z - centerZ) / blocksPerPixel + halfH;
      if (sx < -40 || sx > size.width + 40 || sy < -40 || sy > size.height + 40) {
        continue;
      }
      ctx.fillStyle = pin.color || "#f43f5e";
      ctx.beginPath();
      ctx.arc(sx, sy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = "rgba(9, 9, 11, 0.85)";
      const label = pin.label || `${pin.x}, ${pin.z}`;
      ctx.font = "600 11px sans-serif";
      const tw = ctx.measureText(label).width;
      ctx.fillRect(sx - tw / 2 - 4, sy - 25, tw + 8, 16);
      ctx.fillStyle = "#f4f4f5";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, sx, sy - 17);
    }

    ctx.restore();
  }, [
    size,
    centerX,
    centerZ,
    blocksPerPixel,
    showBiomes,
    showSlimeChunks,
    showChunkGrid,
    showRegionGrid,
    showStrongholds,
    showSpawn,
    structMask,
    pins,
    dimension,
    seed,
    seedLo,
    seedHi,
    mcEnum,
    dimEnum,
    worldKey,
  ]);

  // Redraw on any visual state change
  useEffect(() => {
    drawFrame();
  }, [drawFrame]);

  // Debounced structure query for viewport
  useEffect(() => {
    if (structMask === 0 || blocksPerPixel > 48) {
      structuresRef.current = [];
      drawFrame();
      return;
    }
    const timer = setTimeout(() => {
      const halfW = (size.width / 2) * blocksPerPixel;
      const halfH = (size.height / 2) * blocksPerPixel;
      const pad = 256;
      workerPool
        .getStructuresInBox({
          mc: mcEnum,
          dim: dimEnum,
          seedLo,
          seedHi,
          minX: Math.floor(centerX - halfW - pad),
          minZ: Math.floor(centerZ - halfH - pad),
          maxX: Math.ceil(centerX + halfW + pad),
          maxZ: Math.ceil(centerZ + halfH + pad),
          structMask,
        })
        .then((res) => {
          structuresRef.current = res;
          drawFrame();
        })
        .catch(() => {});
    }, 90);
    return () => clearTimeout(timer);
  }, [
    centerX,
    centerZ,
    blocksPerPixel,
    size,
    structMask,
    mcEnum,
    dimEnum,
    seedLo,
    seedHi,
    drawFrame,
  ]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, z: 0, sx: 0, sy: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const x = Math.round(centerX + (sx - size.width / 2) * blocksPerPixel);
    const z = Math.round(centerZ + (sy - size.height / 2) * blocksPerPixel);
    return { x, z, sx, sy };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origCenterX: centerX,
      origCenterZ: centerZ,
      moved: false,
    };
  };

  const biomeLookupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragRef.current?.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dragRef.current.moved = true;
      }
      onViewportChange(
        dragRef.current.origCenterX - dx * blocksPerPixel,
        dragRef.current.origCenterZ - dy * blocksPerPixel,
        blocksPerPixel
      );
      return;
    }

    const { x, z, sx, sy } = screenToWorld(e.clientX, e.clientY);
    // Hit-test structures
    let hoveredStruct: StructurePoint | null = null;
    for (const st of structuresRef.current) {
      if ((structMask & (1 << st.type)) === 0) continue;
      const stSx = (st.x - centerX) / blocksPerPixel + size.width / 2;
      const stSy = (st.z - centerZ) / blocksPerPixel + size.height / 2;
      if (Math.hypot(sx - stSx, sy - stSy) <= 12) {
        hoveredStruct = st;
        break;
      }
    }

    setCursorInfo((prev) => ({
      x,
      z,
      biomeName: prev?.biomeName ?? "...",
      hoveredStruct,
    }));

    if (biomeLookupTimer.current) clearTimeout(biomeLookupTimer.current);
    biomeLookupTimer.current = setTimeout(() => {
      workerPool
        .getBiomeAt({
          mc: mcEnum,
          dim: dimEnum,
          seedLo,
          seedHi,
          x,
          y: dimension === "end" ? 0 : 64,
          z,
        })
        .then((res) => {
          setCursorInfo((prev) =>
            prev ? { ...prev, biomeName: res.biomeName.replace(/_/g, " ") } : prev
          );
        })
        .catch(() => {});
    }, 35);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current?.moved ?? false;
    dragRef.current = null;
    if (wasMoved) return;

    const { x, z } = screenToWorld(e.clientX, e.clientY);
    if (pinMode || e.shiftKey) {
      onAddPin(x, z);
      return;
    }
    if (cursorInfo?.hoveredStruct) {
      const cmd = `/tp @s ${cursorInfo.hoveredStruct.x} ~ ${cursorInfo.hoveredStruct.z}`;
      navigator.clipboard?.writeText(cmd);
      setCopiedToast(`Copied: ${cmd}`);
      setTimeout(() => setCopiedToast(null), 2000);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.2 : 1 / 1.2;
    const nextBpp = Math.min(Math.max(blocksPerPixel * factor, 0.25), 64);

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const worldX = centerX + (sx - size.width / 2) * blocksPerPixel;
    const worldZ = centerZ + (sy - size.height / 2) * blocksPerPixel;

    const nextCenterX = worldX - (sx - size.width / 2) * nextBpp;
    const nextCenterZ = worldZ - (sy - size.height / 2) * nextBpp;
    onViewportChange(nextCenterX, nextCenterZ, nextBpp);
  };

  return (
    <div
      ref={containerRef}
      className="relative flex-1 w-full h-full overflow-hidden bg-zinc-950 select-none"
    >
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={() => {
          dragRef.current = null;
        }}
        onWheel={handleWheel}
        className={`w-full h-full block ${
          pinMode ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"
        }`}
      />

      {/* Cursor & Biome HUD */}
      {cursorInfo && (
        <div className="pointer-events-none absolute bottom-4 left-4 bg-zinc-950/90 border border-zinc-800 backdrop-blur px-3 py-2 rounded-lg text-xs font-mono text-zinc-200 shadow-xl flex flex-wrap items-center gap-3">
          <span>
            X: <strong className="text-emerald-400">{cursorInfo.x}</strong>{" "}
            Z: <strong className="text-emerald-400">{cursorInfo.z}</strong>
          </span>
          <span className="text-zinc-500">|</span>
          <span>
            Chunk: ({Math.floor(cursorInfo.x / 16)},{" "}
            {Math.floor(cursorInfo.z / 16)})
          </span>
          <span className="text-zinc-500">|</span>
          <span className="capitalize text-amber-300">
            {cursorInfo.biomeName}
          </span>
          {cursorInfo.hoveredStruct && (
            <>
              <span className="text-zinc-500">|</span>
              <span className="text-sky-300">
                {STRUCTURE_BY_ID.get(cursorInfo.hoveredStruct.type)?.name ??
                  "Structure"}{" "}
                ({cursorInfo.hoveredStruct.x}, {cursorInfo.hoveredStruct.z}) —
                Click to copy /tp
              </span>
            </>
          )}
        </div>
      )}

      {/* Scale indicator */}
      <div className="pointer-events-none absolute bottom-4 right-4 bg-zinc-950/90 border border-zinc-800 px-2.5 py-1.5 rounded-lg text-[11px] font-mono text-zinc-400">
        {blocksPerPixel.toFixed(2)} blocks/px
      </div>

      {copiedToast && (
        <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-xs font-medium px-3 py-1.5 rounded-full shadow-lg">
          {copiedToast}
        </div>
      )}
    </div>
  );
}
