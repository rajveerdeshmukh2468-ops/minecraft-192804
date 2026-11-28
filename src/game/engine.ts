import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { audioEngine } from './audio';
import { BLOCK_DEFINITIONS, BlockId } from './blocks';
import {
  BoatManager,
  CloudSystem,
  CycleManager,
  DroppedItemManager,
  HostileMobManager,
  ParticleBurstManager,
  PassiveMobManager,
} from './entities';
import { blockIdToDropItem, ITEM_DEFINITIONS, ItemId, ItemStack } from './items';
import { buildVoxelTextureAtlas, getTileUV, TextureAtlasBundle } from './textures';
import { VoxelHit, VoxelWorld, WATER_LEVEL, WORLD_HEIGHT } from './world';

export type TimeMode = 'cycle' | 'day' | 'sunset' | 'night';

export interface HudSnapshot {
  x: number;
  y: number;
  z: number;
  flying: boolean;
  inWater: boolean;
  headInWater: boolean;
  ridingBoat: boolean;
  ridingCycle: boolean;
  health: number;
  maxHealth: number;
  shieldBlocking: boolean;
  hurtFlash: boolean;
  isNight: boolean;
  monsterCount: number;
  pointerLocked: boolean;
  targetLabel: string | null;
  noticeText: string | null;
  timeLabel: string;
  fps: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onHotbarSelect: (index: number) => void;
  onPickBlock: (itemId: ItemId) => void;
  onConsumeActiveItem: (amount?: number) => boolean;
  onReplaceActiveItem: (newItemId: ItemId) => void;
  onPickupItem: (itemId: ItemId, count: number) => boolean;
  onOpenChest: (x: number, y: number, z: number) => void;
  onPointerLockChange: (locked: boolean) => void;
}

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _skyColor = new THREE.Color();
const _fogColor = new THREE.Color();
const _sunColor = new THREE.Color();
const _cloudColor = new THREE.Color();
const _hemiSky = new THREE.Color();
const _hemiGround = new THREE.Color();

const DAY_SKY = new THREE.Color(0x8ecae6);
const DAY_FOG = new THREE.Color(0xa6d8ee);
const DAY_SUN = new THREE.Color(0xfff5dc);
const DAY_CLOUD = new THREE.Color(0xffffff);

const SUNSET_SKY = new THREE.Color(0xe08d6d);
const SUNSET_FOG = new THREE.Color(0xdfa184);
const SUNSET_SUN = new THREE.Color(0xffaa64);
const SUNSET_CLOUD = new THREE.Color(0xffd2b8);

const NIGHT_SKY = new THREE.Color(0x111a2e);
const NIGHT_FOG = new THREE.Color(0x162138);
const NIGHT_SUN = new THREE.Color(0x8aa8d6);
const NIGHT_CLOUD = new THREE.Color(0x3a4a6b);

const UNDERWATER_FOG = new THREE.Color(0x1a5078);

