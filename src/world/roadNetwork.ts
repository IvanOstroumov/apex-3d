/**
 * APEX HORIZON 3.0 — Seamless 5.5×5.5 km Open World "HORIZON VALLEY EXPANDED"
 * - 10 Distinct Biomes: Festival, 4-Lane Highway, Airport Drag, Alpine Pass, Industrial Port,
 *   Emerald Lake, Coastal City & Neon Downtown, Mediterranean Coast & 800m Suspension Bridge,
 *   Red Canyon & Baja Desert, Horizon Stunt Stadium & Autodromo
 * - O(1) Spatial Hash Grids for BOTH Roads (25m cells) AND Static World Colliders (40m cells)
 * - True Multi-Level Elevated Deck Support (Downtown Multi-Story Gymkhana Parking Garage!)
 * - True Elevated Ocean Suspension Bridge (isBridge flag prevents seabed terrain pulling!)
 * - 32 Open-World Events incl. 18.4 km "THE GOLIATH", Forzathon Live, 40 Bonus Boards,
 *   7 Hidden Barn Finds, 4 Purchasable Player Houses & Full A* GPS Road Graph
 */
import * as THREE from 'three';
import type { SeasonType, SurfaceType } from '../core/types';
import type { OpenWorldSurfaceInfo } from '../sim/physics';
import { PLAYER_HOUSES, type PlayerHouseCatalogItem } from '../core/progression';

export const WORLD_HALF_SIZE = 2750; // Playable 5.5km x 5.5km (visual terrain out to ±3.0km)
export const LAKE_CENTER_X = -780;
export const LAKE_CENTER_Z = -760;
export const LAKE_RADIUS = 235;
export const LAKE_WATER_Y = 0.0;

// Mediterranean Sea (Southern Coastal Expansion)
export const SEA_SHORE_Z = -1760;
export const SEA_WATER_Y = 0.0;

// Horizon Stunt Stadium Center
export const STADIUM_CENTER_X = 1220;
export const STADIUM_CENTER_Z = 1940;
export const STADIUM_RADIUS = 162;

// Downtown Multi-Story Gymkhana Parking Garage
export const GARAGE_CENTER_X = 2080;
export const GARAGE_CENTER_Z = 240;
export const GARAGE_ROOF_Y = 10.4;

export type BiomeId =
  | 'festival'
  | 'highway'
  | 'airport'
  | 'alpine'
  | 'port'
  | 'lake_rally'
  | 'city'
  | 'coast'
  | 'canyon'
  | 'stadium';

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
  isBridge: boolean;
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
  bridgeRanges?: Array<[number, number]>; // normalized [t0, t1]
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

export interface ElevatedDeckDef {
  id: string;
  kind: 'deck' | 'ramp';
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yStart: number;
  yEnd: number;
  rampAxis?: 'z' | 'x'; // axis along which height ramps from yStart -> yEnd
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
  | 'goliath'
  | 'forzathon_live'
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
  starTargets: [number, number, number];
  unit: 'km/h' | 'pts' | 'm' | 's';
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

export interface WorldHouseDef extends PlayerHouseCatalogItem {
  y: number;
  biome: BiomeId;
}

export interface GpsNode {
  id: number;
  x: number;
  y: number;
  z: number;
  neighbors: Array<{ to: number; dist: number }>;
}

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
 * Pure analytical 10-biome terrain heightfield BEFORE road flattening.
 * Guarantees crisp flat Festival, Airport, Port, Coastal City & Stadium plateaus,
 * depressed Emerald Lake & Mediterranean Sea bay, towering Alpine massif, and terraced Red Canyon mesas!
 */
export function getBaseTerrainHeight(x: number, z: number): number {
  let h = 2.4 + (fbm(x, z) - 0.45) * 14.0;

  // 1. Alpine Mountain Massif in North-West (z > 320, x ∈ [-1480..420])
  const alpineNorth = smoothstep(260, 1280, z) * (1.0 - smoothstep(1820, 2450, z) * 0.45);
  const alpineEastFade = 1.0 - smoothstep(-100, 620, x);
  const alpineWestFade = smoothstep(-1680, -1180, x);
  const ridgeShape = Math.pow(alpineNorth * (0.32 + 0.68 * alpineEastFade) * alpineWestFade, 1.12);
  h += ridgeShape * 140.0 + ridgeShape * (fbm(x * 1.8, z * 1.8) - 0.4) * 32.0;

  // 2. Red Canyon & Baja Desert Terraced Mesas in Far West (x < -1360)
  const canyonMask = smoothstep(-1320, -1620, x) * (1.0 - smoothstep(-1520, -1960, z));
  if (canyonMask > 0.001) {
    const mesaNoise = fbm(x * 0.72 + 41, z * 0.72 - 19);
    // Dramatic Utah-style flat-topped sandstone terraces with a wide driveable canyon floor!
    const terrace = smoothstep(0.46, 0.56, mesaNoise) * 32.0 + smoothstep(0.64, 0.73, mesaNoise) * 38.0;
    const desertDunes = (fbm(x * 1.6, z * 1.6) - 0.45) * 9.0;
    const canyonTarget = 11.0 + terrace + desertDunes;
    h = h * (1 - canyonMask) + canyonTarget * canyonMask;
  }

  // 3. Flatten Festival Central Hub around (0, 0)
  const dFest = Math.hypot(x, z);
  const festMask = 1.0 - smoothstep(145, 295, dFest);
  h = h * (1 - festMask) + 2.0 * festMask;

  // 4. Flatten Airport Runway & Apron around x ∈ [460..1240], z ∈ [-520..520]
  const dxAir = Math.max(0, Math.abs(x - 810) - 290);
  const dzAir = Math.max(0, Math.abs(z) - 470);
  const airMask = 1.0 - smoothstep(0, 140, Math.hypot(dxAir, dzAir));
  h = h * (1 - airMask) + 2.0 * airMask;

  // 5. Flatten Industrial Port Drift Park around x ∈ [260..1120], z ∈ [-1220..-540]
  const dxPort = Math.max(0, Math.abs(x - 680) - 340);
  const dzPort = Math.max(0, Math.abs(z + 880) - 270);
  const portMask = 1.0 - smoothstep(0, 130, Math.hypot(dxPort, dzPort));
  h = h * (1 - portMask) + 1.6 * portMask;

  // 6. Flatten Coastal City & Neon Downtown plateau at East (x ∈ [1380..2580], z ∈ [-1100..1120])
  const dxCity = Math.max(0, Math.abs(x - 1960) - 560);
  const dzCity = Math.max(0, Math.abs(z) - 1020);
  const cityMask = 1.0 - smoothstep(0, 175, Math.hypot(dxCity, dzCity));
  h = h * (1 - cityMask) + 2.4 * cityMask;

  // 7. Flatten Horizon Stunt Stadium & Autodromo plateau at North-East (x ∈ [620..2020], z ∈ [1360..2480])
  const dxStad = Math.max(0, Math.abs(x - 1300) - 620);
  const dzStad = Math.max(0, Math.abs(z - 1940) - 490);
  const stadMask = 1.0 - smoothstep(0, 170, Math.hypot(dxStad, dzStad));
  h = h * (1 - stadMask) + 6.0 * stadMask;

  // 8. Carve Emerald Lake Basin at (-780, -760)
  const dLake = Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z);
  if (dLake < LAKE_RADIUS + 95) {
    const lakeCarve = 1.0 - smoothstep(LAKE_RADIUS - 25, LAKE_RADIUS + 95, dLake);
    h = h * (1 - lakeCarve) + (-4.2) * lakeCarve;
  }

