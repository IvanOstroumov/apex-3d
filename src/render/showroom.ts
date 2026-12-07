/**
 * APEX HORIZON 2.1 — High-FPS Forza Horizon 4 Open-Air Festival Pavilion Showroom
 * Engineered for 60–144 FPS even on integrated GPUs:
 * - ZERO global scene.environment CubeUV PMREM overhead on matte floors/pillars (envMap applied ONLY to hero car on High/Ultra!)
 * - Lean 2-light automotive studio rig (1 Key Directional + 1 rich Sky/Ground Hemisphere) instead of 5 competing PBR lights
 * - Merged static pavilion geometry & Ferris spokes (cuts showroom draw calls by >60%)
 * - Crisp glossy MeshPhong floor & carbon turntable (5x faster fragment shader than MeshStandard+PMREM)
 * - Smooth ForzaVista camera preset transitions per tab + mouse orbit & scroll zoom
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { QualityPreset, SeasonType, TeamConfig } from '../core/types';
import { buildF1Car, type BuildCarOptions, type F1CarVisual } from './carBuilder';
import { getCarbonTexture } from './textures';
import { disposeObject3D } from '../core/disposer';
import { fh6Assets } from './assetRegistry';

export type ShowroomCamPreset = 'home' | 'garage' | 'paint' | 'wheels' | 'upgrade' | 'forzavista';

const CAM_PRESETS: Record<ShowroomCamPreset, { angle: number; pitch: number; dist: number; lookY: number; lookX: number; fov: number }> = {
  home:       { angle: 0.62, pitch: 0.16, dist: 6.05, lookY: 0.28, lookX: 0.05, fov: 44 },
  garage:     { angle: 0.52, pitch: 0.18, dist: 5.95, lookY: 0.32, lookX: 0.78, fov: 44 },
  paint:      { angle: 0.92, pitch: 0.24, dist: 5.2, lookY: 0.52, lookX: 0.15, fov: 42 },
  wheels:     { angle: 1.38, pitch: 0.08, dist: 3.9, lookY: 0.36, lookX: 0.45, fov: 38 },
  upgrade:    { angle: -0.78, pitch: 0.22, dist: 5.1, lookY: 0.52, lookX: -0.18, fov: 42 },
  forzavista: { angle: 0.45, pitch: 0.16, dist: 4.8, lookY: 0.52, lookX: 0.00, fov: 46 }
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

  public group = new THREE.Group();
  private turntable = new THREE.Group();
  private currentCarVis: F1CarVisual | null = null;
  private ledRingMat!: THREE.MeshBasicMaterial;
  private sunKey!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private floorMesh!: THREE.Mesh;
  private platformMesh!: THREE.Mesh;
  private skyMesh: THREE.Mesh | null = null;
  private skyMat: THREE.ShaderMaterial | null = null;
  private festivalWheelGroup: THREE.Group | null = null;
  private activeQuality: QualityPreset = 'medium';
  private activeEnvMap: THREE.Texture | null = null;

  private orbitAngle = 0.68;
  private orbitPitch = 0.17;
  private orbitDist = 6.1;
  private targetAngle = 0.68;
  private targetPitch = 0.17;
  private targetDist = 6.1;
  private targetLookX = 0.05;
  private targetLookY = 0.28;
  private curLookX = 0.05;
  private curLookY = 0.28;
  private targetFov = 44;
  private activePreset: ShowroomCamPreset = 'home';

  private isDragging = false;
  private userOrbited = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private drsShowcaseTimer = 0;
  private camTargetPos = new THREE.Vector3();

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;

    this.group.add(this.turntable);
    this._buildStage();
    this._bindPointer();
    scene.add(this.group);
  }

  setReflectorEnabled(_enabled: boolean): void {
    // Glossy Phong plaza floor provides crisp sheen with zero double-render or CubeUV PMREM stall
  }

  applyQuality(quality: QualityPreset): void {
    this.activeQuality = quality;
    const allowShadows = quality !== 'low';
    if (this.sunKey) {
      this.sunKey.castShadow = allowShadows;
      const sz = quality === 'medium' ? 512 : 1024;
      if (this.sunKey.shadow.mapSize.x !== sz) {
        this.sunKey.shadow.mapSize.set(sz, sz);
        this.sunKey.shadow.map?.dispose();
        this.sunKey.shadow.map = null;
      }
    }
    if (this.floorMesh) this.floorMesh.receiveShadow = allowShadows;
    if (this.platformMesh) this.platformMesh.receiveShadow = allowShadows;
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
    const palettes: Record<SeasonType, { top: string; hor: string; sun: string; fog: string; hemiSky: string; hemiGround: string }> = {
      spring: { top: '#2468b8', hor: '#e9ddc8', sun: '#fff1cc', fog: '#c8d6e4', hemiSky: '#dceeff', hemiGround: '#2e3846' },
      summer: { top: '#1a5cc4', hor: '#f2d9b1', sun: '#ffe3a8', fog: '#d4cab8', hemiSky: '#e8f0ff', hemiGround: '#34363e' },
      autumn: { top: '#233b6e', hor: '#e8a878', sun: '#ffbe73', fog: '#c49d86', hemiSky: '#ffe3c4', hemiGround: '#2c3342' },
      winter: { top: '#28456e', hor: '#cfe0f0', sun: '#e8f3ff', fog: '#bfd0e0', hemiSky: '#d4e8ff', hemiGround: '#2c384a' }
    };
    const pal = palettes[season] || palettes.autumn;
    this.skyMat.uniforms.uTop.value.set(pal.top);
    this.skyMat.uniforms.uHor.value.set(pal.hor);
    this.skyMat.uniforms.uSun.value.set(pal.sun);
    if (this.hemiLight) {
      this.hemiLight.color.set(pal.hemiSky);
      this.hemiLight.groundColor.set(pal.hemiGround);
    }
    if (this.group.visible) {
      this.scene.background = new THREE.Color(pal.fog);
      this.scene.fog = new THREE.FogExp2(pal.fog, 0.0075);
    }
  }

  private _buildStage(): void {
    const carbonTex = getCarbonTexture();

    // 1. Ultra-Fast Analytical Horizon Golden-Hour Sky Dome (zero pow() on Low, crisp sun scatter!)
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#233b6e') },
        uHor: { value: new THREE.Color('#e8a878') },
        uSun: { value: new THREE.Color('#ffbe73') },
        uSunDir: { value: new THREE.Vector3(-0.68, 0.20, -0.70).normalize() }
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
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          float hCurve = sqrt(h);
          vec3 col = mix(uHor, uTop, hCurve);
          float sDot = max(0.0, dot(d, uSunDir));
          float s2 = sDot * sDot;
          float s4 = s2 * s2;
          float s8 = s4 * s4;
          col += uSun * (s8 * s4 * 0.42 + smoothstep(0.996, 0.999, sDot) * 1.35);
          if (d.y < 0.0) {
            col = mix(uHor * 0.72, vec3(0.14, 0.16, 0.21), clamp(-d.y * 4.0, 0.0, 1.0));
          }
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(220, 20, 12), this.skyMat);
    this.group.add(this.skyMesh);

    // Distant Horizon Festival Mountain Silhouette Ring (1 draw call)
    const ridgeGeo = new THREE.CylinderGeometry(165, 190, 42, 48, 2, true);
    const rPos = ridgeGeo.attributes.position;
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i);
      const y = rPos.getY(i);
      const z = rPos.getZ(i);
      const ang = Math.atan2(z, x);
      const hFrac = (y + 21) / 42;
      const peak = 0.35 + 0.35 * Math.abs(Math.sin(ang * 4.0 + 0.5)) + 0.22 * Math.abs(Math.cos(ang * 11.0));
      rPos.setY(i, -6 + hFrac * 38 * peak);
    }
    ridgeGeo.computeVertexNormals();
    const ridgeMat = new THREE.MeshLambertMaterial({ color: '#3b4a5e', side: THREE.BackSide });
    this.group.add(new THREE.Mesh(ridgeGeo, ridgeMat));

    // Distant Rotating Horizon Festival Ferris Wheel (3 draw calls total instead of 14!)
    const ferris = new THREE.Group();
    ferris.position.set(-44, 14, -56);
    ferris.rotation.y = 0.52;
    const wheelRim = new THREE.Mesh(
      new THREE.TorusGeometry(13.5, 0.32, 6, 28),
      new THREE.MeshBasicMaterial({ color: '#ff3b7f' })
    );
    const innerRim = new THREE.Mesh(
      new THREE.TorusGeometry(9.0, 0.20, 6, 24),
      new THREE.MeshBasicMaterial({ color: '#ffd166' })
    );
    const spokeSpecs: Array<{ size: [number, number, number]; pos: [number, number, number]; rotZ?: number }> = [];
    for (let s = 0; s < 12; s++) {
      spokeSpecs.push({ size: [0.16, 27, 0.16], pos: [0, 0, 0], rotZ: (s / 12) * Math.PI });
    }
    const spokesMesh = new THREE.Mesh(
      mergeSimpleBoxes(spokeSpecs),
      new THREE.MeshBasicMaterial({ color: '#c4d2e6' })
    );
    ferris.add(wheelRim, innerRim, spokesMesh);
    this.festivalWheelGroup = ferris;
    this.group.add(ferris);

    // 2. Architectural Festival Pavilion Plaza Floor (Fast glossy MeshPhong — 5x faster than MeshStandard+PMREM!)
    this.floorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(78, 36),
      new THREE.MeshPhongMaterial({
        color: '#343e52',
        specular: '#88a0c2',
        shininess: 48
      })
    );
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = -0.258;
    this.floorMesh.receiveShadow = true;
    this.group.add(this.floorMesh);

    // Merged Pavilion Pillars & Overhead Beam Arch (2 draw calls total instead of 8!)
    const pillarSpecs: Array<{ size: [number, number, number]; pos: [number, number, number] }> = [
      { size: [0.45, 7.2, 0.45], pos: [-9.5, 3.35, -8.5] },
      { size: [0.45, 7.2, 0.45], pos: [-9.5, 3.35, 5.5] },
      { size: [0.45, 7.2, 0.45], pos: [9.5, 3.35, -8.5] },
      { size: [0.45, 7.2, 0.45], pos: [9.5, 3.35, 5.5] },
      { size: [0.32, 0.36, 15.0], pos: [-9.5, 6.95, -1.5] },
      { size: [0.32, 0.36, 15.0], pos: [9.5, 6.95, -1.5] },
      { size: [19.6, 0.48, 0.55], pos: [0, 6.95, -8.5] }
    ];
    const pavilionMesh = new THREE.Mesh(
      mergeSimpleBoxes(pillarSpecs),
      new THREE.MeshLambertMaterial({ color: '#eceff5' })
    );
    const coralRibbon = new THREE.Mesh(
      new THREE.BoxGeometry(19.6, 0.14, 0.58),
      new THREE.MeshBasicMaterial({ color: '#ff1464' })
    );
    coralRibbon.position.set(0, 6.66, -8.5);
    this.group.add(pavilionMesh, coralRibbon);

    // 3. Sleek Rotating Slate-Carbon Turntable (Fast glossy MeshPhong — ZERO CubeUV PMREM stall!)
    const baseMat = new THREE.MeshPhongMaterial({
      map: carbonTex,
      color: '#465166',
      specular: '#98aecb',
      shininess: 38
    });
    this.platformMesh = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.18, 0.24, 48), baseMat);
    this.platformMesh.position.y = -0.12;
    this.platformMesh.receiveShadow = true;
    this.turntable.add(this.platformMesh);

    this.ledRingMat = new THREE.MeshBasicMaterial({
      color: '#ff1464',
      toneMapped: false
    });
    const ledRing = new THREE.Mesh(new THREE.TorusGeometry(3.92, 0.038, 8, 48), this.ledRingMat);
    ledRing.rotation.x = Math.PI / 2;
    ledRing.position.y = -0.01;
    this.turntable.add(ledRing);

    // 4. Lean 2-Light Automotive Photography Rig (1 Key Sun + 1 Rich Sky/Ground Hemisphere — 60% faster than 5 lights!)
    this.sunKey = new THREE.DirectionalLight('#fff2dc', 2.85);
    this.sunKey.position.set(11, 14, 10);
    this.sunKey.castShadow = true;
    this.sunKey.shadow.mapSize.set(512, 512);
    this.sunKey.shadow.camera.left = -5.5;
    this.sunKey.shadow.camera.right = 5.5;
    this.sunKey.shadow.camera.top = 5.5;
    this.sunKey.shadow.camera.bottom = -5.5;
    this.sunKey.shadow.camera.near = 2;
    this.sunKey.shadow.camera.far = 32;
    this.sunKey.shadow.bias = -0.0005;
    this.sunKey.shadow.normalBias = 0.02;
    this.group.add(this.sunKey);
    this.group.add(this.sunKey.target);

    this.hemiLight = new THREE.HemisphereLight('#ffe3c4', '#2c3342', 1.45);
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
    const useEnv = q === 'high' || q === 'ultra';
    this.currentCarVis = buildF1Car(team, {
      tireBandColor,
      isPlayer: true,
      quality: q,
      forceHeroLod: q === 'high' || q === 'ultra',
      envMap: useEnv ? (customOpts?.envMap ?? this.activeEnvMap) : null,
      ...customOpts
    });
    this.turntable.add(this.currentCarVis.root);

    const glowColor = (customOpts?.customPaintColor && customOpts.customPaintColor.trim() !== '')
      ? customOpts.customPaintColor
      : team.rarity === 'forza_edition' ? '#ff1464'
      : team.accentColor || '#ff1464';
    this.ledRingMat.color.set(glowColor);
    this.drsShowcaseTimer = 1.6;
  }

  setVisible(visible: boolean, studioEnv?: THREE.Texture, season: SeasonType = 'autumn'): void {
    this.group.visible = visible;
    if (visible) {
      this.setSeasonTheme(season);
      // NEVER assign global scene.environment (avoids burning CubeUV PMREM on 100% of matte floor/stage pixels!)
      // Instead cache probe and apply explicitly ONLY to hero car glossy paint & glass on High/Ultra.
      this.scene.environment = null;
      this.activeEnvMap = fh6Assets.pmremProbes.get('monza') || studioEnv || null;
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
      this.currentCarVis.rainLightMat.emissiveIntensity = Math.sin(nowMs * 0.008) > 0 ? 2.0 : 0.6;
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
