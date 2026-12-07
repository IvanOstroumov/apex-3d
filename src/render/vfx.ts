/**
 * APEX GP 3D — Next-Gen Multi-Emitter GPU Particle & Atmospheric VFX Engine
 * Features:
 * - Per-particle dynamic scale growth (`aScale`), ground-plane specular bounce & 3D curl turbulence
 * - 4 Procedural HD Particle Textures (Volumetric FBM Cloud, HDR Spark Core, Carbon/Grass Shard, Plasma Flame)
 * - HDR Titanium Skid-Block Sparks with blackbody thermal cooling & asphalt bouncing
 * - Volumetric Pirelli Tire Lockup/Drift Smoke, Off-Track Grass Blades, Dirt Clods & Desert Sand Plumes
 * - Car-to-Car & Barrier Carbon-Fiber Shards + Paint Splinters + Contact Spark Showers
 * - Glowing Carbon-Ceramic Brake Rotor Embers, High-G Wingtip Condensation Vortices & Wet Rooster-Tail Spray
 */
import * as THREE from 'three';
import type { CarState, SeasonType, TrackData, WeatherType } from '../core/types';
import type { CarCollisionEvent } from '../sim/physics';

function createSparkEmberTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,245,210,0.95)');
  g.addColorStop(0.55, 'rgba(255,180,60,0.45)');
  g.addColorStop(1, 'rgba(255,90,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createVolumetricCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Multi-lobe billowy volumetric puff
  const lobes = [
    [64, 64, 54, 0.52],
    [48, 54, 38, 0.36],
    [80, 58, 36, 0.34],
    [56, 78, 36, 0.32],
    [74, 74, 34, 0.30]
  ];
  for (const [cx, cy, rad, alpha] of lobes) {
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.48, `rgba(245,248,255,${alpha * 0.62})`);
    g.addColorStop(0.82, `rgba(225,232,245,${alpha * 0.18})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

function createDebrisShardTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  // Crisp angular carbon/grass/clod flake with soft anti-aliased edge
  ctx.save();
  ctx.translate(32, 32);
  ctx.beginPath();
  ctx.moveTo(-18, -10);
  ctx.lineTo(6, -20);
  ctx.lineTo(22, -4);
  ctx.lineTo(14, 18);
  ctx.lineTo(-12, 16);
  ctx.closePath();
  const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, 24);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.7, 'rgba(230,235,240,0.92)');
  g.addColorStop(1, 'rgba(180,190,200,0)');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

class ParticlePool {
  max: number;
  cursor = 0;
  activeCount = 0;
  dirty = false;
  positions: Float32Array;
  colors: Float32Array;
  scales: Float32Array;
  initScale: Float32Array;
  endScale: Float32Array;
  velX: Float32Array;
  velY: Float32Array;
  velZ: Float32Array;
  groundY: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  baseR: Float32Array;
  baseG: Float32Array;
  baseB: Float32Array;
  points: THREE.Points;

  constructor(
    maxCount: number,
    tex: THREE.CanvasTexture,
    {
      size = 1.0,
      blending = THREE.AdditiveBlending as THREE.Blending,
      depthWrite = false,
      hdr = false,
      opacity = 0.92
    }: {
      size?: number;
      blending?: THREE.Blending;
      depthWrite?: boolean;
      hdr?: boolean;
      opacity?: number;
    } = {}
  ) {
    this.max = maxCount;
    this.positions = new Float32Array(maxCount * 3);
    this.colors = new Float32Array(maxCount * 3);
    this.scales = new Float32Array(maxCount);
    this.initScale = new Float32Array(maxCount);
    this.endScale = new Float32Array(maxCount);
    this.velX = new Float32Array(maxCount);
    this.velY = new Float32Array(maxCount);
    this.velZ = new Float32Array(maxCount);
    this.groundY = new Float32Array(maxCount);
    this.life = new Float32Array(maxCount);
    this.maxLife = new Float32Array(maxCount);
    this.baseR = new Float32Array(maxCount);
    this.baseG = new Float32Array(maxCount);
    this.baseB = new Float32Array(maxCount);

    for (let i = 0; i < maxCount; i++) {
      this.positions[i * 3 + 1] = -9999;
      this.scales[i] = 1.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(this.scales, 1));

    const mat = new THREE.PointsMaterial({
      size,
      map: tex,
      vertexColors: true,
      transparent: true,
      opacity,
      blending,
      depthWrite,
      sizeAttenuation: true,
      toneMapped: !hdr
    });

    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('uniform float size;', 'uniform float size;\nattribute float aScale;')
        .replace('gl_PointSize = size;', 'gl_PointSize = size * aScale;');
    };

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    lifeSec: number,
    startScale = 1.0,
    finalScale = 1.0,
    floorY = -9999
  ) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    if (this.life[i] <= 0) this.activeCount++;
    this.dirty = true;
    this.points.visible = true;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    this.velX[i] = vx;
    this.velY[i] = vy;
    this.velZ[i] = vz;
    this.groundY[i] = floorY;
    this.life[i] = lifeSec;
    this.maxLife[i] = lifeSec;
    this.initScale[i] = startScale;
    this.endScale[i] = finalScale;
    this.scales[i] = startScale;
    this.baseR[i] = r;
    this.baseG[i] = g;
    this.baseB[i] = b;
    this.colors[i * 3] = r;
    this.colors[i * 3 + 1] = g;
    this.colors[i * 3 + 2] = b;
  }

  update(
    dt: number,
    gravity = -12,
    drag = 1.5,
    opts: { bounceRestitution?: number; turbulence?: number; thermalCool?: boolean } = {}
  ) {
    if (this.activeCount <= 0 && !this.dirty) {
      this.points.visible = false;
      return;
    }

    const pos = this.positions;
    const col = this.colors;
    const scl = this.scales;
    const damp = Math.max(0, 1 - drag * dt);
    const bounce = opts.bounceRestitution ?? 0;
    const turb = opts.turbulence ?? 0;
    const thermal = opts.thermalCool ?? false;
    let alive = 0;

    for (let i = 0; i < this.max; i++) {
      const l = this.life[i];
      if (l <= 0) continue;
      const nl = l - dt;
      this.life[i] = nl;
      if (nl <= 0) {
        pos[i * 3 + 1] = -9999;
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0;
        scl[i] = 0;
        continue;
      }
      alive++;

      const ageFrac = 1 - nl / this.maxLife[i];
      scl[i] = this.initScale[i] + (this.endScale[i] - this.initScale[i]) * ageFrac;

      this.velX[i] *= damp;
      this.velY[i] = this.velY[i] * damp + gravity * dt;
      this.velZ[i] *= damp;

      if (turb > 0) {
        const phase = i * 1.37 + nl * 7.5;
        this.velX[i] += Math.sin(phase) * turb * dt;
        this.velZ[i] += Math.cos(phase * 0.83) * turb * dt;
      }

      let nx = pos[i * 3] + this.velX[i] * dt;
      let ny = pos[i * 3 + 1] + this.velY[i] * dt;
      let nz = pos[i * 3 + 2] + this.velZ[i] * dt;

      // Specular asphalt ground bounce for sparks, grass clods, and carbon shards!
      const gy = this.groundY[i];
      if (bounce > 0 && ny < gy + 0.03 && this.velY[i] < 0) {
        ny = gy + 0.03;
        this.velY[i] = -this.velY[i] * bounce;
        this.velX[i] *= 0.82;
        this.velZ[i] *= 0.82;
      }

      pos[i * 3] = nx;
      pos[i * 3 + 1] = ny;
      pos[i * 3 + 2] = nz;

      const fade = Math.sin((1 - ageFrac) * Math.PI * 0.5);
      if (thermal) {
        // Blackbody cooling: white-gold -> hot orange -> deep red ember
        col[i * 3] = this.baseR[i] * fade;
        col[i * 3 + 1] = this.baseG[i] * fade * Math.max(0.2, 1 - ageFrac * 0.72);
        col[i * 3 + 2] = this.baseB[i] * fade * Math.max(0.05, 1 - ageFrac * 1.35);
      } else {
        col[i * 3] = this.baseR[i] * fade;
        col[i * 3 + 1] = this.baseG[i] * fade;
        col[i * 3 + 2] = this.baseB[i] * fade;
      }
    }

    this.activeCount = alive;
    this.dirty = alive > 0;
    this.points.visible = alive > 0;
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    this.points.geometry.attributes.aScale.needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
  }
}

export class VFXManager {
  private group = new THREE.Group();
  private sparkTex: THREE.CanvasTexture;
  private cloudTex: THREE.CanvasTexture;
  private shardTex: THREE.CanvasTexture;

  private sparks: ParticlePool;
  private smoke: ParticlePool;
  private debris: ParticlePool;
  private flames: ParticlePool;
  private vortex: ParticlePool;
  private rainPoints: THREE.Points | null = null;
  private rainPositions: Float32Array | null = null;
  private seasonPoints: THREE.Points | null = null;
  private seasonPositions: Float32Array | null = null;
  private seasonMode: SeasonType = 'autumn';
  private seasonClock = 0;
  private ambientParticlesEnabled = true;

  private _backDir = new THREE.Vector3();
  private _wheelPos = new THREE.Vector3();
  private _tmpColor = new THREE.Color();

  constructor(scene: THREE.Scene, weather: WeatherType, season: SeasonType = 'autumn', ambientParticlesEnabled = true) {
    this.sparkTex = createSparkEmberTexture();
    this.cloudTex = createVolumetricCloudTexture();
    this.shardTex = createDebrisShardTexture();
    this.seasonMode = season;
    this.ambientParticlesEnabled = ambientParticlesEnabled;

    this.sparks = new ParticlePool(1100, this.sparkTex, {
      size: 0.48,
      blending: THREE.AdditiveBlending,
      hdr: true,
      opacity: 0.96
    });
    this.smoke = new ParticlePool(950, this.cloudTex, {
      size: 1.85,
      blending: THREE.NormalBlending,
      opacity: 0.68
    });
    this.debris = new ParticlePool(750, this.shardTex, {
      size: 0.34,
      blending: THREE.NormalBlending,
      opacity: 0.94
    });
    this.flames = new ParticlePool(420, this.sparkTex, {
      size: 0.46,
      blending: THREE.AdditiveBlending,
      hdr: true,
      opacity: 0.95
    });
    this.vortex = new ParticlePool(480, this.cloudTex, {
      size: 0.55,
      blending: THREE.AdditiveBlending,
      opacity: 0.38
    });

    this.group.add(
      this.sparks.points,
      this.smoke.points,
      this.debris.points,
      this.flames.points,
      this.vortex.points
    );

    if (weather === 'rain') {
      const rainCount = ambientParticlesEnabled ? 1200 : 420;
      this.rainPositions = new Float32Array(rainCount * 3);
      for (let i = 0; i < rainCount; i++) {
        this.rainPositions[i * 3] = (Math.random() - 0.5) * 90;
        this.rainPositions[i * 3 + 1] = Math.random() * 40;
        this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      }
      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
      const rMat = new THREE.PointsMaterial({
        color: '#c4def8',
        size: 0.24,
        transparent: true,
        opacity: 0.58,
        depthWrite: false
      });
      this.rainPoints = new THREE.Points(rGeo, rMat);
      this.rainPoints.frustumCulled = false;
      this.group.add(this.rainPoints);
    }

    this._initSeasonParticles(season);
    scene.add(this.group);
  }

  private _initSeasonParticles(season: SeasonType) {
    if (this.seasonPoints) {
      this.group.remove(this.seasonPoints);
      this.seasonPoints.geometry.dispose();
      (this.seasonPoints.material as THREE.Material).dispose();
      this.seasonPoints = null;
      this.seasonPositions = null;
    }
    this.seasonMode = season;
    if (season === 'summer' || !this.ambientParticlesEnabled) return;

    const count = season === 'winter' ? 750 : 280;
    this.seasonPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.seasonPositions[i * 3] = (Math.random() - 0.5) * 95;
      this.seasonPositions[i * 3 + 1] = Math.random() * 34;
      this.seasonPositions[i * 3 + 2] = (Math.random() - 0.5) * 95;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.seasonPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: season === 'winter' ? '#f2f7ff' : season === 'autumn' ? '#e87a24' : '#ffd9ea',
      size: season === 'winter' ? 0.32 : 0.42,
      map: season === 'winter' ? this.cloudTex : this.shardTex,
      transparent: true,
      opacity: season === 'winter' ? 0.78 : 0.72,
      depthWrite: false
    });
    this.seasonPoints = new THREE.Points(geo, mat);
    this.seasonPoints.frustumCulled = false;
    this.group.add(this.seasonPoints);
  }

  setSeason(season: SeasonType) {
    if (this.seasonMode === season) return;
    this._initSeasonParticles(season);
  }

  emitBonusBoardShatter(pos: THREE.Vector3, colorHex = '#ff1464') {
    const c = this._tmpColor.set(colorHex);
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 14;
      this.debris.spawn(
        pos.x + (Math.random() - 0.5) * 1.4,
        pos.y + 0.9 + Math.random() * 1.0,
        pos.z + (Math.random() - 0.5) * 1.4,
        Math.cos(a) * spd,
        3.5 + Math.random() * 7.5,
        Math.sin(a) * spd,
        c.r, c.g, c.b,
        0.85 + Math.random() * 0.55,
        1.1, 0.5, pos.y
      );
    }
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 6 + Math.random() * 14;
      this.sparks.spawn(
        pos.x, pos.y + 1.2, pos.z,
        Math.cos(a) * spd, 4 + Math.random() * 8, Math.sin(a) * spd,
        c.r * 2.5, c.g * 2.5, c.b * 2.5,
        0.55 + Math.random() * 0.35, 1.2, 0.25, pos.y
      );
    }
  }

  emitFireworksBurst(pos: THREE.Vector3, colorHex = '#ff1464') {
    const c = this._tmpColor.set(colorHex);
    for (let i = 0; i < 42; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = 12 + Math.random() * 16;
      this.sparks.spawn(
        pos.x, pos.y, pos.z,
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd + 4,
        Math.sin(phi) * Math.sin(theta) * spd,
        c.r * 3.0, c.g * 3.0, c.b * 3.0,
        0.95 + Math.random() * 0.6, 1.4, 0.2, -999
      );
    }
  }

  emitSparks(pos: THREE.Vector3, backDir: THREE.Vector3, count = 6, speed = 18) {
    for (let i = 0; i < count; i++) {
      const hot = Math.random();
      this.sparks.spawn(
        pos.x + (Math.random() - 0.5) * 0.52,
        pos.y + 0.08 + Math.random() * 0.08,
        pos.z + (Math.random() - 0.5) * 0.52,
        backDir.x * (speed * (0.65 + Math.random() * 0.55)) + (Math.random() - 0.5) * 5.2,
        1.8 + Math.random() * 5.4,
        backDir.z * (speed * (0.65 + Math.random() * 0.55)) + (Math.random() - 0.5) * 5.2,
        2.8 + hot * 0.8,
        1.55 + hot * 0.9,
        0.38 + hot * 0.6,
        0.26 + Math.random() * 0.34,
        0.8 + Math.random() * 0.5,
        0.25,
        pos.y
      );
    }
  }

  emitCollisionBurst(pos: THREE.Vector3, intensity = 1) {
    const sparkCount = Math.floor(20 + intensity * 32);
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (5 + Math.random() * 16) * intensity;
      this.sparks.spawn(
        pos.x + (Math.random() - 0.5) * 0.3,
        pos.y + 0.25,
        pos.z + (Math.random() - 0.5) * 0.3,
        Math.cos(a) * spd,
        2.5 + Math.random() * 8.5,
        Math.sin(a) * spd,
        3.1,
        1.7 + Math.random() * 0.7,
        0.45,
        0.32 + Math.random() * 0.38,
        1.1,
        0.2,
        pos.y - 0.2
      );
    }

    const shardCount = Math.floor(10 + intensity * 18);
    for (let i = 0; i < shardCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (3 + Math.random() * 11) * intensity;
      const shade = 0.14 + Math.random() * 0.16;
      this.debris.spawn(
        pos.x + (Math.random() - 0.5) * 0.4,
        pos.y + 0.32,
        pos.z + (Math.random() - 0.5) * 0.4,
        Math.cos(a) * spd,
        3.2 + Math.random() * 6.5,
        Math.sin(a) * spd,
        shade,
        shade,
        shade + 0.03,
        0.55 + Math.random() * 0.45,
        0.75 + Math.random() * 0.65,
        0.45,
        pos.y - 0.25
      );
    }

    for (let i = 0; i < 5; i++) {
      this.smoke.spawn(
        pos.x + (Math.random() - 0.5) * 0.5,
        pos.y + 0.3,
        pos.z + (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 3.5,
        1.2 + Math.random() * 1.8,
        (Math.random() - 0.5) * 3.5,
        0.78,
        0.80,
        0.84,
        0.45 + Math.random() * 0.35,
        0.65,
        2.35
      );
    }
  }

  emitCarCollisionVFX(ev: CarCollisionEvent) {
    this.emitCollisionBurst(ev.pos, ev.intensity);
    if (ev.type === 'rear_end' || ev.intensity > 0.35) {
      const c = this._tmpColor.set(ev.primaryColor || '#e10600');
      const count = Math.floor(8 + ev.intensity * 14);
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 4 + Math.random() * 10;
        const isPainted = i % 2 === 0;
        this.debris.spawn(
          ev.pos.x + (Math.random() - 0.5) * 0.35,
          ev.pos.y + 0.15,
          ev.pos.z + (Math.random() - 0.5) * 0.35,
          Math.cos(a) * spd + ev.normal.x * 4,
          3.5 + Math.random() * 6.0,
          Math.sin(a) * spd + ev.normal.z * 4,
          isPainted ? c.r : 0.16,
          isPainted ? c.g : 0.17,
          isPainted ? c.b : 0.19,
          0.62 + Math.random() * 0.45,
          0.9 + Math.random() * 0.5,
          0.5,
          ev.pos.y - 0.32
        );
      }
    }
  }

  emitTireSmoke(
    pos: THREE.Vector3,
    backDir: THREE.Vector3,
    isOffTrack = false,
    theme = 'monza',
    isRainSpray = false,
    intensity = 1.0,
    surfaceType?: string
  ) {
    let r = 0.90, g = 0.92, b = 0.95;
    if (isRainSpray) {
      r = 0.76; g = 0.84; b = 0.93;
    } else if (surfaceType === 'snow' || surfaceType === 'ice') {
      r = 0.94; g = 0.97; b = 1.0;
    } else if (surfaceType === 'dirt' || isOffTrack) {
      if (theme === 'desert') { r = 0.88; g = 0.67; b = 0.42; }
      else if (theme === 'alpine') { r = 0.52; g = 0.46; b = 0.38; }
      else { r = 0.62; g = 0.52; b = 0.38; }
    }
    const startScl = isRainSpray ? 0.55 : 0.52 + intensity * 0.30;
    const endScl = isRainSpray ? 2.45 : isOffTrack ? 2.75 : 2.50 + intensity * 1.05;
    this.smoke.spawn(
      pos.x + (Math.random() - 0.5) * 0.34,
      pos.y + 0.18,
      pos.z + (Math.random() - 0.5) * 0.34,
      backDir.x * (2.5 + Math.random() * 3.0) + (Math.random() - 0.5) * 2.4,
      (isRainSpray ? 2.2 : 1.15) + Math.random() * 1.6,
      backDir.z * (2.5 + Math.random() * 3.0) + (Math.random() - 0.5) * 2.4,
      r, g, b,
      isRainSpray ? 0.34 + Math.random() * 0.25 : 0.58 + Math.random() * 0.42,
      startScl,
      endScl
    );
  }

  emitOffTrackClods(pos: THREE.Vector3, backDir: THREE.Vector3, theme: string, carSpeed: number, surfaceType?: string) {
    const count = carSpeed > 45 ? 3 : 2;
    const kickSpd = Math.min(18, carSpeed * 0.28);
    for (let i = 0; i < count; i++) {
      let r: number, g: number, b: number;
      if (surfaceType === 'snow' || surfaceType === 'ice') {
        r = 0.92; g = 0.96; b = 1.0;
      } else if (surfaceType === 'dirt') {
        r = 0.48 + Math.random() * 0.12;
        g = 0.36 + Math.random() * 0.10;
        b = 0.23 + Math.random() * 0.08;
      } else {
        const isGrass = theme !== 'desert' && theme !== 'city' && Math.random() < 0.58;
        if (isGrass) {
          r = 0.22 + Math.random() * 0.12;
          g = 0.46 + Math.random() * 0.18;
          b = 0.14 + Math.random() * 0.08;
        } else if (theme === 'desert') {
          r = 0.82 + Math.random() * 0.10;
          g = 0.60 + Math.random() * 0.10;
          b = 0.34 + Math.random() * 0.08;
        } else {
          r = 0.34 + Math.random() * 0.10;
          g = 0.27 + Math.random() * 0.08;
          b = 0.19 + Math.random() * 0.06;
        }
      }

      this.debris.spawn(
        pos.x + (Math.random() - 0.5) * 0.32,
        pos.y + 0.12,
        pos.z + (Math.random() - 0.5) * 0.32,
        backDir.x * kickSpd + (Math.random() - 0.5) * 3.8,
        2.4 + Math.random() * 4.8,
        backDir.z * kickSpd + (Math.random() - 0.5) * 3.8,
        r, g, b,
        0.38 + Math.random() * 0.32,
        0.65 + Math.random() * 0.55,
        0.35,
        pos.y
      );
    }
  }

  updateForCars(
    cars: CarState[],
    track: TrackData | null,
    weather: WeatherType,
    focusPos: THREE.Vector3,
    dt: number
  ) {
    const backDir = this._backDir;
    const wheelPos = this._wheelPos;
    const theme = track?.config.theme ?? (this.seasonMode === 'winter' ? 'alpine' : 'monza');

    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      if (!car.isPlayer) {
        const ddx = car.pos.x - focusPos.x;
        const ddz = car.pos.z - focusPos.z;
        if (ddx * ddx + ddz * ddz > 14400) continue;
      }
      const sinY = Math.sin(car.yaw);
      const cosY = Math.cos(car.yaw);
      const rightX = -cosY;
      const rightZ = sinY;
      backDir.set(-sinY, 0, -cosY);
      const absSpd = Math.abs(car.speed);

      // 1. Underfloor sparks on F1 cars or hard landings
      if (car.speed > 62 && !car.offTrack && !car.airborne && (!car.team.vehicleModelId || car.team.vehicleModelId === 'f1_gp')) {
        const lowFloor = car.rideHeightR < 17.5 ? 0.35 : 0;
        const sparkChance = car.onCurb ? 0.92 : (car.speed > 76 ? 0.52 + lowFloor : 0.22);
        if (Math.random() < sparkChance) {
          wheelPos.set(car.pos.x - sinY * 0.85, car.pos.y, car.pos.z - cosY * 0.85);
          this.emitSparks(wheelPos, backDir, car.onCurb ? 6 : 3, car.speed * 0.25);
        }
      }

      // 2. Curb strike dust puffs
      if (car.onCurb && absSpd > 32 && Math.random() < 0.45) {
        const curbSide = car._tInfo.lateral >= 0 ? 0.95 : -0.95;
        wheelPos.set(car.pos.x + rightX * curbSide, car.pos.y, car.pos.z + rightZ * curbSide);
        this.emitTireSmoke(wheelPos, backDir, false, theme, false, 0.55);
      }

      // 3. Wall impact sparks & shards
      if (car.wallImpact > 0.14) {
        this.emitCollisionBurst(car.pos, car.wallImpact);
      }

      // 4. Front lockup smoke
      if (car.frontLockup > 0.18 && absSpd > 12 && !car.offTrack && !car.airborne) {
        for (const side of [-0.94, 0.94]) {
          const wx = car.pos.x + sinY * 1.72 + rightX * side;
          const wz = car.pos.z + cosY * 1.72 + rightZ * side;
          track?.addSkidmark(wx, car.pos.y, wz, car.yaw, car.frontLockup);
          if (Math.random() < 0.82) {
            wheelPos.set(wx, car.pos.y, wz);
            this.emitTireSmoke(wheelPos, backDir, false, theme, false, car.frontLockup, car.surfaceType);
          }
        }
      }

      // Glowing brake dust under heavy braking
      if (car.brakeInput > 0.65 && car.brakeTemp > 620 && absSpd > 28 && !car.airborne && Math.random() < 0.65) {
        for (const side of [-0.92, 0.92]) {
          const wx = car.pos.x + sinY * 1.68 + rightX * side;
          const wz = car.pos.z + cosY * 1.68 + rightZ * side;
          this.sparks.spawn(
            wx, car.pos.y + 0.28, wz,
            backDir.x * (absSpd * 0.18) + (Math.random() - 0.5) * 2.2,
            0.6 + Math.random() * 1.8,
            backDir.z * (absSpd * 0.18) + (Math.random() - 0.5) * 2.2,
            2.4, 0.72, 0.12,
            0.16 + Math.random() * 0.16,
            0.55, 0.15, car.pos.y
          );
        }
      }

      // 5. Dense Drift Smoke, Handbrake Burnout, Off-Road Dirt/Snow Plumes!
      const isDrifting = Boolean(car.isDrifting) || (Math.abs(car.lateralSpeed) > 2.8 && absSpd > 12) || ((car.handbrakeInput ?? 0) > 0.25 && absSpd > 8);
      const isLooseSurface = car.surfaceType === 'dirt' || car.surfaceType === 'grass' || car.surfaceType === 'snow';
      if (!car.airborne && ((car.slipRatio > 0.34 && absSpd > 8) || isDrifting || ((car.offTrack || isLooseSurface) && absSpd > 10))) {
        const driftBoost = isDrifting ? 1.25 : 0.75;
        for (const side of [-0.96, 0.96]) {
          const wx = car.pos.x - sinY * 1.68 + rightX * side;
          const wz = car.pos.z - cosY * 1.68 + rightZ * side;
          if (!car.offTrack && (car.slipRatio > 0.40 || isDrifting)) {
            track?.addSkidmark(wx, car.pos.y, wz, car.yaw, Math.max(car.slipRatio, 0.6));
          }
          wheelPos.set(wx, car.pos.y, wz);
          if (Math.random() < (isDrifting ? 0.92 : 0.75)) {
            this.emitTireSmoke(wheelPos, backDir, car.offTrack || isLooseSurface, theme, false, Math.max(car.slipRatio, driftBoost), car.surfaceType);
          }
          if ((car.offTrack || isLooseSurface) && Math.random() < 0.72) {
            this.emitOffTrackClods(wheelPos, backDir, theme, absSpd, car.surfaceType);
          }
        }
        if ((car.offTrack || isLooseSurface) && absSpd > 18 && Math.random() < 0.50) {
          for (const side of [-0.94, 0.94]) {
            wheelPos.set(car.pos.x + sinY * 1.68 + rightX * side, car.pos.y, car.pos.z + cosY * 1.68 + rightZ * side);
            this.emitOffTrackClods(wheelPos, backDir, theme, absSpd * 0.8, car.surfaceType);
          }
        }
      }

      // 6. Wingtip Vortices (F1 / hypercars at high speed)
      if (!car.offTrack && !car.airborne && absSpd > 68 && !car.drsActive && Math.random() < 0.52) {
        for (const tipSide of [-0.52, 0.52]) {
          this.vortex.spawn(
            car.pos.x - sinY * 2.38 + rightX * tipSide,
            car.pos.y + 0.88,
            car.pos.z - cosY * 2.38 + rightZ * tipSide,
            backDir.x * (absSpd * 0.15),
            0.15 + (Math.random() - 0.5) * 0.3,
            backDir.z * (absSpd * 0.15),
            0.85, 0.92, 1.0,
            0.14 + Math.random() * 0.08,
            0.38, 1.15
          );
        }
      }

      // 7. Rain Spray
      if (weather === 'rain' && car.speed > 22 && !car.inTunnel && !car.airborne) {
        if (Math.random() < 0.82) {
          for (const side of [-0.92, 0.92]) {
            wheelPos.set(car.pos.x - sinY * 2.1 + rightX * side, car.pos.y + 0.18, car.pos.z - cosY * 2.1 + rightZ * side);
            this.emitTireSmoke(wheelPos, backDir, false, theme, true, 1.1);
          }
        }
      }

      // 8. HDR Exhaust Backfire Flames on shift / lift-off overrun / boost!
      const maxR = car.team.physics.maxRpm ?? 9000;
      const isOverrunPop = car.rpm > maxR * 0.74 && car.throttleInput < 0.25 && Math.random() < 0.45;
      const isBoostFlame = car.ersActive && Math.random() < 0.55;
      if (car.justShifted || car.justDownshifted || car.shiftFlameTimer > 0 || isOverrunPop || isBoostFlame) {
        const burstCount = car.justShifted || car.justDownshifted ? 10 : 4;
        const exhX = car.pos.x - sinY * 2.28;
        const exhY = car.pos.y + 0.37;
        const exhZ = car.pos.z - cosY * 2.28;
        for (let k = 0; k < burstCount; k++) {
          const offLat = k % 2 === 0 ? -0.32 : 0.32;
          const jetSpd = Math.abs(car.speed) * 0.35 + 11 + Math.random() * 9;
          const isCore = k % 2 === 0;
          this.flames.spawn(
            exhX + rightX * offLat + (Math.random() - 0.5) * 0.03,
            exhY + (Math.random() - 0.5) * 0.03,
            exhZ + rightZ * offLat + (Math.random() - 0.5) * 0.03,
            -sinY * jetSpd + (Math.random() - 0.5) * 1.4,
            (Math.random() - 0.3) * 0.9,
            -cosY * jetSpd + (Math.random() - 0.5) * 1.4,
            isCore ? 2.9 : 2.6,
            isCore ? 1.55 : 0.55,
            isCore ? 3.2 : 1.15,
            0.07 + Math.random() * 0.08,
            0.95,
            0.25
          );
        }
      }
    }

    // Update falling rain volume
    if (this.rainPoints && this.rainPositions) {
      const rp = this.rainPositions;
      for (let i = 0; i < rp.length; i += 3) {
        rp[i + 1] -= 44 * dt;
        if (rp[i + 1] < focusPos.y - 2) {
          rp[i] = focusPos.x + (Math.random() - 0.5) * 90;
          rp[i + 1] = focusPos.y + 22 + Math.random() * 22;
          rp[i + 2] = focusPos.z + (Math.random() - 0.5) * 90;
        }
      }
      this.rainPoints.geometry.attributes.position.needsUpdate = true;
    }

    // Update seasonal ambient particles (Winter Snow / Autumn Leaves / Spring Petals)
    if (this.seasonPoints && this.seasonPositions) {
      this.seasonClock += dt;
      const sp = this.seasonPositions;
      const fallSpd = this.seasonMode === 'winter' ? 5.5 : 2.6;
      const driftAmp = this.seasonMode === 'winter' ? 2.4 : 4.2;
      for (let i = 0; i < sp.length; i += 3) {
        sp[i] += Math.sin(this.seasonClock * 1.4 + i) * driftAmp * dt;
        sp[i + 1] -= fallSpd * dt;
        sp[i + 2] += Math.cos(this.seasonClock * 1.1 + i) * driftAmp * 0.7 * dt;
        if (sp[i + 1] < focusPos.y - 2 || Math.abs(sp[i] - focusPos.x) > 55 || Math.abs(sp[i + 2] - focusPos.z) > 55) {
          sp[i] = focusPos.x + (Math.random() - 0.5) * 95;
          sp[i + 1] = focusPos.y + 14 + Math.random() * 22;
          sp[i + 2] = focusPos.z + (Math.random() - 0.5) * 95;
        }
      }
      this.seasonPoints.geometry.attributes.position.needsUpdate = true;
    }

    this.sparks.update(dt, -17.5, 1.35, { bounceRestitution: 0.48, thermalCool: true });
    this.smoke.update(dt, 1.35, 2.0, { turbulence: 3.4 });
    this.debris.update(dt, -16.0, 1.1, { bounceRestitution: 0.38 });
    this.flames.update(dt, 0.9, 3.8);
    this.vortex.update(dt, 0.4, 2.8, { turbulence: 1.5 });
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.group);
    this.sparks.dispose();
    this.smoke.dispose();
    this.debris.dispose();
    this.flames.dispose();
    this.vortex.dispose();
    this.sparkTex.dispose();
    this.cloudTex.dispose();
    this.shardTex.dispose();
    if (this.rainPoints) {
      this.rainPoints.geometry.dispose();
      (this.rainPoints.material as THREE.Material).dispose();
    }
    if (this.seasonPoints) {
      this.seasonPoints.geometry.dispose();
      (this.seasonPoints.material as THREE.Material).dispose();
    }
  }
}