  // 9. Carve Mediterranean Sea Bay along Far South (z < -1700) with natural curving shoreline & Lighthouse Cape!
  const shoreCurve =
    SEA_SHORE_Z +
    Math.sin(x * 0.0019) * 95 +
    Math.cos(x * 0.0042 + 0.6) * 45 -
    smoothstep(1250, 1780, x) * 180; // Costa Azzurra peninsula juts south slightly
  if (z < shoreCurve + 190) {
    const seaCarve = smoothstep(shoreCurve + 190, shoreCurve - 110, z);
    h = h * (1 - seaCarve) + (-5.6) * seaCarve;

    // Scenic Rocky Lighthouse Cape at (-1180, -2140)
    const dCape = Math.hypot(x + 1180, z + 2140);
    if (dCape < 250) {
      const capeMask = 1.0 - smoothstep(65, 245, dCape);
      h = h * (1 - capeMask) + (14.5 + (fbm(x * 2, z * 2) - 0.5) * 4) * capeMask;
    }
  }

  // 10. Outer Scenic Mountain Perimeter Rim beyond playable boundary (except open Southern Ocean horizon!)
  const edgeX = Math.abs(x);
  const edgeNorth = z > 0 ? z : 0;
  const landEdge = Math.max(edgeX, edgeNorth);
  if (landEdge > WORLD_HALF_SIZE - 80) {
    const rim = smoothstep(WORLD_HALF_SIZE - 80, WORLD_HALF_SIZE + 340, landEdge);
    h += rim * (98 + fbm(x * 2, z * 2) * 78);
  }

  return h;
}

export function getBiomeAt(x: number, z: number): BiomeId {
  if (Math.hypot(x, z) < 255) return 'festival';
  if (z < -1440) return 'coast';
  if (x < -1360) return 'canyon';
  if (x > 1340 && z < 1240 && z >= -1440) return 'city';
  if (x > 420 && z >= 1240) return 'stadium';
  if (x > 420 && Math.abs(z) < 540) return 'airport';
  if (x > 200 && z <= -520) return 'port';
  if (z > 320 && x < 420) return 'alpine';
  if (x < -210 && z < -140) return 'lake_rally';
  return 'highway';
}

type WorldObstacle =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'box'; x: number; z: number; hw: number; hd: number; yaw: number };

export class HorizonWorldNetwork {
  public readonly paths: RoadPathDef[] = [];
  public readonly segments: RoadSegment[] = [];
  public readonly ramps: JumpRampDef[] = [];
  public readonly elevatedDecks: ElevatedDeckDef[] = [];
  public readonly events: WorldEventDef[] = [];
  public readonly bonusBoards: BonusBoardDef[] = [];
  public readonly barnFinds: BarnFindDef[] = [];
  public readonly houses: WorldHouseDef[] = [];
  public readonly gpsNodes: GpsNode[] = [];

  // O(1) Road spatial acceleration grid: 240 x 240 cells covering [-3000, 3000] (25m per cell)
  private readonly gridSize = 240;
  private readonly cellSize = 25;
  private readonly gridOrigin = -3000;
  private readonly gridCells: number[][];

  // O(1) Static Obstacle spatial acceleration grid: 150 x 150 cells covering [-3000, 3000] (40m per cell)
  private readonly obsGridSize = 150;
  private readonly obsCellSize = 40;
  private readonly obsGridOrigin = -3000;
  private readonly obsGridCells: number[][];
  public readonly obstacles: WorldObstacle[] = [];

  // Exact baked visual terrain mesh heightfield (1:1 barycentric triangle match with Three.js PlaneGeometry -> ZERO underground clipping!)
  private terrainOrigin = -3000;
  private terrainSpan = 6000;
  private terrainCells = 0;
  private terrainHeights: Float32Array | null = null;

  public setTerrainHeightfield(origin: number, span: number, cellsPerSide: number, heights: Float32Array): void {
    this.terrainOrigin = origin;
    this.terrainSpan = span;
    this.terrainCells = cellsPerSide;
    this.terrainHeights = heights;
  }

  /**
   * Samples the EXACT rendered Three.js PlaneGeometry triangle height at (x, z) in O(1).
   * Eliminates ANY mismatch between analytical terrain equations and tessellated landscape triangles!
   */
  public sampleVisualTerrainHeight(x: number, z: number): number | null {
    const heights = this.terrainHeights;
    const N = this.terrainCells;
    if (!heights || N <= 0) return null;
    const gx = ((x - this.terrainOrigin) / this.terrainSpan) * N;
    const gz = ((z - this.terrainOrigin) / this.terrainSpan) * N;
    const ix = Math.max(0, Math.min(N - 1, Math.floor(gx)));
    const iz = Math.max(0, Math.min(N - 1, Math.floor(gz)));
    const fx = Math.max(0, Math.min(1, gx - ix));
    const fz = Math.max(0, Math.min(1, gz - iz));
    const stride = N + 1;
    const idxA = iz * stride + ix;
    const ha = heights[idxA];           // (0, 0)
    const hd = heights[idxA + 1];       // (1, 0)
    const hb = heights[idxA + stride];  // (0, 1)
    const hc = heights[idxA + stride + 1]; // (1, 1)
    // Exact Three.js PlaneGeometry diagonal split (a-b-d for fx+fz<=1, b-c-d for fx+fz>1)
    if (fx + fz <= 1.0) {
      return ha + fx * (hd - ha) + fz * (hb - ha);
    }
    return hc + (1.0 - fx) * (hb - hc) + (1.0 - fz) * (hd - hc);
  }

  constructor() {
    this.gridCells = Array.from({ length: this.gridSize * this.gridSize }, () => []);
    this.obsGridCells = Array.from({ length: this.obsGridSize * this.obsGridSize }, () => []);
    this._buildRoadPaths();
    this._sampleAndIndexSegments();
    this._buildElevatedDecks();
    this._buildRamps();
    this._buildHouses();
    this._buildEvents();
    this._buildBonusBoards();
    this._buildBarnFinds();
    this._buildGpsGraph();
  }

