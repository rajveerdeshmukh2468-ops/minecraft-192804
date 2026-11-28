import * as THREE from 'three';
import { BLOCK_DEFINITIONS, BlockId } from './blocks';
import { ITEM_DEFINITIONS, ItemId } from './items';
import { getTileUV } from './textures';
import { VoxelWorld, WATER_LEVEL } from './world';

type MobKind = 'sheep' | 'pig';

interface PassiveMob {
  kind: MobKind;
  group: THREE.Group;
  head: THREE.Group;
  legs: THREE.Mesh[];
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  targetYaw: number;
  walkPhase: number;
  stateTimer: number;
  moving: boolean;
  onGround: boolean;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class PassiveMobManager {
  private mobs: PassiveMob[] = [];
  private scene: THREE.Scene;
  private sharedGeometries: THREE.BufferGeometry[] = [];
  private sharedMaterials: THREE.Material[] = [];

  constructor(scene: THREE.Scene, world: VoxelWorld, originX: number, originZ: number) {
    this.scene = scene;
    this.spawnInitialMobs(world, originX, originZ);
  }

  private createSheepMesh(): { group: THREE.Group; head: THREE.Group; legs: THREE.Mesh[] } {
    const group = new THREE.Group();

    const woolMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.94, metalness: 0.0 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe6c7a8, roughness: 0.72, metalness: 0.0 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x3b3632, roughness: 0.6, metalness: 0.0 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.3, metalness: 0.0 });
    this.sharedMaterials.push(woolMat, skinMat, hoofMat, eyeMat);

    const bodyGeo = new THREE.BoxGeometry(0.68, 0.56, 0.92);
    const fleeceGeo = new THREE.BoxGeometry(0.74, 0.44, 0.78);
    const legGeo = new THREE.BoxGeometry(0.16, 0.38, 0.16);
    const hoofGeo = new THREE.BoxGeometry(0.165, 0.09, 0.165);
    const headGeo = new THREE.BoxGeometry(0.42, 0.4, 0.44);
    const snoutGeo = new THREE.BoxGeometry(0.28, 0.2, 0.14);
    const eyeGeo = new THREE.BoxGeometry(0.06, 0.06, 0.04);
    this.sharedGeometries.push(bodyGeo, fleeceGeo, legGeo, hoofGeo, headGeo, snoutGeo, eyeGeo);

    const legOffsets: Array<[number, number]> = [
      [-0.2, 0.28],
      [0.2, 0.28],
      [-0.2, -0.28],
      [0.2, -0.28],
    ];
    const legs: THREE.Mesh[] = [];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, skinMat);
      leg.position.set(lx, 0.19, lz);
      leg.castShadow = true;
      leg.receiveShadow = true;
      const hoof = new THREE.Mesh(hoofGeo, hoofMat);
      hoof.position.set(0, -0.15, 0);
      leg.add(hoof);
      group.add(leg);
      legs.push(leg);
    }

    const body = new THREE.Mesh(bodyGeo, woolMat);
    body.position.set(0, 0.64, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const fleece = new THREE.Mesh(fleeceGeo, woolMat);
    fleece.position.set(0, 0.68, 0);
    group.add(fleece);

    const head = new THREE.Group();
    head.position.set(0, 0.78, 0.52);

    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    const crownWool = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.34), woolMat);
    crownWool.position.set(0, 0.18, -0.02);
    this.sharedGeometries.push(crownWool.geometry);
    head.add(crownWool);

    const snout = new THREE.Mesh(snoutGeo, skinMat);
    snout.position.set(0, -0.06, 0.22);
    head.add(snout);

    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.14, 0.05, 0.22);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.14, 0.05, 0.22);
    head.add(eyeL, eyeR);

    group.add(head);
    return { group, head, legs };
  }

  private createPigMesh(): { group: THREE.Group; head: THREE.Group; legs: THREE.Mesh[] } {
    const group = new THREE.Group();

    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf19cab, roughness: 0.78, metalness: 0.0 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xe47a8e, roughness: 0.62, metalness: 0.0 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.3, metalness: 0.0 });
    this.sharedMaterials.push(pinkMat, snoutMat, eyeMat);

    const bodyGeo = new THREE.BoxGeometry(0.6, 0.48, 0.86);
    const legGeo = new THREE.BoxGeometry(0.16, 0.3, 0.16);
    const headGeo = new THREE.BoxGeometry(0.42, 0.4, 0.4);
    const snoutGeo = new THREE.BoxGeometry(0.24, 0.16, 0.12);
    const eyeGeo = new THREE.BoxGeometry(0.06, 0.06, 0.04);
    this.sharedGeometries.push(bodyGeo, legGeo, headGeo, snoutGeo, eyeGeo);

    const legOffsets: Array<[number, number]> = [
      [-0.18, 0.26],
      [0.18, 0.26],
      [-0.18, -0.26],
      [0.18, -0.26],
    ];
    const legs: THREE.Mesh[] = [];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, pinkMat);
      leg.position.set(lx, 0.15, lz);
      leg.castShadow = true;
      group.add(leg);
      legs.push(leg);
    }

    const body = new THREE.Mesh(bodyGeo, pinkMat);
    body.position.set(0, 0.52, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const head = new THREE.Group();
    head.position.set(0, 0.6, 0.48);

    const headMesh = new THREE.Mesh(headGeo, pinkMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    const snout = new THREE.Mesh(snoutGeo, snoutMat);
    snout.position.set(0, -0.05, 0.22);
    head.add(snout);

    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.14, 0.06, 0.2);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.14, 0.06, 0.2);
    head.add(eyeL, eyeR);

    group.add(head);
    return { group, head, legs };
  }

  private spawnInitialMobs(world: VoxelWorld, originX: number, originZ: number) {
    const spots: Array<[number, number, MobKind]> = [
      [originX - 5, originZ + 6, 'sheep'],
      [originX + 12, originZ - 4, 'sheep'],
      [originX + 15, originZ + 11, 'sheep'],
      [originX - 16, originZ + 4, 'pig'],
      [originX + 4, originZ - 15, 'sheep'],
      [originX + 19, originZ - 11, 'pig'],
      [originX - 4, originZ + 18, 'sheep'],
    ];

    for (const [sx, sz, kind] of spots) {
      const sy = world.getSurfaceHeightAt(Math.floor(sx), Math.floor(sz));
      if (sy <= WATER_LEVEL) continue;
      const meshBundle = kind === 'sheep' ? this.createSheepMesh() : this.createPigMesh();
      const yaw = Math.random() * Math.PI * 2;
      meshBundle.group.position.set(sx + 0.5, sy + 1, sz + 0.5);
      meshBundle.group.rotation.y = yaw;
      this.scene.add(meshBundle.group);

      this.mobs.push({
        kind,
        ...meshBundle,
        x: sx + 0.5,
        y: sy + 1,
        z: sz + 0.5,
        vy: 0,
        yaw,
        targetYaw: yaw,
        walkPhase: Math.random() * Math.PI * 2,
        stateTimer: 1 + Math.random() * 4,
        moving: Math.random() > 0.4,
        onGround: true,
      });
    }
  }

  public update(dt: number, world: VoxelWorld) {
    const clampedDt = Math.min(dt, 0.05);

    for (const mob of this.mobs) {
      mob.stateTimer -= clampedDt;
      if (mob.stateTimer <= 0) {
        mob.moving = !mob.moving;
        mob.stateTimer = mob.moving ? 2.5 + Math.random() * 3.5 : 1.5 + Math.random() * 3;
        if (mob.moving) {
          mob.targetYaw = mob.yaw + (Math.random() - 0.5) * 2.2;
        }
      }

      const yawDiff = Math.atan2(Math.sin(mob.targetYaw - mob.yaw), Math.cos(mob.targetYaw - mob.yaw));
      mob.yaw += yawDiff * Math.min(1, clampedDt * 4.5);

      if (mob.moving) {
        const speed = mob.kind === 'sheep' ? 1.25 : 1.45;
        const dx = Math.sin(mob.yaw) * speed * clampedDt;
        const dz = Math.cos(mob.yaw) * speed * clampedDt;

        const nextX = mob.x + dx;
        const nextZ = mob.z + dz;
        const bx = Math.floor(nextX);
        const bz = Math.floor(nextZ);
        const curY = Math.floor(mob.y);

        const frontFeet = world.getBlock(bx, curY, bz);
        const frontHead = world.getBlock(bx, curY + 1, bz);
        const frontBelow = world.getBlock(bx, curY - 1, bz);

        if (frontFeet === BlockId.Water || frontBelow === BlockId.Water) {
          mob.targetYaw += Math.PI * 0.75;
        } else if (
          (frontFeet === BlockId.Air || !BLOCK_DEFINITIONS[frontFeet].solid) &&
          (frontHead === BlockId.Air || !BLOCK_DEFINITIONS[frontHead].solid)
        ) {
          mob.x = nextX;
          mob.z = nextZ;
        } else if (
          frontFeet !== BlockId.Air &&
          BLOCK_DEFINITIONS[frontFeet].solid &&
          frontHead === BlockId.Air &&
          world.getBlock(bx, curY + 2, bz) === BlockId.Air
        ) {
          if (mob.onGround) {
            mob.vy = 5.4;
            mob.onGround = false;
          }
          mob.x = nextX;
          mob.z = nextZ;
        } else {
          mob.targetYaw += Math.PI * 0.65;
        }

        mob.walkPhase += clampedDt * 8;
      } else {
        mob.walkPhase += clampedDt * 1.5;
      }

      mob.vy -= 18 * clampedDt;
      const nextY = mob.y + mob.vy * clampedDt;
      const underBlock = world.getBlock(Math.floor(mob.x), Math.floor(nextY - 0.02), Math.floor(mob.z));
      if (mob.vy <= 0 && underBlock !== BlockId.Air && BLOCK_DEFINITIONS[underBlock].solid) {
        mob.y = Math.floor(nextY - 0.02) + 1;
        mob.vy = 0;
        mob.onGround = true;
      } else {
        mob.y = nextY;
        mob.onGround = false;
      }

      mob.group.position.set(mob.x, mob.y, mob.z);
      mob.group.rotation.y = mob.yaw;

      const swing = mob.moving ? Math.sin(mob.walkPhase) * 0.45 : 0;
      mob.legs[0].rotation.x = swing;
      mob.legs[1].rotation.x = -swing;
      mob.legs[2].rotation.x = -swing;
      mob.legs[3].rotation.x = swing;

      mob.head.rotation.x = mob.moving
        ? Math.sin(mob.walkPhase * 0.5) * 0.08
        : Math.sin(mob.walkPhase) * 0.14 + 0.15;
    }
  }

  public dispose() {
    for (const m of this.mobs) {
      this.scene.remove(m.group);
    }
    this.mobs = [];
    this.sharedGeometries.forEach((g) => g.dispose());
    this.sharedMaterials.forEach((m) => m.dispose());
  }
}

