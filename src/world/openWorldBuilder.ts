/**
 * APEX HORIZON 2.0 — Chunked High-FPS 3D Open World Renderer ("HORIZON VALLEY")
 * - 8x8 Spatial Chunked Terrain (64 chunks) with distance culling for 60+ FPS
 * - 4 Dynamic Seasons (Spring, Summer, Autumn, Winter) with Frozen Driveable Lake
 * - Merged Road Ribbons (Asphalt / Concrete / Dirt) + Dashed Lane Markings + 2 Lit Tunnels
 * - Festival Hub + Rotating 56m Ferris Wheel + Working Airport Drag Christmas Tree
 * - Instanced Forests (with optional wind sway), Shipping Containers, Cranes, Hangars, Barns
 * - 18 Glowing 3D Event Portals, 25 Smashable Bonus Boards, 3 Danger Sign Ramps
 * - Dynamic 3D Cyan GPS Route Line & Active Race Flare Gates
 */
import * as THREE from 'three';
import type { SeasonType, TimeOfDayType, WeatherType } from '../core/types';
import type { QUALITY_CONFIG } from '../core/config';
type QualityConfig = (typeof QUALITY_CONFIG)['high'];
import {
  HorizonWorldNetwork,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_RADIUS,
  LAKE_WATER_Y,
  getBiomeAt
} from './roadNetwork';

export type DragTreeState = 'off' | 'stage' | 'amber1' | 'amber2' | 'amber3' | 'green' | 'red';

interface SeasonPalette {
  grassColor: THREE.Color;
  hillColor: THREE.Color;
  alpineColor: THREE.Color;
  dirtColor: THREE.Color;
  foliageA: THREE.Color;
  foliageB: THREE.Color;
  foliageC: THREE.Color;
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  lakeColor: THREE.Color;
  lakeRoughness: number;
}

const SEASON_PALETTES: Record<SeasonType, SeasonPalette> = {
  spring: {
    grassColor: new THREE.Color('#4d8a3f'),
    hillColor: new THREE.Color('#3b7236'),
    alpineColor: new THREE.Color('#6b7b70'),
    dirtColor: new THREE.Color('#7c5b3e'),
    foliageA: new THREE.Color('#479440'),
    foliageB: new THREE.Color('#74b84e'),
    foliageC: new THREE.Color('#f4a6c2'), // spring blossoms!
    skyTop: new THREE.Color('#2574c8'),
    skyHorizon: new THREE.Color('#b6ddf5'),
    fogColor: new THREE.Color('#b8daf0'),
    sunColor: new THREE.Color('#fff4db'),
    sunIntensity: 2.35,
    hemiSky: new THREE.Color('#a8d8ff'),
    hemiGround: new THREE.Color('#4e6645'),
    lakeColor: new THREE.Color('#136f8a'),
    lakeRoughness: 0.14
  },
  summer: {
    grassColor: new THREE.Color('#5a8634'),
    hillColor: new THREE.Color('#4f6e33'),
    alpineColor: new THREE.Color('#7b7d78'),
    dirtColor: new THREE.Color('#967047'),
    foliageA: new THREE.Color('#2e6b2e'),
    foliageB: new THREE.Color('#4f8f34'),
    foliageC: new THREE.Color('#7da43b'),
    skyTop: new THREE.Color('#1762c4'),
    skyHorizon: new THREE.Color('#c8e4fb'),
    fogColor: new THREE.Color('#c5dff5'),
    sunColor: new THREE.Color('#fff8e6'),
    sunIntensity: 2.65,
    hemiSky: new THREE.Color('#b9e0ff'),
    hemiGround: new THREE.Color('#636a43'),
    lakeColor: new THREE.Color('#0c6990'),
    lakeRoughness: 0.10
  },
  autumn: {
    grassColor: new THREE.Color('#7a7c34'),
    hillColor: new THREE.Color('#8a6835'),
    alpineColor: new THREE.Color('#79716a'),
    dirtColor: new THREE.Color('#7d5638'),
    foliageA: new THREE.Color('#d96820'),
    foliageB: new THREE.Color('#e8a325'),
    foliageC: new THREE.Color('#b03324'),
    skyTop: new THREE.Color('#2c63a6'),
    skyHorizon: new THREE.Color('#f5c99b'),
    fogColor: new THREE.Color('#e6c8a8'),
    sunColor: new THREE.Color('#ffdca8'),
    sunIntensity: 2.45,
    hemiSky: new THREE.Color('#ffdca8'),
    hemiGround: new THREE.Color('#6b5239'),
    lakeColor: new THREE.Color('#1b5b70'),
    lakeRoughness: 0.15
  },
  winter: {
    grassColor: new THREE.Color('#dce6f0'),
    hillColor: new THREE.Color('#c4d3e3'),
    alpineColor: new THREE.Color('#eef4fa'),
    dirtColor: new THREE.Color('#8b8c91'),
    foliageA: new THREE.Color('#2b4a3e'),
    foliageB: new THREE.Color('#c9d9e8'),
    foliageC: new THREE.Color('#4d6b60'),
    skyTop: new THREE.Color('#4c75a8'),
    skyHorizon: new THREE.Color('#dce8f5'),
    fogColor: new THREE.Color('#d4e2f0'),
    sunColor: new THREE.Color('#eef6ff'),
    sunIntensity: 2.15,
    hemiSky: new THREE.Color('#cfe3fa'),
    hemiGround: new THREE.Color('#8899ad'),
    lakeColor: new THREE.Color('#b9ddf2'), // Frozen driveable ice sheet!
    lakeRoughness: 0.24
  }
};

function createAsphaltCanvasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3800; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 36 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // Crisp white edge shoulders & dashed yellow-white center line
  ctx.fillStyle = 'rgba(245,248,255,0.88)';
  ctx.fillRect(10, 0, 5, 256);
  ctx.fillRect(241, 0, 5, 256);
  ctx.fillStyle = 'rgba(255,214,90,0.88)';
  ctx.fillRect(125, 18, 6, 94);
  ctx.fillRect(125, 146, 6, 94);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createDirtCanvasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#826040';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 100 + Math.floor(Math.random() * 55);
    const g = 70 + Math.floor(Math.random() * 40);
    const b = 45 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, y, 3, 2);
  }
  // Subtle wheel ruts
  ctx.fillStyle = 'rgba(62,42,26,0.28)';
  ctx.fillRect(58, 0, 26, 256);
  ctx.fillRect(172, 0, 26, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createConcreteCanvasTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6c727d';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const v = 96 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(42,46,52,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 126);
  ctx.strokeRect(1, 129, 254, 126);
  // Runway centerline dashes
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(123, 22, 10, 86);
  ctx.fillRect(123, 150, 10, 86);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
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
  setSeason: (season: SeasonType) => void;
  setTimeOfDay: (tod: TimeOfDayType, weather: WeatherType) => void;
  setDragTreeLight: (state: DragTreeState) => void;
  setGpsPath: (points: THREE.Vector3[]) => void;
  setRaceCheckpoints: (waypoints: Array<[number, number, number]>, activeIdx: number, colorHex?: string) => void;
  hideBonusBoard: (boardId: string) => void;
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
}): OpenWorldSceneHandle {
  const { scene, network, quality, season: initSeason, timeOfDay: initTod, weather: initWeather, smashedBoards } = params;
  const group = new THREE.Group();
  let curSeason: SeasonType = initSeason;
  let curTod: TimeOfDayType = initTod;
  let curWeather: WeatherType = initWeather;
  let animClock = 0;

  // 1. Sky Dome + Lighting
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#2c63a6') },
    uHorizonColor: { value: new THREE.Color('#f5c99b') },
    uSunDir: { value: new THREE.Vector3(0.55, 0.58, 0.45).normalize() },
    uCloudTime: { value: 0 }
  };
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform float uCloudTime;
      varying vec3 vWorldPos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f*f*(3.0-2.0*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = clamp(d.y * 1.45, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.62));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += vec3(1.0, 0.88, 0.66) * pow(sunAmt, 36.0) * 0.55;
        col += vec3(1.0, 0.94, 0.82) * pow(sunAmt, 420.0) * 1.35;
        if (d.y > 0.04) {
          vec2 uv = d.xz / (d.y + 0.18) * 1.3 + vec2(uCloudTime * 0.015, uCloudTime * 0.008);
          float c = noise(uv * 2.2) * 0.6 + noise(uv * 5.0) * 0.4;
          float cloudMask = smoothstep(0.56, 0.84, c) * smoothstep(0.04, 0.22, d.y);
          col = mix(col, mix(uHorizonColor, vec3(1.0), 0.68), cloudMask * 0.52);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(2800, 28, 18), skyMat);
  skyMesh.frustumCulled = false;
  group.add(skyMesh);

  const hemiLight = new THREE.HemisphereLight('#ffdca8', '#6b5239', 0.95);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#ffdca8', 2.45);
  sunLight.position.set(160, 180, 110);
  sunLight.castShadow = quality.shadows;
  if (quality.shadows) {
    sunLight.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sunLight.shadow.camera.near = 15;
    sunLight.shadow.camera.far = 420;
    const halfF = 92;
    sunLight.shadow.camera.left = -halfF;
    sunLight.shadow.camera.right = halfF;
    sunLight.shadow.camera.top = halfF;
    sunLight.shadow.camera.bottom = -halfF;
    sunLight.shadow.bias = -0.00045;
    sunLight.shadow.normalBias = 0.045;
  }
  group.add(sunLight);
  group.add(sunLight.target);

  // 2. Chunked 8x8 Terrain (64 meshes, distance-culled every frame)
  const terrainChunks: Array<{ mesh: THREE.Mesh; cx: number; cz: number; baseGeo: THREE.BufferGeometry }> = [];
  const terrainUniforms = {
    uCloudTime: { value: 0 },
    uCloudStrength: { value: quality.cloudShadows ? 0.15 : 0.0 }
  };
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.02
  });
  if (quality.cloudShadows) {
    terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uCloudTime = terrainUniforms.uCloudTime;
      shader.uniforms.uCloudStrength = terrainUniforms.uCloudStrength;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOwWorldPos;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvOwWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uCloudTime;\nuniform float uCloudStrength;\nvarying vec3 vOwWorldPos;')
        .replace(
          '#include <dithering_fragment>',
          `float cWave = sin(vOwWorldPos.x * 0.0042 + uCloudTime * 0.14) * cos(vOwWorldPos.z * 0.0038 - uCloudTime * 0.11);
           gl_FragColor.rgb *= (1.0 - uCloudStrength * smoothstep(0.15, 0.85, cWave * 0.5 + 0.5));
           #include <dithering_fragment>`
        );
    };
  }

  const CHUNKS_PER_SIDE = 8;
  const TOTAL_SPAN = 3680;
  const CHUNK_SIZE = TOTAL_SPAN / CHUNKS_PER_SIDE;
  const CHUNK_SEG = !quality.shadows ? 10 : quality.shadowMapSize >= 2048 ? 16 : 12;

  const paintTerrainChunks = (season: SeasonType) => {
    const pal = SEASON_PALETTES[season];
    const tmpCol = new THREE.Color();
    for (const ch of terrainChunks) {
      const posAttr = ch.baseGeo.attributes.position as THREE.BufferAttribute;
      const colAttr = ch.baseGeo.attributes.color as THREE.BufferAttribute;
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const biome = getBiomeAt(vx, vz);
        if (vy > 68) {
          tmpCol.copy(pal.hillColor).lerp(pal.alpineColor, THREE.MathUtils.clamp((vy - 68) / 65, 0, 1));
        } else if (biome === 'lake_rally') {
          tmpCol.copy(pal.grassColor).lerp(pal.dirtColor, 0.36);
        } else if (biome === 'port' || biome === 'airport') {
          tmpCol.copy(pal.grassColor).lerp(new THREE.Color('#70757d'), 0.42);
        } else {
          tmpCol.copy(pal.grassColor).lerp(pal.hillColor, THREE.MathUtils.clamp(vy / 48, 0, 1));
        }
        // Subtle organic variation
        const nVar = ((Math.sin(vx * 0.037) * Math.cos(vz * 0.041)) * 0.06);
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

  for (let gz = 0; gz < CHUNKS_PER_SIDE; gz++) {
    for (let gx = 0; gx < CHUNKS_PER_SIDE; gx++) {
      const x0 = -TOTAL_SPAN * 0.5 + gx * CHUNK_SIZE;
      const z0 = -TOTAL_SPAN * 0.5 + gz * CHUNK_SIZE;
      const cx = x0 + CHUNK_SIZE * 0.5;
      const cz = z0 + CHUNK_SIZE * 0.5;

      const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, CHUNK_SEG, CHUNK_SEG);
      geo.rotateX(-Math.PI / 2);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(posAttr.count * 3);
      for (let i = 0; i < posAttr.count; i++) {
        const wx = posAttr.getX(i) + cx;
        const wz = posAttr.getZ(i) + cz;
        const wy = network.getGroundHeight(wx, wz, 'autumn');
        posAttr.setXYZ(i, wx, wy, wz);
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

  // 3. Emerald Lake Surface (liquid in Spring/Summer/Autumn, frozen driveable ice in Winter!)
  const lakeMat = new THREE.MeshStandardMaterial({
    color: SEASON_PALETTES[curSeason].lakeColor,
    roughness: SEASON_PALETTES[curSeason].lakeRoughness,
    metalness: 0.18,
    transparent: curSeason !== 'winter',
    opacity: curSeason === 'winter' ? 1.0 : 0.88
  });
  const lakeMesh = new THREE.Mesh(new THREE.CircleGeometry(LAKE_RADIUS + 18, 48), lakeMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.position.set(LAKE_CENTER_X, LAKE_WATER_Y + 0.12, LAKE_CENTER_Z);
  lakeMesh.receiveShadow = quality.shadows;
  group.add(lakeMesh);

  // 4. Merged Road Ribbons (3 draw calls total for ALL roads in the 3.2km world!)
  const asphaltTex = createAsphaltCanvasTexture();
  const dirtTex = createDirtCanvasTexture();
  const concreteTex = createConcreteCanvasTexture();

  const roadBuckets: Record<'asphalt' | 'dirt' | 'concrete', { pos: number[]; uv: number[]; idx: number[]; vOff: number }> = {
    asphalt: { pos: [], uv: [], idx: [], vOff: 0 },
    dirt: { pos: [], uv: [], idx: [], vOff: 0 },
    concrete: { pos: [], uv: [], idx: [], vOff: 0 }
  };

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
    b.idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
    b.vOff += 4;
  }

  const roadMaterials: Record<'asphalt' | 'dirt' | 'concrete', THREE.MeshStandardMaterial> = {
    asphalt: new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.72, metalness: 0.06, polygonOffset: true, polygonOffsetFactor: -1 }),
    dirt: new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 0.94, metalness: 0.02, polygonOffset: true, polygonOffsetFactor: -1 }),
    concrete: new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.78, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -1 })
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

  // 5. Highway Lit Tunnels (Instanced arched concrete ribs + ceiling LED light bars)
  const tunnelSegs = network.segments.filter((s) => s.isTunnel);
  if (tunnelSegs.length > 0) {
    const archGeo = new THREE.CylinderGeometry(14.2, 14.2, 15.2, 12, 1, true, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    archGeo.rotateY(Math.PI / 2);
    const archMat = new THREE.MeshStandardMaterial({ color: '#39404b', roughness: 0.85, side: THREE.DoubleSide });
    const tunnelMesh = new THREE.InstancedMesh(archGeo, archMat, tunnelSegs.length);
    const stripGeo = new THREE.BoxGeometry(0.9, 0.35, 10.0);
    const stripMat = new THREE.MeshBasicMaterial({ color: '#ffeed2' });
    const stripMesh = new THREE.InstancedMesh(stripGeo, stripMat, tunnelSegs.length);
    const dummy = new THREE.Object3D();
    tunnelSegs.forEach((seg, i) => {
      const mx = (seg.x0 + seg.x1) * 0.5;
      const my = (seg.y0 + seg.y1) * 0.5;
      const mz = (seg.z0 + seg.z1) * 0.5;
      const yaw = Math.atan2(seg.dirX, seg.dirZ);
      dummy.position.set(mx, my - 0.5, mz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 0.72, 1.05);
      dummy.updateMatrix();
      tunnelMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(mx, my + 8.6, mz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stripMesh.setMatrixAt(i, dummy.matrix);
    });
    group.add(tunnelMesh, stripMesh);
  }

  // 6. FESTIVAL CENTRAL HUB (0, 2, 0): Illuminated Horizon Arch, Rotating Ferris Wheel, Stage, Plaza!
  const festivalGroup = new THREE.Group();
  const plaza = new THREE.Mesh(
    new THREE.CircleGeometry(142, 48),
    new THREE.MeshStandardMaterial({ color: '#3b4048', roughness: 0.75, metalness: 0.08 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 2.04, 0);
  plaza.receiveShadow = quality.shadows;
  festivalGroup.add(plaza);

  // Iconic Festival Main Arch straddling Central Spine at z = 65
  const archPillarMat = new THREE.MeshStandardMaterial({ color: '#1b1f27', roughness: 0.35, metalness: 0.5 });
  const neonPinkMat = new THREE.MeshBasicMaterial({ color: '#ff1464' });
  const neonGoldMat = new THREE.MeshBasicMaterial({ color: '#ffb703' });
  const neonCyanMat = new THREE.MeshBasicMaterial({ color: '#00d4ff' });

  for (const side of [-16, 16]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(2.6, 17, 3.2), archPillarMat);
    pil.position.set(side, 10.5, 65);
    pil.castShadow = quality.shadows;
    festivalGroup.add(pil);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 16.5, 3.4), neonPinkMat);
    strip.position.set(side + (side > 0 ? -1.4 : 1.4), 10.5, 65);
    festivalGroup.add(strip);
  }
  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(36, 4.2, 3.6), archPillarMat);
  crossbar.position.set(0, 19.5, 65);
  festivalGroup.add(crossbar);
  const banner = new THREE.Mesh(new THREE.BoxGeometry(32, 1.3, 3.85), neonPinkMat);
  banner.position.set(0, 19.5, 65);
  festivalGroup.add(banner);
  const bannerGold = new THREE.Mesh(new THREE.BoxGeometry(24, 0.55, 3.9), neonGoldMat);
  bannerGold.position.set(0, 17.8, 65);
  festivalGroup.add(bannerGold);

  // Rotating 56m Festival Ferris Wheel at (-68, 2, 58) — GPU Instanced (5 draw calls total!)
  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(-68, 32, 58);
  const fwRim = new THREE.Mesh(
    new THREE.TorusGeometry(26, 0.72, 10, 36),
    new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.3, metalness: 0.6 })
  );
  ferrisWheel.add(fwRim);
  const fwNeon = new THREE.Mesh(new THREE.TorusGeometry(24.5, 0.3, 8, 32), neonPinkMat);
  ferrisWheel.add(fwNeon);

  const fwDummy = new THREE.Object3D();
  const fwCol = new THREE.Color();
  const spokeMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.18, 0.18, 52, 6),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.35 }),
    12
  );
  const gondolaMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.4, 2.2, 2.0),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    12
  );
  const fwColors = ['#ff1464', '#ffb703', '#00d4ff'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    fwDummy.position.set(0, 0, 0);
    fwDummy.rotation.set(0, 0, a);
    fwDummy.scale.set(1, 1, 1);
    fwDummy.updateMatrix();
    spokeMesh.setMatrixAt(i, fwDummy.matrix);

    fwDummy.position.set(Math.cos(a) * 26, Math.sin(a) * 26, 0);
    fwDummy.rotation.set(0, 0, 0);
    fwDummy.updateMatrix();
    gondolaMesh.setMatrixAt(i, fwDummy.matrix);
    gondolaMesh.setColorAt(i, fwCol.set(fwColors[i % 3]));
  }
  spokeMesh.instanceMatrix.needsUpdate = true;
  gondolaMesh.instanceMatrix.needsUpdate = true;
  if (gondolaMesh.instanceColor) gondolaMesh.instanceColor.needsUpdate = true;
  ferrisWheel.add(spokeMesh, gondolaMesh);
  festivalGroup.add(ferrisWheel);

  // Ferris wheel A-frame legs (1 InstancedMesh)
  const legInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.65, 0.9, 34, 8), archPillarMat, 4);
  let legIdx = 0;
  for (const dz of [-4.5, 4.5]) {
    for (const sgn of [-1, 1]) {
      fwDummy.position.set(-68 + sgn * 8, 17, 58 + dz);
      fwDummy.rotation.set(0, 0, sgn * 0.25);
      fwDummy.scale.set(1, 1, 1);
      fwDummy.updateMatrix();
      legInst.setMatrixAt(legIdx++, fwDummy.matrix);
    }
  }
  legInst.instanceMatrix.needsUpdate = true;
  festivalGroup.add(legInst);

  // Festival Main Stage at (68, 2, 55)
  const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(34, 2.2, 18), archPillarMat);
  stageDeck.position.set(68, 3.1, 55);
  const stageRoof = new THREE.Mesh(new THREE.BoxGeometry(36, 1.5, 20), archPillarMat);
  stageRoof.position.set(68, 16.5, 55);
  const stageScreen = new THREE.Mesh(new THREE.BoxGeometry(26, 9, 0.6), neonCyanMat);
  stageScreen.position.set(68, 9.5, 62);
  festivalGroup.add(stageDeck, stageRoof, stageScreen);

  group.add(festivalGroup);

  // 7. AIRPORT DRAG STRIP LANDMARKS + WORKING 3D CHRISTMAS TREE! (GPU Instanced)
  const airportGroup = new THREE.Group();
  const hangarMat = new THREE.MeshStandardMaterial({ color: '#c4cbd4', roughness: 0.55, metalness: 0.42 });
  const hangarBodyInst = new THREE.InstancedMesh(new THREE.BoxGeometry(44, 15, 56), hangarMat, 3);
  const hangarRoofGeo = new THREE.CylinderGeometry(22, 22, 56, 14, 1, false, -Math.PI / 2, Math.PI);
  hangarRoofGeo.rotateX(-Math.PI / 2);
  const hangarRoofInst = new THREE.InstancedMesh(hangarRoofGeo, hangarMat, 3);
  for (let i = 0; i < 3; i++) {
    const hz = -260 + i * 210;
    fwDummy.position.set(845, 9.5, hz);
    fwDummy.rotation.set(0, 0, 0);
    fwDummy.scale.set(1, 1, 1);
    fwDummy.updateMatrix();
    hangarBodyInst.setMatrixAt(i, fwDummy.matrix);

    fwDummy.position.set(845, 17, hz);
    fwDummy.updateMatrix();
    hangarRoofInst.setMatrixAt(i, fwDummy.matrix);
  }
  hangarBodyInst.instanceMatrix.needsUpdate = true;
  hangarRoofInst.instanceMatrix.needsUpdate = true;
  airportGroup.add(hangarBodyInst, hangarRoofInst);

  // ATC Control Tower
  const atcStem = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, 34, 10), hangarMat);
  atcStem.position.set(828, 19, -370);
  const atcCab = new THREE.Mesh(
    new THREE.CylinderGeometry(7.2, 5.5, 6.5, 10),
    new THREE.MeshStandardMaterial({ color: '#1b2838', roughness: 0.15, metalness: 0.85 })
  );
  atcCab.position.set(828, 38, -370);
  airportGroup.add(atcStem, atcCab);

  // Working 3D Drag Racing Christmas Tree at (752, 2, -402) — 1 InstancedMesh for all 12 bulbs!
  const treePost = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.2, 0.55), archPillarMat);
  treePost.position.set(752, 5.1, -402);
  const treeBoard = new THREE.Mesh(new THREE.BoxGeometry(1.9, 4.4, 0.45), archPillarMat);
  treeBoard.position.set(752, 5.8, -402);
  airportGroup.add(treePost, treeBoard);

  const bulbDefs: Array<{ key: string; y: number }> = [
    { key: 'stage', y: 7.4 },
    { key: 'amber1', y: 6.65 },
    { key: 'amber2', y: 5.95 },
    { key: 'amber3', y: 5.25 },
    { key: 'green', y: 4.5 },
    { key: 'red', y: 3.85 }
  ];
  const dragBulbInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.24, 8, 8),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    bulbDefs.length * 2
  );
  const offCol = new THREE.Color('#1f242d');
  bulbDefs.forEach((bd, rowIdx) => {
    [-0.46, 0.46].forEach((dx, sideIdx) => {
      const idx = rowIdx * 2 + sideIdx;
      fwDummy.position.set(752 + dx, bd.y, -402.3);
      fwDummy.rotation.set(0, 0, 0);
      fwDummy.scale.set(1, 1, 1);
      fwDummy.updateMatrix();
      dragBulbInst.setMatrixAt(idx, fwDummy.matrix);
      dragBulbInst.setColorAt(idx, offCol);
    });
  });
  dragBulbInst.instanceMatrix.needsUpdate = true;
  if (dragBulbInst.instanceColor) dragBulbInst.instanceColor.needsUpdate = true;
  airportGroup.add(dragBulbInst);

  const setDragTreeLight = (state: DragTreeState) => {
    const colHex = [
      state !== 'off' ? '#ffffff' : '#1f242d',
      state === 'amber1' || state === 'amber2' || state === 'amber3' ? '#fbbf24' : '#1f242d',
      state === 'amber2' || state === 'amber3' ? '#fbbf24' : '#1f242d',
      state === 'amber3' ? '#fbbf24' : '#1f242d',
      state === 'green' ? '#22c55e' : '#1f242d',
      state === 'red' ? '#ef4444' : '#1f242d'
    ];
    for (let r = 0; r < 6; r++) {
      fwCol.set(colHex[r]);
      dragBulbInst.setColorAt(r * 2, fwCol);
      dragBulbInst.setColorAt(r * 2 + 1, fwCol);
    }
    if (dragBulbInst.instanceColor) dragBulbInst.instanceColor.needsUpdate = true;
  };
  group.add(airportGroup);

  // 8. INDUSTRIAL PORT CONTAINERS & CRANES (Single InstancedMesh for 90 containers!)
  const containerGeo = new THREE.BoxGeometry(12.2, 2.9, 2.6);
  const containerMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.25 });
  const containerMesh = new THREE.InstancedMesh(containerGeo, containerMat, 96);
  const contColors = ['#e11d48', '#0284c7', '#f59e0b', '#16a34a', '#475569', '#ea580c'];
  const cDummy = new THREE.Object3D();
  const cCol = new THREE.Color();
  let cIdx = 0;
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 8; col++) {
      if (cIdx >= 96) break;
      const cx = 420 + (row % 4) * 185 + (col % 2) * 16;
      const cz = -690 - Math.floor(row / 4) * 175 + Math.floor(col / 2) * 14;
      const nr = network.findNearestRoad(cx, cz);
      if (nr.dist < 18) {
        cDummy.position.set(0, -999, 0);
      } else {
        const stack = col % 3 === 0 ? 2 : 1;
        cDummy.position.set(cx, 1.65 + (stack === 2 ? 4.35 : 1.45), cz);
        cDummy.rotation.set(0, (row % 2) * (Math.PI / 2), 0);
      }
      cDummy.updateMatrix();
      containerMesh.setMatrixAt(cIdx, cDummy.matrix);
      containerMesh.setColorAt(cIdx, cCol.set(contColors[(row + col) % contColors.length]));
      cIdx++;
    }
  }
  containerMesh.instanceMatrix.needsUpdate = true;
  if (containerMesh.instanceColor) containerMesh.instanceColor.needsUpdate = true;
  group.add(containerMesh);

  // Twin Harbor Gantry Cranes
  const craneMat = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.45, metalness: 0.55 });
  for (const cz of [-740, -1040]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(5, 38, 5), craneMat);
    tower.position.set(1080, 20.6, cz);
    const boom = new THREE.Mesh(new THREE.BoxGeometry(46, 3.2, 3.8), craneMat);
    boom.position.set(1068, 37.5, cz);
    group.add(tower, boom);
  }

  // 9. INSTANCED FORESTS (1400 trees in 2 draw calls total! With seasonal colors & optional wind sway!)
  const treeCount = quality.treeMult > 0.7 ? 1400 : quality.treeMult > 0.45 ? 900 : 520;
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 4.4, 5);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4028', roughness: 0.92 });
  const crownGeo = new THREE.ConeGeometry(3.2, 9.2, 6);
  const foliageUniforms = { uWindTime: { value: 0 } };
  const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.02 });
  if (quality.windSway) {
    crownMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = foliageUniforms.uWindTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float hMask = clamp((position.y + 4.5) / 9.0, 0.0, 1.0);
           transformed.x += sin(uWindTime * 1.8 + instanceMatrix[3][0] * 0.13 + instanceMatrix[3][2] * 0.11) * 0.34 * hMask;`
        );
    };
  }

  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownMesh = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  const treeSeeds: number[] = [];
  let placedTrees = 0;
  let attempts = 0;
  while (placedTrees < treeCount && attempts < treeCount * 6) {
    attempts++;
    const seed = attempts * 13.713;
    const rx = ((Math.sin(seed) * 43758.5453) % 1);
    const rz = ((Math.sin(seed * 1.37 + 9.2) * 29713.193) % 1);
    const tx = (rx * 2 - 1) * 1490;
    const tz = (rz * 2 - 1) * 1490;

    // Exclude Festival Plaza, Airport, Port concrete, Lake interior, and Road clearance!
    if (Math.hypot(tx, tz) < 175) continue;
    if (tx > 580 && tx < 960 && Math.abs(tz) < 520) continue;
    if (tx > 320 && tx < 1090 && tz < -560 && tz > -1200) continue;
    if (Math.hypot(tx - LAKE_CENTER_X, tz - LAKE_CENTER_Z) < LAKE_RADIUS + 26) continue;
    if (network.findNearestRoad(tx, tz).dist < 22) continue;

    const ty = network.getGroundHeight(tx, tz, 'autumn');
    const scl = 0.8 + Math.abs(Math.sin(seed * 2.1)) * 0.95;
    cDummy.position.set(tx, ty + 2.1 * scl, tz);
    cDummy.rotation.set(0, seed % 6.28, 0);
    cDummy.scale.set(scl, scl, scl);
    cDummy.updateMatrix();
    trunkMesh.setMatrixAt(placedTrees, cDummy.matrix);

    cDummy.position.set(tx, ty + 6.4 * scl, tz);
    cDummy.updateMatrix();
    crownMesh.setMatrixAt(placedTrees, cDummy.matrix);
    treeSeeds.push(placedTrees % 3);
    placedTrees++;
  }
  trunkMesh.count = placedTrees;
  crownMesh.count = placedTrees;
  trunkMesh.instanceMatrix.needsUpdate = true;
  crownMesh.instanceMatrix.needsUpdate = true;

  const paintFoliageSeason = (season: SeasonType) => {
    const pal = SEASON_PALETTES[season];
    for (let i = 0; i < placedTrees; i++) {
      const k = treeSeeds[i];
      crownMesh.setColorAt(i, k === 0 ? pal.foliageA : k === 1 ? pal.foliageB : pal.foliageC);
    }
    if (crownMesh.instanceColor) crownMesh.instanceColor.needsUpdate = true;
  };
  paintFoliageSeason(curSeason);
  group.add(trunkMesh, crownMesh);

  // 10. 3D DANGER SIGN JUMP RAMPS
  const rampMat = new THREE.MeshStandardMaterial({ color: '#ffb703', roughness: 0.4, metalness: 0.35 });
  const rampStripeMat = new THREE.MeshBasicMaterial({ color: '#ff1464' });
  for (const r of network.ramps) {
    const rGroup = new THREE.Group();
    rGroup.position.set(r.x, r.baseY, r.z);
    rGroup.rotation.y = r.yaw;

    // Wedge mesh matching mathematical ramp profile!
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
        // Top deck
        idx.push(b, b + 4, b + 1, b + 1, b + 4, b + 5);
        // Side skirts
        idx.push(b, b + 2, b + 4, b + 2, b + 6, b + 4);
        idx.push(b + 1, b + 5, b + 3, b + 3, b + 5, b + 7);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    rGeo.setIndex(idx);
    rGeo.computeVertexNormals();
    const wedge = new THREE.Mesh(rGeo, rampMat);
    rGroup.add(wedge);

    // Glowing lip flags on both sides of the jump takeoff
    for (const sx of [-hw - 0.6, hw + 0.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, r.height + 3.2, 0.45), rampStripeMat);
      post.position.set(sx, (r.height + 3.2) * 0.5, r.length * 0.5);
      rGroup.add(post);
    }
    group.add(rGroup);
  }

  // 11. 18 GLOWING 3D EVENT PORTALS (GPU Instanced: 3 draw calls total instead of 54!)
  const evCount = Math.max(1, network.events.length);
  const portalRingGeo = new THREE.RingGeometry(4.8, 6.2, 24);
  portalRingGeo.rotateX(-Math.PI / 2);
  const portalRingsMesh = new THREE.InstancedMesh(
    portalRingGeo,
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.76, side: THREE.DoubleSide }),
    evCount
  );
  const portalBeamsMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(3.2, 4.8, 36, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
    evCount
  );
  const portalIconsMesh = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(2.1, 0),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    evCount
  );
  const pDummy = new THREE.Object3D();
  const pCol = new THREE.Color();
  network.events.forEach((ev, i) => {
    pCol.set(ev.color);
    pDummy.position.set(ev.x, ev.y + 0.18, ev.z);
    pDummy.rotation.set(0, 0, 0);
    pDummy.scale.set(1, 1, 1);
    pDummy.updateMatrix();
    portalRingsMesh.setMatrixAt(i, pDummy.matrix);
    portalRingsMesh.setColorAt(i, pCol);

    pDummy.position.set(ev.x, ev.y + 18.15, ev.z);
    pDummy.updateMatrix();
    portalBeamsMesh.setMatrixAt(i, pDummy.matrix);
    portalBeamsMesh.setColorAt(i, pCol);

    pDummy.position.set(ev.x, ev.y + 9.5, ev.z);
    pDummy.updateMatrix();
    portalIconsMesh.setMatrixAt(i, pDummy.matrix);
    portalIconsMesh.setColorAt(i, pCol);
  });
  portalRingsMesh.instanceMatrix.needsUpdate = true;
  portalBeamsMesh.instanceMatrix.needsUpdate = true;
  portalIconsMesh.instanceMatrix.needsUpdate = true;
  if (portalRingsMesh.instanceColor) portalRingsMesh.instanceColor.needsUpdate = true;
  if (portalBeamsMesh.instanceColor) portalBeamsMesh.instanceColor.needsUpdate = true;
  if (portalIconsMesh.instanceColor) portalIconsMesh.instanceColor.needsUpdate = true;
  group.add(portalRingsMesh, portalBeamsMesh, portalIconsMesh);

  // 12. 25 SMASHABLE HORIZON BONUS BOARDS (GPU Instanced: 2 draw calls total instead of 75!)
  const boardCount = Math.max(1, network.bonusBoards.length);
  const boardIndexMap = new Map<string, number>();
  const boardPanelsMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.2, 2.1, 0.25),
    new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    boardCount
  );
  const boardPostsMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.18, 1.6, 0.18),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 }),
    boardCount * 2
  );
  network.bonusBoards.forEach((bd, i) => {
    boardIndexMap.set(bd.id, i);
    const hidden = Boolean(smashedBoards?.has(bd.id));
    pDummy.position.set(bd.x, hidden ? -999 : bd.y + 1.65, bd.z);
    pDummy.rotation.set(0, bd.yaw, 0);
    pDummy.scale.setScalar(hidden ? 0 : 1);
    pDummy.updateMatrix();
    boardPanelsMesh.setMatrixAt(i, pDummy.matrix);
    boardPanelsMesh.setColorAt(i, pCol.set(bd.kind === 'xp' ? '#ff1464' : '#00d4ff'));

    const cY = Math.cos(bd.yaw);
    const sY = Math.sin(bd.yaw);
    [-1.1, 1.1].forEach((lx, sideIdx) => {
      pDummy.position.set(bd.x + lx * cY, hidden ? -999 : bd.y + 0.8, bd.z - lx * sY);
      pDummy.rotation.set(0, bd.yaw, 0);
      pDummy.scale.setScalar(hidden ? 0 : 1);
      pDummy.updateMatrix();
      boardPostsMesh.setMatrixAt(i * 2 + sideIdx, pDummy.matrix);
    });
  });
  boardPanelsMesh.instanceMatrix.needsUpdate = true;
  boardPostsMesh.instanceMatrix.needsUpdate = true;
  if (boardPanelsMesh.instanceColor) boardPanelsMesh.instanceColor.needsUpdate = true;
  group.add(boardPanelsMesh, boardPostsMesh);

  // 13. 5 HIDDEN BARN FINDS (GPU Instanced: 3 draw calls total instead of 15!)
  const bfCount = Math.max(1, network.barnFinds.length);
  const barnBodiesMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(10.5, 6.2, 13.5),
    new THREE.MeshStandardMaterial({ color: '#78442a', roughness: 0.92 }),
    bfCount
  );
  const barnRoofGeo = new THREE.ConeGeometry(8.8, 4.2, 4);
  barnRoofGeo.rotateY(Math.PI / 4);
  const barnRoofsMesh = new THREE.InstancedMesh(
    barnRoofGeo,
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72, metalness: 0.35 }),
    bfCount
  );
  const barnGlowsMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(4.4, 3.8),
    new THREE.MeshBasicMaterial({ color: '#ffb703' }),
    bfCount
  );
  network.barnFinds.forEach((bf, i) => {
    pDummy.position.set(bf.x, bf.y + 3.1, bf.z);
    pDummy.rotation.set(0, bf.yaw, 0);
    pDummy.scale.set(1, 1, 1);
    pDummy.updateMatrix();
    barnBodiesMesh.setMatrixAt(i, pDummy.matrix);

    pDummy.position.set(bf.x, bf.y + 8.2, bf.z);
    pDummy.updateMatrix();
    barnRoofsMesh.setMatrixAt(i, pDummy.matrix);

    pDummy.position.set(bf.x + Math.sin(bf.yaw) * 6.8, bf.y + 2.0, bf.z + Math.cos(bf.yaw) * 6.8);
    pDummy.updateMatrix();
    barnGlowsMesh.setMatrixAt(i, pDummy.matrix);
  });
  barnBodiesMesh.instanceMatrix.needsUpdate = true;
  barnRoofsMesh.instanceMatrix.needsUpdate = true;
  barnGlowsMesh.instanceMatrix.needsUpdate = true;
  group.add(barnBodiesMesh, barnRoofsMesh, barnGlowsMesh);

  // 14. Dynamic 3D Cyan GPS Route Line
  let gpsMesh: THREE.Mesh | null = null;
  const gpsMat = new THREE.MeshBasicMaterial({
    color: '#00d4ff',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false
  });

  const setGpsPath = (points: THREE.Vector3[]) => {
    if (gpsMesh) {
      group.remove(gpsMesh);
      gpsMesh.geometry.dispose();
      gpsMesh = null;
    }
    if (points.length < 2) return;
    const pos: number[] = [];
    const idx: number[] = [];
    const halfW = 1.65;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const next = points[Math.min(points.length - 1, i + 1)];
      const prev = points[Math.max(0, i - 1)];
      let dx = next.x - prev.x;
      let dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const rx = -dz * halfW;
      const rz = dx * halfW;
      pos.push(p.x - rx, p.y + 0.35, p.z - rz, p.x + rx, p.y + 0.35, p.z + rz);
      if (i < points.length - 1) {
        const b = i * 2;
        idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    gpsMesh = new THREE.Mesh(geo, gpsMat);
    group.add(gpsMesh);
  };

  // 15. Active Race Checkpoints (Glowing FH4 Flare Gates!)
  const checkpointGroup = new THREE.Group();
  group.add(checkpointGroup);
  const setRaceCheckpoints = (waypoints: Array<[number, number, number]>, activeIdx: number, colorHex = '#00d4ff') => {
    while (checkpointGroup.children.length > 0) {
      const c = checkpointGroup.children[0] as THREE.Mesh;
      checkpointGroup.remove(c);
      c.geometry?.dispose();
    }
    if (waypoints.length === 0 || activeIdx >= waypoints.length) return;
    // Show active gate + next gate ahead for crisp readability
    const showEnd = Math.min(waypoints.length, activeIdx + 2);
    for (let i = activeIdx; i < showEnd; i++) {
      const [wx, wy, wz] = waypoints[i];
      const next = waypoints[Math.min(waypoints.length - 1, i + 1)];
      const prev = waypoints[Math.max(0, i - 1)];
      const yaw = Math.atan2(next[0] - prev[0], next[2] - prev[2]);
      const isNext = i === activeIdx;
      const gateCol = isNext ? colorHex : '#ffffff';
      const flagMat = new THREE.MeshBasicMaterial({
        color: gateCol,
        transparent: true,
        opacity: isNext ? 0.9 : 0.42
      });
      const gate = new THREE.Group();
      gate.position.set(wx, wy, wz);
      gate.rotation.y = yaw;
      for (const sx of [-9.5, 9.5]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 11, 8), flagMat);
        pillar.position.set(sx, 5.5, 0);
        gate.add(pillar);
      }
      const arch = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.9, 0.5), flagMat);
      arch.position.set(0, 10.6, 0);
      gate.add(arch);
      checkpointGroup.add(gate);
    }
  };

  // Atmosphere + Time of Day controller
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
    let hemiInt = 0.95;

    if (tod === 'sunset') {
      top.lerp(new THREE.Color('#27356e'), 0.65);
      hor.set('#ff8f52');
      fog.set('#d98e6c');
      sunCol.set('#ff9e58');
      sunInt = 2.05;
      hemiInt = 0.72;
      skyUniforms.uSunDir.value.set(0.86, 0.20, -0.45).normalize();
    } else if (tod === 'dawn') {
      top.lerp(new THREE.Color('#35518a'), 0.5);
      hor.set('#ffb899');
      fog.set('#d4b2a5');
      sunCol.set('#ffd2b0');
      sunInt = 1.9;
      hemiInt = 0.78;
      skyUniforms.uSunDir.value.set(-0.82, 0.24, 0.52).normalize();
    } else if (tod === 'night') {
      top.set('#050a18');
      hor.set('#132242');
      fog.set('#0c1730');
      sunCol.set('#7aa8e8');
      sunInt = 0.65;
      hemiInt = 0.38;
      skyUniforms.uSunDir.value.set(-0.4, 0.65, -0.5).normalize();
    } else {
      skyUniforms.uSunDir.value.set(0.52, 0.62, 0.44).normalize();
    }

    if (weather === 'rain' || weather === 'overcast') {
      top.lerp(new THREE.Color('#4a5b6e'), 0.55);
      hor.lerp(new THREE.Color('#7f8f9e'), 0.55);
      fog.lerp(new THREE.Color('#6f7e8c'), 0.6);
      sunInt *= 0.65;
    }

    skyUniforms.uTopColor.value.copy(top);
    skyUniforms.uHorizonColor.value.copy(hor);
    sunLight.color.copy(sunCol);
    sunLight.intensity = sunInt;
    hemiLight.color.copy(pal.hemiSky);
    hemiLight.groundColor.copy(pal.hemiGround);
    hemiLight.intensity = hemiInt;

    scene.fog = new THREE.FogExp2(fog.getHex(), weather === 'rain' ? 0.00125 : 0.00052);
    scene.background = fog;

    // Update Lake visual state (water vs frozen ice!)
    lakeMat.color.copy(pal.lakeColor);
    lakeMat.roughness = pal.lakeRoughness;
    lakeMat.transparent = season !== 'winter';
    lakeMat.opacity = season === 'winter' ? 1.0 : 0.88;
    lakeMat.needsUpdate = true;

    // Wet roads sheen on spring / rain
    roadMaterials.asphalt.roughness = weather === 'rain' ? 0.26 : season === 'spring' ? 0.45 : 0.72;
  };

  applyAtmosphere(curSeason, curTod, curWeather);
  scene.add(group);

  const drawDistSq = (quality.drawDist + 240) * (quality.drawDist + 240);

  return {
    group,
    network,
    sunLight,
    hemiLight,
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
      pDummy.position.set(0, -999, 0);
      pDummy.scale.setScalar(0);
      pDummy.updateMatrix();
      boardPanelsMesh.setMatrixAt(idx, pDummy.matrix);
      boardPostsMesh.setMatrixAt(idx * 2, pDummy.matrix);
      boardPostsMesh.setMatrixAt(idx * 2 + 1, pDummy.matrix);
      boardPanelsMesh.instanceMatrix.needsUpdate = true;
      boardPostsMesh.instanceMatrix.needsUpdate = true;
    },
    update(dt: number, playerPos: THREE.Vector3) {
      animClock += dt;
      skyUniforms.uCloudTime.value = animClock;
      terrainUniforms.uCloudTime.value = animClock;
      foliageUniforms.uWindTime.value = animClock;

      // Rotate Festival Ferris Wheel smoothly
      ferrisWheel.rotation.z = animClock * 0.14;

      // Pulse Instanced Event Portal diamonds smoothly (1 single matrix upload!)
      const bobY = Math.sin(animClock * 2.4) * 0.75;
      for (let i = 0; i < network.events.length; i++) {
        const ev = network.events[i];
        pDummy.position.set(ev.x, ev.y + 9.4 + bobY, ev.z);
        pDummy.rotation.set(0, animClock * 1.4 + i * 0.4, 0);
        pDummy.scale.set(1, 1, 1);
        pDummy.updateMatrix();
        portalIconsMesh.setMatrixAt(i, pDummy.matrix);
      }
      portalIconsMesh.instanceMatrix.needsUpdate = true;

      // Snap single shadow cascade smoothly around player to eliminate shadow shimmer!
      const snap = 4.0;
      const sx = Math.round(playerPos.x / snap) * snap;
      const sz = Math.round(playerPos.z / snap) * snap;
      const sunDir = skyUniforms.uSunDir.value;
      sunLight.position.set(sx + sunDir.x * 160, playerPos.y + Math.max(50, sunDir.y * 190), sz + sunDir.z * 160);
      sunLight.target.position.set(sx, playerPos.y, sz);
      sunLight.target.updateMatrixWorld();

      // Keep sky dome centered on player
      skyMesh.position.set(playerPos.x, 0, playerPos.z);

      // 8x8 Terrain Chunk distance culling
      for (let i = 0; i < terrainChunks.length; i++) {
        const ch = terrainChunks[i];
        const dx = ch.cx - playerPos.x;
        const dz = ch.cz - playerPos.z;
        ch.mesh.visible = dx * dx + dz * dz <= drawDistSq;
      }
    },
    dispose(sc: THREE.Scene) {
      sc.remove(group);
      asphaltTex.dispose();
      dirtTex.dispose();
      concreteTex.dispose();
      terrainChunks.forEach((c) => c.baseGeo.dispose());
      terrainMat.dispose();
      lakeMesh.geometry.dispose();
      lakeMat.dispose();
      skyMesh.geometry.dispose();
      skyMat.dispose();
      trunkGeo.dispose();
      trunkMat.dispose();
      crownGeo.dispose();
      crownMat.dispose();
      containerGeo.dispose();
      containerMat.dispose();
      if (gpsMesh) gpsMesh.geometry.dispose();
      gpsMat.dispose();
    }
  };
}
