/**
 * APEX HORIZON v2.3 — FH6 / GT7 Sunset Festival Overlook Pavilion Showroom
 * - Real 2K Poly Haven Photographed Linear HDR Sky Dome (volumetric sunset clouds, dynamic by season)
 * - Real-Time Planar Mirror Reflector Floor beneath a Rain-Slicked Photogrammetry Slate-Asphalt Overlay
 *   (reflects the hero car, Laserlights, LED turntable halo & golden sunset sky LIVE!)
 * - Sculpted Brushed-Titanium & Satin-Carbon Turntable with HDR-blooming recessed LED ring
 * - Distant Multi-Branch 3D Golden Autumn Trees & sleek architectural glass terrace curb
 * - Hardware-Aware Rendering: Full Planar Mirror + HDRI IBL + 2048px Shadows on GPU, 1-pass fast fallback on CPU
 */
import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityPreset, SeasonType, TeamConfig } from '../core/types';
import { buildF1Car, type BuildCarOptions, type F1CarVisual } from './carBuilder';
import { getCarbonTexture, getDeciduousLeafAlphaTexture } from './textures';
import { buildBranchedTrunkGeo, buildDeciduousCardCanopyGeo } from './trackBuilder';
import { disposeObject3D } from '../core/disposer';
import { fh6Assets } from './assetRegistry';

export type ShowroomCamPreset = 'home' | 'garage' | 'paint' | 'wheels' | 'upgrade' | 'forzavista';

const CAM_PRESETS: Record<ShowroomCamPreset, { angle: number; pitch: number; dist: number; lookY: number; lookX: number; fov: number }> = {
  home:       { angle: 0.58, pitch: 0.115, dist: 5.55, lookY: 0.62, lookX: 0.08, fov: 39 },
  garage:     { angle: 0.52, pitch: 0.13, dist: 5.70, lookY: 0.58, lookX: 0.85, fov: 40 },
  paint:      { angle: 0.88, pitch: 0.19, dist: 4.95, lookY: 0.62, lookX: 0.10, fov: 39 },
  wheels:     { angle: 1.38, pitch: 0.07, dist: 3.80, lookY: 0.40, lookX: 0.40, fov: 37 },
  upgrade:    { angle: 2.52, pitch: 0.16, dist: 5.05, lookY: 0.62, lookX: -0.62, fov: 39 },
  forzavista: { angle: 0.44, pitch: 0.12, dist: 4.75, lookY: 0.62, lookX: 0.00, fov: 42 }
};

function mergeSimpleBoxes(specs: Array<{ size: [number, number, number]; pos: [number, number, number]; rotZ?: number }>): THREE.BufferGeometry {
  const geos: THREE.BufferGeometry[] = [];
  for (const s of specs) {
    const g = new THREE.BoxGeometry(s.size[0], s.size[1], s.size[2]);
    if (s.rotZ) g.rotateZ(s.rotZ);
    g.translate(s.pos[0], s.pos[1], s.pos[2]);
    geos.push(g);
  }
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged || new THREE.BoxGeometry(0.1, 0.1, 0.1);
}

export class ShowroomStage {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private isSoftwareRenderer: boolean;

  public group = new THREE.Group();
  public sunDir = new THREE.Vector3(-0.62, 0.20, -0.75).normalize();
  private turntable = new THREE.Group();
  private currentCarVis: F1CarVisual | null = null;
  private ledRingMat!: THREE.MeshBasicMaterial;
  private sunKey!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private reflectorMesh: Reflector | null = null;
  private floorMesh!: THREE.Mesh;
  private floorMat!: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  private platformMesh!: THREE.Mesh;
  private platformMat!: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  private trimRingMat!: THREE.MeshStandardMaterial | THREE.MeshPhongMaterial;
  private ridgeMat!: THREE.MeshLambertMaterial;
  private treeCanopyMat: THREE.MeshLambertMaterial | null = null;
  private skyMesh: THREE.Mesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private festivalWheelGroup: THREE.Group | null = null;
  private sceneryBuilt = false;
  private activeQuality: QualityPreset = 'high';
  private activeEnvMap: THREE.Texture | null = null;

  private orbitAngle = 0.58;
  private orbitPitch = 0.115;
  private orbitDist = 5.55;
  private targetAngle = 0.58;
  private targetPitch = 0.115;
  private targetDist = 5.55;
  private targetLookX = 0.08;
  private targetLookY = 0.62;
  private curLookX = 0.08;
  private curLookY = 0.62;
  private targetFov = 39;
  private activePreset: ShowroomCamPreset = 'home';