export interface BoatEntity {
  id: number;
  group: THREE.Group;
  collider: THREE.Mesh;
  oarLeft: THREE.Group;
  oarRight: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  rowPhase: number;
  bobPhase: number;
}

export class BoatManager {
  private boats: BoatEntity[] = [];
  private nextId = 1;
  private scene: THREE.Scene;
  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];
  private hullMat: THREE.MeshStandardMaterial;
  private trimMat: THREE.MeshStandardMaterial;
  private oarMat: THREE.MeshStandardMaterial;
  private colliderMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.hullMat = new THREE.MeshStandardMaterial({ color: 0x9b6d3f, roughness: 0.78, metalness: 0.0 });
    this.trimMat = new THREE.MeshStandardMaterial({ color: 0x6b4827, roughness: 0.85, metalness: 0.0 });
    this.oarMat = new THREE.MeshStandardMaterial({ color: 0xc49862, roughness: 0.65, metalness: 0.0 });
    this.colliderMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedMats.push(this.hullMat, this.trimMat, this.oarMat, this.colliderMat);
  }

  public spawnBoat(x: number, y: number, z: number, yaw = 0): BoatEntity {
    const id = this.nextId++;
    const group = new THREE.Group();

    const floorGeo = new THREE.BoxGeometry(1.16, 0.12, 1.84);
    const sideGeo = new THREE.BoxGeometry(0.14, 0.34, 1.84);
    const endGeo = new THREE.BoxGeometry(1.16, 0.34, 0.16);
    const benchGeo = new THREE.BoxGeometry(0.9, 0.08, 0.28);
    const oarShaftGeo = new THREE.BoxGeometry(0.07, 0.07, 0.92);
    const oarBladeGeo = new THREE.BoxGeometry(0.16, 0.04, 0.36);
    const colliderGeo = new THREE.BoxGeometry(1.4, 0.65, 2.0);
    this.sharedGeos.push(floorGeo, sideGeo, endGeo, benchGeo, oarShaftGeo, oarBladeGeo, colliderGeo);

    // Bottom hull
    const floor = new THREE.Mesh(floorGeo, this.hullMat);
    floor.position.set(0, 0.06, 0);
    floor.castShadow = true;
    floor.receiveShadow = true;
    group.add(floor);

    // Side gunwales
    const leftSide = new THREE.Mesh(sideGeo, this.trimMat);
    leftSide.position.set(-0.51, 0.25, 0);
    leftSide.castShadow = true;
    const rightSide = new THREE.Mesh(sideGeo, this.trimMat);
    rightSide.position.set(0.51, 0.25, 0);
    rightSide.castShadow = true;
    group.add(leftSide, rightSide);

    // Bow & stern
    const bow = new THREE.Mesh(endGeo, this.trimMat);
    bow.position.set(0, 0.25, -0.84);
    bow.castShadow = true;
    const stern = new THREE.Mesh(endGeo, this.trimMat);
    stern.position.set(0, 0.25, 0.84);
    stern.castShadow = true;
    group.add(bow, stern);

    // Benches
    const seatFront = new THREE.Mesh(benchGeo, this.hullMat);
    seatFront.position.set(0, 0.24, -0.35);
    const seatBack = new THREE.Mesh(benchGeo, this.hullMat);
    seatBack.position.set(0, 0.24, 0.35);
    group.add(seatFront, seatBack);

    // Articulated Oars
    const makeOar = (side: -1 | 1) => {
      const oarGroup = new THREE.Group();
      oarGroup.position.set(side * 0.58, 0.42, -0.05);
      const shaft = new THREE.Mesh(oarShaftGeo, this.oarMat);
      shaft.rotation.y = side * 0.65;
      shaft.rotation.x = 0.28;
      shaft.position.set(side * 0.24, -0.06, 0.14);
      const blade = new THREE.Mesh(oarBladeGeo, this.oarMat);
      blade.position.set(0, 0, 0.45);
      shaft.add(blade);
      oarGroup.add(shaft);
      group.add(oarGroup);
      return oarGroup;
    };

    const oarLeft = makeOar(-1);
    const oarRight = makeOar(1);

    // Invisible raycast proxy collider
    const collider = new THREE.Mesh(colliderGeo, this.colliderMat);
    collider.position.set(0, 0.32, 0);
    collider.userData.boatId = id;
    group.add(collider);

    group.position.set(x, y, z);
    group.rotation.y = yaw;
    this.scene.add(group);

    const boat: BoatEntity = {
      id,
      group,
      collider,
      oarLeft,
      oarRight,
      x,
      y,
      z,
      vx: 0,
      vz: 0,
      yaw,
      rowPhase: 0,
      bobPhase: Math.random() * Math.PI * 2,
    };
    this.boats.push(boat);
    return boat;
  }

  public getBoatById(id: number): BoatEntity | undefined {
    return this.boats.find((b) => b.id === id);
  }

  public removeBoat(id: number): BoatEntity | undefined {
    const idx = this.boats.findIndex((b) => b.id === id);
    if (idx === -1) return undefined;
    const [boat] = this.boats.splice(idx, 1);
    this.scene.remove(boat.group);
    return boat;
  }

  public getRayCastColliders(): THREE.Object3D[] {
    return this.boats.map((b) => b.collider);
  }

  private isWaterOrAirForBoat(world: VoxelWorld, x: number, y: number, z: number): boolean {
    const r = 0.65;
    const minX = Math.floor(x - r);
    const maxX = Math.floor(x + r);
    const minZ = Math.floor(z - r);
    const maxZ = Math.floor(z + r);
    const checkY = Math.floor(y + 0.15);

    for (let bx = minX; bx <= maxX; bx++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        const block = world.getBlock(bx, checkY, bz);
        if (block !== BlockId.Air && BLOCK_DEFINITIONS[block].solid) {
          return false;
        }
      }
    }
    return true;
  }

  public update(
    dt: number,
    world: VoxelWorld,
    mountedBoatId: number | null,
    throttle: number,
    steer: number
  ) {
    for (const boat of this.boats) {
      boat.bobPhase += dt * 2.1;

      const isMounted = boat.id === mountedBoatId;
      const inWater =
        world.getBlock(Math.floor(boat.x), WATER_LEVEL, Math.floor(boat.z)) === BlockId.Water ||
        world.getBlock(Math.floor(boat.x), WATER_LEVEL - 1, Math.floor(boat.z)) === BlockId.Water;

      if (isMounted) {
        // Steer left/right
        const steerSpeed = inWater ? 1.85 : 0.6;
        boat.yaw += steer * steerSpeed * dt;

        // Forward/backward thrust along boat heading (-Z in local space)
        const thrust = inWater ? 14.5 : 3.2;
        const fx = -Math.sin(boat.yaw);
        const fz = -Math.cos(boat.yaw);
        boat.vx += fx * throttle * thrust * dt;
        boat.vz += fz * throttle * thrust * dt;
      }

      // Water drag
      const drag = inWater ? 2.6 : 6.0;
      boat.vx = THREE.MathUtils.damp(boat.vx, 0, drag, dt);
      boat.vz = THREE.MathUtils.damp(boat.vz, 0, drag, dt);

      // Axis-separated shore collision
      const nextX = boat.x + boat.vx * dt;
      if (this.isWaterOrAirForBoat(world, nextX, boat.y, boat.z)) {
        boat.x = nextX;
      } else {
        boat.vx = 0;
      }

      const nextZ = boat.z + boat.vz * dt;
      if (this.isWaterOrAirForBoat(world, boat.x, boat.y, nextZ)) {
        boat.z = nextZ;
      } else {
        boat.vz = 0;
      }

      // Float height on water surface
      const targetY = inWater ? WATER_LEVEL + 0.74 : boat.y;
      boat.y = THREE.MathUtils.damp(boat.y, targetY, 8, dt);

      const speed = Math.hypot(boat.vx, boat.vz);
      const bobY = inWater ? Math.sin(boat.bobPhase) * 0.035 : 0;
      const roll = isMounted ? -steer * Math.min(0.12, speed * 0.02) : Math.sin(boat.bobPhase * 0.7) * 0.02;

      boat.group.position.set(boat.x, boat.y + bobY, boat.z);
      boat.group.rotation.set(0, boat.yaw, roll);

      // Oar rowing animation
      if (isMounted && (Math.abs(throttle) > 0.1 || Math.abs(steer) > 0.1)) {
        boat.rowPhase += dt * 7.5;
        boat.oarLeft.rotation.y = Math.sin(boat.rowPhase) * 0.42;
        boat.oarRight.rotation.y = -Math.sin(boat.rowPhase) * 0.42;
      } else {
        boat.oarLeft.rotation.y = THREE.MathUtils.damp(boat.oarLeft.rotation.y, 0, 6, dt);
        boat.oarRight.rotation.y = THREE.MathUtils.damp(boat.oarRight.rotation.y, 0, 6, dt);
      }
    }
  }

  public dispose() {
    for (const b of this.boats) {
      this.scene.remove(b.group);
    }
    this.boats = [];
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}

