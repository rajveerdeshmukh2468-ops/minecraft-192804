import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, PackageOpen, Sparkles, X } from 'lucide-react';
import {
  addItemToSlots,
  ALL_CREATIVE_ITEMS,
  CRAFTING_RECIPES,
  CraftingRecipe,
  ITEM_DEFINITIONS,
  ItemCategory,
  ItemId,
  ItemStack,
  matchCraftingGrid,
} from '../game/items';
import { ItemIcon } from './BlockIcon';

interface InventoryModalProps {
  mode: 'inventory' | 'chest';
  chestCoords: { x: number; y: number; z: number } | null;
  inventory: Array<ItemStack | null>;
  chestSlots: Array<ItemStack | null>;
  selectedHotbarSlot: number;
  onUpdateInventory: (next: Array<ItemStack | null>) => void;
  onUpdateChestSlots: (next: Array<ItemStack | null>) => void;
  onSelectHotbarSlot: (index: number) => void;
  onClose: () => void;
}

const SUPPLY_CATEGORIES: Array<'All' | ItemCategory> = [
  'All',
  'Natural',
  'Wood & Foliage',
  'Building',
  'Luminous',
  'Transport & Tools',
];

export function InventoryModal({
  mode,
  chestCoords,
  inventory,
  chestSlots,
  selectedHotbarSlot,
  onUpdateInventory,
  onUpdateChestSlots,
  onSelectHotbarSlot,
  onClose,
}: InventoryModalProps) {
  const [tab, setTab] = useState<'bag' | 'supplies'>('bag');
  const [supplyCategory, setSupplyCategory] = useState<'All' | ItemCategory>('All');
  const [craftGrid, setCraftGrid] = useState<Array<ItemStack | null>>(() => new Array(9).fill(null));
  const [cursorStack, setCursorStack] = useState<ItemStack | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: -100, y: -100 });
  const [hoveredName, setHoveredName] = useState<string | null>(null);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      setMousePos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  const matchedRecipe = useMemo(() => matchCraftingGrid(craftGrid), [craftGrid]);

  // Safely return cursor & crafting items back to inventory before closing
  const handleClose = () => {
    let nextInv = inventory.map((s) => (s ? { ...s } : null));
    if (cursorStack) {
      nextInv = addItemToSlots(nextInv, cursorStack.itemId, cursorStack.count).nextSlots;
      setCursorStack(null);
    }
    for (const cell of craftGrid) {
      if (cell && cell.count > 0) {
        nextInv = addItemToSlots(nextInv, cell.itemId, cell.count).nextSlots;
      }
    }
    setCraftGrid(new Array(9).fill(null));
    onUpdateInventory(nextInv);
    onClose();
  };

  const countInInventory = (itemId: ItemId): number => {
    let total = 0;
    for (const s of inventory) {
      if (s && s.itemId === itemId) total += s.count;
    }
    return total;
  };

  const canQuickCraft = (recipe: CraftingRecipe): boolean => {
    return recipe.ingredients.every((ing) => countInInventory(ing.itemId) >= ing.count);
  };

  const handleQuickCraft = (recipe: CraftingRecipe) => {
    if (!canQuickCraft(recipe)) return;
    let nextInv = inventory.map((s) => (s ? { ...s } : null));
    for (const ing of recipe.ingredients) {
      let need = ing.count;
      for (let i = 0; i < nextInv.length && need > 0; i++) {
        const slot = nextInv[i];
        if (slot && slot.itemId === ing.itemId) {
          const take = Math.min(need, slot.count);
          slot.count -= take;
          need -= take;
          if (slot.count <= 0) nextInv[i] = null;
        }
      }
    }
    nextInv = addItemToSlots(nextInv, recipe.output.itemId, recipe.output.count).nextSlots;
    onUpdateInventory(nextInv);
  };

  const handleCraftOutputClick = () => {
    if (!matchedRecipe) return;
    const out = matchedRecipe.output;
    if (cursorStack) {
      if (cursorStack.itemId !== out.itemId) return;
      const maxS = ITEM_DEFINITIONS[out.itemId].maxStack;
      if (cursorStack.count + out.count > maxS) return;
      setCursorStack({ itemId: out.itemId, count: cursorStack.count + out.count });
    } else {
      setCursorStack({ ...out });
    }

    setCraftGrid((prev) =>
      prev.map((cell) => {
        if (!cell) return null;
        const remaining = cell.count - 1;
        return remaining > 0 ? { itemId: cell.itemId, count: remaining } : null;
      })
    );
  };

  const interactSlot = (
    source: 'inv' | 'chest' | 'craft',
    index: number,
    button: number,
    shiftKey: boolean
  ) => {
    const getArray = () =>
      source === 'inv' ? inventory : source === 'chest' ? chestSlots : craftGrid;
    const commitArray = (arr: Array<ItemStack | null>) => {
      if (source === 'inv') onUpdateInventory(arr);
      else if (source === 'chest') onUpdateChestSlots(arr);
      else setCraftGrid(arr);
    };

    const arr = getArray().map((s) => (s ? { ...s } : null));
    const slot = arr[index];

    // Shift-click quick move
    if (shiftKey && slot) {
      if (mode === 'chest') {
        if (source === 'chest') {
          const res = addItemToSlots(inventory, slot.itemId, slot.count);
          onUpdateInventory(res.nextSlots);
          arr[index] = res.leftover > 0 ? { itemId: slot.itemId, count: res.leftover } : null;
          commitArray(arr);
          return;
        } else if (source === 'inv') {
          const res = addItemToSlots(chestSlots, slot.itemId, slot.count);
          onUpdateChestSlots(res.nextSlots);
          arr[index] = res.leftover > 0 ? { itemId: slot.itemId, count: res.leftover } : null;
          commitArray(arr);
          return;
        }
      } else if (source === 'inv') {
        // Move between hotbar (0..8) and main bag (9..35)
        const targetStart = index < 9 ? 9 : 0;
        const targetEnd = index < 9 ? 36 : 9;
        const maxS = ITEM_DEFINITIONS[slot.itemId].maxStack;
        let rem = slot.count;
        for (let i = targetStart; i < targetEnd && rem > 0; i++) {
          const t = arr[i];
          if (t && t.itemId === slot.itemId && t.count < maxS) {
            const add = Math.min(rem, maxS - t.count);
            t.count += add;
            rem -= add;
          }
        }
        for (let i = targetStart; i < targetEnd && rem > 0; i++) {
          if (!arr[i]) {
            const add = Math.min(rem, maxS);
            arr[i] = { itemId: slot.itemId, count: add };
            rem -= add;
          }
        }
        arr[index] = rem > 0 ? { itemId: slot.itemId, count: rem } : null;
        commitArray(arr);
        return;
      }
    }

    // Right click: split half or place 1
    if (button === 2) {
      if (!cursorStack) {
        if (!slot) return;
        const half = Math.ceil(slot.count / 2);
        const stay = slot.count - half;
        setCursorStack({ itemId: slot.itemId, count: half });
        arr[index] = stay > 0 ? { itemId: slot.itemId, count: stay } : null;
        commitArray(arr);
      } else {
        const maxS = ITEM_DEFINITIONS[cursorStack.itemId].maxStack;
        if (!slot) {
          arr[index] = { itemId: cursorStack.itemId, count: 1 };
          const rem = cursorStack.count - 1;
          setCursorStack(rem > 0 ? { itemId: cursorStack.itemId, count: rem } : null);
          commitArray(arr);
        } else if (slot.itemId === cursorStack.itemId && slot.count < maxS) {
          arr[index] = { itemId: slot.itemId, count: slot.count + 1 };
          const rem = cursorStack.count - 1;
          setCursorStack(rem > 0 ? { itemId: cursorStack.itemId, count: rem } : null);
          commitArray(arr);
        }
      }
      return;
    }

    // Left click: pick up, place, merge, or swap
    if (!cursorStack) {
      if (!slot) return;
      setCursorStack({ ...slot });
      arr[index] = null;
      commitArray(arr);
      return;
    }

    if (!slot) {
      arr[index] = { ...cursorStack };
      setCursorStack(null);
      commitArray(arr);
      return;
    }

    if (slot.itemId === cursorStack.itemId) {
      const maxS = ITEM_DEFINITIONS[slot.itemId].maxStack;
      if (slot.count < maxS) {
        const add = Math.min(cursorStack.count, maxS - slot.count);
        arr[index] = { itemId: slot.itemId, count: slot.count + add };
        const rem = cursorStack.count - add;
        setCursorStack(rem > 0 ? { itemId: cursorStack.itemId, count: rem } : null);
        commitArray(arr);
        return;
      }
    }

    // Swap
    arr[index] = { ...cursorStack };
    setCursorStack({ ...slot });
    commitArray(arr);
  };

  const handleTakeAllChest = () => {
    let nextInv = inventory.map((s) => (s ? { ...s } : null));
    const nextChest = chestSlots.map((s) => {
      if (!s) return null;
      const res = addItemToSlots(nextInv, s.itemId, s.count);
      nextInv = res.nextSlots;
      return res.leftover > 0 ? { itemId: s.itemId, count: res.leftover } : null;
    });
    onUpdateInventory(nextInv);
    onUpdateChestSlots(nextChest);
  };

  const renderSlot = (
    stack: ItemStack | null,
    source: 'inv' | 'chest' | 'craft',
    index: number,
    highlight = false
  ) => {
    const def = stack ? ITEM_DEFINITIONS[stack.itemId] : null;
    return (
      <button
        key={`${source}-${index}`}
        type="button"
        onMouseDown={(e) => {
          e.preventDefault();
          interactSlot(source, index, e.button, e.shiftKey);
        }}
        onContextMenu={(e) => e.preventDefault()}
        onMouseEnter={() => setHoveredName(def ? def.name : null)}
        onMouseLeave={() => setHoveredName(null)}
        className={`relative flex h-12 w-12 items-center justify-center rounded-lg border transition-colors ${
          highlight
            ? 'border-emerald-400 bg-stone-800'
            : 'border-white/12 bg-stone-950/85 hover:border-white/30 hover:bg-stone-800/85'
        }`}
      >
        {stack && <ItemIcon itemId={stack.itemId} size={32} />}
        {stack && stack.count > 1 && (
          <span className="pointer-events-none absolute right-1 bottom-0.5 text-[11px] font-bold text-white font-mono-tabular drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
            {stack.count}
          </span>
        )}
      </button>
    );
  };

  const filteredCreative =
    supplyCategory === 'All'
      ? ALL_CREATIVE_ITEMS
      : ALL_CREATIVE_ITEMS.filter((id) => ITEM_DEFINITIONS[id].category === supplyCategory);

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4"
      onClick={handleClose}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-white/15 bg-stone-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3">
            {mode === 'chest' && <PackageOpen className="h-5 w-5 text-amber-300" />}
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                {mode === 'chest'
                  ? chestCoords?.x === 1 && chestCoords?.y === 17 && chestCoords?.z === 5
                    ? 'Starter Bonus Chest'
                    : 'Storage Chest'
                  : 'Inventory & Crafting'}
              </h2>
              <p className="text-xs text-stone-400">
                {hoveredName
                  ? hoveredName
                  : 'Click to move · Right-click to split · Shift-click to quick transfer'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode === 'inventory' && (
              <div className="flex items-center gap-1 rounded-lg bg-stone-950 p-1">
                <button
                  onClick={() => setTab('bag')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === 'bag' ? 'bg-stone-800 text-white' : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  Backpack &amp; Craft
                </button>
                <button
                  onClick={() => setTab('supplies')}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    tab === 'supplies'
                      ? 'bg-stone-800 text-white'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Peaceful Catalog</span>
                </button>
              </div>
            )}

            <button
              onClick={handleClose}
              className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </button>
          </div>
        </div>

        {/* Mode 1: Chest Storage */}
        {mode === 'chest' && (
          <div className="mt-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-stone-300">
                Chest Contents (27 Slots)
              </span>
              <button
                onClick={handleTakeAllChest}
                className="flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-950/60 px-2.5 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-900/60 transition-colors"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Take All</span>
              </button>
            </div>
            <div className="grid grid-cols-9 gap-1.5">
              {chestSlots.map((slot, i) => renderSlot(slot, 'chest', i))}
            </div>
          </div>
        )}

        {/* Mode 2A: 3x3 Crafting + Quick Recipes */}
        {mode === 'inventory' && tab === 'bag' && (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-white/10 bg-stone-950/60 p-3.5">
            <div>
              <div className="text-xs font-medium text-stone-300 mb-2">Crafting Grid (3×3)</div>
              <div className="flex items-center gap-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {craftGrid.map((slot, i) => renderSlot(slot, 'craft', i))}
                </div>
                <ArrowRight className="h-4 w-4 text-stone-500 shrink-0" />
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleCraftOutputClick();
                  }}
                  onMouseEnter={() =>
                    setHoveredName(matchedRecipe ? ITEM_DEFINITIONS[matchedRecipe.output.itemId].name : null)
                  }
                  onMouseLeave={() => setHoveredName(null)}
                  className={`relative flex h-14 w-14 items-center justify-center rounded-xl border transition-colors ${
                    matchedRecipe
                      ? 'border-emerald-400 bg-stone-800 hover:bg-stone-700'
                      : 'border-white/12 bg-stone-950'
                  }`}
                >
                  {matchedRecipe && <ItemIcon itemId={matchedRecipe.output.itemId} size={36} />}
                  {matchedRecipe && matchedRecipe.output.count > 1 && (
                    <span className="pointer-events-none absolute right-1.5 bottom-1 text-xs font-bold text-white font-mono-tabular">
                      {matchedRecipe.output.count}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-stone-300 mb-2">Quick Craft</div>
              <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                {CRAFTING_RECIPES.map((recipe) => {
                  const craftable = canQuickCraft(recipe);
                  return (
                    <button
                      key={recipe.id}
                      onClick={() => handleQuickCraft(recipe)}
                      disabled={!craftable}
                      className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                        craftable
                          ? 'border-emerald-500/35 bg-stone-900 hover:bg-stone-800 text-stone-100'
                          : 'border-white/8 bg-stone-950/60 text-stone-500 opacity-65 cursor-not-allowed'
                      }`}
                    >
                      <ItemIcon itemId={recipe.output.itemId} size={24} />
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-semibold">
                          {recipe.output.count > 1 ? `${recipe.output.count}× ` : ''}
                          {recipe.name}
                        </div>
                        <div className="truncate text-[10px] text-stone-400">
                          {recipe.description}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Mode 2B: Peaceful Creative Supply Catalog */}
        {mode === 'inventory' && tab === 'supplies' && (
          <div className="mt-4 rounded-xl border border-white/10 bg-stone-950/60 p-3.5">
            <div className="flex flex-wrap items-center gap-1 mb-3">
              {SUPPLY_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSupplyCategory(cat)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    supplyCategory === cat
                      ? 'bg-stone-800 text-white'
                      : 'text-stone-400 hover:text-stone-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 max-h-44 overflow-y-auto pr-1">
              {filteredCreative.map((itemId) => {
                const def = ITEM_DEFINITIONS[itemId];
                return (
                  <button
                    key={itemId}
                    onClick={() => {
                      const amount = def.maxStack === 1 ? 1 : 16;
                      const res = addItemToSlots(inventory, itemId, amount);
                      onUpdateInventory(res.nextSlots);
                    }}
                    onMouseEnter={() => setHoveredName(`Add ${def.name}`)}
                    onMouseLeave={() => setHoveredName(null)}
                    className="flex flex-col items-center gap-1 rounded-lg border border-white/10 bg-stone-900 p-2 hover:border-emerald-400/60 hover:bg-stone-800 transition-colors"
                  >
                    <ItemIcon itemId={itemId} size={30} />
                    <span className="w-full truncate text-center text-[10px] text-stone-300">
                      {def.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Player Backpack (27 slots) + Hotbar (9 slots) */}
        <div className="mt-4">
          <div className="text-xs font-medium text-stone-300 mb-2">Backpack</div>
          <div className="grid grid-cols-9 gap-1.5">
            {inventory.slice(9, 36).map((slot, i) => renderSlot(slot, 'inv', i + 9))}
          </div>

          <div className="text-xs font-medium text-stone-300 mt-3 mb-2">Hotbar</div>
          <div className="grid grid-cols-9 gap-1.5">
            {inventory.slice(0, 9).map((slot, i) =>
              renderSlot(slot, 'inv', i, i === selectedHotbarSlot)
            )}
          </div>
        </div>
      </div>

      {/* Floating Held Cursor Stack */}
      {cursorStack && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2"
          style={{ left: mousePos.x, top: mousePos.y }}
        >
          <div className="relative">
            <ItemIcon itemId={cursorStack.itemId} size={36} />
            {cursorStack.count > 1 && (
              <span className="absolute -right-1 -bottom-1 text-xs font-bold text-white font-mono-tabular drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                {cursorStack.count}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
