import * as THREE from 'three';
import { BLOCK_DEFINITIONS, BlockId } from './blocks';
import { ITEM_DEFINITIONS, ItemId } from './items';

const TILE_SIZE = 16;
const ATLAS_GRID = 16; // 16x16 tiles = 256x256 texture
export const ATLAS_SIZE = TILE_SIZE * ATLAS_GRID;

function pixelHash(x: number, y: number, salt: number): number {
  let n = Math.imul(x + 31, 374761393) + Math.imul(y + 17, 668265263) + Math.imul(salt, 2147483647);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function varyColor(hex: string, amount: number, x: number, y: number, salt: number): string {
  const num = parseInt(hex.slice(1), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const delta = (pixelHash(x, y, salt) - 0.5) * 2 * amount;
  return `rgb(${clampByte(r + delta)}, ${clampByte(g + delta)}, ${clampByte(b + delta)})`;
}

type PixelPainter = (x: number, y: number) => string | null;

function drawTile(
  ctx: CanvasRenderingContext2D,
  tileIndex: number,
  painter: PixelPainter,
  emissiveCtx?: CanvasRenderingContext2D,
  emissivePainter?: PixelPainter
) {
  const col = tileIndex % ATLAS_GRID;
  const row = Math.floor(tileIndex / ATLAS_GRID);
  const ox = col * TILE_SIZE;
  const oy = row * TILE_SIZE;

  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const color = painter(x, y);
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
      if (emissiveCtx && emissivePainter) {
        const em = emissivePainter(x, y);
        if (em) {
          emissiveCtx.fillStyle = em;
          emissiveCtx.fillRect(ox + x, oy + y, 1, 1);
        }
      }
    }
  }
}

export interface TextureAtlasBundle {
  colorTexture: THREE.CanvasTexture;
  emissiveTexture: THREE.CanvasTexture;
  atlasCanvas: HTMLCanvasElement;
  dispose: () => void;
}

let cachedAtlasCanvas: HTMLCanvasElement | null = null;
const iconCache = new Map<string, string>();

