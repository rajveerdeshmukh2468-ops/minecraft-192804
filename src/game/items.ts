import { BLOCK_DEFINITIONS, BlockCategory, BlockId } from './blocks';

export enum ItemId {
  // Block items map 1:1 with BlockId
  Grass = 1,
  Dirt = 2,
  Stone = 3,
  Cobblestone = 4,
  Sand = 5,
  OakLog = 6,
  OakPlanks = 7,
  OakLeaves = 8,
  Water = 9,
  Glass = 10,
  Bricks = 11,
  Glowstone = 12,
  GoldBlock = 13,
  BirchLog = 14,
  SnowGrass = 15,
  Terracotta = 16,
  Chest = 18,
  // Special tool & vehicle items
  OakBoat = 100,
  WaterBucket = 101,
  EmptyBucket = 102,
  Bicycle = 103,
  Pickaxe = 104,
  Sword = 105,
  Shield = 106,
}

export type ItemCategory = BlockCategory | 'Transport & Tools';

export interface ItemDefinition {
  id: ItemId;
  name: string;
  category: ItemCategory;
  maxStack: number;
  blockId?: BlockId;
  iconType: 'block' | 'boat' | 'bucket_water' | 'bucket_empty' | 'cycle' | 'pickaxe' | 'sword' | 'shield';
  particleColor: string;
}

export interface ItemStack {
  itemId: ItemId;
  count: number;
}

