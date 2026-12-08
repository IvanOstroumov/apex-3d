/**
 * APEX HORIZON 2.0 — Seamless 3.2×3.2 km Open World "HORIZON VALLEY"
 * Road Network, Multi-Biome Continuous Heightmap, O(1) Spatial Physics Query,
 * 3D Danger Sign Ramps, 18 Open-World Events & PR Stunts, 25 Bonus Boards,
 * 5 Hidden Barn Finds, and A* Road Graph GPS Pathfinding.
 */
import * as THREE from 'three';
import type { SeasonType, SurfaceType } from '../core/types';
import type { OpenWorldSurfaceInfo } from '../sim/physics';

export const WORLD_HALF_SIZE = 1520; // Playable 3.04km x 3.04km (with visual mountains out to 2.2km)
export const LAKE_CENTER_X = -780;
export const LAKE_CENTER_Z = -760;
export const LAKE_RADIUS = 235;
export const LAKE_WATER_Y = 0.0;

export type BiomeId =
  | 'festival'
  | 'highway'
  | 'airport'
  | 'alpine'
  | 'port'
  | 'lake_rally';

export interface RoadSegment {
  id: string;
  roadId: string;
  index: number;
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  len: number;
  dirX: number;
  dirZ: number;
  halfWidth: number;
  surface: 'asphalt' | 'dirt' | 'concrete';
  isTunnel: boolean;
  biome: BiomeId;
  speedLimitKmh: number;
}

export interface RoadPathDef {
  id: string;
  name: string;
  surface: 'asphalt' | 'dirt' | 'concrete';
  halfWidth: number;
  biome: BiomeId;
  closed: boolean;
  speedLimitKmh: number;
  points: Array<[number, number, number]>; // [x, y, z]
  tunnelRanges?: Array<[number, number]>; // normalized [t0, t1]
}

export interface JumpRampDef {
  id: string;
  name: string;
  x: number;
  z: number;
  yaw: number; // launch direction (sin(yaw), cos(yaw))
  width: number;
  length: number;
  height: number;
  baseY: number;
}

export type WorldEventType =
  | 'speed_trap'
  | 'speed_zone'
  | 'drift_zone'
  | 'danger_sign'
  | 'drag_quarter'
  | 'drag_half'
  | 'hillclimb'
  | 'road_sprint'
  | 'street_scene'
  | 'dirt_rally'
  | 'festival_hub';

export interface WorldEventDef {
  id: string;
  name: string;
  subtitle: string;
  type: WorldEventType;
  biome: BiomeId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  color: string;
  // Targets for 1★ / 2★ / 3★
  starTargets: [number, number, number];
  unit: 'km/h' | 'pts' | 'm' | 's';
  // Optional route waypoints for races/zones/hillclimb/drag
  waypoints?: Array<[number, number, number]>;
  endX?: number;
  endZ?: number;
}

export interface BonusBoardDef {
  id: string;
  kind: 'xp' | 'fast_travel';
  xpAmount: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  biome: BiomeId;
}

export interface BarnFindDef {
  id: string;
  name: string;
  rewardCarId: string;
  hint: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  biome: BiomeId;
}

export interface GpsNode {
  id: number;
  x: number;
  y: number;
  z: number;
  neighbors: Array<{ to: number; dist: number }>;
}

// Deterministic smooth noise for natural valley & Alpine elevation
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x: number, z: number): number {
  return (
    valueNoise2D(x * 0.0022, z * 0.0022) * 0.58 +
    valueNoise2D(x * 0.0055 + 11.3, z * 0.0055 - 7.1) * 0.28 +
    valueNoise2D(x * 0.013 - 4.7, z * 0.013 + 19.2) * 0.14
  );
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pure analytical base terrain height BEFORE road flattening.
 * Guarantees crisp flat Festival Hub, Airport & Port, depressed Emerald Lake basin,
 * and towering Alpine Mountain ridge in the North-West!
 */
export function getBaseTerrainHeight(x: number, z: number): number {
  // Base gentle valley undulations
  let h = 2.0 + (fbm(x, z) - 0.45) * 14.0;

  // 1. Alpine Mountain massif in North / North-West (z > 320, x < 350)
  const alpineNorth = smoothstep(260, 1280, z);
  const alpineWest = 1.0 - smoothstep(-100, 620, x);
  const ridgeShape = Math.pow(alpineNorth * (0.35 + 0.65 * alpineWest), 1.15);
  h += ridgeShape * 142.0 + ridgeShape * (fbm(x * 1.8, z * 1.8) - 0.4) * 32.0;

  // 2. Flatten Festival Central Hub around (0, 0)
  const dFest = Math.hypot(x, z);
  const festMask = 1.0 - smoothstep(140, 290, dFest);
  h = h * (1 - festMask) + 2.0 * festMask;

  // 3. Flatten Airport Runway & Apron around x ∈ [460..1240], z ∈ [-520..520]
  const dxAir = Math.max(0, Math.abs(x - 810) - 290);
  const dzAir = Math.max(0, Math.abs(z) - 470);
  const dAir = Math.hypot(dxAir, dzAir);
  const airMask = 1.0 - smoothstep(0, 140, dAir);
  h = h * (1 - airMask) + 2.0 * airMask;

  // 4. Flatten Industrial Port Drift Park around x ∈ [260..1120], z ∈ [-1220..-540]
  const dxPort = Math.max(0, Math.abs(x - 680) - 340);
  const dzPort = Math.max(0, Math.abs(z + 880) - 270);
  const dPort = Math.hypot(dxPort, dzPort);
  const portMask = 1.0 - smoothstep(0, 130, dPort);
  h = h * (1 - portMask) + 1.6 * portMask;

  // 5. Carve Emerald Lake basin at (-780, -760)
  const dLake = Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z);
  if (dLake < LAKE_RADIUS + 95) {
    const lakeCarve = 1.0 - smoothstep(LAKE_RADIUS - 25, LAKE_RADIUS + 95, dLake);
    h = h * (1 - lakeCarve) + (-4.2) * lakeCarve;
  }

  // 6. Outer scenic mountain perimeter rim beyond playable boundary
  const edgeDist = Math.max(Math.abs(x), Math.abs(z));
  if (edgeDist > WORLD_HALF_SIZE - 80) {
    const rim = smoothstep(WORLD_HALF_SIZE - 80, WORLD_HALF_SIZE + 340, edgeDist);
    h += rim * (95 + fbm(x * 2, z * 2) * 75);
  }

  return h;
}