  private isDragging = false;
  private userOrbited = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private drsShowcaseTimer = 0;
  private camTargetPos = new THREE.Vector3();

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    isSoftwareRenderer = false
  ) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.isSoftwareRenderer = isSoftwareRenderer;

    this.turntable.name = 'showroom_turntable';
    this.group.add(this.turntable);
    this._buildStage();
    this._bindPointer();
    scene.add(this.group);
  }

  private reflectionQuality: 'off' | 'low' | 'high' | 'ultra' = 'ultra';
  private shadowSizeOverride: 'off' | '1024' | '2048' | '4096' | null = null;
  private stageScreenTex: THREE.CanvasTexture | null = null;
  private stageAnimClock = 0;

  setReflectorEnabled(enabled: boolean): void {
    const reflAllowed = this.reflectionQuality !== 'off' && this.reflectionQuality !== 'low';
    const showRefl = enabled && reflAllowed && !this.isSoftwareRenderer && (this.activeQuality === 'high' || this.activeQuality === 'ultra');
    if (this.reflectorMesh) {
      this.reflectorMesh.visible = showRefl;
    }
    if (this.floorMat) {
      this.floorMat.transparent = showRefl;
      this.floorMat.opacity = showRefl ? 0.78 : 1.0;
      this.floorMat.needsUpdate = true;
    }
  }

  applyQuality(
    quality: QualityPreset,
    shadowOverride?: 'off' | '1024' | '2048' | '4096',
    reflectionOverride?: 'off' | 'low' | 'high' | 'ultra'
  ): void {
    this.activeQuality = quality;
    if (shadowOverride !== undefined) this.shadowSizeOverride = shadowOverride;
    if (reflectionOverride !== undefined) this.reflectionQuality = reflectionOverride;
    const allowShadows = quality !== 'low' && !this.isSoftwareRenderer && this.shadowSizeOverride !== 'off';
    if (this.sunKey) {
      this.sunKey.castShadow = allowShadows;
      const sz = this.shadowSizeOverride && this.shadowSizeOverride !== 'off'
        ? Number(this.shadowSizeOverride)
        : quality === 'ultra' ? 2048 : 1024;
      if (this.sunKey.shadow.mapSize.x !== sz) {
        this.sunKey.shadow.mapSize.set(sz, sz);
        this.sunKey.shadow.map?.dispose();
        this.sunKey.shadow.map = null;
      }
    }
    if (this.floorMesh) this.floorMesh.receiveShadow = allowShadows;
    if (this.platformMesh) this.platformMesh.receiveShadow = allowShadows;
    this.setReflectorEnabled(quality === 'high' || quality === 'ultra');
  }

  public triggerForzavistaFlash(): void {
    this.drsShowcaseTimer = 2.4;
  }

  /**
   * Call once after fh6Assets.preloadAll() finishes to build the full Forza Horizon Apex Festival Pavilion:
   * - Curved Titanium & Glowing LED Architectural Pavilion Canopy Arches
   * - 2 Real 3D GLB VIP Paddock Showcase Supercars flanking the terrace
   * - Illuminated Horizon Festival Main Stage + Equalizer LED Wall + Fluttering Flags
   * - Scanned PBR asphalt terrace textures & multi-branch 3D golden autumn overlook trees!
   */
  enhanceWithLoadedAssets(season: SeasonType = 'autumn'): void {
    const pbrAsphalt = fh6Assets.pbr.get('asphalt');
    const pbrRock = fh6Assets.pbr.get('rock');
    const pbrBark = fh6Assets.pbr.get('bark');

    if (pbrAsphalt) {
      const aMap = pbrAsphalt.albedo.clone();
      aMap.needsUpdate = true;
      aMap.repeat.set(16, 16);
      const nMap = pbrAsphalt.normal.clone();
      nMap.needsUpdate = true;
      nMap.repeat.set(16, 16);
      this.floorMat.map = aMap;
      this.floorMat.normalMap = nMap;
      if (this.floorMat instanceof THREE.MeshStandardMaterial) {
        this.floorMat.normalScale.set(0.65, 0.65);
      }
      this.floorMat.needsUpdate = true;
    }

    if (pbrRock) {
      this.ridgeMat.map = pbrRock.albedo;
      this.ridgeMat.needsUpdate = true;
    }

    if (!this.sceneryBuilt) {
      this.sceneryBuilt = true;
      const dummy = new THREE.Object3D();

      // A. Epic Sweeping Titanium & Glowing LED Festival Pavilion Canopy Arches framing the back overlook!
      const steelMat = new THREE.MeshLambertMaterial({ color: '#222834' });
      const brushedMat = new THREE.MeshPhongMaterial({ color: '#8e9ab0', specular: '#ffffff', shininess: 110 });
      const neonMagenta = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1464').multiplyScalar(1.45), toneMapped: false });
      const neonAmber = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb703').multiplyScalar(1.35), toneMapped: false });
      const neonCyan = new THREE.MeshBasicMaterial({ color: new THREE.Color('#00d4ff').multiplyScalar(1.35), toneMapped: false });

      const archGroup = new THREE.Group();
      const archAngles = [-0.62, -0.22, 0.22, 0.62];
      for (let i = 0; i < archAngles.length; i++) {
        const ang = archAngles[i];
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(14.8, 0.24, 8, 40, Math.PI * 0.42),
          steelMat
        );
        arch.position.set(Math.sin(ang) * 4.5, -0.4, -8.5);
        arch.rotation.set(0.18, ang * 0.85, Math.PI * 0.29);
        archGroup.add(arch);

        const ribLed = new THREE.Mesh(
          new THREE.TorusGeometry(14.52, 0.06, 6, 36, Math.PI * 0.40),
          i % 2 === 0 ? neonMagenta : neonAmber
        );
        ribLed.position.copy(arch.position);
        ribLed.rotation.copy(arch.rotation);
        archGroup.add(ribLed);
      }
      // Illuminated Upper Horizon Truss Beam connecting the pavilion arches
      const headerArc = new THREE.Mesh(
        new THREE.TorusGeometry(15.6, 0.18, 8, 48, Math.PI * 0.58),
        brushedMat
      );
      headerArc.rotation.x = Math.PI / 2;
      headerArc.rotation.z = Math.PI * 1.21;
      headerArc.position.set(0, 7.6, -1.2);
      archGroup.add(headerArc);
      this.group.add(archGroup);

      // B. Horizon Festival Main Stage + Animated Equalizer LED Wall on the Back-Left Overlook!
      const eqCanvas = document.createElement('canvas');
      eqCanvas.width = 512;
      eqCanvas.height = 256;
      const eqCtx = eqCanvas.getContext('2d')!;
      const bgGrad = eqCtx.createLinearGradient(0, 0, 0, 256);
      bgGrad.addColorStop(0, '#0a0f1f');
      bgGrad.addColorStop(1, '#1d1030');
      eqCtx.fillStyle = bgGrad;
      eqCtx.fillRect(0, 0, 512, 256);
      eqCtx.fillStyle = '#ffffff';
      eqCtx.font = '900 32px Inter, Arial, sans-serif';
      eqCtx.textAlign = 'center';
      eqCtx.fillText('APEX HORIZON FESTIVAL', 256, 60);
      const barCols = ['#ff1464', '#ff5e62', '#ffb703', '#00d4ff', '#a855f7'];
      for (let b = 0; b < 24; b++) {
        const bh = 38 + Math.abs(Math.sin(b * 0.72 + 1.2)) * 126;
        eqCtx.fillStyle = barCols[b % barCols.length];
        eqCtx.fillRect(26 + b * 19.5, 224 - bh, 13, bh);
      }
      this.stageScreenTex = new THREE.CanvasTexture(eqCanvas);
      this.stageScreenTex.colorSpace = THREE.SRGBColorSpace;

      const stageGroup = new THREE.Group();
      stageGroup.position.set(-22, -0.3, -27);
      stageGroup.rotation.y = 0.54;
      const stageBase = new THREE.Mesh(new THREE.BoxGeometry(16, 1.4, 7.5), steelMat);
      stageBase.position.y = 0.7;
      const stageBack = new THREE.Mesh(new THREE.BoxGeometry(15.2, 7.2, 0.8), steelMat);
      stageBack.position.set(0, 4.8, -3.0);
      const stageRoof = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.8, 8.2), steelMat);
      stageRoof.position.set(0, 8.6, 0);
      const stageScreen = new THREE.Mesh(
        new THREE.PlaneGeometry(13.6, 6.2),
        new THREE.MeshBasicMaterial({ map: this.stageScreenTex, toneMapped: false })
      );
      stageScreen.position.set(0, 4.8, -2.55);
      const stageTrim = new THREE.Mesh(new THREE.BoxGeometry(16.9, 0.22, 0.24), neonCyan);
      stageTrim.position.set(0, 8.25, 4.05);
      stageGroup.add(stageBase, stageBack, stageRoof, stageScreen, stageTrim);
      this.group.add(stageGroup);

      // C. 2 Real 3D GLB VIP Paddock Showcase Supercars parked symmetrically on outer terrace bays!
      const vipSpecs: Array<{ modelId: string; color: string; x: number; z: number; yaw: number; accent: THREE.Material }> = [
        { modelId: 'ferrari_488',   color: '#d9121a', x: -10.8, z: -8.6, yaw: 0.72, accent: neonMagenta },
        { modelId: 'lambo_huracan', color: '#ff8a00', x:  10.8, z: -8.8, yaw: -0.68, accent: neonAmber }
      ];
      const vipGlass = new THREE.MeshPhongMaterial({ color: '#070e1c', specular: '#c4dcff', shininess: 140 });
      const vipDark = new THREE.MeshLambertMaterial({ color: '#181c24' });
      const vipHead = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff7dc').multiplyScalar(1.5), toneMapped: false });
      const vipTail = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1832').multiplyScalar(1.4), toneMapped: false });
      const vipRim = new THREE.MeshPhongMaterial({ color: '#cbd5e1', specular: '#ffffff', shininess: 110 });

      for (const vp of vipSpecs) {
        const padGroup = new THREE.Group();
        padGroup.position.set(vp.x, -0.22, vp.z);
        padGroup.rotation.y = vp.yaw;
        const padDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 3.05, 0.12, 32), steelMat);
        padDisc.position.y = 0.02;
        const padRing = new THREE.Mesh(new THREE.TorusGeometry(2.96, 0.032, 6, 36), vp.accent);
        padRing.rotation.x = Math.PI / 2;
        padRing.position.y = 0.08;
        padGroup.add(padDisc, padRing);

        const tpl = fh6Assets.supercarLod1Premerged.get(vp.modelId) || fh6Assets.supercarPremerged.get(vp.modelId);
        if (tpl) {
          const carSub = new THREE.Group();
          carSub.position.y = 0.08;
          const vPaint = new THREE.MeshPhongMaterial({ color: vp.color, specular: '#ffffff', shininess: 125 });
          for (const [slot, geo] of Object.entries(tpl.byMat)) {
            let m: THREE.Material = vipDark;
            if (slot === 'SC_Body_Paint') m = vPaint;
            else if (slot === 'SC_Glass') m = vipGlass;
            else if (slot === 'SC_Headlight') m = vipHead;
            else if (slot === 'SC_Taillight') m = vipTail;
            else if (slot === 'SC_Chrome') m = vipRim;
            carSub.add(new THREE.Mesh(geo, m));
          }
          for (const wk of ['FL', 'FR', 'RL', 'RR'] as const) {
            const w = tpl.wheels?.[wk];
            if (!w) continue;
            const wg = new THREE.Group();
            wg.position.copy(w.pos);
            if (w.tireGeo) wg.add(new THREE.Mesh(w.tireGeo, vipDark));
            if (w.rimGeo) wg.add(new THREE.Mesh(w.rimGeo, vipRim));
            carSub.add(wg);
          }
          padGroup.add(carSub);
        }
        this.group.add(padGroup);
      }

      // D. Fluttering Horizon Festival Flag Banners framing the pavilion overlook!
      const flagPoles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.07, 5.2, 6), brushedMat, 10);
      const flagCloths = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.05, 2.25, 0.04),
        new THREE.MeshBasicMaterial({ color: '#ffffff' }),
        10
      );
      const flagCols = [new THREE.Color('#ff1464'), new THREE.Color('#ffb703'), new THREE.Color('#00d4ff')];
      for (let i = 0; i < 10; i++) {
        const a = Math.PI * 1.12 + (i / 9) * Math.PI * 0.76;
        const fx = Math.cos(a) * 16.4;
        const fz = Math.sin(a) * 16.4;
        dummy.position.set(fx, 2.3, fz);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        flagPoles.setMatrixAt(i, dummy.matrix);

        dummy.position.set(fx + Math.cos(a) * 0.6, 3.6, fz + Math.sin(a) * 0.6);
        dummy.updateMatrix();
        flagCloths.setMatrixAt(i, dummy.matrix);
        flagCloths.setColorAt(i, flagCols[i % flagCols.length]);
      }
      flagPoles.instanceMatrix.needsUpdate = true;
      flagCloths.instanceMatrix.needsUpdate = true;
      if (flagCloths.instanceColor) flagCloths.instanceColor.needsUpdate = true;
      this.group.add(flagPoles, flagCloths);

      // E. Real Multi-Branch 3D Golden Autumn Trees framing the outer meadow hills!
      const trunkGeo = buildBranchedTrunkGeo();
      const canopyGeo = buildDeciduousCardCanopyGeo();
      const trunkMat = new THREE.MeshLambertMaterial({
        map: pbrBark?.albedo ?? null,
        color: '#7d624c'
      });
      this.treeCanopyMat = new THREE.MeshLambertMaterial({
        map: getDeciduousLeafAlphaTexture(),
        alphaTest: 0.40,
        side: THREE.DoubleSide,
        color: '#ffa840'
      });

      const treeSpots: Array<[number, number, number]> = [
        [-34, -36, 1.35], [-44, -26, 1.50], [-20, -48, 1.40], [-36, -50, 1.62],
        [-50, -34, 1.65], [ -4, -52, 1.35], [-46, -12, 1.45], [-56, -44, 1.75],
        [ 16, -46, 1.35], [ 30, -38, 1.45], [ 42, -24, 1.50], [ 26, -54, 1.55],
        [-24, -58, 1.60], [-44,  14, 1.30], [ 46,   8, 1.35], [  6, -58, 1.50]
      ];
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
      const canopyInst = new THREE.InstancedMesh(canopyGeo, this.treeCanopyMat, treeSpots.length);
      treeSpots.forEach(([tx, tz, sc], idx) => {
        dummy.position.set(tx, -0.55, tz);
        dummy.rotation.set(0, idx * 1.37, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        canopyInst.setMatrixAt(idx, dummy.matrix);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      this.group.add(trunkInst, canopyInst);

      // Low-profile scenic accent boulders framing the outer terrace flanks
      if (fh6Assets.cliffBoulderA) {
        const rockMat = new THREE.MeshLambertMaterial({
          map: pbrRock?.albedo ?? null,
          color: '#888078'
        });
        const rockSpots: Array<[number, number, number]> = [
          [-38, -28, 0.42], [-48, -36, 0.52], [32, -38, 0.46], [44, -22, 0.52], [-26, -50, 0.48]
        ];
        const rockInst = new THREE.InstancedMesh(fh6Assets.cliffBoulderA, rockMat, rockSpots.length);
        rockSpots.forEach(([rx, rz, rs], idx) => {
          dummy.position.set(rx, -0.55, rz);
          dummy.rotation.set(0, idx * 2.1, 0);
          dummy.scale.set(rs, rs * 0.50, rs);
          dummy.updateMatrix();
          rockInst.setMatrixAt(idx, dummy.matrix);
        });
        rockInst.instanceMatrix.needsUpdate = true;
        this.group.add(rockInst);
      }
    }

    this.setSeasonTheme(season);
  }

  setCameraPreset(preset: ShowroomCamPreset): void {
    this.activePreset = preset;
    this.userOrbited = false;
    const p = CAM_PRESETS[preset];
    this.targetAngle = p.angle;
    this.targetPitch = p.pitch;
    this.targetDist = p.dist;
    this.targetLookX = p.lookX;
    this.targetLookY = p.lookY;
    this.targetFov = p.fov;
  }

  setSeasonTheme(season: SeasonType): void {
    if (!this.skyMat) return;
    const palettes: Record<SeasonType, {
      top: string; hor: string; sun: string; fog: string;
      hemiSky: string; hemiGround: string; foliage: string; hdrKey: 'monza' | 'alpine' | 'desert';
    }> = {
      spring: { top: '#246ec2', hor: '#e6decb', sun: '#fff1cc', fog: '#c6d6e6', hemiSky: '#dff0ff', hemiGround: '#4a5462', foliage: '#8ce066', hdrKey: 'monza' },
      summer: { top: '#185ec8', hor: '#f2dab2', sun: '#ffe3a8', fog: '#d4cab6', hemiSky: '#eaf2ff', hemiGround: '#54565e', foliage: '#6ec454', hdrKey: 'monza' },
      autumn: { top: '#1e3c78', hor: '#f2a46c', sun: '#ffc478', fog: '#d29c7c', hemiSky: '#ffe3c4', hemiGround: '#4a4650', foliage: '#ffa840', hdrKey: 'monza' },
      winter: { top: '#2c4c7a', hor: '#d2e2f2', sun: '#eef6ff', fog: '#c2d2e4', hemiSky: '#dcecff', hemiGround: '#5d6b7d', foliage: '#b4cce0', hdrKey: 'alpine' }
    };
    const pal = palettes[season] || palettes.autumn;
    this.skyMat.uniforms.uTop.value.set(pal.top);
    this.skyMat.uniforms.uHor.value.set(pal.hor);
    this.skyMat.uniforms.uSun.value.set(pal.sun);
    const hdrTex = fh6Assets.hdriEquirect.get(pal.hdrKey) || fh6Assets.hdriEquirect.get('monza') || null;
    this.skyMat.uniforms.uHdrSky.value = hdrTex;
    this.skyMat.uniforms.uHasHdr.value = hdrTex ? 1.0 : 0.0;

    if (this.hemiLight) {
      this.hemiLight.color.set(pal.hemiSky);
      this.hemiLight.groundColor.set(pal.hemiGround);
    }
    if (this.treeCanopyMat) {
      this.treeCanopyMat.color.set(pal.foliage);
    }
    if (this.ridgeMat) {
      this.ridgeMat.color.set(season === 'winter' ? '#8ea0b6' : '#586274');
    }
    if (this.group.visible) {
      this.scene.background = new THREE.Color(pal.fog);
      this.scene.fog = new THREE.FogExp2(pal.fog, 0.0046);
    }
  }

  private _buildStage(): void {
    const carbonTex = getCarbonTexture();

    // 1. Real 2K Poly Haven Photographed Linear HDR Sunset Sky Dome (matches FH6 Monza & Open World!)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      toneMapped: true,
      uniforms: {
        uTop: { value: new THREE.Color('#1e3c78') },
        uHor: { value: new THREE.Color('#f2a46c') },
        uSun: { value: new THREE.Color('#ffc478') },
        uSunDir: { value: this.sunDir },
        uHdrSky: { value: null },
        uHasHdr: { value: 0.0 }
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vDir = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 uTop;
        uniform vec3 uHor;
        uniform vec3 uSun;
        uniform vec3 uSunDir;
        uniform sampler2D uHdrSky;
        uniform float uHasHdr;
        const float INV_2PI = 0.15915494;
        const float INV_PI  = 0.31830989;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 gradCol = mix(uHor, uTop, pow(h, 0.54));
          vec3 col = gradCol;
          if (uHasHdr > 0.5) {
            float u = atan(d.z, d.x) * INV_2PI + 0.5;
            float v = asin(clamp(d.y, -0.999, 0.999)) * INV_PI + 0.5;
            vec3 hdr = clamp(texture2D(uHdrSky, vec2(fract(u), clamp(v, 0.02, 0.98))).rgb * 0.92, vec3(0.0), vec3(6.8));
            col = mix(gradCol, hdr, smoothstep(-0.02, 0.14, d.y) * 0.92);
          }
          float sDot = max(0.0, dot(d, uSunDir));
          col += uSun * (pow(sDot, 12.0) * 0.42 + smoothstep(0.996, 0.9993, sDot) * 2.4);
          if (d.y < 0.0) {
            col = mix(uHor * 0.62, vec3(0.10, 0.12, 0.17), clamp(-d.y * 4.5, 0.0, 1.0));
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(240, 28, 16), this.skyMat);
    this.group.add(this.skyMesh);

    // Graceful Low-Profile Alpine Horizon Ridge framing the far valley
    const ridgeGeo = new THREE.CylinderGeometry(175, 198, 22, 64, 3, true);
    const rPos = ridgeGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i);
      const y = rPos.getY(i);
      const z = rPos.getZ(i);
      const ang = Math.atan2(z, x);
      const hFrac = (y + 11) / 22;
      const peak = 0.28 + 0.42 * Math.abs(Math.sin(ang * 4.0 + 0.4)) + 0.22 * Math.abs(Math.cos(ang * 11.0));
      rPos.setY(i, -5.0 + hFrac * 18.5 * peak);
    }
    ridgeGeo.computeVertexNormals();
    this.ridgeMat = new THREE.MeshLambertMaterial({ color: '#6b7586', side: THREE.BackSide });
    this.group.add(new THREE.Mesh(ridgeGeo, this.ridgeMat));

    // Distant Illuminated Festival Ferris Wheel framing the left horizon overlook
    const ferris = new THREE.Group();
    ferris.position.set(-54, 13.0, -64);
    ferris.rotation.y = 0.45;
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(12.5, 0.28, 8, 32),
      new THREE.MeshBasicMaterial({ color: '#ff3b7f' })
    );
    const innerRim = new THREE.Mesh(
      new THREE.TorusGeometry(8.2, 0.18, 6, 28),
      new THREE.MeshBasicMaterial({ color: '#ffd166' })
    );
    const spokeSpecs: Array<{ size: [number, number, number]; pos: [number, number, number]; rotZ?: number }> = [];
    for (let s = 0; s < 12; s++) {
      spokeSpecs.push({ size: [0.14, 25, 0.14], pos: [0, 0, 0], rotZ: (s / 12) * Math.PI });
    }
    const spokesMesh = new THREE.Mesh(
      mergeSimpleBoxes(spokeSpecs),
      new THREE.MeshBasicMaterial({ color: '#d8e4f5' })
    );
    ferris.add(wheelRim, innerRim, spokesMesh);
    this.festivalWheelGroup = ferris;
    this.group.add(ferris);

    // 2A. Real-Time Planar Mirror Reflector Floor strictly inside the 15.5m Architectural Terrace (luxury dark-basalt reflection!)
    if (!this.isSoftwareRenderer) {
      this.reflectorMesh = new Reflector(new THREE.CircleGeometry(15.4, 48), {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0x2c3748
      });
      this.reflectorMesh.rotation.x = -Math.PI / 2;
      this.reflectorMesh.position.y = -0.268;
      this.group.add(this.reflectorMesh);
    }

    // 2B. Rain-Slicked Photogrammetry Dark Slate-Asphalt Terrace Overlay (rich charcoal wet finish over live Reflector!)
    this.floorMat = this.isSoftwareRenderer
      ? new THREE.MeshPhongMaterial({
          color: '#252c38',
          specular: '#6c7e98',
          shininess: 26
        })
      : new THREE.MeshStandardMaterial({
          color: '#161c26',
          roughness: 0.30,
          metalness: 0.22,
          envMapIntensity: 0.62,
          transparent: true,
          opacity: 0.78
        });
    this.floorMesh = new THREE.Mesh(new THREE.CircleGeometry(15.5, 48), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = -0.258;
    this.floorMesh.receiveShadow = !this.isSoftwareRenderer;
    this.group.add(this.floorMesh);

    // 2C. Scenic Autumn Meadow Overlook Ground outside the Terrace Rail (so distant golden trees grow from natural ground!)
    const meadowRing = new THREE.Mesh(
      new THREE.RingGeometry(15.45, 115, 48),
      new THREE.MeshLambertMaterial({ color: '#4c5f34' })
    );
    meadowRing.rotation.x = -Math.PI / 2;
    meadowRing.position.y = -0.34;
    this.group.add(meadowRing);

    // Clean Panoramic Open-Air Terrace Perimeter Curb + Low Architectural Rail Posts (GT7 / FH6 Scapes touch!)
    const curbMesh = new THREE.Mesh(
      new THREE.TorusGeometry(15.5, 0.16, 8, 64),
      new THREE.MeshLambertMaterial({ color: '#647082' })
    );
    curbMesh.rotation.x = Math.PI / 2;
    curbMesh.position.y = -0.18;
    this.group.add(curbMesh);

    const postGeo = new THREE.BoxGeometry(0.08, 0.72, 0.08);
    const postMat = new THREE.MeshLambertMaterial({ color: '#3a4252' });
    const postCount = 24;
    const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
    const pDummy = new THREE.Object3D();
    for (let i = 0; i < postCount; i++) {
      const a = (i / postCount) * Math.PI * 2;
      pDummy.position.set(Math.cos(a) * 15.5, 0.16, Math.sin(a) * 15.5);
      pDummy.rotation.set(0, -a, 0);
      pDummy.updateMatrix();
      postInst.setMatrixAt(i, pDummy.matrix);
    }
    postInst.instanceMatrix.needsUpdate = true;
    this.group.add(postInst);

    const railRing = new THREE.Mesh(
      new THREE.TorusGeometry(15.5, 0.032, 8, 64),
      new THREE.MeshLambertMaterial({ color: '#9ea8b8' })
    );
    railRing.rotation.x = Math.PI / 2;
    railRing.position.y = 0.52;
    this.group.add(railRing);

    // 3. Sculpted Brushed-Titanium & Satin-Carbon Automotive Turntable
    this.platformMat = this.isSoftwareRenderer
      ? new THREE.MeshPhongMaterial({
          map: carbonTex,
          color: '#3c4556',
          specular: '#9ab0ca',
          shininess: 36
        })
      : new THREE.MeshStandardMaterial({
          map: carbonTex,
          color: '#3a4252',
          roughness: 0.34,
          metalness: 0.38,
          envMapIntensity: 0.85
        });
    this.platformMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.88, 4.18, 0.24, 64), this.platformMat);
    this.platformMesh.position.y = -0.12;
    this.platformMesh.receiveShadow = !this.isSoftwareRenderer;
    this.turntable.add(this.platformMesh);

    // Brushed Aluminum Bevel Rim framing the turntable
    this.trimRingMat = this.isSoftwareRenderer
      ? new THREE.MeshPhongMaterial({ color: '#b4c0d2', specular: '#ffffff', shininess: 110 })
      : new THREE.MeshStandardMaterial({ color: '#c4cfdf', roughness: 0.20, metalness: 0.88, envMapIntensity: 1.55 });
    const trimRing = new THREE.Mesh(new THREE.TorusGeometry(3.96, 0.055, 10, 64), this.trimRingMat);
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = -0.02;
    this.turntable.add(trimRing);

    // Glowing Recessed Festival LED Halo Ring (HDR emissive value catches Ultra Bloom cleanly!)
    this.ledRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff1464').multiplyScalar(1.5),
      toneMapped: false
    });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(4.06, 0.032, 8, 64), this.ledRingMat);
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = -0.04;
    this.turntable.add(ledRing);

    // 4. Balanced 3-Point Commercial Automotive Studio Lighting
    this.sunKey = new THREE.DirectionalLight('#fff0d6', 2.85);
    this.sunKey.position.set(10, 14, 9);
    this.sunKey.castShadow = !this.isSoftwareRenderer;
    this.sunKey.shadow.mapSize.set(2048, 2048);
    this.sunKey.shadow.camera.left = -5.2;
    this.sunKey.shadow.camera.right = 5.2;
    this.sunKey.shadow.camera.top = 5.2;
    this.sunKey.shadow.camera.bottom = -5.2;
    this.sunKey.shadow.camera.near = 2;
    this.sunKey.shadow.camera.far = 32;
    this.sunKey.shadow.bias = -0.00035;
    this.sunKey.shadow.normalBias = 0.018;
    this.group.add(this.sunKey);
    this.group.add(this.sunKey.target);

    // Warm Sunset Rim Backlight sculpting the car's flanks & wheel arches (skipped on software fallback)
    this.rimLight = new THREE.DirectionalLight('#ffbe78', 1.45);
    this.rimLight.position.set(-10, 5.5, -9);
    this.rimLight.visible = !this.isSoftwareRenderer;
    this.group.add(this.rimLight);

    this.hemiLight = new THREE.HemisphereLight('#ffe6cc', '#465064', 1.45);
    this.group.add(this.hemiLight);
  }

  private _bindPointer(): void {
    window.addEventListener('pointerdown', (e) => {
      if (!this.group.visible || e.target !== this.domElement) return;
      this.isDragging = true;
      this.userOrbited = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging || !this.group.visible) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.orbitAngle -= dx * 0.008;
      this.targetAngle = this.orbitAngle;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.0045, 0.06, 0.58);
      this.targetPitch = this.orbitPitch;
    });
    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
    window.addEventListener('wheel', (e) => {
      if (!this.group.visible || e.target !== this.domElement) return;
      this.userOrbited = true;
      this.orbitDist = THREE.MathUtils.clamp(this.orbitDist + e.deltaY * 0.004, 3.4, 9.2);
      this.targetDist = this.orbitDist;
    }, { passive: true });
  }

  setTeam(team: TeamConfig, tireBandColor?: string, customOpts?: Partial<BuildCarOptions>): void {
    if (this.currentCarVis) {
      this.turntable.remove(this.currentCarVis.root);
      disposeObject3D(this.currentCarVis.root);
      this.currentCarVis = null;
    }

    const q = customOpts?.quality || this.activeQuality;
    const useEnv = !this.isSoftwareRenderer && (q === 'medium' || q === 'high' || q === 'ultra');
    this.currentCarVis = buildF1Car(team, {
      tireBandColor,
      isPlayer: true,
      quality: this.isSoftwareRenderer ? 'low' : q,
      forceHeroLod: !this.isSoftwareRenderer && q !== 'low',
      envMap: useEnv ? (customOpts?.envMap ?? this.activeEnvMap) : null,
      ...customOpts
    });
    this.turntable.add(this.currentCarVis.root);

    const glowColor = (customOpts?.customPaintColor && customOpts.customPaintColor.trim() !== '')
      ? customOpts.customPaintColor
      : team.rarity === 'forza_edition' ? '#ff1464'
      : team.secondaryColor || '#ff1464';
    this.ledRingMat.color.set(glowColor).multiplyScalar(1.45);
    this.drsShowcaseTimer = 1.6;
  }

  setVisible(visible: boolean, studioEnv?: THREE.Texture, season: SeasonType = 'autumn'): void {
    this.group.visible = visible;
    // Explicitly toggle showroom directional light so its shadow map is NEVER processed during Open World/GP!
    if (this.sunKey) this.sunKey.visible = visible;
    if (this.rimLight) this.rimLight.visible = visible && !this.isSoftwareRenderer;
    if (visible) {
      this.activeEnvMap = fh6Assets.pmremProbes.get('studio') || studioEnv || fh6Assets.pmremProbes.get('monza') || null;
      // On real GPUs (RTX 3060 etc.), bind PBR HDRI reflection map directly onto turntable & terrace floor!
      if (!this.isSoftwareRenderer && this.activeEnvMap) {
        if (this.floorMat instanceof THREE.MeshStandardMaterial) {
          this.floorMat.envMap = this.activeEnvMap;
          this.floorMat.needsUpdate = true;
        }
        if (this.platformMat instanceof THREE.MeshStandardMaterial) {
          this.platformMat.envMap = this.activeEnvMap;
          this.platformMat.needsUpdate = true;
        }
        if (this.trimRingMat instanceof THREE.MeshStandardMaterial) {
          this.trimRingMat.envMap = this.activeEnvMap;
          this.trimRingMat.needsUpdate = true;
        }
      }
      this.scene.environment = null;
      this.setSeasonTheme(season);
    }
  }

  update(dt: number, nowMs: number): void {
    if (!this.group.visible) return;

    if (!this.isDragging && this.activePreset !== 'wheels') {
      this.turntable.rotation.y += dt * (this.activePreset === 'home' ? 0.22 : 0.16);
    }
    if (this.festivalWheelGroup) {
      this.festivalWheelGroup.rotation.z += dt * 0.12;
    }

    if (this.currentCarVis) {
      this.drsShowcaseTimer = Math.max(0, this.drsShowcaseTimer - dt);
      const drsTarget = this.drsShowcaseTimer > 0.4 ? -0.42 : 0;
      this.currentCarVis.drsFlapGroup.rotation.x +=
        (drsTarget - this.currentCarVis.drsFlapGroup.rotation.x) * Math.min(1, dt * 8);
      const steerDemo = Math.sin(nowMs * 0.0008) * 0.14;
      for (const p of this.currentCarVis.frontWheelPivots) {
        p.rotation.y = steerDemo;
      }
      this.currentCarVis.rainLightMat.emissiveIntensity = Math.sin(nowMs * 0.008) > 0 ? 2.4 : 1.0;
    }

    const blend = Math.min(1, dt * 5.2);
    if (!this.userOrbited) {
      this.orbitAngle += (this.targetAngle - this.orbitAngle) * blend;
      this.orbitPitch += (this.targetPitch - this.orbitPitch) * blend;
      this.orbitDist += (this.targetDist - this.orbitDist) * blend;
    }
    this.curLookX += (this.targetLookX - this.curLookX) * blend;
    this.curLookY += (this.targetLookY - this.curLookY) * blend;

    const camX = Math.sin(this.orbitAngle) * Math.cos(this.orbitPitch) * this.orbitDist;
    const camY = 0.72 + Math.sin(this.orbitPitch) * this.orbitDist;
    const camZ = Math.cos(this.orbitAngle) * Math.cos(this.orbitPitch) * this.orbitDist;
    this.camTargetPos.set(camX, camY, camZ);

    this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 7));
    this.camera.lookAt(this.curLookX, this.curLookY, 0.10);
    if (Math.abs(this.targetFov - this.camera.fov) > 0.02) {
      this.camera.fov += (this.targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
  }
}
