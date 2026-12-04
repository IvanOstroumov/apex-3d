/**
 * Bespoke 3D Supercar / Hypercar / GT / Muscle Car & F1 Aero Detail Builder
 * - Generates 12 distinct, recognizable real-life-inspired 3D vehicle models
 * - Merges all static sub-parts per PBR material bucket (~7 draw calls per car)
 * - Caches geometries by vehicleModelId so each model is built once
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { TeamConfig, VehicleModelId } from '../core/types';

export interface SupercarModelGeos {
  paintGeo: THREE.BufferGeometry;
  accentGeo: THREE.BufferGeometry;
  carbonGeo: THREE.BufferGeometry;
  chromeGeo: THREE.BufferGeometry;
  glassGeo: THREE.BufferGeometry;
  headlightGeo: THREE.BufferGeometry;
  taillightGeo: THREE.BufferGeometry;
  grilleGeo: THREE.BufferGeometry;
  wingFlapGeo: THREE.BufferGeometry;
  splitterGeo: THREE.BufferGeometry;
}

const modelCache = new Map<string, SupercarModelGeos>();

function normGeo(raw: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = raw.index ? raw.toNonIndexed() : raw.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep only position, normal, uv so mergeGeometries never mismatches attributes
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function mergeBucket(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 0) {
    return normGeo(new THREE.BoxGeometry(0.001, 0.001, 0.001));
  }
  const normalized = geos.map(normGeo);
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  return merged || normGeo(new THREE.BoxGeometry(0.001, 0.001, 0.001));
}

function addBox(
  bucket: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  bucket.push(g);
}

function addCyl(
  bucket: THREE.BufferGeometry[],
  rt: number,
  rb: number,
  len: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  segs = 14
): void {
  const g = new THREE.CylinderGeometry(rt, rb, len, segs);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  bucket.push(g);
}

function addRing(
  bucket: THREE.BufferGeometry[],
  innerR: number,
  outerR: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  ry = 0
): void {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 16
  });
  g.translate(0, 0, -depth * 0.5);
  if (ry !== 0) g.rotateY(ry);
  g.translate(x, y, z);
  bucket.push(g);
}

interface HullProfile {
  length: number;       // total Z length (~4.45 - 4.75)
  width: number;        // half-width (~0.94 - 1.03)
  noseHeight: number;   // front tip height
  hoodHeight: number;   // hood peak height
  beltHeight: number;   // waist height
  rearDeckHeight: number;
  cabinPeak: number;    // roof height
  cabinZStart: number;  // normalized z [-1..1] where windshield starts (+1 is front)
  cabinZPeak: number;   // normalized z where roof peaks
  cabinZEnd: number;    // normalized z where rear glass ends
  cabinWidthFrac: number;
  frontFenderFlare: number;
  rearFenderFlare: number;
  sidePinch: number;
  angularity: number;   // 0 = smooth curved (911/720s/Chiron), 1 = razor-sharp wedge (Huracan/Corvette)
}

function getHullProfile(id: VehicleModelId): HullProfile {
  switch (id) {
    case 'audi_r8':
      return {
        length: 4.46, width: 0.98, noseHeight: 0.36, hoodHeight: 0.66, beltHeight: 0.72,
        rearDeckHeight: 0.78, cabinPeak: 1.19, cabinZStart: 0.42, cabinZPeak: 0.04,
        cabinZEnd: -0.68, cabinWidthFrac: 0.68, frontFenderFlare: 0.04, rearFenderFlare: 0.08,
        sidePinch: 0.04, angularity: 0.6
      };
    case 'porsche_911_gt3':
      return {
        length: 4.52, width: 0.96, noseHeight: 0.38, hoodHeight: 0.64, beltHeight: 0.74,
        rearDeckHeight: 0.80, cabinPeak: 1.24, cabinZStart: 0.38, cabinZPeak: 0.02,
        cabinZEnd: -0.78, cabinWidthFrac: 0.66, frontFenderFlare: 0.07, rearFenderFlare: 0.09,
        sidePinch: 0.05, angularity: 0.15
      };
    case 'ferrari_488':
      return {
        length: 4.56, width: 0.99, noseHeight: 0.34, hoodHeight: 0.64, beltHeight: 0.70,
        rearDeckHeight: 0.77, cabinPeak: 1.18, cabinZStart: 0.44, cabinZPeak: 0.05,
        cabinZEnd: -0.64, cabinWidthFrac: 0.65, frontFenderFlare: 0.06, rearFenderFlare: 0.09,
        sidePinch: 0.07, angularity: 0.4
      };
    case 'lambo_huracan':
      return {
        length: 4.54, width: 1.01, noseHeight: 0.30, hoodHeight: 0.60, beltHeight: 0.68,
        rearDeckHeight: 0.75, cabinPeak: 1.14, cabinZStart: 0.54, cabinZPeak: 0.08,
        cabinZEnd: -0.62, cabinWidthFrac: 0.67, frontFenderFlare: 0.05, rearFenderFlare: 0.09,
        sidePinch: 0.04, angularity: 0.95
      };
    case 'nissan_gtr':
      return {
        length: 4.68, width: 0.97, noseHeight: 0.44, hoodHeight: 0.76, beltHeight: 0.82,
        rearDeckHeight: 0.88, cabinPeak: 1.30, cabinZStart: 0.24, cabinZPeak: -0.08,
        cabinZEnd: -0.68, cabinWidthFrac: 0.72, frontFenderFlare: 0.04, rearFenderFlare: 0.06,
        sidePinch: 0.02, angularity: 0.7
      };
    case 'bmw_m4':
      return {
        length: 4.72, width: 0.96, noseHeight: 0.45, hoodHeight: 0.78, beltHeight: 0.84,
        rearDeckHeight: 0.88, cabinPeak: 1.32, cabinZStart: 0.20, cabinZPeak: -0.10,
        cabinZEnd: -0.66, cabinWidthFrac: 0.73, frontFenderFlare: 0.05, rearFenderFlare: 0.07,
        sidePinch: 0.02, angularity: 0.65
      };
    case 'mclaren_720s':
      return {
        length: 4.54, width: 1.00, noseHeight: 0.32, hoodHeight: 0.62, beltHeight: 0.68,
        rearDeckHeight: 0.74, cabinPeak: 1.16, cabinZStart: 0.48, cabinZPeak: 0.08,
        cabinZEnd: -0.60, cabinWidthFrac: 0.60, frontFenderFlare: 0.06, rearFenderFlare: 0.08,
        sidePinch: 0.11, angularity: 0.2
      };
    case 'amg_gt':
      return {
        length: 4.66, width: 1.00, noseHeight: 0.40, hoodHeight: 0.74, beltHeight: 0.78,
        rearDeckHeight: 0.82, cabinPeak: 1.24, cabinZStart: 0.10, cabinZPeak: -0.22,
        cabinZEnd: -0.78, cabinWidthFrac: 0.68, frontFenderFlare: 0.05, rearFenderFlare: 0.08,
        sidePinch: 0.03, angularity: 0.3
      };
    case 'corvette_c8':
      return {
        length: 4.62, width: 1.01, noseHeight: 0.34, hoodHeight: 0.64, beltHeight: 0.71,
        rearDeckHeight: 0.79, cabinPeak: 1.19, cabinZStart: 0.46, cabinZPeak: 0.06,
        cabinZEnd: -0.58, cabinWidthFrac: 0.67, frontFenderFlare: 0.05, rearFenderFlare: 0.09,
        sidePinch: 0.05, angularity: 0.85
      };
    case 'mustang_gt500':
      return {
        length: 4.76, width: 0.98, noseHeight: 0.48, hoodHeight: 0.80, beltHeight: 0.86,
        rearDeckHeight: 0.90, cabinPeak: 1.33, cabinZStart: 0.16, cabinZPeak: -0.14,
        cabinZEnd: -0.74, cabinWidthFrac: 0.72, frontFenderFlare: 0.04, rearFenderFlare: 0.07,
        sidePinch: 0.02, angularity: 0.75
      };
    case 'bugatti_chiron':
      return {
        length: 4.58, width: 1.04, noseHeight: 0.36, hoodHeight: 0.68, beltHeight: 0.74,
        rearDeckHeight: 0.82, cabinPeak: 1.18, cabinZStart: 0.38, cabinZPeak: 0.00,
        cabinZEnd: -0.70, cabinWidthFrac: 0.66, frontFenderFlare: 0.05, rearFenderFlare: 0.09,
        sidePinch: 0.06, angularity: 0.12
      };
    case 'koenigsegg_jesko':
    default:
      return {
        length: 4.64, width: 1.03, noseHeight: 0.31, hoodHeight: 0.61, beltHeight: 0.69,
        rearDeckHeight: 0.76, cabinPeak: 1.16, cabinZStart: 0.46, cabinZPeak: 0.08,
        cabinZEnd: -0.64, cabinWidthFrac: 0.59, frontFenderFlare: 0.06, rearFenderFlare: 0.10,
        sidePinch: 0.08, angularity: 0.55
      };
  }
}

/**
 * Generates a smooth, contoured 3D automotive lower body + separate greenhouse canopy
 */