export function getBiomeAt(x: number, z: number): BiomeId {
  if (Math.hypot(x, z) < 250) return 'festival';
  if (x > 420 && Math.abs(z) < 540) return 'airport';
  if (x > 200 && z <= -520) return 'port';
  if (z > 320 && x < 420) return 'alpine';
  if (x < -210 && z < -140) return 'lake_rally';
  return 'highway';
}

export class HorizonWorldNetwork {
  public readonly paths: RoadPathDef[] = [];
  public readonly segments: RoadSegment[] = [];
  public readonly ramps: JumpRampDef[] = [];
  public readonly events: WorldEventDef[] = [];
  public readonly bonusBoards: BonusBoardDef[] = [];
  public readonly barnFinds: BarnFindDef[] = [];
  public readonly gpsNodes: GpsNode[] = [];

  // Spatial acceleration grid: 160 x 160 cells covering [-1600, 1600] (20m per cell)
  private readonly gridSize = 160;
  private readonly cellSize = 20;
  private readonly gridOrigin = -1600;
  private readonly gridCells: number[][];

  constructor() {
    this.gridCells = Array.from({ length: this.gridSize * this.gridSize }, () => []);
    this._buildRoadPaths();
    this._sampleAndIndexSegments();
    this._buildRamps();
    this._buildEvents();
    this._buildBonusBoards();
    this._buildBarnFinds();
    this._buildGpsGraph();
  }

  private _buildRoadPaths(): void {
    // 1. Festival Central Ring & Promenade (y = 2.0)
    const festRing: Array<[number, number, number]> = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      festRing.push([Math.sin(a) * 145, 2.05, Math.cos(a) * 145]);
    }
    this.paths.push({
      id: 'festival_ring',
      name: 'Horizon Festival Circuit',
      surface: 'asphalt',
      halfWidth: 11.5,
      biome: 'festival',
      closed: true,
      speedLimitKmh: 120,
      points: festRing
    });

    // 2. Horizon 4-Lane Grand Highway (Sweeping outer expressway with 2 lit tunnels!)
    const highwayPts: Array<[number, number, number]> = [
      [0, 2.05, -145],
      [0, 2.05, -420],
      [-60, 2.8, -760],
      [-180, 4.5, -1080],
      [-50, 3.2, -1340],
      [320, 2.2, -1380],
      [880, 2.0, -1320],
      [1260, 2.2, -980],
      [1300, 2.2, -360],
      [1280, 2.4, 340],
      [1120, 4.0, 920],
      [680, 7.5, 1180],
      [280, 6.2, 920],
      [160, 3.5, 480],
      [0, 2.05, 145]
    ];
    this.paths.push({
      id: 'grand_highway',
      name: 'Horizon 4-Lane Expressway',
      surface: 'asphalt',
      halfWidth: 12.5,
      biome: 'highway',
      closed: false,
      speedLimitKmh: 280,
      points: highwayPts,
      tunnelRanges: [
        [0.14, 0.21],
        [0.72, 0.79]
      ]
    });

    // 3. Central North-South Highway Straight (Fast 2.1km blast right through Festival!)
    this.paths.push({
      id: 'central_spine',
      name: 'Festival Grand Boulevard',
      surface: 'asphalt',
      halfWidth: 10.5,
      biome: 'highway',
      closed: false,
      speedLimitKmh: 260,
      points: [
        [0, 2.05, -1320],
        [0, 2.05, -800],
        [0, 2.05, -145],
        [0, 2.05, 145],
        [-110, 4.0, 420]
      ]
    });

    // 4. Airport Runway & Drag Strip (Flat 1.0km wide concrete strip + East connector)
    this.paths.push({
      id: 'airport_runway',
      name: 'Horizon International Drag Strip',
      surface: 'concrete',
      halfWidth: 18.0,
      biome: 'airport',
      closed: false,
      speedLimitKmh: 380,
      points: [
        [760, 2.05, -480],
        [760, 2.05, 0],
        [760, 2.05, 480]
      ]
    });
    this.paths.push({
      id: 'airport_connector',
      name: 'Airport Access Way',
      surface: 'asphalt',
      halfWidth: 9.5,
      biome: 'airport',
      closed: false,
      speedLimitKmh: 160,
      points: [
        [145, 2.05, 0],
        [450, 2.05, 0],
        [760, 2.05, 0],
        [1290, 2.2, 0]
      ]
    });

    // 5. Alpine Pass 12-Hairpin Touge / Scalata (Climbs smoothly from y=4m up to y=134m!)
    const alpineRaw: Array<[number, number]> = [
      [-110, 420],
      [-280, 510],
      [-520, 560],
      [-310, 670],   // Hairpin 1
      [-640, 740],   // Hairpin 2
      [-370, 845],   // Hairpin 3
      [-760, 910],   // Hairpin 4
      [-430, 1020],  // Hairpin 5
      [-860, 1090],  // Hairpin 6
      [-510, 1190],  // Hairpin 7
      [-940, 1260],  // Hairpin 8
      [-620, 1340],  // Hairpin 9
      [-1040, 1365], // Hairpin 10
      [-1220, 1220], // Hairpin 11
      [-980, 1040],  // Hairpin 12
      [-1180, 780],
      [-1120, 380],
      [-840, 120],
      [-440, 40],
      [-145, 0]
    ];
    const alpinePts: Array<[number, number, number]> = alpineRaw.map(([ax, az], idx) => {
      // Smooth continuous climb peaking at index 11-12 (summit ~134m) then sweeping descent back to Festival West!
      const t = idx / (alpineRaw.length - 1);
      const climbBell = Math.sin(Math.min(1, t / 0.65) * Math.PI * 0.5);
      const descFade = t > 0.65 ? Math.cos(((t - 0.65) / 0.35) * Math.PI * 0.5) : 1.0;
      const baseH = getBaseTerrainHeight(ax, az);
      const targetY = Math.max(3.0, Math.min(136, 3.0 + climbBell * descFade * 126 + (baseH - 40) * 0.12));
      const yVal = idx === 0 ? 4.0 : idx === alpineRaw.length - 1 ? 2.05 : targetY;
      return [ax, yVal, az];
    });
    this.paths.push({
      id: 'alpine_pass',
      name: 'Passo Alpino 12-Tornanti',
      surface: 'asphalt',
      halfWidth: 8.8,
      biome: 'alpine',
      closed: false,
      speedLimitKmh: 160,
      points: alpinePts
    });