export function buildVoxelTextureAtlas(maxAnisotropy = 4): TextureAtlasBundle {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_SIZE;
  canvas.height = ATLAS_SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  const emCanvas = document.createElement('canvas');
  emCanvas.width = ATLAS_SIZE;
  emCanvas.height = ATLAS_SIZE;
  const emCtx = emCanvas.getContext('2d')!;
  emCtx.fillStyle = '#000000';
  emCtx.fillRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

  // 0: Grass Top
  drawTile(ctx, 0, (x, y) => {
    const h = pixelHash(x, y, 10);
    if (h > 0.88) return '#78be5a';
    if (h < 0.14) return '#4b8a39';
    return varyColor('#5ea347', 16, x, y, 11);
  });

  // 1: Grass Side
  drawTile(ctx, 1, (x, y) => {
    const edgeDepth = 3 + Math.floor(pixelHash(x, 0, 20) * 3);
    if (y < edgeDepth) {
      return y === edgeDepth - 1 ? '#4b8637' : varyColor('#5ea347', 14, x, y, 21);
    }
    if (pixelHash(x, y, 22) > 0.9) return '#6f4e34';
    return varyColor('#876042', 18, x, y, 23);
  });

  // 2: Dirt
  drawTile(ctx, 2, (x, y) => {
    const h = pixelHash(x, y, 30);
    if (h > 0.9) return '#694932';
    if (h < 0.08) return '#9c7352';
    return varyColor('#876042', 16, x, y, 31);
  });

  // 3: Stone
  drawTile(ctx, 3, (x, y) => {
    const h = pixelHash(x, y, 40);
    if (h > 0.88) return '#93979c';
    if (h < 0.12) return '#6a6e74';
    return varyColor('#81858b', 12, x, y, 41);
  });

  // 4: Cobblestone
  drawTile(ctx, 4, (x, y) => {
    const mortar =
      y % 5 === 0 ||
      (x + (Math.floor(y / 5) % 2) * 4) % 8 === 0 ||
      x === 0 ||
      y === 0;
    if (mortar) return varyColor('#56595f', 10, x, y, 50);
    const stoneShade = pixelHash(Math.floor(x / 4), Math.floor(y / 5), 51);
    return stoneShade > 0.5
      ? varyColor('#85898f', 12, x, y, 52)
      : varyColor('#72767c', 12, x, y, 53);
  });

  // 5: Sand
  drawTile(ctx, 5, (x, y) => {
    const h = pixelHash(x, y, 60);
    if (h > 0.89) return '#e9dcba';
    if (h < 0.1) return '#cab687';
    return varyColor('#dcd0a2', 11, x, y, 61);
  });

  // 6: Oak Log Side
  drawTile(ctx, 6, (x, y) => {
    const groove = x % 4 === 0 && pixelHash(x, Math.floor(y / 3), 70) > 0.35;
    if (groove) return varyColor('#4d3924', 10, x, y, 71);
    return varyColor('#6e5336', 14, x, y, 72);
  });

  // 7: Oak Log Top
  drawTile(ctx, 7, (x, y) => {
    const dx = Math.abs(x - 7.5);
    const dy = Math.abs(y - 7.5);
    const dist = Math.max(dx, dy);
    if (dist > 6.2) return varyColor('#5e462d', 10, x, y, 80);
    if (Math.floor(dist) % 2 === 0) return varyColor('#b98c5b', 10, x, y, 81);
    return varyColor('#9b7146', 10, x, y, 82);
  });

  // 8: Oak Planks
  drawTile(ctx, 8, (x, y) => {
    if (y % 4 === 0) return '#7c5834';
    const plankRow = Math.floor(y / 4);
    if ((x + plankRow * 6) % 16 === 0) return '#7c5834';
    const tone = plankRow % 2 === 0 ? '#b28756' : '#a77c4c';
    return varyColor(tone, 10, x, y, 90);
  });

  // 9: Oak Leaves
  drawTile(ctx, 9, (x, y) => {
    const gap = pixelHash(x, y, 100);
    if (gap < 0.16) return null;
    if (gap > 0.82) return '#66ab4b';
    if (gap < 0.32) return '#396f29';
    return varyColor('#4d8e39', 14, x, y, 101);
  });

  // 10: Water
  drawTile(ctx, 10, (x, y) => {
    const wave = Math.sin((x + y * 0.5) * 0.8) * 0.5 + 0.5;
    if (wave > 0.84 && pixelHash(x, y, 110) > 0.35) {
      return 'rgba(130, 200, 248, 0.85)';
    }
    return 'rgba(54, 134, 216, 0.82)';
  });

  // 11: Clear Glass
  drawTile(ctx, 11, (x, y) => {
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    if (border) return 'rgba(218, 243, 249, 0.92)';
    const glint = (x + y === 5 || x + y === 6 || (x === 3 && y === 3)) && x < 7 && y < 7;
    if (glint) return 'rgba(255, 255, 255, 0.72)';
    return 'rgba(186, 232, 242, 0.22)';
  });

  // 12: Bricks
  drawTile(ctx, 12, (x, y) => {
    const row = Math.floor(y / 4);
    const mortar = y % 4 === 3 || (x + (row % 2) * 4) % 8 === 0;
    if (mortar) return varyColor('#cfc7bc', 8, x, y, 120);
    return varyColor('#a34e3b', 16, x, y, 121);
  });

  // 13: Glowstone / Lantern Stone
  drawTile(
    ctx,
    13,
    (x, y) => {
      const frame = x === 0 || x === 15 || y === 0 || y === 15;
      if (frame) return '#a17434';
      const inner = x >= 2 && x <= 13 && y >= 2 && y <= 13;
      if (!inner) return '#d59d43';
      return pixelHash(x, y, 130) > 0.55 ? '#ffea9f' : '#f7c85c';
    },
    emCtx,
    (x, y) => {
      const frame = x === 0 || x === 15 || y === 0 || y === 15;
      if (frame) return '#000000';
      return pixelHash(x, y, 130) > 0.55 ? '#ffdf78' : '#e0a43b';
    }
  );

  // 14: Gold Block
  drawTile(ctx, 14, (x, y) => {
    const border = x === 0 || x === 15 || y === 0 || y === 15;
    if (border) return '#c8921e';
    const bevel = x === 1 || y === 1;
    if (bevel) return '#ffec85';
    return varyColor('#f2bf38', 12, x, y, 140);
  });

  // 15: Birch Log Side
  drawTile(ctx, 15, (x, y) => {
    const mark =
      (y % 5 === 2 && x >= 2 && x <= 7 && pixelHash(0, y, 150) > 0.35) ||
      (y % 7 === 4 && x >= 9 && x <= 14 && pixelHash(1, y, 151) > 0.4);
    if (mark) return varyColor('#3a3b3e', 10, x, y, 152);
    return varyColor('#e2dfd7', 10, x, y, 153);
  });

  // 16: Birch Log Top
  drawTile(ctx, 16, (x, y) => {
    const dx = Math.abs(x - 7.5);
    const dy = Math.abs(y - 7.5);
    const dist = Math.max(dx, dy);
    if (dist > 6.2) return '#d5d2ca';
    return varyColor('#c9ab78', 10, x, y, 160);
  });

  // 17: Snow Top
  drawTile(ctx, 17, (x, y) => {
    return pixelHash(x, y, 170) > 0.85 ? '#dfe9f2' : varyColor('#f3f7fa', 6, x, y, 171);
  });

  // 18: Snow Grass Side
  drawTile(ctx, 18, (x, y) => {
    const edgeDepth = 3 + Math.floor(pixelHash(x, 0, 180) * 3);
    if (y < edgeDepth) {
      return y === edgeDepth - 1 ? '#d7e2ec' : varyColor('#f2f7fa', 6, x, y, 181);
    }
    return varyColor('#876042', 16, x, y, 182);
  });

  // 19: Terracotta / Warm Plaster
  drawTile(ctx, 19, (x, y) => {
    return varyColor('#d29f6d', 10, x, y, 190);
  });

  // 20: Bedrock
  drawTile(ctx, 20, (x, y) => {
    const h = pixelHash(x, y, 200);
    if (h > 0.72) return '#4d5057';
    if (h < 0.25) return '#222428';
    return '#35383e';
  });

  // 21: Chest Top / Bottom (framed oak lid)
  drawTile(ctx, 21, (x, y) => {
    const outer = x === 0 || x === 15 || y === 0 || y === 15;
    if (outer) return '#4d331a';
    const trim = x === 1 || x === 14 || y === 1 || y === 14;
    if (trim) return '#7b532b';
    if (y % 4 === 0) return '#8d6033';
    return varyColor('#ae7b45', 8, x, y, 210);
  });

  // 22: Chest Side (banded wood with lid seam)
  drawTile(ctx, 22, (x, y) => {
    const outer = x === 0 || x === 15 || y === 0 || y === 15;
    if (outer) return '#4d331a';
    if (y === 5) return '#3b2613'; // lid seam
    const trim = x === 1 || x === 14;
    if (trim) return '#7b532b';
    return varyColor('#a67540', 8, x, y, 220);
  });

  // 23: Chest Front (with silver/gold latch)
  drawTile(ctx, 23, (x, y) => {
    const outer = x === 0 || x === 15 || y === 0 || y === 15;
    if (outer) return '#4d331a';
    // Center latch
    if (x >= 6 && x <= 9 && y >= 4 && y <= 8) {
      if (x === 7 && y === 6) return '#3b3d42'; // keyhole
      return y <= 5 ? '#e6c667' : '#c9ced6';
    }
    if (y === 5) return '#3b2613';
    const trim = x === 1 || x === 14;
    if (trim) return '#7b532b';
    return varyColor('#a67540', 8, x, y, 230);
  });

  cachedAtlasCanvas = canvas;
  iconCache.clear();

  const colorTexture = new THREE.CanvasTexture(canvas);
  colorTexture.colorSpace = THREE.SRGBColorSpace;
  colorTexture.magFilter = THREE.NearestFilter;
  colorTexture.minFilter = THREE.NearestFilter;
  colorTexture.generateMipmaps = false;
  colorTexture.anisotropy = Math.min(maxAnisotropy, 4);
  colorTexture.needsUpdate = true;

  const emissiveTexture = new THREE.CanvasTexture(emCanvas);
  emissiveTexture.colorSpace = THREE.SRGBColorSpace;
  emissiveTexture.magFilter = THREE.NearestFilter;
  emissiveTexture.minFilter = THREE.NearestFilter;
  emissiveTexture.generateMipmaps = false;
  emissiveTexture.needsUpdate = true;

  return {
    colorTexture,
    emissiveTexture,
    atlasCanvas: canvas,
    dispose: () => {
      colorTexture.dispose();
      emissiveTexture.dispose();
    },
  };
}

