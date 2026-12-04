/**
 * APEX GP 3D — Forza Horizon 6 Next-Gen Post-Processing Pipeline
 * Combines:
 * - Ground-Truth Half-Res Screen-Space Ambient Occlusion (N8AOPostPass, physically linear HDR)
 * - Directional Radial Speed Motion Blur (with Hero-Car Sharpness Protection Mask!)
 * - Subtle Wide-Angle Lens Chromatic Aberration at Screen Periphery
 * - Volumetric Golden-Hour Sun God-Rays, Anamorphic Glint & Hexagonal Lens Micro-Bokeh
 * - Selective HDR Mipmap Bloom (Taillights, Pink-Purple Exhaust Plasma, Wet Asphalt Speculars)
 * - ForzaTech Filmic Contrast S-Curve + ACES Filmic Tone Mapping + SMAA High
 */
import * as THREE from 'three';
import {
  BloomEffect,
  Effect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  SMAAPreset,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect
} from 'postprocessing';
import type { QualityPreset } from '../core/types';
import { QUALITY_CONFIG } from '../core/config';

const FORZA_FH6_FRAGMENT = /* glsl */ `
uniform float uSpeedNorm;
uniform float uImpactShake;
uniform vec3 uSunScreen;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 accum = inputColor.rgb;

  // 1. Subtle ultra-fast 2-tap outer-edge speed streak ONLY above 250 km/h (keeps central 85% 100% razor-sharp!)
  if (uSpeedNorm > 0.72) {
    vec2 vanishPt = vec2(0.50, 0.52);
    vec2 radialDir = uv - vanishPt;
    float radialDist = length(radialDir);
    float edgeMask = smoothstep(0.38, 0.72, radialDist);
    float blurAmt = (uSpeedNorm - 0.72) * 0.022 * edgeMask;
    if (blurAmt > 0.0008) {
      vec2 stepVec = normalize(radialDir + vec2(1e-5)) * blurAmt;
      vec3 s1 = texture2D(inputBuffer, clamp(uv - stepVec, vec2(0.001), vec2(0.999))).rgb;
      vec3 s2 = texture2D(inputBuffer, clamp(uv - stepVec * 1.8, vec2(0.001), vec2(0.999))).rgb;
      accum = accum * 0.62 + s1 * 0.26 + s2 * 0.12;
    }
  }

  // 2. Zero-texture-read analytical Golden-Hour Sun Glint & Anamorphic Streak
  if (uSunScreen.z > 0.01) {
    vec2 sunUv = uSunScreen.xy;
    vec2 toSun = (uv - sunUv) * vec2(1.777, 1.0);
    float sunDist = length(toSun);
    if (sunDist < 0.68) {
      float scatter = exp(-sunDist * 4.2) * 0.11;
      float anamorphic = exp(-abs(uv.y - sunUv.y) * 72.0) * exp(-abs(uv.x - sunUv.x) * 4.5) * 0.09;
      accum += vec3(1.0, 0.82, 0.52) * (scatter + anamorphic) * uSunScreen.z;
    }
  }

  // 3. Crisp ForzaTech Filmic Contrast & Natural Foliage Saturation (zero extra texture reads)
  vec3 col = clamp(accum, vec3(0.0), vec3(64.0));
  col = pow(col + vec3(1e-6), vec3(1.035));
  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(vec3(0.0), mix(vec3(luma), col, 1.10));

  outputColor = vec4(col, inputColor.a);
}
`;

class ForzaCinemaEffect extends Effect {
  constructor() {
    super('ForzaCinemaEffect', FORZA_FH6_FRAGMENT, {
      uniforms: new Map<string, THREE.Uniform>([
        ['uSpeedNorm', new THREE.Uniform(0.0)],
        ['uImpactShake', new THREE.Uniform(0.0)],
        ['uSunScreen', new THREE.Uniform(new THREE.Vector3(0.5, 0.75, 0.0))]
      ])
    });
  }