export const ITEM_DEFINITIONS: Record<ItemId, ItemDefinition> = {
  [ItemId.Grass]: {
    id: ItemId.Grass,
    name: BLOCK_DEFINITIONS[BlockId.Grass].name,
    category: 'Natural',
    maxStack: 64,
    blockId: BlockId.Grass,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Grass].particleColor,
  },
  [ItemId.Dirt]: {
    id: ItemId.Dirt,
    name: BLOCK_DEFINITIONS[BlockId.Dirt].name,
    category: 'Natural',
    maxStack: 64,
    blockId: BlockId.Dirt,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Dirt].particleColor,
  },
  [ItemId.Stone]: {
    id: ItemId.Stone,
    name: BLOCK_DEFINITIONS[BlockId.Stone].name,
    category: 'Natural',
    maxStack: 64,
    blockId: BlockId.Stone,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Stone].particleColor,
  },
  [ItemId.Cobblestone]: {
    id: ItemId.Cobblestone,
    name: BLOCK_DEFINITIONS[BlockId.Cobblestone].name,
    category: 'Building',
    maxStack: 64,
    blockId: BlockId.Cobblestone,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Cobblestone].particleColor,
  },
  [ItemId.Sand]: {
    id: ItemId.Sand,
    name: BLOCK_DEFINITIONS[BlockId.Sand].name,
    category: 'Natural',
    maxStack: 64,
    blockId: BlockId.Sand,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Sand].particleColor,
  },
  [ItemId.OakLog]: {
    id: ItemId.OakLog,
    name: BLOCK_DEFINITIONS[BlockId.OakLog].name,
    category: 'Wood & Foliage',
    maxStack: 64,
    blockId: BlockId.OakLog,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.OakLog].particleColor,
  },
  [ItemId.OakPlanks]: {
    id: ItemId.OakPlanks,
    name: BLOCK_DEFINITIONS[BlockId.OakPlanks].name,
    category: 'Wood & Foliage',
    maxStack: 64,
    blockId: BlockId.OakPlanks,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.OakPlanks].particleColor,
  },
  [ItemId.OakLeaves]: {
    id: ItemId.OakLeaves,
    name: BLOCK_DEFINITIONS[BlockId.OakLeaves].name,
    category: 'Wood & Foliage',
    maxStack: 64,
    blockId: BlockId.OakLeaves,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.OakLeaves].particleColor,
  },
  [ItemId.Water]: {
    id: ItemId.Water,
    name: 'Water Source',
    category: 'Natural',
    maxStack: 64,
    blockId: BlockId.Water,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Water].particleColor,
  },
  [ItemId.Glass]: {
    id: ItemId.Glass,
    name: BLOCK_DEFINITIONS[BlockId.Glass].name,
    category: 'Building',
    maxStack: 64,
    blockId: BlockId.Glass,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Glass].particleColor,
  },
  [ItemId.Bricks]: {
    id: ItemId.Bricks,
    name: BLOCK_DEFINITIONS[BlockId.Bricks].name,
    category: 'Building',
    maxStack: 64,
    blockId: BlockId.Bricks,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Bricks].particleColor,
  },
  [ItemId.Glowstone]: {
    id: ItemId.Glowstone,
    name: BLOCK_DEFINITIONS[BlockId.Glowstone].name,
    category: 'Luminous',
    maxStack: 64,
    blockId: BlockId.Glowstone,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Glowstone].particleColor,
  },
  [ItemId.GoldBlock]: {
    id: ItemId.GoldBlock,
    name: BLOCK_DEFINITIONS[BlockId.GoldBlock].name,
    category: 'Building',
    maxStack: 64,
    blockId: BlockId.GoldBlock,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.GoldBlock].particleColor,
  },
  [ItemId.BirchLog]: {
    id: ItemId.BirchLog,
    name: BLOCK_DEFINITIONS[BlockId.BirchLog].name,
    category: 'Wood & Foliage',
    maxStack: 64,
    blockId: BlockId.BirchLog,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.BirchLog].particleColor,
  },
  [ItemId.SnowGrass]: {
    id: ItemId.SnowGrass,
    name: BLOCK_DEFINITIONS[BlockId.SnowGrass].name,
    category: 'Natural',
    maxStack: 64,
    blockId: BlockId.SnowGrass,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.SnowGrass].particleColor,
  },
  [ItemId.Terracotta]: {
    id: ItemId.Terracotta,
    name: BLOCK_DEFINITIONS[BlockId.Terracotta].name,
    category: 'Building',
    maxStack: 64,
    blockId: BlockId.Terracotta,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Terracotta].particleColor,
  },
  [ItemId.Chest]: {
    id: ItemId.Chest,
    name: BLOCK_DEFINITIONS[BlockId.Chest].name,
    category: 'Building',
    maxStack: 64,
    blockId: BlockId.Chest,
    iconType: 'block',
    particleColor: BLOCK_DEFINITIONS[BlockId.Chest].particleColor,
  },
  [ItemId.OakBoat]: {
    id: ItemId.OakBoat,
    name: 'Oak Boat',
    category: 'Transport & Tools',
    maxStack: 1,
    iconType: 'boat',
    particleColor: '#a87d4f',
  },
  [ItemId.WaterBucket]: {
    id: ItemId.WaterBucket,
    name: 'Water Bucket',
    category: 'Transport & Tools',
    maxStack: 1,
    iconType: 'bucket_water',
    particleColor: '#3a86d8',
  },
  [ItemId.EmptyBucket]: {
    id: ItemId.EmptyBucket,
    name: 'Empty Bucket',
    category: 'Transport & Tools',
    maxStack: 16,
    iconType: 'bucket_empty',
    particleColor: '#a6adb5',
  },
  [ItemId.Bicycle]: {
    id: ItemId.Bicycle,
    name: 'Cycle',
    category: 'Transport & Tools',
    maxStack: 1,
    iconType: 'cycle',
    particleColor: '#2ea88d',
  },
  [ItemId.Pickaxe]: {
    id: ItemId.Pickaxe,
    name: 'Iron Pickaxe',
    category: 'Transport & Tools',
    maxStack: 1,
    iconType: 'pickaxe',
    particleColor: '#98a6b5',
  },
  [ItemId.Sword]: {
    id: ItemId.Sword,
    name: 'Iron Sword',
    category: 'Transport & Tools',
    maxStack: 1,
    iconType: 'sword',
    particleColor: '#cfd8e3',
  },
  [ItemId.Shield]: {
    id: ItemId.Shield,
    name: 'Oak Shield',
    category: 'Transport & Tools',
    maxStack: 1,
    iconType: 'shield',
    particleColor: '#9b6e3f',
  },
};