export function getTileUV(tileIndex: number): { u0: number; v0: number; u1: number; v1: number } {
  const col = tileIndex % ATLAS_GRID;
  const row = Math.floor(tileIndex / ATLAS_GRID);
  const eps = 0.0005;
  const u0 = col / ATLAS_GRID + eps;
  const u1 = (col + 1) / ATLAS_GRID - eps;
  const v1 = 1 - row / ATLAS_GRID - eps;
  const v0 = 1 - (row + 1) / ATLAS_GRID + eps;
  return { u0, v0, u1, v1 };
}

export function getBlockIconDataUrl(blockId: BlockId): string {
  const cacheKey = `block_${blockId}`;
  const existing = iconCache.get(cacheKey);
  if (existing) return existing;

  if (!cachedAtlasCanvas) {
    buildVoxelTextureAtlas(1);
  }
  const atlas = cachedAtlasCanvas!;
  const def = BLOCK_DEFINITIONS[blockId];
  const size = 48;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const drawTileFace = (
    tileIdx: number,
    shade: number,
    transform: [number, number, number, number, number, number]
  ) => {
    const col = tileIdx % ATLAS_GRID;
    const row = Math.floor(tileIdx / ATLAS_GRID);
    ctx.save();
    ctx.setTransform(...transform);
    ctx.drawImage(
      atlas,
      col * TILE_SIZE,
      row * TILE_SIZE,
      TILE_SIZE,
      TILE_SIZE,
      0,
      0,
      16,
      16
    );
    if (shade < 1) {
      ctx.fillStyle = `rgba(0, 0, 0, ${1 - shade})`;
      ctx.fillRect(0, 0, 16, 16);
    }
    ctx.restore();
  };

  const cx = size / 2;
  const topY = 6;
  const hw = 16;
  const hh = 8;
  const h = 18;

  drawTileFace(def.tiles.top, 1.0, [hw / 16, hh / 16, -hw / 16, hh / 16, cx, topY]);
  drawTileFace(def.tiles.front ?? def.tiles.side, 0.86, [
    hw / 16,
    hh / 16,
    0,
    h / 16,
    cx - hw,
    topY + hh,
  ]);
  drawTileFace(def.tiles.side, 0.68, [
    hw / 16,
    -hh / 16,
    0,
    h / 16,
    cx,
    topY + hh * 2,
  ]);

  const url = c.toDataURL();
  iconCache.set(cacheKey, url);
  return url;
}