export class MinecraftEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;
  private boatRaycaster = new THREE.Raycaster();

  private atlas!: TextureAtlasBundle;
  private opaqueMat!: THREE.MeshStandardMaterial;
  private cutoutMat!: THREE.MeshStandardMaterial;
  private translucentMat!: THREE.MeshStandardMaterial;

  private world!: VoxelWorld;
  private mobs!: PassiveMobManager;
  private hostiles!: HostileMobManager;
  private boats!: BoatManager;
  private cycles!: CycleManager;
  private drops!: DroppedItemManager;
  private clouds!: CloudSystem;
  private particles!: ParticleBurstManager;

  private highlightBox!: THREE.LineSegments;
  private heldGroup!: THREE.Group;
  private heldBlockMesh!: THREE.Mesh;
  private heldPickaxeGroup!: THREE.Group;
  private heldSwordGroup!: THREE.Group;
  private heldShieldGroup!: THREE.Group;
  private heldToolGeos: THREE.BufferGeometry[] = [];
  private heldToolMats: THREE.Material[] = [];
  private sunDisc!: THREE.Mesh;
  private moonDisc!: THREE.Mesh;
  private starPoints!: THREE.Points;

  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();

  // Player state
  private px = -2.5;
  private py = 18;
  private pz = 5.5;
  private vx = 0;
  private vy = 0;
  private vz = 0;
  private yaw = -Math.PI * 0.5;
  private pitch = -0.06;
  private onGround = false;
  private flying = false;
  private inWater = false;
  private headInWater = false;
  private mountedBoatId: number | null = null;
  private mountedCycleId: number | null = null;
  private lastSpaceTime = 0;
  private walkBob = 0;
  private strideAccum = 0;
  private swingTimer = 0;
  private health = 20;
  private readonly maxHealth = 20;
  private hurtTimer = 0;
  private regenAccum = 0;
  private rightMouseDown = false;
  private prevIsNight = false;

  // Controls & interaction
  private keys = new Set<string>();
  private pointerLocked = false;
  private activeItem: ItemId | null = ItemId.Pickaxe;
  private paused = true;
  private draggingLook = false;
  private dragMoved = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private noticeText: string | null = null;
  private noticeTimer = 0;

  // Time & HUD throttling
  private timeMode: TimeMode = 'day';
  private cycleTime = 0.25;
  private hudTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;

  constructor(container: HTMLElement, seed: number, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.initRenderer();
    this.initScene();
    this.initWorld(seed);
    this.initHeldViewModel();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.startLoop();
  }

  private detectSoftwareGl(): boolean {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  }

  private initRenderer() {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);
  }

  private initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = DAY_SKY.clone();
    this.fog = new THREE.FogExp2(DAY_FOG.getHex(), 0.0155);
    this.scene.fog = this.fog;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.25;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      72,
      Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight),
      0.1,
      260
    );
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.hemiLight = new THREE.HemisphereLight(0xaed9f5, 0x4d5d40, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 1.45);
    this.sunLight.position.set(28, 46, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 140;
    const d = 38;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const sunGeo = new THREE.BoxGeometry(6, 6, 6);
    const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false });
    this.sunDisc = new THREE.Mesh(sunGeo, sunMat);
    this.scene.add(this.sunDisc);

    const moonGeo = new THREE.BoxGeometry(4.5, 4.5, 4.5);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xdbe9ff, fog: false });
    this.moonDisc = new THREE.Mesh(moonGeo, moonMat);
    this.scene.add(this.moonDisc);

    const starCount = 240;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.45;
      const r = 140;
      starPos[i * 3] = Math.cos(theta) * Math.sin(phi) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r;
      starPos[i * 3 + 2] = Math.sin(theta) * Math.sin(phi) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xe6f0ff,
      size: 1.2,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.starPoints = new THREE.Points(starGeo, starMat);
    this.scene.add(this.starPoints);

    const boxGeo = new THREE.BoxGeometry(1.006, 1.006, 1.006);
    const edges = new THREE.EdgesGeometry(boxGeo);
    boxGeo.dispose();
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x111317,
      transparent: true,
      opacity: 0.75,
    });
    this.highlightBox = new THREE.LineSegments(edges, lineMat);
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    this.atlas = buildVoxelTextureAtlas(this.renderer.capabilities.getMaxAnisotropy());

    this.opaqueMat = new THREE.MeshStandardMaterial({
      map: this.atlas.colorTexture,
      emissiveMap: this.atlas.emissiveTexture,
      emissive: new THREE.Color(0xffcc66),
      emissiveIntensity: 1.15,
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    });

    this.cutoutMat = new THREE.MeshStandardMaterial({
      map: this.atlas.colorTexture,
      vertexColors: true,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.92,
      metalness: 0.0,
    });

    this.translucentMat = new THREE.MeshStandardMaterial({
      map: this.atlas.colorTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      roughness: 0.16,
      metalness: 0.05,
      depthWrite: false,
    });

    this.clouds = new CloudSystem(this.scene);
    this.particles = new ParticleBurstManager(this.scene);
    this.boats = new BoatManager(this.scene);
    this.cycles = new CycleManager(this.scene);
    this.hostiles = new HostileMobManager(this.scene);
    this.drops = new DroppedItemManager(this.scene, this.atlas.colorTexture);
  }

  private initWorld(seed: number) {
    this.world = new VoxelWorld(
      seed,
      this.scene,
      this.opaqueMat,
      this.cutoutMat,
      this.translucentMat
    );

    // Spawn facing the Bonus Chest and starter cottage
    this.px = -2.5;
    this.pz = 5.5;
    const surf = this.world.getSurfaceHeightAt(Math.floor(this.px), Math.floor(this.pz));
    this.py = surf + 1.05;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = -Math.PI * 0.5;
    this.pitch = -0.05;
    this.mountedBoatId = null;
    this.mountedCycleId = null;
    this.health = this.maxHealth;
    this.hurtTimer = 0;

    this.world.updateChunksAroundPlayer(this.px, this.pz, 64);
    this.world.flushDirtyChunksImmediate();

    this.mobs = new PassiveMobManager(this.scene, this.world, 0, 0);

    // Moored starter boat waiting on the scenic lake near (-8, -5)
    if (this.world.getBlock(-8, WATER_LEVEL, -5) === BlockId.Water) {
      this.boats.spawnBoat(-7.5, WATER_LEVEL + 0.74, -4.5, 0.4);
    }

    // Parked starter Cycle near the Bonus Chest and cottage path
    const cycleSurf = this.world.getSurfaceHeightAt(0, 7);
    this.cycles.spawnCycle(0.5, cycleSurf + 1.001, 7.5, Math.PI * 0.35);
  }

  private initHeldViewModel() {
    this.heldGroup = new THREE.Group();
    const geo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const mat = new THREE.MeshStandardMaterial({
      map: this.atlas.colorTexture,
      emissiveMap: this.atlas.emissiveTexture,
      emissive: new THREE.Color(0xffcc66),
      emissiveIntensity: 1.0,
      roughness: 0.8,
      metalness: 0.04,
    });
    this.heldBlockMesh = new THREE.Mesh(geo, mat);
    this.heldBlockMesh.rotation.set(0.25, -0.55, 0.12);
    this.heldGroup.add(this.heldBlockMesh);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x9b6d3f, roughness: 0.78, metalness: 0.02 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0xd0d8e2, roughness: 0.32, metalness: 0.72 });
    const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x7a838e, roughness: 0.45, metalness: 0.6 });
    const bossMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.3, metalness: 0.5 });
    this.heldToolMats.push(woodMat, ironMat, darkIronMat, bossMat);

    // 3D Pickaxe Viewmodel
    this.heldPickaxeGroup = new THREE.Group();
    const pickHandleGeo = new THREE.BoxGeometry(0.055, 0.48, 0.055);
    const pickHeadGeo = new THREE.BoxGeometry(0.38, 0.07, 0.07);
    const pickTipGeo = new THREE.BoxGeometry(0.09, 0.09, 0.07);
    this.heldToolGeos.push(pickHandleGeo, pickHeadGeo, pickTipGeo);
    const pHandle = new THREE.Mesh(pickHandleGeo, woodMat);
    const pHead = new THREE.Mesh(pickHeadGeo, ironMat);
    pHead.position.set(0, 0.21, 0);
    const pTipL = new THREE.Mesh(pickTipGeo, darkIronMat);
    pTipL.position.set(-0.2, 0.16, 0);
    pTipL.rotation.z = 0.45;
    const pTipR = new THREE.Mesh(pickTipGeo, darkIronMat);
    pTipR.position.set(0.2, 0.16, 0);
    pTipR.rotation.z = -0.45;
    this.heldPickaxeGroup.add(pHandle, pHead, pTipL, pTipR);
    this.heldPickaxeGroup.rotation.set(-0.35, -0.45, 0.2);
    this.heldGroup.add(this.heldPickaxeGroup);

    // 3D Sword Viewmodel
    this.heldSwordGroup = new THREE.Group();
    const swordGripGeo = new THREE.BoxGeometry(0.05, 0.16, 0.05);
    const swordGuardGeo = new THREE.BoxGeometry(0.18, 0.045, 0.065);
    const swordBladeGeo = new THREE.BoxGeometry(0.075, 0.46, 0.03);
    this.heldToolGeos.push(swordGripGeo, swordGuardGeo, swordBladeGeo);
    const sGrip = new THREE.Mesh(swordGripGeo, woodMat);
    sGrip.position.set(0, -0.1, 0);
    const sGuard = new THREE.Mesh(swordGuardGeo, darkIronMat);
    sGuard.position.set(0, 0.0, 0);
    const sBlade = new THREE.Mesh(swordBladeGeo, ironMat);
    sBlade.position.set(0, 0.25, 0);
    this.heldSwordGroup.add(sGrip, sGuard, sBlade);
    this.heldSwordGroup.rotation.set(-0.42, -0.35, 0.12);
    this.heldGroup.add(this.heldSwordGroup);

    // 3D Shield Viewmodel
    this.heldShieldGroup = new THREE.Group();
    const shieldBoardGeo = new THREE.BoxGeometry(0.38, 0.52, 0.055);
    const shieldRimGeo = new THREE.BoxGeometry(0.42, 0.56, 0.04);
    const shieldBossGeo = new THREE.BoxGeometry(0.11, 0.11, 0.075);
    this.heldToolGeos.push(shieldBoardGeo, shieldRimGeo, shieldBossGeo);
    const shRim = new THREE.Mesh(shieldRimGeo, darkIronMat);
    const shBoard = new THREE.Mesh(shieldBoardGeo, woodMat);
    shBoard.position.set(0, 0, 0.01);
    const shBoss = new THREE.Mesh(shieldBossGeo, bossMat);
    shBoss.position.set(0, 0.02, 0.025);
    this.heldShieldGroup.add(shRim, shBoard, shBoss);
    this.heldShieldGroup.rotation.set(0.08, -0.4, 0.05);
    this.heldGroup.add(this.heldShieldGroup);

    this.heldGroup.position.set(0.46, -0.38, -0.68);
    this.camera.add(this.heldGroup);
    this.setActiveItem(this.activeItem);
  }

  public setActiveItem(itemId: ItemId | null) {
    this.activeItem = itemId;
    if (!this.heldBlockMesh) return;

    this.heldBlockMesh.visible = false;
    this.heldPickaxeGroup.visible = false;
    this.heldSwordGroup.visible = false;
    this.heldShieldGroup.visible = false;

    if (itemId === null) {
      return;
    }

    if (itemId === ItemId.Pickaxe) {
      this.heldPickaxeGroup.visible = true;
      return;
    }
    if (itemId === ItemId.Sword) {
      this.heldSwordGroup.visible = true;
      return;
    }
    if (itemId === ItemId.Shield) {
      this.heldShieldGroup.visible = true;
      return;
    }

    const itemDef = ITEM_DEFINITIONS[itemId];
    if (itemDef.blockId === undefined) {
      // Scale into a distinct handheld silhouette when holding Boat, Cycle, or Bucket
      this.heldBlockMesh.visible = true;
      if (itemId === ItemId.OakBoat) {
        this.heldBlockMesh.scale.set(1.25, 0.38, 0.85);
      } else if (itemId === ItemId.Bicycle) {
        this.heldBlockMesh.scale.set(1.08, 0.62, 0.24);
      } else {
        this.heldBlockMesh.scale.set(0.72, 0.82, 0.72);
      }
      const tile =
        itemId === ItemId.OakBoat
          ? BLOCK_DEFINITIONS[BlockId.OakPlanks].tiles.top
          : itemId === ItemId.WaterBucket
          ? BLOCK_DEFINITIONS[BlockId.Water].tiles.top
          : itemId === ItemId.Bicycle
          ? BLOCK_DEFINITIONS[BlockId.Cobblestone].tiles.top
          : BLOCK_DEFINITIONS[BlockId.Stone].tiles.top;
      this.applyHeldBlockUVs(tile, tile, tile, tile);
      return;
    }

    this.heldBlockMesh.visible = true;
    this.heldBlockMesh.scale.set(1, 1, 1);
    const def = BLOCK_DEFINITIONS[itemDef.blockId];
    this.applyHeldBlockUVs(
      def.tiles.top,
      def.tiles.bottom,
      def.tiles.side,
      def.tiles.front ?? def.tiles.side
    );
  }

  private applyHeldBlockUVs(top: number, bottom: number, side: number, front: number) {
    const uvAttr = this.heldBlockMesh.geometry.attributes.uv as THREE.BufferAttribute;
    const faceTiles = [side, side, top, bottom, front, side];
    for (let f = 0; f < 6; f++) {
      const { u0, v0, u1, v1 } = getTileUV(faceTiles[f]);
      const base = f * 4;
      uvAttr.setXY(base + 0, u0, v1);
      uvAttr.setXY(base + 1, u1, v1);
      uvAttr.setXY(base + 2, u0, v0);
      uvAttr.setXY(base + 3, u1, v0);
    }
    uvAttr.needsUpdate = true;
  }

  public getChestSlots(x: number, y: number, z: number): Array<ItemStack | null> {
    return this.world.getChestSlots(x, y, z);
  }

  public setChestSlots(x: number, y: number, z: number, slots: Array<ItemStack | null>) {
    this.world.setChestSlots(x, y, z, slots);
  }

  public setTimeMode(mode: TimeMode) {
    this.timeMode = mode;
    if (mode === 'day') this.cycleTime = 0.25;
    else if (mode === 'sunset') this.cycleTime = 0.51;
    else if (mode === 'night') this.cycleTime = 0.8;
  }

  public setFlying(enabled: boolean) {
    if ((this.mountedBoatId !== null || this.mountedCycleId !== null) && enabled) {
      this.dismountVehicle();
    }
    this.flying = enabled;
    if (enabled) this.vy = Math.max(0, this.vy);
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.draggingLook = false;
      this.rightMouseDown = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock();
      }
    }
  }

  public requestPointerLock() {
    this.paused = false;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Fallback drag-to-look remains active
    }
  }

  public regenerateWorld(newSeed: number, clearEdits = false) {
    if (clearEdits) {
      this.world.clearSavedEdits();
    }
    this.world.dispose();
    this.mobs.dispose();
    this.hostiles.dispose();
    this.boats.dispose();
    this.cycles.dispose();
    this.drops.dispose();

    this.boats = new BoatManager(this.scene);
    this.cycles = new CycleManager(this.scene);
    this.hostiles = new HostileMobManager(this.scene);
    this.drops = new DroppedItemManager(this.scene, this.atlas.colorTexture);
    this.initWorld(newSeed);
  }

  public resetToSpawn() {
    this.mountedBoatId = null;
    this.mountedCycleId = null;
    this.health = this.maxHealth;
    this.hurtTimer = 0;
    this.px = -2.5;
    this.pz = 5.5;
    const surf = this.world.getSurfaceHeightAt(Math.floor(this.px), Math.floor(this.pz));
    this.py = surf + 1.05;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = -Math.PI * 0.5;
    this.pitch = -0.05;
  }

  private showNotice(text: string) {
    this.noticeText = text;
    this.noticeTimer = 2.2;
  }

  private dismountVehicle() {
    if (this.mountedBoatId !== null) {
      const boat = this.boats.getBoatById(this.mountedBoatId);
      if (boat) {
        this.px = boat.x;
        this.py = boat.y + 0.35;
        this.pz = boat.z;
      }
      this.mountedBoatId = null;
      this.vy = 0;
    }
    if (this.mountedCycleId !== null) {
      const cycle = this.cycles.getCycleById(this.mountedCycleId);
      if (cycle) {
        this.px = cycle.x + Math.cos(cycle.yaw) * 0.85;
        this.py = cycle.y + 0.15;
        this.pz = cycle.z - Math.sin(cycle.yaw) * 0.85;
        if (this.collidesAt(this.px, this.py, this.pz)) {
          this.px = cycle.x;
          this.py = cycle.y + 0.55;
          this.pz = cycle.z;
        }
      }
      this.mountedCycleId = null;
      this.vy = 0;
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
    this.renderer.domElement.addEventListener('contextmenu', this.onContextMenu);
  }

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.callbacks.onPointerLockChange(this.pointerLocked);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.paused) return;

    if (e.code >= 'Digit1' && e.code <= 'Digit9') {
      const idx = parseInt(e.code.replace('Digit', ''), 10) - 1;
      this.callbacks.onHotbarSelect(idx);
      return;
    }

    if (e.code === 'KeyF') {
      this.setFlying(!this.flying);
      this.vy = 0;
      return;
    }

    if (
      (e.code === 'ShiftLeft' || e.code === 'ShiftRight') &&
      (this.mountedBoatId !== null || this.mountedCycleId !== null)
    ) {
      this.dismountVehicle();
      return;
    }

    if (e.code === 'Space' && !e.repeat) {
      if (this.mountedBoatId !== null || this.mountedCycleId !== null) return;
      const now = performance.now();
      if (now - this.lastSpaceTime < 260) {
        this.flying = !this.flying;
        this.vy = 0;
        this.lastSpaceTime = 0;
      } else {
        this.lastSpaceTime = now;
        if (!this.flying && !this.inWater && this.onGround) {
          this.vy = 8.4;
          this.onGround = false;
          audioEngine.playJump();
        }
      }
    }

    if (e.code === 'KeyP' && !e.repeat) {
      this.interact('place', e.shiftKey);
    }
    if (e.code === 'KeyQ' && !e.repeat) {
      this.interact('pick', e.shiftKey);
    }

    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onWheel = (e: WheelEvent) => {
    if (this.paused) return;
    if (Math.abs(e.deltaY) < 4) return;
    const dir = e.deltaY > 0 ? 1 : -1;
    window.dispatchEvent(new CustomEvent('verdantcraft-wheel-slot', { detail: dir }));
  };

  private onMouseDown = (e: MouseEvent) => {
    if (this.paused) return;

    if (e.button === 2) {
      this.rightMouseDown = true;
    }

    if (this.pointerLocked) {
      if (e.button === 0) this.interact('break', e.shiftKey);
      else if (e.button === 2) this.interact('place', e.shiftKey);
      else if (e.button === 1) {
        e.preventDefault();
        this.interact('pick', e.shiftKey);
      }
      return;
    }

    if (e.button === 0) {
      this.draggingLook = true;
      this.dragMoved = false;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else if (e.button === 2) {
      this.interact('place', e.shiftKey);
    } else if (e.button === 1) {
      e.preventDefault();
      this.interact('pick', e.shiftKey);
    }
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.paused) return;
    const sensitivity = 0.0022;

    if (this.pointerLocked) {
      this.yaw -= e.movementX * sensitivity;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - e.movementY * sensitivity,
        -Math.PI * 0.48,
        Math.PI * 0.48
      );
      return;
    }

    if (this.draggingLook) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        this.dragMoved = true;
      }
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * sensitivity * 1.25;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dy * sensitivity * 1.25,
        -Math.PI * 0.48,
        Math.PI * 0.48
      );
    }
  };

  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 2) {
      this.rightMouseDown = false;
    }
    if (this.paused) return;
    if (!this.pointerLocked && e.button === 0) {
      if (this.draggingLook && !this.dragMoved) {
        this.interact('break', e.shiftKey);
        this.requestPointerLock();
      }
      this.draggingLook = false;
    }
  };

  private getTargetBoat(): number | null {
    const colliders = this.boats.getRayCastColliders();
    if (colliders.length === 0) return null;
    _rayDir.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    this.boatRaycaster.set(this.camera.position, _rayDir);
    this.boatRaycaster.near = 0.2;
    this.boatRaycaster.far = 5.5;
    const hits = this.boatRaycaster.intersectObjects(colliders, false);
    if (hits.length > 0) {
      const boatId = hits[0].object.userData.boatId as number | undefined;
      if (boatId && boatId !== this.mountedBoatId) {
        return boatId;
      }
    }
    return null;
  }

  private getTargetCycle(): number | null {
    const colliders = this.cycles.getRayCastColliders();
    if (colliders.length === 0) return null;
    _rayDir.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    this.boatRaycaster.set(this.camera.position, _rayDir);
    this.boatRaycaster.near = 0.2;
    this.boatRaycaster.far = 5.5;
    const hits = this.boatRaycaster.intersectObjects(colliders, false);
    if (hits.length > 0) {
      const cycleId = hits[0].object.userData.cycleId as number | undefined;
      if (cycleId && cycleId !== this.mountedCycleId) {
        return cycleId;
      }
    }
    return null;
  }

  private getTargetMonster(): number | null {
    const colliders = this.hostiles.getRayCastColliders();
    if (colliders.length === 0) return null;
    _rayDir.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    this.boatRaycaster.set(this.camera.position, _rayDir);
    this.boatRaycaster.near = 0.2;
    this.boatRaycaster.far = 4.6;
    const hits = this.boatRaycaster.intersectObjects(colliders, false);
    if (hits.length > 0) {
      const monsterId = hits[0].object.userData.monsterId as number | undefined;
      if (monsterId) return monsterId;
    }
    return null;
  }

  private getTargetVoxel(includeWater = false): VoxelHit | null {
    _rayDir.set(0, 0, -1).applyEuler(this.camera.rotation).normalize();
    return this.world.raycastVoxel(this.camera.position, _rayDir, 6.5, includeWater);
  }

  private isShieldBlocking(): boolean {
    return this.activeItem === ItemId.Shield && (this.rightMouseDown || this.keys.has('KeyP'));
  }

  private interact(action: 'break' | 'place' | 'pick', shiftHeld = false) {
    this.swingTimer = 1.0;

    // 0. Check if attacking a Night Monster with Left-Click
    if (action === 'break') {
      const targetMonsterId = this.getTargetMonster();
      if (targetMonsterId !== null) {
        const damage =
          this.activeItem === ItemId.Sword
            ? 3
            : this.activeItem === ItemId.Pickaxe
            ? 2
            : 1;
        audioEngine.playSwordSwing();
        audioEngine.playMonsterHit();
        const res = this.hostiles.damageMob(targetMonsterId, damage, this.px, this.pz);
        if (res) {
          this.particles.spawnBurst(res.x - 0.5, res.y + 0.6, res.z - 0.5, '#ef4444', 10);
          if (res.killed) {
            this.particles.spawnBurst(res.x - 0.5, res.y + 0.6, res.z - 0.5, '#fde047', 12);
            const loot =
              res.kind === 'zombie'
                ? ItemId.GoldBlock
                : res.kind === 'skeleton'
                ? ItemId.Glowstone
                : ItemId.Glass;
            this.drops.spawnDrop(loot, 1, res.x, res.y + 0.5, res.z);
          }
        }
        return;
      }
    }

    // 1. Check if targeting a Boat first
    const targetBoatId = this.getTargetBoat();
    if (targetBoatId !== null) {
      if (action === 'place') {
        this.mountedCycleId = null;
        this.mountedBoatId = targetBoatId;
        this.flying = false;
        this.vy = 0;
        audioEngine.playBlockPlace('wood');
        return;
      }
      if (action === 'break') {
        const boat = this.boats.removeBoat(targetBoatId);
        if (boat) {
          this.drops.spawnDrop(ItemId.OakBoat, 1, boat.x, boat.y + 0.3, boat.z);
          audioEngine.playBlockBreak('wood');
        }
        return;
      }
      if (action === 'pick') {
        this.callbacks.onPickBlock(ItemId.OakBoat);
        return;
      }
    }

    // 2. Check if targeting a Cycle
    const targetCycleId = this.getTargetCycle();
    if (targetCycleId !== null) {
      if (action === 'place') {
        this.mountedBoatId = null;
        this.mountedCycleId = targetCycleId;
        this.flying = false;
        this.vy = 0;
        audioEngine.playBlockPlace('stone');
        return;
      }
      if (action === 'break') {
        const cycle = this.cycles.removeCycle(targetCycleId);
        if (cycle) {
          this.drops.spawnDrop(ItemId.Bicycle, 1, cycle.x, cycle.y + 0.4, cycle.z);
          audioEngine.playBlockBreak('stone');
        }
        return;
      }
      if (action === 'pick') {
        this.callbacks.onPickBlock(ItemId.Bicycle);
        return;
      }
    }

    // If riding a boat or cycle and right-clicking empty space, dismount
    if ((this.mountedBoatId !== null || this.mountedCycleId !== null) && action === 'place') {
      this.dismountVehicle();
      return;
    }

    // Determine whether raycast should stop on Water surface
    const holdingWaterTool =
      action === 'place' &&
      (this.activeItem === ItemId.OakBoat || this.activeItem === ItemId.EmptyBucket);
    const hit = this.getTargetVoxel(holdingWaterTool);
    if (!hit) {
      if (action === 'break' && (this.activeItem === ItemId.Sword || this.activeItem === ItemId.Pickaxe)) {
        audioEngine.playSwordSwing();
      }
      return;
    }

    if (action === 'pick') {
      const drop = blockIdToDropItem(hit.blockId);
      if (drop !== null) {
        this.callbacks.onPickBlock(drop);
      }
      return;
    }

    if (action === 'break') {
      const def = BLOCK_DEFINITIONS[hit.blockId];
      if (!def.breakable) return;

      const brokenId = hit.blockId;
      if (this.world.setBlock(hit.x, hit.y, hit.z, BlockId.Air)) {
        const usingPickaxe = this.activeItem === ItemId.Pickaxe;
        const isStoneOrOre =
          brokenId === BlockId.Stone ||
          brokenId === BlockId.Cobblestone ||
          brokenId === BlockId.Bricks ||
          brokenId === BlockId.GoldBlock ||
          brokenId === BlockId.Glowstone;

        this.particles.spawnBurst(hit.x, hit.y, hit.z, def.particleColor, usingPickaxe ? 18 : 12);
        audioEngine.playBlockBreak(def.sound);
        if (usingPickaxe && isStoneOrOre) {
          audioEngine.playPickaxeMine();
        }

        const dropItem = blockIdToDropItem(brokenId);
        if (dropItem !== null) {
          const dropCount = usingPickaxe && isStoneOrOre && Math.random() < 0.35 ? 2 : 1;
          this.drops.spawnDrop(dropItem, dropCount, hit.x + 0.5, hit.y + 0.35, hit.z + 0.5);
        }
        if (brokenId === BlockId.Chest) {
          const contents = this.world.popChestContents(hit.x, hit.y, hit.z);
          for (const stack of contents) {
            this.drops.spawnDrop(stack.itemId, stack.count, hit.x + 0.5, hit.y + 0.45, hit.z + 0.5);
          }
        }
        this.world.flushDirtyChunksImmediate();
      }
      return;
    }

    // action === 'place'
    // Interactive Chest opening
    if (hit.blockId === BlockId.Chest && !shiftHeld) {
      audioEngine.playChestOpen();
      this.callbacks.onOpenChest(hit.x, hit.y, hit.z);
      return;
    }

    if (this.activeItem === null) return;

    // Place Oak Boat on Water
    if (this.activeItem === ItemId.OakBoat) {
      if (hit.blockId === BlockId.Water) {
        if (this.callbacks.onConsumeActiveItem(1)) {
          this.boats.spawnBoat(hit.x + 0.5, WATER_LEVEL + 0.74, hit.z + 0.5, this.yaw);
          audioEngine.playBlockPlace('wood');
        }
      } else {
        this.showNotice('Boats can only be placed on Water');
      }
      return;
    }

    // Place Cycle on solid ground
    if (this.activeItem === ItemId.Bicycle) {
      const tx = hit.x + hit.nx;
      const ty = hit.y + hit.ny;
      const tz = hit.z + hit.nz;
      const destBlock = this.world.getBlock(tx, ty, tz);
      const underBlock = this.world.getBlock(tx, ty - 1, tz);
      if (
        destBlock === BlockId.Air &&
        underBlock !== BlockId.Air &&
        BLOCK_DEFINITIONS[underBlock].solid
      ) {
        if (this.callbacks.onConsumeActiveItem(1)) {
          this.cycles.spawnCycle(tx + 0.5, ty + 0.001, tz + 0.5, this.yaw);
          audioEngine.playBlockPlace('stone');
        }
      } else {
        this.showNotice('Place Cycle on solid ground');
      }
      return;
    }

    // Scoop Water with Empty Bucket
    if (this.activeItem === ItemId.EmptyBucket) {
      if (hit.blockId === BlockId.Water) {
        if (this.world.setBlock(hit.x, hit.y, hit.z, BlockId.Air)) {
          this.callbacks.onReplaceActiveItem(ItemId.WaterBucket);
          audioEngine.playFootstep('water');
          this.world.flushDirtyChunksImmediate();
        }
      }
      return;
    }

    const tx = hit.x + hit.nx;
    const ty = hit.y + hit.ny;
    const tz = hit.z + hit.nz;
    if (ty <= 0 || ty >= WORLD_HEIGHT - 1) return;

    const existingAtTarget = this.world.getBlock(tx, ty, tz);

    // Pour Water with Water Bucket
    if (this.activeItem === ItemId.WaterBucket) {
      if (existingAtTarget === BlockId.Air) {
        if (this.world.setBlock(tx, ty, tz, BlockId.Water)) {
          this.callbacks.onReplaceActiveItem(ItemId.EmptyBucket);
          audioEngine.playFootstep('water');
          this.world.flushDirtyChunksImmediate();
        }
      }
      return;
    }

    const activeDef = ITEM_DEFINITIONS[this.activeItem];
    if (activeDef.blockId === undefined) return;

    // Water replacement rule: disable block placement inside water unless replacing it (Shift + Right-Click)
    if (existingAtTarget === BlockId.Water && !shiftHeld) {
      this.showNotice('Cannot place inside water (hold Shift + Right-Click to replace)');
      return;
    }

    // Prevent placing inside solid player AABB
    const halfW = 0.32;
    const overlapsPlayer =
      tx + 1 > this.px - halfW &&
      tx < this.px + halfW &&
      tz + 1 > this.pz - halfW &&
      tz < this.pz + halfW &&
      ty + 1 > this.py &&
      ty < this.py + 1.78;

    if (overlapsPlayer) return;

    if (this.callbacks.onConsumeActiveItem(1)) {
      if (this.world.setBlock(tx, ty, tz, activeDef.blockId)) {
        const bDef = BLOCK_DEFINITIONS[activeDef.blockId];
        audioEngine.playBlockPlace(bDef.sound);
        this.world.flushDirtyChunksImmediate();
      }
    }
  }

  private collidesAt(x: number, y: number, z: number): boolean {
    const r = 0.3;
    const h = 1.76;
    const minX = Math.floor(x - r);
    const maxX = Math.floor(x + r);
    const minY = Math.floor(y);
    const maxY = Math.floor(y + h);
    const minZ = Math.floor(z - r);
    const maxZ = Math.floor(z + r);

    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          const id = this.world.getBlock(bx, by, bz);
          if (id !== BlockId.Air && BLOCK_DEFINITIONS[id].solid) {
            return true;
          }
        }
      }
    }
    return false;
  }

  private updatePlayer(dt: number) {
    const lookSpeed = 1.8;
    if (this.keys.has('ArrowLeft')) this.yaw += lookSpeed * dt;
    if (this.keys.has('ArrowRight')) this.yaw -= lookSpeed * dt;
    if (this.keys.has('ArrowUp')) {
      this.pitch = THREE.MathUtils.clamp(this.pitch + lookSpeed * 0.7 * dt, -Math.PI * 0.48, Math.PI * 0.48);
    }
    if (this.keys.has('ArrowDown')) {
      this.pitch = THREE.MathUtils.clamp(this.pitch - lookSpeed * 0.7 * dt, -Math.PI * 0.48, Math.PI * 0.48);
    }

    // Boat steering mode
    if (this.mountedBoatId !== null) {
      const boat = this.boats.getBoatById(this.mountedBoatId);
      if (!boat) {
        this.mountedBoatId = null;
      } else {
        this.inWater = false;
        this.headInWater = false;
        this.px = boat.x;
        this.py = boat.y + 0.12;
        this.pz = boat.z;
        this.camera.position.set(boat.x, boat.y + 1.38, boat.z);
        this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

        this.heldGroup.position.set(0.46, -0.38, -0.68);
        this.heldGroup.rotation.set(0, 0, 0);
        return;
      }
    }

    // Cycle riding mode
    if (this.mountedCycleId !== null) {
      const cycle = this.cycles.getCycleById(this.mountedCycleId);
      if (!cycle) {
        this.mountedCycleId = null;
      } else {
        this.inWater = false;
        this.headInWater = false;
        this.px = cycle.x;
        this.py = cycle.y + 0.35;
        this.pz = cycle.z;
        this.camera.position.set(cycle.x, cycle.y + 1.62, cycle.z);
        this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

        this.heldGroup.position.set(0.46, -0.38, -0.68);
        this.heldGroup.rotation.set(0, 0, 0);
        return;
      }
    }

    const forwardInput = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafeInput = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const moveX = _forward.x * forwardInput + _right.x * strafeInput;
    const moveZ = _forward.z * forwardInput + _right.z * strafeInput;
    const moveLen = Math.hypot(moveX, moveZ);
    const normX = moveLen > 0 ? moveX / moveLen : 0;
    const normZ = moveLen > 0 ? moveZ / moveLen : 0;

    const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const feetBlock = this.world.getBlock(Math.floor(this.px), Math.floor(this.py + 0.15), Math.floor(this.pz));
    const headBlock = this.world.getBlock(Math.floor(this.px), Math.floor(this.py + 1.52), Math.floor(this.pz));
    this.inWater = feetBlock === BlockId.Water || headBlock === BlockId.Water;
    this.headInWater = headBlock === BlockId.Water;

    const targetSpeed = this.flying
      ? sprinting
        ? 14.5
        : 8.5
      : this.inWater
      ? 3.4
      : sprinting
      ? 7.2
      : 4.8;

    const accel = this.flying ? 12 : this.inWater ? 7 : this.onGround ? 18 : 6;
    this.vx = THREE.MathUtils.damp(this.vx, normX * targetSpeed, accel, dt);
    this.vz = THREE.MathUtils.damp(this.vz, normZ * targetSpeed, accel, dt);

    if (this.flying) {
      const vert =
        (this.keys.has('Space') ? 1 : 0) -
        (this.keys.has('KeyC') || this.keys.has('ControlLeft') ? 1 : 0);
      this.vy = THREE.MathUtils.damp(this.vy, vert * (sprinting ? 11 : 7), 10, dt);
    } else if (this.inWater) {
      // Swimming physics: reduced gravity, gentle floating buoyancy, Space swims upward
      if (this.keys.has('Space')) {
        this.vy = THREE.MathUtils.damp(this.vy, 4.4, 8, dt);
      } else if (this.keys.has('KeyC') || this.keys.has('ControlLeft')) {
        this.vy = THREE.MathUtils.damp(this.vy, -3.5, 8, dt);
      } else {
        // Gentle float toward surface if submerged, slow reduced-gravity sink otherwise
        const floatTarget = this.headInWater ? 0.85 : -0.65;
        this.vy = THREE.MathUtils.damp(this.vy, floatTarget, 4.5, dt);
      }
    } else {
      this.vy -= 24 * dt;
      if (this.vy < -32) this.vy = -32;
    }

    const nextX = this.px + this.vx * dt;
    if (!this.collidesAt(nextX, this.py, this.pz)) {
      this.px = nextX;
    } else {
      if (!this.flying && this.onGround && !this.collidesAt(nextX, this.py + 1.05, this.pz)) {
        this.px = nextX;
        this.py += 1.02;
      } else {
        this.vx = 0;
      }
    }

    const nextZ = this.pz + this.vz * dt;
    if (!this.collidesAt(this.px, this.py, nextZ)) {
      this.pz = nextZ;
    } else {
      if (!this.flying && this.onGround && !this.collidesAt(this.px, this.py + 1.05, nextZ)) {
        this.pz = nextZ;
        this.py += 1.02;
      } else {
        this.vz = 0;
      }
    }

    const nextY = this.py + this.vy * dt;
    if (!this.collidesAt(this.px, nextY, this.pz)) {
      this.py = nextY;
      this.onGround = false;
    } else {
      if (this.vy < 0) {
        this.onGround = true;
        this.py = Math.floor(this.py) + 0.001;
      }
      this.vy = 0;
    }

    if (this.py < 2) {
      this.py = 24;
      this.vy = 0;
    }

    const horizSpeed = Math.hypot(this.vx, this.vz);
    if (!this.flying && (this.onGround || this.inWater) && horizSpeed > 0.6) {
      this.walkBob += dt * horizSpeed * 1.9;
      this.strideAccum += horizSpeed * dt;
      if (this.strideAccum > 2.35) {
        this.strideAccum = 0;
        const under = this.world.getBlock(Math.floor(this.px), Math.floor(this.py - 0.2), Math.floor(this.pz));
        const mat = this.inWater ? 'water' : BLOCK_DEFINITIONS[under]?.sound ?? 'grass';
        audioEngine.playFootstep(mat);
      }
    } else {
      this.walkBob = THREE.MathUtils.damp(this.walkBob, 0, 8, dt);
    }

    const bobOffset = !this.flying && this.onGround ? Math.sin(this.walkBob) * 0.045 : 0;
    this.camera.position.set(this.px, this.py + 1.62 + bobOffset, this.pz);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    if (this.swingTimer > 0) {
      const swingSpeed = this.activeItem === ItemId.Pickaxe || this.activeItem === ItemId.Sword ? 6.8 : 5.2;
      this.swingTimer = Math.max(0, this.swingTimer - dt * swingSpeed);
    }
    const swingAngle = Math.sin(this.swingTimer * Math.PI) * 0.65;

    if (this.isShieldBlocking()) {
      // Raise Oak Shield across center-left defensive guard
      this.heldGroup.position.set(
        THREE.MathUtils.damp(this.heldGroup.position.x, 0.14, 16, dt),
        THREE.MathUtils.damp(this.heldGroup.position.y, -0.22, 16, dt),
        THREE.MathUtils.damp(this.heldGroup.position.z, -0.52, 16, dt)
      );
      this.heldGroup.rotation.set(0.08, 0.32, 0.05);
    } else {
      this.heldGroup.position.set(
        0.46 + Math.cos(this.walkBob * 0.5) * 0.014,
        -0.38 + Math.abs(Math.sin(this.walkBob)) * -0.018 - swingAngle * 0.08,
        -0.68 - swingAngle * 0.14
      );
      this.heldGroup.rotation.set(-swingAngle * 0.75, swingAngle * 0.35, 0);
    }
  }

  private updateAtmosphere(dt: number): string {
    if (this.timeMode === 'cycle') {
      this.cycleTime = (this.cycleTime + dt * 0.0065) % 1;
    }

    const angle = this.cycleTime * Math.PI * 2;
    const sunElev = Math.sin(angle);

    const orbitR = 95;
    const sx = Math.cos(angle) * orbitR;
    const sy = Math.sin(angle) * orbitR;
    this.sunDisc.position.set(this.px + sx, this.py + sy, this.pz - 25);
    this.moonDisc.position.set(this.px - sx, this.py - sy, this.pz + 25);
    this.sunDisc.visible = sunElev > -0.25;
    this.moonDisc.visible = sunElev < 0.25;
    this.starPoints.position.set(this.px, 0, this.pz);

    const lightDirY = Math.max(0.25, Math.abs(sunElev));
    this.sunLight.position.set(
      this.px + Math.cos(angle) * 40,
      this.py + lightDirY * 52,
      this.pz + 18
    );
    this.sunLight.target.position.set(this.px, this.py, this.pz);
    this.sunLight.target.updateMatrixWorld();

    if (sunElev >= 0.25) {
      const t = Math.min(1, (sunElev - 0.25) / 0.45);
      _skyColor.copy(SUNSET_SKY).lerp(DAY_SKY, t);
      _fogColor.copy(SUNSET_FOG).lerp(DAY_FOG, t);
      _sunColor.copy(SUNSET_SUN).lerp(DAY_SUN, t);
      _cloudColor.copy(SUNSET_CLOUD).lerp(DAY_CLOUD, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(1.15, 1.48, t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.55, 0.74, t);
      _hemiSky.setHex(0xaed9f5);
      _hemiGround.setHex(0x4d5d40);
      (this.starPoints.material as THREE.PointsMaterial).opacity = 0;
    } else if (sunElev >= -0.15) {
      const t = (sunElev + 0.15) / 0.4;
      _skyColor.copy(NIGHT_SKY).lerp(SUNSET_SKY, t);
      _fogColor.copy(NIGHT_FOG).lerp(SUNSET_FOG, t);
      _sunColor.copy(NIGHT_SUN).lerp(SUNSET_SUN, t);
      _cloudColor.copy(NIGHT_CLOUD).lerp(SUNSET_CLOUD, t);
      this.sunLight.intensity = THREE.MathUtils.lerp(0.32, 1.15, t);
      this.hemiLight.intensity = THREE.MathUtils.lerp(0.36, 0.55, t);
      _hemiSky.setHex(0x4d648d).lerp(new THREE.Color(0xe69f7a), t);
      _hemiGround.setHex(0x1f2836);
      (this.starPoints.material as THREE.PointsMaterial).opacity = (1 - t) * 0.85;
    } else {
      _skyColor.copy(NIGHT_SKY);
      _fogColor.copy(NIGHT_FOG);
      _sunColor.copy(NIGHT_SUN);
      _cloudColor.copy(NIGHT_CLOUD);
      this.sunLight.intensity = 0.32;
      this.hemiLight.intensity = 0.36;
      _hemiSky.setHex(0x3a4f78);
      _hemiGround.setHex(0x1b2230);
      (this.starPoints.material as THREE.PointsMaterial).opacity = 0.9;
    }

    if (this.headInWater) {
      (this.scene.background as THREE.Color).copy(UNDERWATER_FOG);
      this.fog.color.copy(UNDERWATER_FOG);
      this.fog.density = 0.085;
    } else {
      (this.scene.background as THREE.Color).copy(_skyColor);
      this.fog.color.copy(_fogColor);
      this.fog.density = 0.0155;
    }

    this.sunLight.color.copy(_sunColor);
    this.hemiLight.color.copy(_hemiSky);
    this.hemiLight.groundColor.copy(_hemiGround);
    this.clouds.update(dt, this.px, this.pz, _cloudColor);

    if (sunElev > 0.45) return 'Daylight';
    if (sunElev > -0.1) return 'Golden Hour';
    return 'Starlight';
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;

      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);

      if (this.noticeTimer > 0) {
        this.noticeTimer = Math.max(0, this.noticeTimer - dt);
        if (this.noticeTimer === 0) this.noticeText = null;
      }

      if (!this.paused) {
        this.updatePlayer(dt);
        audioEngine.tickAmbient(dt);
      } else {
        this.camera.position.set(this.px, this.py + 1.62, this.pz);
        this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      }

      const boatThrottle =
        !this.paused && this.mountedBoatId !== null
          ? (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0)
          : 0;
      const boatSteer =
        !this.paused && this.mountedBoatId !== null
          ? (this.keys.has('KeyA') ? 1 : 0) - (this.keys.has('KeyD') ? 1 : 0)
          : 0;

      const cycleThrottle =
        !this.paused && this.mountedCycleId !== null
          ? (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0)
          : 0;
      const cycleSteer =
        !this.paused && this.mountedCycleId !== null
          ? (this.keys.has('KeyA') ? 1 : 0) - (this.keys.has('KeyD') ? 1 : 0)
          : 0;

      this.boats.update(dt, this.world, this.mountedBoatId, boatThrottle, boatSteer);
      this.cycles.update(dt, this.world, this.mountedCycleId, cycleThrottle, cycleSteer);
      this.world.updateChunksAroundPlayer(this.px, this.pz, 2);
      this.mobs.update(dt, this.world);
      this.particles.update(dt);
      this.drops.update(dt, this.world, this.px, this.py, this.pz, (itemId, count) => {
        const picked = this.callbacks.onPickupItem(itemId, count);
        if (picked) audioEngine.playPickup();
        return picked;
      });

      const timeLabel = this.updateAtmosphere(dt);
      const isNight = timeLabel === 'Starlight';

      if (isNight !== this.prevIsNight) {
        this.prevIsNight = isNight;
        if (isNight) {
          this.showNotice('Nightfall · Night monsters prowl in the dark');
        } else {
          this.showNotice('Dawn breaks · Night monsters fade with the sun');
        }
      }

      if (this.hurtTimer > 0) {
        this.hurtTimer = Math.max(0, this.hurtTimer - dt);
      } else if (!this.paused && this.health < this.maxHealth) {
        this.regenAccum += dt;
        if (this.regenAccum >= (isNight ? 4.5 : 2.5)) {
          this.regenAccum = 0;
          this.health = Math.min(this.maxHealth, this.health + 1);
        }
      }

      if (!this.paused) {
        this.hostiles.update(
          dt,
          this.world,
          this.px,
          this.py,
          this.pz,
          isNight,
          (mob) => {
            const dx = mob.x - this.px;
            const dz = mob.z - this.pz;
            const len = Math.max(0.1, Math.hypot(dx, dz));
            const knockX = dx / len;
            const knockZ = dz / len;

            if (this.isShieldBlocking()) {
              audioEngine.playShieldBlock();
              this.particles.spawnBurst(mob.x - 0.5, mob.y + 0.8, mob.z - 0.5, '#cbd5e1', 8);
              this.showNotice(`Blocked ${mob.name} with Oak Shield`);
              return { blocked: true, knockX, knockZ };
            }

            const rawDmg = mob.kind === 'zombie' ? 3 : 2;
            const finalDmg = this.activeItem === ItemId.Shield ? Math.max(1, Math.floor(rawDmg / 2)) : rawDmg;
            this.health = Math.max(0, this.health - finalDmg);
            this.hurtTimer = 0.45;
            this.regenAccum = 0;
            audioEngine.playPlayerHurt();

            // Mild player knockback when not mounted
            if (this.mountedBoatId === null && this.mountedCycleId === null && !this.flying) {
              this.vx -= knockX * 5.2;
              this.vz -= knockZ * 5.2;
              this.vy = Math.max(this.vy, 3.2);
            }

            if (this.health <= 0) {
              this.resetToSpawn();
              this.showNotice('Defeated by night monsters — returned safely to spawn');
            }
            return { blocked: false, knockX, knockZ };
          },
          (mx, my, mz) => {
            this.particles.spawnBurst(mx - 0.5, my, mz - 0.5, '#9ca3af', 8);
          }
        );
      }

      // Highlight box & target label
      let targetLabel: string | null = null;
      if (!this.paused) {
        const monsterHit = this.getTargetMonster();
        const boatHit = monsterHit === null ? this.getTargetBoat() : null;
        const cycleHit = monsterHit === null && boatHit === null ? this.getTargetCycle() : null;

        if (monsterHit !== null) {
          const mob = this.hostiles.getMobById(monsterHit);
          this.highlightBox.visible = false;
          if (mob) {
            targetLabel = `${mob.name} (${mob.hp}/${mob.maxHp} HP) · Left-Click Attack`;
          }
        } else if (boatHit !== null) {
          this.highlightBox.visible = false;
          targetLabel = 'Oak Boat · Right-Click to Ride';
        } else if (cycleHit !== null) {
          this.highlightBox.visible = false;
          targetLabel = 'Cycle · Right-Click to Ride';
        } else {
          const hitWaterTool =
            this.activeItem === ItemId.OakBoat || this.activeItem === ItemId.EmptyBucket;
          const hit = this.getTargetVoxel(hitWaterTool);
          if (hit) {
            this.highlightBox.visible = true;
            this.highlightBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
            if (hit.blockId === BlockId.Chest) {
              targetLabel = 'Storage Chest · Right-Click to Open';
            } else {
              targetLabel = BLOCK_DEFINITIONS[hit.blockId].name;
            }
          } else {
            this.highlightBox.visible = false;
          }
        }
      } else {
        this.highlightBox.visible = false;
      }

      this.renderer.render(this.scene, this.camera);

      this.fpsAccum += rawDt;
      this.fpsFrames++;
      this.hudTimer += rawDt;
      if (this.hudTimer >= 0.12) {
        this.currentFps = Math.round(this.fpsFrames / Math.max(0.001, this.fpsAccum));
        this.fpsAccum = 0;
        this.fpsFrames = 0;
        this.hudTimer = 0;
        this.callbacks.onHudUpdate({
          x: Math.floor(this.px),
          y: Math.floor(this.py),
          z: Math.floor(this.pz),
          flying: this.flying,
          inWater: this.inWater,
          headInWater: this.headInWater,
          ridingBoat: this.mountedBoatId !== null,
          ridingCycle: this.mountedCycleId !== null,
          health: this.health,
          maxHealth: this.maxHealth,
          shieldBlocking: this.isShieldBlocking(),
          hurtFlash: this.hurtTimer > 0.15,
          isNight,
          monsterCount: this.hostiles.getRayCastColliders().length,
          pointerLocked: this.pointerLocked,
          targetLabel,
          noticeText: this.noticeText,
          timeLabel,
          fps: this.currentFps,
        });
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    this.renderer.domElement.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);

    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock();
    }

    this.world.dispose();
    this.mobs.dispose();
    this.hostiles.dispose();
    this.boats.dispose();
    this.cycles.dispose();
    this.drops.dispose();
    this.clouds.dispose();
    this.particles.dispose();

    this.highlightBox.geometry.dispose();
    (this.highlightBox.material as THREE.Material).dispose();
    this.heldBlockMesh.geometry.dispose();
    (this.heldBlockMesh.material as THREE.Material).dispose();
    this.heldToolGeos.forEach((g) => g.dispose());
    this.heldToolMats.forEach((m) => m.dispose());
    this.sunDisc.geometry.dispose();
    (this.sunDisc.material as THREE.Material).dispose();
    this.moonDisc.geometry.dispose();
    (this.moonDisc.material as THREE.Material).dispose();
    this.starPoints.geometry.dispose();
    (this.starPoints.material as THREE.Material).dispose();

    this.opaqueMat.dispose();
    this.cutoutMat.dispose();
    this.translucentMat.dispose();
    this.atlas.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