export const ALL_CREATIVE_ITEMS: ItemId[] = [
  ItemId.Pickaxe,
  ItemId.Sword,
  ItemId.Shield,
  ItemId.OakBoat,
  ItemId.Bicycle,
  ItemId.WaterBucket,
  ItemId.EmptyBucket,
  ItemId.Grass,
  ItemId.Dirt,
  ItemId.Stone,
  ItemId.Cobblestone,
  ItemId.Sand,
  ItemId.SnowGrass,
  ItemId.OakLog,
  ItemId.BirchLog,
  ItemId.OakPlanks,
  ItemId.OakLeaves,
  ItemId.Glass,
  ItemId.Bricks,
  ItemId.Terracotta,
  ItemId.Glowstone,
  ItemId.GoldBlock,
  ItemId.Chest,
];

export function blockIdToDropItem(blockId: BlockId): ItemId | null {
  if (blockId === BlockId.Air || blockId === BlockId.Bedrock || blockId === BlockId.Water) {
    return null;
  }
  const candidate = blockId as unknown as ItemId;
  if (ITEM_DEFINITIONS[candidate]) return candidate;
  return null;
}

export const INITIAL_INVENTORY_SIZE = 36; // 0..8 = hotbar, 9..35 = main bag

export function createStarterInventory(): Array<ItemStack | null> {
  const slots: Array<ItemStack | null> = new Array(INITIAL_INVENTORY_SIZE).fill(null);
  // Hotbar: Pickaxe, Sword, Shield, Boat, Cycle + essential building blocks
  slots[0] = { itemId: ItemId.Pickaxe, count: 1 };
  slots[1] = { itemId: ItemId.Sword, count: 1 };
  slots[2] = { itemId: ItemId.Shield, count: 1 };
  slots[3] = { itemId: ItemId.OakBoat, count: 1 };
  slots[4] = { itemId: ItemId.Bicycle, count: 1 };
  slots[5] = { itemId: ItemId.Grass, count: 32 };
  slots[6] = { itemId: ItemId.OakPlanks, count: 32 };
  slots[7] = { itemId: ItemId.Cobblestone, count: 32 };
  slots[8] = { itemId: ItemId.Glowstone, count: 8 };
  // Backpack starter supplies
  slots[9] = { itemId: ItemId.OakLog, count: 16 };
  slots[10] = { itemId: ItemId.WaterBucket, count: 1 };
  slots[11] = { itemId: ItemId.Glass, count: 16 };
  slots[12] = { itemId: ItemId.Chest, count: 1 };
  return slots;
}

export function createBonusChestSupplies(): Array<ItemStack | null> {
  const slots: Array<ItemStack | null> = new Array(27).fill(null);
  slots[0] = { itemId: ItemId.Pickaxe, count: 1 };
  slots[1] = { itemId: ItemId.Sword, count: 1 };
  slots[2] = { itemId: ItemId.Shield, count: 1 };
  slots[4] = { itemId: ItemId.OakLog, count: 16 };
  slots[6] = { itemId: ItemId.OakPlanks, count: 24 };
  slots[8] = { itemId: ItemId.Glowstone, count: 8 };
  slots[10] = { itemId: ItemId.WaterBucket, count: 1 };
  slots[12] = { itemId: ItemId.OakBoat, count: 1 };
  slots[14] = { itemId: ItemId.Bicycle, count: 1 };
  slots[16] = { itemId: ItemId.Glass, count: 12 };
  slots[21] = { itemId: ItemId.Bricks, count: 16 };
  slots[23] = { itemId: ItemId.EmptyBucket, count: 1 };
  return slots;
}

/**
 * Adds items to an inventory array (mutates a cloned copy and returns [newSlots, leftoverCount]).
 */