function buildLoftedCarHull(
  p: HullProfile,
  paintBucket: THREE.BufferGeometry[],
  glassBucket: THREE.BufferGeometry[],
  carbonBucket: THREE.BufferGeometry[]
): void {
  const zSteps = 28;
  const rSteps = 16; // around cross-section from bottom-center -> right -> top -> left -> bottom-center
  const halfL = p.length * 0.5;

  const hullVerts: number[] = [];
  const hullUvs: number[] = [];
  const hullIdx: number[] = [];

  for (let iz = 0; iz <= zSteps; iz++) {
    const u = (iz / zSteps) * 2 - 1; // -1 (rear) to +1 (front)
    const z = u * halfL;

    // Longitudinal taper (narrower at nose & tail)
    let wScale = 1.0;
    if (u > 0.72) {
      const t = (u - 0.72) / 0.28;
      wScale = 1.0 - t * t * (0.20 + (1 - p.angularity) * 0.08);
    } else if (u < -0.75) {
      const t = (-0.75 - u) / 0.25;
      wScale = 1.0 - t * t * 0.14;
    }
    // Wheel arch haunches & side door pinch
    const frontArch = Math.exp(-Math.pow((u - 0.60) * 5.2, 2)) * p.frontFenderFlare;
    const rearArch = Math.exp(-Math.pow((u + 0.60) * 4.8, 2)) * p.rearFenderFlare;
    const waistPinch = Math.exp(-Math.pow(u * 2.5, 2)) * p.sidePinch;
    const halfW = p.width * wScale + frontArch + rearArch - waistPinch;

    // Height profile along Z
    let topY: number;
    if (u >= 0.42) {
      const t = (u - 0.42) / 0.58;
      topY = THREE.MathUtils.lerp(p.hoodHeight, p.noseHeight, Math.pow(t, 1.35));
    } else if (u >= -0.45) {
      const t = (0.42 - u) / 0.87;
      topY = THREE.MathUtils.lerp(p.hoodHeight, p.rearDeckHeight, t);
    } else {
      const t = (-0.45 - u) / 0.55;
      topY = THREE.MathUtils.lerp(p.rearDeckHeight, p.rearDeckHeight - 0.05, t);
    }
    // Fender crown bump over wheels
    topY += (frontArch + rearArch) * 0.45;

    const botY = u > 0.78 ? 0.15 + (u - 0.78) * 0.18 : u < -0.78 ? 0.16 + (-0.78 - u) * 0.28 : 0.14;

    for (let ir = 0; ir <= rSteps; ir++) {
      const theta = (ir / rSteps) * Math.PI * 2; // 0 = bottom center, PI/2 = right, PI = top center, 3PI/2 = left
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      // Superellipse-like cross-section: angular cars get boxier shoulders, curvy cars get rounder shoulders
      const power = THREE.MathUtils.lerp(0.68, 0.42, p.angularity);
      const sx = Math.sign(sinT) * Math.pow(Math.abs(sinT), power);
      const sy = -cosT; // -1 at bottom, +1 at top

      let x = sx * halfW;
      let y: number;
      if (sy >= 0) {
        // Upper shoulder & hood crown
        const crown = Math.pow(Math.max(0, 1 - Math.abs(sx)), 1.5) * 0.05;
        y = THREE.MathUtils.lerp(p.beltHeight * 0.78, topY, Math.pow(sy, 0.75)) + crown;
      } else {
        // Lower rocker & undercut
        const tuck = Math.pow(Math.abs(sy), 1.8) * 0.08;
        x *= 1 - tuck;
        y = THREE.MathUtils.lerp(p.beltHeight * 0.78, botY, Math.pow(-sy, 0.85));
      }

      hullVerts.push(x, y, z);
      hullUvs.push(ir / rSteps, iz / zSteps);
    }
  }

  const stride = rSteps + 1;
  for (let iz = 0; iz < zSteps; iz++) {
    for (let ir = 0; ir < rSteps; ir++) {
      const a = iz * stride + ir;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      hullIdx.push(a, b, d, b, c, d);
    }
  }

  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(hullVerts, 3));
  hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(hullUvs, 2));
  hullGeo.setIndex(hullIdx);
  hullGeo.computeVertexNormals();
  paintBucket.push(hullGeo);

  // Greenhouse / Cabin Canopy (lofted smoothly from cabinZEnd to cabinZStart)
  const cSteps = 14;
  const cRSteps = 12;
  const cVerts: number[] = [];
  const cUvs: number[] = [];
  const cIdx: number[] = [];

  for (let ic = 0; ic <= cSteps; ic++) {
    const f = ic / cSteps; // 0 = rear of cabin, 1 = front of windshield
    const u = THREE.MathUtils.lerp(p.cabinZEnd, p.cabinZStart, f);
    const z = u * halfL;

    // Height curve of greenhouse
    const peakF = (p.cabinZPeak - p.cabinZEnd) / Math.max(0.05, p.cabinZStart - p.cabinZEnd);
    let roofH: number;
    if (f < peakF) {
      const t = f / Math.max(0.05, peakF);
      roofH = THREE.MathUtils.lerp(p.rearDeckHeight - 0.04, p.cabinPeak, Math.pow(Math.sin(t * Math.PI * 0.5), 0.85));
    } else {
      const t = (f - peakF) / Math.max(0.05, 1 - peakF);
      roofH = THREE.MathUtils.lerp(p.cabinPeak, p.hoodHeight - 0.04, Math.pow(t, 1.45));
    }
    const baseH = THREE.MathUtils.lerp(p.rearDeckHeight - 0.06, p.hoodHeight - 0.06, f);
    const wHalf = p.width * p.cabinWidthFrac * (1 - Math.pow(Math.abs(f - 0.45) * 1.1, 2) * 0.22);

    for (let ir = 0; ir <= cRSteps; ir++) {
      const ang = (ir / cRSteps) * Math.PI; // 0 = right base, PI/2 = top center, PI = left base
      const x = Math.cos(ang) * wHalf * (0.85 + 0.15 * Math.sin(ang));
      const y = THREE.MathUtils.lerp(baseH, roofH, Math.pow(Math.sin(ang), 0.72));
      cVerts.push(x, y, z);
      cUvs.push(ir / cRSteps, f);
    }
  }

  const cStride = cRSteps + 1;
  for (let ic = 0; ic < cSteps; ic++) {
    for (let ir = 0; ir < cRSteps; ir++) {
      const a = ic * cStride + ir;
      const b = a + cStride;
      const c = b + 1;
      const d = a + 1;
      cIdx.push(a, d, b, b, d, c);
    }
  }

  const canopyGeo = new THREE.BufferGeometry();
  canopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(cVerts, 3));
  canopyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(cUvs, 2));
  canopyGeo.setIndex(cIdx);
  canopyGeo.computeVertexNormals();
  glassBucket.push(canopyGeo);

  // Roof cap painted panel (between windshield & rear glass)
  const roofZMid = ((p.cabinZPeak + p.cabinZEnd * 0.35) / 1.35) * halfL;
  const roofW = p.width * p.cabinWidthFrac * 1.38;
  addBox(paintBucket, roofW, 0.035, p.length * 0.22, 0, p.cabinPeak - 0.006, roofZMid, -0.04, 0, 0);

  // A-Pillars + Side Mirrors + Carbon Side Skirts + Rear Diffuser (common high-detail foundation)
  const windZ = ((p.cabinZStart + p.cabinZPeak) * 0.5) * halfL;
  const apX = p.width * p.cabinWidthFrac * 0.88;
  for (const sx of [-1, 1]) {
    // A-pillar
    addBox(carbonBucket, 0.055, 0.045, 0.76, sx * apX, (p.hoodHeight + p.cabinPeak) * 0.5 + 0.01, windZ, 0.56, sx * -0.14, 0);
    // Side mirror stalk + housing
    addBox(carbonBucket, 0.14, 0.03, 0.05, sx * (p.width * 0.96), p.beltHeight + 0.06, p.length * 0.16, 0, sx * -0.25, 0);
    addBox(paintBucket, 0.16, 0.08, 0.12, sx * (p.width * 1.05), p.beltHeight + 0.08, p.length * 0.14, 0, sx * -0.18, 0);
    // Carbon side skirt
    addBox(carbonBucket, 0.10, 0.05, p.length * 0.44, sx * (p.width * 0.96), 0.14, 0);
  }

  // Sculpted Rear Carbon Diffuser + Vertical Strakes
  const rearZ = -halfL + 0.12;
  addBox(carbonBucket, p.width * 1.66, 0.18, 0.24, 0, 0.21, rearZ, -0.18, 0, 0);
  for (const fx of [-0.56, -0.28, 0, 0.28, 0.56]) {
    addBox(carbonBucket, 0.025, 0.18, 0.30, fx, 0.21, rearZ - 0.04, -0.12, 0, 0);
  }
}

