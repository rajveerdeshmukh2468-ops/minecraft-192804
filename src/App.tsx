import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Backpack,
  ChevronDown,
  ChevronUp,
  Compass,
  Feather,
  Heart,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Shield,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ItemIcon } from './components/BlockIcon';
import { InventoryModal } from './components/InventoryModal';
import { audioEngine } from './game/audio';
import { HudSnapshot, MinecraftEngine, TimeMode } from './game/engine';
import {
  addItemToSlots,
  createStarterInventory,
  ITEM_DEFINITIONS,
  ItemId,
  ItemStack,
} from './game/items';

const TIME_MODES: Array<{ id: TimeMode; label: string }> = [
  { id: 'day', label: 'Daylight' },
  { id: 'sunset', label: 'Golden Hour' },
  { id: 'night', label: 'Night' },
  { id: 'cycle', label: 'Cycle' },
];

function loadInventoryForSeed(seed: number): Array<ItemStack | null> {
  try {
    const raw = localStorage.getItem(`verdantcraft_inv_v3_${seed}`);
    if (raw) {
      const parsed = JSON.parse(raw) as Array<ItemStack | null>;
      if (Array.isArray(parsed) && parsed.length === 36) return parsed;
    }
  } catch {
    // ignore
  }
  return createStarterInventory();
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MinecraftEngine | null>(null);

  const [seed, setSeed] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('verdantcraft_seed');
      return saved ? parseInt(saved, 10) || 4029 : 4029;
    } catch {
      return 4029;
    }
  });

  const [menuOpen, setMenuOpen] = useState(true);
  const [modalMode, setModalMode] = useState<'closed' | 'inventory' | 'chest'>('closed');
  const [activeChestCoords, setActiveChestCoords] = useState<{ x: number; y: number; z: number } | null>(null);
  const [chestSlots, setChestSlots] = useState<Array<ItemStack | null>>(() => new Array(27).fill(null));

  const [hudHidden, setHudHidden] = useState(false);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [timeMode, setTimeMode] = useState<TimeMode>('day');
  const [webglLost, setWebglLost] = useState(false);

  const [inventory, setInventory] = useState<Array<ItemStack | null>>(() => loadInventoryForSeed(seed));
  const [selectedSlot, setSelectedSlot] = useState(0);

  const [hud, setHud] = useState<HudSnapshot>({
    x: -3,
    y: 17,
    z: 5,
    flying: false,
    inWater: false,
    headInWater: false,
    ridingBoat: false,
    ridingCycle: false,
    health: 20,
    maxHealth: 20,
    shieldBlocking: false,
    hurtFlash: false,
    isNight: false,
    monsterCount: 0,
    pointerLocked: false,
    targetLabel: null,
    noticeText: null,
    timeLabel: 'Daylight',
    fps: 60,
  });

  const inventoryRef = useRef(inventory);
  inventoryRef.current = inventory;

  const selectedSlotRef = useRef(selectedSlot);
  selectedSlotRef.current = selectedSlot;

  const seedRef = useRef(seed);
  seedRef.current = seed;

  const updateInventory = useCallback((next: Array<ItemStack | null>) => {
    inventoryRef.current = next;
    setInventory(next);
    const active = next[selectedSlotRef.current]?.itemId ?? null;
    engineRef.current?.setActiveItem(active);
    try {
      localStorage.setItem(`verdantcraft_inv_v3_${seedRef.current}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const selectSlot = useCallback((index: number) => {
    const wrapped = ((index % 9) + 9) % 9;
    selectedSlotRef.current = wrapped;
    setSelectedSlot(wrapped);
    const active = inventoryRef.current[wrapped]?.itemId ?? null;
    engineRef.current?.setActiveItem(active);
  }, []);

  const handlePickItem = useCallback(
    (itemId: ItemId) => {
      const inv = inventoryRef.current;
      // Check hotbar first
      const hotbarIdx = inv.slice(0, 9).findIndex((s) => s?.itemId === itemId);
      if (hotbarIdx !== -1) {
        selectSlot(hotbarIdx);
        return;
      }
      // Check backpack
      const bagIdx = inv.slice(9).findIndex((s) => s?.itemId === itemId);
      if (bagIdx !== -1) {
        const next = inv.map((s) => (s ? { ...s } : null));
        const temp = next[selectedSlotRef.current];
        next[selectedSlotRef.current] = next[9 + bagIdx];
        next[9 + bagIdx] = temp;
        updateInventory(next);
        return;
      }
      // In Peaceful Mode, if slot is empty, grant 16 of picked block for convenience
      if (!inv[selectedSlotRef.current]) {
        const next = inv.map((s) => (s ? { ...s } : null));
        const maxS = ITEM_DEFINITIONS[itemId].maxStack;
        next[selectedSlotRef.current] = { itemId, count: Math.min(maxS, 16) };
        updateInventory(next);
      }
    },
    [selectSlot, updateInventory]
  );

  // Initialize Three.js Voxel Engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new MinecraftEngine(container, seed, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onHotbarSelect: (idx) => selectSlot(idx),
      onPickBlock: (itemId) => handlePickItem(itemId),
      onConsumeActiveItem: (amount = 1) => {
        const idx = selectedSlotRef.current;
        const cur = inventoryRef.current;
        const slot = cur[idx];
        if (!slot || slot.count < amount) return false;
        const next = cur.map((s) => (s ? { ...s } : null));
        const rem = slot.count - amount;
        next[idx] = rem > 0 ? { itemId: slot.itemId, count: rem } : null;
        updateInventory(next);
        return true;
      },
      onReplaceActiveItem: (newItemId) => {
        const idx = selectedSlotRef.current;
        const cur = inventoryRef.current;
        const next = cur.map((s) => (s ? { ...s } : null));
        next[idx] = { itemId: newItemId, count: 1 };
        updateInventory(next);
      },
      onPickupItem: (itemId, count) => {
        const res = addItemToSlots(inventoryRef.current, itemId, count);
        if (res.leftover === count) return false;
        updateInventory(res.nextSlots);
        return true;
      },
      onOpenChest: (x, y, z) => {
        const slots = engine.getChestSlots(x, y, z);
        setActiveChestCoords({ x, y, z });
        setChestSlots(slots);
        setModalMode('chest');
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
      },
      onPointerLockChange: () => {
        // Keep playing smoothly even if pointer lock unlocks
      },
    });
    engineRef.current = engine;
    engine.setActiveItem(inventoryRef.current[selectedSlotRef.current]?.itemId ?? null);
    engine.setTimeMode(timeMode);
    engine.setPaused(true);

    const canvas = container.querySelector('canvas');
    const onLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const onRestored = () => {
      setWebglLost(false);
    };
    canvas?.addEventListener('webglcontextlost', onLost);
    canvas?.addEventListener('webglcontextrestored', onRestored);

    return () => {
      canvas?.removeEventListener('webglcontextlost', onLost);
      canvas?.removeEventListener('webglcontextrestored', onRestored);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync pause state to engine
  useEffect(() => {
    engineRef.current?.setPaused(menuOpen || modalMode !== 'closed');
  }, [menuOpen, modalMode]);

  // Mouse wheel slot cycling
  useEffect(() => {
    const onWheelSlot = (e: Event) => {
      const dir = (e as CustomEvent<number>).detail;
      selectSlot(selectedSlotRef.current + dir);
    };
    window.addEventListener('verdantcraft-wheel-slot', onWheelSlot);
    return () => window.removeEventListener('verdantcraft-wheel-slot', onWheelSlot);
  }, [selectSlot]);

  const handleCycleTimeMode = useCallback(() => {
    setTimeMode((prev) => {
      const idx = TIME_MODES.findIndex((m) => m.id === prev);
      const next = TIME_MODES[(idx + 1) % TIME_MODES.length].id;
      engineRef.current?.setTimeMode(next);
      return next;
    });
  }, []);

  // Global keyboard shortcuts (E / Tab for Inventory, T for Time, Esc for Menu/Close, H for HUD, M for Mute)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyE' || e.code === 'Tab') {
        e.preventDefault();
        if (menuOpen) return;
        setModalMode((prev) => {
          if (prev === 'closed') {
            if (document.pointerLockElement) document.exitPointerLock();
            return 'inventory';
          }
          return 'closed';
        });
      } else if (e.code === 'KeyT') {
        if (!menuOpen && modalMode === 'closed') {
          handleCycleTimeMode();
        }
      } else if (e.code === 'KeyH') {
        if (!menuOpen && modalMode === 'closed') {
          setHudHidden((prev) => !prev);
        }
      } else if (e.code === 'KeyM') {
        setMuted((prev) => {
          const next = !prev;
          audioEngine.setMuted(next);
          return next;
        });
      } else if (e.code === 'Escape') {
        if (modalMode !== 'closed') {
          setModalMode('closed');
        } else if (!menuOpen) {
          setMenuOpen(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, modalMode, handleCycleTimeMode]);

  const handleEnterWorld = () => {
    setMenuOpen(false);
    setModalMode('closed');
    engineRef.current?.requestPointerLock();
  };

  const handleTimeChange = (mode: TimeMode) => {
    setTimeMode(mode);
    engineRef.current?.setTimeMode(mode);
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      audioEngine.setMuted(next);
      return next;
    });
  };

  const handleToggleFly = () => {
    engineRef.current?.setFlying(!hud.flying);
  };

  const handleNewWorld = () => {
    const nextSeed = Math.floor(1000 + Math.random() * 90000);
    setSeed(nextSeed);
    seedRef.current = nextSeed;
    try {
      localStorage.setItem('verdantcraft_seed', String(nextSeed));
    } catch {
      // ignore
    }
    const freshInv = createStarterInventory();
    updateInventory(freshInv);
    engineRef.current?.regenerateWorld(nextSeed, true);
  };

  const handleResetToSpawn = () => {
    engineRef.current?.resetToSpawn();
    setMenuOpen(false);
    engineRef.current?.requestPointerLock();
  };

  const handleUpdateChestSlots = useCallback(
    (next: Array<ItemStack | null>) => {
      setChestSlots(next);
      if (activeChestCoords && engineRef.current) {
        engineRef.current.setChestSlots(
          activeChestCoords.x,
          activeChestCoords.y,
          activeChestCoords.z,
          next
        );
      }
    },
    [activeChestCoords]
  );

  const activeStack = inventory[selectedSlot];
  const activeItemDef = activeStack ? ITEM_DEFINITIONS[activeStack.itemId] : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-stone-950 select-none">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Subtle Underwater Screen Tint when submerged */}
      {hud.headInWater && !menuOpen && (
        <div className="pointer-events-none fixed inset-0 z-10 bg-sky-900/30" />
      )}

      {/* Brief Damage Flash when struck by a night monster */}
      {hud.hurtFlash && !menuOpen && (
        <div className="pointer-events-none fixed inset-0 z-10 bg-red-600/25" />
      )}

      {/* WebGL Context Loss Fallback */}
      {webglLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-stone-950/95 p-6">
          <div className="max-w-md rounded-xl border border-white/15 bg-stone-900 p-6 text-center">
            <h2 className="font-display text-xl font-bold text-stone-100">
              Graphics Context Paused
            </h2>
            <p className="mt-2 text-sm text-stone-300">
              Your browser temporarily reclaimed WebGL resources. Reload to restore the 3D world.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors"
            >
              Reload World
            </button>
          </div>
        </div>
      )}

      {/* Center Crosshair */}
      {!menuOpen && modalMode === 'closed' && !hudHidden && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative h-5 w-5">
            <div className="absolute left-1/2 top-0 h-5 w-[2px] -translate-x-1/2 bg-white/85 shadow-[0_0_2px_rgba(0,0,0,0.85)]" />
            <div className="absolute top-1/2 left-0 h-[2px] w-5 -translate-y-1/2 bg-white/85 shadow-[0_0_2px_rgba(0,0,0,0.85)]" />
          </div>
        </div>
      )}

      {/* Top-Left Minimal World Info & Quick Actions */}
      {!hudHidden && (
        <div className="pointer-events-none fixed top-4 left-4 right-4 z-20 flex items-start justify-between gap-4">
          <div className="pointer-events-auto rounded-lg border border-white/12 bg-stone-950/84 px-3.5 py-2 text-xs text-stone-200">
            <div className="flex items-center gap-2.5">
              <span className="font-display text-sm font-bold tracking-tight text-white">
                VerdantCraft
              </span>
              <span className="text-stone-500" aria-hidden="true">·</span>
              <span className={hud.isNight ? 'text-rose-300 font-medium' : 'text-emerald-400 font-medium'}>
                {hud.isNight ? 'Night Monsters Active' : 'Daytime Safe'}
              </span>
              <span className="text-stone-500" aria-hidden="true">·</span>
              <span className="text-stone-300">{hud.timeLabel}</span>
            </div>
            <div className="mt-1 flex items-center gap-2.5 text-[11px] text-stone-400 font-mono-tabular">
              <span>XYZ {hud.x} / {hud.y} / {hud.z}</span>
              {hud.isNight && (
                <>
                  <span className="text-stone-600" aria-hidden="true">·</span>
                  <span className="text-rose-300">Monsters: {hud.monsterCount}</span>
                </>
              )}
              {hud.shieldBlocking && (
                <>
                  <span className="text-stone-600" aria-hidden="true">·</span>
                  <span className="text-emerald-300">Shield Guard</span>
                </>
              )}
              {hud.ridingBoat && (
                <>
                  <span className="text-stone-600" aria-hidden="true">·</span>
                  <span className="text-amber-300">Sailing Boat</span>
                </>
              )}
              {hud.ridingCycle && (
                <>
                  <span className="text-stone-600" aria-hidden="true">·</span>
                  <span className="text-emerald-300">Riding Cycle</span>
                </>
              )}
              {hud.flying && !hud.ridingBoat && !hud.ridingCycle && (
                <>
                  <span className="text-stone-600" aria-hidden="true">·</span>
                  <span className="text-sky-300">Flying</span>
                </>
              )}
              {hud.inWater && !hud.ridingBoat && !hud.ridingCycle && (
                <>
                  <span className="text-stone-600" aria-hidden="true">·</span>
                  <span className="text-sky-400">Swimming</span>
                </>
              )}
              {hud.targetLabel && (
                <>
                  <span className="text-stone-600" aria-hidden="true">·</span>
                  <span className="text-stone-200">{hud.targetLabel}</span>
                </>
              )}
            </div>
          </div>

          {!menuOpen && (
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                onClick={handleCycleTimeMode}
                title="Switch Time of Day / Night Monsters (T)"
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  hud.isNight
                    ? 'border-indigo-400/50 bg-indigo-950/85 text-indigo-200'
                    : timeMode === 'cycle'
                    ? 'border-amber-400/50 bg-amber-950/80 text-amber-200'
                    : 'border-white/12 bg-stone-950/84 text-stone-200 hover:bg-stone-900'
                }`}
              >
                {hud.isNight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                <span>{TIME_MODES.find((m) => m.id === timeMode)?.label ?? 'Daylight'}</span>
              </button>
              <button
                onClick={handleToggleFly}
                title="Toggle Peaceful Flight (F)"
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  hud.flying
                    ? 'border-sky-400/50 bg-sky-950/85 text-sky-200'
                    : 'border-white/12 bg-stone-950/84 text-stone-200 hover:bg-stone-900'
                }`}
              >
                <Feather className="h-3.5 w-3.5" />
                <span>{hud.flying ? 'Flying' : 'Fly'}</span>
              </button>
              <button
                onClick={() =>
                  setModalMode((m) => (m === 'closed' ? 'inventory' : 'closed'))
                }
                title="Open Inventory & Crafting (E or Tab)"
                className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-stone-950/84 px-3 py-2 text-xs font-medium text-stone-200 hover:bg-stone-900 transition-colors whitespace-nowrap shrink-0"
              >
                <Backpack className="h-3.5 w-3.5" />
                <span>Inventory</span>
              </button>
              <button
                onClick={handleToggleMute}
                title="Toggle Sound (M)"
                className="flex items-center justify-center rounded-lg border border-white/12 bg-stone-950/84 p-2 text-stone-200 hover:bg-stone-900 transition-colors"
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              </button>
              <button
                onClick={() => setMenuOpen(true)}
                title="Pause & World Options (Esc)"
                className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-stone-950/84 px-3 py-2 text-xs font-medium text-stone-200 hover:bg-stone-900 transition-colors whitespace-nowrap shrink-0"
              >
                <Pause className="h-3.5 w-3.5" />
                <span>Menu</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Bottom Dock: Hotbar & Collapsible Controls Hint */}
      {!menuOpen && modalMode === 'closed' && !hudHidden && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center">
          {/* Action / Water / Boat Notice */}
          {hud.noticeText && (
            <div className="mb-1.5 rounded-md border border-amber-400/35 bg-stone-950/90 px-3 py-1 text-xs font-medium text-amber-200">
              {hud.noticeText}
            </div>
          )}

          {/* Health Hearts + Active Item Name */}
          <div className="mb-1.5 flex items-center gap-3 rounded-md bg-stone-950/84 border border-white/10 px-3 py-1 text-xs font-medium text-stone-100">
            <div className="flex items-center gap-0.5" title={`Health: ${hud.health}/${hud.maxHealth}`}>
              {Array.from({ length: 10 }).map((_, idx) => {
                const full = hud.health >= (idx + 1) * 2;
                const half = !full && hud.health === idx * 2 + 1;
                return (
                  <Heart
                    key={idx}
                    className={`h-3.5 w-3.5 ${
                      full
                        ? 'fill-rose-500 text-rose-400'
                        : half
                        ? 'fill-rose-500/50 text-rose-400'
                        : 'fill-stone-800 text-stone-600'
                    }`}
                  />
                );
              })}
            </div>
            {hud.shieldBlocking && (
              <Shield className="h-3.5 w-3.5 text-emerald-400" />
            )}
            <span className="text-stone-500" aria-hidden="true">|</span>
            <span>
              {hud.ridingBoat
                ? 'Sailing Boat · W/S Move · A/D Steer · Shift Dismount'
                : hud.ridingCycle
                ? 'Riding Cycle · W/S Pedal · A/D Steer · Shift Dismount'
                : activeItemDef?.id === ItemId.Shield
                ? 'Oak Shield · Hold Right-Click to Block'
                : activeItemDef?.id === ItemId.Sword
                ? 'Iron Sword · Left-Click to Slash Monsters'
                : activeItemDef?.id === ItemId.Pickaxe
                ? 'Iron Pickaxe · Mine Stone & Ores'
                : activeItemDef
                ? activeItemDef.name
                : 'Empty Hand'}
            </span>
          </div>

          {/* 9-Slot Voxel Hotbar */}
          <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-white/15 bg-stone-950/88 p-1.5 shadow-lg">
            {inventory.slice(0, 9).map((stack, idx) => {
              const isSelected = idx === selectedSlot;
              const def = stack ? ITEM_DEFINITIONS[stack.itemId] : null;
              return (
                <button
                  key={idx}
                  onClick={() => selectSlot(idx)}
                  title={def ? `${idx + 1}. ${def.name}` : `${idx + 1}. Empty`}
                  className={`relative flex h-12 w-12 items-center justify-center rounded-lg border transition-transform ${
                    isSelected
                      ? 'scale-105 border-emerald-400 bg-stone-800 shadow-[0_0_0_1px_rgba(52,211,153,0.4)]'
                      : 'border-white/10 bg-stone-900/80 hover:border-white/25 hover:bg-stone-800/80'
                  }`}
                >
                  {stack && <ItemIcon itemId={stack.itemId} size={34} />}
                  <span className="absolute top-0.5 left-1 text-[10px] font-mono-tabular text-stone-400">
                    {idx + 1}
                  </span>
                  {stack && stack.count > 1 && (
                    <span className="absolute right-1 bottom-0.5 text-[11px] font-bold text-white font-mono-tabular drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
                      {stack.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Collapsible Controls Strip */}
          <button
            onClick={() => setControlsCollapsed((c) => !c)}
            className="pointer-events-auto mt-1.5 flex items-center gap-1 text-[11px] text-stone-300 hover:text-white transition-colors"
          >
            {controlsCollapsed ? (
              <>
                <ChevronUp className="h-3 w-3" />
                <span>Show Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3" />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          {!controlsCollapsed && (
            <div className="mt-1 rounded-lg border border-white/10 bg-stone-950/84 px-3.5 py-1.5 text-[11px] text-stone-300 whitespace-nowrap">
              WASD Move / Ride · Left Click Mine / Attack · Right Click Place / Block / Ride · E Inventory · T Switch Day/Night · F Fly
            </div>
          )}
        </div>
      )}

      {/* Minimal HUD restore hint when hidden */}
      {hudHidden && !menuOpen && modalMode === 'closed' && (
        <button
          onClick={() => setHudHidden(false)}
          className="fixed bottom-4 right-4 z-20 rounded-lg border border-white/15 bg-stone-950/84 px-3 py-1.5 text-xs text-stone-300 hover:text-white"
        >
          Show HUD (H)
        </button>
      )}

      {/* Inventory / Crafting / Chest Storage Modal */}
      {modalMode !== 'closed' && !menuOpen && (
        <InventoryModal
          mode={modalMode}
          chestCoords={activeChestCoords}
          inventory={inventory}
          chestSlots={chestSlots}
          selectedHotbarSlot={selectedSlot}
          onUpdateInventory={updateInventory}
          onUpdateChestSlots={handleUpdateChestSlots}
          onSelectHotbarSlot={selectSlot}
          onClose={() => {
            setModalMode('closed');
            engineRef.current?.requestPointerLock();
          }}
        />
      )}

      {/* Welcome / Pause Overlay */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-stone-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-emerald-400">
                  Daytime Peaceful · Night Monsters · Seed {seed}
                </p>
                <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-white">
                  VerdantCraft
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-stone-300">
                  Explore rolling hills, sail boats and ride Cycles, mine with your Pickaxe, and defend against Zombies, Skeletons, and Spiders with Sword &amp; Shield when Night falls.
                </p>
              </div>
            </div>

            {/* Time of Day Selector */}
            <div className="mt-5">
              <div className="flex items-center gap-1.5 text-xs font-medium text-stone-300">
                <Sun className="h-3.5 w-3.5 text-amber-300" />
                <span>Atmosphere &amp; Time of Day (Press T in-game)</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-1.5 rounded-xl bg-stone-950 p-1">
                {TIME_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => handleTimeChange(mode.id)}
                    className={`rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      timeMode === mode.id
                        ? 'bg-stone-800 text-white'
                        : 'text-stone-400 hover:text-stone-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Controls Summary */}
            <div className="mt-5 rounded-xl border border-white/10 bg-stone-950/70 p-3.5 text-xs text-stone-300">
              <div className="grid grid-cols-2 gap-y-1.5 gap-x-4">
                <div><span className="text-white font-medium">WASD</span> Move / Boat / Cycle</div>
                <div><span className="text-white font-medium">Space</span> Jump / Swim Up</div>
                <div><span className="text-white font-medium">Left Click</span> Mine / Sword Attack</div>
                <div><span className="text-white font-medium">Right Click</span> Place / Block / Ride</div>
                <div><span className="text-white font-medium">E / Tab</span> Inventory &amp; Craft</div>
                <div><span className="text-white font-medium">T / Shift</span> Time / Dismount</div>
              </div>
            </div>

            {/* Primary & Secondary Actions */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                onClick={handleEnterWorld}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Enter World</span>
              </button>
              <button
                onClick={handleResetToSpawn}
                className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-stone-800 px-4 py-3 text-xs font-medium text-stone-200 hover:bg-stone-700 transition-colors whitespace-nowrap"
              >
                <Compass className="h-4 w-4" />
                <span>Spawn</span>
              </button>
              <button
                onClick={handleNewWorld}
                className="flex items-center gap-1.5 rounded-xl border border-white/12 bg-stone-800 px-4 py-3 text-xs font-medium text-stone-200 hover:bg-stone-700 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" />
                <span>New Seed</span>
              </button>
              <button
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="flex items-center justify-center rounded-xl border border-white/12 bg-stone-800 p-3 text-stone-200 hover:bg-stone-700 transition-colors"
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