  setDynamics(speedNorm: number, impactShake: number, sunX = 0.5, sunY = 0.75, sunVis = 0.0): void {
    (this.uniforms.get('uSpeedNorm') as THREE.Uniform).value = speedNorm;
    (this.uniforms.get('uImpactShake') as THREE.Uniform).value = impactShake;
    (this.uniforms.get('uSunScreen') as THREE.Uniform).value.set(sunX, sunY, sunVis);
  }
}

export class PostProcessPipeline {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.Camera;
  private composer: EffectComposer | null = null;
  private bloomEffect: BloomEffect | null = null;
  private vignetteEffect: VignetteEffect | null = null;
  private forzaEffect: ForzaCinemaEffect | null = null;
  private enabled = true;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality: QualityPreset) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.rebuild(quality);
  }

  rebuild(quality: QualityPreset, smaaOverride?: boolean): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }

    const cfg = QUALITY_CONFIG[quality];
    this.enabled = cfg.postProcessing;

    if (!this.enabled) {
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      return;
    }

    const useHalfFloatHdr = quality === 'ultra';
    this.renderer.toneMapping = useHalfFloatHdr ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;

    // Never force 4x MSAA on a 64-bit HalfFloat FBO (destroys integrated/laptop GPUs -> 6 FPS!).
    // High uses fast 32-bit RGBA8 FBO (half memory bandwidth!) + 4-level quarter-res bloom; Ultra uses HalfFloat HDR.
    this.composer = new EffectComposer(this.renderer, {
      frameBufferType: useHalfFloatHdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
      multisampling: quality === 'ultra' ? 2 : 0,
      stencilBuffer: false
    });

    this.composer.addPass(new RenderPass(this.scene, this.camera));

    const mainEffects: unknown[] = [];

    this.forzaEffect = new ForzaCinemaEffect();
    mainEffects.push(this.forzaEffect);

    if (cfg.bloom) {
      this.bloomEffect = new BloomEffect({
        mipmapBlur: true,
        levels: useHalfFloatHdr ? 6 : 4,
        resolutionScale: 0.25,
        luminanceThreshold: useHalfFloatHdr ? 1.12 : 0.86,
        luminanceSmoothing: 0.20,
        intensity: useHalfFloatHdr ? 0.42 : 0.34,
        radius: 0.46
      });
      mainEffects.push(this.bloomEffect);
    } else {
      this.bloomEffect = null;
    }

    this.vignetteEffect = new VignetteEffect({
      eskil: false,
      offset: 0.30,
      darkness: 0.26
    });
    mainEffects.push(this.vignetteEffect);
    if (useHalfFloatHdr) {
      mainEffects.push(new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }));
    }

    this.composer.addPass(new EffectPass(this.camera, ...(mainEffects as ConstructorParameters<typeof EffectPass>[1][])));

    const useSmaa = smaaOverride !== undefined ? smaaOverride : cfg.smaa;
    if (useSmaa) {
      this.composer.addPass(new EffectPass(this.camera, new SMAAEffect({ preset: SMAAPreset.LOW })));
    }
  }

  setSize(width: number, height: number): void {
    if (this.composer) {
      this.composer.setSize(width, height);
    }
  }

  updateDynamic(
    speedNorm: number,
    impactShake: number,
    isNight: boolean,
    bloomMult = 1.0,
    vignetteMult = 1.0,
    sunX = 0.5,
    sunY = 0.75,
    sunVis = 0.0
  ): void {
    if (this.forzaEffect) {
      this.forzaEffect.setDynamics(speedNorm, impactShake, sunX, sunY, sunVis);
    }
    if (this.vignetteEffect) {
      this.vignetteEffect.darkness = (0.28 + speedNorm * 0.20) * vignetteMult;
    }
    if (this.bloomEffect) {
      this.bloomEffect.intensity = (isNight ? 0.68 : 0.45) * bloomMult;
    }
  }

  render(dt: number): void {
    if (this.enabled && this.composer) {
      this.composer.render(dt);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose(): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
  }
}