function addCockpitInterior(
  p: HullProfile,
  carbonBucket: THREE.BufferGeometry[],
  accentBucket: THREE.BufferGeometry[],
  chromeBucket: THREE.BufferGeometry[]
): void {
  const halfL = p.length * 0.5;
  const seatZ = (p.cabinZPeak - 0.10) * halfL;
  const dashZ = (p.cabinZStart * 0.62) * halfL;

  // Racing Bucket Seats (Driver + Passenger)
  for (const sx of [-0.36, 0.36]) {
    addBox(carbonBucket, 0.42, 0.10, 0.44, sx, 0.36, seatZ + 0.10);
    addBox(carbonBucket, 0.40, 0.56, 0.10, sx, 0.64, seatZ - 0.14, -0.22, 0, 0);
    // Side bolsters
    addBox(accentBucket, 0.06, 0.44, 0.16, sx - 0.18, 0.62, seatZ - 0.08, -0.22, 0, 0);
    addBox(accentBucket, 0.06, 0.44, 0.16, sx + 0.18, 0.62, seatZ - 0.08, -0.22, 0, 0);
  }

  // Dashboard + Center Console + Digital Instrument Binnacle
  addBox(carbonBucket, p.width * 1.25, 0.20, 0.42, 0, p.hoodHeight - 0.02, dashZ);
  addBox(carbonBucket, 0.22, 0.24, 0.90, 0, 0.46, seatZ + 0.12);
  addBox(chromeBucket, 0.28, 0.11, 0.05, 0, p.hoodHeight + 0.08, dashZ - 0.08, -0.2, 0, 0);
}