export function addItemToSlots(
  slots: Array<ItemStack | null>,
  itemId: ItemId,
  amount: number
): { nextSlots: Array<ItemStack | null>; leftover: number } {
  const def = ITEM_DEFINITIONS[itemId];
  const next = slots.map((s) => (s ? { ...s } : null));
  let remaining = amount;

  // First merge into existing stacks
  for (let i = 0; i < next.length && remaining > 0; i++) {
    const slot = next[i];
    if (slot && slot.itemId === itemId && slot.count < def.maxStack) {
      const add = Math.min(remaining, def.maxStack - slot.count);
      slot.count += add;
      remaining -= add;
    }
  }

  // Then fill empty slots
  for (let i = 0; i < next.length && remaining > 0; i++) {
    if (!next[i]) {
      const add = Math.min(remaining, def.maxStack);
      next[i] = { itemId, count: add };
      remaining -= add;
    }
  }

  return { nextSlots: next, leftover: remaining };
}

export interface CraftingRecipe {
  id: string;
  name: string;
  description: string;
  output: ItemStack;
  // Ingredients required (order-independent or pattern-matched)
  ingredients: Array<{ itemId: ItemId; count: number }>;
  // Optional exact 3x3 pattern (null = empty cell)
  pattern?: Array<ItemId | null>;
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'planks_from_oak',
    name: 'Oak Planks',
    description: '1 Oak Log',
    output: { itemId: ItemId.OakPlanks, count: 4 },
    ingredients: [{ itemId: ItemId.OakLog, count: 1 }],
  },
  {
    id: 'planks_from_birch',
    name: 'Oak Planks',
    description: '1 Birch Log',
    output: { itemId: ItemId.OakPlanks, count: 4 },
    ingredients: [{ itemId: ItemId.BirchLog, count: 1 }],
  },
  {
    id: 'oak_boat',
    name: 'Oak Boat',
    description: '5 Oak Planks',
    output: { itemId: ItemId.OakBoat, count: 1 },
    ingredients: [{ itemId: ItemId.OakPlanks, count: 5 }],
    pattern: [
      null, null, null,
      ItemId.OakPlanks, null, ItemId.OakPlanks,
      ItemId.OakPlanks, ItemId.OakPlanks, ItemId.OakPlanks,
    ],
  },
  {
    id: 'bicycle',
    name: 'Cycle',
    description: '2 Cobblestone + 2 Oak Planks',
    output: { itemId: ItemId.Bicycle, count: 1 },
    ingredients: [
      { itemId: ItemId.Cobblestone, count: 2 },
      { itemId: ItemId.OakPlanks, count: 2 },
    ],
    pattern: [
      null, null, ItemId.OakPlanks,
      null, ItemId.OakPlanks, null,
      ItemId.Cobblestone, null, ItemId.Cobblestone,
    ],
  },
  {
    id: 'iron_pickaxe',
    name: 'Iron Pickaxe',
    description: '3 Cobblestone + 2 Oak Planks',
    output: { itemId: ItemId.Pickaxe, count: 1 },
    ingredients: [
      { itemId: ItemId.Cobblestone, count: 3 },
      { itemId: ItemId.OakPlanks, count: 2 },
    ],
    pattern: [
      ItemId.Cobblestone, ItemId.Cobblestone, ItemId.Cobblestone,
      null, ItemId.OakPlanks, null,
      null, ItemId.OakPlanks, null,
    ],
  },
  {
    id: 'iron_sword',
    name: 'Iron Sword',
    description: '2 Cobblestone + 1 Oak Plank',
    output: { itemId: ItemId.Sword, count: 1 },
    ingredients: [
      { itemId: ItemId.Cobblestone, count: 2 },
      { itemId: ItemId.OakPlanks, count: 1 },
    ],
    pattern: [
      null, ItemId.Cobblestone, null,
      null, ItemId.Cobblestone, null,
      null, ItemId.OakPlanks, null,
    ],
  },
  {
    id: 'oak_shield',
    name: 'Oak Shield',
    description: '4 Oak Planks + 2 Cobblestone',
    output: { itemId: ItemId.Shield, count: 1 },
    ingredients: [
      { itemId: ItemId.OakPlanks, count: 4 },
      { itemId: ItemId.Cobblestone, count: 2 },
    ],
    pattern: [
      ItemId.OakPlanks, ItemId.Cobblestone, ItemId.OakPlanks,
      ItemId.OakPlanks, ItemId.Cobblestone, ItemId.OakPlanks,
      null, null, null,
    ],
  },
  {
    id: 'chest',
    name: 'Storage Chest',
    description: '8 Oak Planks',
    output: { itemId: ItemId.Chest, count: 1 },
    ingredients: [{ itemId: ItemId.OakPlanks, count: 8 }],
    pattern: [
      ItemId.OakPlanks, ItemId.OakPlanks, ItemId.OakPlanks,
      ItemId.OakPlanks, null, ItemId.OakPlanks,
      ItemId.OakPlanks, ItemId.OakPlanks, ItemId.OakPlanks,
    ],
  },
  {
    id: 'lantern_stone',
    name: 'Lantern Stone',
    description: '1 Glass + 1 Gold Block',
    output: { itemId: ItemId.Glowstone, count: 2 },
    ingredients: [
      { itemId: ItemId.Glass, count: 1 },
      { itemId: ItemId.GoldBlock, count: 1 },
    ],
  },
  {
    id: 'glass_from_sand',
    name: 'Clear Glass',
    description: '2 Sand',
    output: { itemId: ItemId.Glass, count: 2 },
    ingredients: [{ itemId: ItemId.Sand, count: 2 }],
  },
  {
    id: 'bricks_from_dirt',
    name: 'Terracotta Bricks',
    description: '2 Dirt + 2 Stone',
    output: { itemId: ItemId.Bricks, count: 4 },
    ingredients: [
      { itemId: ItemId.Dirt, count: 2 },
      { itemId: ItemId.Stone, count: 2 },
    ],
  },
];