export interface CycleEntity {
  id: number;
  group: THREE.Group;
  collider: THREE.Mesh;
  frontFork: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  wheelAngle: number;
  onGround: boolean;
}

export class CycleManager {
  private cycles: CycleEntity[] = [];
  private nextId = 1;
  private scene: THREE.Scene;
  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];
  private frameMat: THREE.MeshStandardMaterial;
  private tireMat: THREE.MeshStandardMaterial;
  private rimMat: THREE.MeshStandardMaterial;
  private saddleMat: THREE.MeshStandardMaterial;
  private colliderMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.frameMat = new THREE.MeshStandardMaterial({ color: 0x2ea88d, roughness: 0.4, metalness: 0.35 });
    this.tireMat = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.9, metalness: 0.05 });
    this.rimMat = new THREE.MeshStandardMaterial({ color: 0xd0d6de, roughness: 0.3, metalness: 0.75 });
    this.saddleMat = new THREE.MeshStandardMaterial({ color: 0x6b4528, roughness: 0.75, metalness: 0.0 });
    this.colliderMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedMats.push(this.frameMat, this.tireMat, this.rimMat, this.saddleMat, this.colliderMat);
  }

  private buildWheel(): THREE.Group {
    const wheel = new THREE.Group();
    const tireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.1, 12);
    tireGeo.rotateZ(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.11, 10);
    rimGeo.rotateZ(Math.PI / 2);
    const spokeGeo = new THREE.BoxGeometry(0.12, 0.44, 0.04);
    this.sharedGeos.push(tireGeo, rimGeo, spokeGeo);

    const tire = new THREE.Mesh(tireGeo, this.tireMat);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, this.rimMat);
    const spokeA = new THREE.Mesh(spokeGeo, this.rimMat);
    const spokeB = new THREE.Mesh(spokeGeo, this.rimMat);
    spokeB.rotation.x = Math.PI / 2;

    wheel.add(tire, rim, spokeA, spokeB);
    return wheel;
  }

  public spawnCycle(x: number, y: number, z: number, yaw = 0): CycleEntity {
    const id = this.nextId++;
    const group = new THREE.Group();

    const rearWheel = this.buildWheel();
    rearWheel.position.set(0, 0.32, 0.52);
    group.add(rearWheel);

    const frontFork = new THREE.Group();
    frontFork.position.set(0, 0.32, -0.52);

    const frontWheel = this.buildWheel();
    frontFork.add(frontWheel);

    const forkTubeGeo = new THREE.BoxGeometry(0.08, 0.64, 0.08);
    const barGeo = new THREE.BoxGeometry(0.68, 0.06, 0.07);
    const gripGeo = new THREE.BoxGeometry(0.16, 0.075, 0.085);
    this.sharedGeos.push(forkTubeGeo, barGeo, gripGeo);

    const forkTube = new THREE.Mesh(forkTubeGeo, this.frameMat);
    forkTube.position.set(0, 0.32, 0.05);
    forkTube.rotation.x = -0.18;
    forkTube.castShadow = true;
    frontFork.add(forkTube);

    const handlebar = new THREE.Mesh(barGeo, this.rimMat);
    handlebar.position.set(0, 0.65, 0.11);
    const gripL = new THREE.Mesh(gripGeo, this.tireMat);
    gripL.position.set(-0.3, 0.65, 0.11);
    const gripR = new THREE.Mesh(gripGeo, this.tireMat);
    gripR.position.set(0.3, 0.65, 0.11);
    frontFork.add(handlebar, gripL, gripR);

    group.add(frontFork);

    // Diamond frame tubes
    const topTubeGeo = new THREE.BoxGeometry(0.07, 0.07, 0.72);
    const downTubeGeo = new THREE.BoxGeometry(0.07, 0.07, 0.78);
    const seatTubeGeo = new THREE.BoxGeometry(0.07, 0.54, 0.07);
    const stayGeo = new THREE.BoxGeometry(0.05, 0.05, 0.52);
    const saddleGeo = new THREE.BoxGeometry(0.22, 0.08, 0.32);
    const pedalGeo = new THREE.BoxGeometry(0.28, 0.09, 0.12);
    const colliderGeo = new THREE.BoxGeometry(0.85, 1.05, 1.75);
    this.sharedGeos.push(topTubeGeo, downTubeGeo, seatTubeGeo, stayGeo, saddleGeo, pedalGeo, colliderGeo);

    const topTube = new THREE.Mesh(topTubeGeo, this.frameMat);
    topTube.position.set(0, 0.74, -0.06);
    topTube.rotation.x = -0.12;
    topTube.castShadow = true;

    const downTube = new THREE.Mesh(downTubeGeo, this.frameMat);
    downTube.position.set(0, 0.52, -0.14);
    downTube.rotation.x = 0.56;
    downTube.castShadow = true;

    const seatTube = new THREE.Mesh(seatTubeGeo, this.frameMat);
    seatTube.position.set(0, 0.58, 0.2);
    seatTube.rotation.x = 0.22;
    seatTube.castShadow = true;

    const stay = new THREE.Mesh(stayGeo, this.frameMat);
    stay.position.set(0, 0.36, 0.36);

    const saddle = new THREE.Mesh(saddleGeo, this.saddleMat);
    saddle.position.set(0, 0.87, 0.26);
    saddle.castShadow = true;

    const pedal = new THREE.Mesh(pedalGeo, this.rimMat);
    pedal.position.set(0, 0.33, 0.14);

    const collider = new THREE.Mesh(colliderGeo, this.colliderMat);
    collider.position.set(0, 0.52, 0);
    collider.userData.cycleId = id;

    group.add(topTube, downTube, seatTube, stay, saddle, pedal, collider);
    group.position.set(x, y, z);
    group.rotation.y = yaw;
    this.scene.add(group);

    const cycle: CycleEntity = {
      id,
      group,
      collider,
      frontFork,
      frontWheel,
      rearWheel,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      wheelAngle: 0,
      onGround: true,
    };
    this.cycles.push(cycle);
    return cycle;
  }

  public getCycleById(id: number): CycleEntity | undefined {
    return this.cycles.find((c) => c.id === id);
  }

  public removeCycle(id: number): CycleEntity | undefined {
    const idx = this.cycles.findIndex((c) => c.id === id);
    if (idx === -1) return undefined;
    const [cycle] = this.cycles.splice(idx, 1);
    this.scene.remove(cycle.group);
    return cycle;
  }

  public getRayCastColliders(): THREE.Object3D[] {
    return this.cycles.map((c) => c.collider);
  }

  private collidesAt(world: VoxelWorld, x: number, y: number, z: number): boolean {
    const r = 0.36;
    const minX = Math.floor(x - r);
    const maxX = Math.floor(x + r);
    const minY = Math.floor(y);
    const maxY = Math.floor(y + 1.2);
    const minZ = Math.floor(z - r);
    const maxZ = Math.floor(z + r);

    for (let bx = minX; bx <= maxX; bx++) {
      for (let by = minY; by <= maxY; by++) {
        for (let bz = minZ; bz <= maxZ; bz++) {
          const id = world.getBlock(bx, by, bz);
          if (id !== BlockId.Air && BLOCK_DEFINITIONS[id].solid) {
            return true;
          }
        }
      }
    }
    return false;
  }

  public update(
    dt: number,
    world: VoxelWorld,
    mountedCycleId: number | null,
    throttle: number,
    steer: number
  ) {
    for (const cycle of this.cycles) {
      const isMounted = cycle.id === mountedCycleId;

      if (isMounted) {
        cycle.yaw += steer * 2.35 * dt;
        const fx = -Math.sin(cycle.yaw);
        const fz = -Math.cos(cycle.yaw);
        const targetSpeed = throttle > 0 ? 10.6 : throttle < 0 ? -4.5 : 0;
        const speed = Math.hypot(cycle.vx, cycle.vz);
        if (Math.abs(throttle) > 0.05) {
          cycle.vx = THREE.MathUtils.damp(cycle.vx, fx * targetSpeed, 6.5, dt);
          cycle.vz = THREE.MathUtils.damp(cycle.vz, fz * targetSpeed, 6.5, dt);
        } else {
          cycle.vx = THREE.MathUtils.damp(cycle.vx, 0, 4.2, dt);
          cycle.vz = THREE.MathUtils.damp(cycle.vz, 0, 4.2, dt);
        }

        // Smooth wheel spin & fork turn
        const signedSpeed = cycle.vx * fx + cycle.vz * fz;
        cycle.wheelAngle -= (signedSpeed * dt) / 0.32;
        cycle.frontFork.rotation.y = THREE.MathUtils.damp(cycle.frontFork.rotation.y, steer * 0.42, 10, dt);
        cycle.group.rotation.z = THREE.MathUtils.damp(
          cycle.group.rotation.z,
          -steer * Math.min(0.18, speed * 0.02),
          8,
          dt
        );
      } else {
        cycle.vx = THREE.MathUtils.damp(cycle.vx, 0, 6, dt);
        cycle.vz = THREE.MathUtils.damp(cycle.vz, 0, 6, dt);
        cycle.frontFork.rotation.y = THREE.MathUtils.damp(cycle.frontFork.rotation.y, 0.25, 6, dt);
        cycle.group.rotation.z = THREE.MathUtils.damp(cycle.group.rotation.z, 0.08, 6, dt); // subtle parked kickstand lean
      }

      // Gravity
      cycle.vy -= 22 * dt;
      if (cycle.vy < -28) cycle.vy = -28;

      // X movement + 1-block slope climb
      const nextX = cycle.x + cycle.vx * dt;
      if (!this.collidesAt(world, nextX, cycle.y, cycle.z)) {
        cycle.x = nextX;
      } else if (cycle.onGround && !this.collidesAt(world, nextX, cycle.y + 1.05, cycle.z)) {
        cycle.x = nextX;
        cycle.y += 1.02;
      } else {
        cycle.vx = 0;
      }

      // Z movement + 1-block slope climb
      const nextZ = cycle.z + cycle.vz * dt;
      if (!this.collidesAt(world, cycle.x, cycle.y, nextZ)) {
        cycle.z = nextZ;
      } else if (cycle.onGround && !this.collidesAt(world, cycle.x, cycle.y + 1.05, nextZ)) {
        cycle.z = nextZ;
        cycle.y += 1.02;
      } else {
        cycle.vz = 0;
      }

      // Y movement
      const nextY = cycle.y + cycle.vy * dt;
      if (!this.collidesAt(world, cycle.x, nextY, cycle.z)) {
        cycle.y = nextY;
        cycle.onGround = false;
      } else {
        if (cycle.vy < 0) {
          cycle.onGround = true;
          cycle.y = Math.floor(cycle.y) + 0.001;
        }
        cycle.vy = 0;
      }

      cycle.frontWheel.rotation.x = cycle.wheelAngle;
      cycle.rearWheel.rotation.x = cycle.wheelAngle;
      cycle.group.position.set(cycle.x, cycle.y, cycle.z);
      cycle.group.rotation.y = cycle.yaw;
    }
  }

  public dispose() {
    for (const c of this.cycles) {
      this.scene.remove(c.group);
    }
    this.cycles = [];
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}