function addSignatureModelDetails(
  id: VehicleModelId,
  p: HullProfile,
  paintBucket: THREE.BufferGeometry[],
  accentBucket: THREE.BufferGeometry[],
  carbonBucket: THREE.BufferGeometry[],
  chromeBucket: THREE.BufferGeometry[],
  headlightBucket: THREE.BufferGeometry[],
  taillightBucket: THREE.BufferGeometry[],
  grilleBucket: THREE.BufferGeometry[],
  wingFlapBucket: THREE.BufferGeometry[],
  splitterBucket: THREE.BufferGeometry[]
): void {
  const halfL = p.length * 0.5;
  const fZ = halfL - 0.04;
  const rZ = -halfL + 0.03;

  // Common Front Carbon Splitter base
  addBox(splitterBucket, p.width * 1.88, 0.04, 0.32, 0, 0.13, fZ - 0.04);

  switch (id) {
    case 'audi_r8': {
      // Hexagonal Singleframe Front Grille
      addBox(grilleBucket, 0.98, 0.26, 0.08, 0, 0.28, fZ);
      addBox(chromeBucket, 1.02, 0.03, 0.09, 0, 0.41, fZ);
      // Angular Laser LED Headlights
      for (const sx of [-1, 1]) {
        addBox(headlightBucket, 0.34, 0.065, 0.14, sx * 0.64, 0.43, fZ - 0.10, 0.12, sx * 0.18, 0);
        addBox(grilleBucket, 0.30, 0.20, 0.10, sx * 0.68, 0.26, fZ - 0.06);
        // Iconic R8 Vertical Carbon Sideblades
        addBox(carbonBucket, 0.07, 0.54, 0.66, sx * (p.width + 0.01), 0.56, -0.46, 0, sx * -0.05, 0);
        // Rear honeycomb vent & twin large oval exhausts
        addBox(grilleBucket, 0.48, 0.18, 0.06, sx * 0.52, 0.46, rZ);
        addBox(taillightBucket, 0.44, 0.055, 0.07, sx * 0.54, 0.58, rZ);
        addCyl(chromeBucket, 0.075, 0.075, 0.14, sx * 0.56, 0.26, rZ - 0.03, Math.PI / 2, 0, 0);
      }
      // GT Carbon Wing
      addBox(wingFlapBucket, 1.78, 0.04, 0.30, 0, 1.08, rZ + 0.14);
      for (const sx of [-0.52, 0.52]) {
        addBox(carbonBucket, 0.04, 0.30, 0.20, sx, 0.92, rZ + 0.18);
      }
      break;
    }

    case 'porsche_911_gt3': {
      // Wide lower GT3 front intake + hood nostrils
      addBox(grilleBucket, 1.38, 0.19, 0.08, 0, 0.25, fZ - 0.02);
      addBox(carbonBucket, 0.48, 0.03, 0.22, 0, p.hoodHeight - 0.06, fZ - 0.42, 0.14, 0, 0);
      // Iconic Oval Frog-Eye 911 Headlights
      for (const sx of [-1, 1]) {
        addCyl(headlightBucket, 0.12, 0.13, 0.12, sx * 0.68, 0.51, fZ - 0.18, Math.PI / 2 - 0.38, sx * 0.15, 0, 16);
        addBox(grilleBucket, 0.24, 0.14, 0.08, sx * 0.72, 0.25, fZ - 0.05);
      }
      // Full-Width 992 LED Rear Lightbar
      addBox(taillightBucket, 1.56, 0.045, 0.07, 0, 0.66, rZ);
      // Central Twin-Pipe GT3 Exhaust
      for (const sx of [-0.09, 0.09]) {
        addCyl(chromeBucket, 0.055, 0.055, 0.16, sx, 0.25, rZ - 0.03, Math.PI / 2, 0, 0);
      }
      // Iconic Swan-Neck GT3 Rear Wing + Endplates
      addBox(wingFlapBucket, 1.84, 0.045, 0.34, 0, 1.14, rZ + 0.10);
      for (const sx of [-0.46, 0.46]) {
        addBox(carbonBucket, 0.045, 0.36, 0.22, sx, 0.98, rZ + 0.20, 0.22, 0, 0);
      }
      for (const sx of [-0.92, 0.92]) {
        addBox(carbonBucket, 0.03, 0.22, 0.44, sx, 1.12, rZ + 0.10);
      }
      break;
    }

    case 'ferrari_488': {
      // S-Duct Front Nose + Twin Side Radiators
      addBox(grilleBucket, 1.32, 0.18, 0.08, 0, 0.24, fZ - 0.02);
      // Racing central stripe
      addBox(accentBucket, 0.22, 0.025, 1.38, 0, p.hoodHeight - 0.04, fZ - 0.85, 0.18, 0, 0);
      for (const sx of [-1, 1]) {
        // Swept L-Shape Ferrari Headlights
        addBox(headlightBucket, 0.12, 0.06, 0.36, sx * 0.70, 0.48, fZ - 0.26, 0.24, sx * 0.10, 0);
        // Scalloped side intake
        addBox(grilleBucket, 0.10, 0.32, 0.46, sx * (p.width - 0.02), 0.50, -0.35);
        // Iconic Quad Round Ferrari Taillights (outer + inner)
        addRing(taillightBucket, 0.05, 0.095, 0.06, sx * 0.68, 0.58, rZ);
        addRing(taillightBucket, 0.04, 0.080, 0.06, sx * 0.46, 0.58, rZ);
        // Dual Exhausts
        addCyl(chromeBucket, 0.065, 0.065, 0.14, sx * 0.48, 0.28, rZ - 0.03, Math.PI / 2, 0, 0);
      }
      // Subtle Ferrari Ducktail + Active Wing
      addBox(wingFlapBucket, 1.66, 0.035, 0.24, 0, 0.94, rZ + 0.12);
      break;
    }

    case 'lambo_huracan': {
      // Angular STO Front Splitter & Cofango Hood Vents
      addBox(grilleBucket, 1.46, 0.16, 0.10, 0, 0.22, fZ - 0.02);
      for (const sx of [-0.36, 0.36]) {
        addBox(carbonBucket, 0.34, 0.03, 0.36, sx, p.hoodHeight - 0.06, fZ - 0.58, 0.20, 0, 0);
      }
      // Signature Y-Motif LED Headlights & Taillights
      for (const sx of [-1, 1]) {
        addBox(headlightBucket, 0.30, 0.05, 0.12, sx * 0.64, 0.40, fZ - 0.14, 0.16, sx * 0.28, 0);
        addBox(taillightBucket, 0.38, 0.05, 0.06, sx * 0.58, 0.57, rZ);
        addBox(grilleBucket, 0.44, 0.18, 0.06, sx * 0.56, 0.44, rZ);
      }
      // Roof Scoop + Dorsal LMP Shark Fin
      addBox(accentBucket, 0.26, 0.12, 0.58, 0, p.cabinPeak + 0.04, -0.22);
      addBox(carbonBucket, 0.035, 0.32, 1.38, 0, 0.98, -1.25);
      // High-Mounted Twin Central Exhausts
      for (const sx of [-0.12, 0.12]) {
        addCyl(chromeBucket, 0.068, 0.068, 0.16, sx, 0.44, rZ - 0.03, Math.PI / 2, 0, 0);
      }
      // Huge STO Rear Wing
      addBox(wingFlapBucket, 1.88, 0.045, 0.36, 0, 1.15, rZ + 0.14);
      for (const sx of [-0.48, 0.48]) {
        addBox(carbonBucket, 0.04, 0.38, 0.22, sx, 0.95, rZ + 0.18);
      }
      break;
    }

    case 'nissan_gtr': {
      // V-Motion Front Grille + Nismo Red Accent
      addBox(grilleBucket, 0.92, 0.34, 0.08, 0, 0.34, fZ);
      addBox(accentBucket, 1.76, 0.025, 0.10, 0, 0.15, fZ + 0.04);
      for (const sx of [-1, 1]) {
        // Vertical Boomerang LED Headlights
        addBox(headlightBucket, 0.14, 0.09, 0.34, sx * 0.68, 0.58, fZ - 0.22, 0.22, sx * 0.12, 0);
        // Iconic 4-Ring GT-R Quad Round Taillights!
        addRing(taillightBucket, 0.055, 0.10, 0.06, sx * 0.68, 0.64, rZ);
        addRing(taillightBucket, 0.040, 0.08, 0.06, sx * 0.44, 0.64, rZ);
        // Quad Titanium Exhausts
        addCyl(chromeBucket, 0.052, 0.052, 0.15, sx * 0.62, 0.23, rZ - 0.03, Math.PI / 2, 0, 0);
        addCyl(chromeBucket, 0.052, 0.052, 0.15, sx * 0.46, 0.23, rZ - 0.03, Math.PI / 2, 0, 0);
      }
      // GT-R Nismo Carbon Wing
      addBox(wingFlapBucket, 1.74, 0.04, 0.28, 0, 1.09, rZ + 0.16);
      for (const sx of [-0.52, 0.52]) {
        addBox(carbonBucket, 0.04, 0.24, 0.18, sx, 0.97, rZ + 0.18);
      }
      break;
    }

    case 'bmw_m4': {
      // Iconic Tall Vertical BMW M4 Kidney Grilles!
      for (const sx of [-0.21, 0.21]) {
        addBox(grilleBucket, 0.34, 0.44, 0.09, sx, 0.40, fZ + 0.01);
        addBox(chromeBucket, 0.37, 0.47, 0.04, sx, 0.40, fZ - 0.01);
      }
      for (const sx of [-1, 1]) {
        // Sharp Twin Angel-Eye DRL Headlights
        addBox(headlightBucket, 0.32, 0.075, 0.14, sx * 0.64, 0.56, fZ - 0.10, 0.10, sx * 0.16, 0);
        // L-Shape BMW Taillights
        addBox(taillightBucket, 0.40, 0.065, 0.07, sx * 0.60, 0.66, rZ);
        // Quad M-Performance Exhausts
        addCyl(chromeBucket, 0.050, 0.050, 0.15, sx * 0.56, 0.23, rZ - 0.03, Math.PI / 2, 0, 0);
        addCyl(chromeBucket, 0.050, 0.050, 0.15, sx * 0.40, 0.23, rZ - 0.03, Math.PI / 2, 0, 0);
      }
      // M-Performance Carbon Wing
      addBox(wingFlapBucket, 1.72, 0.04, 0.26, 0, 1.08, rZ + 0.15);
      for (const sx of [-0.50, 0.50]) {
        addBox(carbonBucket, 0.038, 0.22, 0.16, sx, 0.97, rZ + 0.18);
      }
      break;
    }

    case 'mclaren_720s': {
      // Sunken "Eye-Socket" Headlight Intakes
      for (const sx of [-1, 1]) {
        addBox(grilleBucket, 0.30, 0.18, 0.18, sx * 0.64, 0.44, fZ - 0.12, 0.15, sx * 0.2, 0);
        addBox(headlightBucket, 0.24, 0.045, 0.12, sx * 0.64, 0.44, fZ - 0.09, 0.15, sx * 0.2, 0);
        // Dihedral Door Air Channels
        addBox(carbonBucket, 0.08, 0.36, 0.72, sx * (p.width - 0.04), 0.50, -0.10);
        // Ultra-slim McLaren LED Blade Taillights
        addBox(taillightBucket, 0.46, 0.032, 0.07, sx * 0.58, 0.60, rZ);
      }
      // High-Mounted Central Twin Exhausts
      for (const sx of [-0.14, 0.14]) {
        addCyl(chromeBucket, 0.062, 0.062, 0.16, sx, 0.54, rZ - 0.02, Math.PI / 2, 0, 0);
      }
      // Active Hydraulic McLaren Rear Airbrake Wing
      addBox(wingFlapBucket, 1.68, 0.038, 0.32, 0, 0.98, rZ + 0.16);
      break;
    }

    case 'amg_gt': {
      // Wide Panamericana Vertical-Slat Grille
      addBox(grilleBucket, 1.08, 0.28, 0.09, 0, 0.34, fZ);
      for (let gx = -0.45; gx <= 0.45; gx += 0.10) {
        addBox(chromeBucket, 0.018, 0.26, 0.10, gx, 0.34, fZ + 0.005);
      }
      // Twin Hood Power Bulges
      for (const sx of [-0.30, 0.30]) {
        addBox(paintBucket, 0.24, 0.05, 1.15, sx, p.hoodHeight + 0.01, fZ - 0.90, 0.08, 0, 0);
      }
      for (const sx of [-1, 1]) {
        addBox(headlightBucket, 0.26, 0.08, 0.24, sx * 0.68, 0.52, fZ - 0.18, 0.18, sx * 0.16, 0);
        addBox(taillightBucket, 0.42, 0.055, 0.07, sx * 0.60, 0.60, rZ);
        addBox(chromeBucket, 0.18, 0.08, 0.12, sx * 0.58, 0.24, rZ - 0.02);
      }
      // Black Series Bi-Plane Carbon Rear Wing
      addBox(wingFlapBucket, 1.86, 0.045, 0.34, 0, 1.15, rZ + 0.12);
      addBox(carbonBucket, 1.72, 0.03, 0.22, 0, 0.98, rZ + 0.14);
      for (const sx of [-0.52, 0.52]) {
        addBox(carbonBucket, 0.04, 0.34, 0.22, sx, 0.98, rZ + 0.16);
      }
      break;
    }

    case 'corvette_c8': {
      // Wide Angular V-Shaped Intakes
      addBox(grilleBucket, 1.48, 0.18, 0.09, 0, 0.25, fZ - 0.02);
      for (const sx of [-1, 1]) {
        addBox(headlightBucket, 0.24, 0.06, 0.34, sx * 0.68, 0.48, fZ - 0.22, 0.22, sx * 0.14, 0);
        // Distinctive Boomerang Side Intake Scoops
        addBox(carbonBucket, 0.09, 0.44, 0.46, sx * (p.width + 0.01), 0.54, -0.30);
        // Quad Angular Z06 Taillights
        addBox(taillightBucket, 0.36, 0.06, 0.07, sx * 0.62, 0.60, rZ);
      }
      // Z06 Center-Mounted Quad Exhausts
      for (const sx of [-0.18, -0.06, 0.06, 0.18]) {
        addCyl(chromeBucket, 0.044, 0.044, 0.14, sx, 0.25, rZ - 0.03, Math.PI / 2, 0, 0);
      }
      // Z07 High Carbon Wing
      addBox(wingFlapBucket, 1.84, 0.04, 0.32, 0, 1.11, rZ + 0.14);
      for (const sx of [-0.42, 0.42]) {
        addBox(carbonBucket, 0.04, 0.32, 0.20, sx, 0.95, rZ + 0.18);
      }
      break;
    }

    case 'mustang_gt500': {
      // Huge Hexagonal Cobra Grille + Supercharger Power-Dome Hood
      addBox(grilleBucket, 1.24, 0.34, 0.09, 0, 0.36, fZ);
      addBox(carbonBucket, 0.84, 0.08, 1.18, 0, p.hoodHeight + 0.02, fZ - 0.95, 0.06, 0, 0);
      for (const sx of [-0.17, 0.17]) {
        addBox(accentBucket, 0.11, 0.02, 1.38, sx, p.hoodHeight + 0.055, fZ - 0.95, 0.06, 0, 0);
      }
      for (const sx of [-1, 1]) {
        // Tri-Bar DRL Headlights
        addBox(headlightBucket, 0.30, 0.08, 0.14, sx * 0.66, 0.57, fZ - 0.08, 0.08, sx * 0.14, 0);
        // Iconic Tri-Bar Mustang Taillights (3 vertical bars per side)
        for (let b = 0; b < 3; b++) {
          addBox(taillightBucket, 0.06, 0.16, 0.07, sx * (0.50 + b * 0.11), 0.66, rZ);
        }
        // Quad Chrome Exhausts
        addCyl(chromeBucket, 0.054, 0.054, 0.15, sx * 0.60, 0.24, rZ - 0.03, Math.PI / 2, 0, 0);
        addCyl(chromeBucket, 0.054, 0.054, 0.15, sx * 0.44, 0.24, rZ - 0.03, Math.PI / 2, 0, 0);
      }
      // GT500 Track Pack Carbon Wing
      addBox(wingFlapBucket, 1.80, 0.042, 0.30, 0, 1.13, rZ + 0.16);
      for (const sx of [-0.48, 0.48]) {
        addBox(carbonBucket, 0.04, 0.24, 0.18, sx, 1.01, rZ + 0.18);
      }
      break;
    }

    case 'bugatti_chiron': {
      // Iconic Bugatti Horseshoe Front Grille!
      addBox(grilleBucket, 0.48, 0.34, 0.10, 0, 0.34, fZ + 0.02);
      addBox(chromeBucket, 0.52, 0.37, 0.05, 0, 0.34, fZ + 0.01);
      for (const sx of [-1, 1]) {
        // 4-Quad-LED Horizontal Slit Headlights
        addBox(headlightBucket, 0.34, 0.055, 0.12, sx * 0.66, 0.46, fZ - 0.10, 0.08, sx * 0.14, 0);
        addBox(grilleBucket, 0.36, 0.16, 0.08, sx * 0.66, 0.24, fZ - 0.05);
        // Signature Giant C-Line Side Curve
        addBox(chromeBucket, 0.045, 0.56, 1.05, sx * (p.width + 0.01), 0.68, -0.05, 0, 0, sx * 0.08);
      }
      // Central Dorsal Spine Fin
      addBox(carbonBucket, 0.03, 0.16, 1.15, 0, 0.96, -1.10);
      // Full-Width Razor-Thin Rear LED Lightbar
      addBox(taillightBucket, 1.66, 0.038, 0.06, 0, 0.58, rZ);
      // Quad Stacked Bugatti Exhausts
      for (const sx of [-0.36, 0.36]) {
        addBox(chromeBucket, 0.18, 0.12, 0.14, sx, 0.26, rZ - 0.02);
      }
      // Active Chiron Rear Wing
      addBox(wingFlapBucket, 1.78, 0.04, 0.30, 0, 1.02, rZ + 0.14);
      break;
    }

    case 'koenigsegg_jesko':
    default: {
      // Deep Sculpted Front Hood Vent + Massive Splitter
      addBox(grilleBucket, 1.46, 0.16, 0.10, 0, 0.22, fZ - 0.02);
      addBox(carbonBucket, 0.66, 0.04, 0.44, 0, p.hoodHeight - 0.06, fZ - 0.68, 0.22, 0, 0);
      for (const sx of [-1, 1]) {
        // Vertical Boomerang Jesko Headlights
        addBox(headlightBucket, 0.14, 0.07, 0.40, sx * 0.68, 0.46, fZ - 0.22, 0.28, sx * 0.14, 0);
        // Vertical-Blade Jesko Taillights
        addBox(taillightBucket, 0.08, 0.22, 0.07, sx * 0.72, 0.54, rZ);
        addBox(grilleBucket, 0.46, 0.20, 0.06, sx * 0.52, 0.44, rZ);
      }
      // Twin LMP-Style Dorsal Fins + Central Megaphone Exhaust
      for (const sx of [-0.26, 0.26]) {
        addBox(carbonBucket, 0.03, 0.28, 1.25, sx, 0.96, -1.25);
      }
      addCyl(chromeBucket, 0.10, 0.12, 0.18, 0, 0.36, rZ - 0.03, Math.PI / 2, 0, 0);
      // Top-Mounted Swan-Neck Active Jesko Wing
      addBox(wingFlapBucket, 1.92, 0.045, 0.38, 0, 1.18, rZ + 0.08);
      for (const sx of [-0.38, 0.38]) {
        addBox(carbonBucket, 0.04, 0.42, 0.22, sx, 0.98, rZ + 0.18, 0.24, 0, 0);
      }
      break;
    }
  }
}

