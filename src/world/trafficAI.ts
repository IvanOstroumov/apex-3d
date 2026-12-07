/**
 * APEX HORIZON 2.0 — Instanced Open-World Civilian Traffic AI & Free-Roam Drivatars
 * - 28 Civilian Traffic cars rendered in just 3 draw calls (Body, Cabin, Head/Taillights)
 * - Lane-following across Horizon Valley highways & boulevards with smooth brake-on-proximity
 * - Accurate Near-Miss detection (triggers FH4 Skill Chain!) & soft collision bounce
 * - 6 Named Free-Roam Drivatars driving supercars challengeable anytime via [X] Head-to-Head!
 */
import * as THREE from 'three';
import type { CarState } from '../core/types';
import { HorizonWorldNetwork, type RoadSegment } from './roadNetwork';

export interface TrafficAgent {
  id: string;
  isDrivatar: boolean;
  driverName: string;
  piClass: string;
  piScore: number;
  roadId: string;
  segIndex: number; // local index within road's segment list
  t: number;
  direction: 1 | -1;
  laneOffset: number;
  speedMS: number;
  targetSpeedMS: number;
  pos: THREE.Vector3;
  yaw: number;
  color: string;
  nearMissCooldown: number;
}

export interface TrafficUpdateEvents {
  nearMisses: number;
  collisions: number;
  nearestDrivatar: { agent: TrafficAgent; distM: number } | null;
}

const TRAFFIC_COLORS = [
  '#e2e8f0', '#334155', '#1d4ed8', '#b91c1c', '#0f766e',
  '#475569', '#d97706', '#f8fafc', '#1e293b', '#64748b'
];

const DRIVATAR_ROSTER: Array<{ name: string; color: string; piClass: string; piScore: number; speedKmh: number }> = [
  { name: 'MARCO_GT3', color: '#ff1464', piClass: 'S1', piScore: 892, speedKmh: 165 },
  { name: 'KEIJI_DRIFT', color: '#fbbf24', piClass: 'A', piScore: 798, speedKmh: 152 },
  { name: 'SOFIA_ROSSI', color: '#dc2626', piClass: 'S2', piScore: 965, speedKmh: 185 },
  { name: 'ALEX_TURBO', color: '#00d4ff', piClass: 'S1', piScore: 868, speedKmh: 160 },
  { name: 'YUKI_R34', color: '#2563eb', piClass: 'A', piScore: 785, speedKmh: 148 },
  { name: 'ELENA_APEX', color: '#22c55e', piClass: 'S2', piScore: 942, speedKmh: 178 }
];

export class OpenWorldTrafficManager {
  public readonly agents: TrafficAgent[] = [];
  private readonly roadSegLists = new Map<string, RoadSegment[]>();
  private readonly group = new THREE.Group();
  private bodyMesh: THREE.InstancedMesh;
  private cabinMesh: THREE.InstancedMesh;
  private headMesh: THREE.InstancedMesh;
  private tailMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpCol = new THREE.Color();