interface DroppedItemEntity {
  itemId: ItemId;
  count: number;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  bobOffset: number;
}

export class DroppedItemManager {
  private drops: DroppedItemEntity[] = [];
  private scene: THREE.Scene;
  private atlasTex: THREE.Texture;
  private sharedGeo: THREE.BoxGeometry;

  constructor(scene: THREE.Scene, atlasTex: THREE.Texture) {
    this.scene = scene;
    this.atlasTex = atlasTex;
    this.sharedGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  }

  public spawnDrop(itemId: ItemId, count: number, x: number, y: number, z: number) {
    const def = ITEM_DEFINITIONS[itemId];
    let mesh: THREE.Mesh;

    if (def.blockId !== undefined) {
      const bDef = BLOCK_DEFINITIONS[def.blockId];
      const geo = this.sharedGeo.clone();
      const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
      const faceTiles = [
        bDef.tiles.side,
        bDef.tiles.side,
        bDef.tiles.top,
        bDef.tiles.bottom,
        bDef.tiles.front ?? bDef.tiles.side,
        bDef.tiles.side,
      ];
      for (let f = 0; f < 6; f++) {
        const { u0, v0, u1, v1 } = getTileUV(faceTiles[f]);
        const base = f * 4;
        uvAttr.setXY(base + 0, u0, v1);
        uvAttr.setXY(base + 1, u1, v1);
        uvAttr.setXY(base + 2, u0, v0);
        uvAttr.setXY(base + 3, u1, v0);
      }
      uvAttr.needsUpdate = true;

      const mat = new THREE.MeshStandardMaterial({
        map: this.atlasTex,
        roughness: 0.85,
        metalness: 0.05,
      });
      mesh = new THREE.Mesh(geo, mat);
    } else {
      const mat = new THREE.MeshStandardMaterial({
        color: def.particleColor,
        roughness: 0.6,
        metalness: itemId === ItemId.OakBoat ? 0.05 : 0.45,
      });
      mesh = new THREE.Mesh(this.sharedGeo, mat);
    }

    mesh.castShadow = true;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);

