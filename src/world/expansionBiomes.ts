/**
 * APEX HORIZON 3.0 — High-Density Expansion Biomes, Metropolis Downtown, Villages, 4 Player Houses & Living World
 * Pure GPU-Instanced AAA Architecture (<= 185 draw calls on Ultra, 60–144 FPS on RTX 3060):
 * - Coastal City & Neon Downtown: 210+ dense multi-height skyscrapers & street-facing commercial podiums,
 *   glowing neon vertical fins, 4 overhead glass skybridges, 12 intersection traffic light gantries,
 *   60+ glowing storefront neon signs, Multi-Level Gymkhana Parking Garage, 130+ 8-frond Boulevard Palms!
 * - Mediterranean Coast & 800m Ponte Orizzonte Bridge: Twin 78m A-frame towers, 56 stay cables,
 *   58 sunlit Amalfi-pastel Costa Azzurra cliffside villas, marina pier & rotating coastal Lighthouse!
 * - Red Canyon & Baja Desert: Sunlit striated terracotta sandstone sculpted Natural Archway,
 *   30 layered red rock mesas/spires, 18 animated 52m spinning Wind Turbines visibly crowning the ridge!
 * - Horizon Stunt Stadium: 320m 4-Gate Arena with procedural tiered crowd/LED bleachers, marked green pitch & 8 floodlights!
 * - Densified Villages & 4 Player Houses (with per-subdistrict culling for minimal draw calls!)
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SeasonType } from '../core/types';
import {
  GARAGE_CENTER_X,
  GARAGE_CENTER_Z,
  GARAGE_ROOF_Y,
  HorizonWorldNetwork,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_WATER_Y,
  SEA_WATER_Y,
  STADIUM_CENTER_X,
  STADIUM_CENTER_Z,
  STADIUM_RADIUS
} from './roadNetwork';

export interface ExpansionBiomesHandle {
  update: (dt: number, animClock: number, playerPos: THREE.Vector3, zoneCullSq: number) => void;
  setNightFactor: (isNight: boolean, season: SeasonType) => void;
  dispose: () => void;
}

function createSkyscraperFacadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Architectural curtain-wall glass & anodized dark titanium mullions
  ctx.fillStyle = '#1b283b';
  ctx.fillRect(0, 0, 512, 512);

  // Structural vertical mullions
  ctx.fillStyle = '#0f172a';
  for (let x = 0; x < 512; x += 32) {
    ctx.fillRect(x, 0, 5, 512);
  }
  // Floor spandrels + rich varied architectural glass bays
  for (let y = 0; y < 512; y += 24) {
    ctx.fillStyle = '#0e1626';
    ctx.fillRect(0, y, 512, 6);
    ctx.fillStyle = 'rgba(148,163,184,0.16)';
    ctx.fillRect(0, y + 6, 512, 2);
    for (let x = 6; x < 508; x += 32) {
      const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      const r = h - Math.floor(h);
      if (r > 0.62) {
        ctx.fillStyle = r > 0.88 ? '#7dd3fc' : r > 0.76 ? '#fde68a' : '#fed7aa';
      } else if (r > 0.34) {
        ctx.fillStyle = '#3b597d';
      } else {
        ctx.fillStyle = '#22354f';
      }
      ctx.fillRect(x, y + 8, 25, 14);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMidriseUrbanFacadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Warm modern Mediterranean-metropolis concrete, stone & storefront glazing
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 512, 512);

  // Ground-floor illuminated retail arcade (bottom 25%)
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 396, 512, 116);
  for (let x = 14; x < 498; x += 64) {
    ctx.fillStyle = (x / 64) % 2 === 0 ? '#fde68a' : '#7dd3fc';
    ctx.fillRect(x, 412, 48, 86);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(x + 4, 416, 14, 78);
  }
  // Neon awning trim above storefront
  ctx.fillStyle = '#ff1464';
  ctx.fillRect(0, 386, 512, 10);

  // Upper residential / hotel balconies & tall glazed windows
  for (let y = 18; y < 372; y += 56) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(0, y + 44, 512, 8);
    for (let x = 16; x < 496; x += 56) {
      const h = Math.sin(x * 19.3 + y * 41.7) * 43758.5453;
      const r = h - Math.floor(h);
      ctx.fillStyle = r > 0.65 ? '#fef08a' : r > 0.35 ? '#334155' : '#475569';
      ctx.fillRect(x, y, 36, 38);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(x + 2, y + 2, 10, 34);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSandstoneStrataTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  const bands = ['#d97644', '#c75d33', '#e59259', '#b8502c', '#df854e', '#cf6738', '#e9a36b', '#be5630'];
  for (let y = 0; y < 512; y += 16) {
    ctx.fillStyle = bands[(y / 16) % bands.length];
    ctx.fillRect(0, y, 512, 18);
    ctx.fillStyle = 'rgba(72, 24, 12, 0.14)';
    ctx.fillRect(0, y + 14, 512, 3);
  }
  // Subtle desert rock mineral speckle
  for (let i = 0; i < 6000; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 224, 182, 0.16)' : 'rgba(92, 30, 14, 0.16)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createStadiumBleacherTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 512, 512);

  // Horizontal tiered seating steps with vibrant Horizon Festival crowd dots!
  const crowdCols = ['#ff1464', '#00e5ff', '#ffb703', '#f8fafc', '#a855f7', '#22c55e', '#f97316'];
  for (let y = 36; y < 440; y += 22) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, y, 512, 16);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, y + 16, 512, 6);
    for (let x = 10; x < 502; x += 12) {
      if ((x / 12) % 11 === 0) continue; // concrete stair aisles!
      const h = Math.sin(x * 13.7 + y * 29.1) * 43758.5453;
      const r = h - Math.floor(h);
      if (r > 0.25) {
        ctx.fillStyle = crowdCols[Math.floor(r * crowdCols.length) % crowdCols.length];
        ctx.fillRect(x, y + 3, 7, 9);
      }
    }
  }
  // Vertical architectural concrete stair aisles
  ctx.fillStyle = '#cbd5e1';
  for (let x = 0; x < 512; x += 132) {
    ctx.fillRect(x, 36, 12, 410);
  }
  // Glowing lower perimeter LED festival ribbon board
  const grad = ctx.createLinearGradient(0, 452, 512, 452);
  grad.addColorStop(0, '#ff1464');
  grad.addColorStop(0.5, '#00e5ff');
  grad.addColorStop(1, '#ffb703');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 452, 512, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('APEX HORIZON ARENA · STUNT FESTIVAL', 256, 478);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createStadiumPitchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Alternating mowed stadium turf bands
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? '#2f8246' : '#389451';
    ctx.fillRect(0, y, 512, 32);
  }
  // Crisp white arena field lines & center stunt rings
  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(256, 256, 226, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(256, 256, 118, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,20,100,0.65)';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(256, 256, 68, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  ctx.strokeRect(72, 72, 368, 368);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createGarageRoofTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Bright clean architectural concrete rooftop
  ctx.fillStyle = '#535c6b';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const v = 72 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  // White parking bay lines + hazard chevrons
  ctx.strokeStyle = 'rgba(248,250,252,0.75)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 476, 476);
  for (let x = 56; x < 460; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 22); ctx.lineTo(x, 80); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, 432); ctx.lineTo(x, 490); ctx.stroke();
  }
  // Gymkhana Drift Donut Circles + Rubber Skid Marks
  for (const [cx, cy, col] of [[170, 256, '#ff1464'], [342, 256, '#00e5ff']] as const) {
    ctx.strokeStyle = 'rgba(18,22,28,0.52)';
    ctx.lineWidth = 22;
    ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '900 34px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GYMKHANA ROOFTOP', 256, 134);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createNeonBillboardTexture(title: string, sub: string, c1: string, c2: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 512, 192);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 176);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 98);
  ctx.font = '700 24px Inter, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(sub, 256, 146);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPalmTreeGeo(): { trunk: THREE.BufferGeometry; fronds: THREE.BufferGeometry } {
  const trunk = new THREE.CylinderGeometry(0.18, 0.36, 10.2, 6);
  trunk.translate(0, 5.1, 0);
  const fParts: THREE.BufferGeometry[] = [];
  // Rich 8-frond Mediterranean canopy (two layered tiers!)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const leaf = new THREE.ConeGeometry(1.05, 4.6, 4);
    leaf.scale(1.0, 1.0, 0.22);
    leaf.rotateX(i % 2 === 0 ? Math.PI * 0.56 : Math.PI * 0.68);
    leaf.translate(0, i % 2 === 0 ? 10.1 : 9.6, 2.0);
    leaf.rotateY(a);
    fParts.push(leaf);
  }
  const fronds = mergeGeometries(fParts, false)!;
  fParts.forEach((p) => p.dispose());
  return { trunk, fronds };
}

function buildWindRotorGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const hub = new THREE.SphereGeometry(1.25, 8, 8);
  parts.push(hub);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const blade = new THREE.BoxGeometry(0.95, 21.5, 0.26);
    blade.translate(0, 10.8, 0);
    blade.rotateZ(a);
    parts.push(blade);
  }
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

function buildTrafficGantryGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const leftP = new THREE.BoxGeometry(0.55, 8.8, 0.55);
  leftP.translate(-12.6, 4.4, 0);
  parts.push(leftP);
  const rightP = new THREE.BoxGeometry(0.55, 8.8, 0.55);
  rightP.translate(12.6, 4.4, 0);
  parts.push(rightP);
  const beam = new THREE.BoxGeometry(25.8, 0.52, 0.55);
  beam.translate(0, 8.5, 0);
  parts.push(beam);
  for (const sx of [-5.0, 0, 5.0]) {
    const box = new THREE.BoxGeometry(0.75, 1.65, 0.65);
    box.translate(sx, 7.6, 0);
    parts.push(box);
  }
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((p) => p.dispose());
  return merged;
}

export function buildExpansionBiomes(params: {
  parentGroup: THREE.Group;
  network: HorizonWorldNetwork;
  pbrRockAlbedo?: THREE.Texture | null;
  useShadows: boolean;
  useGpuPbr: boolean;
  envMap?: THREE.Texture | null;
}): ExpansionBiomesHandle {
  const { parentGroup, network, useGpuPbr, envMap = null } = params;
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Shared Architectural Materials
  const steelMat = track(new THREE.MeshLambertMaterial({ color: '#3b4659' }));
  const concreteMat = track(new THREE.MeshLambertMaterial({ color: '#8f98a6' }));
  const whiteWallMat = track(new THREE.MeshLambertMaterial({ color: '#f3efe6' }));
  const terracottaRoofMat = track(new THREE.MeshLambertMaterial({ color: '#b85032' }));
  const neonPinkMat = track(new THREE.MeshBasicMaterial({ color: '#ff1464', toneMapped: false }));
  const neonCyanMat = track(new THREE.MeshBasicMaterial({ color: '#00e5ff', toneMapped: false }));
  const neonGoldMat = track(new THREE.MeshBasicMaterial({ color: '#ffb703', toneMapped: false }));
  const warmWinMat = track(new THREE.MeshBasicMaterial({ color: '#ffe099' }));

  // =========================================================================
  // 1. COASTAL CITY & NEON DOWNTOWN — TRUE DENSE METROPOLIS (210+ Buildings!)
  // =========================================================================
  const cityGroup = new THREE.Group();
  const facadeTex = track(createSkyscraperFacadeTexture());
  const midriseTex = track(createMidriseUrbanFacadeTexture());
  const skyscraperMat = track(
    useGpuPbr && envMap
      ? new THREE.MeshStandardMaterial({
          map: facadeTex,
          color: '#dce8f8',
          roughness: 0.22,
          metalness: 0.56,
          envMap,
          envMapIntensity: 1.28
        })
      : new THREE.MeshLambertMaterial({ map: facadeTex, color: '#dce8f8' })
  );
  const midriseMat = track(
    useGpuPbr && envMap
      ? new THREE.MeshStandardMaterial({
          map: midriseTex,
          color: '#eef2f7',
          roughness: 0.42,
          metalness: 0.24,
          envMap,
          envMapIntensity: 0.72
        })
      : new THREE.MeshLambertMaterial({ map: midriseTex, color: '#eef2f7' })
  );

  // Collect dense Metropolis Skyscrapers AND Street-Facing Commercial Mid-Rises (2 InstancedMeshes!)
  const skyscraperSpots: Array<[number, number, number, number, number, string]> = [];
  const midriseSpots: Array<[number, number, number, number, number, string]> = [];
  const neonColors = ['#ff1464', '#00e5ff', '#ffb703', '#a855f7', '#22c55e'];

  const isDowntownPlotClear = (bx: number, bz: number, halfW: number, halfD: number): boolean => {
    // Keep Multi-Level Parking Garage + access ramp block clear!
    if (bx + halfW > 1978 && bx - halfW < 2188 && bz + halfD > 68 && bz - halfD < 342) return false;
    // Keep Downtown Player House driveway clear!
    if (Math.hypot(bx - 1695, bz + 245) < 42) return false;
    // Keep Downtown Petrol Station clear!
    if (Math.hypot(bx - 1625, bz + 455) < 42) return false;
    // Ensure crisp 7m sidewalks flanking every city avenue (road halfWidth ≈ 10..11m)
    const minClear = Math.max(halfW, halfD) + 14.5;
    if (network.findNearestRoad(bx, bz).dist < minClear) return false;
    return true;
  };

  // A. Dense Street-Flanking Urban Canyon Rows along ALL 3 Main Avenues (West x=1560, Central Blvd x=1880, East x=2240)
  const avenueFlanksX = [
    1518, 1602, // Flanking West Ave (1560)
    1834, 1926, // Flanking Neon Grand Boulevard (1880) — tight dramatic urban canyon!
    2196, 2284, // Flanking East Corniche (2240)
    2365        // Outer skyline wall
  ];
  for (let ix = 0; ix < avenueFlanksX.length; ix++) {
    const bx = avenueFlanksX[ix];
    for (let bz = -890; bz <= 890; bz += 46) {
      const seed = ix * 37.3 + bz * 0.19;
      const w = 22 + Math.abs(Math.sin(seed)) * 11;
      const d = 26 + Math.abs(Math.cos(seed * 1.3)) * 12;
      if (!isDowntownPlotClear(bx, bz, w * 0.5, d * 0.5)) continue;

      const isCentral = Math.abs(bx - 1880) < 90;
      const isTall = (Math.floor(Math.abs(bz) / 46) + ix) % 2 === 0;
      const col = neonColors[(Math.abs(Math.round(bz / 46)) + ix) % neonColors.length];

      if (isTall) {
        const h = (isCentral ? 54 : 38) + Math.abs(Math.sin(seed * 2.3)) * (isCentral ? 88 : 54);
        skyscraperSpots.push([bx, bz, w, h, d, col]);
      } else {
        const h = 16 + Math.abs(Math.cos(seed * 2.7)) * 22;
        midriseSpots.push([bx, bz, w, h, d, col]);
      }
    }
  }

  // B. Dense Interior Block High-Rises filling the city blocks between avenues (so there are ZERO empty holes!)
  const interiorColsX = [1670, 1732, 1785, 1995, 2065, 2135, 2325, 2425];
  for (let ix = 0; ix < interiorColsX.length; ix++) {
    const bx = interiorColsX[ix];
    for (let bz = -860; bz <= 860; bz += 68) {
      const jx = (((ix * 13 + Math.round(bz)) % 7) - 3) * 2.5;
      const jz = (((ix * 7 + Math.round(bz)) % 7) - 3) * 2.5;
      const tx = bx + jx;
      const tz = bz + jz;
      const seed = ix * 53.1 + bz * 0.27;
      const w = 26 + Math.abs(Math.sin(seed)) * 18;
      const d = 26 + Math.abs(Math.cos(seed * 1.4)) * 18;
      if (!isDowntownPlotClear(tx, tz, w * 0.5, d * 0.5)) continue;

      const isCore = tx > 1640 && tx < 2200 && Math.abs(tz) < 620;
      const col = neonColors[(ix + Math.abs(Math.round(bz / 68))) % neonColors.length];
      if ((ix + Math.round(bz / 68)) % 3 === 0) {
        const h = 20 + Math.abs(Math.sin(seed * 1.9)) * 24;
        midriseSpots.push([tx, tz, w, h, d, col]);
      } else {
        const h = (isCore ? 64 : 36) + Math.abs(Math.sin(seed * 2.1)) * (isCore ? 94 : 52);
        skyscraperSpots.push([tx, tz, w, h, d, col]);
      }
    }
  }

  // Build Skyscraper Instances + Glowing Roofline Crowns + Vertical Neon Fins + Rooftop Spires (4 draw calls total!)
  const unitBoxGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const towerInst = new THREE.InstancedMesh(unitBoxGeo, skyscraperMat, Math.max(1, skyscraperSpots.length));
  const crownMat = track(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
  const crownInst = new THREE.InstancedMesh(unitBoxGeo, crownMat, Math.max(1, skyscraperSpots.length));
  const finInst = new THREE.InstancedMesh(unitBoxGeo, crownMat, Math.max(1, skyscraperSpots.length));
  const spireGeo = track(new THREE.CylinderGeometry(0.18, 0.38, 18, 6));
  const spireInst = new THREE.InstancedMesh(spireGeo, steelMat, Math.max(1, skyscraperSpots.length));

  skyscraperSpots.forEach(([tx, tz, w, h, d, col], idx) => {
    const baseY = 1.6; // sunk 0.8m below 2.4m city plaza -> zero floating!
    dummy.position.set(tx, baseY + h * 0.5, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    towerInst.setMatrixAt(idx, dummy.matrix);
    towerInst.setColorAt(idx, tmpCol.set(idx % 4 === 0 ? '#dbeafe' : idx % 4 === 1 ? '#e2e8f0' : idx % 4 === 2 ? '#cbd5e1' : '#c7d2fe'));

    // Glowing architectural neon crown band
    dummy.position.set(tx, baseY + h + 0.55, tz);
    dummy.scale.set(w + 0.6, 1.0, d + 0.6);
    dummy.updateMatrix();
    crownInst.setMatrixAt(idx, dummy.matrix);
    crownInst.setColorAt(idx, tmpCol.set(col));

    // Vertical glowing cyber-riviera architectural fin facing Neon Grand Blvd!
    const faceDir = tx < 1880 ? 1 : -1;
    dummy.position.set(tx + faceDir * (w * 0.5 + 0.35), baseY + h * 0.54, tz);
    dummy.scale.set(0.55, h * 0.78, 1.1);
    dummy.updateMatrix();
    finInst.setMatrixAt(idx, dummy.matrix);
    finInst.setColorAt(idx, tmpCol.set(col));

    if (h > 82) {
      dummy.position.set(tx, baseY + h + 9.5, tz);
      dummy.scale.set(1, 1, 1);
    } else {
      dummy.position.set(0, -999, 0);
      dummy.scale.setScalar(0);
    }
    dummy.updateMatrix();
    spireInst.setMatrixAt(idx, dummy.matrix);

    network.addBoxObstacle(tx, tz, w * 0.5 + 0.5, d * 0.5 + 0.5, 0);
  });
  towerInst.instanceMatrix.needsUpdate = true;
  if (towerInst.instanceColor) towerInst.instanceColor.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  finInst.instanceMatrix.needsUpdate = true;
  if (finInst.instanceColor) finInst.instanceColor.needsUpdate = true;
  spireInst.instanceMatrix.needsUpdate = true;
  cityGroup.add(towerInst, crownInst, finInst, spireInst);

  // Build Street-Facing Commercial Mid-Rise Podiums + Glowing Storefront Neon Signs (2 draw calls total!)
  const midriseInst = new THREE.InstancedMesh(unitBoxGeo, midriseMat, Math.max(1, midriseSpots.length));
  const shopSignInst = new THREE.InstancedMesh(unitBoxGeo, crownMat, Math.max(1, midriseSpots.length));
  midriseSpots.forEach(([mx, mz, w, h, d, col], idx) => {
    const baseY = 1.6;
    dummy.position.set(mx, baseY + h * 0.5, mz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    midriseInst.setMatrixAt(idx, dummy.matrix);
    midriseInst.setColorAt(idx, tmpCol.set(idx % 3 === 0 ? '#f1f5f9' : idx % 3 === 1 ? '#e2e8f0' : '#f8ede3'));

    // Projecting glowing vertical/horizontal neon storefront sign facing nearest boulevard!
    const faceDir = mx < 1880 ? 1 : -1;
    dummy.position.set(mx + faceDir * (w * 0.5 + 1.4), baseY + Math.min(h - 2, 8.8), mz);
    dummy.scale.set(2.4, 4.2, 0.55);
    dummy.updateMatrix();
    shopSignInst.setMatrixAt(idx, dummy.matrix);
    shopSignInst.setColorAt(idx, tmpCol.set(col));

    network.addBoxObstacle(mx, mz, w * 0.5 + 0.5, d * 0.5 + 0.5, 0);
  });
  midriseInst.instanceMatrix.needsUpdate = true;
  if (midriseInst.instanceColor) midriseInst.instanceColor.needsUpdate = true;
  shopSignInst.instanceMatrix.needsUpdate = true;
  if (shopSignInst.instanceColor) shopSignInst.instanceColor.needsUpdate = true;
  cityGroup.add(midriseInst, shopSignInst);

  // 4 Illuminated Glass Pedestrian Skybridges spanning RIGHT OVER Neon Grand Boulevard! (2 draw calls total!)
  const skybridgeZ = [-460, -110, 140, 440];
  const skyBridgeBody = new THREE.InstancedMesh(track(new THREE.BoxGeometry(56, 4.4, 6.2)), skyscraperMat, skybridgeZ.length);
  const skyBridgeNeon = new THREE.InstancedMesh(track(new THREE.BoxGeometry(56.4, 0.65, 6.6)), neonCyanMat, skybridgeZ.length);
  skybridgeZ.forEach((sz, i) => {
    const sy = 21 + (i % 2) * 8;
    dummy.position.set(1880, sy, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    skyBridgeBody.setMatrixAt(i, dummy.matrix);

    dummy.position.set(1880, sy - 2.35, sz);
    dummy.updateMatrix();
    skyBridgeNeon.setMatrixAt(i, dummy.matrix);
  });
  skyBridgeBody.instanceMatrix.needsUpdate = true;
  skyBridgeNeon.instanceMatrix.needsUpdate = true;
  cityGroup.add(skyBridgeBody, skyBridgeNeon);

  // 12 Overhead Urban Traffic Light Gantries across Downtown Intersections! (2 draw calls total!)
  const gantryGeo = track(buildTrafficGantryGeo());
  const gantryCoords: Array<[number, number, number]> = [
    [1880, -595, 0], [1880, -645, 0], [1880, -24, 0], [1880, 24, 0],
    [1880, 595, 0], [1880, 645, 0], [1560, -24, 0], [1560, 595, 0],
    [2240, -24, 0], [2240, 595, 0], [1855, 0, Math.PI * 0.5], [1905, 0, Math.PI * 0.5]
  ];
  const gantryInst = new THREE.InstancedMesh(gantryGeo, steelMat, gantryCoords.length);
  const sigBulbInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(10.8, 0.52, 0.72)), crownMat, gantryCoords.length);
  gantryCoords.forEach(([gx, gz, gyaw], i) => {
    dummy.position.set(gx, 2.3, gz);
    dummy.rotation.set(0, gyaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    gantryInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(gx, 9.95, gz);
    dummy.updateMatrix();
    sigBulbInst.setMatrixAt(i, dummy.matrix);
    sigBulbInst.setColorAt(i, tmpCol.set(i % 2 === 0 ? '#22c55e' : '#f59e0b'));
  });
  gantryInst.instanceMatrix.needsUpdate = true;
  sigBulbInst.instanceMatrix.needsUpdate = true;
  if (sigBulbInst.instanceColor) sigBulbInst.instanceColor.needsUpdate = true;
  cityGroup.add(gantryInst, sigBulbInst);

  // Downtown Glowing Neon Billboards along Neon Grand Boulevard (2 shared materials!)
  const bbTexA = track(createNeonBillboardTexture('HORIZON CITY', 'NEON DOWNTOWN · OPEN WORLD', '#0f172a', '#be123c'));
  const bbTexB = track(createNeonBillboardTexture('APEX RACING', 'GYMKHANA ROOFTOP ARENA', '#082f49', '#0284c7'));
  const bbMatA = track(new THREE.MeshBasicMaterial({ map: bbTexA }));
  const bbMatB = track(new THREE.MeshBasicMaterial({ map: bbTexB }));
  const bbPoleGeo = track(new THREE.CylinderGeometry(0.45, 0.55, 11, 6));
  const bbBoardGeo = track(new THREE.BoxGeometry(16, 6.2, 0.6));
  const bbConfigs: Array<[number, number, number, THREE.Material]> = [
    [1862, -340, Math.PI * 0.5, bbMatA],
    [1898, 120, -Math.PI * 0.5, bbMatB],
    [1862, 480, Math.PI * 0.5, bbMatA],
    [1542, 240, -Math.PI * 0.5, bbMatB]
  ];
  const bbPoleInst = new THREE.InstancedMesh(bbPoleGeo, steelMat, bbConfigs.length);
  bbConfigs.forEach(([bx, bz, byaw, bmat], i) => {
    dummy.position.set(bx, 7.8, bz);
    dummy.rotation.set(0, byaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bbPoleInst.setMatrixAt(i, dummy.matrix);
    const board = new THREE.Mesh(bbBoardGeo, bmat);
    board.position.set(bx, 14.8, bz);
    board.rotation.y = byaw;
    cityGroup.add(board);
    network.addCircleObstacle(bx, bz, 0.9);
  });
  bbPoleInst.instanceMatrix.needsUpdate = true;
  cityGroup.add(bbPoleInst);

  // MULTI-LEVEL GYMKHANA PARKING GARAGE at (GARAGE_CENTER_X = 2080, GARAGE_CENTER_Z = 240)
  const garageRoofTex = track(createGarageRoofTexture());
  const garageGroup = new THREE.Group();
  const gFloor = new THREE.Mesh(track(new THREE.BoxGeometry(170, 0.4, 150)), concreteMat);
  gFloor.position.set(GARAGE_CENTER_X, 2.25, 245);
  garageGroup.add(gFloor);

  const roofDeck = new THREE.Mesh(
    track(new THREE.BoxGeometry(170, 0.8, 150)),
    track(new THREE.MeshLambertMaterial({ map: garageRoofTex }))
  );
  roofDeck.position.set(GARAGE_CENTER_X, GARAGE_ROOF_Y - 0.35, 245);
  garageGroup.add(roofDeck);

  const rampLen = 82;
  const rampRise = GARAGE_ROOF_Y - 2.45;
  const rampHyp = Math.hypot(rampLen, rampRise);
  const rampSlopeAng = Math.atan2(rampRise, rampLen);
  const rampMesh = new THREE.Mesh(track(new THREE.BoxGeometry(34, 0.65, rampHyp)), concreteMat);
  rampMesh.position.set(2019, 2.45 + rampRise * 0.5 - 0.3, 92 + rampLen * 0.5);
  rampMesh.rotation.x = -rampSlopeAng;
  garageGroup.add(rampMesh);

  for (const rx of [2002.4, 2035.6]) {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.9, rampHyp)), neonCyanMat);
    rail.position.set(rx, 2.45 + rampRise * 0.5 + 0.5, 92 + rampLen * 0.5);
    rail.rotation.x = -rampSlopeAng;
    garageGroup.add(rail);
  }

  const colGeo = track(new THREE.BoxGeometry(1.8, 8.0, 1.8));
  const colPositions: Array<[number, number]> = [];
  for (let cx = 2002; cx <= 2158; cx += 39) {
    for (let cz = 178; cz <= 312; cz += 44) {
      colPositions.push([cx, cz]);
    }
  }
  const colInst = new THREE.InstancedMesh(colGeo, concreteMat, colPositions.length);
  colPositions.forEach(([cx, cz], i) => {
    dummy.position.set(cx, 6.2, cz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    colInst.setMatrixAt(i, dummy.matrix);
  });
  colInst.instanceMatrix.needsUpdate = true;
  garageGroup.add(colInst);

  const roofTrimN = new THREE.Mesh(track(new THREE.BoxGeometry(170, 0.7, 0.5)), neonPinkMat);
  roofTrimN.position.set(GARAGE_CENTER_X, GARAGE_ROOF_Y + 0.45, 319.8);
  const roofTrimE = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.7, 150)), neonCyanMat);
  roofTrimE.position.set(2164.8, GARAGE_ROOF_Y + 0.45, 245);
  const roofTrimS = new THREE.Mesh(track(new THREE.BoxGeometry(126, 0.7, 0.5)), neonPinkMat);
  roofTrimS.position.set(2102, GARAGE_ROOF_Y + 0.45, 170.2);
  garageGroup.add(roofTrimN, roofTrimE, roofTrimS);
  cityGroup.add(garageGroup);

  // 135+ Lush 8-Frond Mediterranean Palm Trees along Neon Grand Boulevard, City Avenues & Coastal Promenade (2 draw calls!)
  const palmGeo = buildPalmTreeGeo();
  track(palmGeo.trunk);
  track(palmGeo.fronds);
  const palmSpots: Array<[number, number]> = [];
  for (let pz = -920; pz <= 920; pz += 38) {
    if (Math.abs(pz) < 36 || Math.abs(pz - 620) < 36 || Math.abs(pz + 620) < 36) continue;
    palmSpots.push([1863, pz], [1897, pz]);
  }
  for (let pz = -860; pz <= 860; pz += 74) {
    if (Math.abs(pz) < 38 || Math.abs(pz - 620) < 38 || Math.abs(pz + 620) < 38) continue;
    palmSpots.push([1543, pz], [1577, pz], [2223, pz], [2257, pz]);
  }
  for (let px = 1360; px <= 1840; px += 38) {
    const pz = -1615 - Math.sin(px * 0.02) * 32;
    if (network.findNearestRoad(px, pz).dist > 15) palmSpots.push([px, pz]);
  }
  const palmTrunkInst = new THREE.InstancedMesh(palmGeo.trunk, track(new THREE.MeshLambertMaterial({ color: '#7c5d42' })), Math.max(1, palmSpots.length));
  const palmFrondInst = new THREE.InstancedMesh(palmGeo.fronds, track(new THREE.MeshLambertMaterial({ color: '#3b8c3e' })), Math.max(1, palmSpots.length));
  palmSpots.forEach(([px, pz], i) => {
    const py = network.getGroundHeight(px, pz, 'autumn', true);
    const sc = 0.88 + ((i * 19) % 10) * 0.04;
    dummy.position.set(px, py - 0.3, pz);
    dummy.rotation.set(0, (i * 1.1) % 6.28, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(i, dummy.matrix);
    palmFrondInst.setMatrixAt(i, dummy.matrix);
  });
  palmTrunkInst.instanceMatrix.needsUpdate = true;
  palmFrondInst.instanceMatrix.needsUpdate = true;
  cityGroup.add(palmTrunkInst, palmFrondInst);
  parentGroup.add(cityGroup);

  // =========================================================================
  // 2. MEDITERRANEAN COAST, 800m PONTE ORIZZONTE & 58-VILLA COSTA AZZURRA!
  // =========================================================================
  const coastGroup = new THREE.Group();
  const bridgeRedMat = track(new THREE.MeshLambertMaterial({ color: '#dc2626' }));
  const cableMat = track(new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));

  // Twin 78m Iconic Red A-Frame Suspension Bridge Towers at x = 120 & x = 720 (z = -2090)
  for (const towerX of [120, 720]) {
    const towerZ = -2090;
    const tGroup = new THREE.Group();
    tGroup.position.set(towerX, 0, towerZ);
    const legGeo = track(new THREE.BoxGeometry(4.2, 86, 4.2));
    for (const lz of [-15.2, 15.2]) {
      const leg = new THREE.Mesh(legGeo, bridgeRedMat);
      leg.position.set(0, 38, lz);
      tGroup.add(leg);
      const foot = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, 10, 9.5)), concreteMat);
      foot.position.set(0, 1.5, lz);
      tGroup.add(foot);
    }
    for (const cy of [18, 46, 68, 79]) {
      const beam = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 3.0, 32)), bridgeRedMat);
      beam.position.set(0, cy, 0);
      tGroup.add(beam);
    }
    for (const lz of [-15.2, 15.2]) {
      const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(1.1, 8, 8)), neonPinkMat);
      beacon.position.set(0, 82.5, lz);
      tGroup.add(beacon);
    }
    coastGroup.add(tGroup);
    network.addBoxObstacle(towerX, towerZ - 15.2, 2.8, 2.8, 0);
    network.addBoxObstacle(towerX, towerZ + 15.2, 2.8, 2.8, 0);
  }

  // 56 Diagonal Suspension Stay-Cables (1 InstancedMesh draw call!)
  const cableSegments: Array<[THREE.Vector3, THREE.Vector3]> = [];
  for (const towerX of [120, 720]) {
    for (const lz of [-14.2, 14.2]) {
      for (const dir of [-1, 1]) {
        for (let k = 1; k <= 7; k++) {
          const anchorX = towerX + dir * k * 34;
          const topY = 77 - k * 2.1;
          cableSegments.push([
            new THREE.Vector3(towerX, topY, -2090 + lz),
            new THREE.Vector3(anchorX, 22.8, -2090 + lz * 0.92)
          ]);
        }
      }
    }
  }
  const cableGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 1, 5));
  const cableInst = new THREE.InstancedMesh(cableGeo, cableMat, cableSegments.length);
  const upVec = new THREE.Vector3(0, 1, 0);
  const cDir = new THREE.Vector3();
  const cMid = new THREE.Vector3();
  const cQuat = new THREE.Quaternion();
  cableSegments.forEach(([p0, p1], i) => {
    cDir.subVectors(p1, p0);
    const len = cDir.length();
    cMid.addVectors(p0, p1).multiplyScalar(0.5);
    cQuat.setFromUnitVectors(upVec, cDir.normalize());
    dummy.position.copy(cMid);
    dummy.quaternion.copy(cQuat);
    dummy.scale.set(1, len, 1);
    dummy.updateMatrix();
    cableInst.setMatrixAt(i, dummy.matrix);
  });
  cableInst.instanceMatrix.needsUpdate = true;
  coastGroup.add(cableInst);
  dummy.rotation.set(0, 0, 0);

  // Approach Viaduct Concrete Piers under the curved bridge approaches
  const bridgeApproachPiers: Array<[number, number, number]> = [
    [-310, 11, -1935], [-190, 17, -2010], [-70, 21, -2065],
    [910, 20, -2050], [1050, 15, -1970], [1200, 10, -1870]
  ];
  const approachPierInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(6, 1, 22)), concreteMat, bridgeApproachPiers.length);
  bridgeApproachPiers.forEach(([px, py, pz], i) => {
    dummy.position.set(px, py * 0.5 - 2, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, py + 4, 1);
    dummy.updateMatrix();
    approachPierInst.setMatrixAt(i, dummy.matrix);
  });
  approachPierInst.instanceMatrix.needsUpdate = true;
  coastGroup.add(approachPierInst);

  // Mediterranean Cliffside Village "Costa Azzurra" (58 Sunlit Amalfi Pastel Villas — 2 InstancedMeshes!)
  const villaCoords: Array<[number, number, number]> = [];
  const amalfiCols = ['#f6f1e7', '#fce5c8', '#f5cfc0', '#e8eef5', '#fae2b4', '#f8d8d0'];
  for (let gx = 1280; gx <= 1880; gx += 48) {
    for (let gz = -1760; gz <= -1380; gz += 46) {
      const vx = gx + (((gx * 7 + gz * 13) % 15) - 7);
      const vz = gz + (((gx * 11 + gz * 5) % 15) - 7);
      if (Math.hypot(vx - 1545, vz + 1655) < 38) continue;
      if (network.findNearestRoad(vx, vz).dist < 19) continue;
      const vy = network.getGroundHeight(vx, vz, 'autumn', true);
      if (vy < 1.1) continue;
      villaCoords.push([vx, vy, vz]);
    }
  }
  const villaBodyInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(14, 8.2, 11)), whiteWallMat, Math.max(1, villaCoords.length));
  const villaRoofGeo = track(new THREE.ConeGeometry(10.6, 3.8, 4));
  villaRoofGeo.rotateY(Math.PI / 4);
  const villaRoofInst = new THREE.InstancedMesh(villaRoofGeo, terracottaRoofMat, Math.max(1, villaCoords.length));
  villaCoords.forEach(([vx, vy, vz], i) => {
    const yaw = ((i * 0.9) % 3.14) - 1.5;
    const hScale = 0.85 + (i % 3) * 0.28;
    dummy.position.set(vx, vy + 3.2 * hScale - 0.5, vz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(0.9 + (i % 2) * 0.25, hScale, 0.9 + ((i + 1) % 2) * 0.2);
    dummy.updateMatrix();
    villaBodyInst.setMatrixAt(i, dummy.matrix);
    villaBodyInst.setColorAt(i, tmpCol.set(amalfiCols[i % amalfiCols.length]));

    dummy.position.set(vx, vy + 7.2 * hScale + 0.5, vz);
    dummy.scale.set(0.95 + (i % 2) * 0.2, 1, 0.95 + ((i + 1) % 2) * 0.15);
    dummy.updateMatrix();
    villaRoofInst.setMatrixAt(i, dummy.matrix);
    network.addBoxObstacle(vx, vz, 7.2, 5.8, yaw);
  });
  villaBodyInst.count = villaCoords.length;
  villaRoofInst.count = villaCoords.length;
  villaBodyInst.instanceMatrix.needsUpdate = true;
  if (villaBodyInst.instanceColor) villaBodyInst.instanceColor.needsUpdate = true;
  villaRoofInst.instanceMatrix.needsUpdate = true;
  coastGroup.add(villaBodyInst, villaRoofInst);

  // Wooden Marina Pier jutting into the Mediterranean Bay at Costa Azzurra (1460, -1840)
  const marinaPier = new THREE.Mesh(
    track(new THREE.BoxGeometry(10, 1.4, 95)),
    track(new THREE.MeshLambertMaterial({ color: '#8a6240' }))
  );
  marinaPier.position.set(1460, 0.9, -1845);
  coastGroup.add(marinaPier);

  // Iconic Striped Coastal Lighthouse at (-1180, -2140) with Live Rotating Volumetric Beacon Cone!
  const lhY = network.getGroundHeight(-1180, -2140, 'autumn', true);
  const lighthouse = new THREE.Group();
  lighthouse.position.set(-1180, lhY - 0.5, -2140);
  const lhBase = new THREE.Mesh(track(new THREE.CylinderGeometry(4.2, 5.6, 12, 12)), whiteWallMat);
  lhBase.position.y = 6;
  const lhMid = new THREE.Mesh(track(new THREE.CylinderGeometry(3.4, 4.2, 10, 12)), bridgeRedMat);
  lhMid.position.y = 17;
  const lhTop = new THREE.Mesh(track(new THREE.CylinderGeometry(2.9, 3.4, 9, 12)), whiteWallMat);
  lhTop.position.y = 26.5;
  const lhLantern = new THREE.Mesh(track(new THREE.CylinderGeometry(2.4, 2.4, 3.6, 12)), warmWinMat);
  lhLantern.position.y = 32.8;
  const lhCap = new THREE.Mesh(track(new THREE.ConeGeometry(3.4, 3.2, 12)), bridgeRedMat);
  lhCap.position.y = 36.2;
  const lighthouseBeamPivot = new THREE.Group();
  lighthouseBeamPivot.position.y = 32.8;
  const beamGeo = track(new THREE.ConeGeometry(16, 110, 12, 1, true));
  beamGeo.rotateZ(-Math.PI / 2);
  beamGeo.translate(55, 0, 0);
  const beamMat = track(new THREE.MeshBasicMaterial({
    color: '#fff4c2',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
    side: THREE.DoubleSide
  }));
  lighthouseBeamPivot.add(new THREE.Mesh(beamGeo, beamMat));
  lighthouse.add(lhBase, lhMid, lhTop, lhLantern, lhCap, lighthouseBeamPivot);
  coastGroup.add(lighthouse);
  network.addCircleObstacle(-1180, -2140, 6.0);
  parentGroup.add(coastGroup);

  // =========================================================================
  // 3. RED CANYON & BAJA DESERT — SUNLIT UTAH SANDSTONE ARCH, 30 MESAS & 18 WIND TURBINES!
  // =========================================================================
  const canyonGroup = new THREE.Group();
  const sandstoneTex = track(createSandstoneStrataTexture());
  const redRockMat = track(new THREE.MeshLambertMaterial({
    color: '#f2b188',
    map: sandstoneTex
  }));

  // Sculpted Organic Sunlit Natural Sandstone Archway spanning Baja Trail at (-1840, -20)!
  const archY = network.getGroundHeight(-1840, -20, 'autumn', true);
  const canyonArch = new THREE.Group();
  canyonArch.position.set(-1840, archY - 2.2, -20);
  canyonArch.rotation.y = 0.25;
  const archGeo = track(new THREE.TorusGeometry(25, 5.4, 10, 26, Math.PI));
  // Organic stratified sandstone rock roughness displacement
  const aPos = archGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < aPos.count; i++) {
    const vx = aPos.getX(i);
    const vy = aPos.getY(i);
    const vz = aPos.getZ(i);
    const rockNoise = 1 + 0.11 * Math.sin(vx * 0.22 + vy * 0.35) + 0.08 * Math.cos(vz * 0.41 + vy * 0.25);
    aPos.setXYZ(i, vx * rockNoise, vy * (0.94 + 0.06 * rockNoise), vz * 1.42 * rockNoise);
  }
  archGeo.computeVertexNormals();
  canyonArch.add(new THREE.Mesh(archGeo, redRockMat));
  // Grounded twin sandstone buttress pedestals anchoring both feet of the arch into desert sand
  for (const sx of [-24.5, 24.5]) {
    const buttress = new THREE.Mesh(track(new THREE.CylinderGeometry(7.2, 11.5, 14, 7)), redRockMat);
    buttress.position.set(sx, 5.0, 0);
    canyonArch.add(buttress);
  }
  canyonGroup.add(canyonArch);
  network.addCircleObstacle(-1840 - Math.cos(0.25) * 24.5, -20 + Math.sin(0.25) * 24.5, 8.2);
  network.addCircleObstacle(-1840 + Math.cos(0.25) * 24.5, -20 - Math.sin(0.25) * 24.5, 8.2);

  // 30 Dramatic Stratified Red Canyon Mesa Buttes & Spires (Instanced — 1 draw call!)
  const mesaSpots: Array<[number, number, number, number]> = [
    [-2540, -980, 48, 38], [-2560, -180, 56, 46], [-2540, 680, 52, 42],
    [-2120, 740, 38, 30], [-1720, 820, 42, 34], [-1560, -560, 36, 28],
    [-2080, -520, 34, 26], [-2480, 1280, 54, 46], [-1780, -1620, 40, 30],
    [-1960, -240, 26, 28], [-1710, -220, 28, 34], [-1990, 140, 30, 32],
    [-1680, 210, 24, 24], [-2160, -140, 38, 42], [-2220, 310, 44, 38],
    [-1620, -140, 22, 22], [-1890, -490, 28, 30], [-1640, -880, 32, 26],
    [-2340, -640, 46, 40], [-2380, 240, 40, 36], [-2010, -980, 34, 28],
    [-1520, 420, 26, 22], [-1840, 540, 30, 26], [-2280, -1340, 42, 34],
    [-1560, -1240, 30, 24], [-2120, 460, 32, 30], [-2420, 960, 48, 44],
    [-1760, -720, 24, 26], [-1940, 360, 22, 20], [-2260, -340, 34, 32]
  ];
  const mesaGeo = track(new THREE.CylinderGeometry(0.66, 1.0, 1.0, 7));
  const mesaInst = new THREE.InstancedMesh(mesaGeo, redRockMat, mesaSpots.length);
  mesaSpots.forEach(([mx, mz, rad, h], i) => {
    if (network.findNearestRoad(mx, mz).dist < rad * 0.8 + 14) {
      dummy.position.set(0, -999, 0);
      dummy.scale.setScalar(0);
    } else {
      const my = network.getGroundHeight(mx, mz, 'autumn', true);
      dummy.position.set(mx, my + h * 0.42 - 1.5, mz);
      dummy.rotation.set(0, i * 0.8, 0);
      dummy.scale.set(rad, h, rad * 0.82);
      network.addCircleObstacle(mx, mz, rad * 0.85);
    }
    dummy.updateMatrix();
    mesaInst.setMatrixAt(i, dummy.matrix);
  });
  mesaInst.instanceMatrix.needsUpdate = true;
  canyonGroup.add(mesaInst);

  // 18 ANIMATED 52m WHITE WIND TURBINES — 8 prominently crowning the scenic ridge behind the Red Archway!
  const turbineRawCoords: Array<[number, number]> = [
    // Prominent skyline ridge visible directly behind Natural Archway (-1840, -20)
    [-2040, -320], [-1940, -390], [-1740, -380], [-1640, -320],
    [-2120, -210], [-2180, -450], [-1860, -560], [-2040, -640],
    // Outer Western Baja Wind Farm Ridge
    [-2490, -720], [-2405, -560], [-2490, -400], [-2405, -220],
    [-2490, -40], [-2405, 140], [-2490, 320], [-2405, 500],
    [-2490, 680], [-2405, 860]
  ];
  const turbineCoords: Array<[number, number, number]> = [];
  for (const [tx, tz] of turbineRawCoords) {
    if (network.findNearestRoad(tx, tz).dist < 22) continue;
    const ty = network.getGroundHeight(tx, tz, 'autumn', true);
    turbineCoords.push([tx, ty, tz]);
  }
  const turbMat = track(new THREE.MeshLambertMaterial({ color: '#f8fafc' }));
  const turbTowerInst = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.7, 1.75, 52, 8)), turbMat, Math.max(1, turbineCoords.length));
  const turbNacelleInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(2.8, 3.0, 6.6)), turbMat, Math.max(1, turbineCoords.length));
  const turbRotorGeo = track(buildWindRotorGeo());
  const turbRotorInst = new THREE.InstancedMesh(turbRotorGeo, turbMat, Math.max(1, turbineCoords.length));
  turbineCoords.forEach(([tx, ty, tz], i) => {
    dummy.position.set(tx, ty + 25.5, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    turbTowerInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tx, ty + 52.0, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    turbNacelleInst.setMatrixAt(i, dummy.matrix);
    network.addCircleObstacle(tx, tz, 2.0);
  });
  turbTowerInst.count = turbineCoords.length;
  turbNacelleInst.count = turbineCoords.length;
  turbRotorInst.count = turbineCoords.length;
  turbTowerInst.instanceMatrix.needsUpdate = true;
  turbNacelleInst.instanceMatrix.needsUpdate = true;
  canyonGroup.add(turbTowerInst, turbNacelleInst, turbRotorInst);
  parentGroup.add(canyonGroup);

  // =========================================================================
  // 4. HORIZON STUNT STADIUM & AUTODROMO — TIERED CROWD BLEACHERS & MARKED PITCH!
  // =========================================================================
  const stadiumGroup = new THREE.Group();
  const stadY = 6.05;
  const stadPitchTex = track(createStadiumPitchTexture());
  const stadPitch = new THREE.Mesh(
    track(new THREE.CircleGeometry(STADIUM_RADIUS - 4, 48)),
    track(new THREE.MeshLambertMaterial({ map: stadPitchTex }))
  );
  stadPitch.rotation.x = -Math.PI / 2;
  stadPitch.position.set(STADIUM_CENTER_X, stadY + 0.06, STADIUM_CENTER_Z);
  stadiumGroup.add(stadPitch);

  const bleacherArcs: Array<number> = [];
  const totalSlots = 40;
  for (let i = 0; i < totalSlots; i++) {
    const mod = i % 10;
    if (mod === 0 || mod === 1 || mod === 9) continue;
    bleacherArcs.push((i / totalSlots) * Math.PI * 2);
  }
  const bleacherTex = track(createStadiumBleacherTexture());
  const bleacherGeo = track(new THREE.BoxGeometry(25.5, 19.5, 14));
  const bleacherMat = track(new THREE.MeshLambertMaterial({
    map: bleacherTex,
    color: '#e2e8f0',
    emissive: '#1e293b',
    emissiveIntensity: 0.45
  }));
  const bleacherInst = new THREE.InstancedMesh(bleacherGeo, bleacherMat, bleacherArcs.length);
  const stadNeonInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(25.5, 1.3, 1.4)), neonPinkMat, bleacherArcs.length);

  bleacherArcs.forEach((ang, i) => {
    const bx = STADIUM_CENTER_X + Math.sin(ang) * STADIUM_RADIUS;
    const bz = STADIUM_CENTER_Z + Math.cos(ang) * STADIUM_RADIUS;
    dummy.position.set(bx, stadY + 9.4, bz);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bleacherInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(
      STADIUM_CENTER_X + Math.sin(ang) * (STADIUM_RADIUS - 6.8),
      stadY + 19.3,
      STADIUM_CENTER_Z + Math.cos(ang) * (STADIUM_RADIUS - 6.8)
    );
    dummy.updateMatrix();
    stadNeonInst.setMatrixAt(i, dummy.matrix);
    network.addBoxObstacle(bx, bz, 12.6, 7.2, ang);
  });
  bleacherInst.instanceMatrix.needsUpdate = true;
  stadNeonInst.instanceMatrix.needsUpdate = true;
  stadiumGroup.add(bleacherInst, stadNeonInst);

  // 8 Towering 52m Stadium Floodlight Masts (2 InstancedMeshes!)
  const mastInst = new THREE.InstancedMesh(track(new THREE.CylinderGeometry(0.65, 1.15, 52, 8)), steelMat, 8);
  const floodBankInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(11.5, 4.2, 1.2)), track(new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), 8);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const fx = STADIUM_CENTER_X + Math.sin(a) * (STADIUM_RADIUS + 14);
    const fz = STADIUM_CENTER_Z + Math.cos(a) * (STADIUM_RADIUS + 14);
    dummy.position.set(fx, stadY + 26, fz);
    dummy.rotation.set(0, a, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    mastInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(fx, stadY + 52.5, fz);
    dummy.rotation.set(0.32, a, 0);
    dummy.updateMatrix();
    floodBankInst.setMatrixAt(i, dummy.matrix);
    network.addCircleObstacle(fx, fz, 1.6);
  }
  mastInst.instanceMatrix.needsUpdate = true;
  floodBankInst.instanceMatrix.needsUpdate = true;
  stadiumGroup.add(mastInst, floodBankInst);

  for (let g = 0; g < 4; g++) {
    const a = (g / 4) * Math.PI * 2;
    const gx = STADIUM_CENTER_X + Math.sin(a) * STADIUM_RADIUS;
    const gz = STADIUM_CENTER_Z + Math.cos(a) * STADIUM_RADIUS;
    const arch = new THREE.Mesh(track(new THREE.BoxGeometry(44, 3.2, 4.2)), neonCyanMat);
    arch.position.set(gx, stadY + 18.8, gz);
    arch.rotation.y = a;
    stadiumGroup.add(arch);
  }
  parentGroup.add(stadiumGroup);

  // =========================================================================
  // 5. DENSIFIED VILLAGES, 3 PETROL STATIONS, JETLINER & 4 PLAYER HOUSES (SUB-CULLED!)
  // =========================================================================
  const subDistrictCulls: Array<{ group: THREE.Group; cx: number; cz: number }> = [];

  // 5A. Borgo Alpino "San Marco" (28 Cozy Alpine Chalets — 2 InstancedMeshes!)
  const alpineVillageGroup = new THREE.Group();
  const alpineVillageSpots: Array<[number, number, number]> = [
    [-230, 565, 0.3], [-275, 595, -0.5], [-425, 610, 0.8], [-565, 645, -0.2],
    [-465, 725, 0.6], [-695, 815, -0.7], [-545, 925, 0.4], [-715, 995, -0.4],
    [-605, 1110, 0.9], [-825, 1185, -0.6], [-1020, 885, 0.2], [-1060, 620, 0.5],
    [-935, 340, -0.3], [-680, 265, 0.7], [-320, 650, 0.2], [-380, 740, -0.8],
    [-510, 815, 0.5], [-640, 895, -0.3], [-760, 945, 0.7], [-880, 1060, -0.5],
    [-950, 780, 0.4], [-860, 520, -0.2], [-770, 420, 0.6], [-610, 380, -0.6],
    [-490, 480, 0.3], [-340, 520, -0.4], [-1120, 740, 0.5], [-1040, 995, -0.3]
  ];
  const chaletBodyInst = new THREE.InstancedMesh(track(new THREE.BoxGeometry(10.5, 5.8, 8.2)), track(new THREE.MeshLambertMaterial({ color: '#b48a62' })), alpineVillageSpots.length);
  const chaletRoofGeo = track(new THREE.ConeGeometry(8.0, 4.2, 4));
  chaletRoofGeo.rotateY(Math.PI / 4);
  const chaletRoofInst = new THREE.InstancedMesh(chaletRoofGeo, track(new THREE.MeshLambertMaterial({ color: '#4c2c24' })), alpineVillageSpots.length);
  let avCount = 0;
  for (const [ax, az, ayaw] of alpineVillageSpots) {
    if (network.findNearestRoad(ax, az).dist < 22) continue;
    const ay = network.getGroundHeight(ax, az, 'autumn', true);
    dummy.position.set(ax, ay + 2.4, az);
    dummy.rotation.set(0, ayaw, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    chaletBodyInst.setMatrixAt(avCount, dummy.matrix);

    dummy.position.set(ax, ay + 7.2, az);
    dummy.updateMatrix();
    chaletRoofInst.setMatrixAt(avCount, dummy.matrix);
    network.addBoxObstacle(ax, az, 5.6, 4.5, ayaw);
    avCount++;
  }
  chaletBodyInst.count = avCount;
  chaletRoofInst.count = avCount;
  chaletBodyInst.instanceMatrix.needsUpdate = true;
  chaletRoofInst.instanceMatrix.needsUpdate = true;
  alpineVillageGroup.add(chaletBodyInst, chaletRoofInst);
  parentGroup.add(alpineVillageGroup);
  subDistrictCulls.push({ group: alpineVillageGroup, cx: -650, cz: 780 });

  // 5B. 3 Drive-Through Illuminated Horizon Petrol Stations (Each individually culled!)
  const stationSpots: Array<[number, number, number]> = [
    [42, -310, Math.PI * 0.5],
    [1625, -455, 0],
    [-1740, -1100, 0.4]
  ];
  const canopyGeo = track(new THREE.BoxGeometry(20, 1.2, 12));
  const trimGeo = track(new THREE.BoxGeometry(20.4, 0.45, 12.4));
  const shopGeo = track(new THREE.BoxGeometry(14, 4.6, 7.5));
  const shopWinGeo = track(new THREE.PlaneGeometry(11.5, 2.6));
  const stColGeo = track(new THREE.BoxGeometry(0.85, 6.2, 0.85));
  const pumpGeo = track(new THREE.BoxGeometry(1.1, 2.1, 0.7));
  for (const [sx, sz, syaw] of stationSpots) {
    const sy = network.getGroundHeight(sx, sz, 'autumn', true);
    const st = new THREE.Group();
    st.position.set(sx, sy, sz);
    st.rotation.y = syaw;
    const canopy = new THREE.Mesh(canopyGeo, whiteWallMat);
    canopy.position.y = 6.2;
    const trim = new THREE.Mesh(trimGeo, neonCyanMat);
    trim.position.y = 6.95;
    const shop = new THREE.Mesh(shopGeo, steelMat);
    shop.position.set(0, 2.3, -11.5);
    const shopWin = new THREE.Mesh(shopWinGeo, warmWinMat);
    shopWin.position.set(0, 2.4, -7.7);
    st.add(canopy, trim, shop, shopWin);
    for (const px of [-6.5, 6.5]) {
      const col = new THREE.Mesh(stColGeo, concreteMat);
      col.position.set(px, 3.1, 0);
      const pump = new THREE.Mesh(pumpGeo, neonPinkMat);
      pump.position.set(px, 1.05, 1.8);
      st.add(col, pump);
    }
    parentGroup.add(st);
    subDistrictCulls.push({ group: st, cx: sx, cz: sz });
    network.addBoxObstacle(sx - Math.sin(syaw) * 11.5, sz - Math.cos(syaw) * 11.5, 7.2, 4.0, syaw);
  }

  // 5C. Static Wide-Body Jetliner at Airport Apron (905, 290)
  const jetGroup = new THREE.Group();
  jetGroup.position.set(905, 2.05, 290);
  jetGroup.rotation.y = -Math.PI * 0.42;
  const fuselage = new THREE.Mesh(track(new THREE.CylinderGeometry(2.6, 2.6, 38, 12)), whiteWallMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.y = 4.6;
  const wing = new THREE.Mesh(track(new THREE.BoxGeometry(36, 0.55, 6.8)), concreteMat);
  wing.position.set(0, 4.2, -2);
  const tailFin = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 8.5, 6.5)), bridgeRedMat);
  tailFin.position.set(0, 9.2, -16.5);
  jetGroup.add(fuselage, wing, tailFin);
  parentGroup.add(jetGroup);
  subDistrictCulls.push({ group: jetGroup, cx: 905, cz: 290 });
  network.addBoxObstacle(905, 290, 18, 18, -Math.PI * 0.42);

  // 5D. 4 Iconic Purchasable Player Houses (Each individually distance-culled!)
  const hMainGeo = track(new THREE.BoxGeometry(18, 6.8, 12));
  const hUpperGeo = track(new THREE.BoxGeometry(11, 4.5, 9));
  const hGlassGeo = track(new THREE.PlaneGeometry(14, 4.8));
  const hRoofGlowGeo = track(new THREE.BoxGeometry(18.5, 0.45, 12.5));
  const hRingGeo = track(new THREE.RingGeometry(4.2, 5.2, 24));
  hRingGeo.rotateX(-Math.PI / 2);
  const hRingMat = track(new THREE.MeshBasicMaterial({ color: '#ffb703', side: THREE.DoubleSide }));
  for (const h of network.houses) {
    const hGroup = new THREE.Group();
    hGroup.position.set(h.x, h.y - 0.3, h.z);
    hGroup.rotation.y = h.spawnYaw;

    const mainVilla = new THREE.Mesh(hMainGeo, whiteWallMat);
    mainVilla.position.set(0, 3.4, -14);
    const upperWing = new THREE.Mesh(hUpperGeo, steelMat);
    upperWing.position.set(3.5, 8.8, -14);
    const glassFront = new THREE.Mesh(hGlassGeo, warmWinMat);
    glassFront.position.set(0, 3.6, -7.92);
    const roofGlow = new THREE.Mesh(hRoofGlowGeo, neonGoldMat);
    roofGlow.position.set(0, 6.95, -14);
    const driveRing = new THREE.Mesh(hRingGeo, hRingMat);
    driveRing.position.set(0, 0.58, 0);
    hGroup.add(mainVilla, upperWing, glassFront, roofGlow, driveRing);
    parentGroup.add(hGroup);
    subDistrictCulls.push({ group: hGroup, cx: h.x, cz: h.z });
    network.addBoxObstacle(
      h.x - Math.sin(h.spawnYaw) * 14,
      h.z - Math.cos(h.spawnYaw) * 14,
      9.4,
      6.4,
      h.spawnYaw
    );
  }

  // =========================================================================
  // 6. LIVING AMBIENT WORLD (Hot-Air Balloons, Circling Planes, Gliding Yachts!)
  // =========================================================================
  const livingGroup = new THREE.Group();

  const balloonCenters: Array<[number, number, number, string]> = [
    [220, 125, 240, '#ff1464'],
    [-580, 175, 820, '#ffb703'],
    [1640, 150, -420, '#00d4ff'],
    [-1920, 145, 280, '#f97316'],
    [1220, 155, 1940, '#22c55e'],
    [420, 130, -1820, '#a855f7']
  ];
  const balloonEnvs = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(11.5, 12, 10)),
    track(new THREE.MeshLambertMaterial({ color: '#ffffff' })),
    balloonCenters.length
  );
  const balloonBaskets = new THREE.InstancedMesh(
    track(new THREE.BoxGeometry(3.2, 2.6, 3.2)),
    track(new THREE.MeshLambertMaterial({ color: '#7c5332' })),
    balloonCenters.length
  );
  balloonCenters.forEach(([, , , col], i) => {
    balloonEnvs.setColorAt(i, tmpCol.set(col));
  });
  if (balloonEnvs.instanceColor) balloonEnvs.instanceColor.needsUpdate = true;
  livingGroup.add(balloonEnvs, balloonBaskets);

  const planeGeo = mergeGeometries([
    new THREE.BoxGeometry(1.4, 1.2, 9.5),
    new THREE.BoxGeometry(12.5, 0.35, 2.2),
    new THREE.BoxGeometry(4.2, 0.3, 1.2).translate(0, 0.4, -4.1)
  ], false)!;
  track(planeGeo);
  const planeInst = new THREE.InstancedMesh(planeGeo, whiteWallMat, 2);
  livingGroup.add(planeInst);

  const yachtGeo = mergeGeometries([
    new THREE.BoxGeometry(3.2, 1.4, 10.5),
    new THREE.BoxGeometry(0.18, 9.5, 4.2).translate(0, 5.2, 0.5)
  ], false)!;
  track(yachtGeo);
  const yachtInst = new THREE.InstancedMesh(yachtGeo, whiteWallMat, 6);
  livingGroup.add(yachtInst);
  parentGroup.add(livingGroup);

  let tickCounter = 0;

  return {
    update(_dt: number, animClock: number, playerPos: THREE.Vector3, zoneCullSq: number) {
      const dCity = (playerPos.x - 1960) ** 2 + (playerPos.z - 0) ** 2;
      const dCoast = (playerPos.x - 320) ** 2 + (playerPos.z + 1950) ** 2;
      const dCanyon = (playerPos.x + 2050) ** 2 + (playerPos.z - 0) ** 2;
      const dStadium = (playerPos.x - STADIUM_CENTER_X) ** 2 + (playerPos.z - STADIUM_CENTER_Z) ** 2;
      const cityCullSq = zoneCullSq * 1.45;
      cityGroup.visible = dCity <= cityCullSq;
      coastGroup.visible = dCoast <= cityCullSq * 1.35;
      canyonGroup.visible = dCanyon <= cityCullSq * 1.35;
      stadiumGroup.visible = dStadium <= cityCullSq;

      // Sub-district culling keeps draw calls ultra-low even at intersections between biomes!
      const subCullSq = zoneCullSq * 0.85;
      for (let i = 0; i < subDistrictCulls.length; i++) {
        const s = subDistrictCulls[i];
        const dx = playerPos.x - s.cx;
        const dz = playerPos.z - s.cz;
        s.group.visible = dx * dx + dz * dz <= subCullSq;
      }

      if (canyonGroup.visible && turbineCoords.length > 0) {
        for (let i = 0; i < turbineCoords.length; i++) {
          const [tx, ty, tz] = turbineCoords[i];
          dummy.position.set(tx, ty + 52.0, tz + 3.4);
          dummy.rotation.set(0, 0, animClock * 1.15 + i * 0.85);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          turbRotorInst.setMatrixAt(i, dummy.matrix);
        }
        turbRotorInst.instanceMatrix.needsUpdate = true;
      }

      if (coastGroup.visible) {
        lighthouseBeamPivot.rotation.y = animClock * 0.72;
      }

      tickCounter++;
      if ((tickCounter & 1) === 0) {
        for (let i = 0; i < balloonCenters.length; i++) {
          const [bx, by, bz] = balloonCenters[i];
          const x = bx + Math.sin(animClock * 0.08 + i * 1.3) * 34;
          const y = by + Math.sin(animClock * 0.35 + i * 2.1) * 9.5;
          const z = bz + Math.cos(animClock * 0.07 + i * 1.7) * 34;
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, animClock * 0.1 + i, 0);
          dummy.scale.set(1, 1.18, 1);
          dummy.updateMatrix();
          balloonEnvs.setMatrixAt(i, dummy.matrix);

          dummy.position.set(x, y - 16.5, z);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          balloonBaskets.setMatrixAt(i, dummy.matrix);
        }
        balloonEnvs.instanceMatrix.needsUpdate = true;
        balloonBaskets.instanceMatrix.needsUpdate = true;

        for (let p = 0; p < 2; p++) {
          const cx = p === 0 ? 760 : 420;
          const cz = p === 0 ? 0 : -1980;
          const rad = p === 0 ? 520 : 680;
          const a = animClock * (p === 0 ? 0.14 : -0.11) + p * 3.1;
          const px = cx + Math.cos(a) * rad;
          const pz = cz + Math.sin(a) * rad;
          const yaw = Math.atan2(-Math.sin(a) * (p === 0 ? 1 : -1), Math.cos(a) * (p === 0 ? 1 : -1));
          dummy.position.set(px, 165 + p * 30, pz);
          dummy.rotation.set(0, yaw, p === 0 ? -0.22 : 0.22);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          planeInst.setMatrixAt(p, dummy.matrix);
        }
        planeInst.instanceMatrix.needsUpdate = true;

        for (let y = 0; y < 6; y++) {
          const isLake = y < 2;
          const cx = isLake ? LAKE_CENTER_X : -250 + (y - 2) * 520;
          const cz = isLake ? LAKE_CENTER_Z : -2320;
          const rad = isLake ? 115 : 190;
          const a = animClock * (isLake ? 0.09 : 0.06) * (y % 2 === 0 ? 1 : -1) + y * 1.4;
          const yx = cx + Math.cos(a) * rad;
          const yz = cz + Math.sin(a) * rad;
          const dir = y % 2 === 0 ? 1 : -1;
          const yaw = Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir);
          dummy.position.set(yx, (isLake ? LAKE_WATER_Y : SEA_WATER_Y) + 0.72, yz);
          dummy.rotation.set(0, yaw, Math.sin(animClock * 1.4 + y) * 0.04);
          dummy.scale.setScalar(isLake ? 0.85 : 1.35);
          dummy.updateMatrix();
          yachtInst.setMatrixAt(y, dummy.matrix);
        }
        yachtInst.instanceMatrix.needsUpdate = true;
      }
    },

    setNightFactor(isNight: boolean, season: SeasonType) {
      beamMat.opacity = isNight ? 0.28 : 0.08;
      warmWinMat.color.set(isNight ? '#ffdf8e' : '#e2e8f0');
      if (skyscraperMat instanceof THREE.MeshStandardMaterial) {
        skyscraperMat.emissive.set(isNight ? '#243a58' : '#000000');
        skyscraperMat.emissiveMap = isNight ? facadeTex : null;
        skyscraperMat.emissiveIntensity = isNight ? 0.92 : 0;
        skyscraperMat.needsUpdate = true;
      }
      if (midriseMat instanceof THREE.MeshStandardMaterial) {
        midriseMat.emissive.set(isNight ? '#2c2a38' : '#000000');
        midriseMat.emissiveMap = isNight ? midriseTex : null;
        midriseMat.emissiveIntensity = isNight ? 0.55 : 0;
        midriseMat.needsUpdate = true;
      }
      yachtInst.count = season === 'winter' ? 4 : 6;
    },

    dispose() {
      parentGroup.remove(cityGroup, coastGroup, canyonGroup, stadiumGroup, livingGroup);
      subDistrictCulls.forEach((s) => parentGroup.remove(s.group));
      disposables.forEach((d) => d.dispose());
    }
  };
}