export function getSupercarModelGeos(team: TeamConfig): SupercarModelGeos {
  const id: VehicleModelId = team.vehicleModelId || 'amg_gt';
  const cached = modelCache.get(id);
  if (cached) return cached;

  const p = getHullProfile(id);
  const paintBucket: THREE.BufferGeometry[] = [];
  const accentBucket: THREE.BufferGeometry[] = [];
  const carbonBucket: THREE.BufferGeometry[] = [];
  const chromeBucket: THREE.BufferGeometry[] = [];
  const glassBucket: THREE.BufferGeometry[] = [];
  const headlightBucket: THREE.BufferGeometry[] = [];
  const taillightBucket: THREE.BufferGeometry[] = [];
  const grilleBucket: THREE.BufferGeometry[] = [];
  const wingFlapBucket: THREE.BufferGeometry[] = [];
  const splitterBucket: THREE.BufferGeometry[] = [];

  buildLoftedCarHull(p, paintBucket, glassBucket, carbonBucket);
  addCockpitInterior(p, carbonBucket, accentBucket, chromeBucket);
  addSignatureModelDetails(
    id,
    p,
    paintBucket,
    accentBucket,
    carbonBucket,
    chromeBucket,
    headlightBucket,
    taillightBucket,
    grilleBucket,
    wingFlapBucket,
    splitterBucket
  );

  const geos: SupercarModelGeos = {
    paintGeo: mergeBucket(paintBucket),
    accentGeo: mergeBucket(accentBucket),
    carbonGeo: mergeBucket(carbonBucket),
    chromeGeo: mergeBucket(chromeBucket),
    glassGeo: mergeBucket(glassBucket),
    headlightGeo: mergeBucket(headlightBucket),
    taillightGeo: mergeBucket(taillightBucket),
    grilleGeo: mergeBucket(grilleBucket),
    wingFlapGeo: mergeBucket(wingFlapBucket),
    splitterGeo: mergeBucket(splitterBucket)
  };

  for (const b of [
    paintBucket, accentBucket, carbonBucket, chromeBucket,
    glassBucket, headlightBucket, taillightBucket, grilleBucket,
    wingFlapBucket, splitterBucket
  ]) {
    for (const g of b) g.dispose();
  }

  modelCache.set(id, geos);
  return geos;
}

