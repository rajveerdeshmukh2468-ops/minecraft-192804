import * as THREE from 'three';
import { BLOCK_DEFINITIONS, BlockId } from './blocks';
import { createBonusChestSupplies, ItemStack } from './items';
import { TerrainNoise } from './noise';
import { getTileUV } from './textures';

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 48;
export const WATER_LEVEL = 14;
export const RENDER_RADIUS_CHUNKS = 3; // 7x7 = 49 chunks (112x112 blocks)

export const BONUS_CHEST_POS = { x: 1, y: 17, z: 5 };

export interface ChunkMeshes {
  group: THREE.Group;
  opaque?: THREE.Mesh;
  cutout?: THREE.Mesh;
  translucent?: THREE.Mesh;
}

export interface VoxelHit {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  blockId: BlockId;
  distance: number;
}

const FACE_DEFS = [
  {
    // +Y Top
    dir: [0, 1, 0],
    shade: 1.0,
    corners: [
      [0, 1, 1],
      [1, 1, 1],
      [1, 1, 0],
      [0, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    faceType: 'top' as const,
  },
  {
    // -Y Bottom
    dir: [0, -1, 0],
    shade: 0.62,
    corners: [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 1],
      [0, 0, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    faceType: 'bottom' as const,
  },
  {
    // +Z South
    dir: [0, 0, 1],
    shade: 0.88,
    corners: [
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    faceType: 'side' as const,
  },
  {
    // -Z North
    dir: [0, 0, -1],
    shade: 0.88,
    corners: [
      [1, 0, 0],
      [0, 0, 0],
      [0, 1, 0],
      [1, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    faceType: 'side' as const,
  },
  {
    // +X East
    dir: [1, 0, 0],
    shade: 0.78,
    corners: [
      [1, 0, 1],
      [1, 0, 0],
      [1, 1, 0],
      [1, 1, 1],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    faceType: 'side' as const,
  },
  {
    // -X West (Chest front latch faces spawn!)
    dir: [-1, 0, 0],
    shade: 0.82,
    corners: [
      [0, 0, 0],
      [0, 0, 1],
      [0, 1, 1],
      [0, 1, 0],
    ],
    uvOrder: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    faceType: 'front' as const,
  },
];

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function blockKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export class VoxelWorld {
  public readonly seed: number;
  private noise: TerrainNoise;
  private chunks = new Map<string, Uint8Array>();
  private chunkMeshes = new Map<string, ChunkMeshes>();
  private dirtyChunks = new Set<string>();
  private edits = new Map<string, BlockId>();
  private chests = new Map<string, Array<ItemStack | null>>();
  private scene: THREE.Scene;

  private opaqueMat: THREE.MeshStandardMaterial;
  private cutoutMat: THREE.MeshStandardMaterial;
  private translucentMat: THREE.MeshStandardMaterial;

  constructor(
    seed: number,
    scene: THREE.Scene,
    opaqueMat: THREE.MeshStandardMaterial,
    cutoutMat: THREE.MeshStandardMaterial,
    translucentMat: THREE.MeshStandardMaterial
  ) {
    this.seed = seed;
    this.noise = new TerrainNoise(seed);
    this.scene = scene;
    this.opaqueMat = opaqueMat;
    this.cutoutMat = cutoutMat;
    this.translucentMat = translucentMat;
    this.loadEdits();
    this.loadChests();
  }

  private getStorageKey(): string {
    return `verdantcraft_edits_${this.seed}`;
  }

  private getChestsStorageKey(): string {
    return `verdantcraft_chests_v3_${this.seed}`;
  }

  private loadEdits() {
    try {
      const raw = localStorage.getItem(this.getStorageKey());
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, number>;
      for (const [k, v] of Object.entries(parsed)) {
        this.edits.set(k, v as BlockId);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private saveEdits() {
    try {
      const obj: Record<string, number> = {};
      this.edits.forEach((v, k) => {
        obj[k] = v;
      });
      localStorage.setItem(this.getStorageKey(), JSON.stringify(obj));
    } catch {
      // Ignore storage errors
    }
  }

  private loadChests() {
    try {
      const raw = localStorage.getItem(this.getChestsStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, Array<ItemStack | null>>;
        for (const [k, v] of Object.entries(parsed)) {
          this.chests.set(k, v);
        }
      }
    } catch {
      // Ignore storage errors
    }

    // Ensure Bonus Chest at spawn has starter supplies if not yet broken or initialized
    const bonusKey = blockKey(BONUS_CHEST_POS.x, BONUS_CHEST_POS.y, BONUS_CHEST_POS.z);
    if (!this.chests.has(bonusKey) && this.edits.get(bonusKey) !== BlockId.Air) {
      this.chests.set(bonusKey, createBonusChestSupplies());
      this.saveChests();
    }
  }

  private saveChests() {
    try {
      const obj: Record<string, Array<ItemStack | null>> = {};
      this.chests.forEach((v, k) => {
        obj[k] = v;
      });
      localStorage.setItem(this.getChestsStorageKey(), JSON.stringify(obj));
    } catch {
      // Ignore storage errors
    }
  }

  public getChestSlots(x: number, y: number, z: number): Array<ItemStack | null> {
    const key = blockKey(x, y, z);
    let slots = this.chests.get(key);
    if (!slots) {
      slots = new Array(27).fill(null);
      this.chests.set(key, slots);
      this.saveChests();
    }
    return slots.map((s) => (s ? { ...s } : null));
  }

  public setChestSlots(x: number, y: number, z: number, slots: Array<ItemStack | null>) {
    const key = blockKey(x, y, z);
    this.chests.set(
      key,
      slots.map((s) => (s ? { ...s } : null))
    );
    this.saveChests();
  }

  public popChestContents(x: number, y: number, z: number): ItemStack[] {
    const key = blockKey(x, y, z);
    const slots = this.chests.get(key);
    this.chests.delete(key);
    this.saveChests();
    if (!slots) return [];
    return slots.filter((s): s is ItemStack => s !== null && s.count > 0);
  }

  public clearSavedEdits() {
    this.edits.clear();
    this.chests.clear();
    try {
      localStorage.removeItem(this.getStorageKey());
      localStorage.removeItem(this.getChestsStorageKey());
    } catch {
      // Ignore
    }
  }

  public getSurfaceHeightAt(wx: number, wz: number): number {
    const distFromOrigin = Math.hypot(wx, wz);
    const spawnBlend = Math.min(1, Math.max(0, (distFromOrigin - 8) / 14));

    const continental = this.noise.fbm2D(wx * 0.012, wz * 0.012, 3);
    const hills = this.noise.fbm2D(wx * 0.032 + 100, wz * 0.032 + 100, 4);
    const detail = this.noise.noise2D(wx * 0.09, wz * 0.09);

    let h = 16.5 + continental * 13 + hills * 7 + detail * 1.5;

    // Scenic lake right beside spawn (x: -14..-4, z: -12..-2) so player sees water & can boat immediately!
    const lakeDist = Math.hypot(wx + 9, wz + 6);
    if (lakeDist < 9.5) {
      const t = 1 - lakeDist / 9.5;
      h -= t * t * 6.5;
    }

    const spawnPlateau = 16;
    h = spawnPlateau * (1 - spawnBlend) + h * spawnBlend;

    // Keep lake carved near (-9, -6) even inside spawn blend
    if (lakeDist < 7.5) {
      const t = 1 - lakeDist / 7.5;
      h = Math.min(h, 16 - t * 5.2);
    }

    return Math.max(4, Math.min(WORLD_HEIGHT - 10, Math.round(h)));
  }

  private generateChunkData(cx: number, cz: number): Uint8Array {
    const data = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
    const idx = (lx: number, y: number, lz: number) =>
      (y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const wx = cx * CHUNK_SIZE + lx;
        const wz = cz * CHUNK_SIZE + lz;
        const surfY = this.getSurfaceHeightAt(wx, wz);

        for (let y = 0; y < WORLD_HEIGHT; y++) {
          let block = BlockId.Air;
          if (y === 0) {
            block = BlockId.Bedrock;
          } else if (y < surfY - 3) {
            block = BlockId.Stone;
          } else if (y < surfY) {
            block = surfY <= WATER_LEVEL + 1 ? BlockId.Sand : BlockId.Dirt;
          } else if (y === surfY) {
            if (surfY <= WATER_LEVEL + 1) {
              block = BlockId.Sand;
            } else if (surfY >= 26) {
              block = BlockId.SnowGrass;
            } else {
              block = BlockId.Grass;
            }
          } else if (y <= WATER_LEVEL) {
            block = BlockId.Water;
          }
          data[idx(lx, y, lz)] = block;
        }
      }
    }

    // Deterministic trees
    for (let lx = 2; lx < CHUNK_SIZE - 2; lx++) {
      for (let lz = 2; lz < CHUNK_SIZE - 2; lz++) {
        const wx = cx * CHUNK_SIZE + lx;
        const wz = cz * CHUNK_SIZE + lz;
        if (Math.hypot(wx, wz) < 12) continue;

        const surfY = this.getSurfaceHeightAt(wx, wz);
        if (surfY <= WATER_LEVEL + 1 || surfY >= 25) continue;

        const treeChance = this.noise.hash2D(wx * 3 + this.seed, wz * 5 - this.seed);
        if (treeChance > 0.985) {
          const isBirch = this.noise.hash2D(wx + 19, wz - 23) > 0.62;
          const trunkBlock = isBirch ? BlockId.BirchLog : BlockId.OakLog;
          const height = 4 + Math.floor(this.noise.hash2D(wx, wz) * 2);

          for (let ty = 1; ty <= height; ty++) {
            if (surfY + ty < WORLD_HEIGHT) {
              data[idx(lx, surfY + ty, lz)] = trunkBlock;
            }
          }

          const topY = surfY + height;
          for (let dy = -2; dy <= 1; dy++) {
            const radius = dy === 1 ? 1 : 2;
            for (let dx = -radius; dx <= radius; dx++) {
              for (let dz = -radius; dz <= radius; dz++) {
                if (dx === 0 && dz === 0 && dy <= 0) continue;
                if (Math.abs(dx) === radius && Math.abs(dz) === radius && dy !== -1) continue;
                const nx = lx + dx;
                const nz = lz + dz;
                const ny = topY + dy;
                if (
                  nx >= 0 &&
                  nx < CHUNK_SIZE &&
                  nz >= 0 &&
                  nz < CHUNK_SIZE &&
                  ny > 0 &&
                  ny < WORLD_HEIGHT
                ) {
                  if (data[idx(nx, ny, nz)] === BlockId.Air) {
                    data[idx(nx, ny, nz)] = BlockId.OakLeaves;
                  }
                }
              }
            }
          }
          if (topY + 2 < WORLD_HEIGHT) {
            data[idx(lx, topY + 2, lz)] = BlockId.OakLeaves;
          }
        }
      }
    }

    // Cozy Starter Sanctuary Cabin + Bonus Chest in chunk (0, 0)
    if (cx === 0 && cz === 0) {
      const baseY = 16;
      const x0 = 4;
      const z0 = 4;
      const w = 6;
      const d = 6;
      const h = 4;

      for (let x = x0 - 1; x <= x0 + w; x++) {
        for (let z = z0 - 1; z <= z0 + d; z++) {
          for (let y = baseY; y <= baseY + h + 3; y++) {
            if (y === baseY) {
              data[idx(x, y, z)] =
                x >= x0 && x < x0 + w && z >= z0 && z < z0 + d
                  ? BlockId.OakPlanks
                  : BlockId.Grass;
            } else {
              data[idx(x, y, z)] = BlockId.Air;
            }
          }
        }
      }

      for (let y = baseY + 1; y <= baseY + h; y++) {
        for (let x = x0; x < x0 + w; x++) {
          for (let z = z0; z < z0 + d; z++) {
            const isEdgeX = x === x0 || x === x0 + w - 1;
            const isEdgeZ = z === z0 || z === z0 + d - 1;
            if (!isEdgeX && !isEdgeZ) continue;

            if (x === x0 && (z === z0 + 2 || z === z0 + 3) && y <= baseY + 2) {
              continue;
            }
            if (isEdgeX && isEdgeZ) {
              data[idx(x, y, z)] = BlockId.OakLog;
            } else if (y === baseY + 2 && !isEdgeX && (x === x0 + 2 || x === x0 + 3)) {
              data[idx(x, y, z)] = BlockId.Glass;
            } else if (y === baseY + 2 && !isEdgeZ && (z === z0 + 2 || z === z0 + 3)) {
              data[idx(x, y, z)] = BlockId.Glass;
            } else {
              data[idx(x, y, z)] = y === baseY + 1 ? BlockId.Cobblestone : BlockId.OakPlanks;
            }
          }
        }
      }

      for (let x = x0 - 1; x <= x0 + w; x++) {
        for (let z = z0 - 1; z <= z0 + d; z++) {
          data[idx(x, baseY + h + 1, z)] = BlockId.Bricks;
        }
      }
      for (let x = x0; x < x0 + w; x++) {
        for (let z = z0; z < z0 + d; z++) {
          data[idx(x, baseY + h + 2, z)] = BlockId.Bricks;
        }
      }

      data[idx(x0 - 1, baseY + 1, z0 + 1)] = BlockId.OakLog;
      data[idx(x0 - 1, baseY + 2, z0 + 1)] = BlockId.Glowstone;
      data[idx(x0 - 1, baseY + 1, z0 + 4)] = BlockId.OakLog;
      data[idx(x0 - 1, baseY + 2, z0 + 4)] = BlockId.Glowstone;
      data[idx(x0 + w - 2, baseY + h, z0 + d - 2)] = BlockId.Glowstone;

      // Spawn Bonus Chest at (1, 17, 5) with a warm lantern stone post next to it
      data[idx(BONUS_CHEST_POS.x, BONUS_CHEST_POS.y - 1, BONUS_CHEST_POS.z)] = BlockId.OakPlanks;
      data[idx(BONUS_CHEST_POS.x, BONUS_CHEST_POS.y, BONUS_CHEST_POS.z)] = BlockId.Chest;
      data[idx(BONUS_CHEST_POS.x, BONUS_CHEST_POS.y, BONUS_CHEST_POS.z - 1)] = BlockId.Glowstone;
    }

    // Apply saved edits
    this.edits.forEach((blockId, key) => {
      const [bx, by, bz] = key.split(',').map(Number);
      if (
        Math.floor(bx / CHUNK_SIZE) === cx &&
        Math.floor(bz / CHUNK_SIZE) === cz &&
        by >= 0 &&
        by < WORLD_HEIGHT
      ) {
        const lx = ((bx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        const lz = ((bz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
        data[idx(lx, by, lz)] = blockId;
      }
    });

    return data;
  }

  private getOrCreateChunk(cx: number, cz: number): Uint8Array {
    const key = chunkKey(cx, cz);
    let data = this.chunks.get(key);
    if (!data) {
      data = this.generateChunkData(cx, cz);
      this.chunks.set(key, data);
    }
    return data;
  }

  public getBlock(wx: number, wy: number, wz: number): BlockId {
    if (wy < 0 || wy >= WORLD_HEIGHT) return BlockId.Air;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const key = chunkKey(cx, cz);
    const data = this.chunks.get(key);
    if (!data) {
      const edit = this.edits.get(blockKey(wx, wy, wz));
      if (edit !== undefined) return edit;
      return BlockId.Air;
    }
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    return data[(wy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] as BlockId;
  }

  public setBlock(wx: number, wy: number, wz: number, blockId: BlockId): boolean {
    if (wy <= 0 || wy >= WORLD_HEIGHT) return false;
    const cx = Math.floor(wx / CHUNK_SIZE);
    const cz = Math.floor(wz / CHUNK_SIZE);
    const data = this.getOrCreateChunk(cx, cz);
    const lx = ((wx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const lz = ((wz % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const index = (wy * CHUNK_SIZE + lz) * CHUNK_SIZE + lx;

    if (data[index] === blockId) return false;
    data[index] = blockId;

    this.edits.set(blockKey(wx, wy, wz), blockId);
    this.saveEdits();

    if (blockId === BlockId.Chest) {
      const cKey = blockKey(wx, wy, wz);
      if (!this.chests.has(cKey)) {
        this.chests.set(cKey, new Array(27).fill(null));
        this.saveChests();
      }
    }

    this.dirtyChunks.add(chunkKey(cx, cz));
    if (lx === 0) this.dirtyChunks.add(chunkKey(cx - 1, cz));
    if (lx === CHUNK_SIZE - 1) this.dirtyChunks.add(chunkKey(cx + 1, cz));
    if (lz === 0) this.dirtyChunks.add(chunkKey(cx, cz - 1));
    if (lz === CHUNK_SIZE - 1) this.dirtyChunks.add(chunkKey(cx, cz + 1));

    return true;
  }

  public updateChunksAroundPlayer(playerX: number, playerZ: number, maxBuildsPerFrame = 3) {
    const pcx = Math.floor(playerX / CHUNK_SIZE);
    const pcz = Math.floor(playerZ / CHUNK_SIZE);

    const needed = new Set<string>();
    const missingOrDirty: Array<{ cx: number; cz: number; dist: number }> = [];

    for (let dx = -RENDER_RADIUS_CHUNKS; dx <= RENDER_RADIUS_CHUNKS; dx++) {
      for (let dz = -RENDER_RADIUS_CHUNKS; dz <= RENDER_RADIUS_CHUNKS; dz++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        const key = chunkKey(cx, cz);
        needed.add(key);

        if (!this.chunks.has(key)) {
          this.getOrCreateChunk(cx, cz);
          this.dirtyChunks.add(key);
        }
        if (this.dirtyChunks.has(key) || !this.chunkMeshes.has(key)) {
          missingOrDirty.push({ cx, cz, dist: dx * dx + dz * dz });
        }
      }
    }

    this.chunkMeshes.forEach((meshes, key) => {
      if (!needed.has(key)) {
        this.disposeChunkMesh(meshes);
        this.chunkMeshes.delete(key);
        this.dirtyChunks.delete(key);
      }
    });

    missingOrDirty.sort((a, b) => a.dist - b.dist);
    let built = 0;
    for (const item of missingOrDirty) {
      if (built >= maxBuildsPerFrame) break;
      const key = chunkKey(item.cx, item.cz);
      this.rebuildChunkMesh(item.cx, item.cz);
      this.dirtyChunks.delete(key);
      built++;
    }
  }

  public flushDirtyChunksImmediate() {
    this.dirtyChunks.forEach((key) => {
      const [cx, cz] = key.split(',').map(Number);
      if (this.chunks.has(key)) {
        this.rebuildChunkMesh(cx, cz);
      }
    });
    this.dirtyChunks.clear();
  }

  private disposeChunkMesh(meshes: ChunkMeshes) {
    this.scene.remove(meshes.group);
    if (meshes.opaque) meshes.opaque.geometry.dispose();
    if (meshes.cutout) meshes.cutout.geometry.dispose();
    if (meshes.translucent) meshes.translucent.geometry.dispose();
  }

  private isOccluding(wx: number, wy: number, wz: number): boolean {
    const id = this.getBlock(wx, wy, wz);
    if (id === BlockId.Air) return false;
    return !BLOCK_DEFINITIONS[id].transparent;
  }

  private computeVertexAO(
    wx: number,
    wy: number,
    wz: number,
    nx: number,
    ny: number,
    nz: number,
    cx: number,
    cy: number,
    cz: number
  ): number {
    const sx = cx === 1 ? 1 : -1;
    const sy = cy === 1 ? 1 : -1;
    const sz = cz === 1 ? 1 : -1;

    let side1 = 0;
    let side2 = 0;
    let corner = 0;

    if (ny !== 0) {
      side1 = this.isOccluding(wx + sx, wy + ny, wz) ? 1 : 0;
      side2 = this.isOccluding(wx, wy + ny, wz + sz) ? 1 : 0;
      corner = this.isOccluding(wx + sx, wy + ny, wz + sz) ? 1 : 0;
    } else if (nx !== 0) {
      side1 = this.isOccluding(wx + nx, wy + sy, wz) ? 1 : 0;
      side2 = this.isOccluding(wx + nx, wy, wz + sz) ? 1 : 0;
      corner = this.isOccluding(wx + nx, wy + sy, wz + sz) ? 1 : 0;
    } else {
      side1 = this.isOccluding(wx + sx, wy, wz + nz) ? 1 : 0;
      side2 = this.isOccluding(wx, wy + sy, wz + nz) ? 1 : 0;
      corner = this.isOccluding(wx + sx, wy + sy, wz + nz) ? 1 : 0;
    }

    const occ = side1 && side2 ? 3 : side1 + side2 + corner;
    return 1.0 - occ * 0.14;
  }

  private rebuildChunkMesh(cx: number, cz: number) {
    const key = chunkKey(cx, cz);
    const existing = this.chunkMeshes.get(key);
    if (existing) {
      this.disposeChunkMesh(existing);
    }

    const data = this.getOrCreateChunk(cx, cz);

    interface GeometryBuffers {
      positions: number[];
      normals: number[];
      uvs: number[];
      colors: number[];
      indices: number[];
    }

    const createBuf = (): GeometryBuffers => ({
      positions: [],
      normals: [],
      uvs: [],
      colors: [],
      indices: [],
    });

    const opaqueBuf = createBuf();
    const cutoutBuf = createBuf();
    const translucentBuf = createBuf();

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const id = data[(y * CHUNK_SIZE + lz) * CHUNK_SIZE + lx] as BlockId;
          if (id === BlockId.Air) continue;

          const def = BLOCK_DEFINITIONS[id];
          const wx = cx * CHUNK_SIZE + lx;
          const wz = cz * CHUNK_SIZE + lz;

          const targetBuf = def.translucent
            ? translucentBuf
            : def.transparent
            ? cutoutBuf
            : opaqueBuf;

          for (const face of FACE_DEFS) {
            const [nx, ny, nz] = face.dir;
            const neighbor = this.getBlock(wx + nx, y + ny, wz + nz);

            if (neighbor !== BlockId.Air) {
              const nDef = BLOCK_DEFINITIONS[neighbor];
              if (!nDef.transparent) continue;
              if (id === neighbor && def.translucent) continue;
            }

            const tileIndex =
              face.faceType === 'front'
                ? def.tiles.front ?? def.tiles.side
                : def.tiles[face.faceType];
            const { u0, v0, u1, v1 } = getTileUV(tileIndex);
            const baseVertex = targetBuf.positions.length / 3;

            const aos: number[] = [];
            for (let c = 0; c < 4; c++) {
              const [vx, vy, vz] = face.corners[c];
              let worldY = y + vy;
              if (id === BlockId.Water && vy === 1) {
                const above = this.getBlock(wx, y + 1, wz);
                if (above !== BlockId.Water) {
                  worldY -= 0.14;
                }
              }

              targetBuf.positions.push(wx + vx, worldY, wz + vz);
              targetBuf.normals.push(nx, ny, nz);

              const [uvX, uvY] = face.uvOrder[c];
              targetBuf.uvs.push(uvX === 0 ? u0 : u1, uvY === 0 ? v0 : v1);

              const ao = def.translucent
                ? 1.0
                : this.computeVertexAO(wx, y, wz, nx, ny, nz, vx, vy, vz);
              aos.push(ao);

              const lum = def.emissive ? 1.0 : face.shade * ao;
              targetBuf.colors.push(lum, lum, lum);
            }

            if (aos[0] + aos[2] > aos[1] + aos[3]) {
              targetBuf.indices.push(
                baseVertex,
                baseVertex + 1,
                baseVertex + 2,
                baseVertex,
                baseVertex + 2,
                baseVertex + 3
              );
            } else {
              targetBuf.indices.push(
                baseVertex + 1,
                baseVertex + 2,
                baseVertex + 3,
                baseVertex + 1,
                baseVertex + 3,
                baseVertex
              );
            }
          }
        }
      }
    }

    const group = new THREE.Group();
    const makeMesh = (
      buf: GeometryBuffers,
      mat: THREE.MeshStandardMaterial,
      castShadow: boolean,
      renderOrder = 0
    ): THREE.Mesh | undefined => {
      if (buf.indices.length === 0) return undefined;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(buf.normals, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uvs, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
      geo.setIndex(buf.indices);
      geo.computeBoundingSphere();

      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.renderOrder = renderOrder;
      group.add(mesh);
      return mesh;
    };

    const opaque = makeMesh(opaqueBuf, this.opaqueMat, true, 0);
    const cutout = makeMesh(cutoutBuf, this.cutoutMat, true, 1);
    const translucent = makeMesh(translucentBuf, this.translucentMat, false, 2);

    this.scene.add(group);
    this.chunkMeshes.set(key, { group, opaque, cutout, translucent });
  }

  public raycastVoxel(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    maxDistance = 6.5,
    includeWater = false
  ): VoxelHit | null {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);

    const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
    const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
    const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;

    const tDeltaX = stepX !== 0 ? Math.abs(1 / dir.x) : Infinity;
    const tDeltaY = stepY !== 0 ? Math.abs(1 / dir.y) : Infinity;
    const tDeltaZ = stepZ !== 0 ? Math.abs(1 / dir.z) : Infinity;

    let tMaxX =
      stepX !== 0 ? (stepX > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX : Infinity;
    let tMaxY =
      stepY !== 0 ? (stepY > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY : Infinity;
    let tMaxZ =
      stepZ !== 0 ? (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ : Infinity;

    let nx = 0;
    let ny = 0;
    let nz = 0;
    let dist = 0;

    for (let i = 0; i < 64; i++) {
      if (y >= 0 && y < WORLD_HEIGHT) {
        const blockId = this.getBlock(x, y, z);
        if (blockId !== BlockId.Air && (includeWater || blockId !== BlockId.Water)) {
          return { x, y, z, nx, ny, nz, blockId, distance: dist };
        }
      }

      if (tMaxX < tMaxY) {
        if (tMaxX < tMaxZ) {
          dist = tMaxX;
          if (dist > maxDistance) break;
          x += stepX;
          tMaxX += tDeltaX;
          nx = -stepX;
          ny = 0;
          nz = 0;
        } else {
          dist = tMaxZ;
          if (dist > maxDistance) break;
          z += stepZ;
          tMaxZ += tDeltaZ;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      } else {
        if (tMaxY < tMaxZ) {
          dist = tMaxY;
          if (dist > maxDistance) break;
          y += stepY;
          tMaxY += tDeltaY;
          nx = 0;
          ny = -stepY;
          nz = 0;
        } else {
          dist = tMaxZ;
          if (dist > maxDistance) break;
          z += stepZ;
          tMaxZ += tDeltaZ;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      }
    }

    return null;
  }

  public dispose() {
    this.chunkMeshes.forEach((meshes) => this.disposeChunkMesh(meshes));
    this.chunkMeshes.clear();
    this.chunks.clear();
    this.dirtyChunks.clear();
  }
}
