"use client";

import type {
  BiomeConstraint,
  HeightMeshResult,
  SlimeConstraint,
  StructureConstraint,
  StructurePoint,
  TileResult,
  WorkerRequest,
  WorkerResponse,
} from "./wasm-types";

interface PendingJob {
  id: number;
  req: WorkerRequest;
  resolve: (res: WorkerResponse) => void;
  reject: (err: Error) => void;
  aborted?: boolean;
}

class WorldgenWorkerPool {
  private workers: Worker[] = [];
  private busy = new Set<number>();
  private activeJobByWorker = new Map<number, PendingJob>();
  private queue: PendingJob[] = [];
  private nextId = 1;
  private initialized = false;

  private ensureInit() {
    if (this.initialized || typeof window === "undefined") return;
    this.initialized = true;
    const count = Math.min(Math.max(navigator.hardwareConcurrency || 4, 2), 8);
    for (let i = 0; i < count; i++) {
      const worker = new Worker(
        new URL("../workers/worldgen.worker.ts", import.meta.url),
        { type: "module" }
      );
      worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
        const res = ev.data;
        const job = this.activeJobByWorker.get(i);
        this.activeJobByWorker.delete(i);
        this.busy.delete(i);
        if (job) {
          if (job.aborted) {
            job.reject(new Error("Aborted"));
          } else if (!res.ok) {
            job.reject(new Error(res.error));
          } else {
            job.resolve(res);
          }
        }
        this.pump();
      };
      worker.onerror = (err) => {
        const job = this.activeJobByWorker.get(i);
        this.activeJobByWorker.delete(i);
        this.busy.delete(i);
        if (job) job.reject(new Error(err.message || "Worker error"));
        this.pump();
      };
      this.workers.push(worker);
    }
  }

  private pump() {
    if (this.queue.length === 0) return;
    for (let i = 0; i < this.workers.length && this.queue.length > 0; i++) {
      if (this.busy.has(i)) continue;
      // Pop next non-aborted job
      let job: PendingJob | undefined;
      while (this.queue.length > 0) {
        const candidate = this.queue.shift()!;
        if (!candidate.aborted) {
          job = candidate;
          break;
        }
        candidate.reject(new Error("Aborted"));
      }
      if (!job) break;
      this.busy.add(i);
      this.activeJobByWorker.set(i, job);
      this.workers[i].postMessage(job.req);
    }
  }

  private enqueue(
    buildReq: (id: number) => WorkerRequest,
    signal?: AbortSignal
  ): Promise<WorkerResponse> {
    this.ensureInit();
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(new Error("Aborted"));
        return;
      }
      const id = this.nextId++;
      const job: PendingJob = {
        id,
        req: buildReq(id),
        resolve,
        reject,
      };
      if (signal) {
        signal.addEventListener(
          "abort",
          () => {
            job.aborted = true;
          },
          { once: true }
        );
      }
      this.queue.push(job);
      this.pump();
    });
  }

  get workerCount(): number {
    this.ensureInit();
    return this.workers.length;
  }

  async renderTile(
    params: {
      mc: number;
      dim: number;
      seedLo: number;
      seedHi: number;
      scale: number;
      areaX: number;
      areaZ: number;
      size: number;
    },
    signal?: AbortSignal
  ): Promise<TileResult> {
    const res = await this.enqueue(
      (id) => ({ id, type: "RENDER_TILE", ...params }),
      signal
    );
    if (!res.ok || res.type !== "RENDER_TILE") throw new Error("Unexpected response");
    return {
      rgba: new Uint8ClampedArray(res.rgbaBuffer),
      biomes: new Int32Array(res.biomeBuffer),
      size: res.size,
    };
  }

  async renderHeightMesh(
    params: {
      mc: number;
      dim: number;
      seedLo: number;
      seedHi: number;
      areaX: number;
      areaZ: number;
      size: number;
    },
    signal?: AbortSignal
  ): Promise<HeightMeshResult> {
    const res = await this.enqueue(
      (id) => ({ id, type: "RENDER_HEIGHT_MESH", ...params }),
      signal
    );
    if (!res.ok || res.type !== "RENDER_HEIGHT_MESH") {
      throw new Error("Unexpected response");
    }
    return {
      heights: new Float32Array(res.heightBuffer),
      rgba: new Uint8ClampedArray(res.rgbaBuffer),
      biomes: new Int32Array(res.biomeBuffer),
      size: res.size,
    };
  }

  async getStructuresInBox(params: {
    mc: number;
    dim: number;
    seedLo: number;
    seedHi: number;
    minX: number;
    minZ: number;
    maxX: number;
    maxZ: number;
    structMask: number;
  }): Promise<StructurePoint[]> {
    const res = await this.enqueue((id) => ({
      id,
      type: "GET_STRUCTURES",
      ...params,
    }));
    if (!res.ok || res.type !== "GET_STRUCTURES") throw new Error("Unexpected response");
    return res.structures;
  }

  async getSpawnAndStrongholds(params: {
    mc: number;
    seedLo: number;
    seedHi: number;
    strongholdCount: number;
  }): Promise<{
    spawn: { x: number; z: number };
    strongholds: { x: number; z: number }[];
  }> {
    const res = await this.enqueue((id) => ({
      id,
      type: "GET_SPAWN_AND_STRONGHOLDS",
      ...params,
    }));
    if (!res.ok || res.type !== "GET_SPAWN_AND_STRONGHOLDS") {
      throw new Error("Unexpected response");
    }
    return { spawn: res.spawn, strongholds: res.strongholds };
  }

  async getBiomeAt(params: {
    mc: number;
    dim: number;
    seedLo: number;
    seedHi: number;
    x: number;
    y: number;
    z: number;
  }): Promise<{ biomeId: number; biomeName: string }> {
    const res = await this.enqueue((id) => ({
      id,
      type: "GET_BIOME_AT",
      ...params,
    }));
    if (!res.ok || res.type !== "GET_BIOME_AT") throw new Error("Unexpected response");
    return { biomeId: res.biomeId, biomeName: res.biomeName };
  }

  async findLow20Prefixes(
    mc: number,
    structs: StructureConstraint[]
  ): Promise<number[]> {
    const res = await this.enqueue((id) => ({
      id,
      type: "FIND_LOW20_PREFIXES",
      mc,
      structs,
    }));
    if (!res.ok || res.type !== "FIND_LOW20_PREFIXES") {
      throw new Error("Unexpected response");
    }
    return res.prefixes;
  }

  async scan48BitBatch(
    params: {
      mc: number;
      low20: number;
      hiStart: number;
      hiCount: number;
      structs: StructureConstraint[];
      slimes: SlimeConstraint[];
    },
    signal?: AbortSignal
  ): Promise<number[]> {
    const res = await this.enqueue(
      (id) => ({ id, type: "SCAN_48BIT_BATCH", ...params }),
      signal
    );
    if (!res.ok || res.type !== "SCAN_48BIT_BATCH") {
      throw new Error("Unexpected response");
    }
    return res.seedsLoHi;
  }

  async verify64Bit(
    params: {
      mc: number;
      s48Lo: number;
      s48Hi: number;
      biomes: BiomeConstraint[];
    },
    signal?: AbortSignal
  ): Promise<number[]> {
    const res = await this.enqueue(
      (id) => ({ id, type: "VERIFY_64BIT", ...params }),
      signal
    );
    if (!res.ok || res.type !== "VERIFY_64BIT") throw new Error("Unexpected response");
    return res.seedsLoHi;
  }
}

export const workerPool = new WorldgenWorkerPool();