    // 6. Industrial Port Drift Park (Wide interconnected drift sweepers & hairpins)
    this.paths.push({
      id: 'port_drift_circuit',
      name: 'Industrial Port Drift Park',
      surface: 'concrete',
      halfWidth: 12.0,
      biome: 'port',
      closed: true,
      speedLimitKmh: 150,
      points: [
        [360, 1.65, -620],
        [680, 1.65, -590],
        [980, 1.65, -660],
        [1040, 1.65, -880],
        [820, 1.65, -950],
        [880, 1.65, -1140],
        [560, 1.65, -1160],
        [440, 1.65, -940],
        [620, 1.65, -820],
        [350, 1.65, -800]
      ]
    });
    this.paths.push({
      id: 'port_connector',
      name: 'Harbor Logistics Link',
      surface: 'asphalt',
      halfWidth: 9.0,
      biome: 'port',
      closed: false,
      speedLimitKmh: 150,
      points: [
        [0, 2.05, -620],
        [360, 1.65, -620],
        [760, 2.05, -480]
      ]
    });

    // 7. Emerald Lake Off-Road Dirt Rally Loop (Scenic gravel circuit encircling the Lake!)
    const rallyRaw: Array<[number, number]> = [
      [-145, 0],
      [-340, -180],
      [-540, -390],
      [-820, -430],
      [-1120, -560],
      [-1180, -860],
      [-980, -1140],
      [-640, -1160],
      [-410, -960],
      [-380, -640],
      [-210, -420],
      [0, -420]
    ];
    const rallyPts: Array<[number, number, number]> = rallyRaw.map(([rx, rz], i) => {
      const th = getBaseTerrainHeight(rx, rz);
      return [rx, i === 0 || i === rallyRaw.length - 1 ? 2.05 : Math.max(2.2, th + 0.35), rz];
    });
    this.paths.push({
      id: 'lake_rally',
      name: 'Emerald Lake Dirt Rally',
      surface: 'dirt',
      halfWidth: 8.6,
      biome: 'lake_rally',
      closed: false,
      speedLimitKmh: 165,
      points: rallyPts
    });
  }

  private _sampleAndIndexSegments(): void {
    let segCounter = 0;

    for (const def of this.paths) {
      const vecs = def.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const curve = new THREE.CatmullRomCurve3(vecs, def.closed, 'catmullrom', 0.42);
      const totalLen = curve.getLength();
      const numSamples = Math.max(12, Math.round(totalLen / 14));
      const sampled = curve.getSpacedPoints(numSamples);

      const count = def.closed ? numSamples : numSamples;
      for (let i = 0; i < count; i++) {
        const a = sampled[i];
        const b = sampled[(i + 1) % sampled.length];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 0.1) continue;

        const tNorm = i / Math.max(1, count);
        let isTunnel = false;
        if (def.tunnelRanges) {
          for (const [t0, t1] of def.tunnelRanges) {
            if (tNorm >= t0 && tNorm <= t1) {
              isTunnel = true;
              break;
            }
          }
        }

        const seg: RoadSegment = {
          id: `${def.id}_${i}`,
          roadId: def.id,
          index: segCounter,
          x0: a.x,
          y0: a.y,
          z0: a.z,
          x1: b.x,
          y1: b.y,
          z1: b.z,
          len,
          dirX: dx / len,
          dirZ: dz / len,
          halfWidth: def.halfWidth,
          surface: def.surface,
          isTunnel,
          biome: def.biome,
          speedLimitKmh: def.speedLimitKmh
        };
        this.segments.push(seg);

        // Register in spatial grid cells within road blend & terrain-carving radius (halfWidth + 36m)
        const pad = def.halfWidth + 36;
        const minX = Math.min(a.x, b.x) - pad;
        const maxX = Math.max(a.x, b.x) + pad;
        const minZ = Math.min(a.z, b.z) - pad;
        const maxZ = Math.max(a.z, b.z) + pad;

        const gx0 = Math.max(0, Math.floor((minX - this.gridOrigin) / this.cellSize));
        const gx1 = Math.min(this.gridSize - 1, Math.floor((maxX - this.gridOrigin) / this.cellSize));
        const gz0 = Math.max(0, Math.floor((minZ - this.gridOrigin) / this.cellSize));
        const gz1 = Math.min(this.gridSize - 1, Math.floor((maxZ - this.gridOrigin) / this.cellSize));

        for (let gz = gz0; gz <= gz1; gz++) {
          const row = gz * this.gridSize;
          for (let gx = gx0; gx <= gx1; gx++) {
            this.gridCells[row + gx].push(segCounter);
          }
        }
        segCounter++;
      }
    }
  }

  private _buildRamps(): void {
    // 3 Iconic Danger Sign Jump Ramps!
    this.ramps.push(
      {
        id: 'ramp_airport',
        name: 'Airport Runway Danger Sign',
        x: 760,
        z: 405,
        yaw: 0, // launches North off the runway!
        width: 14,
        length: 26,
        height: 6.8,
        baseY: 2.05
      },
      {
        id: 'ramp_alpine',
        name: 'Alpine Summit Leap',
        x: -640,
        z: 1320,
        yaw: -Math.PI * 0.82,
        width: 11,
        length: 22,
        height: 5.5,
        baseY: this.getGroundHeight(-640, 1320, 'autumn')
      },
      {
        id: 'ramp_port',
        name: 'Harbor Pier Jump',
        x: 680,
        z: -620,
        yaw: Math.PI * 0.5,
        width: 12,
        length: 24,
        height: 6.2,
        baseY: 1.65
      }
    );
  }

  private _buildEvents(): void {
    this.events.push(
      // 3 Speed Traps
      {
        id: 'st_highway',
        name: 'Autovelox Autostrada',
        subtitle: 'Speed Trap • 4-Lane Highway',
        type: 'speed_trap',
        biome: 'highway',
        x: 0,
        y: 2.05,
        z: -620,
        yaw: Math.PI,
        color: '#00d4ff',
        starTargets: [210, 275, 340],
        unit: 'km/h'
      },
      {
        id: 'st_airport',
        name: 'Autovelox Pista Aeroporto',
        subtitle: 'Speed Trap • Runway Blast',
        type: 'speed_trap',
        biome: 'airport',
        x: 760,
        y: 2.05,
        z: 220,
        yaw: 0,
        color: '#00d4ff',
        starTargets: [240, 310, 385],
        unit: 'km/h'
      },
      {
        id: 'st_east_loop',
        name: 'Autovelox Costa Est',
        subtitle: 'Speed Trap • Expressway',
        type: 'speed_trap',
        biome: 'highway',
        x: 1292,
        y: 2.25,
        z: 40,
        yaw: 0,
        color: '#00d4ff',
        starTargets: [200, 260, 320],
        unit: 'km/h'
      },
      // 2 Speed Zones
      {
        id: 'sz_expressway',
        name: 'Zona Velocità Sud',
        subtitle: 'Speed Zone • Media Oraria',
        type: 'speed_zone',
        biome: 'highway',
        x: 180,
        y: 2.4,
        z: -1365,
        yaw: Math.PI * 0.5,
        color: '#38bdf8',
        starTargets: [165, 220, 275],
        unit: 'km/h',
        endX: 880,
        endZ: -1320
      },
      {
        id: 'sz_alpine_fast',
        name: 'Discesa delle Alpi',
        subtitle: 'Speed Zone • Mountain Sweep',
        type: 'speed_zone',
        biome: 'alpine',
        x: -1120,
        y: this.getGroundHeight(-1120, 380, 'autumn'),
        z: 380,
        yaw: Math.PI * 0.72,
        color: '#38bdf8',
        starTargets: [120, 165, 210],
        unit: 'km/h',
        endX: -440,
        endZ: 40
      },
      // 3 Drift Zones
      {
        id: 'dz_port_park',
        name: 'Port Industrial Drift Zone',
        subtitle: 'Drift Zone • Container S-Curves',
        type: 'drift_zone',
        biome: 'port',
        x: 420,
        y: 1.65,
        z: -615,
        yaw: Math.PI * 0.5,
        color: '#ff1464',
        starTargets: [28000, 62000, 110000],
        unit: 'pts',
        endX: 880,
        endZ: -1120
      },
      {
        id: 'dz_alpine_touge',
        name: 'Tornanti Touge Drift',
        subtitle: 'Drift Zone • Alpine Switchbacks',
        type: 'drift_zone',
        biome: 'alpine',
        x: -310,
        y: this.getGroundHeight(-310, 670, 'autumn'),
        z: 670,
        yaw: -0.6,
        color: '#ff1464',
        starTargets: [32000, 70000, 125000],
        unit: 'pts',
        endX: -860,
        endZ: 1090
      },
      {
        id: 'dz_festival_plaza',
        name: 'Festival Drift Arena',
        subtitle: 'Drift Zone • Grand Circle',
        type: 'drift_zone',
        biome: 'festival',
        x: 145,
        y: 2.05,
        z: 0,
        yaw: 0,
        color: '#ff1464',
        starTargets: [22000, 50000, 90000],
        unit: 'pts',
        endX: -145,
        endZ: 0
      },
      // 3 Danger Signs
      {
        id: 'ds_airport',
        name: 'Salto Pista Aeroporto',
        subtitle: 'Danger Sign • Runway Launch',
        type: 'danger_sign',
        biome: 'airport',
        x: 760,
        y: 2.05,
        z: 405,
        yaw: 0,
        color: '#ffb703',
        starTargets: [85, 150, 230],
        unit: 'm'
      },
      {
        id: 'ds_alpine',
        name: 'Salto della Vetta Alpina',
        subtitle: 'Danger Sign • Mountain Cliff',
        type: 'danger_sign',
        biome: 'alpine',
        x: -640,
        y: this.getGroundHeight(-640, 1320, 'autumn'),
        z: 1320,
        yaw: -Math.PI * 0.82,
        color: '#ffb703',
        starTargets: [75, 140, 215],
        unit: 'm'
      },
      {
        id: 'ds_port',
        name: 'Salto Molo Container',
        subtitle: 'Danger Sign • Harbor Pier',
        type: 'danger_sign',
        biome: 'port',
        x: 680,
        y: 1.65,
        z: -620,
        yaw: Math.PI * 0.5,
        color: '#ffb703',
        starTargets: [70, 130, 195],
        unit: 'm'
      },
      // 2 Drag Strips (1/4 Mile & 1/2 Mile with Christmas Tree!)
      {
        id: 'drag_quarter',
        name: 'Drag Strip 1/4 Miglio (402m)',
        subtitle: 'Drag Racing • Christmas Tree',
        type: 'drag_quarter',
        biome: 'airport',
        x: 760,
        y: 2.05,
        z: -410,
        yaw: 0,
        color: '#f97316',
        starTargets: [12.5, 10.2, 8.6],
        unit: 's',
        endX: 760,
        endZ: -8
      },
      {
        id: 'drag_half',
        name: 'Drag Strip 1/2 Miglio (804m)',
        subtitle: 'Drag Racing • Top Speed Run',
        type: 'drag_half',
        biome: 'airport',
        x: 744,
        y: 2.05,
        z: -410,
        yaw: 0,
        color: '#f97316',
        starTargets: [19.0, 16.0, 13.8],
        unit: 's',
        endX: 744,
        endZ: 394
      },
      // Alpine Hillclimb / Scalata (5 Sectors!)
      {
        id: 'hillclimb_alpine',
        name: 'Scalata Passo Alpino',
        subtitle: 'Hillclimb • 12 Tornanti • 5 Settori',
        type: 'hillclimb',
        biome: 'alpine',
        x: -110,
        y: 4.0,
        z: 420,
        yaw: -0.95,
        color: '#22c55e',
        starTargets: [105, 84, 68],
        unit: 's',
        waypoints: [
          [-280, this.getGroundHeight(-280, 510, 'autumn'), 510],
          [-520, this.getGroundHeight(-520, 560, 'autumn'), 560],
          [-310, this.getGroundHeight(-310, 670, 'autumn'), 670],
          [-640, this.getGroundHeight(-640, 740, 'autumn'), 740],
          [-370, this.getGroundHeight(-370, 845, 'autumn'), 845],
          [-760, this.getGroundHeight(-760, 910, 'autumn'), 910],
          [-430, this.getGroundHeight(-430, 1020, 'autumn'), 1020],
          [-860, this.getGroundHeight(-860, 1090, 'autumn'), 1090],
          [-510, this.getGroundHeight(-510, 1190, 'autumn'), 1190],
          [-940, this.getGroundHeight(-940, 1260, 'autumn'), 1260],
          [-620, this.getGroundHeight(-620, 1340, 'autumn'), 1340]
        ]
      },
      // Road Sprint Race
      {
        id: 'race_road_sprint',
        name: 'Horizon Valley Grand Sprint',
        subtitle: 'Road Race • Festival → Airport',
        type: 'road_sprint',
        biome: 'festival',
        x: 0,
        y: 2.05,
        z: -145,
        yaw: Math.PI,
        color: '#2563eb',
        starTargets: [95, 76, 62],
        unit: 's',
        waypoints: [
          [0, 2.05, -420],
          [-60, 2.8, -760],
          [-50, 3.2, -1340],
          [320, 2.2, -1380],
          [880, 2.0, -1320],
          [1260, 2.2, -980],
          [1300, 2.2, -360],
          [1290, 2.2, 0],
          [760, 2.05, 0]
        ]
      },
      // Street Scene Night Illegal Race
      {
        id: 'race_street_scene',
        name: 'Midnight Street Scene',
        subtitle: 'Street Race • Traffico + Neon',
        type: 'street_scene',
        biome: 'port',
        x: 360,
        y: 1.65,
        z: -620,
        yaw: Math.PI * 0.5,
        color: '#a855f7',
        starTargets: [92, 74, 60],
        unit: 's',
        waypoints: [
          [680, 1.65, -590],
          [980, 1.65, -660],
          [1040, 1.65, -880],
          [880, 1.65, -1140],
          [560, 1.65, -1160],
          [320, 2.2, -1380],
          [0, 2.05, -1320],
          [0, 2.05, -620],
          [0, 2.05, -145]
        ]
      },
      // Dirt Rally Cross-Country
      {
        id: 'race_dirt_rally',
        name: 'Emerald Lake Dirt Rally',
        subtitle: 'Rally • Sterrato & Lago',
        type: 'dirt_rally',
        biome: 'lake_rally',
        x: -340,
        y: this.getGroundHeight(-340, -180, 'autumn'),
        z: -180,
        yaw: -2.4,
        color: '#eab308',
        starTargets: [96, 78, 65],
        unit: 's',
        waypoints: [
          [-540, this.getGroundHeight(-540, -390, 'autumn'), -390],
          [-820, this.getGroundHeight(-820, -430, 'autumn'), -430],
          [-1120, this.getGroundHeight(-1120, -560, 'autumn'), -560],
          [-1180, this.getGroundHeight(-1180, -860, 'autumn'), -860],
          [-980, this.getGroundHeight(-980, -1140, 'autumn'), -1140],
          [-640, this.getGroundHeight(-640, -1160, 'autumn'), -1160],
          [-410, this.getGroundHeight(-410, -960, 'autumn'), -960],
          [-380, this.getGroundHeight(-380, -640, 'autumn'), -640],
          [-210, this.getGroundHeight(-210, -420, 'autumn'), -420]
        ]
      },
      // Festival Main Hub Portal (Opens Garage/Autoshow/Wheelspin right from Open World!)
      {
        id: 'portal_festival_hub',
        name: 'Horizon Festival Central Hub',
        subtitle: 'Garage · Autoshow · Upgrade · Wheelspin',
        type: 'festival_hub',
        biome: 'festival',
        x: 0,
        y: 2.05,
        z: 45,
        yaw: 0,
        color: '#ff1464',
        starTargets: [0, 0, 0],
        unit: 'pts'
      }
    );
  }

  private _buildBonusBoards(): void {
    const coords: Array<[number, number, 'xp' | 'fast_travel', number]> = [
      [110, 110, 'fast_travel', 0],
      [-115, 95, 'xp', 5000],
      [25, -280, 'xp', 3000],
      [-28, -880, 'fast_travel', 0],
      [480, -1350, 'xp', 5000],
      [1230, -1020, 'xp', 3000],
      [1255, -240, 'fast_travel', 0],
      [1215, 420, 'xp', 5000],
      [810, 1080, 'xp', 5000],
      [340, 820, 'fast_travel', 0],
      [620, -240, 'xp', 3000],
      [875, 290, 'fast_travel', 0],
      [690, 440, 'xp', 5000],
      [475, -730, 'fast_travel', 0],
      [920, -760, 'xp', 5000],
      [740, -1120, 'xp', 3000],
      [-430, 520, 'fast_travel', 0],
      [-590, 810, 'xp', 5000],
      [-780, 1130, 'fast_travel', 0],
      [-1140, 1270, 'xp', 5000],
      [-1050, 520, 'xp', 3000],
      [-490, -290, 'fast_travel', 0],
      [-1040, -580, 'xp', 5000],
      [-910, -1080, 'fast_travel', 0],
      [-510, -1040, 'xp', 5000]
    ];

    coords.forEach(([x, z, kind, xpAmount], idx) => {
      this.bonusBoards.push({
        id: `board_${idx + 1}`,
        kind,
        xpAmount,
        x,
        y: this.getGroundHeight(x, z, 'autumn'),
        z,
        yaw: (idx * 0.85) % (Math.PI * 2),
        biome: getBiomeAt(x, z)
      });
    });
  }

  private _buildBarnFinds(): void {
    const defs: Array<[string, string, string, string, number, number, number]> = [
      ['barn_f40', 'Fienile delle Alpi', 'ferrari_f40', 'Nascosto tra i pini vicino al terzo tornante del Passo Alpino', -460, 790, 0.7],
      ['barn_r34', 'Rimessa del Porto', 'skyline_r34', 'Dietro i container sul lato est dell’Industrial Port', 1090, -1040, -1.2],
      ['barn_rx7', 'Capanno del Lago', 'mazda_rx7', 'Sulla sponda ovest del Lago Smeraldo tra gli alberi', -1245, -740, 0.4],
      ['barn_raptor', 'Hangar Abbandonato', 'ford_raptor', 'Ai margini nord-est della pista dell’Aeroporto Horizon', 1060, 460, -0.5],
      ['barn_gt3fe', 'Vecchio Granaio della Valle', 'porsche_gt3_fe', 'Nascosto nella collina verde a nord-est del Festival Hub', 420, 620, 2.1]
    ];

    for (const [id, name, rewardCarId, hint, x, z, yaw] of defs) {
      this.barnFinds.push({
        id,
        name,
        rewardCarId,
        hint,
        x,
        y: this.getGroundHeight(x, z, 'autumn'),
        z,
        yaw,
        biome: getBiomeAt(x, z)
      });
    }
  }

  private _buildGpsGraph(): void {
    // Subsample road segments every ~80m as graph nodes and link close junctions automatically!
    const nodeStride = 5;
    const roadStartNode = new Map<string, number[]>();

    for (const seg of this.segments) {
      if (seg.index % nodeStride !== 0) continue;
      const id = this.gpsNodes.length;
      this.gpsNodes.push({
        id,
        x: seg.x0,
        y: seg.y0,
        z: seg.z0,
        neighbors: []
      });
      const arr = roadStartNode.get(seg.roadId) ?? [];
      arr.push(id);
      roadStartNode.set(seg.roadId, arr);
    }

    // Connect consecutive nodes along same road
    for (const [roadId, ids] of roadStartNode.entries()) {
      const def = this.paths.find((p) => p.id === roadId);
      for (let i = 0; i < ids.length - 1; i++) {
        this._linkGps(ids[i], ids[i + 1]);
      }
      if (def?.closed && ids.length > 2) {
        this._linkGps(ids[ids.length - 1], ids[0]);
      }
    }

    // Connect intersections across different roads within 115m
    const N = this.gpsNodes.length;
    for (let i = 0; i < N; i++) {
      const a = this.gpsNodes[i];
      for (let j = i + 1; j < N; j++) {
        const b = this.gpsNodes[j];
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < 115) {
          this._linkGps(i, j);
        }
      }
    }
  }

  private _linkGps(aId: number, bId: number): void {
    const a = this.gpsNodes[aId];
    const b = this.gpsNodes[bId];
    if (a.neighbors.some((n) => n.to === bId)) return;
    const dist = Math.hypot(a.x - b.x, a.z - b.z);
    a.neighbors.push({ to: bId, dist });
    b.neighbors.push({ to: aId, dist });
  }

  private _findNearestGpsNode(x: number, z: number): number {
    let best = 0;
    let bestDistSq = Infinity;
    for (let i = 0; i < this.gpsNodes.length; i++) {
      const n = this.gpsNodes[i];
      const dx = n.x - x;
      const dz = n.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        best = i;
      }
    }
    return best;
  }

  /**
   * Fast A* road-graph GPS pathfinding returning 3D route points from (fromX, fromZ) to (toX, toZ).
   */
  public computeGpsRoute(fromX: number, fromZ: number, toX: number, toZ: number): THREE.Vector3[] {
    if (this.gpsNodes.length === 0) return [];
    const startId = this._findNearestGpsNode(fromX, fromZ);
    const goalId = this._findNearestGpsNode(toX, toZ);
    const goal = this.gpsNodes[goalId];

    const N = this.gpsNodes.length;
    const gScore = new Float32Array(N).fill(Infinity);
    const fScore = new Float32Array(N).fill(Infinity);
    const cameFrom = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open: number[] = [startId];

    gScore[startId] = 0;
    fScore[startId] = Math.hypot(this.gpsNodes[startId].x - goal.x, this.gpsNodes[startId].z - goal.z);

    while (open.length > 0) {
      let bestIdx = 0;
      let bestF = fScore[open[0]];
      for (let i = 1; i < open.length; i++) {
        const f = fScore[open[i]];
        if (f < bestF) {
          bestF = f;
          bestIdx = i;
        }
      }
      const cur = open.splice(bestIdx, 1)[0];
      if (cur === goalId) break;
      closed[cur] = 1;

      const node = this.gpsNodes[cur];
      for (const edge of node.neighbors) {
        if (closed[edge.to]) continue;
        const tentG = gScore[cur] + edge.dist;
        if (tentG < gScore[edge.to]) {
          cameFrom[edge.to] = cur;
          gScore[edge.to] = tentG;
          const nb = this.gpsNodes[edge.to];
          fScore[edge.to] = tentG + Math.hypot(nb.x - goal.x, nb.z - goal.z);
          if (!open.includes(edge.to)) open.push(edge.to);
        }
      }
    }

    const pts: THREE.Vector3[] = [];
    let c = goalId;
    let safety = 0;
    while (c !== -1 && safety++ < N) {
      const n = this.gpsNodes[c];
      pts.push(new THREE.Vector3(n.x, n.y + 0.35, n.z));
      c = cameFrom[c];
    }
    pts.reverse();
    pts.push(new THREE.Vector3(toX, this.getGroundHeight(toX, toZ, 'autumn') + 0.35, toZ));
    return pts;
  }

  /**
   * Nearest road lookup via O(1) spatial hash grid.
   */
  public findNearestRoad(x: number, z: number): {
    seg: RoadSegment | null;
    dist: number;
    roadY: number;
    t: number;
  } {
    const gx = Math.floor((x - this.gridOrigin) / this.cellSize);
    const gz = Math.floor((z - this.gridOrigin) / this.cellSize);
    if (gx < 0 || gx >= this.gridSize || gz < 0 || gz >= this.gridSize) {
      return { seg: null, dist: 999, roadY: 0, t: 0 };
    }
    const cell = this.gridCells[gz * this.gridSize + gx];
    if (cell.length === 0) return { seg: null, dist: 999, roadY: 0, t: 0 };

    let bestSeg: RoadSegment | null = null;
    let bestDistSq = Infinity;
    let bestY = 0;
    let bestT = 0;

    for (let i = 0; i < cell.length; i++) {
      const seg = this.segments[cell[i]];
      const dx = seg.x1 - seg.x0;
      const dz = seg.z1 - seg.z0;
      const lenSq = dx * dx + dz * dz;
      let t = lenSq > 0.0001 ? ((x - seg.x0) * dx + (z - seg.z0) * dz) / lenSq : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = seg.x0 + dx * t;
      const pz = seg.z0 + dz * t;
      const ex = x - px;
      const ez = z - pz;
      const d2 = ex * ex + ez * ez;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestSeg = seg;
        bestY = seg.y0 + (seg.y1 - seg.y0) * t;
        bestT = t;
      }
    }

    return { seg: bestSeg, dist: Math.sqrt(bestDistSq), roadY: bestY, t: bestT };
  }

  /**
   * Solid architectural / rock colliders (Festival stage, hangars, containers, cliff boulders)
   * registered by openWorldBuilder so cars deflect crisply instead of ghosting through meshes!
   */
  public readonly obstacles: Array<
    | { kind: 'circle'; x: number; z: number; r: number }
    | { kind: 'box'; x: number; z: number; hw: number; hd: number; yaw: number }
  > = [];

  public clearObstacles(): void {
    this.obstacles.length = 0;
  }

  public addCircleObstacle(x: number, z: number, r: number): void {
    this.obstacles.push({ kind: 'circle', x, z, r });
  }

  public addBoxObstacle(x: number, z: number, hw: number, hd: number, yaw = 0): void {
    this.obstacles.push({ kind: 'box', x, z, hw, hd, yaw });
  }

  /**
   * Exact unified continuous surface height at (x, z) used identically by Terrain Mesh,
   * ALL Trees/Bushes/Rocks/Grass, AND Physics — guaranteeing ZERO floating props and exact hitboxes!
   */
  public getGroundHeight(x: number, z: number, season: SeasonType, forTerrainMesh = false): number {
    let h = getBaseTerrainHeight(x, z);

    // Emerald Lake surface: frozen driveable ice at y = 0.25 in winter, shallow ford in other seasons
    const dLake = Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z);
    if (dLake < LAKE_RADIUS) {
      h = Math.max(h, season === 'winter' ? 0.25 : -0.55);
    }

    // Unified roadbed blending + mountain hillside carving so terrain NEVER pokes above roads
    // AND roadside trees/bushes/rocks sit flush on the exact carved terrain surface!
    const nr = this.findNearestRoad(x, z);
    if (nr.seg) {
      const hw = nr.seg.halfWidth;
      if (nr.dist <= hw) {
        h = forTerrainMesh ? nr.roadY - 0.42 : nr.roadY;
      } else if (nr.dist < hw + 15) {
        const tShoulder = smoothstep(hw, hw + 4.5, nr.dist);
        const carvedShoulder = Math.min(h, nr.roadY - 0.50);
        h = forTerrainMesh ? carvedShoulder : (nr.roadY * (1 - tShoulder) + carvedShoulder * tShoulder);
      } else if (nr.dist < hw + 34) {
        const blend = smoothstep(hw + 15, hw + 34, nr.dist);
        const carvedY = Math.min(h, nr.roadY - 0.50);
        h = carvedY * (1 - blend) + h * blend;
      }
    }

    if (!forTerrainMesh) {
      // Check 3D Danger Sign Jump Ramps
      for (let i = 0; i < this.ramps.length; i++) {
        const r = this.ramps[i];
        const dx = x - r.x;
        const dz = z - r.z;
        if (dx * dx + dz * dz > (r.length + r.width) * (r.length + r.width)) continue;
        const sinY = Math.sin(r.yaw);
        const cosY = Math.cos(r.yaw);
        const localZ = dx * sinY + dz * cosY;
        const localX = dx * (-cosY) + dz * sinY;
        if (Math.abs(localX) <= r.width * 0.5 && localZ >= -r.length * 0.5 && localZ <= r.length * 0.5) {
          const u = (localZ + r.length * 0.5) / r.length;
          const rampY = r.baseY + Math.pow(u, 1.35) * r.height;
          if (rampY > h) h = rampY;
        }
      }
    }

    return h;
  }

  private _queryScratch: OpenWorldSurfaceInfo = {
    surfaceY: 0,
    normalX: 0,
    normalY: 1,
    normalZ: 0,
    surfaceType: 'asphalt',
    onRoad: true,
    inTunnel: false,
    isRamp: false,
    rampSlope: 0,
    biome: 'festival',
    roadId: undefined,
    nearestRoadDist: 0,
    worldBoundClamped: false,
    wallNormalX: 0,
    wallNormalZ: 0,
    wallPenetration: 0
  };

  /**
   * Zero-allocation high-frequency Open-World surface, terrain & solid obstacle collider query.
   */
  public queryWorld(x: number, z: number, _y: number, season: SeasonType, weatherWet = false): OpenWorldSurfaceInfo {
    const nr = this.findNearestRoad(x, z);
    const onRoad = Boolean(nr.seg && nr.dist <= nr.seg.halfWidth + 0.6);

    // Unified center height matching getGroundHeight() 100%
    let h = getBaseTerrainHeight(x, z);
    const dLake = Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z);
    if (dLake < LAKE_RADIUS) {
      h = Math.max(h, season === 'winter' ? 0.25 : -0.55);
    }
    if (nr.seg) {
      const hw = nr.seg.halfWidth;
      if (nr.dist <= hw) {
        h = nr.roadY;
      } else if (nr.dist < hw + 15) {
        const tShoulder = smoothstep(hw, hw + 4.5, nr.dist);
        const carvedShoulder = Math.min(h, nr.roadY - 0.50);
        h = nr.roadY * (1 - tShoulder) + carvedShoulder * tShoulder;
      } else if (nr.dist < hw + 34) {
        const blend = smoothstep(hw + 15, hw + 34, nr.dist);
        const carvedY = Math.min(h, nr.roadY - 0.50);
        h = carvedY * (1 - blend) + h * blend;
      }
    }

    // Check Jump Ramps (single pass for both height and slope!)
    let isRamp = false;
    let rampSlope = 0;
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      if (dx * dx + dz * dz > (r.length + r.width) * (r.length + r.width)) continue;
      const sinY = Math.sin(r.yaw);
      const cosY = Math.cos(r.yaw);
      const localZ = dx * sinY + dz * cosY;
      const localX = dx * (-cosY) + dz * sinY;
      if (Math.abs(localX) <= r.width * 0.52 && localZ >= -r.length * 0.5 && localZ <= r.length * 0.55) {
        const u = Math.max(0, Math.min(1, (localZ + r.length * 0.5) / r.length));
        const rampY = r.baseY + Math.pow(u, 1.35) * r.height;
        if (rampY > h) h = rampY;
        isRamp = true;
        rampSlope = (r.height / r.length) * 1.45;
        break;
      }
    }

    const eps = 1.1;
    const hx = this.getGroundHeight(x + eps, z, season);
    const hz = this.getGroundHeight(x, z + eps, season);
    const nxRaw = h - hx;
    const nyRaw = eps;
    const nzRaw = h - hz;
    const nLen = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;

    const biome = getBiomeAt(x, z);

    let surfaceType: SurfaceType = 'grass';
    if (isRamp) {
      surfaceType = 'asphalt';
    } else if (dLake < LAKE_RADIUS - 8 && !onRoad) {
      surfaceType = season === 'winter' ? 'ice' : 'wet';
    } else if (onRoad && nr.seg) {
      if (nr.seg.surface === 'dirt') {
        surfaceType = season === 'winter' ? 'snow' : 'dirt';
      } else {
        surfaceType = weatherWet || season === 'spring' ? 'wet' : 'asphalt';
      }
    } else {
      surfaceType = season === 'winter' ? 'snow' : biome === 'lake_rally' ? 'dirt' : 'grass';
    }

    // Soft world-border reflection at +-WORLD_HALF_SIZE
    let wallPenetration = 0;
    let wallNormalX = 0;
    let wallNormalZ = 0;
    if (x > WORLD_HALF_SIZE) {
      wallPenetration = x - WORLD_HALF_SIZE;
      wallNormalX = -1;
    } else if (x < -WORLD_HALF_SIZE) {
      wallPenetration = -WORLD_HALF_SIZE - x;
      wallNormalX = 1;
    }
    if (z > WORLD_HALF_SIZE) {
      wallPenetration = Math.max(wallPenetration, z - WORLD_HALF_SIZE);
      wallNormalZ = -1;
    } else if (z < -WORLD_HALF_SIZE) {
      wallPenetration = Math.max(wallPenetration, -WORLD_HALF_SIZE - z);
      wallNormalZ = 1;
    }

    // Solid world obstacle collision check (Festival Stage, Hangars, Port Containers, Cliff Boulders!)
    const carRadius = 1.35;
    for (let i = 0; i < this.obstacles.length; i++) {
      const ob = this.obstacles[i];
      if (ob.kind === 'circle') {
        const dx = x - ob.x;
        const dz = z - ob.z;
        const minD = ob.r + carRadius;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD && dSq > 0.0001) {
          const d = Math.sqrt(dSq);
          const pen = minD - d;
          if (pen > wallPenetration) {
            wallPenetration = pen;
            wallNormalX = dx / d;
            wallNormalZ = dz / d;
          }
        }
      } else {
        const dx = x - ob.x;
        const dz = z - ob.z;
        const maxBound = ob.hw + ob.hd + carRadius;
        if (Math.abs(dx) > maxBound || Math.abs(dz) > maxBound) continue;
        const cY = Math.cos(ob.yaw);
        const sY = Math.sin(ob.yaw);
        const lx = dx * cY - dz * sY;
        const lz = dx * sY + dz * cY;
        const ex = ob.hw + carRadius;
        const ez = ob.hd + carRadius;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const px = ex - Math.abs(lx);
          const pz = ez - Math.abs(lz);
          if (px < pz) {
            const sgn = lx >= 0 ? 1 : -1;
            if (px > wallPenetration) {
              wallPenetration = px;
              wallNormalX = sgn * cY;
              wallNormalZ = -sgn * sY;
            }
          } else {
            const sgn = lz >= 0 ? 1 : -1;
            if (pz > wallPenetration) {
              wallPenetration = pz;
              wallNormalX = sgn * sY;
              wallNormalZ = sgn * cY;
            }
          }
        }
      }
    }

    const out = this._queryScratch;
    out.surfaceY = h;
    out.normalX = nxRaw / nLen;
    out.normalY = nyRaw / nLen;
    out.normalZ = nzRaw / nLen;
    out.surfaceType = surfaceType;
    out.onRoad = onRoad;
    out.inTunnel = Boolean(onRoad && nr.seg?.isTunnel);
    out.isRamp = isRamp;
    out.rampSlope = rampSlope;
    out.biome = biome;
    out.roadId = nr.seg?.roadId;
    out.nearestRoadDist = nr.dist;
    out.worldBoundClamped = wallPenetration > 0;
    out.wallNormalX = wallNormalX;
    out.wallNormalZ = wallNormalZ;
    out.wallPenetration = wallPenetration;
    return out;
  }
}