/**
 * Matches a 3x3 crafting grid against CRAFTING_RECIPES.
 * Supports both patterned (Boat, Chest) and shapeless recipes!
 */
export function matchCraftingGrid(grid: Array<ItemStack | null>): CraftingRecipe | null {
  const counts = new Map<ItemId, number>();
  let totalNonEmpty = 0;

  for (const cell of grid) {
    if (cell && cell.count > 0) {
      counts.set(cell.itemId, (counts.get(cell.itemId) || 0) + 1);
      totalNonEmpty++;
    }
  }
  if (totalNonEmpty === 0) return null;

  for (const recipe of CRAFTING_RECIPES) {
    if (recipe.pattern) {
      // Check exact 3x3 pattern OR shifted U-shape for Boat (top or bottom 2 rows)
      let matches = true;
      for (let i = 0; i < 9; i++) {
        const expected = recipe.pattern[i];
        const actual = grid[i]?.itemId ?? null;
        if (expected !== actual) {
          matches = false;
          break;
        }
      }
      if (!matches && recipe.id === 'oak_boat') {
        // Also allow Boat U-shape in top two rows (rows 0-1)
        const alt = [
          ItemId.OakPlanks, null, ItemId.OakPlanks,
          ItemId.OakPlanks, ItemId.OakPlanks, ItemId.OakPlanks,
          null, null, null,
        ];
        matches = alt.every((exp, i) => (grid[i]?.itemId ?? null) === exp);
      }
      if (matches) return recipe;
    } else {
      // Shapeless match: exact ingredient set
      if (counts.size !== recipe.ingredients.length) continue;
      let ok = true;
      let neededTotal = 0;
      for (const ing of recipe.ingredients) {
        if ((counts.get(ing.itemId) || 0) !== ing.count) {
          ok = false;
          break;
        }
        neededTotal += ing.count;
      }
      if (ok && neededTotal === totalNonEmpty) {
        return recipe;
      }
    }
  }

  return null;
}