  constructor(scene: THREE.Scene, network: HorizonWorldNetwork, trafficDensity: 'off' | 'low' | 'normal' = 'normal') {
    for (const seg of network.segments) {
      const list = this.roadSegLists.get(seg.roadId) ?? [];
      list.push(seg);
      this.roadSegLists.set(seg.roadId, list);
    }

    const activeRoads = ['grand_highway', 'central_spine', 'festival_ring', 'airport_connector', 'alpine_pass', 'port_connector'];
    const civCount = trafficDensity === 'off' ? 0 : trafficDensity === 'low' ? 14 : 26;
    const totalCount = civCount + DRIVATAR_ROSTER.length;

    // Spawn Civilian Traffic
    for (let i = 0; i < civCount; i++) {
      const rId = activeRoads[i % activeRoads.length];
      const segs = this.roadSegLists.get(rId);
      if (!segs || segs.length === 0) continue;
      const sIdx = Math.floor((i / Math.max(1, civCount)) * segs.length) % segs.length;
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const seg = segs[sIdx];
      const laneOff = dir * Math.min(4.6, seg.halfWidth * 0.44);
      const tgtKmh = 68 + (i % 5) * 14;
      this.agents.push({
        id: `civ_${i}`,
        isDrivatar: false,
        driverName: 'Traffic',
        piClass: 'D',
        piScore: 340,
        roadId: rId,
        segIndex: sIdx,
        t: (i * 0.37) % 1,
        direction: dir,
        laneOffset: laneOff,
        speedMS: tgtKmh / 3.6,
        targetSpeedMS: tgtKmh / 3.6,
        pos: new THREE.Vector3(seg.x0, seg.y0, seg.z0),
        yaw: Math.atan2(seg.dirX * dir, seg.dirZ * dir),
        color: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
        nearMissCooldown: 0
      });
    }

    // Spawn 6 Named Free-Roam Drivatars!
    const drivatarRoads = ['grand_highway', 'festival_ring', 'alpine_pass', 'grand_highway', 'port_drift_circuit', 'airport_connector'];
    DRIVATAR_ROSTER.forEach((dr, idx) => {
      const rId = drivatarRoads[idx % drivatarRoads.length];
      const segs = this.roadSegLists.get(rId) ?? this.roadSegLists.get('grand_highway')!;
      const sIdx = Math.floor(((idx + 0.5) / DRIVATAR_ROSTER.length) * segs.length) % segs.length;
      const seg = segs[sIdx];
      this.agents.push({
        id: `drivatar_${idx}`,
        isDrivatar: true,
        driverName: dr.name,
        piClass: dr.piClass,
        piScore: dr.piScore,
        roadId: rId,
        segIndex: sIdx,
        t: 0.2,
        direction: idx % 2 === 0 ? 1 : -1,
        laneOffset: (idx % 2 === 0 ? 1 : -1) * 3.6,
        speedMS: dr.speedKmh / 3.6,
        targetSpeedMS: dr.speedKmh / 3.6,
        pos: new THREE.Vector3(seg.x0, seg.y0, seg.z0),
        yaw: Math.atan2(seg.dirX, seg.dirZ),
        color: dr.color,
        nearMissCooldown: 0
      });
    });

    const capacity = Math.max(1, totalCount);
    // Sculpted low-poly coupe/sedan body profile (extruded sleek side silhouette instead of flat box!)
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-2.22, 0.08);
    bodyShape.lineTo(-2.12, 0.56);
    bodyShape.lineTo(-1.15, 0.68);
    bodyShape.lineTo(1.22, 0.64);
    bodyShape.lineTo(2.14, 0.44);
    bodyShape.lineTo(2.22, 0.14);
    bodyShape.lineTo(1.98, 0.06);
    bodyShape.lineTo(-2.06, 0.06);
    bodyShape.closePath();
    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 1.88,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.06,
      bevelSegments: 2
    });
    bodyGeo.translate(0, -0.35, -0.94);
    bodyGeo.rotateY(Math.PI / 2);
    bodyGeo.computeVertexNormals();
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.24, metalness: 0.65, envMapIntensity: 1.25 });
    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, capacity);

    // Sleek sloped dark glass cabin greenhouse
    const cabShape = new THREE.Shape();
    cabShape.moveTo(-1.26, 0.0);
    cabShape.lineTo(-0.72, 0.52);
    cabShape.lineTo(0.46, 0.52);
    cabShape.lineTo(1.06, 0.0);
    cabShape.closePath();
    const cabinGeo = new THREE.ExtrudeGeometry(cabShape, {
      depth: 1.48,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.04,
      bevelSegments: 1
    });
    cabinGeo.translate(0, 0, -0.74);
    cabinGeo.rotateY(Math.PI / 2);
    cabinGeo.computeVertexNormals();
    const cabinMat = new THREE.MeshStandardMaterial({ color: '#0e141f', roughness: 0.10, metalness: 0.90, envMapIntensity: 1.5 });
    this.cabinMesh = new THREE.InstancedMesh(cabinGeo, cabinMat, capacity);

    const headGeo = new THREE.BoxGeometry(1.56, 0.14, 0.14);
    const headMat = new THREE.MeshBasicMaterial({ color: '#fff8dc' });
    this.headMesh = new THREE.InstancedMesh(headGeo, headMat, capacity);

    const tailGeo = new THREE.BoxGeometry(1.62, 0.14, 0.14);
    const tailMat = new THREE.MeshBasicMaterial({ color: '#ff1e38' });
    this.tailMesh = new THREE.InstancedMesh(tailGeo, tailMat, capacity);

    this.agents.forEach((ag, idx) => {
      this.bodyMesh.setColorAt(idx, this.tmpCol.set(ag.color));
    });
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    this.bodyMesh.count = this.agents.length;
    this.cabinMesh.count = this.agents.length;
    this.headMesh.count = this.agents.length;
    this.tailMesh.count = this.agents.length;

    this.group.add(this.bodyMesh, this.cabinMesh, this.headMesh, this.tailMesh);
    scene.add(this.group);
  }

  public update(dt: number, player: CarState, allowCollision = true): TrafficUpdateEvents {
    let nearMisses = 0;
    let collisions = 0;
    let nearestDrivatar: { agent: TrafficAgent; distM: number } | null = null;
    const playerSpeedKmh = Math.abs(player.speed) * 3.6;

    for (let i = 0; i < this.agents.length; i++) {
      const ag = this.agents[i];
      if (ag.nearMissCooldown > 0) ag.nearMissCooldown -= dt;

      const segs = this.roadSegLists.get(ag.roadId);
      if (!segs || segs.length === 0) continue;

      // Advance smoothly along road segments
      const curSeg = segs[ag.segIndex];
      const dToPlayer = Math.hypot(ag.pos.x - player.pos.x, ag.pos.z - player.pos.z);

      // Slow slightly if player is directly in front
      let desiredSpd = ag.targetSpeedMS;
      if (dToPlayer < 22) {
        const dx = player.pos.x - ag.pos.x;
        const dz = player.pos.z - ag.pos.z;
        const fwdDot = dx * Math.sin(ag.yaw) + dz * Math.cos(ag.yaw);
        if (fwdDot > 4) desiredSpd *= 0.35;
      }
      ag.speedMS += (desiredSpd - ag.speedMS) * Math.min(1, dt * 3.5);

      const stepT = (ag.speedMS * dt) / Math.max(1, curSeg.len);
      ag.t += stepT * ag.direction;
      if (ag.t > 1) {
        ag.t -= 1;
        ag.segIndex = (ag.segIndex + 1) % segs.length;
      } else if (ag.t < 0) {
        ag.t += 1;
        ag.segIndex = (ag.segIndex - 1 + segs.length) % segs.length;
      }

      const seg = segs[ag.segIndex];
      const rx = -seg.dirZ * ag.laneOffset;
      const rz = seg.dirX * ag.laneOffset;
      ag.pos.set(
        seg.x0 + (seg.x1 - seg.x0) * ag.t + rx,
        seg.y0 + (seg.y1 - seg.y0) * ag.t,
        seg.z0 + (seg.z1 - seg.z0) * ag.t + rz
      );
      const targetYaw = Math.atan2(seg.dirX * ag.direction, seg.dirZ * ag.direction);
      let dy = targetYaw - ag.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      ag.yaw += dy * Math.min(1, dt * 8);

      // Update InstancedMesh matrices
      const sinY = Math.sin(ag.yaw);
      const cosY = Math.cos(ag.yaw);
      const isSuper = ag.isDrivatar;

      this.dummy.position.set(ag.pos.x, ag.pos.y + (isSuper ? 0.50 : 0.62), ag.pos.z);
      this.dummy.rotation.set(0, ag.yaw, 0);
      this.dummy.scale.set(isSuper ? 1.06 : 1.0, isSuper ? 0.85 : 1.0, isSuper ? 1.04 : 1.0);
      this.dummy.updateMatrix();
      this.bodyMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(ag.pos.x - sinY * 0.25, ag.pos.y + (isSuper ? 0.94 : 1.15), ag.pos.z - cosY * 0.25);
      this.dummy.scale.set(isSuper ? 0.95 : 1.0, isSuper ? 0.82 : 1.0, isSuper ? 0.92 : 1.0);
      this.dummy.updateMatrix();
      this.cabinMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(ag.pos.x + sinY * 2.26, ag.pos.y + 0.56, ag.pos.z + cosY * 2.26);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.headMesh.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(ag.pos.x - sinY * 2.26, ag.pos.y + 0.58, ag.pos.z - cosY * 2.26);
      this.dummy.updateMatrix();
      this.tailMesh.setMatrixAt(i, this.dummy.matrix);

      // Player interaction: Collision & Near-Miss detection!
      const pdx = player.pos.x - ag.pos.x;
      const pdz = player.pos.z - ag.pos.z;
      const pdy = Math.abs(player.pos.y - ag.pos.y);
      const dist = Math.hypot(pdx, pdz);

      if (ag.isDrivatar && dist < 85 && (!nearestDrivatar || dist < nearestDrivatar.distM)) {
        nearestDrivatar = { agent: ag, distM: dist };
      }

      if (allowCollision && pdy < 2.2 && dist < 3.1 && dist > 0.01) {
        const nx = pdx / dist;
        const nz = pdz / dist;
        const push = 3.1 - dist;
        player.pos.x += nx * push;
        player.pos.z += nz * push;
        player.vel.x = player.vel.x * 0.65 + nx * 8;
        player.vel.z = player.vel.z * 0.65 + nz * 8;
        player.wallImpact = Math.max(player.wallImpact, 0.55);
        ag.nearMissCooldown = 3.0;
        collisions++;
      } else if (pdy < 2.5 && dist >= 3.2 && dist < 5.8 && playerSpeedKmh > 95 && ag.nearMissCooldown <= 0) {
        ag.nearMissCooldown = 3.5;
        nearMisses++;
      }
    }

    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.cabinMesh.instanceMatrix.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.tailMesh.instanceMatrix.needsUpdate = true;

    return { nearMisses, collisions, nearestDrivatar };
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    this.bodyMesh.geometry.dispose();
    (this.bodyMesh.material as THREE.Material).dispose();
    this.cabinMesh.geometry.dispose();
    (this.cabinMesh.material as THREE.Material).dispose();
    this.headMesh.geometry.dispose();
    (this.headMesh.material as THREE.Material).dispose();
    this.tailMesh.geometry.dispose();
    (this.tailMesh.material as THREE.Material).dispose();
  }
}