export function getItemIconDataUrl(itemId: ItemId): string {
  const def = ITEM_DEFINITIONS[itemId];
  if (def.iconType === 'block' && def.blockId !== undefined) {
    return getBlockIconDataUrl(def.blockId);
  }

  const cacheKey = `item_${itemId}`;
  const existing = iconCache.get(cacheKey);
  if (existing) return existing;

  const c = document.createElement('canvas');
  c.width = 48;
  c.height = 48;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x * 3, y * 3, w * 3, h * 3);
  };

  if (def.iconType === 'boat') {
    // Crisp 16x16 Oak Boat pixel icon
    px(3, 8, 10, 3, '#9d6e3f');
    px(2, 9, 12, 2, '#b78652');
    px(4, 11, 8, 2, '#6d4a28');
    px(5, 7, 6, 1, '#5a3b1f');
    // Oars
    px(5, 4, 1, 5, '#d6b07c');
    px(4, 3, 2, 2, '#e2c18f');
    px(10, 4, 1, 5, '#d6b07c');
    px(10, 3, 2, 2, '#e2c18f');
  } else if (def.iconType === 'bucket_water' || def.iconType === 'bucket_empty') {
    // Crisp 16x16 Iron Bucket icon
    px(5, 3, 6, 1, '#7c828a');
    px(4, 4, 1, 2, '#7c828a');
    px(11, 4, 1, 2, '#7c828a');
    px(4, 6, 8, 7, '#a8b0b9');
    px(5, 6, 6, 6, '#cfd6de');
    px(5, 12, 6, 1, '#7c828a');
    if (def.iconType === 'bucket_water') {
      px(5, 6, 6, 2, '#3b8be0');
      px(6, 7, 4, 1, '#7ec2ff');
    } else {
      px(5, 6, 6, 2, '#626870');
    }
  } else if (def.iconType === 'cycle') {
    // Crisp 16x16 Voxel Cycle / Bicycle icon
    // Rear wheel
    px(2, 9, 4, 4, '#2a2d34');
    px(3, 10, 2, 2, '#c8cfd6');
    // Front wheel
    px(10, 9, 4, 4, '#2a2d34');
    px(11, 10, 2, 2, '#c8cfd6');
    // Frame
    px(4, 9, 4, 1, '#2ea88d');
    px(6, 7, 4, 1, '#2ea88d');
    px(6, 7, 1, 3, '#2ea88d');
    px(10, 5, 1, 5, '#2ea88d');
    // Seat & handlebars
    px(5, 6, 3, 1, '#6d4a28');
    px(9, 4, 3, 1, '#cfd6de');
  } else if (def.iconType === 'pickaxe') {
    // Crisp 16x16 Iron Pickaxe icon
    // Wooden handle (bottom-left to upper-right)
    for (let i = 0; i < 9; i++) {
      px(3 + i, 12 - i, 1, 1, '#7a522d');
      px(3 + i, 11 - i, 1, 1, '#9d6e3f');
    }
    px(2, 13, 2, 1, '#5a3a1d');
    // Iron pick head
    px(6, 2, 6, 2, '#9ba5b0');
    px(7, 2, 5, 1, '#dde5ed');
    px(11, 3, 2, 2, '#c4cdd6');
    px(12, 4, 2, 5, '#9ba5b0');
    px(13, 5, 1, 4, '#dde5ed');
    px(5, 3, 2, 1, '#707882');
    px(11, 9, 2, 1, '#707882');
  } else if (def.iconType === 'sword') {
    // Crisp 16x16 Iron Sword icon
    // Pommel & grip
    px(2, 12, 2, 2, '#626973');
    px(4, 11, 1, 1, '#7a522d');
    px(5, 10, 1, 1, '#9d6e3f');
    // Crossguard
    px(4, 8, 2, 2, '#5a3a1d');
    px(6, 10, 2, 2, '#5a3a1d');
    px(5, 9, 2, 2, '#8d96a1');
    // Iron blade
    for (let i = 0; i < 7; i++) {
      px(7 + i, 8 - i, 2, 2, '#b6c0cb');
      px(7 + i, 7 - i, 1, 1, '#eef4fa');
    }
    px(13, 2, 2, 2, '#eef4fa');
  } else if (def.iconType === 'shield') {
    // Crisp 16x16 Oak & Iron Shield icon
    px(4, 2, 8, 10, '#787f89');
    px(5, 12, 6, 2, '#787f89');
    px(6, 14, 4, 1, '#5d636b');
    // Wood planks inside rim
    px(5, 3, 6, 8, '#a67540');
    px(6, 11, 4, 2, '#956534');
    // Plank stripes
    px(7, 3, 1, 9, '#7c5229');
    px(10, 3, 1, 8, '#8d5f32');
    // Central iron/emerald boss
    px(7, 6, 2, 3, '#c8d1db');
    px(6, 7, 4, 1, '#eef4fa');
    px(7, 7, 2, 1, '#34d399');
  }

  const url = c.toDataURL();
  iconCache.set(cacheKey, url);
  return url;
}
