"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { workerPool } from "@/lib/worker-pool";
import {
  DIMENSIONS,
  DimensionId,
  STRUCTURE_BY_ID,
  getMcVersionEnum,
  seedToLoHi,
} from "@/lib/mc-constants";

interface SeedMap3DProps {
  seed: bigint;
  mcVersion: string;
  dimension: DimensionId;
  centerX: number;
  centerZ: number;
  structMask: number;
  showSpawn: boolean;
}

const MESH_SIZE = 192; // 192 * 4 = 768x768 blocks
const BLOCK_STEP = 4;
const SEA_LEVEL = 63;

type TreeKind = "oak" | "spruce" | "birch" | "jungle" | "cherry" | "acacia" | "pale";

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function hash2D(x: number, z: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function getBiomeSurfaceRgb(
  biomeId: number,
  h: number,
  dim: DimensionId
): [number, number, number] {
  if (dim === "nether") {
    switch (biomeId) {
      case 171: // crimson_forest
        return hexToRgb(0x8c1c28);
      case 172: // warped_forest
        return hexToRgb(0x167e86);
      case 170: // soul_sand_valley
        return hexToRgb(0x4f3d33);
      case 173: // basalt_deltas
        return hexToRgb(0x494a54);
      default:
        return hexToRgb(0x6e2626);
    }
  }
  if (dim === "end") {
    return hexToRgb(0xdbde9f);
  }

  switch (biomeId) {
    case 2: // desert
    case 17: // desert_hills
    case 130: // desert_lakes
      return hexToRgb(0xdbd3a0);
    case 37: // badlands
    case 38: // wooded_badlands
    case 39: // badlands_plateau
    case 165: // eroded_badlands
    case 166:
    case 167: {
      const band = Math.abs(h) % 6;
      if (band === 0 || band === 3) return hexToRgb(0xb8643c);
      if (band === 1 || band === 4) return hexToRgb(0xd68848);
      return hexToRgb(0x9e4c30);
    }
    case 12: // snowy_plains
    case 13: // snowy_mountains
    case 26: // snowy_beach
    case 30: // snowy_taiga
    case 31:
    case 140: // ice_spikes
    case 158:
    case 178: // grove
    case 179: // snowy_slopes
    case 180: // jagged_peaks
    case 181: // frozen_peaks
      return hexToRgb(0xedf4f7);
    case 182: // stony_peaks
    case 25: // stone_shore
    case 131: // windswept_gravelly_hills
      return hexToRgb(0x848689);
    case 14: // mushroom_fields
    case 15: // mushroom_field_shore
      return hexToRgb(0x8b7985);
    case 16: // beach
      return hexToRgb(0xdbd3a0);
    case 6: // swamp
    case 134:
      return hexToRgb(0x6a7039);
    case 184: // mangrove_swamp
      return hexToRgb(0x4c763c);
    case 21: // jungle
    case 22:
    case 23: // sparse_jungle
    case 149:
    case 151:
    case 168: // bamboo_jungle
    case 169:
      return hexToRgb(0x59c93c);
    case 29: // dark_forest
    case 157:
      return hexToRgb(0x507a32);
    case 186: // pale_garden
      return hexToRgb(0x768577);
    case 185: // cherry_grove
      return hexToRgb(0xa4d45b);
    case 35: // savanna
    case 36:
    case 163: // windswept_savanna
    case 164:
      return hexToRgb(0xbfb755);
    case 5: // taiga
    case 19:
    case 32: // old_growth_pine_taiga
    case 33:
    case 133:
    case 160: // old_growth_spruce_taiga
    case 161:
      return hexToRgb(0x6f9e6b);
    case 27: // birch_forest
    case 28:
    case 155: // old_growth_birch_forest
    case 156:
      return hexToRgb(0x82b862);
    case 4: // forest
    case 18:
    case 132: // flower_forest
      return hexToRgb(0x79c05a);
    case 177: // meadow
      return hexToRgb(0x83bb6d);
    default: // plains, hills, etc.
      return hexToRgb(0x8ec156);
  }
}

function getTreeSpec(biomeId: number): { kind: TreeKind; density: number } | null {
  switch (biomeId) {
    case 185: // cherry_grove
      return { kind: "cherry", density: 0.12 };
    case 4: // forest
    case 18:
    case 132: // flower_forest
      return { kind: "oak", density: 0.14 };
    case 27: // birch_forest
    case 28:
    case 155: // old_growth_birch_forest
    case 156:
      return { kind: "birch", density: 0.14 };
    case 29: // dark_forest
    case 157:
      return { kind: "oak", density: 0.24 };
    case 186: // pale_garden
      return { kind: "pale", density: 0.2 };
    case 5: // taiga
    case 19:
    case 30: // snowy_taiga
    case 32: // old_growth_pine_taiga
    case 160: // old_growth_spruce_taiga
    case 178: // grove
      return { kind: "spruce", density: 0.16 };
    case 21: // jungle
    case 22:
    case 149:
    case 168: // bamboo_jungle
      return { kind: "jungle", density: 0.24 };
    case 23: // sparse_jungle
      return { kind: "jungle", density: 0.06 };
    case 35: // savanna
    case 36:
      return { kind: "acacia", density: 0.04 };
    case 6: // swamp
    case 184: // mangrove_swamp
      return { kind: "oak", density: 0.07 };
    case 1: // plains
    case 129:
    case 177: // meadow
      return { kind: "oak", density: 0.012 };
    default:
      return null;
  }
}

function getColumnBlockColors(
  biomeId: number,
  h: number,
  maxSlope: number,
  dim: DimensionId
): { top: [number, number, number]; side: [number, number, number] } {
  if (dim !== "overworld") {
    const c = getBiomeSurfaceRgb(biomeId, h, dim);
    return { top: c, side: c };
  }

  const isColdBiome =
    biomeId === 12 ||
    biomeId === 13 ||
    biomeId === 26 ||
    biomeId === 30 ||
    biomeId === 140 ||
    biomeId === 178 ||
    biomeId === 179 ||
    biomeId === 180 ||
    biomeId === 181;

  // Underwater seabed
  if (h < SEA_LEVEL) {
    const depthFactor = Math.max(0.5, 1 - (SEA_LEVEL - h) * 0.018);
    const base = biomeId === 2 || h >= SEA_LEVEL - 4 ? [196, 188, 142] : [115, 122, 124];
    const col: [number, number, number] = [
      Math.round(base[0] * depthFactor),
      Math.round(base[1] * depthFactor),
      Math.round(base[2] * depthFactor),
    ];
    return { top: col, side: col };
  }

  // Steep cliffs expose stone (or deepslate below y=0)
  if (maxSlope >= 4 || biomeId === 25 || biomeId === 182) {
    const stone = h < 0 ? hexToRgb(0x4a4a52) : hexToRgb(0x7d7d82);
    return { top: stone, side: stone };
  }

  // High peaks get snow
  if (h >= 138 || (isColdBiome && h >= 92)) {
    return { top: hexToRgb(0xf2f7f9), side: hexToRgb(0x888b90) };
  }

  // Shoreline beaches near sea level
  if (
    h <= SEA_LEVEL + 2 &&
    !isColdBiome &&
    biomeId !== 6 &&
    biomeId !== 184 &&
    biomeId !== 37 &&
    biomeId !== 38 &&
    biomeId !== 39
  ) {
    const sand = hexToRgb(0xdbd3a0);
    return { top: sand, side: hexToRgb(0xc7bd88) };
  }

  const top = getBiomeSurfaceRgb(biomeId, h, dim);
  const side =
    biomeId === 2 || biomeId === 17 || biomeId === 130
      ? hexToRgb(0xc9be8a)
      : biomeId === 37 || biomeId === 38 || biomeId === 39 || biomeId === 165
        ? top
        : hexToRgb(0x866043); // Minecraft dirt side wall
  return { top, side };
}

export function SeedMap3D({
  seed,
  mcVersion,
  dimension,
  centerX,
  centerZ,
  structMask,
  showSpawn,
}: SeedMap3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const mcEnum = getMcVersionEnum(mcVersion);
  const dimEnum = DIMENSIONS[dimension].enumVal;
  const [seedLo, seedHi] = seedToLoHi(seed);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const skyHex =
      dimension === "nether"
        ? 0x2b0b0b
        : dimension === "end"
          ? 0x0b0714
          : 0x78a7ff;
    const fogHex =
      dimension === "nether"
        ? 0x2b0b0b
        : dimension === "end"
          ? 0x0b0714
          : 0xc0d8ff;
    scene.background = new THREE.Color(skyHex);
    scene.fog = new THREE.Fog(fogHex, 420, 1180);

    const camera = new THREE.PerspectiveCamera(
      52,
      container.clientWidth / Math.max(1, container.clientHeight),
      1,
      4000
    );
    camera.position.set(0, 240, 380);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 50;
    controls.maxDistance = 1200;
    controls.target.set(0, 72, 0);
    controls.update();

    const hemi = new THREE.HemisphereLight(
      dimension === "overworld" ? 0xeef6ff : 0xdbeafe,
      dimension === "overworld" ? 0x56644f : 0x1e293b,
      0.95
    );
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff5e0, 1.05);
    sun.position.set(280, 480, 200);
    scene.add(sun);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    const obs = new ResizeObserver(onResize);
    obs.observe(container);

    const abortCtrl = new AbortController();
    setLoading(true);
    setError(null);

    const areaX = Math.floor(centerX / 4) - Math.floor(MESH_SIZE / 2);
    const areaZ = Math.floor(centerZ / 4) - Math.floor(MESH_SIZE / 2);
    const spanBlocks = MESH_SIZE * BLOCK_STEP;

    Promise.all([
      workerPool.renderHeightMesh(
        {
          mc: mcEnum,
          dim: dimEnum,
          seedLo,
          seedHi,
          areaX,
          areaZ,
          size: MESH_SIZE,
        },
        abortCtrl.signal
      ),
      structMask !== 0
        ? workerPool.getStructuresInBox({
            mc: mcEnum,
            dim: dimEnum,
            seedLo,
            seedHi,
            minX: Math.floor(centerX - spanBlocks / 2),
            minZ: Math.floor(centerZ - spanBlocks / 2),
            maxX: Math.ceil(centerX + spanBlocks / 2),
            maxZ: Math.ceil(centerZ + spanBlocks / 2),
            structMask,
          })
        : Promise.resolve([]),
      dimension === "overworld" && showSpawn
        ? workerPool.getSpawnAndStrongholds({
            mc: mcEnum,
            seedLo,
            seedHi,
            strongholdCount: 0,
          })
        : Promise.resolve(null),
    ])
      .then(([meshData, structs, spawnInfo]) => {
        if (abortCtrl.signal.aborted) return;

        const { heights, biomes } = meshData;
        const intHeights = new Int16Array(MESH_SIZE * MESH_SIZE);
        for (let i = 0; i < intHeights.length; i++) {
          const h = heights[i];
          intHeights[i] = Number.isFinite(h)
            ? Math.max(-64, Math.min(320, Math.round(h)))
            : 64;
        }

        // Build culled voxel-column BufferGeometry
        const positions: number[] = [];
        const normals: number[] = [];
        const colors: number[] = [];
        const indices: number[] = [];

        const waterPos: number[] = [];
        const waterColors: number[] = [];
        const waterIndices: number[] = [];

        const trees: { x: number; y: number; z: number; kind: TreeKind }[] = [];

        const halfSpan = spanBlocks / 2;
        const getH = (gx: number, gz: number) => {
          if (gx < 0 || gz < 0 || gx >= MESH_SIZE || gz >= MESH_SIZE) {
            return -64;
          }
          return intHeights[gz * MESH_SIZE + gx];
        };

        const pushQuad = (
          p0: [number, number, number],
          p1: [number, number, number],
          p2: [number, number, number],
          p3: [number, number, number],
          n: [number, number, number],
          rgb: [number, number, number],
          shade: number
        ) => {
          const base = positions.length / 3;
          positions.push(...p0, ...p1, ...p2, ...p3);
          for (let k = 0; k < 4; k++) normals.push(...n);
          const r = (rgb[0] / 255) * shade;
          const g = (rgb[1] / 255) * shade;
          const b = (rgb[2] / 255) * shade;
          for (let k = 0; k < 4; k++) colors.push(r, g, b);
          indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        };

        for (let gz = 0; gz < MESH_SIZE; gz++) {
          for (let gx = 0; gx < MESH_SIZE; gx++) {
            const idx = gz * MESH_SIZE + gx;
            const h = intHeights[idx];
            const biomeId = biomes[idx];

            const hN = getH(gx, gz - 1);
            const hS = getH(gx, gz + 1);
            const hW = getH(gx - 1, gz);
            const hE = getH(gx + 1, gz);

            const maxSlope = Math.max(h - hN, h - hS, h - hW, h - hE, 0);
            const { top, side } = getColumnBlockColors(
              biomeId,
              h,
              maxSlope,
              dimension
            );

            const x0 = gx * BLOCK_STEP - halfSpan;
            const x1 = x0 + BLOCK_STEP;
            const z0 = gz * BLOCK_STEP - halfSpan;
            const z1 = z0 + BLOCK_STEP;

            // Subtle micro-checker variation for Minecraft block texture feel
            const checker = ((gx + gz) & 1) === 0 ? 1.0 : 0.96;

            // Top face (+Y)
            pushQuad(
              [x0, h, z0],
              [x0, h, z1],
              [x1, h, z1],
              [x1, h, z0],
              [0, 1, 0],
              top,
              1.0 * checker
            );

            // Exposed side walls
            if (h > hE && gx < MESH_SIZE - 1) {
              pushQuad(
                [x1, h, z1],
                [x1, hE, z1],
                [x1, hE, z0],
                [x1, h, z0],
                [1, 0, 0],
                side,
                0.78
              );
            }
            if (h > hW && gx > 0) {
              pushQuad(
                [x0, h, z0],
                [x0, hW, z0],
                [x0, hW, z1],
                [x0, h, z1],
                [-1, 0, 0],
                side,
                0.76
              );
            }
            if (h > hS && gz < MESH_SIZE - 1) {
              pushQuad(
                [x0, h, z1],
                [x0, hS, z1],
                [x1, hS, z1],
                [x1, h, z1],
                [0, 0, 1],
                side,
                0.66
              );
            }
            if (h > hN && gz > 0) {
              pushQuad(
                [x1, h, z0],
                [x1, hN, z0],
                [x0, hN, z0],
                [x0, h, z0],
                [0, 0, -1],
                side,
                0.68
              );
            }

            // Depth-tinted water quad at y = 63
            if (dimension === "overworld" && h < SEA_LEVEL) {
              const depth = Math.min(1, (SEA_LEVEL - h) / 28);
              const wr = THREE.MathUtils.lerp(0x39 / 255, 0x12 / 255, depth);
              const wg = THREE.MathUtils.lerp(0xd2 / 255, 0x36 / 255, depth);
              const wb = THREE.MathUtils.lerp(0xde / 255, 0x78 / 255, depth);
              const wBase = waterPos.length / 3;
              const wy = SEA_LEVEL - 0.15;
              waterPos.push(x0, wy, z0, x0, wy, z1, x1, wy, z1, x1, wy, z0);
              for (let k = 0; k < 4; k++) waterColors.push(wr, wg, wb);
              waterIndices.push(
                wBase,
                wBase + 1,
                wBase + 2,
                wBase,
                wBase + 2,
                wBase + 3
              );
            }

            // Procedural voxel trees on Overworld land
            if (
              dimension === "overworld" &&
              h >= SEA_LEVEL + 2 &&
              h < 130 &&
              maxSlope <= 2 &&
              trees.length < 4500
            ) {
              const spec = getTreeSpec(biomeId);
              if (spec) {
                const wx = areaX * 4 + gx * 4;
                const wz = areaZ * 4 + gz * 4;
                if (hash2D(wx, wz) < spec.density) {
                  trees.push({
                    x: x0 + BLOCK_STEP * 0.5,
                    y: h,
                    z: z0 + BLOCK_STEP * 0.5,
                    kind: spec.kind,
                  });
                }
              }
            }
          }
        }

        const terrainGeo = new THREE.BufferGeometry();
        terrainGeo.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(positions, 3)
        );
        terrainGeo.setAttribute(
          "normal",
          new THREE.Float32BufferAttribute(normals, 3)
        );
        terrainGeo.setAttribute(
          "color",
          new THREE.Float32BufferAttribute(colors, 3)
        );
        terrainGeo.setIndex(indices);

        const terrainMat = new THREE.MeshLambertMaterial({
          vertexColors: true,
        });
        const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
        worldGroup.add(terrainMesh);

        // Depth-tinted water mesh
        if (waterPos.length > 0) {
          const waterGeo = new THREE.BufferGeometry();
          waterGeo.setAttribute(
            "position",
            new THREE.Float32BufferAttribute(waterPos, 3)
          );
          waterGeo.setAttribute(
            "color",
            new THREE.Float32BufferAttribute(waterColors, 3)
          );
          waterGeo.setIndex(waterIndices);
          waterGeo.computeVertexNormals();

          const waterMat = new THREE.MeshLambertMaterial({
            vertexColors: true,
            transparent: true,
            opacity: 0.78,
          });
          worldGroup.add(new THREE.Mesh(waterGeo, waterMat));
        }

        // Instanced procedural voxel trees
        if (trees.length > 0) {
          const trunkGeo = new THREE.BoxGeometry(1.8, 6.5, 1.8);
          const trunkMat = new THREE.MeshLambertMaterial();
          const trunkInst = new THREE.InstancedMesh(
            trunkGeo,
            trunkMat,
            trees.length
          );

          const canopyGeo = new THREE.BoxGeometry(6.2, 5.2, 6.2);
          const canopyMat = new THREE.MeshLambertMaterial();
          const canopyInst = new THREE.InstancedMesh(
            canopyGeo,
            canopyMat,
            trees.length
          );

          const dummy = new THREE.Object3D();
          const color = new THREE.Color();

          for (let i = 0; i < trees.length; i++) {
            const t = trees[i];
            const hScale = t.kind === "jungle" ? 1.45 : t.kind === "spruce" ? 1.2 : 1.0;

            dummy.position.set(t.x, t.y + 3.2 * hScale, t.z);
            dummy.scale.set(1, hScale, 1);
            dummy.updateMatrix();
            trunkInst.setMatrixAt(i, dummy.matrix);

            const trunkHex =
              t.kind === "birch"
                ? 0xe4e4dc
                : t.kind === "cherry"
                  ? 0x4b2d36
                  : t.kind === "pale"
                    ? 0xcfc9c1
                    : 0x6b4c2f;
            trunkInst.setColorAt(i, color.setHex(trunkHex));

            dummy.position.set(t.x, t.y + 7.2 * hScale, t.z);
            dummy.scale.set(
              t.kind === "spruce" ? 0.85 : 1,
              t.kind === "spruce" ? 1.35 : 1,
              t.kind === "spruce" ? 0.85 : 1
            );
            dummy.updateMatrix();
            canopyInst.setMatrixAt(i, dummy.matrix);

            const canopyHex =
              t.kind === "cherry"
                ? 0xf49ac1
                : t.kind === "spruce"
                  ? 0x2f5e36
                  : t.kind === "birch"
                    ? 0x6ca844
                    : t.kind === "jungle"
                      ? 0x3da828
                      : t.kind === "acacia"
                        ? 0x8fa83b
                        : t.kind === "pale"
                          ? 0x9aa69d
                          : 0x4a8f29;
            canopyInst.setColorAt(i, color.setHex(canopyHex));
          }

          trunkInst.instanceMatrix.needsUpdate = true;
          if (trunkInst.instanceColor) trunkInst.instanceColor.needsUpdate = true;
          canopyInst.instanceMatrix.needsUpdate = true;
          if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;

          worldGroup.add(trunkInst);
          worldGroup.add(canopyInst);
        }

        const originX = areaX * 4 + halfSpan;
        const originZ = areaZ * 4 + halfSpan;

        // Structure beacons
        for (const st of structs) {
          const meta = STRUCTURE_BY_ID.get(st.type);
          const col = meta?.color ?? "#f4f4f5";
          const rx = st.x - originX;
          const rz = st.z - originZ;
          if (Math.abs(rx) > halfSpan || Math.abs(rz) > halfSpan) continue;
          const beamGeo = new THREE.CylinderGeometry(2.2, 2.2, 120, 8);
          const beamMat = new THREE.MeshBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.82,
          });
          const beam = new THREE.Mesh(beamGeo, beamMat);
          beam.position.set(rx, 120, rz);
          worldGroup.add(beam);
        }

        // Spawn beacon
        if (spawnInfo) {
          const rx = spawnInfo.spawn.x - originX;
          const rz = spawnInfo.spawn.z - originZ;
          if (Math.abs(rx) <= halfSpan && Math.abs(rz) <= halfSpan) {
            const sGeo = new THREE.OctahedronGeometry(9, 0);
            const sMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
            const sMesh = new THREE.Mesh(sGeo, sMat);
            sMesh.position.set(rx, 135, rz);
            worldGroup.add(sMesh);
          }
        }

        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof Error && err.message === "Aborted") return;
        setError(err instanceof Error ? err.message : "Failed to build 3D terrain");
        setLoading(false);
      });

    return () => {
      abortCtrl.abort();
      cancelAnimationFrame(animId);
      obs.disconnect();
      controls.dispose();
      renderer.dispose();
    };
  }, [mcEnum, dimEnum, seedLo, seedHi, centerX, centerZ, structMask, showSpawn, dimension]);

  return (
    <div className="relative flex-1 w-full h-full overflow-hidden bg-sky-950">
      <div ref={mountRef} className="w-full h-full" />

      {loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-zinc-950/55 backdrop-blur-xs">
          <div className="px-4 py-2 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-medium text-zinc-200">
            Generating 3D Voxel Terrain...
          </div>
        </div>
      )}

      {error && (
        <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded bg-rose-950/90 border border-rose-700 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="pointer-events-none absolute bottom-4 left-4 bg-zinc-950/85 border border-zinc-800 px-3 py-1.5 rounded-lg text-xs font-mono text-zinc-200">
        3D Voxel Explorer ({spanLabel(MESH_SIZE * BLOCK_STEP)} around{" "}
        {Math.round(centerX)}, {Math.round(centerZ)}) · Left-drag: Orbit ·
        Right-drag: Pan · Scroll: Zoom
      </div>
    </div>
  );
}

function spanLabel(blocks: number): string {
  return `${blocks}×${blocks} blocks`;
}