    this.drops.push({
      itemId,
      count,
      mesh,
      x,
      y,
      z,
      vx: (Math.random() - 0.5) * 2.2,
      vy: 3.4 + Math.random() * 1.2,
      vz: (Math.random() - 0.5) * 2.2,
      age: 0,
      bobOffset: Math.random() * Math.PI * 2,
    });
  }

  public update(
    dt: number,
    world: VoxelWorld,
    playerX: number,
    playerY: number,
    playerZ: number,
    onCollect: (itemId: ItemId, count: number) => boolean
  ) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;

      // Magnetically pull toward player after brief 0.28s grace pop
      const dist = Math.hypot(playerX - d.x, playerY + 0.8 - d.y, playerZ - d.z);
      if (d.age > 0.28 && dist < 2.6) {
        const pull = 10.5 * dt;
        d.x += ((playerX - d.x) / Math.max(0.1, dist)) * pull;
        d.y += ((playerY + 0.85 - d.y) / Math.max(0.1, dist)) * pull;
        d.z += ((playerZ - d.z) / Math.max(0.1, dist)) * pull;

        if (dist < 0.72) {
          if (onCollect(d.itemId, d.count)) {
            this.scene.remove(d.mesh);
            if (d.mesh.geometry !== this.sharedGeo) d.mesh.geometry.dispose();
            (d.mesh.material as THREE.Material).dispose();
            this.drops.splice(i, 1);
            continue;
          }
        }
      } else {
        // Standard drop gravity & block settling
        d.vy -= 14 * dt;
        d.x += d.vx * dt;
        d.z += d.vz * dt;
        d.vx = THREE.MathUtils.damp(d.vx, 0, 5, dt);
        d.vz = THREE.MathUtils.damp(d.vz, 0, 5, dt);

        const nextY = d.y + d.vy * dt;
        const under = world.getBlock(Math.floor(d.x), Math.floor(nextY - 0.16), Math.floor(d.z));
        if (d.vy <= 0 && under !== BlockId.Air && BLOCK_DEFINITIONS[under].solid) {
          d.y = Math.floor(nextY - 0.16) + 1.16;
          d.vy = 0;
        } else {
          d.y = nextY;
        }
      }

      const bob = Math.sin(d.age * 3.2 + d.bobOffset) * 0.08;
      d.mesh.position.set(d.x, d.y + bob, d.z);
      d.mesh.rotation.y += dt * 2.1;
    }
  }

  public dispose() {
    for (const d of this.drops) {
      this.scene.remove(d.mesh);
      if (d.mesh.geometry !== this.sharedGeo) d.mesh.geometry.dispose();
      (d.mesh.material as THREE.Material).dispose();
    }
    this.drops = [];
    this.sharedGeo.dispose();
  }
}