const tireCache = new Map<string, THREE.BufferGeometry>();
const rimCache = new Map<string, THREE.BufferGeometry>();
const caliperCache = new Map<string, THREE.BufferGeometry>();

/**
 * Open-Wheel Supercar Sport Tire + Dark Inner Barrel (NO F1 aero cover)
 */
export function getSupercarTireGeo(radius: number, width: number): THREE.BufferGeometry {
  const key = `${radius.toFixed(3)}_${width.toFixed(3)}`;
  const existing = tireCache.get(key);
  if (existing) return existing;

  const halfW = width * 0.5;
  const rimR = radius * 0.63;
  const lathePts: THREE.Vector2[] = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 - 1;
    const absT = Math.abs(t);
    let r: number;
    let y: number;
    if (absT < 0.72) {
      const u = absT / 0.72;
      r = radius - u * u * 0.006;
      y = t * halfW;
    } else {
      const u = (absT - 0.72) / 0.28;
      const arc = Math.max(0, Math.cos(u * Math.PI * 0.5));
      r = rimR + (radius - 0.006 - rimR) * Math.pow(arc, 0.65);
      y = Math.sign(t) * (halfW * 0.72 + Math.sin(u * Math.PI * 0.5) * (halfW * 0.28));
    }
    lathePts.push(new THREE.Vector2(r, y));
  }
  const tireLathe = new THREE.LatheGeometry(lathePts, 48);
  tireLathe.rotateZ(Math.PI / 2);
  tireLathe.computeVertexNormals();

  // Inner dark barrel
  const barrel = new THREE.CylinderGeometry(rimR, rimR, width * 0.86, 32, 1, true);
  barrel.rotateZ(Math.PI / 2);

  const merged = mergeBucket([tireLathe, barrel]);
  tireLathe.dispose();
  barrel.dispose();
  tireCache.set(key, merged);
  return merged;
}