  private _buildRoadPaths(): void {
    // 1. Festival Central Ring (y = 2.05)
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

    // 2. Horizon 4-Lane Grand Highway (Sweeping inner expressway with 2 lit tunnels)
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
        [0.14, 0.20],
        [0.72, 0.78]
      ]
    });

    // 3. Central North-South Highway Spine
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

    // 4. Airport Runway & Drag Strip + Connector straight through to Coastal City!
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
      name: 'Airport-Downtown Expressway',
      surface: 'asphalt',
      halfWidth: 10.0,
      biome: 'airport',
      closed: false,
      speedLimitKmh: 220,
      points: [
        [145, 2.05, 0],
        [450, 2.05, 0],
        [760, 2.05, 0],
        [1290, 2.3, 0],
        [1520, 2.4, 0]
      ]
    });

    // 5. Alpine Pass 12-Hairpin Touge + 2 Rock-Cut Tunnels (climbs to y = 134m!)
    const alpineRaw: Array<[number, number]> = [
      [-110, 420],
      [-280, 510],
      [-520, 560],
      [-310, 670],
      [-640, 740],
      [-370, 845],
      [-760, 910],
      [-430, 1020],
      [-860, 1090],
      [-510, 1190],
      [-940, 1260],
      [-620, 1340],
      [-1040, 1365],
      [-1220, 1220],
      [-980, 1040],
      [-1180, 780],
      [-1120, 380],
      [-840, 120],
      [-440, 40],
      [-145, 0]
    ];
    const alpinePts: Array<[number, number, number]> = alpineRaw.map(([ax, az], idx) => {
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
      speedLimitKmh: 165,
      points: alpinePts,
      tunnelRanges: [
        [0.19, 0.25],
        [0.71, 0.77]
      ]
    });

    // 6. Industrial Port Drift Park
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

    // 7. Emerald Lake Off-Road Dirt Rally Loop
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

    // ==================== NEW v3.0 EXPANSION BIOME ROADS ====================

    // 8. COASTAL CITY & NEON DOWNTOWN (East Grid + Ring Road, y = 2.45)
    this.paths.push({
      id: 'city_west_ave',
      name: 'Downtown West Avenue',
      surface: 'asphalt',
      halfWidth: 11.5,
      biome: 'city',
      closed: false,
      speedLimitKmh: 210,
      points: [
        [1520, 2.45, -1480],
        [1520, 2.45, -960],
        [1520, 2.45, -620],
        [1520, 2.45, 0],
        [1520, 2.45, 620],
        [1520, 2.45, 1020],
        [1480, 4.2, 1340],
        [1220, 6.05, 1520]
      ]
    });
    this.paths.push({
      id: 'city_central_blvd',
      name: 'Neon Grand Boulevard',
      surface: 'asphalt',
      halfWidth: 13.5,
      biome: 'city',
      closed: false,
      speedLimitKmh: 240,
      points: [
        [1880, 2.45, -1020],
        [1880, 2.45, -620],
        [1880, 2.45, 0],
        [1880, 2.45, 620],
        [1880, 2.45, 1020]
      ]
    });
    this.paths.push({
      id: 'city_east_corniche',
      name: 'Skyline Waterfront Boulevard',
      surface: 'asphalt',
      halfWidth: 11.5,
      biome: 'city',
      closed: false,
      speedLimitKmh: 230,
      points: [
        [1520, 2.45, -1480],
        [2020, 2.45, -1380],
        [2320, 2.45, -960],
        [2320, 2.45, -300],
        [2320, 2.45, 340],
        [2320, 2.45, 980],
        [2140, 4.4, 1480],
        [1860, 6.05, 1940]
      ]
    });
    this.paths.push({
      id: 'city_cross_south',
      name: 'Port-Downtown Avenue',
      surface: 'asphalt',
      halfWidth: 10.5,
      biome: 'city',
      closed: false,
      speedLimitKmh: 190,
      points: [
        [1280, 2.25, -620],
        [1520, 2.45, -620],
        [1880, 2.45, -620],
        [2320, 2.45, -620]
      ]
    });
    this.paths.push({
      id: 'city_cross_mid',
      name: 'Downtown Central Cross',
      surface: 'asphalt',
      halfWidth: 11.0,
      biome: 'city',
      closed: false,
      speedLimitKmh: 200,
      points: [
        [1520, 2.45, 0],
        [1880, 2.45, 0],
        [2320, 2.45, 0]
      ]
    });
    this.paths.push({
      id: 'city_cross_north',
      name: 'Uptown Neon Cross',
      surface: 'asphalt',
      halfWidth: 10.5,
      biome: 'city',
      closed: false,
      speedLimitKmh: 200,
      points: [
        [1240, 3.0, 620],
        [1520, 2.45, 620],
        [1880, 2.45, 620],
        [2320, 2.45, 620]
      ]
    });

    // 9. MEDITERRANEAN COAST & 800m SUSPENSION BRIDGE ("Ponte Orizzonte")
    this.paths.push({
      id: 'coastal_bridge_highway',
      name: 'Ponte Sospeso Orizzonte (800m)',
      surface: 'asphalt',
      halfWidth: 12.2,
      biome: 'coast',
      closed: false,
      speedLimitKmh: 340,
      points: [
        [-720, 4.2, -1620],
        [-380, 5.2, -1840],
        [-120, 12.0, -2060],
        [120, 20.5, -2090],   // West Suspension Tower
        [420, 22.8, -2095],   // Crown of 800m Main Span!
        [720, 20.5, -2090],   // East Suspension Tower
        [1020, 11.8, -2040],
        [1360, 4.2, -1820],
        [1520, 2.45, -1480]
      ],
      bridgeRanges: [[0.18, 0.80]]
    });

    // Coastal Corniche (Costa Azzurra → Lighthouse Cape → Canyon South Link)
    const coastRaw: Array<[number, number, number]> = [
      [-50, 3.2, -1340],
      [-340, 4.4, -1520],
      [-720, 4.2, -1620],
      [-1040, 7.5, -1860],
      [-1180, 14.5, -2060], // Lighthouse Cape Overlook!
      [-1360, 9.2, -1760],
      [-1680, 11.5, -1440]
    ];
    this.paths.push({
      id: 'coast_corniche',
      name: 'Corniche Costa Azzurra & Faro',
      surface: 'asphalt',
      halfWidth: 9.6,
      biome: 'coast',
      closed: false,
      speedLimitKmh: 210,
      points: coastRaw
    });

    // 10. RED CANYON & BAJA DESERT (West Expansion)
    const canyonAsphaltRaw: Array<[number, number]> = [
      [-1680, -1440],
      [-2120, -1280],
      [-2360, -820],
      [-2240, -280],
      [-2380, 320],
      [-2280, 960],
      [-1960, 1420],
      [-1480, 1520],
      [-1040, 1365] // Joins Alpine Pass Summit Loop!
    ];
    const canyonAsphaltPts: Array<[number, number, number]> = canyonAsphaltRaw.map(([cx, cz], i) => {
      if (i === 0) return [cx, 11.5, cz];
      if (i === canyonAsphaltRaw.length - 1) return [cx, alpinePts[12][1], cz];
      const bh = getBaseTerrainHeight(cx, cz);
      return [cx, Math.max(10.5, Math.min(48, bh + 0.5)), cz];
    });
    this.paths.push({
      id: 'canyon_gorge_highway',
      name: 'Red Canyon Gorge Highway',
      surface: 'asphalt',
      halfWidth: 10.2,
      biome: 'canyon',
      closed: false,
      speedLimitKmh: 250,
      points: canyonAsphaltPts,
      tunnelRanges: [[0.52, 0.59]]
    });

    // Baja Desert Off-Road Dirt Loop (winds past Canyon Ranch, Natural Arch & Wind Farm!)
    const bajaRaw: Array<[number, number]> = [
      [-1120, 380],
      [-1540, 320],
      [-1860, 480],
      [-2060, 120],
      [-1840, -220],
      [-1980, -740],
      [-1660, -1040],
      [-1260, -820]
    ];
    const bajaPts: Array<[number, number, number]> = bajaRaw.map(([bx, bz], i) => {
      if (i === 0) return [bx, alpinePts[16][1], bz];
      const bh = getBaseTerrainHeight(bx, bz);
      return [bx, Math.max(4.5, Math.min(34, bh + 0.4)), bz];
    });
    this.paths.push({
      id: 'baja_desert_loop',
      name: 'Baja Red Canyon Dirt Trail',
      surface: 'dirt',
      halfWidth: 9.2,
      biome: 'canyon',
      closed: false,
      speedLimitKmh: 185,
      points: bajaPts
    });

    // 11. HORIZON STUNT STADIUM & OPEN-AIR AUTODROMO (North-East Expansion, y = 6.05)
    this.paths.push({
      id: 'stadium_circuit',
      name: 'Autodromo Horizon Grand Circuit',
      surface: 'asphalt',
      halfWidth: 13.5,
      biome: 'stadium',
      closed: true,
      speedLimitKmh: 320,
      points: [
        [760, 6.05, 1620],
        [1220, 6.05, 1520],
        [1760, 6.05, 1560],
        [1940, 6.05, 1940],
        [1740, 6.05, 2340],
        [1220, 6.05, 2400],
        [740, 6.05, 2240],
        [680, 6.05, 1880]
      ]
    });
    // Cross-roads driving right INSIDE the 4-Gate Open-Air Stunt Stadium!
    this.paths.push({
      id: 'stadium_cross_ns',
      name: 'Horizon Arena North-South Gate',
      surface: 'concrete',
      halfWidth: 14.0,
      biome: 'stadium',
      closed: false,
      speedLimitKmh: 220,
      points: [
        [1220, 6.05, 1520],
        [1220, 6.05, 1940],
        [1220, 6.05, 2400]
      ]
    });
    this.paths.push({
      id: 'stadium_cross_ew',
      name: 'Horizon Arena East-West Gate',
      surface: 'concrete',
      halfWidth: 14.0,
      biome: 'stadium',
      closed: false,
      speedLimitKmh: 220,
      points: [
        [680, 6.05, 1940],
        [1220, 6.05, 1940],
        [1940, 6.05, 1940]
      ]
    });
    // North Highway Link (Alpine Summit East → Horizon Stadium)
    this.paths.push({
      id: 'north_alpine_stadium_link',
      name: 'Panoramica Nord Alpi-Stadio',
      surface: 'asphalt',
      halfWidth: 10.5,
      biome: 'highway',
      closed: false,
      speedLimitKmh: 240,
      points: [
        [680, 7.5, 1180],
        [760, 6.05, 1620],
        [440, 14.0, 1780],
        [60, 32.0, 1740],
        [-380, 68.0, 1620],
        [-620, alpinePts[11][1], 1340]
      ]
    });
  }

  private _sampleAndIndexSegments(): void {
    let segCounter = 0;

    for (const def of this.paths) {
      const vecs = def.points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
      const curve = new THREE.CatmullRomCurve3(vecs, def.closed, 'catmullrom', 0.42);
      const totalLen = curve.getLength();
      const numSamples = Math.max(12, Math.round(totalLen / 15));
      const sampled = curve.getSpacedPoints(numSamples);

      const count = numSamples;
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
        let isBridge = false;
        if (def.bridgeRanges) {
          for (const [b0, b1] of def.bridgeRanges) {
            if (tNorm >= b0 && tNorm <= b1) {
              isBridge = true;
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
          isBridge,
          biome: def.biome,
          speedLimitKmh: def.speedLimitKmh
        };
        this.segments.push(seg);

        // Register in O(1) road spatial hash (padded by halfWidth + 34m for terrain carving)
        const pad = def.halfWidth + 34;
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

  private _buildElevatedDecks(): void {
    // Downtown Multi-Story Gymkhana Parking Garage: Ground Floor (y=2.4) + Ramp + Rooftop Deck (y=10.4)!
    this.elevatedDecks.push(
      {
        id: 'downtown_garage_ramp',
        kind: 'ramp',
        minX: 2002,
        maxX: 2036,
        minZ: 92,
        maxZ: 174,
        yStart: 2.45,
        yEnd: GARAGE_ROOF_Y,
        rampAxis: 'z'
      },
      {
        id: 'downtown_garage_roof',
        kind: 'deck',
        minX: 1995,
        maxX: 2165,
        minZ: 170,
        maxZ: 320,
        yStart: GARAGE_ROOF_Y,
        yEnd: GARAGE_ROOF_Y
      }
    );
  }

  private _buildRamps(): void {
    this.ramps.push(
      {
        id: 'ramp_airport',
        name: 'Airport Runway Danger Sign',
        x: 760,
        z: 405,
        yaw: 0,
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
      },
      // NEW v3.0 Ramps: Downtown Rooftop Jump, Stadium Cross-Mega-Jump & Red Canyon Mesa Leap!
      {
        id: 'ramp_downtown_roof',
        name: 'Salto Tetto Downtown',
        x: 2016,
        z: 278,
        yaw: -Math.PI * 0.5, // launches West right off the Parking Garage roof over Neon Boulevard!
        width: 13,
        length: 24,
        height: 4.8,
        baseY: GARAGE_ROOF_Y
      },
      {
        id: 'ramp_stadium_center',
        name: 'Horizon Arena Mega-Jump',
        x: STADIUM_CENTER_X,
        z: STADIUM_CENTER_Z - 38,
        yaw: 0,
        width: 16,
        length: 28,
        height: 7.4,
        baseY: 6.05
      },
      {
        id: 'ramp_canyon_mesa',
        name: 'Salto del Red Canyon',
        x: -1860,
        z: 465,
        yaw: -Math.PI * 0.65,
        width: 13,
        length: 24,
        height: 6.4,
        baseY: this.getGroundHeight(-1860, 465, 'autumn')
      }
    );
  }

  private _buildHouses(): void {
    for (const h of PLAYER_HOUSES) {
      this.houses.push({
        ...h,
        y: this.getGroundHeight(h.x, h.z, 'autumn'),
        biome: getBiomeAt(h.x, h.z)
      });
    }
  }

  private _buildEvents(): void {
    const gh = (x: number, z: number) => this.getGroundHeight(x, z, 'autumn');

    this.events.push(
      // === SPEED TRAPS (5) ===
      {
        id: 'st_highway',
        name: 'Autovelox Autostrada',
        subtitle: 'Speed Trap · 4-Lane Highway',
        type: 'speed_trap',
        biome: 'highway',
        x: 0, y: 2.05, z: -620, yaw: Math.PI,
        color: '#00d4ff', starTargets: [210, 275, 340], unit: 'km/h'
      },
      {
        id: 'st_airport',
        name: 'Autovelox Pista Aeroporto',
        subtitle: 'Speed Trap · Runway Blast',
        type: 'speed_trap',
        biome: 'airport',
        x: 760, y: 2.05, z: 220, yaw: 0,
        color: '#00d4ff', starTargets: [240, 310, 385], unit: 'km/h'
      },
      {
        id: 'st_east_loop',
        name: 'Autovelox Costa Est',
        subtitle: 'Speed Trap · Expressway',
        type: 'speed_trap',
        biome: 'highway',
        x: 1292, y: 2.25, z: 40, yaw: 0,
        color: '#00d4ff', starTargets: [200, 260, 320], unit: 'km/h'
      },
      {
        id: 'st_bridge',
        name: 'Autovelox Ponte Orizzonte',
        subtitle: 'Speed Trap · Ponte Sospeso 800m',
        type: 'speed_trap',
        biome: 'coast',
        x: 420, y: 22.8, z: -2095, yaw: Math.PI * 0.5,
        color: '#00d4ff', starTargets: [250, 320, 395], unit: 'km/h'
      },
      {
        id: 'st_downtown',
        name: 'Autovelox Neon Boulevard',
        subtitle: 'Speed Trap · Coastal City',
        type: 'speed_trap',
        biome: 'city',
        x: 1880, y: 2.45, z: -220, yaw: 0,
        color: '#00d4ff', starTargets: [215, 280, 345], unit: 'km/h'
      },

      // === SPEED ZONES (4) ===
      {
        id: 'sz_expressway',
        name: 'Zona Velocità Sud',
        subtitle: 'Speed Zone · Media Oraria',
        type: 'speed_zone',
        biome: 'highway',
        x: 180, y: 2.4, z: -1365, yaw: Math.PI * 0.5,
        color: '#38bdf8', starTargets: [165, 220, 275], unit: 'km/h',
        endX: 880, endZ: -1320
      },
      {
        id: 'sz_alpine_fast',
        name: 'Discesa delle Alpi',
        subtitle: 'Speed Zone · Mountain Sweep',
        type: 'speed_zone',
        biome: 'alpine',
        x: -1120, y: gh(-1120, 380), z: 380, yaw: Math.PI * 0.72,
        color: '#38bdf8', starTargets: [120, 165, 210], unit: 'km/h',
        endX: -440, endZ: 40
      },
      {
        id: 'sz_costa_azzurra',
        name: 'Corniche Costa Azzurra',
        subtitle: 'Speed Zone · Curvoni sul Mare',
        type: 'speed_zone',
        biome: 'coast',
        x: -340, y: gh(-340, -1520), z: -1520, yaw: -2.2,
        color: '#38bdf8', starTargets: [145, 195, 245], unit: 'km/h',
        endX: -1180, endZ: -2060
      },
      {
        id: 'sz_canyon_gorge',
        name: 'Gola del Red Canyon',
        subtitle: 'Speed Zone · Desert Curves',
        type: 'speed_zone',
        biome: 'canyon',
        x: -2360, y: gh(-2360, -820), z: -820, yaw: 0.1,
        color: '#38bdf8', starTargets: [155, 205, 260], unit: 'km/h',
        endX: -2380, endZ: 320
      },

      // === DRIFT ZONES (5) ===
      {
        id: 'dz_port_park',
        name: 'Port Industrial Drift Zone',
        subtitle: 'Drift Zone · Container S-Curves',
        type: 'drift_zone',
        biome: 'port',
        x: 420, y: 1.65, z: -615, yaw: Math.PI * 0.5,
        color: '#ff1464', starTargets: [28000, 62000, 110000], unit: 'pts',
        endX: 880, endZ: -1120
      },
      {
        id: 'dz_alpine_touge',
        name: 'Tornanti Touge Drift',
        subtitle: 'Drift Zone · Alpine Switchbacks',
        type: 'drift_zone',
        biome: 'alpine',
        x: -310, y: gh(-310, 670), z: 670, yaw: -0.6,
        color: '#ff1464', starTargets: [32000, 70000, 125000], unit: 'pts',
        endX: -860, endZ: 1090
      },
      {
        id: 'dz_festival_plaza',
        name: 'Festival Drift Arena',
        subtitle: 'Drift Zone · Grand Circle',
        type: 'drift_zone',
        biome: 'festival',
        x: 145, y: 2.05, z: 0, yaw: 0,
        color: '#ff1464', starTargets: [22000, 50000, 90000], unit: 'pts',
        endX: -145, endZ: 0
      },
      {
        id: 'dz_stadium_arena',
        name: 'Horizon Arena Stunt Drift',
        subtitle: 'Drift Zone · Stunt Stadium',
        type: 'drift_zone',
        biome: 'stadium',
        x: 1220, y: 6.05, z: 1620, yaw: 0,
        color: '#ff1464', starTargets: [35000, 75000, 130000], unit: 'pts',
        endX: 1220, endZ: 2260
      },
      {
        id: 'dz_downtown_garage',
        name: 'Downtown Gymkhana Drift',
        subtitle: 'Drift Zone · Neon City Blocks',
        type: 'drift_zone',
        biome: 'city',
        x: 1880, y: 2.45, z: 0, yaw: 0,
        color: '#ff1464', starTargets: [30000, 68000, 120000], unit: 'pts',
        endX: 2320, endZ: 620
      },

      // === DANGER SIGNS (6) ===
      {
        id: 'ds_airport',
        name: 'Salto Pista Aeroporto',
        subtitle: 'Danger Sign · Runway Launch',
        type: 'danger_sign',
        biome: 'airport',
        x: 760, y: 2.05, z: 405, yaw: 0,
        color: '#ffb703', starTargets: [85, 150, 230], unit: 'm'
      },
      {
        id: 'ds_alpine',
        name: 'Salto della Vetta Alpina',
        subtitle: 'Danger Sign · Mountain Cliff',
        type: 'danger_sign',
        biome: 'alpine',
        x: -640, y: gh(-640, 1320), z: 1320, yaw: -Math.PI * 0.82,
        color: '#ffb703', starTargets: [75, 140, 215], unit: 'm'
      },
      {
        id: 'ds_port',
        name: 'Salto Molo Container',
        subtitle: 'Danger Sign · Harbor Pier',
        type: 'danger_sign',
        biome: 'port',
        x: 680, y: 1.65, z: -620, yaw: Math.PI * 0.5,
        color: '#ffb703', starTargets: [70, 130, 195], unit: 'm'
      },
      {
        id: 'ds_downtown_roof',
        name: 'Salto Tetto Downtown',
        subtitle: 'Danger Sign · Parcheggio Multipiano',
        type: 'danger_sign',
        biome: 'city',
        x: 2016, y: GARAGE_ROOF_Y, z: 278, yaw: -Math.PI * 0.5,
        color: '#ffb703', starTargets: [90, 160, 240], unit: 'm'
      },
      {
        id: 'ds_stadium_mega',
        name: 'Horizon Arena Mega-Jump',
        subtitle: 'Danger Sign · Stunt Stadium Center',
        type: 'danger_sign',
        biome: 'stadium',
        x: STADIUM_CENTER_X, y: 6.05, z: STADIUM_CENTER_Z - 38, yaw: 0,
        color: '#ffb703', starTargets: [95, 175, 265], unit: 'm'
      },
      {
        id: 'ds_canyon_mesa',
        name: 'Salto del Red Canyon',
        subtitle: 'Danger Sign · Baja Mesa',
        type: 'danger_sign',
        biome: 'canyon',
        x: -1860, y: gh(-1860, 465), z: 465, yaw: -Math.PI * 0.65,
        color: '#ffb703', starTargets: [80, 145, 225], unit: 'm'
      },

      // === DRAG STRIPS (2) ===
      {
        id: 'drag_quarter',
        name: 'Drag Strip 1/4 Miglio (402m)',
        subtitle: 'Drag Racing · Christmas Tree',
        type: 'drag_quarter',
        biome: 'airport',
        x: 760, y: 2.05, z: -410, yaw: 0,
        color: '#f97316', starTargets: [12.5, 10.2, 8.6], unit: 's',
        endX: 760, endZ: -8
      },
      {
        id: 'drag_half',
        name: 'Drag Strip 1/2 Miglio (804m)',
        subtitle: 'Drag Racing · Top Speed Run',
        type: 'drag_half',
        biome: 'airport',
        x: 744, y: 2.05, z: -410, yaw: 0,
        color: '#f97316', starTargets: [19.0, 16.0, 13.8], unit: 's',
        endX: 744, endZ: 394
      },

      // === RACES, HILLCLIMB, BAJA, DOWNTOWN STREET, AUTODROMO & THE GOLIATH (8) ===
      {
        id: 'hillclimb_alpine',
        name: 'Scalata Passo Alpino',
        subtitle: 'Hillclimb · 12 Tornanti · 2 Tunnel 3D',
        type: 'hillclimb',
        biome: 'alpine',
        x: -110, y: 4.0, z: 420, yaw: -0.95,
        color: '#22c55e', starTargets: [105, 84, 68], unit: 's',
        waypoints: [
          [-280, gh(-280, 510), 510], [-520, gh(-520, 560), 560],
          [-310, gh(-310, 670), 670], [-640, gh(-640, 740), 740],
          [-370, gh(-370, 845), 845], [-760, gh(-760, 910), 910],
          [-430, gh(-430, 1020), 1020], [-860, gh(-860, 1090), 1090],
          [-510, gh(-510, 1190), 1190], [-940, gh(-940, 1260), 1260],
          [-620, gh(-620, 1340), 1340]
        ]
      },
      {
        id: 'race_road_sprint',
        name: 'Horizon Valley Grand Sprint',
        subtitle: 'Road Race · Festival → Airport',
        type: 'road_sprint',
        biome: 'festival',
        x: 0, y: 2.05, z: -145, yaw: Math.PI,
        color: '#2563eb', starTargets: [95, 76, 62], unit: 's',
        waypoints: [
          [0, 2.05, -420], [-60, 2.8, -760], [-50, 3.2, -1340],
          [320, 2.2, -1380], [880, 2.0, -1320], [1260, 2.2, -980],
          [1300, 2.2, -360], [1290, 2.2, 0], [760, 2.05, 0]
        ]
      },
      {
        id: 'race_street_scene',
        name: 'Midnight Neon Downtown',
        subtitle: 'Street Race · Grattacieli & Traffico',
        type: 'street_scene',
        biome: 'city',
        x: 1520, y: 2.45, z: -620, yaw: 0,
        color: '#a855f7', starTargets: [96, 78, 62], unit: 's',
        waypoints: [
          [1520, 2.45, 0], [1520, 2.45, 620], [1880, 2.45, 620],
          [1880, 2.45, 0], [2320, 2.45, 0], [2320, 2.45, -620],
          [1880, 2.45, -620], [1880, 2.45, -1020], [1520, 2.45, -960]
        ]
      },
      {
        id: 'race_dirt_rally',
        name: 'Emerald Lake Dirt Rally',
        subtitle: 'Rally · Sterrato & Lago',
        type: 'dirt_rally',
        biome: 'lake_rally',
        x: -340, y: gh(-340, -180), z: -180, yaw: -2.4,
        color: '#eab308', starTargets: [96, 78, 65], unit: 's',
        waypoints: [
          [-540, gh(-540, -390), -390], [-820, gh(-820, -430), -430],
          [-1120, gh(-1120, -560), -560], [-1180, gh(-1180, -860), -860],
          [-980, gh(-980, -1140), -1140], [-640, gh(-640, -1160), -1160],
          [-410, gh(-410, -960), -960], [-380, gh(-380, -640), -640],
          [-210, gh(-210, -420), -420]
        ]
      },
      {
        id: 'race_baja_canyon',
        name: 'Red Canyon Baja 500',
        subtitle: 'Baja Rally · Deserto, Arco & Turbine',
        type: 'dirt_rally',
        biome: 'canyon',
        x: -1540, y: gh(-1540, 320), z: 320, yaw: -1.1,
        color: '#f97316', starTargets: [108, 86, 70], unit: 's',
        waypoints: [
          [-1860, gh(-1860, 480), 480], [-2060, gh(-2060, 120), 120],
          [-1840, gh(-1840, -220), -220], [-1980, gh(-1980, -740), -740],
          [-1660, gh(-1660, -1040), -1040], [-2120, gh(-2120, -1280), -1280],
          [-2360, gh(-2360, -820), -820], [-2240, gh(-2240, -280), -280],
          [-2380, gh(-2380, 320), 320]
        ]
      },
      {
        id: 'race_stadium_gp',
        name: 'Autodromo Horizon Cup',
        subtitle: 'Circuit Race · Stunt Stadium Loop',
        type: 'road_sprint',
        biome: 'stadium',
        x: 1220, y: 6.05, z: 1520, yaw: Math.PI * 0.5,
        color: '#10b981', starTargets: [78, 62, 50], unit: 's',
        waypoints: [
          [1760, 6.05, 1560], [1940, 6.05, 1940], [1740, 6.05, 2340],
          [1220, 6.05, 2400], [740, 6.05, 2240], [680, 6.05, 1880],
          [760, 6.05, 1620], [1220, 6.05, 1520]
        ]
      },
      // === THE GOLIATH (18.4 KM GRAND PERIMETER TOUR ACROSS ALL 10 BIOMES!) ===
      {
        id: 'race_goliath',
        name: 'THE GOLIATH (18 KM)',
        subtitle: 'Endurance Leggendaria · Tutti i 10 Biomi · +85.000 CR',
        type: 'goliath',
        biome: 'festival',
        x: 0, y: 2.05, z: -165, yaw: Math.PI,
        color: '#ffb703',
        starTargets: [360, 285, 235],
        unit: 's',
        waypoints: [
          [0, 2.05, -620],
          [-50, 3.2, -1340],
          [-340, 4.4, -1520],
          [-720, 4.2, -1620],
          [-120, 12.0, -2060],
          [420, 22.8, -2095],   // Ponte Sospeso 800m!
          [1020, 11.8, -2040],
          [1520, 2.45, -1480],  // Costa Azzurra
          [2020, 2.45, -1380],
          [2320, 2.45, -620],   // Neon Downtown Waterfront
          [2320, 2.45, 340],
          [2320, 2.45, 980],
          [1940, 6.05, 1940],   // Horizon Stunt Stadium!
          [1220, 6.05, 2400],
          [740, 6.05, 2240],
          [760, 6.05, 1620],
          [440, 14.0, 1780],
          [-380, 68.0, 1620],   // Passo Alpino Summit!
          [-1040, gh(-1040, 1365), 1365],
          [-1480, gh(-1480, 1520), 1520],
          [-1960, gh(-1960, 1420), 1420], // Red Canyon North!
          [-2380, gh(-2380, 320), 320],
          [-2240, gh(-2240, -280), -280],
          [-2360, gh(-2360, -820), -820],
          [-1680, 11.5, -1440],
          [-980, gh(-980, -1140), -1140], // Emerald Lake!
          [-340, gh(-340, -180), -180],
          [0, 2.05, -145]       // Festival Finish!
        ]
      },

      // === FORZATHON LIVE 3-ROUND PORTAL & FESTIVAL MAIN HUB ===
      {
        id: 'forzathon_live_hub',
        name: 'FORZATHON LIVE ARENA',
        subtitle: 'Sfida 3 Round (Velocità · Drift · Salto) · +150 FP & Super Wheelspin',
        type: 'forzathon_live',
        biome: 'festival',
        x: 118, y: 2.05, z: -85, yaw: 0,
        color: '#ff1464',
        starTargets: [1, 2, 3],
        unit: 'pts'
      },
      {
        id: 'portal_festival_hub',
        name: 'Horizon Festival Central Hub',
        subtitle: 'Garage · Autoshow · Upgrade · Wheelspin',
        type: 'festival_hub',
        biome: 'festival',
        x: 0, y: 2.05, z: 45, yaw: 0,
        color: '#ff1464',
        starTargets: [0, 0, 0],
        unit: 'pts'
      }
    );
  }

  private _buildBonusBoards(): void {
    const coords: Array<[number, number, 'xp' | 'fast_travel', number]> = [
      // Core 25 boards
      [110, 110, 'fast_travel', 0], [-115, 95, 'xp', 5000], [25, -280, 'xp', 3000],
      [-28, -880, 'fast_travel', 0], [480, -1350, 'xp', 5000], [1230, -1020, 'xp', 3000],
      [1255, -240, 'fast_travel', 0], [1215, 420, 'xp', 5000], [810, 1080, 'xp', 5000],
      [340, 820, 'fast_travel', 0], [620, -240, 'xp', 3000], [875, 290, 'fast_travel', 0],
      [690, 440, 'xp', 5000], [475, -730, 'fast_travel', 0], [920, -760, 'xp', 5000],
      [740, -1120, 'xp', 3000], [-430, 520, 'fast_travel', 0], [-590, 810, 'xp', 5000],
      [-780, 1130, 'fast_travel', 0], [-1140, 1270, 'xp', 5000], [-1050, 520, 'xp', 3000],
      [-490, -290, 'fast_travel', 0], [-1040, -580, 'xp', 5000], [-910, -1080, 'fast_travel', 0],
      [-510, -1040, 'xp', 5000],
      // 15 NEW v3.0 Expansion Boards across Downtown, Coast, Red Canyon & Stadium!
      [1650, -320, 'fast_travel', 0], [2120, -480, 'xp', 5000], [2080, 240, 'fast_travel', 0],
      [1720, 740, 'xp', 5000], [2280, 780, 'xp', 5000], [1480, -1620, 'fast_travel', 0],
      [-1140, -2010, 'xp', 5000], [-480, -1660, 'fast_travel', 0], [-1780, -680, 'xp', 5000],
      [-2220, -480, 'fast_travel', 0], [-2120, 620, 'xp', 5000], [-1640, 1340, 'fast_travel', 0],
      [960, 1840, 'xp', 5000], [1540, 2120, 'fast_travel', 0], [1220, 2320, 'xp', 5000]
    ];

    coords.forEach(([x, z, kind, xpAmount], idx) => {
      // Board on Parking Garage Roof sits cleanly at GARAGE_ROOF_Y!
      const isGarageRoof = Math.abs(x - GARAGE_CENTER_X) < 10 && Math.abs(z - GARAGE_CENTER_Z) < 10;
      this.bonusBoards.push({
        id: `board_${idx + 1}`,
        kind,
        xpAmount,
        x,
        y: isGarageRoof ? GARAGE_ROOF_Y : this.getGroundHeight(x, z, 'autumn'),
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
      ['barn_gt3fe', 'Vecchio Granaio della Valle', 'porsche_gt3_fe', 'Nascosto nella collina verde a nord-est del Festival Hub', 420, 620, 2.1],
      // 2 NEW v3.0 Expansion Barn Finds!
      ['barn_canyon_relic', 'Ranch Abbandonato del Canyon', 'mustang_gt500', 'Tra le rocce rosse a sud del Parco Eolico nel Red Canyon', -2160, -960, 0.9],
      ['barn_coast_villa', 'Rimessa del Faro Mediterraneo', 'ferrari_488', 'Vicino alla scogliera panoramica del Faro sulla Costa Sud', -1210, -2185, -0.6]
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
    const nodeStride = 6;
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

    for (const [roadId, ids] of roadStartNode.entries()) {
      const def = this.paths.find((p) => p.id === roadId);
      for (let i = 0; i < ids.length - 1; i++) {
        this._linkGps(ids[i], ids[i + 1]);
      }
      if (def?.closed && ids.length > 2) {
        this._linkGps(ids[ids.length - 1], ids[0]);
      }
    }

    const N = this.gpsNodes.length;
    for (let i = 0; i < N; i++) {
      const a = this.gpsNodes[i];
      for (let j = i + 1; j < N; j++) {
        const b = this.gpsNodes[j];
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < 130) {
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

  // ==================== O(1) SPATIAL HASH FOR STATIC OBSTACLES ====================

  public clearObstacles(): void {
    this.obstacles.length = 0;
    for (let i = 0; i < this.obsGridCells.length; i++) {
      this.obsGridCells[i].length = 0;
    }
  }

  private _indexObstacle(idx: number, minX: number, maxX: number, minZ: number, maxZ: number): void {
    const pad = 2.4; // generous car radius margin
    const gx0 = Math.max(0, Math.floor((minX - pad - this.obsGridOrigin) / this.obsCellSize));
    const gx1 = Math.min(this.obsGridSize - 1, Math.floor((maxX + pad - this.obsGridOrigin) / this.obsCellSize));
    const gz0 = Math.max(0, Math.floor((minZ - pad - this.obsGridOrigin) / this.obsCellSize));
    const gz1 = Math.min(this.obsGridSize - 1, Math.floor((maxZ + pad - this.obsGridOrigin) / this.obsCellSize));
    for (let gz = gz0; gz <= gz1; gz++) {
      const row = gz * this.obsGridSize;
      for (let gx = gx0; gx <= gx1; gx++) {
        this.obsGridCells[row + gx].push(idx);
      }
    }
  }

  public addCircleObstacle(x: number, z: number, r: number): void {
    const idx = this.obstacles.length;
    this.obstacles.push({ kind: 'circle', x, z, r });
    this._indexObstacle(idx, x - r, x + r, z - r, z + r);
  }

  public addBoxObstacle(x: number, z: number, hw: number, hd: number, yaw = 0): void {
    const idx = this.obstacles.length;
    this.obstacles.push({ kind: 'box', x, z, hw, hd, yaw });
    const ext = Math.hypot(hw, hd);
    this._indexObstacle(idx, x - ext, x + ext, z - ext, z + ext);
  }

  /**
   * Evaluates multi-level elevated decks & access ramps (Downtown Multi-Story Parking Garage!).
   */
  private _sampleElevatedDeck(x: number, z: number, refY: number): { hit: boolean; y: number } {
    for (let i = 0; i < this.elevatedDecks.length; i++) {
      const d = this.elevatedDecks[i];
      if (x >= d.minX && x <= d.maxX && z >= d.minZ && z <= d.maxZ) {
        if (d.kind === 'ramp') {
          const u = d.rampAxis === 'x'
            ? THREE.MathUtils.clamp((x - d.minX) / Math.max(0.1, d.maxX - d.minX), 0, 1)
            : THREE.MathUtils.clamp((z - d.minZ) / Math.max(0.1, d.maxZ - d.minZ), 0, 1);
          const ry = d.yStart + (d.yEnd - d.yStart) * u;
          if (refY >= ry - 2.6) {
            return { hit: true, y: ry };
          }
        } else {
          if (refY >= d.yStart - 2.6) {
            return { hit: true, y: d.yStart };
          }
        }
      }
    }
    return { hit: false, y: -999 };
  }

  /**
   * Unified continuous surface height at (x, z) used identically by Terrain Mesh,
   * ALL Trees/Bushes/Rocks/Buildings, AND Physics — guaranteeing ZERO underground clipping
   * and ZERO floating props!
   */
  public getGroundHeight(x: number, z: number, season: SeasonType, forTerrainMesh = false, refY = -999): number {
    // Once the terrain mesh heightfield is baked, forTerrainMesh queries return the EXACT visual triangle height!
    const bakedMeshH = this.sampleVisualTerrainHeight(x, z);
    if (forTerrainMesh && bakedMeshH !== null) {
      return bakedMeshH;
    }

    let h = bakedMeshH !== null ? bakedMeshH : getBaseTerrainHeight(x, z);

    // Emerald Lake surface: frozen driveable ice in winter, shallow ford otherwise
    const dLake = Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z);
    if (dLake < LAKE_RADIUS) {
      h = Math.max(h, season === 'winter' ? 0.25 : -0.55);
    }

    // Mediterranean Sea shallow beach clamp (don't fall into bottomless abyss offshore)
    if (!forTerrainMesh && z < SEA_SHORE_Z - 40 && h < -0.65) {
      h = season === 'winter' ? 0.20 : -0.65;
    }

    // Unified roadbed blending + mountain hillside carving (skipped under Ocean Bridges!)
    const nr = this.findNearestRoad(x, z);
    if (nr.seg) {
      const hw = nr.seg.halfWidth;
      if (forTerrainMesh) {
        // Baking phase (before terrainHeights exists): carve terrain cleanly beneath road ribbons
        if (!nr.seg.isBridge) {
          if (nr.dist <= hw) {
            h = nr.roadY - 0.56;
          } else if (nr.dist < hw + 16) {
            h = Math.min(h, nr.roadY - 0.62);
          } else if (nr.dist < hw + 36) {
            const blend = smoothstep(hw + 16, hw + 36, nr.dist);
            const carvedY = Math.min(h, nr.roadY - 0.62);
            h = carvedY * (1 - blend) + h * blend;
          }
        }
      } else {
        // Runtime physics & placement: road ribbon renders at roadY + 0.30m!
        const roadTopY = nr.roadY + 0.28;
        if (nr.seg.isBridge) {
          if (nr.dist <= hw + 0.9) {
            h = roadTopY;
          }
        } else {
          if (nr.dist <= hw) {
            // Never sink below either the visible asphalt deck OR an overlapping hillside triangle
            h = Math.max(h, roadTopY);
          } else if (nr.dist < hw + 3.4) {
            const tShoulder = smoothstep(hw, hw + 3.4, nr.dist);
            const blended = roadTopY * (1 - tShoulder) + h * tShoulder;
            h = Math.max(h, blended);
          } else if (bakedMeshH === null && nr.dist < hw + 15) {
            const tShoulder = smoothstep(hw, hw + 4.5, nr.dist);
            const carvedShoulder = Math.min(h, nr.roadY - 0.50);
            h = roadTopY * (1 - tShoulder) + carvedShoulder * tShoulder;
          } else if (bakedMeshH === null && nr.dist < hw + 34) {
            const blend = smoothstep(hw + 15, hw + 34, nr.dist);
            const carvedY = Math.min(h, nr.roadY - 0.50);
            h = carvedY * (1 - blend) + h * blend;
          }
        }
      }
    }

    if (!forTerrainMesh) {
      // Check Multi-Level Elevated Decks (Parking Garage Roof & Access Ramp)
      if (refY > -900) {
        const deck = this._sampleElevatedDeck(x, z, refY);
        if (deck.hit && deck.y > h) h = deck.y;
      }

      // Check 3D Danger Sign Jump Ramps
      for (let i = 0; i < this.ramps.length; i++) {
        const r = this.ramps[i];
        const dx = x - r.x;
        const dz = z - r.z;
        if (dx * dx + dz * dz > (r.length + r.width) * (r.length + r.width)) continue;
        // Skip rooftop ramp if car is on ground floor underneath!
        if (refY > -900 && r.baseY > 6 && refY < r.baseY - 3.0) continue;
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
   * Zero-allocation O(1) high-frequency Open-World surface, elevated deck & collider query.
   */
  public queryWorld(x: number, z: number, carY: number, season: SeasonType, weatherWet = false): OpenWorldSurfaceInfo {
    const nr = this.findNearestRoad(x, z);
    let onRoad = Boolean(nr.seg && nr.dist <= nr.seg.halfWidth + 0.6);

    const bakedMeshH = this.sampleVisualTerrainHeight(x, z);
    let h = bakedMeshH !== null ? bakedMeshH : getBaseTerrainHeight(x, z);
    const dLake = Math.hypot(x - LAKE_CENTER_X, z - LAKE_CENTER_Z);
    if (dLake < LAKE_RADIUS) {
      h = Math.max(h, season === 'winter' ? 0.25 : -0.55);
    }
    const inSeaWater = z < SEA_SHORE_Z - 40 && h < -0.55 && !(nr.seg?.isBridge && nr.dist <= nr.seg.halfWidth + 0.9);
    if (inSeaWater) {
      h = season === 'winter' ? 0.20 : -0.65;
    }

    if (nr.seg) {
      const hw = nr.seg.halfWidth;
      const roadTopY = nr.roadY + 0.28;
      if (nr.seg.isBridge) {
        if (nr.dist <= hw + 0.9) h = roadTopY;
      } else {
        if (nr.dist <= hw) {
          h = Math.max(h, roadTopY);
        } else if (nr.dist < hw + 3.4) {
          const tShoulder = smoothstep(hw, hw + 3.4, nr.dist);
          const blended = roadTopY * (1 - tShoulder) + h * tShoulder;
          h = Math.max(h, blended);
        } else if (bakedMeshH === null && nr.dist < hw + 15) {
          const tShoulder = smoothstep(hw, hw + 4.5, nr.dist);
          const carvedShoulder = Math.min(h, nr.roadY - 0.50);
          h = roadTopY * (1 - tShoulder) + carvedShoulder * tShoulder;
        } else if (bakedMeshH === null && nr.dist < hw + 34) {
          const blend = smoothstep(hw + 15, hw + 34, nr.dist);
          const carvedY = Math.min(h, nr.roadY - 0.50);
          h = carvedY * (1 - blend) + h * blend;
        }
      }
    }

    // Check Multi-Level Elevated Decks (Downtown Gymkhana Parking Garage!)
    const deckHit = this._sampleElevatedDeck(x, z, carY);
    if (deckHit.hit && deckHit.y > h) {
      h = deckHit.y;
      onRoad = true;
    }

    // Check Jump Ramps
    let isRamp = false;
    let rampSlope = 0;
    for (let i = 0; i < this.ramps.length; i++) {
      const r = this.ramps[i];
      const dx = x - r.x;
      const dz = z - r.z;
      if (dx * dx + dz * dz > (r.length + r.width) * (r.length + r.width)) continue;
      if (r.baseY > 6 && carY < r.baseY - 3.0) continue;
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
    const hx = this.getGroundHeight(x + eps, z, season, false, carY);
    const hz = this.getGroundHeight(x, z + eps, season, false, carY);
    const nxRaw = h - hx;
    const nyRaw = eps;
    const nzRaw = h - hz;
    const nLen = Math.hypot(nxRaw, nyRaw, nzRaw) || 1;

    const biome = getBiomeAt(x, z);

    let surfaceType: SurfaceType = 'grass';
    if (isRamp || deckHit.hit) {
      surfaceType = 'asphalt';
    } else if ((dLake < LAKE_RADIUS - 8 || inSeaWater) && !onRoad) {
      surfaceType = season === 'winter' ? 'ice' : 'wet';
    } else if (onRoad && nr.seg) {
      if (nr.seg.surface === 'dirt') {
        surfaceType = season === 'winter' ? 'snow' : biome === 'canyon' ? 'sand' : 'dirt';
      } else {
        surfaceType = weatherWet || season === 'spring' ? 'wet' : 'asphalt';
      }
    } else {
      if (season === 'winter') surfaceType = 'snow';
      else if (biome === 'canyon') surfaceType = 'sand';
      else if (biome === 'coast' && h < 3.5) surfaceType = 'sand';
      else if (biome === 'lake_rally') surfaceType = 'dirt';
      else surfaceType = 'grass';
    }

    // World boundary & Ocean Suspension Bridge guardrails!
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
    } else if (z < -WORLD_HALF_SIZE + 260) {
      // Keep cars from driving indefinitely out into the deep Southern Mediterranean Sea
      wallPenetration = Math.max(wallPenetration, (-WORLD_HALF_SIZE + 260) - z);
      wallNormalZ = 1;
    }

    // Bridge side guardrail containment so you stay cleanly on the 800m suspension bridge!
    if (nr.seg?.isBridge && nr.dist > nr.seg.halfWidth - 1.1 && nr.dist < nr.seg.halfWidth + 3.2 && carY > 5.0) {
      const cx = nr.seg.x0 + (nr.seg.x1 - nr.seg.x0) * nr.t;
      const cz = nr.seg.z0 + (nr.seg.z1 - nr.seg.z0) * nr.t;
      const toCenterX = cx - x;
      const toCenterZ = cz - z;
      const toLen = Math.hypot(toCenterX, toCenterZ) || 1;
      const pen = nr.dist - (nr.seg.halfWidth - 1.1);
      if (pen > wallPenetration) {
        wallPenetration = pen;
        wallNormalX = toCenterX / toLen;
        wallNormalZ = toCenterZ / toLen;
      }
    }

    // O(1) Spatial Hash Static Obstacle Colliders (0–5 checks per tick instead of 900!)
    const carRadius = 1.35;
    const ox = Math.floor((x - this.obsGridOrigin) / this.obsCellSize);
    const oz = Math.floor((z - this.obsGridOrigin) / this.obsCellSize);
    if (ox >= 0 && ox < this.obsGridSize && oz >= 0 && oz < this.obsGridSize) {
      const bucket = this.obsGridCells[oz * this.obsGridSize + ox];
      for (let i = 0; i < bucket.length; i++) {
        const ob = this.obstacles[bucket[i]];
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