export class CloudSystem {
  private mesh: THREE.InstancedMesh;
  private count = 42;
  private positions: Array<{ x: number; y: number; z: number; sx: number; sz: number; speed: number }> = [];
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.count);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < this.count; i++) {
      this.positions.push({
        x: (Math.random() - 0.5) * 160,
        y: 41 + Math.random() * 5,
        z: (Math.random() - 0.5) * 160,
        sx: 5 + Math.random() * 9,
        sz: 4 + Math.random() * 7,
        speed: 0.6 + Math.random() * 0.6,
      });
    }
    this.syncMatrices(0, 0);
    this.mesh.computeBoundingSphere();
    scene.add(this.mesh);
  }

  private syncMatrices(centerX: number, centerZ: number) {
    for (let i = 0; i < this.count; i++) {
      const c = this.positions[i];
      if (c.x - centerX > 85) c.x -= 170;
      if (c.x - centerX < -85) c.x += 170;
      if (c.z - centerZ > 85) c.z -= 170;
      if (c.z - centerZ < -85) c.z += 170;

      _dummy.position.set(c.x, c.y, c.z);
      _dummy.scale.set(c.sx, 1.35, c.sz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  public update(dt: number, playerX: number, playerZ: number, tintColor: THREE.Color) {
    for (let i = 0; i < this.count; i++) {
      this.positions[i].x += this.positions[i].speed * dt;
    }
    (this.mesh.material as THREE.MeshStandardMaterial).color.copy(tintColor);
    this.syncMatrices(playerX, playerZ);
  }

  public dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

interface BurstParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: string;
}

export class ParticleBurstManager {
  private mesh: THREE.InstancedMesh;
  private pool: BurstParticle[] = [];
  private maxParticles = 72;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    const geo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.0 });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < this.maxParticles; i++) {
      this.pool.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        color: '#ffffff',
      });
      _dummy.position.set(0, -999, 0);
      _dummy.scale.set(0, 0, 0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, _color.set('#ffffff'));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  public spawnBurst(bx: number, by: number, bz: number, hexColor: string, count = 10) {
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < count; i++) {
      const p = this.pool[i];
      if (!p.active) {
        p.active = true;
        p.x = bx + 0.25 + Math.random() * 0.5;
        p.y = by + 0.25 + Math.random() * 0.5;
        p.z = bz + 0.25 + Math.random() * 0.5;
        p.vx = (Math.random() - 0.5) * 4.2;
        p.vy = 1.8 + Math.random() * 3.0;
        p.vz = (Math.random() - 0.5) * 4.2;
        p.maxLife = 0.38 + Math.random() * 0.22;
        p.life = p.maxLife;
        p.color = hexColor;
        this.mesh.setColorAt(i, _color.set(hexColor));
        spawned++;
      }
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number) {
    let anyDirty = false;
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.pool[i];
      if (!p.active) continue;
      anyDirty = true;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _dummy.scale.set(0, 0, 0);
        _dummy.position.set(0, -999, 0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      const s = Math.max(0.01, p.life / p.maxLife);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 6, p.life * 4, 0);
      _dummy.scale.setScalar(s);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }

    if (anyDirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

export type HostileKind = 'zombie' | 'skeleton' | 'spider';

export interface HostileMob {
  id: number;
  kind: HostileKind;
  name: string;
  group: THREE.Group;
  collider: THREE.Mesh;
  head: THREE.Group;
  legs: THREE.Mesh[];
  arms: THREE.Mesh[];
  bodyMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  hurtFlash: number;
  attackCooldown: number;
  burnTimer: number;
  walkPhase: number;
  onGround: boolean;
}

export class HostileMobManager {
  private mobs: HostileMob[] = [];
  private nextId = 1;
  private spawnCooldown = 1.2;
  private scene: THREE.Scene;
  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];
  private colliderMat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.colliderMat = new THREE.MeshBasicMaterial({ visible: false });
    this.sharedMats.push(this.colliderMat);
  }

  private createMonsterMesh(
    kind: HostileKind,
    id: number
  ): {
    group: THREE.Group;
    collider: THREE.Mesh;
    head: THREE.Group;
    legs: THREE.Mesh[];
    arms: THREE.Mesh[];
    bodyMesh: THREE.Mesh;
  } {
    const group = new THREE.Group();
    const legs: THREE.Mesh[] = [];
    const arms: THREE.Mesh[] = [];

    if (kind === 'spider') {
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x242129, roughness: 0.85, metalness: 0.08 });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2b3d });
      this.sharedMats.push(bodyMat, eyeMat);

      const thoraxGeo = new THREE.BoxGeometry(0.62, 0.36, 0.52);
      const abdomenGeo = new THREE.BoxGeometry(0.78, 0.44, 0.66);
      const headGeo = new THREE.BoxGeometry(0.52, 0.34, 0.4);
      const legGeo = new THREE.BoxGeometry(0.62, 0.1, 0.1);
      const eyeGeo = new THREE.BoxGeometry(0.08, 0.08, 0.04);
      const colliderGeo = new THREE.BoxGeometry(1.15, 0.85, 1.35);
      this.sharedGeos.push(thoraxGeo, abdomenGeo, headGeo, legGeo, eyeGeo, colliderGeo);

      const bodyMesh = new THREE.Mesh(thoraxGeo, bodyMat);
      bodyMesh.position.set(0, 0.36, 0.05);
      bodyMesh.castShadow = true;
      group.add(bodyMesh);

      const abdomen = new THREE.Mesh(abdomenGeo, bodyMat);
      abdomen.position.set(0, 0.42, -0.45);
      abdomen.castShadow = true;
      group.add(abdomen);

      const head = new THREE.Group();
      head.position.set(0, 0.38, 0.45);
      const headMesh = new THREE.Mesh(headGeo, bodyMat);
      headMesh.castShadow = true;
      head.add(headMesh);

      const eyeOffsets = [
        [-0.14, 0.06],
        [0.14, 0.06],
        [-0.07, -0.04],
        [0.07, -0.04],
      ];
      for (const [ex, ey] of eyeOffsets) {
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(ex, ey, 0.2);
        head.add(eye);
      }
      group.add(head);

      for (let side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const leg = new THREE.Mesh(legGeo, bodyMat);
          leg.position.set(side * 0.5, 0.24, 0.25 - i * 0.22);
          leg.rotation.z = side * -0.42;
          leg.castShadow = true;
          group.add(leg);
          legs.push(leg);
        }
      }

      const collider = new THREE.Mesh(colliderGeo, this.colliderMat);
      collider.position.set(0, 0.44, 0);
      collider.userData.monsterId = id;
      group.add(collider);

      return { group, collider, head, legs, arms, bodyMesh };
    }

    // Humanoid Zombie or Skeleton
    const isZombie = kind === 'zombie';
    const skinColor = isZombie ? 0x4f7e44 : 0xd9d8cf;
    const shirtColor = isZombie ? 0x2c6b78 : 0xb5b3aa;
    const pantsColor = isZombie ? 0x3b3d70 : 0x8f8d84;
    const eyeColor = isZombie ? 0x162415 : 0xff3b30;

    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.78, metalness: 0.02 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.85, metalness: 0.0 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.88, metalness: 0.0 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });
    this.sharedMats.push(skinMat, shirtMat, pantsMat, eyeMat);

    const legGeo = new THREE.BoxGeometry(isZombie ? 0.22 : 0.14, 0.68, isZombie ? 0.22 : 0.14);
    const torsoGeo = new THREE.BoxGeometry(isZombie ? 0.5 : 0.44, 0.68, isZombie ? 0.28 : 0.22);
    const armGeo = new THREE.BoxGeometry(isZombie ? 0.2 : 0.12, 0.62, isZombie ? 0.2 : 0.12);
    const headGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
    const eyeGeo = new THREE.BoxGeometry(0.08, 0.06, 0.04);
    const colliderGeo = new THREE.BoxGeometry(0.88, 1.95, 0.88);
    this.sharedGeos.push(legGeo, torsoGeo, armGeo, headGeo, eyeGeo, colliderGeo);

    const legL = new THREE.Mesh(legGeo, pantsMat);
    legL.position.set(-0.13, 0.34, 0);
    legL.castShadow = true;
    const legR = new THREE.Mesh(legGeo, pantsMat);
    legR.position.set(0.13, 0.34, 0);
    legR.castShadow = true;
    group.add(legL, legR);
    legs.push(legL, legR);

    const bodyMesh = new THREE.Mesh(torsoGeo, shirtMat);
    bodyMesh.position.set(0, 1.02, 0);
    bodyMesh.castShadow = true;
    group.add(bodyMesh);

    const armL = new THREE.Mesh(armGeo, skinMat);
    armL.position.set(-0.34, 1.24, isZombie ? 0.22 : 0.08);
    armL.rotation.x = isZombie ? -Math.PI * 0.45 : -0.35;
    armL.castShadow = true;
    const armR = new THREE.Mesh(armGeo, skinMat);
    armR.position.set(0.34, 1.24, isZombie ? 0.22 : 0.08);
    armR.rotation.x = isZombie ? -Math.PI * 0.45 : -0.35;
    armR.castShadow = true;
    group.add(armL, armR);
    arms.push(armL, armR);

    const head = new THREE.Group();
    head.position.set(0, 1.59, 0);
    const headMesh = new THREE.Mesh(headGeo, skinMat);
    headMesh.castShadow = true;
    head.add(headMesh);

    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.11, 0.03, 0.23);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.11, 0.03, 0.23);
    head.add(eyeL, eyeR);
    group.add(head);

    const collider = new THREE.Mesh(colliderGeo, this.colliderMat);
    collider.position.set(0, 0.98, 0);
    collider.userData.monsterId = id;
    group.add(collider);

    return { group, collider, head, legs, arms, bodyMesh };
  }

  private trySpawnNightMonster(world: VoxelWorld, playerX: number, playerZ: number) {
    for (let attempt = 0; attempt < 10; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 12 + Math.random() * 11;
      const sx = Math.floor(playerX + Math.cos(angle) * dist);
      const sz = Math.floor(playerZ + Math.sin(angle) * dist);
      const sy = world.getSurfaceHeightAt(sx, sz);
      if (sy <= WATER_LEVEL) continue;
      if (
        world.getBlock(sx, sy + 1, sz) !== BlockId.Air ||
        world.getBlock(sx, sy + 2, sz) !== BlockId.Air
      ) {
        continue;
      }

      const roll = Math.random();
      const kind: HostileKind = roll < 0.45 ? 'zombie' : roll < 0.78 ? 'skeleton' : 'spider';
      const id = this.nextId++;
      const meshBundle = this.createMonsterMesh(kind, id);
      const maxHp = kind === 'zombie' ? 6 : kind === 'skeleton' ? 5 : 4;
      const name =
        kind === 'zombie' ? 'Night Zombie' : kind === 'skeleton' ? 'Night Skeleton' : 'Night Spider';

      meshBundle.group.position.set(sx + 0.5, sy + 1, sz + 0.5);
      this.scene.add(meshBundle.group);

      this.mobs.push({
        id,
        kind,
        name,
        ...meshBundle,
        x: sx + 0.5,
        y: sy + 1,
        z: sz + 0.5,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: Math.random() * Math.PI * 2,
        hp: maxHp,
        maxHp,
        hurtFlash: 0,
        attackCooldown: 0.6,
        burnTimer: 0,
        walkPhase: Math.random() * Math.PI * 2,
        onGround: true,
      });
      return;
    }
  }

  public getRayCastColliders(): THREE.Object3D[] {
    return this.mobs.map((m) => m.collider);
  }

  public getMobById(id: number): HostileMob | undefined {
    return this.mobs.find((m) => m.id === id);
  }

  public damageMob(
    id: number,
    damage: number,
    fromX: number,
    fromZ: number
  ): { killed: boolean; x: number; y: number; z: number; kind: HostileKind } | null {
    const idx = this.mobs.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    const mob = this.mobs[idx];
    mob.hp -= damage;
    mob.hurtFlash = 0.28;

    const dx = mob.x - fromX;
    const dz = mob.z - fromZ;
    const len = Math.max(0.1, Math.hypot(dx, dz));
    mob.vx += (dx / len) * 6.8;
    mob.vz += (dz / len) * 6.8;
    mob.vy = 3.2;
    mob.onGround = false;

    if (mob.hp <= 0) {
      const info = { killed: true, x: mob.x, y: mob.y, z: mob.z, kind: mob.kind };
      this.scene.remove(mob.group);
      this.mobs.splice(idx, 1);
      return info;
    }

    return { killed: false, x: mob.x, y: mob.y, z: mob.z, kind: mob.kind };
  }

  public update(
    dt: number,
    world: VoxelWorld,
    playerX: number,
    playerY: number,
    playerZ: number,
    isNight: boolean,
    onAttackPlayer: (mob: HostileMob) => { blocked: boolean; knockX: number; knockZ: number },
    onDaylightBurnOut: (x: number, y: number, z: number) => void
  ) {
    const clampedDt = Math.min(dt, 0.05);

    if (isNight) {
      this.spawnCooldown -= clampedDt;
      if (this.mobs.length < 7 && this.spawnCooldown <= 0) {
        this.trySpawnNightMonster(world, playerX, playerZ);
        this.spawnCooldown = 2.4;
      }
    }

    for (let i = this.mobs.length - 1; i >= 0; i--) {
      const mob = this.mobs[i];

      // Night-only guarantee: monsters burn away swiftly when dawn breaks
      if (!isNight) {
        mob.burnTimer += clampedDt;
        const shrink = Math.max(0.05, 1 - mob.burnTimer * 1.1);
        mob.group.scale.setScalar(shrink);
        mob.group.rotation.y += clampedDt * 8;
        if (mob.burnTimer >= 0.9) {
          onDaylightBurnOut(mob.x, mob.y + 0.6, mob.z);
          this.scene.remove(mob.group);
          this.mobs.splice(i, 1);
        }
        continue;
      }

      if (mob.burnTimer > 0) {
        mob.burnTimer = 0;
        mob.group.scale.setScalar(1);
      }

      const dx = playerX - mob.x;
      const dz = playerZ - mob.z;
      const horizDist = Math.hypot(dx, dz);

      // Despawn very far stragglers so spawns stay local
      if (horizDist > 42) {
        this.scene.remove(mob.group);
        this.mobs.splice(i, 1);
        continue;
      }

      if (mob.hurtFlash > 0) {
        mob.hurtFlash = Math.max(0, mob.hurtFlash - clampedDt);
      }
      if (mob.attackCooldown > 0) {
        mob.attackCooldown = Math.max(0, mob.attackCooldown - clampedDt);
      }

      // Face player smoothly
      const desiredYaw = Math.atan2(dx, dz);
      const yawDiff = Math.atan2(Math.sin(desiredYaw - mob.yaw), Math.cos(desiredYaw - mob.yaw));
      mob.yaw += yawDiff * Math.min(1, clampedDt * 6.5);

      // Chase AI
      const moveSpeed = mob.kind === 'spider' ? 3.35 : mob.kind === 'skeleton' ? 2.65 : 2.35;
      const dirX = horizDist > 0.1 ? dx / horizDist : 0;
      const dirZ = horizDist > 0.1 ? dz / horizDist : 0;

      if (horizDist > 1.35 && horizDist < 32 && mob.hurtFlash < 0.08) {
        const nextX = mob.x + dirX * moveSpeed * clampedDt;
        const nextZ = mob.z + dirZ * moveSpeed * clampedDt;
        const bx = Math.floor(nextX);
        const bz = Math.floor(nextZ);
        const curY = Math.floor(mob.y);

        const frontFeet = world.getBlock(bx, curY, bz);
        const frontHead = world.getBlock(bx, curY + 1, bz);

        if (
          (frontFeet === BlockId.Air || !BLOCK_DEFINITIONS[frontFeet].solid) &&
          (frontHead === BlockId.Air || !BLOCK_DEFINITIONS[frontHead].solid)
        ) {
          mob.x = nextX;
          mob.z = nextZ;
        } else if (
          frontFeet !== BlockId.Air &&
          BLOCK_DEFINITIONS[frontFeet].solid &&
          frontHead === BlockId.Air &&
          world.getBlock(bx, curY + 2, bz) === BlockId.Air
        ) {
          if (mob.onGround) {
            mob.vy = 6.2;
            mob.onGround = false;
          }
          mob.x = nextX;
          mob.z = nextZ;
        }
        mob.walkPhase += clampedDt * 9;
      }

      // Knockback velocity integration
      if (Math.abs(mob.vx) > 0.05 || Math.abs(mob.vz) > 0.05) {
        const kx = mob.x + mob.vx * clampedDt;
        const kz = mob.z + mob.vz * clampedDt;
        const bkx = Math.floor(kx);
        const bkz = Math.floor(kz);
        const blockCheck = world.getBlock(bkx, Math.floor(mob.y + 0.5), bkz);
        if (blockCheck === BlockId.Air || !BLOCK_DEFINITIONS[blockCheck].solid) {
          mob.x = kx;
          mob.z = kz;
        } else {
          mob.vx = 0;
          mob.vz = 0;
        }
        mob.vx = THREE.MathUtils.damp(mob.vx, 0, 7, clampedDt);
        mob.vz = THREE.MathUtils.damp(mob.vz, 0, 7, clampedDt);
      }

      // Gravity & ground snap
      mob.vy -= 20 * clampedDt;
      const nextY = mob.y + mob.vy * clampedDt;
      const under = world.getBlock(Math.floor(mob.x), Math.floor(nextY - 0.02), Math.floor(mob.z));
      if (mob.vy <= 0 && under !== BlockId.Air && BLOCK_DEFINITIONS[under].solid) {
        mob.y = Math.floor(nextY - 0.02) + 1;
        mob.vy = 0;
        mob.onGround = true;
      } else {
        mob.y = nextY;
        mob.onGround = false;
      }

      // Melee attack if close
      if (horizDist < 1.85 && Math.abs(playerY - mob.y) < 1.85 && mob.attackCooldown <= 0) {
        mob.attackCooldown = 1.25;
        const res = onAttackPlayer(mob);
        if (res.blocked) {
          mob.vx += res.knockX * 7.8;
          mob.vz += res.knockZ * 7.8;
          mob.vy = 3.4;
          mob.hurtFlash = 0.16;
        }
      }

      mob.group.position.set(mob.x, mob.y, mob.z);
      mob.group.rotation.y = mob.yaw;
      mob.group.rotation.z = mob.hurtFlash > 0 ? Math.sin(mob.hurtFlash * 35) * 0.25 : 0;

      // Animate legs
      const swing = Math.sin(mob.walkPhase) * 0.52;
      if (mob.kind === 'spider') {
        for (let l = 0; l < mob.legs.length; l++) {
          mob.legs[l].rotation.y = (l % 2 === 0 ? 1 : -1) * swing * 0.45;
        }
      } else if (mob.legs.length >= 2) {
        mob.legs[0].rotation.x = swing;
        mob.legs[1].rotation.x = -swing;
      }
    }
  }

  public dispose() {
    for (const m of this.mobs) {
      this.scene.remove(m.group);
    }
    this.mobs = [];
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}