/**
 * 5-Spoke Forged Supercar Alloy Rim + Lip + Center Cap (strictly outward-facing)
 */
export function getSupercarRimGeo(radius: number, width: number, side: number): THREE.BufferGeometry {
  const key = `${radius.toFixed(3)}_${width.toFixed(3)}_${side}`;
  const existing = rimCache.get(key);
  if (existing) return existing;

  const parts: THREE.BufferGeometry[] = [];
  const rimR = radius * 0.63;
  const outerX = side * (width * 0.44);

  // Outer machined lip ring
  const lip = new THREE.TorusGeometry(rimR, 0.014, 10, 36);
  lip.rotateY(Math.PI / 2);
  lip.translate(outerX, 0, 0);
  parts.push(lip);

  // Center hubcap facing outward
  const hub = new THREE.CylinderGeometry(rimR * 0.22, rimR * 0.26, 0.036, 20);
  hub.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  hub.translate(outerX - side * 0.01, 0, 0);
  parts.push(hub);

  // 5 Sculpted Forged Spokes (clean radial alignment from center to rim lip)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spokeLen = rimR * 0.82;
    const spoke = new THREE.BoxGeometry(0.024, spokeLen, 0.042);
    spoke.rotateX(a);
    spoke.translate(outerX - side * 0.014, Math.cos(a) * (spokeLen * 0.52), Math.sin(a) * (spokeLen * 0.52));
    parts.push(spoke);
  }

  const merged = mergeBucket(parts);
  for (const p of parts) p.dispose();
  rimCache.set(key, merged);
  return merged;
}

