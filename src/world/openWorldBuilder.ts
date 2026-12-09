/**
 * APEX HORIZON 2.0 (v2.1) — Photorealistic AAA Open World Renderer ("HORIZON VALLEY")
 * Modern Forza Horizon 4/5 visual & GPU optimization architecture:
 * - Real 32-bit Poly Haven 2K HDRI Atmospheric Sky Dome (dynamic by Season & Time of Day)
 * - Single-Pass Multi-Biome PBR Terrain Texture Splatting Shader (scanned Grass/Rock/Sand + slope cliffs + Winter snow)
 * - Real Scanned PBR Asphalt/Concrete/Dirt Roads + Curbs + Instanced Steel Guardrails + Highway LED Streetlamps + Alpine Chevrons
 * - Real Multi-Branch 3D Deciduous & Pine Forests (1K alpha-tested leaf sprays + pbr/bark + wind sway + subsurface translucency)
 * - Distant 4-Tri Billboard Impostor Forest Tier + Instanced 3D Cliff Boulders (scenery_nature.glb)
 * - Architectural Festival Hub (PBR plaza, Horizon Arch banner, EQ Concert Stage, Truss Ferris Wheel),
 *   Corrugated Airport Hangars + Hooded NHRA Drag Christmas Tree, Fresnel Emerald Lake / Frozen Ice Sheet
 * - 8x8 Spatial Chunk Culling + Biome Zone Culling + Zero-Allocation Frame Loop
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SeasonType, TimeOfDayType, WeatherType } from '../core/types';
import type { QUALITY_CONFIG } from '../core/config';
import { fh6Assets } from '../render/assetRegistry';
import {
  buildBranchedTrunkGeo,
  buildDeciduousCardCanopyGeo,
  buildFastGrassTuftGeo,
  buildFernBushGeo,
  buildPineFrondCanopyGeo
} from '../render/trackBuilder';
import {
  getCurbTexture,
  getDeciduousLeafAlphaTexture,
  getPineBranchAlphaTexture
} from '../render/textures';
import {
  HorizonWorldNetwork,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_RADIUS,
  LAKE_WATER_Y,
  SEA_SHORE_Z,
  SEA_WATER_Y,
  STADIUM_CENTER_X,
  STADIUM_CENTER_Z,
  STADIUM_RADIUS,
  getBiomeAt
} from './roadNetwork';
import { buildExpansionBiomes } from './expansionBiomes';

type QualityConfig = (typeof QUALITY_CONFIG)['high'];
export type DragTreeState = 'off' | 'stage' | 'amber1' | 'amber2' | 'amber3' | 'green' | 'red';

interface SeasonPalette {
  grassTint: THREE.Color;
  hillTint: THREE.Color;
  alpineTint: THREE.Color;
  dirtTint: THREE.Color;
  decidA: THREE.Color;
  decidB: THREE.Color;
  decidC: THREE.Color;
  pineTint: THREE.Color;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  lakeColor: THREE.Color;
  lakeRoughness: number;
  snowFactor: number;
  hdriKey: 'monza' | 'alpine' | 'desert' | 'city';
}

const SEASON_PALETTES: Record<SeasonType, SeasonPalette> = {
  spring: {
    grassTint: new THREE.Color('#5a9844'),
    hillTint: new THREE.Color('#4a823c'),
    alpineTint: new THREE.Color('#909aa2'),
    dirtTint: new THREE.Color('#7c6044'),
    decidA: new THREE.Color('#a4e67a'),
    decidB: new THREE.Color('#cdf488'),
    decidC: new THREE.Color('#ffc4dc'), // spring cherry blossoms
    pineTint: new THREE.Color('#cbe8c4'),
    skyTop: new THREE.Color('#2270c8'),
    skyHorizon: new THREE.Color('#bdddf5'),
    fogColor: new THREE.Color('#bedaf0'),
    sunColor: new THREE.Color('#fff5e0'),
    sunIntensity: 2.75,
    hemiSky: new THREE.Color('#c0e4ff'),
    hemiGround: new THREE.Color('#44583c'),
    lakeColor: new THREE.Color('#0c6e8e'),
    lakeRoughness: 0.06,
    snowFactor: 0.0,
    hdriKey: 'alpine'
  },
  summer: {
    grassTint: new THREE.Color('#669440'),
    hillTint: new THREE.Color('#5a7c3a'),
    alpineTint: new THREE.Color('#8c8d88'),
    dirtTint: new THREE.Color('#96744c'),
    decidA: new THREE.Color('#96d668'),
    decidB: new THREE.Color('#bce874'),
    decidC: new THREE.Color('#d4ee7c'),
    pineTint: new THREE.Color('#c2e0ba'),
    skyTop: new THREE.Color('#1860c6'),
    skyHorizon: new THREE.Color('#d4e8f8'),
    fogColor: new THREE.Color('#cbe0f2'),
    sunColor: new THREE.Color('#fff4da'),
    sunIntensity: 2.95,
    hemiSky: new THREE.Color('#c8e8ff'),
    hemiGround: new THREE.Color('#525c3c'),
    lakeColor: new THREE.Color('#096694'),
    lakeRoughness: 0.05,
    snowFactor: 0.0,
    hdriKey: 'monza'
  },
  autumn: {
    grassTint: new THREE.Color('#628440'),
    hillTint: new THREE.Color('#806b3c'),
    alpineTint: new THREE.Color('#8b8682'),
    dirtTint: new THREE.Color('#7b563a'),
    decidA: new THREE.Color('#ff9438'),
    decidB: new THREE.Color('#ffd04c'),
    decidC: new THREE.Color('#ee5634'),
    pineTint: new THREE.Color('#cce4c4'),
    skyTop: new THREE.Color('#245698'),
    skyHorizon: new THREE.Color('#f0c89c'),
    fogColor: new THREE.Color('#dfc4aa'),
    sunColor: new THREE.Color('#ffdba8'),
    sunIntensity: 2.85,
    hemiSky: new THREE.Color('#ffe0be'),
    hemiGround: new THREE.Color('#54483a'),
    lakeColor: new THREE.Color('#145a74'),
    lakeRoughness: 0.06,
    snowFactor: 0.0,
    hdriKey: 'monza'
  },
  winter: {
    grassTint: new THREE.Color('#dce8f4'),
    hillTint: new THREE.Color('#c4d4e4'),
    alpineTint: new THREE.Color('#f2f7fc'),
    dirtTint: new THREE.Color('#8c949e'),
    decidA: new THREE.Color('#c8d8e8'),
    decidB: new THREE.Color('#e4eef8'),
    decidC: new THREE.Color('#a4b8cc'),
    pineTint: new THREE.Color('#dcecf0'),
    skyTop: new THREE.Color('#3c68a0'),
    skyHorizon: new THREE.Color('#d6e6f4'),
    fogColor: new THREE.Color('#cddfed'),
    sunColor: new THREE.Color('#eef6ff'),
    sunIntensity: 2.35,
    hemiSky: new THREE.Color('#d2e6fc'),
    hemiGround: new THREE.Color('#7f90a6'),
    lakeColor: new THREE.Color('#b6ddf5'), // Frozen crystalline ice sheet!
    lakeRoughness: 0.16,
    snowFactor: 1.0,
    hdriKey: 'alpine'
  }
};

function createRoadAsphaltOverlayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Rich weathered dark tarmac base with subtle aggregate & rubber tire tracks
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Darker dual-lane rubber wear tracks
  const gradL = ctx.createLinearGradient(80, 0, 210, 0);
  gradL.addColorStop(0, 'rgba(10,12,16,0)');
  gradL.addColorStop(0.5, 'rgba(10,12,16,0.34)');
  gradL.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.fillStyle = gradL;
  ctx.fillRect(80, 0, 130, 512);

  const gradR = ctx.createLinearGradient(302, 0, 432, 0);
  gradR.addColorStop(0, 'rgba(10,12,16,0)');
  gradR.addColorStop(0.5, 'rgba(10,12,16,0.34)');
  gradR.addColorStop(1, 'rgba(10,12,16,0)');
  ctx.fillStyle = gradR;
  ctx.fillRect(302, 0, 130, 512);

  // Subtle asphalt crack lines
  ctx.strokeStyle = 'rgba(14,16,20,0.42)';
  ctx.lineWidth = 1.2;
  for (let k = 0; k < 6; k++) {
    ctx.beginPath();
    let cx = 60 + k * 72;
    ctx.moveTo(cx, 0);
    for (let y = 32; y <= 512; y += 32) {
      cx += (Math.random() - 0.5) * 14;
      ctx.lineTo(cx, y);
    }
    ctx.stroke();
  }

  // Crisp weathered white shoulder lines + dashed amber center stripes
  ctx.fillStyle = 'rgba(242,245,250,0.88)';
  ctx.fillRect(22, 0, 9, 512);
  ctx.fillRect(481, 0, 9, 512);
  ctx.fillStyle = 'rgba(255,204,76,0.92)';
  ctx.fillRect(251, 24, 10, 196);
  ctx.fillRect(251, 282, 10, 196);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createRunwayConcreteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#5d636e';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8000; i++) {
    const v = 78 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Concrete slab expansion joints
  ctx.strokeStyle = 'rgba(28,32,38,0.58)';
  ctx.lineWidth = 3;
  for (let y = 0; y < 512; y += 128) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
  }
  for (let x = 0; x < 512; x += 128) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
  }
  // Heavy black drag burnout rubber patches in both lanes!
  ctx.fillStyle = 'rgba(15,17,22,0.38)';
  ctx.fillRect(102, 0, 74, 512);
  ctx.fillRect(336, 0, 74, 512);
  // Crisp white runway shoulders & bold dashed center guide
  ctx.fillStyle = 'rgba(248,250,255,0.92)';
  ctx.fillRect(18, 0, 12, 512);
  ctx.fillRect(482, 0, 12, 512);
  ctx.fillRect(247, 36, 18, 178);
  ctx.fillRect(247, 294, 18, 178);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createDirtRallyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#755337';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 11000; i++) {
    const r = 88 + Math.floor(Math.random() * 58);
    const g = 60 + Math.floor(Math.random() * 40);
    const b = 36 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  // Gravel wheel ruts & light sandy shoulders
  ctx.fillStyle = 'rgba(48,32,20,0.36)';
  ctx.fillRect(110, 0, 54, 512);
  ctx.fillRect(348, 0, 54, 512);
  ctx.fillStyle = 'rgba(155,122,86,0.35)';
  ctx.fillRect(0, 0, 44, 512);
  ctx.fillRect(468, 0, 44, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createFestivalPlazaTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2c313b';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle architectural slate tile grid
  ctx.strokeStyle = 'rgba(15,19,26,0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 512; i += 32) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
  }
  for (let i = 0; i < 6000; i++) {
    const v = 38 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 8},0.55)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // Concentric FH4 festival white & coral accent rings
  ctx.strokeStyle = 'rgba(255,255,255,0.42)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(256, 256, 224, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,20,100,0.72)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(256, 256, 152, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,183,3,0.48)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(256, 256, 84, 0, Math.PI * 2); ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCorrugatedHangarTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9aa3b0';
  ctx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 12) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, 0, 4, 512);
    ctx.fillStyle = 'rgba(20,26,34,0.22)';
    ctx.fillRect(x + 6, 0, 4, 512);
  }
  // Bottom industrial yellow/black hazard stripe
  ctx.fillStyle = '#1e2430';
  ctx.fillRect(0, 464, 512, 48);
  ctx.fillStyle = '#eab308';
  for (let x = -48; x < 560; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 512); ctx.lineTo(x + 18, 512);
    ctx.lineTo(x + 42, 464); ctx.lineTo(x + 24, 464);
    ctx.closePath(); ctx.fill();
  }
  // Recessed hangar bay door graphic in middle
  ctx.fillStyle = '#1a202c';
  ctx.fillRect(110, 175, 292, 290);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(110, 175, 292, 290);
  // Subtle horizontal door ribs
  ctx.strokeStyle = 'rgba(148,163,184,0.22)';
  ctx.lineWidth = 2;
  for (let y = 200; y < 460; y += 22) {
    ctx.beginPath(); ctx.moveTo(114, y); ctx.lineTo(398, y); ctx.stroke();
  }
  // Hangar stenciled number
  ctx.fillStyle = 'rgba(248,250,252,0.86)';
  ctx.font = '900 44px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON AIRFIELD', 256, 118);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createFestivalBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, '#0f172a');
  g.addColorStop(0.18, '#be123c');
  g.addColorStop(0.5, '#ff1464');
  g.addColorStop(0.82, '#be123c');
  g.addColorStop(1, '#0f172a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = '#ffb703';
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 180, 1024, 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX HORIZON FESTIVAL', 512, 98);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createStageScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 512, 256);
  g.addColorStop(0, '#0c162e');
  g.addColorStop(0.5, '#1e1040');
  g.addColorStop(1, '#2c0b24');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  // Crisp music festival EQ visualizer bars
  const bars = 24;
  for (let i = 0; i < bars; i++) {
    const h = 38 + Math.sin(i * 0.65) * 48 + Math.cos(i * 1.3) * 32 + 40;
    const bg = ctx.createLinearGradient(0, 236 - h, 0, 236);
    bg.addColorStop(0, '#00e5ff');
    bg.addColorStop(0.55, '#ff1464');
    bg.addColorStop(1, '#fbbf24');
    ctx.fillStyle = bg;
    ctx.fillRect(16 + i * 20, 236 - h, 14, h);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HORIZON PULSE LIVE', 256, 52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronSignTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(24, 16); ctx.lineTo(68, 16); ctx.lineTo(106, 64);
  ctx.lineTo(68, 112); ctx.lineTo(24, 112); ctx.lineTo(62, 64);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTreeBillboardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  // Trunk
  ctx.fillStyle = '#5a4332';
  ctx.fillRect(58, 76, 12, 50);
  // Layered organic crown silhouette (tinted by instanceColor!)
  const blobs = [
    [64, 52, 34], [46, 62, 24], [82, 62, 24], [64, 34, 24], [52, 42, 20], [76, 44, 20]
  ];
  for (const [bx, by, br] of blobs) {
    const gr = ctx.createRadialGradient(bx - 5, by - 6, 4, bx, by, br);
    gr.addColorStop(0, 'rgba(255,255,255,0.98)');
    gr.addColorStop(0.75, 'rgba(215,215,215,0.95)');
    gr.addColorStop(1, 'rgba(170,170,170,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRacingLineTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Soft glowing translucent road carpet
  const bgGrad = ctx.createLinearGradient(0, 0, 256, 0);
  bgGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
  bgGrad.addColorStop(0.12, 'rgba(255,255,255,0.45)');
  bgGrad.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  bgGrad.addColorStop(0.88, 'rgba(255,255,255,0.45)');
  bgGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Crisp glowing side rails
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(14, 0, 12, 256);
  ctx.fillRect(230, 0, 12, 256);

  // Bright forward-pointing directional chevrons (pointing upward = +V = forward along route!)
  ctx.strokeStyle = 'rgba(255,255,255,0.98)';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const cy of [92, 220]) {
    ctx.beginPath();
    ctx.moveTo(52, cy);
    ctx.lineTo(128, cy - 62);
    ctx.lineTo(204, cy);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface OpenWorldSceneHandle {
  group: THREE.Group;
  network: HorizonWorldNetwork;
  sunLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  sunDir: THREE.Vector3;
  setSeason: (season: SeasonType) => void;
  setTimeOfDay: (tod: TimeOfDayType, weather: WeatherType) => void;
  setDragTreeLight: (state: DragTreeState) => void;
  setGpsPath: (points: THREE.Vector3[], colorHex?: string) => void;
  setRaceCheckpoints: (waypoints: Array<[number, number, number]>, activeIdx: number, colorHex?: string) => void;
  hideBonusBoard: (boardId: string) => void;
  applyShadowQuality: (shadowQuality: 'off' | '1024' | '2048' | '4096') => void;
  update: (dt: number, playerPos: THREE.Vector3) => void;
  dispose: (scene: THREE.Scene) => void;
}

export function buildOpenWorldScene(params: {
  scene: THREE.Scene;
  network: HorizonWorldNetwork;
  quality: QualityConfig;
  season: SeasonType;
  timeOfDay: TimeOfDayType;
  weather: WeatherType;
  smashedBoards?: Set<string>;
  envMap?: THREE.Texture | null;
  isSoftwareRenderer?: boolean;
  vegetationDensity?: 'low' | 'medium' | 'high' | 'extreme';
  shadowQuality?: 'off' | '1024' | '2048' | '4096';
}): OpenWorldSceneHandle {
  const {
    scene, network, quality, season: initSeason, timeOfDay: initTod, weather: initWeather,
    smashedBoards, envMap = null, isSoftwareRenderer = false,
    vegetationDensity = 'high',
    shadowQuality
  } = params;
  network.clearObstacles();
  const vegMult = vegetationDensity === 'low' ? 0.45 : vegetationDensity === 'medium' ? 0.75 : vegetationDensity === 'extreme' ? 1.45 : 1.0;
  const effectiveShadowSize = shadowQuality === 'off' ? 0 : shadowQuality ? Number(shadowQuality) : (quality.shadows ? quality.shadowMapSize : 0);
  const useShadows = effectiveShadowSize > 0 && !isSoftwareRenderer;
  const useGpuPbr = !isSoftwareRenderer && quality.shadows && Boolean(envMap);
  const group = new THREE.Group();
  let curSeason: SeasonType = initSeason;
  let curTod: TimeOfDayType = initTod;
  let curWeather: WeatherType = initWeather;
  let animClock = 0;

  const pbrAsphalt = fh6Assets.pbr.get('asphalt');
  const pbrGrass = fh6Assets.pbr.get('grass');
  const pbrRock = fh6Assets.pbr.get('rock');
  const pbrSand = fh6Assets.pbr.get('sand');
  const pbrBark = fh6Assets.pbr.get('bark');
  const pbrStoneWall = fh6Assets.pbr.get('stonewall');

  // ==================== 1. REAL 32-BIT POLY HAVEN 2K LINEAR HDR ATMOSPHERIC SKY DOME (FH6 MATCH!) ====================
  const initHdr = fh6Assets.hdriEquirect.get(SEASON_PALETTES[curSeason].hdriKey) ?? null;
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#245698') },
    uHorizonColor: { value: new THREE.Color('#f0c89c') },
    uSunColor: { value: new THREE.Color('#ffdba8') },
    uSunDir: { value: new THREE.Vector3(0.42, 0.30, 0.85).normalize() },
    uHdrSky: { value: initHdr },
    uHasHdr: { value: initHdr ? 1.0 : 0.0 },
    uNightFactor: { value: 0.0 },
    uWeatherDim: { value: 1.0 },
    uCloudTime: { value: 0.0 }
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: true,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform sampler2D uHdrSky;
      uniform float uHasHdr;
      uniform float uNightFactor;
      uniform float uWeatherDim;
      uniform float uCloudTime;
      varying vec3 vWorldDir;

      const float INV_2PI = 0.15915494;
      const float INV_PI  = 0.31830989;

      void main() {
        vec3 d = normalize(vWorldDir);
        float elev = clamp(d.y, -0.1, 1.0);
        vec3 gradSky = mix(uHorizonColor, uTopColor, pow(max(0.0, elev), 0.56));

        vec3 col = gradSky;
        if (uHasHdr > 0.5 && uNightFactor < 0.78) {
          float u = atan(d.z, d.x) * INV_2PI + 0.5 + uCloudTime * 0.00028;
          float v = asin(clamp(d.y, -0.999, 0.999)) * INV_PI + 0.5;
          // True linear HDR Poly Haven photographed clouds (fed directly into ACES Filmic + HDR Bloom!)
          vec3 hdr = clamp(texture2D(uHdrSky, vec2(fract(u), clamp(v, 0.02, 0.98))).rgb * 0.90 * uWeatherDim, vec3(0.0), vec3(6.8));
          float aboveHor = smoothstep(-0.02, 0.10, d.y) * (1.0 - uNightFactor * 0.72);
          col = mix(gradSky, hdr, aboveHor * 0.92);
        }

        // Authentic FH6 Mie Solar Halo & HDR Sun Disc (triggers golden bloom & anamorphic glint!)
        float sunAmt = max(dot(d, uSunDir), 0.0);
        float mieHalo = pow(sunAmt, 10.0) * 0.42 * uWeatherDim * (1.0 - uNightFactor);
        float sunDisc = smoothstep(0.9980, 0.9994, sunAmt) * 2.5 * uWeatherDim * (1.0 - uNightFactor);
        col += uSunColor * (mieHalo + sunDisc);

        // Soft horizon atmospheric mist blending mountains cleanly into sky
        float horHaze = exp(-abs(d.y) * 11.5);
        col = mix(col, uHorizonColor * mix(0.32, 0.95, 1.0 - uNightFactor * 0.8), horHaze * 0.48);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(4500, 32, 20), skyMat);
  skyMesh.frustumCulled = false;
  group.add(skyMesh);

  const hemiLight = new THREE.HemisphereLight('#ffe0be', '#5e6a54', 1.24);
  group.add(hemiLight);
  group.add(new THREE.AmbientLight('#dce8f8', 0.36));

  const sunLight = new THREE.DirectionalLight('#ffdba8', 2.85);
  sunLight.position.set(140, 150, 220);
  sunLight.castShadow = useShadows;
  sunLight.shadow.mapSize.set(Math.max(512, effectiveShadowSize || 1024), Math.max(512, effectiveShadowSize || 1024));
  sunLight.shadow.camera.near = 12;
  sunLight.shadow.camera.far = 380;
  const halfF = 62;
  sunLight.shadow.camera.left = -halfF;
  sunLight.shadow.camera.right = halfF;
  sunLight.shadow.camera.top = halfF;
  sunLight.shadow.camera.bottom = -halfF;
  sunLight.shadow.bias = -0.00030;
  sunLight.shadow.normalBias = 0.022;
  group.add(sunLight);
  group.add(sunLight.target);

  // ==================== 2. SINGLE-PASS 10-BIOME PBR TERRAIN TEXTURE SPLATTING (12x12 CHUNKS = 6x6 KM) ====================
  const terrainChunks: Array<{ mesh: THREE.Mesh; cx: number; cz: number; baseGeo: THREE.BufferGeometry }> = [];
  const terrainUniforms = {
    uCloudTime: { value: 0 },
    uCloudStrength: { value: quality.cloudShadows ? 0.14 : 0.0 },
    uSnowFactor: { value: SEASON_PALETTES[curSeason].snowFactor },
    uTexGrass: { value: pbrGrass?.albedo ?? null },
    uTexRock: { value: pbrRock?.albedo ?? null },
    uTexSand: { value: pbrSand?.albedo ?? null },
    uHasSplat: { value: pbrGrass && pbrRock && pbrSand ? 1.0 : 0.0 }
  };

  const terrainMat = new THREE.MeshLambertMaterial({
    vertexColors: true
  });
  const dualOctaveSplat = quality.shadows;

  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms.uCloudTime = terrainUniforms.uCloudTime;
    shader.uniforms.uCloudStrength = terrainUniforms.uCloudStrength;
    shader.uniforms.uSnowFactor = terrainUniforms.uSnowFactor;
    shader.uniforms.uTexGrass = terrainUniforms.uTexGrass;
    shader.uniforms.uTexRock = terrainUniforms.uTexRock;
    shader.uniforms.uTexSand = terrainUniforms.uTexSand;
    shader.uniforms.uHasSplat = terrainUniforms.uHasSplat;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOwWorldPos;\nvarying vec3 vOwWorldNorm;')
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vOwWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vOwWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uCloudTime;
         uniform float uCloudStrength;
         uniform float uSnowFactor;
         uniform sampler2D uTexGrass;
         uniform sampler2D uTexRock;
         uniform sampler2D uTexSand;
         uniform float uHasSplat;
         varying vec3 vOwWorldPos;
         varying vec3 vOwWorldNorm;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         if (uHasSplat > 0.5) {
           vec2 uvNear = vOwWorldPos.xz * 0.055;
           ${dualOctaveSplat
             ? `vec2 uvFar  = vOwWorldPos.xz * 0.011;
                vec3 grassDetail = mix(texture2D(uTexGrass, uvNear).rgb, texture2D(uTexGrass, uvFar).rgb, 0.36);
                vec3 rockDetail  = mix(texture2D(uTexRock, uvNear * 0.85).rgb, texture2D(uTexRock, uvFar * 0.9).rgb, 0.42);
                vec3 sandDetail  = mix(texture2D(uTexSand, uvNear * 0.75).rgb, texture2D(uTexSand, uvFar * 0.8).rgb, 0.38);`
             : `vec3 grassDetail = texture2D(uTexGrass, uvNear).rgb;
                vec3 rockDetail  = texture2D(uTexRock, uvNear * 0.85).rgb;
                vec3 sandDetail  = texture2D(uTexSand, uvNear * 0.75).rgb;`}

           float slope = 1.0 - clamp(vOwWorldNorm.y, 0.0, 1.0);
           float rockMask = clamp(smoothstep(0.06, 0.24, slope) + smoothstep(52.0, 112.0, vOwWorldPos.y) * 0.72, 0.0, 1.0);
           float dirtMask = smoothstep(-0.25, 0.45, sin(vOwWorldPos.x * 0.0085) * cos(vOwWorldPos.z * 0.0075)) * (1.0 - rockMask) * 0.24;

           float tintLuma = max(0.08, dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));
           vec3 tintHue = clamp(diffuseColor.rgb / tintLuma, vec3(0.62), vec3(1.42));
           vec3 meadowCol = grassDetail * mix(vec3(1.0), tintHue, 0.48) * 1.48;
           vec3 gravelCol = mix(meadowCol, sandDetail * 1.18, dirtMask);
           vec3 rockCol   = rockDetail * mix(vec3(1.05, 1.02, 0.98), vec3(0.84, 0.90, 0.98), uSnowFactor * 0.45);
           vec3 splatCol  = mix(gravelCol, rockCol, rockMask);

           // RED CANYON & BAJA DESERT TERRACOTTA STRATA (Far West x < -1280)
           float canyonMask = smoothstep(-1280.0, -1580.0, vOwWorldPos.x);
           if (canyonMask > 0.01) {
             float strata = 0.82 + 0.22 * sin(vOwWorldPos.y * 0.52 + sin(vOwWorldPos.x * 0.015) * 1.4);
             vec3 desertSand = sandDetail * vec3(1.36, 0.92, 0.64);
             vec3 redMesa = rockDetail * vec3(1.48, 0.72, 0.48) * strata;
             float mesaRock = smoothstep(0.07, 0.22, slope) + smoothstep(26.0, 48.0, vOwWorldPos.y) * 0.65;
             vec3 canyonCol = mix(desertSand, redMesa, clamp(mesaRock, 0.0, 1.0));
             splatCol = mix(splatCol, canyonCol, canyonMask);
           }

           // MEDITERRANEAN GOLDEN SANDY BEACHES (Far South z < -1520, low elevation)
           float beachMask = smoothstep(-1520.0, -1720.0, vOwWorldPos.z) * (1.0 - smoothstep(2.5, 9.5, vOwWorldPos.y));
           if (beachMask > 0.01) {
             vec3 coastSand = sandDetail * vec3(1.32, 1.22, 0.94);
             splatCol = mix(splatCol, coastSand, beachMask * 0.88);
           }

           // COASTAL CITY & NEON DOWNTOWN PAVED URBAN CONCRETE PLAZAS (East x ∈ [1450..2520], z ∈ [-1010..1010])
           float cityX = smoothstep(1410.0, 1510.0, vOwWorldPos.x) * (1.0 - smoothstep(2460.0, 2560.0, vOwWorldPos.x));
           float cityZ = smoothstep(-1050.0, -950.0, vOwWorldPos.z) * (1.0 - smoothstep(950.0, 1050.0, vOwWorldPos.z));
           float cityMask = cityX * cityZ;
           if (cityMask > 0.01) {
             // Architectural concrete sidewalk slabs & subtle plaza expansion joints
             vec2 tileUv = fract(vOwWorldPos.xz * 0.16);
             float seam = smoothstep(0.0, 0.04, tileUv.x) * smoothstep(0.0, 0.04, tileUv.y);
             float shadeVar = 0.92 + 0.08 * sin(floor(vOwWorldPos.x * 0.08) * 3.1 + floor(vOwWorldPos.z * 0.08) * 5.7);
             vec3 urbanConcrete = mix(vec3(0.32, 0.35, 0.40), vec3(0.46, 0.49, 0.54), sandDetail.r) * shadeVar * mix(0.76, 1.0, seam);
             splatCol = mix(splatCol, urbanConcrete, cityMask * 0.94);
           }

           // Winter snowpack (less snow in hot Red Canyon desert & salted Downtown streets!)
           if (uSnowFactor > 0.01) {
             float snowCover = smoothstep(0.32, 0.08, slope) * uSnowFactor * (1.0 - canyonMask * 0.55) * (1.0 - cityMask * 0.42);
             float sparkle = 0.92 + 0.10 * sin(vOwWorldPos.x * 0.9) * cos(vOwWorldPos.z * 0.9);
             vec3 snowCol = vec3(0.86, 0.91, 0.97) * mix(0.86, 1.05, sandDetail.r) * sparkle;
             splatCol = mix(splatCol, snowCol, snowCover * 0.86);
           }

           diffuseColor.rgb = splatCol;
         }`
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uCloudStrength > 0.001) {
           float cWave = sin(vOwWorldPos.x * 0.0038 + uCloudTime * 0.14) * cos(vOwWorldPos.z * 0.0034 - uCloudTime * 0.11);
           gl_FragColor.rgb *= (1.0 - uCloudStrength * smoothstep(0.18, 0.88, cWave * 0.5 + 0.5));
         }
         #include <dithering_fragment>`
      );
  };

  const CHUNKS_PER_SIDE = 12;
  const TOTAL_SPAN = 6000;
  const CHUNK_SIZE = TOTAL_SPAN / CHUNKS_PER_SIDE; // 500m per chunk -> ~28 chunks visible = identical GPU cost!
  const CHUNK_SEG = !quality.shadows ? 14 : quality.treeMult >= 0.85 ? 24 : quality.treeMult >= 0.6 ? 20 : 16;

  // Bake unified global heightfield ONCE so visual terrain triangles & physics collision match to 0.000m (ZERO underground clipping!)
  const TOTAL_CELLS = CHUNKS_PER_SIDE * CHUNK_SEG;
  const STRIDE = TOTAL_CELLS + 1;
  const cellStep = TOTAL_SPAN / TOTAL_CELLS;
  const originX = -TOTAL_SPAN * 0.5;
  const originZ = -TOTAL_SPAN * 0.5;
  const bakedHeights = new Float32Array(STRIDE * STRIDE);
  for (let iz = 0; iz <= TOTAL_CELLS; iz++) {
    const wz = originZ + iz * cellStep;
    const rowOff = iz * STRIDE;
    for (let ix = 0; ix <= TOTAL_CELLS; ix++) {
      const wx = originX + ix * cellStep;
      bakedHeights[rowOff + ix] = network.getGroundHeight(wx, wz, 'autumn', true);
    }
  }
  network.setTerrainHeightfield(originX, TOTAL_SPAN, TOTAL_CELLS, bakedHeights);

  const paintTerrainChunks = (season: SeasonType) => {
    const pal = SEASON_PALETTES[season];
    const tmpCol = new THREE.Color();
    const industrialCol = new THREE.Color('#6f747d');
    const canyonCol = new THREE.Color('#c96a42');
    const coastCol = new THREE.Color('#c8b482');
    const cityCol = new THREE.Color('#5a6270');
    for (const ch of terrainChunks) {
      const posAttr = ch.baseGeo.attributes.position as THREE.BufferAttribute;
      const colAttr = ch.baseGeo.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const biome = getBiomeAt(vx, vz);
        if (biome === 'canyon') {
          tmpCol.copy(canyonCol).lerp(pal.dirtTint, 0.25);
        } else if (biome === 'coast' && vy < 5.5) {
          tmpCol.copy(coastCol);
        } else if (biome === 'city') {
          tmpCol.copy(cityCol);
        } else if (vy > 64) {
          tmpCol.copy(pal.hillTint).lerp(pal.alpineTint, THREE.MathUtils.clamp((vy - 64) / 62, 0, 1));
        } else if (biome === 'lake_rally') {
          tmpCol.copy(pal.grassTint).lerp(pal.dirtTint, 0.35);
        } else if (biome === 'port' || biome === 'airport') {
          tmpCol.copy(pal.grassTint).lerp(industrialCol, 0.45);
        } else {
          tmpCol.copy(pal.grassTint).lerp(pal.hillTint, THREE.MathUtils.clamp(vy / 46, 0, 1));
        }
        const nVar = Math.sin(vx * 0.031) * Math.cos(vz * 0.037) * 0.05;
        colAttr.setXYZ(
          i,
          THREE.MathUtils.clamp(tmpCol.r + nVar, 0, 1),
          THREE.MathUtils.clamp(tmpCol.g + nVar, 0, 1),
          THREE.MathUtils.clamp(tmpCol.b + nVar, 0, 1)
        );
      }
      colAttr.needsUpdate = true;
    }
  };

  const localStride = CHUNK_SEG + 1;
  for (let gz = 0; gz < CHUNKS_PER_SIDE; gz++) {
    for (let gx = 0; gx < CHUNKS_PER_SIDE; gx++) {
      const x0 = originX + gx * CHUNK_SIZE;
      const z0 = originZ + gz * CHUNK_SIZE;
      const cx = x0 + CHUNK_SIZE * 0.5;
      const cz = z0 + CHUNK_SIZE * 0.5;

      const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SEG, CHUNK_SEG);
      geo.rotateX(-Math.PI / 2);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(posAttr.count * 3);
      for (let ly = 0; ly < localStride; ly++) {
        const globalIz = gz * CHUNK_SEG + ly;
        const wz = originZ + globalIz * cellStep;
        const gRow = globalIz * STRIDE;
        const lRow = ly * localStride;
        for (let lx = 0; lx < localStride; lx++) {
          const globalIx = gx * CHUNK_SEG + lx;
          const wx = originX + globalIx * cellStep;
          const wy = bakedHeights[gRow + globalIx];
          posAttr.setXYZ(lRow + lx, wx, wy, wz);
        }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mesh = new THREE.Mesh(geo, terrainMat);
      mesh.receiveShadow = quality.shadows;
      mesh.castShadow = false;
      group.add(mesh);
      terrainChunks.push({ mesh, cx, cz, baseGeo: geo });
    }
  }
  paintTerrainChunks(curSeason);

  // Distant HLOD Mountain Skyline Ring wrapping cleanly outside the 5.5x5.5 km world (open horizon over Southern Sea!)
  const hlodGeo = new THREE.CylinderGeometry(3950, 4250, 340, 84, 3, true);
  const hPos = hlodGeo.attributes.position;
  for (let i = 0; i < hPos.count; i++) {
    const x = hPos.getX(i);
    const y = hPos.getY(i);
    const z = hPos.getZ(i);
    const ang = Math.atan2(z, x);
    const frac = (y + 170) / 340;
    // Lower ridge over the open Southern Mediterranean Sea (z < -1800) so the ocean horizon breathes!
    const seaOpenMask = z < -1800 ? 0.14 : 1.0;
    const ridge = (0.35 + 0.38 * Math.abs(Math.sin(ang * 5.0 + 0.8)) + 0.27 * Math.abs(Math.cos(ang * 13.0))) * seaOpenMask;
    hPos.setY(i, -22 + frac * 340 * ridge);
  }
  hlodGeo.computeVertexNormals();
  const hlodMat = new THREE.MeshLambertMaterial({
    color: '#6b7788',
    map: pbrRock?.albedo ?? null,
    side: THREE.BackSide
  });
  const hlodSkyline = new THREE.Mesh(hlodGeo, hlodMat);
  group.add(hlodSkyline);

  // ==================== 3. FRESNEL EMERALD LAKE + MEDITERRANEAN SEA BAY ====================
  const lakeMat: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial = useGpuPbr
    ? new THREE.MeshStandardMaterial({
        color: SEASON_PALETTES[curSeason].lakeColor,
        normalMap: pbrSand?.normal ?? null,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughness: SEASON_PALETTES[curSeason].lakeRoughness,
        metalness: curSeason === 'winter' ? 0.28 : 0.76,
        envMap: envMap!,
        envMapIntensity: 1.7,
        transparent: curSeason !== 'winter',
        opacity: curSeason === 'winter' ? 1.0 : 0.90
      })
    : new THREE.MeshPhongMaterial({
        color: SEASON_PALETTES[curSeason].lakeColor,
        normalMap: quality.shadows ? (pbrSand?.normal ?? null) : null,
        normalScale: new THREE.Vector2(0.18, 0.18),
        specular: '#d4f0ff',
        shininess: curSeason === 'winter' ? 48 : 115,
        transparent: curSeason !== 'winter',
        opacity: curSeason === 'winter' ? 1.0 : 0.90
      });
  const lakeMesh = new THREE.Mesh(new THREE.CircleGeometry(LAKE_RADIUS + 20, 48), lakeMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.set(LAKE_CENTER_X, LAKE_WATER_Y + 0.16, LAKE_CENTER_Z);
  lakeMesh.receiveShadow = quality.shadows;
  group.add(lakeMesh);

  // Sparkling Southern Mediterranean Sea Plane (beneath the 800m Ponte Orizzonte Suspension Bridge!)
  const seaMat: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial = useGpuPbr
    ? new THREE.MeshStandardMaterial({
        color: '#0b5c8e',
        normalMap: pbrSand?.normal ?? null,
        normalScale: new THREE.Vector2(0.30, 0.30),
        roughness: 0.14,
        metalness: 0.58,
        envMap: envMap!,
        envMapIntensity: 1.55,
        transparent: false,
        opacity: 1.0
      })
    : new THREE.MeshPhongMaterial({
        color: '#0c659c',
        normalMap: quality.shadows ? (pbrSand?.normal ?? null) : null,
        normalScale: new THREE.Vector2(0.24, 0.24),
        specular: '#bce8ff',
        shininess: 125
      });
  const seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(6600, 1950), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(0, SEA_WATER_Y + 0.12, -2610);
  seaMesh.receiveShadow = quality.shadows;
  group.add(seaMesh);

  // ==================== 4. REAL PBR ROADS + PAINTED SHOULDERS/CURBS (4 DRAW CALLS TOTAL!) ====================
  const asphaltTex = createRoadAsphaltOverlayTexture();
  const dirtTex = createDirtRallyTexture();
  const concreteTex = createRunwayConcreteTexture();

  const roadBuckets: Record<'asphalt' | 'dirt' | 'concrete', { pos: number[]; uv: number[]; idx: number[]; vOff: number }> = {
    asphalt: { pos: [], uv: [], idx: [], vOff: 0 },
    dirt: { pos: [], uv: [], idx: [], vOff: 0 },
    concrete: { pos: [], uv: [], idx: [], vOff: 0 }
  };
  const curbBucket = { pos: [] as number[], idx: [] as number[], vOff: 0 };

  for (const seg of network.segments) {
    const b = roadBuckets[seg.surface];
    const rx = -seg.dirZ * seg.halfWidth;
    const rz = seg.dirX * seg.halfWidth;
    const lift = 0.30;
    const vLen = seg.len / 14;

    b.pos.push(
      seg.x0 - rx, seg.y0 + lift, seg.z0 - rz,
      seg.x0 + rx, seg.y0 + lift, seg.z0 + rz,
      seg.x1 - rx, seg.y1 + lift, seg.z1 - rz,
      seg.x1 + rx, seg.y1 + lift, seg.z1 + rz
    );
    b.uv.push(0, 0, 1, 0, 0, vLen, 1, vLen);
    const o = b.vOff;
    // Upward (+Y) counter-clockwise winding order so every asphalt/concrete/dirt road renders crisply from above!
    b.idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    b.vOff += 4;

    // Grounded road shoulder skirt OR Bridge Box-Girder + Parapet Wall for Ocean Suspension Bridge!
    if (seg.surface !== 'dirt') {
      if (seg.isBridge) {
        const deckOut = seg.halfWidth + 0.85;
        const bx = -seg.dirZ * deckOut;
        const bz = seg.dirX * deckOut;
        for (const sgn of [-1, 1]) {
          // Outer steel box-girder fascia (y + 1.15 parapet down to y - 2.2 structural underside)
          const co = curbBucket.vOff;
          curbBucket.pos.push(
            seg.x0 + sgn * bx, seg.y0 + lift + 0.95, seg.z0 + sgn * bz,
            seg.x0 + sgn * bx, seg.y0 - 2.2, seg.z0 + sgn * bz,
            seg.x1 + sgn * bx, seg.y1 + lift + 0.95, seg.z1 + sgn * bz,
            seg.x1 + sgn * bx, seg.y1 - 2.2, seg.z1 + sgn * bz
          );
          if (sgn > 0) curbBucket.idx.push(co, co + 1, co + 2, co + 1, co + 3, co + 2);
          else curbBucket.idx.push(co, co + 2, co + 1, co + 1, co + 2, co + 3);
          curbBucket.vOff += 4;
        }
      } else {
        const curbOut = seg.halfWidth + 2.4;
        const ox = -seg.dirZ * curbOut;
        const oz = seg.dirX * curbOut;
        for (const sgn of [-1, 1]) {
          const co = curbBucket.vOff;
          curbBucket.pos.push(
            seg.x0 + sgn * rx, seg.y0 + lift - 0.02, seg.z0 + sgn * rz,
            seg.x0 + sgn * ox, seg.y0 - 1.35, seg.z0 + sgn * oz,
            seg.x1 + sgn * rx, seg.y1 + lift - 0.02, seg.z1 + sgn * rz,
            seg.x1 + sgn * ox, seg.y1 - 1.35, seg.z1 + sgn * oz
          );
          if (sgn > 0) curbBucket.idx.push(co, co + 1, co + 2, co + 1, co + 3, co + 2);
          else curbBucket.idx.push(co, co + 2, co + 1, co + 1, co + 2, co + 3);
          curbBucket.vOff += 4;
        }
      }
    }
  }

  const useRoadNormals = quality.shadows && !isSoftwareRenderer;
  const roadNormalTex = pbrAsphalt?.normal ? pbrAsphalt.normal.clone() : null;
  if (roadNormalTex) {
    roadNormalTex.wrapS = THREE.RepeatWrapping;
    roadNormalTex.wrapT = THREE.RepeatWrapping;
    roadNormalTex.repeat.set(4, 4);
    roadNormalTex.needsUpdate = true;
  }
  const roadOrmTex = pbrAsphalt?.orm ? pbrAsphalt.orm.clone() : null;
  if (roadOrmTex) {
    roadOrmTex.wrapS = THREE.RepeatWrapping;
    roadOrmTex.wrapT = THREE.RepeatWrapping;
    roadOrmTex.repeat.set(4, 4);
    roadOrmTex.needsUpdate = true;
  }
  const roadUniforms = {
    uScanAsphalt: { value: pbrAsphalt?.albedo ?? asphaltTex },
    uHasScanAsphalt: { value: pbrAsphalt ? 1.0 : 0.0 },
    uWetRoad: { value: curWeather === 'rain' ? 0.94 : 0.0 }
  };

  const asphaltPbrMat = useGpuPbr
    ? new THREE.MeshStandardMaterial({
        map: pbrAsphalt?.albedo ?? asphaltTex,
        normalMap: roadNormalTex,
        normalScale: new THREE.Vector2(1.15, 1.15),
        roughnessMap: roadOrmTex,
        roughness: 0.84,
        metalness: 0.06,
        envMap: envMap!,
        envMapIntensity: 0.72,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      })
    : useRoadNormals
    ? new THREE.MeshPhongMaterial({
        map: asphaltTex,
        normalMap: roadNormalTex,
        normalScale: new THREE.Vector2(0.55, 0.55),
        specular: '#7b8ca4',
        shininess: 38,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      })
    : new THREE.MeshLambertMaterial({
        map: asphaltTex,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });

  // FH6 2K Photogrammetry Asphalt031 + Dual Rubbered Tire Grooves + Analytical Lines + Mirror Wet Puddles!
  if (useGpuPbr && asphaltPbrMat instanceof THREE.MeshStandardMaterial) {
    asphaltPbrMat.onBeforeCompile = (shader) => {
      shader.uniforms.uScanAsphalt = roadUniforms.uScanAsphalt;
      shader.uniforms.uHasScanAsphalt = roadUniforms.uHasScanAsphalt;
      shader.uniforms.uWetRoad = roadUniforms.uWetRoad;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vOwRoadUv;\nvarying vec3 vOwRoadPos;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvOwRoadUv = uv;\nvOwRoadPos = (modelMatrix * vec4(position, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uScanAsphalt;
           uniform float uHasScanAsphalt;
           uniform float uWetRoad;
           varying vec2 vOwRoadUv;
           varying vec3 vOwRoadPos;
           float owRHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
           float owRNoise(vec2 p) {
             vec2 i = floor(p); vec2 f = fract(p);
             f = f * f * (3.0 - 2.0 * f);
             return mix(mix(owRHash(i), owRHash(i + vec2(1.0, 0.0)), f.x),
                        mix(owRHash(i + vec2(0.0, 1.0)), owRHash(i + vec2(1.0, 1.0)), f.x), f.y);
           }`
        )
        .replace(
          '#include <map_fragment>',
          `float uLat = vOwRoadUv.x;
           float tarmacGain = mix(0.32, 0.22, uWetRoad);
           vec3 scanFine = uHasScanAsphalt > 0.5
             ? texture2D(uScanAsphalt, vOwRoadPos.xz * 0.28).rgb * tarmacGain
             : vec3(0.09, 0.10, 0.12);
           diffuseColor.rgb = scanFine;

           // Dual dark rubbered-in racing grooves + central bitumen seam + weathered outer shoulder dust
           float grooveL = exp(-pow((uLat - 0.27) * 6.4, 2.0));
           float grooveR = exp(-pow((uLat - 0.73) * 6.4, 2.0));
           float rubberGroove = clamp(grooveL + grooveR, 0.0, 1.0);
           float tarSeam = exp(-pow((uLat - 0.50) * 140.0, 2.0));
           float outerDust = smoothstep(0.39, 0.49, abs(uLat - 0.5));
           diffuseColor.rgb *= (1.0 - rubberGroove * 0.30 - tarSeam * 0.34 - outerDust * 0.10);

           // High-contrast wet asphalt darkening inside mirror puddle pools!
           if (uWetRoad > 0.05) {
             float puddleField = smoothstep(0.54, 0.70, owRNoise(vOwRoadPos.xz * 0.068)) * uWetRoad;
             diffuseColor.rgb *= (1.0 - puddleField * 0.45);
           }

           // Razor-sharp weathered white edge stripes & golden-amber dashed highway centerline
           float leftLine = smoothstep(0.018, 0.022, uLat) * (1.0 - smoothstep(0.036, 0.040, uLat));
           float rightLine = smoothstep(0.960, 0.964, uLat) * (1.0 - smoothstep(0.978, 0.982, uLat));
           float centerBand = smoothstep(0.492, 0.495, uLat) * (1.0 - smoothstep(0.505, 0.508, uLat));
           float centerDash = smoothstep(0.08, 0.16, sin(vOwRoadUv.y * 6.28318));
           float scuff = 0.88 * (1.0 - rubberGroove * 0.25);
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.74, 0.78) * scuff, max(leftLine, rightLine) * 0.92);
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.64, 0.16) * scuff, centerBand * centerDash * 0.90);`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
           float uLatR = vOwRoadUv.x;
           float rGroove = clamp(exp(-pow((uLatR - 0.27) * 6.4, 2.0)) + exp(-pow((uLatR - 0.73) * 6.4, 2.0)), 0.0, 1.0);
           roughnessFactor *= (1.0 - rGroove * 0.24);
           if (uWetRoad > 0.05) {
             float puddleSpec = smoothstep(0.54, 0.70, owRNoise(vOwRoadPos.xz * 0.068)) * uWetRoad;
             roughnessFactor = mix(roughnessFactor, 0.035, puddleSpec * 0.94);
           }`
        );
    };
  }

  const roadMaterials: Record<'asphalt' | 'dirt' | 'concrete', THREE.MeshStandardMaterial | THREE.MeshPhongMaterial | THREE.MeshLambertMaterial> = {
    asphalt: asphaltPbrMat,
    dirt: new THREE.MeshLambertMaterial({
      map: dirtTex,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    }),
    concrete: useGpuPbr
      ? new THREE.MeshStandardMaterial({
          map: concreteTex,
          normalMap: pbrAsphalt?.normal ?? null,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: 0.64,
          metalness: 0.10,
          envMap: envMap!,
          envMapIntensity: 1.05,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        })
      : useRoadNormals
      ? new THREE.MeshPhongMaterial({
          map: concreteTex,
          normalMap: pbrAsphalt?.normal ?? null,
          normalScale: new THREE.Vector2(0.32, 0.32),
          specular: '#707b8a',
          shininess: 24,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        })
      : new THREE.MeshLambertMaterial({
          map: concreteTex,
          side: THREE.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2
        })
  };

  (['asphalt', 'dirt', 'concrete'] as const).forEach((surfKey) => {
    const b = roadBuckets[surfKey];
    if (b.pos.length === 0) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    geo.setIndex(b.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, roadMaterials[surfKey]);
    mesh.receiveShadow = quality.shadows;
    group.add(mesh);
  });

  if (curbBucket.pos.length > 0) {
    const curbGeo = new THREE.BufferGeometry();
    curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbBucket.pos, 3));
    curbGeo.setIndex(curbBucket.idx);
    curbGeo.computeVertexNormals();
    const curbMat = new THREE.MeshLambertMaterial({ color: '#454c57' });
    const curbMesh = new THREE.Mesh(curbGeo, curbMat);
    curbMesh.receiveShadow = quality.shadows;
    group.add(curbMesh);
  }

  // ==================== 5. INSTANCED FH6 GUARDRAILS, DRY-STONE WALLS, WOOD FENCES, CURBS, LAMPS & GANTRIES ====================
  const propDummy = new THREE.Object3D();
  const propCol = new THREE.Color();

  // Watertight Continuous 3D Extruded Concrete Tunnels (Follows exact slope & curve — ZERO roof holes, ZERO grass bleed!)
  const createTunnelInteriorTexture = (): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    // Clean architectural concrete tunnel vault panels
    ctx.fillStyle = '#5a6370';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle ribbed concrete panel seams along tunnel length (V) and arch rings (U)
    for (let x = 0; x < 512; x += 64) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fillRect(x, 0, 4, 512);
    }
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      ctx.fillRect(0, y, 512, 5);
      ctx.fillStyle = 'rgba(226, 232, 240, 0.14)';
      ctx.fillRect(0, y + 5, 512, 3);
    }
    // Lower light-reflective ceramic white safety wall band near both tunnel bases (U near 0.10..0.24 & 0.76..0.90)
    ctx.fillStyle = '#9aa6b8';
    ctx.fillRect(36, 0, 62, 512);
    ctx.fillRect(512 - 98, 0, 62, 512);
    // Warm highway safety amber-orange reflector stripe along both lower walls
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(54, 0, 12, 512);
    ctx.fillRect(512 - 66, 0, 12, 512);
    // Bright ceiling indirect wash near crown (U around 0.5)
    const crownGrad = ctx.createLinearGradient(170, 0, 342, 0);
    crownGrad.addColorStop(0, 'rgba(255,244,214,0)');
    crownGrad.addColorStop(0.5, 'rgba(255,244,214,0.32)');
    crownGrad.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = crownGrad;
    ctx.fillRect(170, 0, 172, 512);

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  };

  const tunnelWallTex = createTunnelInteriorTexture();
  const tunnelSegs = network.segments.filter((s) => s.isTunnel);
  if (tunnelSegs.length > 0) {
    // Group contiguous tunnel segments per roadId into watertight continuous runs
    const runs: Array<typeof tunnelSegs> = [];
    for (const seg of tunnelSegs) {
      const lastRun = runs[runs.length - 1];
      if (lastRun) {
        const prev = lastRun[lastRun.length - 1];
        if (prev.roadId === seg.roadId && Math.hypot(prev.x1 - seg.x0, prev.z1 - seg.z0) < 2.5) {
          lastRun.push(seg);
          continue;
        }
      }
      runs.push([seg]);
    }

    const tPos: number[] = [];
    const tUv: number[] = [];
    const tIdx: number[] = [];
    let tVOff = 0;

    const lPos: number[] = [];
    const lIdx: number[] = [];
    let lVOff = 0;

    // Horseshoe concrete tunnel cross-section: 15 rings from buried left skirt (-2.6m) over arch (+9.1m) to buried right skirt (-2.6m)
    const PROFILE_N = 14;
    const portalConfigs: Array<{ x: number; y: number; z: number; yaw: number; halfW: number }> = [];

    for (const run of runs) {
      const stationCount = run.length + 1;
      const pts: Array<{ x: number; y: number; z: number; rx: number; rz: number; halfW: number; distAcc: number }> = [];
      let distAcc = 0;

      for (let s = 0; s < stationCount; s++) {
        const segPrev = s > 0 ? run[s - 1] : null;
        const segNext = s < run.length ? run[s] : null;
        const px = segNext ? segNext.x0 : segPrev!.x1;
        const py = segNext ? segNext.y0 : segPrev!.y1;
        const pz = segNext ? segNext.z0 : segPrev!.z1;
        let dx = 0;
        let dz = 0;
        if (segPrev) { dx += segPrev.dirX; dz += segPrev.dirZ; }
        if (segNext) { dx += segNext.dirX; dz += segNext.dirZ; }
        const dl = Math.hypot(dx, dz) || 1;
        dx /= dl; dz /= dl;
        const rx = -dz;
        const rz = dx;
        const halfW = (segNext ?? segPrev!).halfWidth;
        if (s > 0) distAcc += segPrev!.len;
        pts.push({ x: px, y: py, z: pz, rx, rz, halfW, distAcc });

        if (s === 0 || s === stationCount - 1) {
          portalConfigs.push({ x: px, y: py, z: pz, yaw: Math.atan2(dx, dz), halfW });
        }
      }

      // Extrude continuous watertight vault shell
      const baseV = tVOff;
      for (let s = 0; s < stationCount; s++) {
        const st = pts[s];
        const archR = st.halfW + 2.35;
        const vCoord = st.distAcc / 16.0;
        for (let k = 0; k <= PROFILE_N; k++) {
          const u = k / PROFILE_N;
          let side = 0;
          let up = 0;
          if (k === 0) {
            side = -archR;
            up = -2.8;
          } else if (k === PROFILE_N) {
            side = archR;
            up = -2.8;
          } else {
            const ang = Math.PI - ((k - 1) / (PROFILE_N - 2)) * Math.PI; // PI (left) -> 0 (right)
            side = Math.cos(ang) * archR;
            up = 0.25 + Math.sin(ang) * 9.05;
          }
          tPos.push(st.x + st.rx * side, st.y + up, st.z + st.rz * side);
          tUv.push(u, vCoord);
          tVOff++;
        }
      }
      const stride = PROFILE_N + 1;
      for (let s = 0; s < stationCount - 1; s++) {
        for (let k = 0; k < PROFILE_N; k++) {
          const a = baseV + s * stride + k;
          const b = a + 1;
          const c = a + stride;
          const d = c + 1;
          tIdx.push(a, c, b, b, c, d);
        }
      }

      // Extrude continuous glowing overhead LED light strip along tunnel ceiling crown
      const baseL = lVOff;
      for (let s = 0; s < stationCount; s++) {
        const st = pts[s];
        const lw = 0.65;
        const ly = st.y + 8.95;
        lPos.push(
          st.x - st.rx * lw, ly, st.z - st.rz * lw,
          st.x + st.rx * lw, ly, st.z + st.rz * lw
        );
        lVOff += 2;
      }
      for (let s = 0; s < stationCount - 1; s++) {
        const a = baseL + s * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        lIdx.push(a, b, c, b, d, c);
      }
    }

    const tunnelGeo = new THREE.BufferGeometry();
    tunnelGeo.setAttribute('position', new THREE.Float32BufferAttribute(tPos, 3));
    tunnelGeo.setAttribute('uv', new THREE.Float32BufferAttribute(tUv, 2));
    tunnelGeo.setIndex(tIdx);
    tunnelGeo.computeVertexNormals();
    const tunnelMat = new THREE.MeshLambertMaterial({
      color: '#cfd6e0',
      emissive: '#343c4a',
      emissiveIntensity: 0.72,
      map: tunnelWallTex,
      side: THREE.DoubleSide
    });
    const tunnelShellMesh = new THREE.Mesh(tunnelGeo, tunnelMat);
    group.add(tunnelShellMesh);

    const ledGeo = new THREE.BufferGeometry();
    ledGeo.setAttribute('position', new THREE.Float32BufferAttribute(lPos, 3));
    ledGeo.setIndex(lIdx);
    const ledMat = new THREE.MeshBasicMaterial({ color: '#fff6de', side: THREE.DoubleSide, toneMapped: false });
    group.add(new THREE.Mesh(ledGeo, ledMat));

    // Solid Concrete & Stone Tunnel Entrance/Exit Portal Frames (1 InstancedMesh draw call!)
    if (portalConfigs.length > 0) {
      const pParts: THREE.BufferGeometry[] = [];
      const leftPillar = new THREE.BoxGeometry(3.2, 12.6, 2.8);
      leftPillar.translate(-12.2, 5.2, 0);
      pParts.push(leftPillar);
      const rightPillar = new THREE.BoxGeometry(3.2, 12.6, 2.8);
      rightPillar.translate(12.2, 5.2, 0);
      pParts.push(rightPillar);
      const lintel = new THREE.BoxGeometry(27.6, 3.6, 3.2);
      lintel.translate(0, 10.6, 0);
      pParts.push(lintel);
      const portalGeo = mergeGeometries(pParts, false)!;
      pParts.forEach((p) => p.dispose());
      const portalInst = new THREE.InstancedMesh(
        portalGeo,
        new THREE.MeshLambertMaterial({ color: '#8f98a6', map: pbrStoneWall?.albedo ?? null }),
        portalConfigs.length
      );
      portalConfigs.forEach((pc, idx) => {
        propDummy.position.set(pc.x, pc.y, pc.z);
        propDummy.rotation.set(0, pc.yaw, 0);
        propDummy.scale.set(Math.max(0.85, (pc.halfW + 2.4) / 11.2), 1, 1);
        propDummy.updateMatrix();
        portalInst.setMatrixAt(idx, propDummy.matrix);
      });
      portalInst.instanceMatrix.needsUpdate = true;
      group.add(portalInst);
    }
  }

  // Instanced Steel W-Beam Guardrails (100% Continuous on Bridges + Highway, Alpine Pass, Canyon & Coast!)
  const guardSegs = network.segments.filter(
    (s, idx) =>
      !s.isTunnel &&
      (s.isBridge ||
        ((s.roadId === 'grand_highway' ||
          s.roadId === 'alpine_pass' ||
          s.roadId === 'coastal_bridge_highway' ||
          s.roadId === 'coast_corniche' ||
          s.roadId === 'canyon_gorge_highway') &&
          idx % 2 === 0))
  );
  if (guardSegs.length > 0) {
    const railGeo = new THREE.BoxGeometry(0.24, 0.62, 14.2);
    const railMat = new THREE.MeshLambertMaterial({ color: '#cfd7e3' });
    const guardInst = new THREE.InstancedMesh(railGeo, railMat, guardSegs.length * 2);
    let gIdx = 0;
    for (const seg of guardSegs) {
      const mx = (seg.x0 + seg.x1) * 0.5;
      const my = (seg.y0 + seg.y1) * 0.5 + (seg.isBridge ? 1.02 : 0.78);
      const mz = (seg.z0 + seg.z1) * 0.5;
      const yaw = Math.atan2(seg.dirX, seg.dirZ);
      const slopePitch = -Math.atan((seg.y1 - seg.y0) / Math.max(1, seg.len));
      const off = seg.halfWidth + (seg.isBridge ? 0.72 : 1.05);
      for (const sgn of [-1, 1]) {
        propDummy.position.set(mx - seg.dirZ * off * sgn, my, mz + seg.dirX * off * sgn);
        propDummy.rotation.order = 'YXZ';
        propDummy.rotation.set(slopePitch, yaw, 0);
        propDummy.scale.set(1, seg.isBridge ? 1.25 : 1, seg.isBridge ? (seg.len + 2.2) / 14.2 : Math.max(0.5, seg.len / 13.5));
        propDummy.updateMatrix();
        guardInst.setMatrixAt(gIdx++, propDummy.matrix);
      }
    }
    guardInst.instanceMatrix.needsUpdate = true;
    group.add(guardInst);
  }

  // Instanced FH6 Countryside Split-Oak Wooden Post-and-Rail Fences + Mossy Dry-Stone Walls (2 draw calls total!)
  if (quality.shadows && !isSoftwareRenderer) {
    const fenceSegs = network.segments.filter(
      (s, idx) => !s.isTunnel && !s.isBridge && (s.roadId === 'lake_rally' || s.roadId === 'grand_highway') && idx % 3 === 0
    );
    if (fenceSegs.length > 0) {
      const wfParts: THREE.BufferGeometry[] = [];
      for (const zOff of [-2.4, 2.4]) {
        const post = new THREE.BoxGeometry(0.14, 1.25, 0.14);
        post.translate(0, 0.58, zOff);
        wfParts.push(post);
      }
      for (const yRail of [0.42, 0.84]) {
        const rail = new THREE.BoxGeometry(0.06, 0.11, 5.2);
        rail.translate(-0.05, yRail, 0);
        wfParts.push(rail);
      }
      const wfGeo = mergeGeometries(wfParts, false)!;
      wfParts.forEach((g) => g.dispose());
      const wfMat = new THREE.MeshLambertMaterial({ color: '#5b4430' });
      const wfInst = new THREE.InstancedMesh(wfGeo, wfMat, fenceSegs.length * 2);
      let wfCount = 0;
      for (const seg of fenceSegs) {
        const mx = (seg.x0 + seg.x1) * 0.5;
        const my = (seg.y0 + seg.y1) * 0.5;
        const mz = (seg.z0 + seg.z1) * 0.5;
        if (Math.hypot(mx, mz) < 170) continue;
        const yaw = Math.atan2(seg.dirX, seg.dirZ);
        const off = seg.halfWidth + 3.2;
        for (const sgn of [-1, 1]) {
          propDummy.position.set(mx - seg.dirZ * off * sgn, my - 0.12, mz + seg.dirX * off * sgn);
          propDummy.rotation.set(0, yaw, 0);
          propDummy.scale.set(1, 1, 1);
          propDummy.updateMatrix();
          wfInst.setMatrixAt(wfCount++, propDummy.matrix);
        }
      }
      wfInst.count = wfCount;
      wfInst.instanceMatrix.needsUpdate = true;
      group.add(wfInst);
    }

    // Photogrammetry-Scanned Mossy Dry-Stone Countryside Wall Segments along Alpine Pass!
    const stoneSegs = network.segments.filter((s, idx) => !s.isTunnel && s.roadId === 'alpine_pass' && idx % 3 === 1);
    if (stoneSegs.length > 0) {
      const swGeo = new THREE.BoxGeometry(0.55, 1.05, 8.6);
      const swMat = new THREE.MeshLambertMaterial({
        map: pbrStoneWall?.albedo ?? pbrRock?.albedo ?? null,
        color: '#8e8a82'
      });
      const swInst = new THREE.InstancedMesh(swGeo, swMat, stoneSegs.length * 2);
      let swCount = 0;
      for (const seg of stoneSegs) {
        const mx = (seg.x0 + seg.x1) * 0.5;
        const my = (seg.y0 + seg.y1) * 0.5;
        const mz = (seg.z0 + seg.z1) * 0.5;
        const yaw = Math.atan2(seg.dirX, seg.dirZ);
        const off = seg.halfWidth + 2.4;
        for (const sgn of [-1, 1]) {
          propDummy.position.set(mx - seg.dirZ * off * sgn, my + 0.36, mz + seg.dirX * off * sgn);
          propDummy.rotation.set(0, yaw, 0);
          propDummy.scale.set(1, 1, 1);
          propDummy.updateMatrix();
          swInst.setMatrixAt(swCount++, propDummy.matrix);
        }
      }
      swInst.count = swCount;
      swInst.instanceMatrix.needsUpdate = true;
      swInst.receiveShadow = true;
      group.add(swInst);
    }

    // 3D Raised Bicolore Red/White Apex Racing Curbs along Alpine Pass, Festival Ring & Autodromo Horizon!
    const rcSegs = network.segments.filter(
      (s, idx) =>
        !s.isTunnel &&
        (s.roadId === 'alpine_pass' || s.roadId === 'festival_ring' || s.roadId === 'stadium_circuit') &&
        idx % 2 === 0
    );
    if (rcSegs.length > 0) {
      const rcGeo = new THREE.BoxGeometry(0.85, 0.12, 7.6);
      const rcMat = new THREE.MeshLambertMaterial({ map: getCurbTexture(['#d61f26', '#eef2f6']) });
      const rcInst = new THREE.InstancedMesh(rcGeo, rcMat, rcSegs.length * 2);
      let rcCount = 0;
      for (const seg of rcSegs) {
        const mx = (seg.x0 + seg.x1) * 0.5;
        const my = (seg.y0 + seg.y1) * 0.5 + 0.30;
        const mz = (seg.z0 + seg.z1) * 0.5;
        const yaw = Math.atan2(seg.dirX, seg.dirZ);
        const off = seg.halfWidth + 0.38;
        for (const sgn of [-1, 1]) {
          propDummy.position.set(mx - seg.dirZ * off * sgn, my, mz + seg.dirX * off * sgn);
          propDummy.rotation.set(0, yaw, 0);
          propDummy.scale.set(1, 1, 1);
          propDummy.updateMatrix();
          rcInst.setMatrixAt(rcCount++, propDummy.matrix);
        }
      }
      rcInst.count = rcCount;
      rcInst.instanceMatrix.needsUpdate = true;
      group.add(rcInst);
    }
  }

  // Instanced Curved Modern Highway, Bridge & Neon Downtown LED Streetlamps (2 draw calls total!)
  const lampSegs = network.segments.filter(
    (s, idx) =>
      !s.isTunnel &&
      (s.roadId === 'grand_highway' ||
        s.roadId === 'festival_ring' ||
        s.roadId === 'central_spine' ||
        s.roadId === 'coastal_bridge_highway' ||
        s.roadId.startsWith('city_')) &&
      idx % 4 === 0
  );
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: '#fff3d6', toneMapped: false });
  if (lampSegs.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 8.6, 6);
    const poleMat = new THREE.MeshLambertMaterial({ color: '#556378' });
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampSegs.length);
    const headGeo = new THREE.BoxGeometry(1.8, 0.24, 0.48);
    const headInst = new THREE.InstancedMesh(headGeo, lampHeadMat, lampSegs.length);
    lampSegs.forEach((seg, i) => {
      const sgn = i % 2 === 0 ? 1 : -1;
      const off = seg.halfWidth + (seg.isBridge ? 1.15 : 2.35);
      const lx = seg.x0 - seg.dirZ * off * sgn;
      const lz = seg.z0 + seg.dirX * off * sgn;
      const yaw = Math.atan2(seg.dirX, seg.dirZ);
      propDummy.position.set(lx, seg.y0 + 4.3, lz);
      propDummy.rotation.set(0, yaw, 0);
      propDummy.scale.set(1, 1, 1);
      propDummy.updateMatrix();
      poleInst.setMatrixAt(i, propDummy.matrix);

      propDummy.position.set(lx + seg.dirZ * 1.0 * sgn, seg.y0 + 8.5, lz - seg.dirX * 1.0 * sgn);
      propDummy.updateMatrix();
      headInst.setMatrixAt(i, propDummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    headInst.instanceMatrix.needsUpdate = true;
    group.add(poleInst, headInst);
  }

  // Instanced Yellow/Black Alpine Hairpin Chevron Signs (1 draw call!)
  const chevronTex = createChevronSignTexture();
  const alpineSegs = network.segments.filter((s, idx) => s.roadId === 'alpine_pass' && idx % 5 === 0);
  if (alpineSegs.length > 0) {
    const chevInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.8, 1.8, 0.14),
      new THREE.MeshLambertMaterial({ map: chevronTex }),
      alpineSegs.length
    );
    alpineSegs.forEach((seg, i) => {
      const sgn = i % 2 === 0 ? 1 : -1;
      const off = seg.halfWidth + 2.0;
      propDummy.position.set(seg.x0 - seg.dirZ * off * sgn, seg.y0 + 1.65, seg.z0 + seg.dirX * off * sgn);
      propDummy.rotation.set(0, Math.atan2(seg.dirX, seg.dirZ), 0);
      propDummy.scale.set(1, 1, 1);
      propDummy.updateMatrix();
      chevInst.setMatrixAt(i, propDummy.matrix);
    });
    chevInst.instanceMatrix.needsUpdate = true;
    group.add(chevInst);
  }

  // ==================== 6. ARCHITECTURAL HORIZON FESTIVAL CENTRAL HUB (0, 2, 0) ====================
  const festivalGroup = new THREE.Group();
  const plazaTex = createFestivalPlazaTexture();
  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(144, 52),
    useGpuPbr
      ? new THREE.MeshStandardMaterial({
          map: plazaTex,
          normalMap: pbrAsphalt?.normal ?? null,
          normalScale: new THREE.Vector2(0.32, 0.32),
          roughness: 0.44,
          metalness: 0.22,
          envMap: envMap!,
          envMapIntensity: 1.1
        })
      : useRoadNormals
      ? new THREE.MeshPhongMaterial({
          map: plazaTex,
          normalMap: pbrAsphalt?.normal ?? null,
          normalScale: new THREE.Vector2(0.28, 0.28),
          specular: '#70829a',
          shininess: 32
        })
      : new THREE.MeshLambertMaterial({ map: plazaTex })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 2.22, 0);
  plaza.receiveShadow = quality.shadows;
  festivalGroup.add(plaza);

  const archSteelMat = new THREE.MeshLambertMaterial({ color: '#3b4659' });
  const chromeSteelMat = useGpuPbr
    ? new THREE.MeshStandardMaterial({ color: '#dce4f0', roughness: 0.24, metalness: 0.84, envMap: envMap!, envMapIntensity: 1.35 })
    : new THREE.MeshPhongMaterial({ color: '#d8e0ec', specular: '#ffffff', shininess: 85 });
  const neonPinkMat = new THREE.MeshBasicMaterial({ color: '#ff1464' });
  const neonGoldMat = new THREE.MeshBasicMaterial({ color: '#ffb703' });
  const bannerTex = createFestivalBannerTexture();
  const stageScreenTex = createStageScreenTexture();

  // Iconic Festival Steel-Truss Main Arch straddling Central Spine at z = 65
  for (const side of [-16.5, 16.5]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(2.8, 17.5, 3.4), archSteelMat);
    pil.position.set(side, 10.8, 65);
    pil.castShadow = quality.shadows;
    festivalGroup.add(pil);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.35, 16.8, 3.6), neonPinkMat);
    strip.position.set(side + (side > 0 ? -1.45 : 1.45), 10.8, 65);
    festivalGroup.add(strip);
  }
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(37, 4.6, 3.8), archSteelMat);
  crossbar.position.set(0, 20.0, 65);
  festivalGroup.add(crossbar);
  const archBanner = new THREE.Mesh(
    new THREE.PlaneGeometry(33.5, 3.6),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
  );
  archBanner.position.set(0, 20.0, 63.0);
  archBanner.rotation.y = Math.PI;
  const archBannerBack = new THREE.Mesh(
    new THREE.PlaneGeometry(33.5, 3.6),
    new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
  );
  archBannerBack.position.set(0, 20.0, 67.0);
  festivalGroup.add(archBanner, archBannerBack);

  // Detailed Rotating 56m Festival Ferris Wheel at (-68, 2, 58) — GPU Instanced
  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(-68, 32, 58);
  const fwRimOuter = new THREE.Mesh(new THREE.TorusGeometry(26, 0.65, 8, 36), chromeSteelMat);
  const fwRimInner = new THREE.Mesh(new THREE.TorusGeometry(23.5, 0.35, 6, 32), archSteelMat);
  const fwNeonRing = new THREE.Mesh(new THREE.TorusGeometry(24.8, 0.22, 6, 32), neonPinkMat);
  const fwHub = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 2.2, 16), archSteelMat);
  fwHub.rotation.x = Math.PI / 2;
  const fwHubGlow = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 2.45, 16), neonGoldMat);
  fwHubGlow.rotation.x = Math.PI / 2;
  ferrisWheel.add(fwRimOuter, fwRimInner, fwNeonRing, fwHub, fwHubGlow);

  const spokeMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.16, 52, 6), chromeSteelMat, 16);
  const gondolaMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.5, 2.1, 2.1),
    new THREE.MeshLambertMaterial({ color: '#ffffff' }),
    16
  );
  const fwColors = ['#ff1464', '#ffb703', '#00d4ff', '#f8fafc'];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    propDummy.position.set(0, 0, 0);
    propDummy.rotation.set(0, 0, a);
    propDummy.scale.set(1, 1, 1);
    propDummy.updateMatrix();
    spokeMesh.setMatrixAt(i, propDummy.matrix);

    propDummy.position.set(Math.cos(a) * 26, Math.sin(a) * 26, 0);
    propDummy.rotation.set(0, 0, 0);
    propDummy.updateMatrix();
    gondolaMesh.setMatrixAt(i, propDummy.matrix);
    gondolaMesh.setColorAt(i, propCol.set(fwColors[i % fwColors.length]));
  }
  spokeMesh.instanceMatrix.needsUpdate = true;
  gondolaMesh.instanceMatrix.needsUpdate = true;
  if (gondolaMesh.instanceColor) gondolaMesh.instanceColor.needsUpdate = true;
  ferrisWheel.add(spokeMesh, gondolaMesh);
  festivalGroup.add(ferrisWheel);

  const legInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.55, 0.85, 34, 8), archSteelMat, 4);
  let legIdx = 0;
  for (const dz of [-4.5, 4.5]) {
    for (const sgn of [-1, 1]) {
      propDummy.position.set(-68 + sgn * 8.2, 17, 58 + dz);
      propDummy.rotation.set(0, 0, sgn * 0.25);
      propDummy.scale.set(1, 1, 1);
      propDummy.updateMatrix();
      legInst.setMatrixAt(legIdx++, propDummy.matrix);
    }
  }
  legInst.instanceMatrix.needsUpdate = true;
  festivalGroup.add(legInst);

  // Detailed Festival Main Concert Stage at (68, 2, 55) with Steel Truss Rigging & EQ LED Wall!
  const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 2.4, 18), archSteelMat);
  stageDeck.position.set(68, 3.4, 55);
  const stageBackWall = new THREE.Mesh(new THREE.BoxGeometry(34, 14, 1.4), archSteelMat);
  stageBackWall.position.set(68, 10.6, 62.5);
  const stageRoof = new THREE.Mesh(new THREE.BoxGeometry(38, 1.4, 21), archSteelMat);
  stageRoof.position.set(68, 18.2, 55);
  const stageScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(25, 11.5),
    new THREE.MeshBasicMaterial({ map: stageScreenTex, side: THREE.DoubleSide })
  );
  stageScreen.position.set(68, 10.8, 61.6);
  stageScreen.rotation.y = Math.PI;
  const stageNeonTrim = new THREE.Mesh(new THREE.BoxGeometry(36.2, 0.35, 0.4), neonPinkMat);
  stageNeonTrim.position.set(68, 17.4, 44.6);
  // 4 Vertical Truss Columns + Twin Speaker Towers
  const trussInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 14.8, 1.1), chromeSteelMat, 4);
  [[-16.5, -8.5], [16.5, -8.5], [-16.5, 8.5], [16.5, 8.5]].forEach(([dx, dz], i) => {
    propDummy.position.set(68 + dx, 10.8, 55 + dz);
    propDummy.rotation.set(0, 0, 0);
    propDummy.scale.set(1, 1, 1);
    propDummy.updateMatrix();
    trussInst.setMatrixAt(i, propDummy.matrix);
  });
  trussInst.instanceMatrix.needsUpdate = true;
  festivalGroup.add(stageDeck, stageBackWall, stageRoof, stageScreen, stageNeonTrim, trussInst);

  // Festival Perimeter Flag Banners (1 InstancedMesh!)
  const flagPoleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.1, 7.2, 6), chromeSteelMat, 16);
  const flagClothInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.6, 2.8, 0.08),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    16
  );
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const fx = Math.cos(a) * 134;
    const fz = Math.sin(a) * 134;
    propDummy.position.set(fx, 5.8, fz);
    propDummy.rotation.set(0, -a, 0);
    propDummy.scale.set(1, 1, 1);
    propDummy.updateMatrix();
    flagPoleInst.setMatrixAt(i, propDummy.matrix);

    propDummy.position.set(fx + Math.cos(a) * 0.9, 7.6, fz + Math.sin(a) * 0.9);
    propDummy.updateMatrix();
    flagClothInst.setMatrixAt(i, propDummy.matrix);
    flagClothInst.setColorAt(i, propCol.set(fwColors[i % 3]));
  }
  flagPoleInst.instanceMatrix.needsUpdate = true;
  flagClothInst.instanceMatrix.needsUpdate = true;
  if (flagClothInst.instanceColor) flagClothInst.instanceColor.needsUpdate = true;
  festivalGroup.add(flagPoleInst, flagClothInst);

  // Register solid colliders for Festival Hub landmarks (Arch pillars, Concert Stage, Ferris Wheel base)
  network.addCircleObstacle(-16.5, 65, 2.2);
  network.addCircleObstacle(16.5, 65, 2.2);
  network.addBoxObstacle(68, 55, 19.0, 10.0, 0);
  network.addBoxObstacle(-68, 58, 10.5, 6.5, 0);

  group.add(festivalGroup);

  // ==================== 7. AIRPORT DRAG STRIP + CORRUGATED HANGARS + NHRA CHRISTMAS TREE ====================
  const airportGroup = new THREE.Group();
  const hangarTex = createCorrugatedHangarTexture();
  const hangarWallMat = new THREE.MeshLambertMaterial({
    map: hangarTex
  });
  const hangarRoofMat = new THREE.MeshLambertMaterial({
    color: '#828e9e'
  });
  const hangarBodyInst = new THREE.InstancedMesh(new THREE.BoxGeometry(44, 15, 56), hangarWallMat, 3);
  const hangarRoofGeo = new THREE.CylinderGeometry(22, 22, 56, 14, 1, false, -Math.PI / 2, Math.PI);
  hangarRoofGeo.rotateX(-Math.PI / 2);
  const hangarRoofInst = new THREE.InstancedMesh(hangarRoofGeo, hangarRoofMat, 3);
  for (let i = 0; i < 3; i++) {
    const hz = -260 + i * 210;
    propDummy.position.set(845, 9.5, hz);
    propDummy.rotation.set(0, 0, 0);
    propDummy.scale.set(1, 1, 1);
    propDummy.updateMatrix();
    hangarBodyInst.setMatrixAt(i, propDummy.matrix);
    network.addBoxObstacle(845, hz, 22.5, 28.5, 0);

    propDummy.position.set(845, 17, hz);
    propDummy.updateMatrix();
    hangarRoofInst.setMatrixAt(i, propDummy.matrix);
  }
  hangarBodyInst.instanceMatrix.needsUpdate = true;
  hangarRoofInst.instanceMatrix.needsUpdate = true;
  airportGroup.add(hangarBodyInst, hangarRoofInst);

  // Glass & Concrete ATC Control Tower + Rotating Radar
  const atcStem = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, 34, 12), hangarRoofMat);
  atcStem.position.set(828, 19, -370);
  const atcCab = new THREE.Mesh(
    new THREE.CylinderGeometry(7.5, 5.6, 6.8, 12),
    new THREE.MeshPhongMaterial({ color: '#102236', specular: '#c0e4ff', shininess: 140 })
  );
  atcCab.position.set(828, 38.2, -370);
  const atcCap = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 7.6, 1.2, 12), archSteelMat);
  atcCap.position.set(828, 42.1, -370);
  airportGroup.add(atcStem, atcCab, atcCap);
  network.addCircleObstacle(828, -370, 5.8);

  // Authentic Matte-Black Steel NHRA Drag Christmas Tree at (752, 2, -402) with Hooded LED Lenses!
  const treeBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 1.5), archSteelMat);
  treeBase.position.set(752, 2.35, -402);
  const treePost = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 6.4, 8), archSteelMat);
  treePost.position.set(752, 5.5, -402);
  const treeBoard = new THREE.Mesh(new THREE.BoxGeometry(1.85, 4.45, 0.42), archSteelMat);
  treeBoard.position.set(752, 5.85, -402);
  const treeTopBar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 0.55), neonGoldMat);
  treeTopBar.position.set(752, 8.15, -402);
  airportGroup.add(treeBase, treePost, treeBoard, treeTopBar);
  network.addCircleObstacle(752, -402, 1.1);

  const bulbDefs: Array<{ key: string; y: number }> = [
    { key: 'stage', y: 7.45 },
    { key: 'amber1', y: 6.7 },
    { key: 'amber2', y: 6.0 },
    { key: 'amber3', y: 5.3 },
    { key: 'green', y: 4.55 },
    { key: 'red', y: 3.9 }
  ];
  const dragBulbInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    bulbDefs.length * 2
  );
  const dragHoodInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.27, 0.27, 0.36, 10, 1, true, -Math.PI * 0.5, Math.PI),
    archSteelMat,
    bulbDefs.length * 2
  );
  const offCol = new THREE.Color('#1a1f28');
  bulbDefs.forEach((bd, rowIdx) => {
    [-0.46, 0.46].forEach((dx, sideIdx) => {
      const idx = rowIdx * 2 + sideIdx;
      propDummy.position.set(752 + dx, bd.y, -402.28);
      propDummy.rotation.set(0, 0, 0);
      propDummy.scale.set(1, 1, 1);
      propDummy.updateMatrix();
      dragBulbInst.setMatrixAt(idx, propDummy.matrix);
      dragBulbInst.setColorAt(idx, offCol);

      propDummy.position.set(752 + dx, bd.y + 0.04, -402.38);
      propDummy.rotation.set(-Math.PI / 2, 0, 0);
      propDummy.updateMatrix();
      dragHoodInst.setMatrixAt(idx, propDummy.matrix);
    });
  });
  dragBulbInst.instanceMatrix.needsUpdate = true;
  dragHoodInst.instanceMatrix.needsUpdate = true;
  if (dragBulbInst.instanceColor) dragBulbInst.instanceColor.needsUpdate = true;
  airportGroup.add(dragBulbInst, dragHoodInst);

  const setDragTreeLight = (state: DragTreeState) => {
    const colHex = [
      state !== 'off' ? '#ffffff' : '#1a1f28',
      state === 'amber1' || state === 'amber2' || state === 'amber3' ? '#fbbf24' : '#1a1f28',
      state === 'amber2' || state === 'amber3' ? '#fbbf24' : '#1a1f28',
      state === 'amber3' ? '#fbbf24' : '#1a1f28',
      state === 'green' ? '#22c55e' : '#1a1f28',
      state === 'red' ? '#ef4444' : '#1a1f28'
    ];
    for (let r = 0; r < 6; r++) {
      propCol.set(colHex[r]);
      dragBulbInst.setColorAt(r * 2, propCol);
      dragBulbInst.setColorAt(r * 2 + 1, propCol);
    }
    if (dragBulbInst.instanceColor) dragBulbInst.instanceColor.needsUpdate = true;
  };
  group.add(airportGroup);

  // ==================== 8. INDUSTRIAL PORT CONTAINERS & HARBOR CRANES ====================
  const portGroup = new THREE.Group();
  const containerGeo = new THREE.BoxGeometry(12.2, 2.9, 2.6);
  const containerMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const containerMesh = new THREE.InstancedMesh(containerGeo, containerMat, 96);
  const contColors = ['#be123c', '#0369a1', '#d97706', '#15803d', '#334155', '#c2410c'];
  let cIdx = 0;
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (cIdx >= 96) break;
      const cx = 420 + (row % 4) * 185 + (col % 2) * 16;
      const cz = -690 - Math.floor(row / 4) * 175 + Math.floor(col / 2) * 14;
      const nr = network.findNearestRoad(cx, cz);
      if (nr.dist < 18) {
        propDummy.position.set(0, -999, 0);
        propDummy.scale.setScalar(0);
      } else {
        const stack = col % 3 === 0 ? 2 : 1;
        const rotY = (row % 2) * (Math.PI / 2);
        propDummy.position.set(cx, 1.65 + (stack === 2 ? 4.35 : 1.45), cz);
        propDummy.rotation.set(0, rotY, 0);
        propDummy.scale.set(1, 1, 1);
        network.addBoxObstacle(cx, cz, 6.4, 1.6, rotY);
      }
      propDummy.updateMatrix();
      containerMesh.setMatrixAt(cIdx, propDummy.matrix);
      containerMesh.setColorAt(cIdx, propCol.set(contColors[(row + col) % contColors.length]));
      cIdx++;
    }
  }
  containerMesh.instanceMatrix.needsUpdate = true;
  if (containerMesh.instanceColor) containerMesh.instanceColor.needsUpdate = true;
  portGroup.add(containerMesh);

  const craneMat = new THREE.MeshLambertMaterial({ color: '#dc2626' });
  for (const cz of [-740, -1040]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5, 38, 5), craneMat);
    tower.position.set(1080, 20.6, cz);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(46, 3.2, 3.8), craneMat);
    boom.position.set(1068, 37.5, cz);
    portGroup.add(tower, boom);
    network.addBoxObstacle(1080, cz, 3.0, 3.0, 0);
  }
  group.add(portGroup);

  // ==================== 8B. ALPINE WOODEN CHALETS & EMERALD LAKE WOODEN PIER ====================
  const landmarkGroup = new THREE.Group();
  const chaletWallMat = new THREE.MeshLambertMaterial({ color: '#b48a62' });
  const chaletRoofMat = new THREE.MeshLambertMaterial({ color: '#4c2c24' });
  const chaletWinMat = new THREE.MeshBasicMaterial({ color: '#ffd88a' });
  const chaletSpots: Array<[number, number, number]> = [
    [-640, 520, 0.45], [-810, 740, -0.3], [-480, 880, 0.9], [-980, 960, 1.2], [-340, 640, -0.6]
  ];
  for (const [chX, chZ, chYaw] of chaletSpots) {
    if (network.findNearestRoad(chX, chZ).dist < 22) continue;
    const chY = network.getGroundHeight(chX, chZ, 'autumn');
    const chalet = new THREE.Group();
    chalet.position.set(chX, chY - 0.6, chZ);
    chalet.rotation.y = chYaw;
    const base = new THREE.Mesh(new THREE.BoxGeometry(11.5, 6.2, 8.8), chaletWallMat);
    base.position.y = 3.1;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 4.2, 4), chaletRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 8.1;
    const winF = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.8), chaletWinMat);
    winF.position.set(0, 3.2, 4.44);
    chalet.add(base, roof, winF);
    landmarkGroup.add(chalet);
    network.addBoxObstacle(chX, chZ, 6.2, 4.8, chYaw);
  }

  // Scenic Emerald Lake Wooden Pier + Docked White Sailboats
  const pierY = LAKE_WATER_Y + 0.95;
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.45, 36), chaletWallMat);
  pierDeck.position.set(LAKE_CENTER_X, pierY, LAKE_CENTER_Z + LAKE_RADIUS - 14);
  landmarkGroup.add(pierDeck);
  const boatHullMat = new THREE.MeshLambertMaterial({ color: '#f1f5f9' });
  const boatSailMat = new THREE.MeshLambertMaterial({ color: '#fff7ed', side: THREE.DoubleSide });
  for (const bx of [-6.5, 6.5]) {
    const boat = new THREE.Group();
    boat.position.set(LAKE_CENTER_X + bx, LAKE_WATER_Y + 0.55, LAKE_CENTER_Z + LAKE_RADIUS - 22);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.1, 7.8), boatHullMat);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 8.2, 6), archSteelMat);
    mast.position.y = 4.2;
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 6.2), boatSailMat);
    sail.position.set(0, 4.4, 1.4);
    sail.rotation.y = Math.PI / 2;
    boat.add(hull, mast, sail);
    landmarkGroup.add(boat);
  }
  group.add(landmarkGroup);

  // ==================== 9. PHOTOREALISTIC MULTI-BRANCH 3D FORESTS + BILLBOARD IMPOSTORS + ROCK BOULDERS ====================
  const baseNearTrees = quality.treeMult > 0.7 ? 280 : quality.treeMult > 0.4 ? 180 : 60;
  const totalNearTrees = Math.max(40, Math.round(baseNearTrees * vegMult));
  const decidCap = Math.round(totalNearTrees * 0.55);
  const pineCap = totalNearTrees - decidCap;
  const farBillboardCap = Math.max(120, Math.round((quality.treeMult > 0.45 ? 440 : 240) * vegMult));

  const decidTrunkGeo = buildBranchedTrunkGeo(false);
  const pineTrunkGeo = buildBranchedTrunkGeo(true);
  const decidCanopyGeo = buildDeciduousCardCanopyGeo();
  const pineCanopyGeo = buildPineFrondCanopyGeo();

  const barkMat = new THREE.MeshLambertMaterial({
    map: pbrBark?.albedo ?? null,
    color: pbrBark ? '#8e7660' : '#4a3828'
  });

  const foliageUniforms = { uWindTime: { value: 0 } };
  const enhanceFoliageShader = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uWindTime = foliageUniforms.uWindTime;
    if (quality.windSway) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float hMask = clamp(position.y / 10.0, 0.0, 1.0);
           transformed.x += sin(uWindTime * 1.7 + instanceMatrix[3][0] * 0.09 + instanceMatrix[3][2] * 0.09) * 0.28 * hMask;`
        );
    }
    // Bent hemispherical normals + sky-fill leaf bounce + warm golden-hour subsurface translucency!
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
         normal = normalize(vNormal);
         nonPerturbedNormal = normal;`
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 viewToSun = normalize(vec3(0.42, 0.30, 0.85));
         float backLit = pow(clamp(dot(normalize(-vViewPosition), -viewToSun), 0.0, 1.0), 2.5);
         outgoingLight += diffuseColor.rgb * (vec3(0.30, 0.34, 0.24) + vec3(0.55, 0.58, 0.24) * backLit * 0.65);
         #include <opaque_fragment>`
      );
  };

  const decidCanopyMat = new THREE.MeshLambertMaterial({
    map: getDeciduousLeafAlphaTexture(),
    alphaTest: 0.36,
    side: THREE.DoubleSide,
    color: '#ffffff',
    vertexColors: true
  });
  decidCanopyMat.onBeforeCompile = enhanceFoliageShader;

  const pineCanopyMat = new THREE.MeshLambertMaterial({
    map: getPineBranchAlphaTexture(),
    alphaTest: 0.34,
    side: THREE.DoubleSide,
    color: '#ffffff',
    vertexColors: true
  });
  pineCanopyMat.onBeforeCompile = enhanceFoliageShader;

  const decidTrunkInst = new THREE.InstancedMesh(decidTrunkGeo, barkMat, decidCap);
  const decidCanopyInst = new THREE.InstancedMesh(decidCanopyGeo, decidCanopyMat, decidCap);
  const pineTrunkInst = new THREE.InstancedMesh(pineTrunkGeo, barkMat, pineCap);
  const pineCanopyInst = new THREE.InstancedMesh(pineCanopyGeo, pineCanopyMat, pineCap);

  // Far Distance 4-Tri Crossed-Card Billboard Impostor Mesh for Horizon Forest Density!
  const bbPlaneA = new THREE.PlaneGeometry(11.5, 13.5);
  bbPlaneA.translate(0, 6.75, 0);
  const bbPlaneB = new THREE.PlaneGeometry(11.5, 13.5);
  bbPlaneB.rotateY(Math.PI / 2);
  bbPlaneB.translate(0, 6.75, 0);
  const bbGeo = new THREE.BufferGeometry();
  const bbPos = new Float32Array([
    ...(bbPlaneA.attributes.position.array as Float32Array),
    ...(bbPlaneB.attributes.position.array as Float32Array)
  ]);
  const bbUv = new Float32Array([
    ...(bbPlaneA.attributes.uv.array as Float32Array),
    ...(bbPlaneB.attributes.uv.array as Float32Array)
  ]);
  bbGeo.setAttribute('position', new THREE.BufferAttribute(bbPos, 3));
  bbGeo.setAttribute('uv', new THREE.BufferAttribute(bbUv, 2));
  bbGeo.setIndex([0, 2, 1, 2, 3, 1, 4, 6, 5, 6, 7, 5]);
  bbGeo.computeVertexNormals();
  bbPlaneA.dispose();
  bbPlaneB.dispose();

  const billboardTex = createTreeBillboardTexture();
  const billboardMat = new THREE.MeshLambertMaterial({
    map: billboardTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    color: '#ffffff'
  });
  const farBillboardInst = new THREE.InstancedMesh(bbGeo, billboardMat, farBillboardCap);

  const decidSeeds: number[] = [];
  const bbSeeds: number[] = [];
  let decidPlaced = 0;
  let pinePlaced = 0;
  let bbPlaced = 0;
  let attempts = 0;

  const isTreeAllowedAt = (tx: number, tz: number): boolean => {
    if (Math.hypot(tx, tz) < 176) return false;
    if (tx > 580 && tx < 960 && Math.abs(tz) < 520) return false; // Airport
    if (tx > 320 && tx < 1090 && tz < -560 && tz > -1200) return false; // Industrial Port
    if (tx > 1340 && tz < 1240 && tz > -1480) return false; // Coastal City & Downtown
    if (tx < -1340) return false; // Red Canyon & Baja Desert (uses cacti instead!)
    if (tz < SEA_SHORE_Z + 120) return false; // Mediterranean Sea & sandy beaches
    if (Math.hypot(tx - STADIUM_CENTER_X, tz - STADIUM_CENTER_Z) < STADIUM_RADIUS + 42) return false; // Horizon Stadium
    if (Math.hypot(tx - LAKE_CENTER_X, tz - LAKE_CENTER_Z) < LAKE_RADIUS + 24) return false; // Emerald Lake
    return true;
  };

  // First pass: scenic roadside tree corridors framing highways, Lake Loop, Stadium Foothills & Alpine Pass!
  const corridorTarget = Math.min(Math.floor(totalNearTrees * 0.45), 240);
  const segCount = network.segments.length;
  for (let i = 0; i < segCount && (decidPlaced + pinePlaced) < corridorTarget; i += Math.max(1, Math.floor(segCount / corridorTarget))) {
    const seg = network.segments[i];
    if (seg.biome === 'airport' || seg.biome === 'festival' || seg.biome === 'city' || seg.biome === 'canyon' || seg.isBridge) continue;
    const rx = -seg.dirZ;
    const rz = seg.dirX;
    for (const side of [-1, 1]) {
      if ((decidPlaced + pinePlaced) >= corridorTarget) break;
      const seed = (i * 19.3 + side * 7.1);
      const offset = seg.halfWidth + 8.5 + Math.abs(Math.sin(seed)) * 13.0;
      const tx = (seg.x0 + seg.x1) * 0.5 + rx * side * offset;
      const tz = (seg.z0 + seg.z1) * 0.5 + rz * side * offset;
      if (!isTreeAllowedAt(tx, tz)) continue;
      if (network.findNearestRoad(tx, tz).dist < seg.halfWidth + 6.5) continue;

      const ty = network.getGroundHeight(tx, tz, 'autumn', true);
      if (ty < 0.8) continue;
      const isAlpine = ty > 24 || getBiomeAt(tx, tz) === 'alpine';
      const scl = 0.96 + Math.abs(Math.sin(seed * 2.7)) * 0.62;
      propDummy.position.set(tx, ty - 0.55, tz);
      propDummy.rotation.set(0, seed % 6.28, 0);
      propDummy.scale.set(scl, scl, scl);
      propDummy.updateMatrix();
      if ((isAlpine || decidPlaced >= decidCap) && pinePlaced < pineCap) {
        pineTrunkInst.setMatrixAt(pinePlaced, propDummy.matrix);
        pineCanopyInst.setMatrixAt(pinePlaced, propDummy.matrix);
        pinePlaced++;
        network.addCircleObstacle(tx, tz, 0.72 * scl);
      } else if (decidPlaced < decidCap) {
        decidTrunkInst.setMatrixAt(decidPlaced, propDummy.matrix);
        decidCanopyInst.setMatrixAt(decidPlaced, propDummy.matrix);
        decidSeeds.push(decidPlaced % 3);
        decidPlaced++;
        network.addCircleObstacle(tx, tz, 0.72 * scl);
      }
    }
  }

  while ((decidPlaced < decidCap || pinePlaced < pineCap) && attempts < totalNearTrees * 14) {
    attempts++;
    const seed = attempts * 17.317;
    const rx = ((Math.sin(seed) * 43758.5453) % 1);
    const rz = ((Math.sin(seed * 1.43 + 8.7) * 29713.193) % 1);
    const tx = (rx * 2 - 1) * 2420;
    const tz = (rz * 2 - 1) * 2420;

    if (!isTreeAllowedAt(tx, tz)) continue;
    if (network.findNearestRoad(tx, tz).dist < 22) continue;

    const ty = network.getGroundHeight(tx, tz, 'autumn', true);
    if (ty < 0.8) continue;
    const isAlpine = ty > 28 || getBiomeAt(tx, tz) === 'alpine';
    const scl = 0.85 + Math.abs(Math.sin(seed * 2.3)) * 0.65;

    propDummy.position.set(tx, ty - 0.55, tz);
    propDummy.rotation.set(0, seed % 6.28, 0);
    propDummy.scale.set(scl, scl, scl);
    propDummy.updateMatrix();

    if ((isAlpine || decidPlaced >= decidCap) && pinePlaced < pineCap) {
      pineTrunkInst.setMatrixAt(pinePlaced, propDummy.matrix);
      pineCanopyInst.setMatrixAt(pinePlaced, propDummy.matrix);
      pinePlaced++;
    } else if (decidPlaced < decidCap) {
      decidTrunkInst.setMatrixAt(decidPlaced, propDummy.matrix);
      decidCanopyInst.setMatrixAt(decidPlaced, propDummy.matrix);
      decidSeeds.push(decidPlaced % 3);
      decidPlaced++;
    }
  }

  // Scatter Far Distance Billboard Impostors on outer hills & mountain ridges!
  let bbAtt = 0;
  while (bbPlaced < farBillboardCap && bbAtt < farBillboardCap * 8) {
    bbAtt++;
    const seed = bbAtt * 23.171 + 412;
    const ang = ((Math.sin(seed) * 43758.5453) % 1) * Math.PI * 2;
    const rad = 820 + Math.abs((Math.sin(seed * 1.7) * 19381.1) % 1) * 1760;
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad;
    if (Math.abs(tx) > 2580 || Math.abs(tz) > 2580) continue;
    if (!isTreeAllowedAt(tx, tz)) continue;
    if (network.findNearestRoad(tx, tz).dist < 26) continue;
    const ty = network.getGroundHeight(tx, tz, 'autumn', true);
    if (ty < 1.2) continue;
    const scl = 1.05 + Math.abs(Math.sin(seed * 2.1)) * 0.85;
    propDummy.position.set(tx, ty - 0.65, tz);
    propDummy.rotation.set(0, seed % 6.28, 0);
    propDummy.scale.set(scl, scl, scl);
    propDummy.updateMatrix();
    farBillboardInst.setMatrixAt(bbPlaced, propDummy.matrix);
    bbSeeds.push(bbPlaced % 4);
    bbPlaced++;
  }

  decidTrunkInst.count = decidPlaced;
  decidCanopyInst.count = decidPlaced;
  pineTrunkInst.count = pinePlaced;
  pineCanopyInst.count = pinePlaced;
  farBillboardInst.count = bbPlaced;
  decidTrunkInst.instanceMatrix.needsUpdate = true;
  decidCanopyInst.instanceMatrix.needsUpdate = true;
  pineTrunkInst.instanceMatrix.needsUpdate = true;
  pineCanopyInst.instanceMatrix.needsUpdate = true;
  farBillboardInst.instanceMatrix.needsUpdate = true;

  // Ultra-Light FH6 Roadside 3D Grass Tufts + Lush 8-Tri Alpha-Tested Fern/Bracken Shrubs
  let wildGrassMat: THREE.MeshLambertMaterial | null = null;
  let fastGrassGeo: THREE.BufferGeometry | null = null;
  let fernGeo: THREE.BufferGeometry | null = null;
  let fernInst: THREE.InstancedMesh | null = null;
  let fernPlaced = 0;
  const fernSeeds: number[] = [];

  if (!isSoftwareRenderer && quality.shadows) {
    const grassCap = Math.max(250, Math.round((quality.treeMult > 0.7 ? 2000 : 1000) * vegMult));
    fastGrassGeo = buildFastGrassTuftGeo();
    wildGrassMat = new THREE.MeshLambertMaterial({
      color: '#d8e8a8',
      vertexColors: true,
      side: THREE.DoubleSide
    });
    if (quality.windSway) {
      wildGrassMat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = foliageUniforms.uWindTime;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nuniform float uWindTime;`)
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             float gH = clamp(position.y * 2.2, 0.0, 1.0);
             vec3 gInst = vec3(0.0);
             #ifdef USE_INSTANCING
               gInst = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
             #endif
             float gW = sin(uWindTime * 2.3 + gInst.x * 0.25 + gInst.z * 0.21);
             transformed.x += gW * 0.11 * gH * gH;
             transformed.z += cos(uWindTime * 1.8 + gInst.z * 0.28) * 0.07 * gH * gH;`
          );
      };
    }

    const grassInst = new THREE.InstancedMesh(fastGrassGeo, wildGrassMat, grassCap);
    let gPlaced = 0;
    const stepSeg = Math.max(1, Math.floor(segCount / Math.max(1, Math.floor(grassCap / 8))));
    for (let i = 0; i < segCount && gPlaced < grassCap; i += stepSeg) {
      const seg = network.segments[i];
      if (seg.biome === 'airport' || seg.biome === 'city' || seg.biome === 'canyon' || seg.isBridge) continue;
      const rx = -seg.dirZ;
      const rz = seg.dirX;
      for (const side of [-1, 1]) {
        for (let k = 0; k < 4 && gPlaced < grassCap; k++) {
          const seed = i * 29.7 + side * 13.1 + k * 5.9;
          const u = ((Math.sin(seed) * 43758.5) % 1 + 1) % 1;
          const lat = seg.halfWidth + 1.55 + Math.abs(Math.sin(seed * 1.7)) * 9.2;
          const gx = seg.x0 + (seg.x1 - seg.x0) * u + rx * side * lat;
          const gz = seg.z0 + (seg.z1 - seg.z0) * u + rz * side * lat;
          if (Math.hypot(gx, gz) < 166) continue;
          if (gz < SEA_SHORE_Z + 50) continue;
          if (Math.hypot(gx - LAKE_CENTER_X, gz - LAKE_CENTER_Z) < LAKE_RADIUS + 14) continue;
          if (network.findNearestRoad(gx, gz).dist < seg.halfWidth + 1.35) continue;
          const gy = network.getGroundHeight(gx, gz, 'autumn', true);
          if (gy < 0.8) continue;
          const gs = 0.72 + Math.abs(Math.sin(seed * 2.3)) * 0.62;
          propDummy.position.set(gx, gy - 0.14, gz);
          propDummy.rotation.set(0, seed % 6.28, 0);
          propDummy.scale.set(gs * 1.15, gs, gs * 1.15);
          propDummy.updateMatrix();
          grassInst.setMatrixAt(gPlaced++, propDummy.matrix);
        }
      }
    }
    grassInst.count = gPlaced;
    grassInst.instanceMatrix.needsUpdate = true;
    grassInst.receiveShadow = false;
    group.add(grassInst);

    // 8-Tri Roadside Fern & Bracken Shrubs
    const fernCap = Math.max(120, Math.round((quality.treeMult > 0.7 ? 650 : 350) * vegMult));
    fernGeo = buildFernBushGeo();
    fernInst = new THREE.InstancedMesh(fernGeo, decidCanopyMat, fernCap);
    const fStep = Math.max(1, Math.floor(segCount / Math.max(1, Math.floor(fernCap / 2))));
    for (let i = 0; i < segCount && fernPlaced < fernCap; i += fStep) {
      const seg = network.segments[i];
      if (seg.biome === 'airport' || seg.biome === 'city' || seg.biome === 'canyon' || seg.isBridge) continue;
      const rx = -seg.dirZ;
      const rz = seg.dirX;
      for (const side of [-1, 1]) {
        if (fernPlaced >= fernCap) break;
        const seed = i * 41.3 + side * 19.7;
        const u = ((Math.sin(seed) * 28311.3) % 1 + 1) % 1;
        const lat = seg.halfWidth + 2.8 + Math.abs(Math.sin(seed * 1.9)) * 11.5;
        const fx = seg.x0 + (seg.x1 - seg.x0) * u + rx * side * lat;
        const fz = seg.z0 + (seg.z1 - seg.z0) * u + rz * side * lat;
        if (Math.hypot(fx, fz) < 170) continue;
        if (fz < SEA_SHORE_Z + 55) continue;
        if (Math.hypot(fx - LAKE_CENTER_X, fz - LAKE_CENTER_Z) < LAKE_RADIUS + 16) continue;
        if (network.findNearestRoad(fx, fz).dist < seg.halfWidth + 2.2) continue;
        const fy = network.getGroundHeight(fx, fz, 'autumn', true);
        if (fy < 0.8) continue;
        const fs = 0.68 + Math.abs(Math.sin(seed * 2.7)) * 0.78;
        propDummy.position.set(fx, fy - 0.22, fz);
        propDummy.rotation.set(0, seed % 6.28, 0);
        propDummy.scale.set(fs, fs * 0.86, fs);
        propDummy.updateMatrix();
        fernInst.setMatrixAt(fernPlaced, propDummy.matrix);
        fernSeeds.push(fernPlaced % 3);
        fernPlaced++;
      }
    }
    fernInst.count = fernPlaced;
    fernInst.instanceMatrix.needsUpdate = true;
    fernInst.receiveShadow = false;
    group.add(fernInst);
  }

  const paintFoliageSeason = (season: SeasonType) => {
    const pal = SEASON_PALETTES[season];
    for (let i = 0; i < decidPlaced; i++) {
      const k = decidSeeds[i];
      decidCanopyInst.setColorAt(i, k === 0 ? pal.decidA : k === 1 ? pal.decidB : pal.decidC);
    }
    for (let i = 0; i < pinePlaced; i++) {
      pineCanopyInst.setColorAt(i, pal.pineTint);
    }
    for (let i = 0; i < bbPlaced; i++) {
      const k = bbSeeds[i];
      farBillboardInst.setColorAt(i, k === 0 ? pal.decidA : k === 1 ? pal.decidB : k === 2 ? pal.decidC : pal.pineTint);
    }
    if (fernInst) {
      for (let i = 0; i < fernPlaced; i++) {
        const k = fernSeeds[i];
        fernInst.setColorAt(i, k === 0 ? pal.pineTint : k === 1 ? pal.decidA : pal.decidB);
      }
      if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
    }
    if (wildGrassMat) {
      wildGrassMat.color.set(
        season === 'autumn' ? '#cce094'
          : season === 'winter' ? '#c8d8e6'
            : season === 'spring' ? '#b8f08c'
              : '#c8e482'
      );
    }
    if (decidCanopyInst.instanceColor) decidCanopyInst.instanceColor.needsUpdate = true;
    if (pineCanopyInst.instanceColor) pineCanopyInst.instanceColor.needsUpdate = true;
    if (farBillboardInst.instanceColor) farBillboardInst.instanceColor.needsUpdate = true;
  };
  paintFoliageSeason(curSeason);
  group.add(decidTrunkInst, decidCanopyInst, pineTrunkInst, pineCanopyInst, farBillboardInst);

  // Instanced 3D Sculpted Rocky Cliff Boulders (from scenery_nature.glb!) along Alpine Pass & Lake Shore
  if (fh6Assets.cliffBoulderA) {
    const rockCount = quality.treeMult > 0.5 ? 48 : quality.treeMult > 0.3 ? 32 : 18;
    const rockMat = new THREE.MeshLambertMaterial({
      map: pbrRock?.albedo ?? null
    });
    const boulderInst = new THREE.InstancedMesh(fh6Assets.cliffBoulderA, rockMat, rockCount);
    let bPlaced = 0;
    for (let i = 0; i < rockCount * 4 && bPlaced < rockCount; i++) {
      const seed = i * 31.73 + 19;
      const isLakeRock = i % 3 === 0;
      let rx: number;
      let rz: number;
      if (isLakeRock) {
        const ang = (seed % 6.283);
        const rad = LAKE_RADIUS + 18 + Math.abs(Math.sin(seed)) * 45;
        rx = LAKE_CENTER_X + Math.cos(ang) * rad;
        rz = LAKE_CENTER_Z + Math.sin(ang) * rad;
      } else {
        // Alpine rocky crags
        rx = -1350 + Math.abs(Math.sin(seed) * 1050);
        rz = 260 + Math.abs(Math.cos(seed * 1.3) * 1150);
      }
      if (network.findNearestRoad(rx, rz).dist < 26) continue;
      const ry = network.getGroundHeight(rx, rz, 'autumn', true);
      const s = 1.6 + Math.abs(Math.sin(seed * 2.1)) * 3.8;
      propDummy.position.set(rx, ry - 1.15, rz);
      propDummy.rotation.set(0, seed % 6.28, 0);
      propDummy.scale.set(s, s * 0.72, s);
      propDummy.updateMatrix();
      boulderInst.setMatrixAt(bPlaced++, propDummy.matrix);
      network.addCircleObstacle(rx, rz, s * 1.12);
    }
    boulderInst.count = bPlaced;
    boulderInst.instanceMatrix.needsUpdate = true;
    group.add(boulderInst);
  }

  // ==================== 10. 3D DANGER SIGN JUMP RAMPS ====================
  const rampMat = new THREE.MeshLambertMaterial({
    color: '#d97706'
  });
  const rampStripeMat = new THREE.MeshBasicMaterial({ color: '#ff1464' });
  for (const r of network.ramps) {
    const rGroup = new THREE.Group();
    rGroup.position.set(r.x, r.baseY, r.z);
    rGroup.rotation.y = r.yaw;

    const segs = 10;
    const verts: number[] = [];
    const idx: number[] = [];
    const hw = r.width * 0.5;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const lz = -r.length * 0.5 + u * r.length;
      const ly = Math.pow(u, 1.35) * r.height;
      verts.push(-hw, ly, lz, hw, ly, lz, -hw, 0, lz, hw, 0, lz);
      if (i < segs) {
        const b = i * 4;
        idx.push(b, b + 4, b + 1, b + 1, b + 4, b + 5);
        idx.push(b, b + 2, b + 4, b + 2, b + 6, b + 4);
        idx.push(b + 1, b + 5, b + 3, b + 3, b + 5, b + 7);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    rGeo.setIndex(idx);
    rGeo.computeVertexNormals();
    rGroup.add(new THREE.Mesh(rGeo, rampMat));

    for (const sx of [-hw - 0.6, hw + 0.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, r.height + 3.2, 0.45), rampStripeMat);
      post.position.set(sx, (r.height + 3.2) * 0.5, r.length * 0.5);
      rGroup.add(post);
    }
    group.add(rGroup);
  }

  // ==================== 11. 18 GLOWING 3D EVENT PORTALS (GPU INSTANCED: 3 DRAW CALLS) ====================
  const evCount = Math.max(1, network.events.length);
  const portalRingGeo = new THREE.RingGeometry(4.0, 4.9, 24);
  portalRingGeo.rotateX(-Math.PI / 2);
  const portalRingsMesh = new THREE.InstancedMesh(
    portalRingGeo,
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    evCount
  );
  const portalBeamsMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(1.1, 1.8, 20, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide }),
    evCount
  );
  const portalIconsMesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1.35, 0),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    evCount
  );
  network.events.forEach((ev, i) => {
    propCol.set(ev.color);
    propDummy.position.set(ev.x, ev.y + 0.32, ev.z);
    propDummy.rotation.set(0, 0, 0);
    propDummy.scale.set(1, 1, 1);
    propDummy.updateMatrix();
    portalRingsMesh.setMatrixAt(i, propDummy.matrix);
    portalRingsMesh.setColorAt(i, propCol);

    propDummy.position.set(ev.x, ev.y + 10.2, ev.z);
    propDummy.updateMatrix();
    portalBeamsMesh.setMatrixAt(i, propDummy.matrix);
    portalBeamsMesh.setColorAt(i, propCol);

    propDummy.position.set(ev.x, ev.y + 6.8, ev.z);
    propDummy.updateMatrix();
    portalIconsMesh.setMatrixAt(i, propDummy.matrix);
    portalIconsMesh.setColorAt(i, propCol);
  });
  portalRingsMesh.instanceMatrix.needsUpdate = true;
  portalBeamsMesh.instanceMatrix.needsUpdate = true;
  portalIconsMesh.instanceMatrix.needsUpdate = true;
  if (portalRingsMesh.instanceColor) portalRingsMesh.instanceColor.needsUpdate = true;
  if (portalBeamsMesh.instanceColor) portalBeamsMesh.instanceColor.needsUpdate = true;
  if (portalIconsMesh.instanceColor) portalIconsMesh.instanceColor.needsUpdate = true;
  group.add(portalRingsMesh, portalBeamsMesh, portalIconsMesh);

  // ==================== 12. 25 SMASHABLE BONUS BOARDS (GPU INSTANCED: 2 DRAW CALLS) ====================
  const boardCount = Math.max(1, network.bonusBoards.length);
  const boardIndexMap = new Map<string, number>();
  const boardPanelsMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.2, 2.1, 0.25),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    boardCount
  );
  const boardPostsMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 1.6, 0.18),
    chromeSteelMat,
    boardCount * 2
  );
  network.bonusBoards.forEach((bd, i) => {
    boardIndexMap.set(bd.id, i);
    const hidden = Boolean(smashedBoards?.has(bd.id));
    propDummy.position.set(bd.x, hidden ? -999 : bd.y + 1.65, bd.z);
    propDummy.rotation.set(0, bd.yaw, 0);
    propDummy.scale.setScalar(hidden ? 0 : 1);
    propDummy.updateMatrix();
    boardPanelsMesh.setMatrixAt(i, propDummy.matrix);
    boardPanelsMesh.setColorAt(i, propCol.set(bd.kind === 'xp' ? '#ff1464' : '#00d4ff'));

    const cY = Math.cos(bd.yaw);
    const sY = Math.sin(bd.yaw);
    [-1.1, 1.1].forEach((lx, sideIdx) => {
      propDummy.position.set(bd.x + lx * cY, hidden ? -999 : bd.y + 0.8, bd.z - lx * sY);
      propDummy.rotation.set(0, bd.yaw, 0);
      propDummy.scale.setScalar(hidden ? 0 : 1);
      propDummy.updateMatrix();
      boardPostsMesh.setMatrixAt(i * 2 + sideIdx, propDummy.matrix);
    });
  });
  boardPanelsMesh.instanceMatrix.needsUpdate = true;
  boardPostsMesh.instanceMatrix.needsUpdate = true;
  if (boardPanelsMesh.instanceColor) boardPanelsMesh.instanceColor.needsUpdate = true;
  group.add(boardPanelsMesh, boardPostsMesh);

  // ==================== 13. 5 HIDDEN BARN FINDS (GPU INSTANCED: 3 DRAW CALLS) ====================
  const bfCount = Math.max(1, network.barnFinds.length);
  const barnBodiesMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(10.5, 6.2, 13.5),
    new THREE.MeshLambertMaterial({ map: pbrBark?.albedo ?? null, color: '#7a4b32' }),
    bfCount
  );
  const barnRoofGeo = new THREE.ConeGeometry(8.8, 4.2, 4);
  barnRoofGeo.rotateY(Math.PI / 4);
  const barnRoofsMesh = new THREE.InstancedMesh(
    barnRoofGeo,
    new THREE.MeshLambertMaterial({ color: '#475569' }),
    bfCount
  );
  const barnGlowsMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(4.4, 3.8),
    new THREE.MeshBasicMaterial({ color: '#ffb703' }),
    bfCount
  );
  network.barnFinds.forEach((bf, i) => {
    propDummy.position.set(bf.x, bf.y + 3.1, bf.z);
    propDummy.rotation.set(0, bf.yaw, 0);
    propDummy.scale.set(1, 1, 1);
    propDummy.updateMatrix();
    barnBodiesMesh.setMatrixAt(i, propDummy.matrix);

    propDummy.position.set(bf.x, bf.y + 8.2, bf.z);
    propDummy.updateMatrix();
    barnRoofsMesh.setMatrixAt(i, propDummy.matrix);

    propDummy.position.set(bf.x + Math.sin(bf.yaw) * 6.8, bf.y + 2.0, bf.z + Math.cos(bf.yaw) * 6.8);
    propDummy.updateMatrix();
    barnGlowsMesh.setMatrixAt(i, propDummy.matrix);
  });
  barnBodiesMesh.instanceMatrix.needsUpdate = true;
  barnRoofsMesh.instanceMatrix.needsUpdate = true;
  barnGlowsMesh.instanceMatrix.needsUpdate = true;
  group.add(barnBodiesMesh, barnRoofsMesh, barnGlowsMesh);

  // ==================== 14. DYNAMIC 3D ANIMATED ROAD HIGHLIGHT RIBBON & CHECKPOINT CIRCLE + FLARE GATES ====================
  let gpsMesh: THREE.Mesh | null = null;
  const gpsLineTex = createRacingLineTexture();
  const gpsMat = new THREE.MeshBasicMaterial({
    color: '#00e5ff',
    map: gpsLineTex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    toneMapped: false
  });

  const setGpsPath = (points: THREE.Vector3[], colorHex = '#00e5ff') => {
    if (gpsMesh) {
      group.remove(gpsMesh);
      gpsMesh.geometry.dispose();
      gpsMesh = null;
    }
    if (points.length < 2) return;
    gpsMat.color.set(colorHex);

    // Resample long segments every <=14m and clamp smoothly to ground so the highlight NEVER cuts underground!
    const sampled: Array<{ x: number; y: number; z: number; d: number }> = [];
    let accumDist = 0;
    const pushPoint = (x: number, rawY: number, z: number) => {
      const gh = network.getGroundHeight(x, z, curSeason);
      const y = Math.max(gh, rawY - 0.15) + 0.24;
      if (sampled.length > 0) {
        const last = sampled[sampled.length - 1];
        const segD = Math.hypot(x - last.x, z - last.z);
        if (segD < 0.8) return;
        accumDist += segD;
      }
      sampled.push({ x, y, z, d: accumDist });
    };

    pushPoint(points[0].x, points[0].y, points[0].z);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      const steps = Math.max(1, Math.min(28, Math.ceil(segLen / 14)));
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        pushPoint(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      }
    }
    if (sampled.length < 2) return;

    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    const halfW = 2.15;
    for (let i = 0; i < sampled.length; i++) {
      const p = sampled[i];
      const next = sampled[Math.min(sampled.length - 1, i + 1)];
      const prev = sampled[Math.max(0, i - 1)];
      let dx = next.x - prev.x;
      let dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const rx = -dz * halfW;
      const rz = dx * halfW;
      const vCoord = p.d / 14.0;
      pos.push(p.x - rx, p.y, p.z - rz, p.x + rx, p.y, p.z + rz);
      uv.push(0, vCoord, 1, vCoord);
      if (i < sampled.length - 1) {
        const b = i * 2;
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    gpsMesh = new THREE.Mesh(geo, gpsMat);
    gpsMesh.renderOrder = 2;
    group.add(gpsMesh);
  };

  const checkpointGroup = new THREE.Group();
  let activeCheckpointRing: THREE.Mesh | null = null;
  group.add(checkpointGroup);

  const disposeCheckpointGroup = () => {
    activeCheckpointRing = null;
    while (checkpointGroup.children.length > 0) {
      const child = checkpointGroup.children[0];
      checkpointGroup.remove(child);
      child.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
          else m?.dispose();
        }
      });
    }
  };

  const setRaceCheckpoints = (waypoints: Array<[number, number, number]>, activeIdx: number, colorHex = '#00e5ff') => {
    disposeCheckpointGroup();
    if (waypoints.length === 0 || activeIdx >= waypoints.length) return;
    const showEnd = Math.min(waypoints.length, activeIdx + 2);
    for (let i = activeIdx; i < showEnd; i++) {
      const [wx, wy, wz] = waypoints[i];
      const next = waypoints[Math.min(waypoints.length - 1, i + 1)];
      const prev = waypoints[Math.max(0, i - 1)];
      const yaw = Math.atan2(next[0] - prev[0], next[2] - prev[2]);
      const isNext = i === activeIdx;
      const gateCol = isNext ? colorHex : '#e2e8f0';
      const groundY = Math.max(wy, network.getGroundHeight(wx, wz, curSeason));

      const gate = new THREE.Group();
      gate.position.set(wx, groundY, wz);
      gate.rotation.y = yaw;

      // 1. UNMISTAKABLE GLOWING 3D CHECKPOINT GROUND CIRCLE (Target Ring + Soft Inner Disc)
      const ringGeo = new THREE.RingGeometry(isNext ? 8.6 : 7.8, isNext ? 11.4 : 9.4, 36);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: gateCol,
        transparent: true,
        opacity: isNext ? 0.94 : 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -5,
        polygonOffsetUnits: -5,
        toneMapped: false
      });
      const groundRing = new THREE.Mesh(ringGeo, ringMat);
      groundRing.position.y = 0.28;
      groundRing.renderOrder = 3;
      gate.add(groundRing);

      if (isNext) {
        activeCheckpointRing = groundRing;
        const innerDiscGeo = new THREE.CircleGeometry(8.5, 36);
        innerDiscGeo.rotateX(-Math.PI / 2);
        const innerDisc = new THREE.Mesh(
          innerDiscGeo,
          new THREE.MeshBasicMaterial({
            color: gateCol,
            transparent: true,
            opacity: 0.16,
            side: THREE.DoubleSide,
            depthWrite: false,
            toneMapped: false
          })
        );
        innerDisc.position.y = 0.23;
        gate.add(innerDisc);
      }

      // 2. TWIN GLOWING FLARE PILLARS + OVERHEAD SEMICIRCULAR ARCH RING
      const pillarMat = new THREE.MeshBasicMaterial({
        color: gateCol,
        transparent: true,
        opacity: isNext ? 0.92 : 0.34,
        toneMapped: false
      });
      const pillarH = isNext ? 22 : 11;
      for (const sx of [-9.8, 9.8]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, pillarH, 10), pillarMat);
        pillar.position.set(sx, pillarH * 0.5, 0);
        gate.add(pillar);

        if (isNext) {
          // Tall glowing flare smoke/light beacon visible over hills from 600m+ away!
          const plume = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18, 1.15, 58, 10, 1, true),
            new THREE.MeshBasicMaterial({
              color: gateCol,
              transparent: true,
              opacity: 0.28,
              side: THREE.DoubleSide,
              depthWrite: false,
              toneMapped: false
            })
          );
          plume.position.set(sx, 29, 0);
          gate.add(plume);
        }
      }

      if (isNext) {
        // Semicircular glowing Forza overhead arch bridging the two flare pillars
        const archTorus = new THREE.Mesh(
          new THREE.TorusGeometry(9.8, 0.44, 8, 28, Math.PI),
          pillarMat
        );
        archTorus.position.set(0, 11.5, 0);
        gate.add(archTorus);

        // Glowing floating target halo right in the center of the gate!
        const centerHalo = new THREE.Mesh(
          new THREE.TorusGeometry(3.4, 0.26, 8, 24),
          new THREE.MeshBasicMaterial({
            color: '#ffffff',
            transparent: true,
            opacity: 0.88,
            toneMapped: false
          })
        );
        centerHalo.position.set(0, 7.6, 0);
        gate.add(centerHalo);
      } else {
        const previewBar = new THREE.Mesh(new THREE.BoxGeometry(19.8, 0.8, 0.5), pillarMat);
        previewBar.position.set(0, 10.6, 0);
        gate.add(previewBar);
      }

      checkpointGroup.add(gate);
    }
  };

  // ==================== 15. v3.0 EXPANSION BIOMES (CITY, COAST+BRIDGE, RED CANYON, STADIUM, VILLAGES, HOUSES, LIVING WORLD) ====================
  const expansionBiomes = buildExpansionBiomes({
    parentGroup: group,
    network,
    pbrRockAlbedo: pbrRock?.albedo ?? null,
    useShadows,
    useGpuPbr,
    envMap
  });

  // ==================== ATMOSPHERE & DYNAMIC SEASON / TIME-OF-DAY CONTROLLER ====================
  const applyAtmosphere = (season: SeasonType, tod: TimeOfDayType, weather: WeatherType) => {
    curSeason = season;
    curTod = tod;
    curWeather = weather;
    const pal = SEASON_PALETTES[season];

    const top = pal.skyTop.clone();
    const hor = pal.skyHorizon.clone();
    const fog = pal.fogColor.clone();
    const sunCol = pal.sunColor.clone();
    let sunInt = pal.sunIntensity;
    let hemiInt = 1.05;
    let nightFac = 0.0;
    let hdrKey: 'monza' | 'alpine' | 'desert' | 'city' = pal.hdriKey;

    if (tod === 'sunset') {
      top.lerp(new THREE.Color('#243568'), 0.6);
      hor.set('#ff9254');
      fog.set('#d89370');
      sunCol.set('#ff9e58');
      sunInt = 2.25;
      hemiInt = 0.78;
      hdrKey = 'desert';
      skyUniforms.uSunDir.value.set(0.86, 0.19, -0.45).normalize();
    } else if (tod === 'dawn') {
      top.lerp(new THREE.Color('#345088'), 0.5);
      hor.set('#ffb99a');
      fog.set('#d2b0a4');
      sunCol.set('#ffd2b0');
      sunInt = 2.05;
      hemiInt = 0.82;
      hdrKey = 'desert';
      skyUniforms.uSunDir.value.set(-0.82, 0.22, 0.52).normalize();
    } else if (tod === 'night') {
      top.set('#050a18');
      hor.set('#132242');
      fog.set('#0b162e');
      sunCol.set('#80aee8');
      sunInt = 0.72;
      hemiInt = 0.42;
      nightFac = 1.0;
      hdrKey = 'city';
      skyUniforms.uSunDir.value.set(-0.4, 0.65, -0.5).normalize();
    } else {
      skyUniforms.uSunDir.value.set(0.42, 0.30, 0.85).normalize();
    }

    const weatherDim = weather === 'rain' ? 0.52 : weather === 'overcast' ? 0.75 : 1.0;
    if (weather === 'rain' || weather === 'overcast') {
      top.lerp(new THREE.Color('#4a5b6e'), 0.52);
      hor.lerp(new THREE.Color('#7f8f9e'), 0.52);
      fog.lerp(new THREE.Color('#6f7e8c'), 0.58);
      sunInt *= 0.65;
    }

    const hdrTex = fh6Assets.hdriEquirect.get(hdrKey) ?? null;
    skyUniforms.uHdrSky.value = hdrTex;
    skyUniforms.uHasHdr.value = hdrTex ? 1.0 : 0.0;
    skyUniforms.uNightFactor.value = nightFac;
    skyUniforms.uWeatherDim.value = weatherDim;
    skyUniforms.uTopColor.value.copy(top);
    skyUniforms.uHorizonColor.value.copy(hor);
    skyUniforms.uSunColor.value.copy(sunCol);

    terrainUniforms.uSnowFactor.value = pal.snowFactor;

    sunLight.color.copy(sunCol);
    sunLight.intensity = sunInt;
    hemiLight.color.copy(pal.hemiSky);
    hemiLight.groundColor.copy(pal.hemiGround);
    hemiLight.intensity = hemiInt;

    // Streetlamps & City Skyscraper Windows glow bright at dusk/night!
    lampHeadMat.color.set(tod === 'night' || tod === 'sunset' ? '#ffe099' : '#cbd5e1');
    expansionBiomes.setNightFactor(tod === 'night' || tod === 'sunset', season);

    scene.fog = new THREE.FogExp2(fog.getHex(), weather === 'rain' ? 0.00105 : 0.00038);
    scene.background = fog;

    hlodMat.color.copy(pal.alpineTint).lerp(fog, 0.42);

    lakeMat.color.copy(pal.lakeColor);
    if (lakeMat instanceof THREE.MeshStandardMaterial) {
      lakeMat.roughness = pal.lakeRoughness;
      lakeMat.metalness = season === 'winter' ? 0.28 : 0.76;
    } else {
      lakeMat.shininess = season === 'winter' ? 48 : 118;
    }
    lakeMat.transparent = season !== 'winter';
    lakeMat.opacity = season === 'winter' ? 1.0 : 0.90;
    lakeMat.needsUpdate = true;

    // Live FH6 Specular Puddle Shader Uniform + PBR Asphalt Wetness
    roadUniforms.uWetRoad.value = weather === 'rain' ? 0.94 : 0.0;
    if (roadMaterials.asphalt instanceof THREE.MeshStandardMaterial) {
      roadMaterials.asphalt.roughness = weather === 'rain' ? 0.44 : 0.84;
      roadMaterials.asphalt.metalness = weather === 'rain' ? 0.20 : 0.06;
      roadMaterials.asphalt.envMapIntensity = weather === 'rain' ? 1.85 : 0.72;
    } else if (roadMaterials.asphalt instanceof THREE.MeshPhongMaterial) {
      roadMaterials.asphalt.shininess = weather === 'rain' ? 110 : season === 'spring' ? 56 : 34;
    }
  };

  applyAtmosphere(curSeason, curTod, curWeather);
  scene.add(group);

  const drawDistSq = (quality.drawDist + 280) * (quality.drawDist + 280);
  const zoneCullSq = (quality.drawDist + 680) * (quality.drawDist + 680);
  let portalUpdateTick = 0;

  return {
    group,
    network,
    sunLight,
    hemiLight,
    sunDir: skyUniforms.uSunDir.value,
    setSeason(season: SeasonType) {
      if (season === curSeason) return;
      paintTerrainChunks(season);
      paintFoliageSeason(season);
      applyAtmosphere(season, curTod, curWeather);
    },
    setTimeOfDay(tod: TimeOfDayType, weather: WeatherType) {
      applyAtmosphere(curSeason, tod, weather);
    },
    setDragTreeLight,
    setGpsPath,
    setRaceCheckpoints,
    hideBonusBoard(boardId: string) {
      const idx = boardIndexMap.get(boardId);
      if (idx === undefined) return;
      propDummy.position.set(0, -999, 0);
      propDummy.scale.setScalar(0);
      propDummy.updateMatrix();
      boardPanelsMesh.setMatrixAt(idx, propDummy.matrix);
      boardPostsMesh.setMatrixAt(idx * 2, propDummy.matrix);
      boardPostsMesh.setMatrixAt(idx * 2 + 1, propDummy.matrix);
      boardPanelsMesh.instanceMatrix.needsUpdate = true;
      boardPostsMesh.instanceMatrix.needsUpdate = true;
    },
    applyShadowQuality(sq: 'off' | '1024' | '2048' | '4096') {
      const sz = sq === 'off' ? 0 : Number(sq);
      const enable = sz > 0 && !isSoftwareRenderer;
      sunLight.castShadow = enable;
      if (enable && sunLight.shadow.mapSize.x !== sz) {
        sunLight.shadow.mapSize.set(sz, sz);
        if (sunLight.shadow.map) {
          sunLight.shadow.map.dispose();
          sunLight.shadow.map = null;
        }
      }
    },
    update(dt: number, playerPos: THREE.Vector3) {
      animClock += dt;
      skyUniforms.uCloudTime.value = animClock;
      terrainUniforms.uCloudTime.value = animClock;
      foliageUniforms.uWindTime.value = animClock;

      // Rotate Ferris Wheel smoothly
      ferrisWheel.rotation.z = animClock * 0.14;

      // Scroll 3D Road Highlight chevrons smoothly forward along the route & pulse next-checkpoint circle!
      if (gpsMesh) {
        gpsLineTex.offset.y = -(animClock * 1.45) % 1.0;
      }
      if (activeCheckpointRing) {
        const pulse = 1.0 + Math.sin(animClock * 5.2) * 0.055;
        activeCheckpointRing.scale.set(pulse, pulse, 1);
      }

      // Throttled portal animation + 45m proximity beam fade
      portalUpdateTick++;
      if ((portalUpdateTick & 1) === 0) {
        const bobY = Math.sin(animClock * 2.4) * 0.55;
        for (let i = 0; i < network.events.length; i++) {
          const ev = network.events[i];
          const pdx = ev.x - playerPos.x;
          const pdz = ev.z - playerPos.z;
          const tooClose = pdx * pdx + pdz * pdz < 45 * 45;
          const sc = tooClose ? 0 : 1;

          propDummy.position.set(ev.x, ev.y + 6.8 + bobY, ev.z);
          propDummy.rotation.set(0, animClock * 1.4 + i * 0.4, 0);
          propDummy.scale.setScalar(sc);
          propDummy.updateMatrix();
          portalIconsMesh.setMatrixAt(i, propDummy.matrix);

          propDummy.position.set(ev.x, ev.y + 10.2, ev.z);
          propDummy.rotation.set(0, 0, 0);
          propDummy.scale.setScalar(sc);
          propDummy.updateMatrix();
          portalBeamsMesh.setMatrixAt(i, propDummy.matrix);
        }
        portalIconsMesh.instanceMatrix.needsUpdate = true;
        portalBeamsMesh.instanceMatrix.needsUpdate = true;
      }

      // Snap single shadow cascade smoothly around player to eliminate shadow shimmer!
      const snap = 4.0;
      const sx = Math.round(playerPos.x / snap) * snap;
      const sz = Math.round(playerPos.z / snap) * snap;
      const sunDir = skyUniforms.uSunDir.value;
      sunLight.position.set(sx + sunDir.x * 160, playerPos.y + Math.max(55, sunDir.y * 195), sz + sunDir.z * 160);
      sunLight.target.position.set(sx, playerPos.y, sz);
      sunLight.target.updateMatrixWorld();

      // Keep HDRI sky dome centered on player
      skyMesh.position.set(playerPos.x, 0, playerPos.z);

      // 12x12 Terrain Chunk distance culling (only ~28/144 chunks drawn per frame!)
      for (let i = 0; i < terrainChunks.length; i++) {
        const ch = terrainChunks[i];
        const dx = ch.cx - playerPos.x;
        const dz = ch.cz - playerPos.z;
        ch.mesh.visible = dx * dx + dz * dz <= drawDistSq;
      }

      // Spatial Biome Zone Culling (Core + 4 New Expansion Districts + Living World Animations!)
      const dFest = playerPos.x * playerPos.x + playerPos.z * playerPos.z;
      const dAir = (playerPos.x - 800) * (playerPos.x - 800) + (playerPos.z + 120) * (playerPos.z + 120);
      const dPort = (playerPos.x - 740) * (playerPos.x - 740) + (playerPos.z + 880) * (playerPos.z + 880);
      festivalGroup.visible = dFest <= zoneCullSq;
      airportGroup.visible = dAir <= zoneCullSq;
      portGroup.visible = dPort <= zoneCullSq;
      expansionBiomes.update(dt, animClock, playerPos, zoneCullSq);
    },
    dispose(sc: THREE.Scene) {
      sc.remove(group);
      expansionBiomes.dispose();
      asphaltTex.dispose();
      roadNormalTex?.dispose();
      roadOrmTex?.dispose();
      dirtTex.dispose();
      concreteTex.dispose();
      plazaTex.dispose();
      hangarTex.dispose();
      bannerTex.dispose();
      stageScreenTex.dispose();
      chevronTex.dispose();
      billboardTex.dispose();
      terrainChunks.forEach((c) => c.baseGeo.dispose());
      terrainMat.dispose();
      hlodGeo.dispose();
      hlodMat.dispose();
      lakeMesh.geometry.dispose();
      seaMesh.geometry.dispose();
      lakeMat.dispose();
      seaMat.dispose();
      tunnelWallTex.dispose();
      skyMesh.geometry.dispose();
      skyMat.dispose();
      decidTrunkGeo.dispose();
      pineTrunkGeo.dispose();
      decidCanopyGeo.dispose();
      pineCanopyGeo.dispose();
      bbGeo.dispose();
      barkMat.dispose();
      decidCanopyMat.dispose();
      pineCanopyMat.dispose();
      billboardMat.dispose();
      wildGrassMat?.dispose();
      fastGrassGeo?.dispose();
      fernGeo?.dispose();
      containerGeo.dispose();
      containerMat.dispose();
      disposeCheckpointGroup();
      if (gpsMesh) gpsMesh.geometry.dispose();
      gpsLineTex.dispose();
      gpsMat.dispose();
    }
  };
}