/**
 * Painted Brembo / Carbon-Ceramic Brake Caliper (mounted non-spinning on wheel pivot)
 */
export function getBrakeCaliperGeo(radius: number, side: number): THREE.BufferGeometry {
  const key = `${radius.toFixed(3)}_${side}`;
  const existing = caliperCache.get(key);
  if (existing) return existing;

  const r = radius * 0.40;
  const g = new THREE.BoxGeometry(0.075, 0.15, 0.095);
  g.translate(-side * 0.03, r * 0.55, -r * 0.75);
  const norm = normGeo(g);
  g.dispose();
  caliperCache.set(key, norm);
  return norm;
}

let f1ExtraCarbonGeo: THREE.BufferGeometry | null = null;
/**
 * Extra F1 Aero Detail: Floor-Edge Venturi Strakes, Bargeboard Turning Vanes, Rear Diffuser Fences
 * Merged into 1 geometry so it adds at most 1 draw call (or 0 when merged with carbon)
 */
export function getF1ExtraAeroCarbonGeo(): THREE.BufferGeometry {
  if (f1ExtraCarbonGeo) return f1ExtraCarbonGeo;
  const bucket: THREE.BufferGeometry[] = [];

  for (const sx of [-1, 1]) {
    // Floor-edge aero strakes / vortex generators
    for (let i = 0; i < 4; i++) {
      addBox(bucket, 0.02, 0.065, 0.16, sx * 0.89, 0.085, 0.15 - i * 0.24, 0, sx * 0.22, 0);
    }
    // Bargeboard turning vanes ahead of sidepods
    addBox(bucket, 0.025, 0.24, 0.36, sx * 0.66, 0.22, 0.92, 0, sx * -0.18, 0);
    addBox(bucket, 0.025, 0.20, 0.28, sx * 0.75, 0.20, 0.78, 0, sx * -0.14, 0);
    // Front wheel aero brake-duct scoops
    addBox(bucket, 0.05, 0.18, 0.22, sx * 0.76, 0.32, 1.72);
  }
  // Rear Venturi Diffuser Vertical Strakes
  for (const fx of [-0.38, -0.19, 0.19, 0.38]) {
    addBox(bucket, 0.022, 0.19, 0.34, fx, 0.19, -2.26, -0.14, 0, 0);
  }

  f1ExtraCarbonGeo = mergeBucket(bucket);
  for (const g of bucket) g.dispose();
  return f1ExtraCarbonGeo;
}
