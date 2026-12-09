/**
 * APEX HORIZON 2.0 (v2.0.0) — Main Game Orchestrator
 * Unifies:
 * - Open-Air FH4 Festival Pavilion Showroom & Clean FH4F UI/UX
 * - Seamless 3.2×3.2 km Open World "HORIZON VALLEY" (6 Biomes, 4 Seasons, Frozen Lake, 8x8 Chunk Culling)
 * - Zero-Reload Open-World Events (Airport Drag Christmas Tree, Drift Zones, Alpine 12-Hairpin Scalata,
 *   Speed Traps, Speed Zones, Danger Sign 3D Jumps, Street Scene, Dirt Rally, Head-to-Head, 25 Bonus Boards, 5 Barn Finds)
 * - Real-Time Open-World Multiplayer Convoy ("Horizon Life" WebRTC P2P + Multi-Tab BroadcastChannel, up to 10 players)
 * - True Career Economy (CR, XP, Levels, Prestige, Skill Chain, Car Mastery 4x2, Festival Playlist, Fortune Wheelspins)
 * - Physics v2.0 (Upgrades PI D→X, Multi-Surface, Handbrake Drift, 3D Ballistic Jumps, 10s Forza Rewind)
 * - Classic GP Circuits (Monza, Alpine, Desert, Night City, Silverstone, Monaco)
 * - Forza Photo Mode & Drone Free-Cam + Procedural Festival Radio & Audio v2.0
 */
import * as THREE from 'three';
import {
  DEFAULT_SETTINGS,
  GAME_CONSTANTS,
  QUALITY_CONFIG,
  TEAMS,
  TIRE_COMPOUNDS,
  TRACKS
} from './core/config';
import type {
  CarState,
  GameMode,
  GameSettings,
  SeasonType,
  TeamConfig,
  TimeOfDayType,
  TrackData,
  WeatherType
} from './core/types';
import {
  CareerManager,
  computeDifficultyCreditBonus,
  computeEffectiveCarSpec,
  SkillChainTracker
} from './core/progression';
import { disposeObject3D } from './core/disposer';
import { fh6Assets } from './render/assetRegistry';
import { buildF1Car, updateCarVisuals, type BuildCarOptions, type F1CarVisual } from './render/carBuilder';
import { ShowroomStage } from './render/showroom';
import { buildTrack } from './render/trackBuilder';
import { PostProcessPipeline } from './render/postprocessing';
import { VFXManager } from './render/vfx';
import { InputManager } from './sim/input';
import {
  createCarState,
  createOpenWorldCarState,
  resetCarInOpenWorld,
  resetCarOnTrack,
  resolveCarCollisions,
  stepCarPhysics,
  stepOpenWorldCarPhysics,
  type SessionBestSectors
} from './sim/physics';
import { updateAIDriver } from './sim/ai';
import { RewindManager } from './sim/rewind';
import { SoundEngine } from './audio/soundEngine';
import {
  createDriverNametagSprite,
  MultiplayerRoomManager
} from './net/multiplayer';
import {
  GARAGE_CENTER_X,
  GARAGE_CENTER_Z,
  GARAGE_ROOF_Y,
  HorizonWorldNetwork,
  STADIUM_CENTER_X,
  STADIUM_CENTER_Z,
  type WorldEventDef
} from './world/roadNetwork';
import { buildOpenWorldScene, type OpenWorldSceneHandle } from './world/openWorldBuilder';
import { OpenWorldTrafficManager } from './world/trafficAI';
import { OpenWorldEventController } from './world/openWorldEvents';
import { SmashablesManager } from './world/smashables';
import { HorizonUIController } from './ui/horizonUI';
import { HorizonHUD, formatTime } from './ui/hud';
import { WheelspinOverlayUI } from './ui/wheelspinUI';
import { HorizonWorldMapUI, type Aerial3DMapState, type OnlineMapPlayer } from './ui/worldMapUI';
import { HorizonPhotoMode } from './ui/photoMode';

const SETTINGS_STORAGE_KEY = 'apex_horizon_v2_settings';

type AppState = 'menu' | 'open_world' | 'circuit';
type CamModeId = 'chase_far' | 'chase_close' | 'hood' | 'bumper' | 'cockpit';
const CAM_MODES: CamModeId[] = ['chase_far', 'chase_close', 'hood', 'bumper', 'cockpit'];
const RADIO_CYCLE: Array<'pulse' | 'bass' | 'synth' | 'off'> = ['pulse', 'bass', 'synth', 'off'];
const RADIO_LABELS: Record<'pulse' | 'bass' | 'synth' | 'off', string> = {
  pulse: 'HORIZON PULSE [N]',
  bass: 'HORIZON BASS ARENA [N]',
  synth: 'HORIZON SYNTHWAVE [N]',
  off: 'RADIO SPENTA [N]'
};

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(s: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore
  }
}

async function boot() {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const loadOverlay = document.getElementById('fh4-loading-overlay') as HTMLElement;
  const loadFill = document.getElementById('fh4-load-fill') as HTMLElement;
  const loadStatus = document.getElementById('fh4-load-status') as HTMLElement;

  const settings = loadSettings();
  const career = new CareerManager();
  const sound = new SoundEngine();
  const mp = new MultiplayerRoomManager();
  const worldNetwork = new HorizonWorldNetwork();
  const rewind = new RewindManager();
  const skillChain = new SkillChainTracker();

  // Pre-probe exact active WebGL GPU BEFORE creating WebGLRenderer so CPU SwiftShader & High/Ultra EffectComposer
  // never allocate a redundant swapchain MSAA buffer (matches proven 60–144 FPS FH6 Ultra architecture!)
  let gpuRendererName = 'WebGL2 Hardware GPU';
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        const raw = String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').trim();
        if (raw) {
          if (raw.startsWith('ANGLE (') && raw.endsWith(')')) {
            const innerParts = raw.slice(7, -1).split(/,\s*/);
            gpuRendererName = (innerParts[1] || innerParts[0] || raw).trim();
          } else {
            gpuRendererName = raw;
          }
        }
      }
      probeGl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // ignore debug extension restriction
  }
  const forceGpuOverride = new URLSearchParams(window.location.search).get('forceGpu') === '1';
  const isSoftwareRenderer = !forceGpuOverride && /swiftshader|llvmpipe|software|microsoft basic|subzero/i.test(gpuRendererName);

  // Swapchain antialias stays OFF: High/Ultra run hardware WebGL2 2x MSAA inside EffectComposer's HDR FBO,
  // while Low/Medium/CPU bypass MSAA overhead entirely for 2–4x higher FPS!
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
    stencil: false
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = (settings.exposure ?? 106) / 100;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = !isSoftwareRenderer && QUALITY_CONFIG[settings.quality].shadows && settings.shadowQuality !== 'off';
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.28, 5200);

  let dynResScale = 1.0;
  let lastGovCheckMs = performance.now();
  let lastMenuFpsMs = 0;

  // Open World handles declared early so applyRendererQuality can update them live!
  let openWorldScene: OpenWorldSceneHandle | null = null;
  let aerialMapState: Aerial3DMapState = { active: false, centerX: 0, centerZ: 0, zoom: 0.14 };

  const applyCanvasResolution = () => {
    const q = QUALITY_CONFIG[settings.quality];
    const userRes = THREE.MathUtils.clamp((settings.resolutionScale || 100) / 100, 0.70, 1.50);
    const maxAllowedDpr = isSoftwareRenderer ? 0.80 : q.maxDpr;
    const effectiveDpr = THREE.MathUtils.clamp(
      Math.min(window.devicePixelRatio || 1, maxAllowedDpr) * userRes * dynResScale,
      0.55,
      isSoftwareRenderer ? 0.90 : 1.75
    );
    renderer.setPixelRatio(effectiveDpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    postPipeline.setSize(window.innerWidth, window.innerHeight);
  };

  const applyRendererQuality = (resetDyn = true) => {
    if (resetDyn) dynResScale = 1.0;
    const q = QUALITY_CONFIG[settings.quality];
    const sq = settings.shadowQuality || (q.shadows ? String(q.shadowMapSize) as '1024' | '2048' : 'off');
    renderer.shadowMap.enabled = !isSoftwareRenderer && sq !== 'off';
    renderer.shadowMap.type = !isSoftwareRenderer && settings.quality !== 'medium'
      ? THREE.PCFShadowMap
      : THREE.BasicShadowMap;
    postPipeline.rebuild(settings.quality, settings.smaaEnabled);
    postPipeline.setExposure((settings.exposure ?? 106) / 100);
    showroom.applyQuality(settings.quality, sq, settings.reflectionQuality);
    openWorldScene?.applyShadowQuality(sq);
    applyCanvasResolution();
  };

  const postPipeline = new PostProcessPipeline(renderer, scene, camera, settings.quality, isSoftwareRenderer);
  const showroom = new ShowroomStage(scene, camera, canvas, isSoftwareRenderer);
  applyRendererQuality();

  // Preload all 3D GLB Supercars, F1, PBR textures, and Environment Maps
  loadFill.style.width = '38%';
  loadStatus.textContent = 'CARICAMENTO 17 SUPERCAR 3D & MOTORI AUDIO...';
  await fh6Assets.preloadAll(renderer);
  showroom.enhanceWithLoadedAssets(settings.season || 'autumn');
  loadFill.style.width = '88%';
  loadStatus.textContent = 'PREPARAZIONE HORIZON VALLEY EXPANDED (5.5 × 5.5 KM · 10 BIOMI)...';

  // Active gameplay state
  let appState: AppState = 'menu';
  let paused = false;
  let activeCamIdx = 0;
  let camPosSmooth = new THREE.Vector3();
  let camLookSmooth = new THREE.Vector3();
  let physAccum = 0;
  let sessionClock = 0;

  // FPS tracker
  let fpsSmooth = 60;
  let frameMsSmooth = 16.6;

  // Open World handles (openWorldScene declared above)
  let trafficMgr: OpenWorldTrafficManager | null = null;
  let smashMgr: SmashablesManager | null = null;
  let owEvents: OpenWorldEventController | null = null;
  let gpsRoute: THREE.Vector3[] = [];
  let onlineMapPlayers: OnlineMapPlayer[] = [];
  let nearbyRival: { id: string; name: string; speedKmh: number; isHuman: boolean } | null = null;

  // Classic GP handles
  let activeTrack: TrackData | null = null;
  let gpCars: CarState[] = [];
  let gpVisuals = new Map<string, F1CarVisual>();
  let gpStartPhase: 'lights' | 'racing' | 'finished' = 'racing';
  let gpStartTimer = 0;
  let gpLightsLit = 0;
  let gpSessionBest: SessionBestSectors = { sectors: [Infinity, Infinity, Infinity] };
  let lastGpTrackId = 'monza';
  let lastGpMode: GameMode = 'quick_race';

  // Active player + remote cars (shared cleanly)
  let playerCar: CarState | null = null;
  let playerVisual: F1CarVisual | null = null;
  const remoteCars = new Map<string, { state: CarState; visual: F1CarVisual; teamId: string }>();
  let vfx: VFXManager | null = null;
  let lastBrakePopCheck = 0;

  const getCustomBuildOpts = (team: TeamConfig, isPlayer: boolean): BuildCarOptions => {
    const upg = career.getUpgrades(team.id);
    const spec = computeEffectiveCarSpec(team, upg);
    const effectiveQuality = isSoftwareRenderer ? 'low' : settings.quality;
    const useEnv = !isSoftwareRenderer && isPlayer && settings.quality !== 'low' && settings.reflectionQuality !== 'off';
    return {
      isPlayer,
      quality: effectiveQuality,
      envMap: useEnv ? (getHorizonEnv() ?? null) : null,
      gameMode: settings.mode,
      customPaintColor: upg.paintColor || '',
      customPaintFinish: upg.paintFinish || 'default',
      customLiveryStyle: upg.liveryStyle || 'stock',
      customRimColor: upg.rimColor || '',
      customPlateText: upg.plateText || 'HORIZON',
      underglowColor: upg.underglowColor || '',
      rideHeightOffsetM: spec.rideHeightOffsetM,
      aeroLevel: upg.aeroLevel,
      exhaustLevel: upg.exhaustLevel
    };
  };

  const refreshShowroomCar = (team: TeamConfig) => {
    const opts = getCustomBuildOpts(team, true);
    showroom.setTeam(team, TIRE_COMPOUNDS[settings.compound].color, opts);
  };

  // UI Subsystems
  const hud = new HorizonHUD();
  const wheelspinUI = new WheelspinOverlayUI(career, sound, () => {
    horizonUI.refreshHeader();
    if (horizonUI.isVisible()) horizonUI.renderActiveTab();
  });

  const blurFocusedControl = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const photoMode = new HorizonPhotoMode(renderer, {
    onTimeOfDayChange: (tod) => {
      settings.timeOfDay = tod;
      openWorldScene?.setTimeOfDay(tod, settings.weather);
    },
    onExposureChange: (exp) => {
      renderer.toneMappingExposure = exp;
    },
    onBeforeCapture: () => {
      renderFrame(0.016);
    },
    onExit: () => {
      input.clearKeys();
      blurFocusedControl();
      renderer.toneMappingExposure = (settings.exposure ?? 106) / 100;
      camera.fov = 62;
      camera.updateProjectionMatrix();
      if (appState !== 'menu') hud.show(appState === 'open_world', settings.hudPreset || 'horizon');
    }
  });

  const snapCameraBehindPlayer = () => {
    if (!playerCar) return;
    camPosSmooth.set(
      playerCar.pos.x - Math.sin(playerCar.yaw) * 7.6,
      playerCar.pos.y + 2.6,
      playerCar.pos.z - Math.cos(playerCar.yaw) * 7.6
    );
    camLookSmooth.set(
      playerCar.pos.x + Math.sin(playerCar.yaw) * 14,
      playerCar.pos.y + 1.0,
      playerCar.pos.z + Math.cos(playerCar.yaw) * 14
    );
    if (playerVisual) {
      updateCarVisuals(playerVisual, playerCar, 0.016, performance.now(), CAM_MODES[activeCamIdx] === 'cockpit', 1.0);
    }
  };

  const mapProjVec = new THREE.Vector3();
  const worldMapUI = new HorizonWorldMapUI(worldNetwork, career, {
    onSetGps: (x, z, label) => {
      if (!playerCar) return;
      gpsRoute = worldNetwork.computeGpsRoute(playerCar.pos.x, playerCar.pos.z, x, z);
      openWorldScene?.setGpsPath(gpsRoute, '#00e5ff');
      hud.showToast({
        title: `GPS IMPOSTATO: ${label}`,
        subtitle: 'PERCORSO CALCOLATO',
        detail: 'Segui la strada illuminata 3D o la minimappa!',
        accentColor: '#00d4ff',
        sound: 'tick'
      }, 3.0);
    },
    onFastTravel: (x, z, costCr) => {
      if (!playerCar) return false;
      if (costCr > 0 && career.profile.credits < costCr) return false;
      if (costCr > 0) {
        career.profile.credits -= costCr;
        career.save();
      }
      const gy = worldNetwork.getGroundHeight(x, z, settings.season || 'autumn');
      resetCarInOpenWorld(playerCar, new THREE.Vector3(x, gy, z), 0);
      snapCameraBehindPlayer();
      gpsRoute = [];
      openWorldScene?.setGpsPath([]);
      sound.playFanfare(false);
      hud.showToast({
        title: 'VIAGGIO RAPIDO COMPLETATO',
        subtitle: costCr === 0 ? 'GRATIS (CARTELLI COMPLETATI)' : `-${costCr.toLocaleString()} CR`,
        detail: 'Benvenuto nella tua nuova destinazione in Horizon Valley!',
        accentColor: '#ffb703',
        sound: 'fanfare'
      }, 3.0);
      return true;
    },
    onStartEvent: (ev: WorldEventDef) => {
      if (!playerCar || !owEvents) return;
      if (ev.type === 'street_scene') {
        settings.timeOfDay = 'night';
        openWorldScene?.setTimeOfDay('night', settings.weather);
      }
      input.clearKeys();
      blurFocusedControl();
      const toast = owEvents.startPortalEvent(ev, playerCar, () => returnToMenu());
      snapCameraBehindPlayer();
      if (toast) hud.showToast(toast, 3.8);
    },
    onBuyOrSelectHouse: (house) => {
      const res = career.buyHouse(house.id);
      if (res.ok) {
        sound.playFanfare(true);
        hud.showToast({
          title: house.name.toUpperCase(),
          subtitle: `PERK ATTIVO: ${house.perkTitle}`,
          detail: res.msg,
          stars: 3,
          accentColor: '#ffb703',
          sound: 'fanfare'
        }, 4.2);
      } else {
        hud.showToast({
          title: 'CREDITI INSUFFICIENTI',
          subtitle: house.name.toUpperCase(),
          detail: res.msg,
          accentColor: '#ef4444',
          sound: 'tick'
        }, 3.2);
      }
      return res;
    },
    onClose: () => {
      input.clearKeys();
      blurFocusedControl();
      aerialMapState.active = false;
      camera.fov = 62;
      camera.updateProjectionMatrix();
      const hudEl = document.getElementById('fh4-hud-overlay');
      if (hudEl) hudEl.style.visibility = '';
      paused = false;
    },
    onAerial3DChange: (st) => {
      aerialMapState = { ...st };
      const hudEl = document.getElementById('fh4-hud-overlay');
      if (hudEl) hudEl.style.visibility = st.active ? 'hidden' : '';
      if (!st.active) {
        camera.fov = 62;
        camera.updateProjectionMatrix();
      }
    },
    project3DToScreen: (wx, wy, wz) => {
      mapProjVec.set(wx, wy, wz).project(camera);
      if (mapProjVec.z > 1) return null;
      return [
        (mapProjVec.x * 0.5 + 0.5) * window.innerWidth,
        (-mapProjVec.y * 0.5 + 0.5) * window.innerHeight
      ];
    }
  });

  const cleanupGameplayScene = () => {
    sound.stopEngine();
    if (playerVisual) {
      scene.remove(playerVisual.root);
      disposeObject3D(playerVisual.root);
      playerVisual = null;
    }
    for (const rc of remoteCars.values()) {
      scene.remove(rc.visual.root);
      disposeObject3D(rc.visual.root);
    }
    remoteCars.clear();
    for (const gv of gpVisuals.values()) {
      scene.remove(gv.root);
      disposeObject3D(gv.root);
    }
    gpVisuals.clear();
    gpCars = [];
    playerCar = null;

    if (trafficMgr) {
      trafficMgr.dispose(scene);
      trafficMgr = null;
    }
    if (smashMgr) {
      smashMgr.dispose(scene);
      smashMgr = null;
    }
    if (openWorldScene) {
      openWorldScene.dispose(scene);
      openWorldScene = null;
    }
    if (activeTrack) {
      scene.remove(activeTrack.group);
      disposeObject3D(activeTrack.group);
      activeTrack = null;
    }
    if (vfx) {
      vfx.dispose(scene);
      vfx = null;
    }
    owEvents = null;
    gpsRoute = [];
    rewind.clear();
    skillChain.state.active = false;
    skillChain.state.baseScore = 0;
  };

  const getHorizonEnv = () =>
    fh6Assets.getOrBuildTrackProbe(renderer, 'monza', settings.weather === 'rain' ? 'rain' : 'dry', [160, 180, 110]) ?? undefined;

  const returnToMenu = () => {
    input.clearKeys();
    blurFocusedControl();
    if (photoMode.active) photoMode.exit();
    if (worldMapUI.isOpen()) worldMapUI.close();
    document.getElementById('fh4-ingame-settings-modal')?.classList.add('hidden');
    cleanupGameplayScene();
    appState = 'menu';
    paused = false;
    hud.hide();
    showroom.setVisible(true, getHorizonEnv(), settings.season || 'autumn');
    refreshShowroomCar(horizonUI.getSelectedTeam());
    horizonUI.show();
  };

  const launchOpenWorld = (opts: { online: boolean; eventId?: string; roomCode?: string }) => {
    input.clearKeys();
    blurFocusedControl();
    sound.init();
    sound.setMuted(settings.audioEnabled === false);
    sound.setMasterVolume(settings.masterVolume);
    sound.setRadioStation(settings.radioStation || 'pulse');

    cleanupGameplayScene();
    showroom.setVisible(false);
    horizonUI.hide();
    appState = 'open_world';
    paused = false;
    sessionClock = 0;
    physAccum = 0;

    const season = settings.season || 'autumn';
    const effectiveQuality = isSoftwareRenderer ? 'low' : settings.quality;
    openWorldScene = buildOpenWorldScene({
      scene,
      network: worldNetwork,
      quality: QUALITY_CONFIG[effectiveQuality],
      season,
      timeOfDay: (settings.timeOfDay || 'day'),
      weather: settings.weather,
      smashedBoards: new Set(career.profile.smashedBoardIds),
      envMap: !isSoftwareRenderer && settings.reflectionQuality !== 'off' ? (getHorizonEnv() ?? null) : null,
      isSoftwareRenderer,
      vegetationDensity: settings.vegetationDensity || 'high',
      shadowQuality: settings.shadowQuality
    });
    scene.environment = null;

    const team = horizonUI.getSelectedTeam();
    const upg = career.getUpgrades(team.id);
    const spec = computeEffectiveCarSpec(team, upg);

    const activeHouse = !opts.eventId ? career.getActiveHouse() : null;
    const spawnX = activeHouse ? activeHouse.x : 0;
    const spawnZ = activeHouse ? activeHouse.z : -32;
    const spawnYaw = activeHouse ? activeHouse.spawnYaw : 0;
    const spawnPos = new THREE.Vector3(spawnX, worldNetwork.getGroundHeight(spawnX, spawnZ, season), spawnZ);

    playerCar = createOpenWorldCarState({
      id: 'player',
      team,
      number: team.number,
      code: mp.driverName.slice(0, 3).toUpperCase(),
      isPlayer: true,
      spawnPos,
      spawnYaw,
      settings
    });
    playerCar.effectiveSpec = spec;
    playerCar.piScore = spec.pi;
    playerCar.piClass = spec.piClass;
    playerCar.customPlateText = upg.plateText;
    playerCar.underglowColor = upg.underglowColor;

    playerVisual = buildF1Car(team, getCustomBuildOpts(team, true));
    scene.add(playerVisual.root);
    updateCarVisuals(playerVisual, playerCar, 0.016, performance.now(), CAM_MODES[activeCamIdx] === 'cockpit');

    trafficMgr = new OpenWorldTrafficManager(scene, worldNetwork, settings.trafficDensity || 'normal');
    smashMgr = new SmashablesManager(scene, worldNetwork, settings.worldDetailDensity || 'high');
    owEvents = new OpenWorldEventController(worldNetwork, openWorldScene, career);
    owEvents.onCountdownBeep = (isGo) => sound.playStartBeep(isGo);
    vfx = new VFXManager(scene, settings.weather, season, !isSoftwareRenderer && settings.quality !== 'low');
    skillChain.configureForCar(career, team.id);

    // Connect Real-Time Horizon Life Open-World Multiplayer Convoy if requested!
    mp.setLocalHorizonAppearance({
      teamId: team.id,
      piClass: spec.piClass,
      piScore: spec.pi,
      paintColor: upg.paintColor,
      paintFinish: upg.paintFinish,
      plateText: upg.plateText
    });
    if (opts.online) {
      if (!mp.isConnected || (opts.roomCode && mp.roomCode !== opts.roomCode)) {
        mp.joinHorizonLife(team.id, season, (settings.timeOfDay || 'day'), settings.weather, opts.roomCode);
      }
    }

    // Snap camera immediately behind player car
    camPosSmooth.set(
      spawnPos.x - Math.sin(spawnYaw) * 8.2,
      spawnPos.y + 3.2,
      spawnPos.z - Math.cos(spawnYaw) * 8.2
    );
    camLookSmooth.set(
      spawnPos.x + Math.sin(spawnYaw) * 10,
      spawnPos.y + 1.0,
      spawnPos.z + Math.cos(spawnYaw) * 10
    );

    // Non-blocking async shader pre-compilation warm-up (eliminates mid-drive compile stutters!)
    const anyRenderer = renderer as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Scene, c: THREE.Camera) => Promise<void> };
    if (typeof anyRenderer.compileAsync === 'function') {
      anyRenderer.compileAsync(scene, camera).catch(() => { /* ignore */ });
    }

    hud.show(true, settings.hudPreset || 'horizon');

    // Immediately launch specific event if selected from Events tab
    if (opts.eventId) {
      const targetEv = worldNetwork.events.find((e) => e.id === opts.eventId);
      if (targetEv) {
        if (targetEv.type === 'street_scene') {
          settings.timeOfDay = 'night';
          openWorldScene.setTimeOfDay('night', settings.weather);
        }
        const toast = owEvents.startPortalEvent(targetEv, playerCar, () => returnToMenu());
        if (toast) hud.showToast(toast, 4.0);
        snapCameraBehindPlayer();
      }
    } else {
      hud.showToast({
        title: opts.online ? `HORIZON LIFE ONLINE (${mp.roomCode})` : 'BENVENUTO IN HORIZON VALLEY',
        subtitle: `STAGIONE: ${season.toUpperCase()} · ${team.shortName} [${spec.piClass} ${spec.pi}]`,
        detail: 'Premi [M] per la Mappa · [SPAZIO] per Driftare · [F] per Modalità Foto!',
        accentColor: opts.online ? '#22c55e' : '#ff1464',
        sound: 'fanfare'
      }, 4.5);
    }
  };

  const launchClassicCircuit = (trackId: string, mode: GameMode) => {
    input.clearKeys();
    blurFocusedControl();
    sound.init();
    sound.setMuted(!settings.audioEnabled);
    sound.setMasterVolume(settings.masterVolume);
    sound.setRadioStation(settings.radioStation || 'pulse');

    cleanupGameplayScene();
    showroom.setVisible(false);
    horizonUI.hide();
    appState = 'circuit';
    paused = false;
    lastGpTrackId = trackId;
    lastGpMode = mode;
    settings.trackId = trackId;
    settings.mode = mode;
    sessionClock = 0;
    physAccum = 0;
    gpSessionBest = { sectors: [Infinity, Infinity, Infinity] };

    const trackCfg = TRACKS.find((t) => t.id === trackId) || TRACKS[0];
    const effectiveQuality = isSoftwareRenderer ? 'low' : settings.quality;
    activeTrack = buildTrack(trackCfg, scene, renderer, settings.weather, effectiveQuality, false);
    if (isSoftwareRenderer) scene.environment = null;
    vfx = new VFXManager(scene, settings.weather, settings.season || 'autumn', !isSoftwareRenderer && settings.quality !== 'low');

    const playerTeam = horizonUI.getSelectedTeam();
    const upg = career.getUpgrades(playerTeam.id);
    const spec = computeEffectiveCarSpec(playerTeam, upg);

    const gridSize = mode === 'time_attack' ? 1 : 10;
    const rivalsPool = TEAMS.filter((t) => t.id !== playerTeam.id);

    for (let i = 0; i < gridSize; i++) {
      const isMe = i === gridSize - 1 || gridSize === 1;
      const t = isMe ? playerTeam : rivalsPool[i % rivalsPool.length];
      const st = createCarState({
        id: isMe ? 'player' : `ai_${i}`,
        team: t,
        number: isMe ? t.number : t.aiNumber,
        code: isMe ? mp.driverName.slice(0, 3).toUpperCase() : t.code,
        isPlayer: isMe,
        gridSlot: i,
        track: activeTrack,
        compound: settings.compound,
        settings
      });
      if (isMe) {
        st.effectiveSpec = spec;
        st.piScore = spec.pi;
        st.piClass = spec.piClass;
        playerCar = st;
      }
      if (mode === 'infection' && i === 0 && !isMe) st.infected = true;
      if (mode === 'cops_robbers') st.copsRole = isMe ? 'COP' : 'ROBBER';

      const vis = buildF1Car(t, isMe ? getCustomBuildOpts(t, true) : { isPlayer: false, quality: effectiveQuality });
      scene.add(vis.root);
      updateCarVisuals(vis, st, 0.016, performance.now(), isMe && CAM_MODES[activeCamIdx] === 'cockpit');
      gpCars.push(st);
      gpVisuals.set(st.id, vis);
      if (isMe) playerVisual = vis;
    }

    if (playerCar) {
      camPosSmooth.set(
        playerCar.pos.x - Math.sin(playerCar.yaw) * 6.8,
        playerCar.pos.y + 2.4,
        playerCar.pos.z - Math.cos(playerCar.yaw) * 6.8
      );
      camLookSmooth.copy(playerCar.pos);
    }

    gpStartPhase = mode === 'time_attack' ? 'racing' : 'lights';
    gpStartTimer = 0;
    gpLightsLit = 0;
    hud.show(false, settings.hudPreset || 'horizon');
    hud.setStartLights(0, false, gpStartPhase === 'lights');
    hud.showToast({
      title: trackCfg.name.toUpperCase(),
      subtitle: `${mode === 'time_attack' ? 'PROVA A TEMPO' : 'GRAN PREMIO · GRIGLIA 10 AUTO'} · ${playerTeam.shortName}`,
      detail: 'Attendi lo spegnimento dei semafori rossi per scattare!',
      accentColor: '#ff1464',
      sound: 'tick'
    }, 3.2);
  };

  // Wire Multiplayer Convoy Realtime Callbacks
  mp.onLobbyUpdated = () => {
    if (horizonUI.isVisible() && horizonUI.activeTab === 'online') horizonUI.renderActiveTab();
  };
  mp.onConvoyWorldSync = (pkt) => {
    settings.season = pkt.season;
    settings.timeOfDay = pkt.timeOfDay;
    settings.weather = pkt.weather;
    openWorldScene?.setSeason(pkt.season);
    openWorldScene?.setTimeOfDay(pkt.timeOfDay, pkt.weather);
    vfx?.setSeason(pkt.season);
  };
  mp.onConvoyH2H = (pkt) => {
    if (appState !== 'open_world' || !playerCar || !owEvents) return;
    if (pkt.targetPeerId === mp.localPeerId || pkt.action === 'accept') {
      const toast = owEvents.startHeadToHead(playerCar, pkt.fromName, 175, pkt.destX, pkt.destZ);
      hud.showToast(toast, 4.0);
    }
  };
  mp.onConvoyDrag = (pkt) => {
    if (appState !== 'open_world' || !playerCar || !owEvents) return;
    const ev = worldNetwork.events.find((e) => e.id === pkt.eventId);
    if (ev) {
      const toast = owEvents.startPortalEvent(ev, playerCar);
      if (toast) {
        toast.subtitle = `DRAG CONVOY AVVIATO DA ${pkt.fromName}`;
        hud.showToast(toast, 3.8);
      }
    }
  };
  mp.onRemoteHorn = (_peerId, name) => {
    sound.playHorn('horn_airhorn');
    if (appState === 'open_world') {
      hud.showToast({ title: `${name} SUONA IL CLACSON!`, subtitle: 'HORIZON LIFE CONVOY', detail: 'Premi [T] per rispondere o [X] per sfidarlo!', accentColor: '#22c55e', sound: 'tick' }, 2.2);
    }
  };

  const triggerNearbyInteraction = () => {
    if (appState !== 'open_world' || !playerCar || !owEvents || paused) return;
    if (owEvents.nearbyHouse) {
      input.clearKeys();
      blurFocusedControl();
      const toast = owEvents.interactNearbyHouse(() => returnToMenu());
      if (toast) {
        hud.showToast(toast, 4.2);
        if (toast.sound === 'barn' || toast.sound === 'fanfare') sound.playFanfare(true);
      }
      return;
    }
    if (owEvents.nearbyPortal) {
      const ev = owEvents.nearbyPortal;
      input.clearKeys();
      blurFocusedControl();
      if (ev.type === 'street_scene') {
        settings.timeOfDay = 'night';
        openWorldScene?.setTimeOfDay('night', settings.weather);
      }
      if ((ev.type === 'drag_quarter' || ev.type === 'drag_half') && mp.isConnected) {
        mp.broadcastDragSync(ev.type);
      }
      const toast = owEvents.startPortalEvent(ev, playerCar, () => returnToMenu());
      snapCameraBehindPlayer();
      if (toast) hud.showToast(toast, 3.8);
    }
  };
  hud.onStartNearbyPortal = triggerNearbyInteraction;

  // Unified Input Manager
  const input = new InputManager({
    onCameraCycle: () => {
      activeCamIdx = (activeCamIdx + 1) % CAM_MODES.length;
    },
    onPause: () => {
      const profModal = document.getElementById('fh4-profile-modal');
      if (profModal && !profModal.classList.contains('hidden')) {
        profModal.classList.add('hidden');
        return;
      }
      const inGameSet = document.getElementById('fh4-ingame-settings-modal');
      if (inGameSet && !inGameSet.classList.contains('hidden')) {
        inGameSet.classList.add('hidden');
        hud.setPaused(true, Boolean(owEvents?.isBusy()));
        return;
      }
      if (photoMode.active) {
        photoMode.exit();
        return;
      }
      if (worldMapUI.isOpen()) {
        worldMapUI.close();
        return;
      }
      if (appState === 'menu') return;
      input.clearKeys();
      blurFocusedControl();
      paused = !paused;
      hud.setPaused(paused, Boolean(owEvents?.isBusy()));
    },
    onReset: () => {
      if (appState === 'open_world' && playerCar) {
        const nr = worldNetwork.findNearestRoad(playerCar.pos.x, playerCar.pos.z);
        if (nr.seg) {
          const gy = worldNetwork.getGroundHeight(nr.seg.x0, nr.seg.z0, settings.season || 'autumn');
          resetCarInOpenWorld(
            playerCar,
            new THREE.Vector3(nr.seg.x0, gy, nr.seg.z0),
            Math.atan2(nr.seg.dirX, nr.seg.dirZ)
          );
          snapCameraBehindPlayer();
        }
      } else if (appState === 'circuit' && playerCar && activeTrack) {
        resetCarOnTrack(playerCar, activeTrack);
      }
    },
    onRewind: () => {
      if (appState === 'menu' || paused || settings.rewindEnabled === false) return;
      if (rewind.trigger(() => hud.setRewinding(false))) {
        hud.setRewinding(true);
      }
    },
    onMapToggle: () => {
      if (appState !== 'open_world' || !playerCar || photoMode.active) return;
      if (worldMapUI.isOpen()) {
        worldMapUI.close();
      } else {
        input.clearKeys();
        blurFocusedControl();
        paused = true;
        const activeRoute = owEvents && owEvents.activeRaceRoute.length > 1 ? owEvents.activeRaceRoute : gpsRoute;
        worldMapUI.open({
          playerX: playerCar.pos.x,
          playerZ: playerCar.pos.z,
          playerYaw: playerCar.yaw,
          season: settings.season || 'autumn',
          gpsRoute: activeRoute,
          onlinePlayers: onlineMapPlayers
        });
      }
    },
    onPhotoMode: () => {
      if (appState === 'menu' || !playerCar || worldMapUI.isOpen()) return;
      if (photoMode.active) {
        photoMode.exit();
      } else {
        input.clearKeys();
        blurFocusedControl();
        hud.hide();
        photoMode.enter(camera, playerCar.pos, playerCar.yaw, settings.timeOfDay || 'day');
      }
    },
    onTelemetryToggle: () => {
      if (appState === 'menu' || photoMode.active) return;
      hud.toggleTelemetry();
    },
    onQuickChat: (slot) => {
      if (appState !== 'open_world' || paused) return;
      const lines = [
        'Seguimi in Horizon Valley!',
        'Bella derapata!',
        'Gara Drag 1/4 di Miglio all’Aeroporto?',
        'Via! Tutti al massimo!'
      ];
      const msg = lines[slot - 1] || lines[0];
      const sender = (career.profile.driverName || mp.driverName || 'PILOTA').toUpperCase();
      hud.showQuickChat(sender, msg);
      if (mp.isConnected) mp.sendChatMessage(msg);
    },
    onInteract: triggerNearbyInteraction,
    onHeadToHead: () => {
      if (appState !== 'open_world' || !playerCar || !owEvents || paused || !nearbyRival) return;
      input.clearKeys();
      const toast = owEvents.startHeadToHead(playerCar, nearbyRival.name, nearbyRival.speedKmh);
      if (nearbyRival.isHuman && mp.isConnected) {
        mp.sendHeadToHeadInvite(nearbyRival.id, 0, -420, 'invite');
      }
      hud.showToast(toast, 4.0);
    },
    onHorn: () => {
      if (appState === 'menu') return;
      sound.playHorn(career.profile.equippedHorn || 'horn_standard');
      mp.triggerLocalHorn();
    },
    onRadioStation: () => {
      const cur = settings.radioStation || 'pulse';
      const next = RADIO_CYCLE[(RADIO_CYCLE.indexOf(cur) + 1) % RADIO_CYCLE.length];
      settings.radioStation = next;
      sound.setRadioStation(next);
      saveSettings(settings);
    }
  });

  // Main Menu UI Controller
  const horizonUI = new HorizonUIController(career, settings, mp, worldNetwork, {
    onSelectCarPreview: (team) => {
      refreshShowroomCar(team);
    },
    onCameraPreset: (preset) => {
      showroom.setCameraPreset(preset);
    },
    onSeasonChange: (season) => {
      showroom.setSeasonTheme(season);
      openWorldScene?.setSeason(season);
      vfx?.setSeason(season);
      mp.broadcastConvoyWorldSync(season, (settings.timeOfDay || 'day'), settings.weather);
      saveSettings(settings);
    },
    onSettingsChanged: () => {
      saveSettings(settings);
      applyRendererQuality(true);
      openWorldScene?.setTimeOfDay(settings.timeOfDay || 'day', settings.weather);
      hud.applyPreset(settings.hudPreset || 'horizon');
      if (appState === 'menu') {
        refreshShowroomCar(horizonUI.getSelectedTeam());
      }
      sound.setMuted(settings.audioEnabled === false);
      sound.setMasterVolume(settings.masterVolume);
    },
    onLaunchOpenWorld: (opts) => launchOpenWorld(opts),
    onLaunchClassicCircuit: (trackId, mode) => launchClassicCircuit(trackId, mode),
    onOpenWheelspin: (mode) => {
      sound.init();
      wheelspinUI.open(mode);
    },
    onRadioChange: (st) => {
      sound.init();
      sound.setRadioStation(st);
    },
    onRequestWebHID: () => input.requestWebHIDWheel(),
    onShowroomRev: () => {
      sound.init();
      sound.setMuted(settings.audioEnabled === false);
      sound.playBackfirePops();
      showroom.triggerForzavistaFlash();
    }
  }, {
    name: gpuRendererName,
    isSoftware: isSoftwareRenderer
  });

  // Pause, Live In-Game Settings & Finish Modal Buttons
  const openInGameSettings = () => {
    const modal = document.getElementById('fh4-ingame-settings-modal');
    const host = document.getElementById('fh4-ingame-settings-host');
    if (!modal || !host) return;
    hud.setPaused(false);
    horizonUI.renderSettingsInto(host, () => {
      hud.applyPreset(settings.hudPreset || 'horizon');
    });
    modal.classList.remove('hidden');
  };

  document.getElementById('fh4-pause-resume')?.addEventListener('click', () => {
    input.clearKeys();
    blurFocusedControl();
    paused = false;
    hud.setPaused(false);
  });
  document.getElementById('fh4-pause-cancel-event')?.addEventListener('click', () => {
    input.clearKeys();
    blurFocusedControl();
    owEvents?.cancelActiveEvent();
    paused = false;
    hud.setPaused(false);
    hud.showToast({
      title: 'EVENTO ANNULLATO',
      subtitle: 'FREE ROAM ATTIVO',
      detail: 'Puoi riavviare qualsiasi evento dai portali o dalla Mappa [M]!',
      accentColor: '#00d4ff',
      sound: 'tick'
    }, 3.0);
  });
  document.getElementById('fh4-pause-settings')?.addEventListener('click', () => {
    openInGameSettings();
  });
  document.getElementById('fh4-ingame-settings-close')?.addEventListener('click', () => {
    document.getElementById('fh4-ingame-settings-modal')?.classList.add('hidden');
    hud.setPaused(true, Boolean(owEvents?.isBusy()));
  });
  document.getElementById('fh4-pause-map')?.addEventListener('click', () => {
    hud.setPaused(false);
    if (appState === 'open_world' && playerCar) {
      const activeRoute = owEvents && owEvents.activeRaceRoute.length > 1 ? owEvents.activeRaceRoute : gpsRoute;
      worldMapUI.open({
        playerX: playerCar.pos.x,
        playerZ: playerCar.pos.z,
        playerYaw: playerCar.yaw,
        season: settings.season || 'autumn',
        gpsRoute: activeRoute,
        onlinePlayers: onlineMapPlayers
      });
    }
  });
  document.getElementById('fh4-pause-photo')?.addEventListener('click', () => {
    input.clearKeys();
    blurFocusedControl();
    paused = false;
    hud.setPaused(false);
    if (playerCar) {
      hud.hide();
      photoMode.enter(camera, playerCar.pos, playerCar.yaw, settings.timeOfDay || 'day');
    }
  });
  document.getElementById('fh4-pause-season')?.addEventListener('click', () => {
    const order: SeasonType[] = ['autumn', 'winter', 'spring', 'summer'];
    const cur = settings.season || 'autumn';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    settings.season = next;
    openWorldScene?.setSeason(next);
    vfx?.setSeason(next);
    mp.broadcastConvoyWorldSync(next, settings.timeOfDay || 'day', settings.weather);
    saveSettings(settings);
    input.clearKeys();
    blurFocusedControl();
    paused = false;
    hud.setPaused(false);
    hud.showToast({ title: `STAGIONE CAMBIATA: ${next.toUpperCase()}`, subtitle: 'HORIZON VALLEY', detail: next === 'winter' ? 'Il Lago Smeraldo ora è ghiacciato e guidabile!' : 'Atmosfera e vegetazione aggiornate in tempo reale!', accentColor: '#00d4ff', sound: 'fanfare' }, 3.5);
  });
  document.getElementById('fh4-pause-wheelspin')?.addEventListener('click', () => {
    sound.init();
    wheelspinUI.open(career.profile.superWheelspins > 0 ? 'super' : 'single');
  });
  document.getElementById('fh4-pause-hub')?.addEventListener('click', () => returnToMenu());

  document.getElementById('fh4-fin-retry')?.addEventListener('click', () => {
    hud.hideFinishModal();
    launchClassicCircuit(lastGpTrackId, lastGpMode);
  });
  document.getElementById('fh4-fin-openworld')?.addEventListener('click', () => {
    hud.hideFinishModal();
    launchOpenWorld({ online: mp.isConnected });
  });
  document.getElementById('fh4-fin-menu')?.addEventListener('click', () => returnToMenu());

  // Zero-allocation scratch vectors for 60-144Hz camera loop (eliminates GC spikes!)
  const camDesiredPosScratch = new THREE.Vector3();
  const camDesiredLookScratch = new THREE.Vector3();

  // Smooth, Render-Interpolated Chase / Hood / Bumper / Cockpit Camera (Zero launch micro-vibration!)
  const updateDrivingCamera = (car: CarState, dt: number, renderAlpha = 1.0) => {
    const camId = CAM_MODES[activeCamIdx];
    const interpAlpha = THREE.MathUtils.clamp(renderAlpha, 0, 1);
    let carX = car.pos.x;
    let carY = car.pos.y;
    let carZ = car.pos.z;
    let carYaw = car.yaw;
    if (car.prevPos && interpAlpha < 0.999 && car.prevPos.distanceToSquared(car.pos) < 400) {
      carX = THREE.MathUtils.lerp(car.prevPos.x, car.pos.x, interpAlpha);
      carY = THREE.MathUtils.lerp(car.prevPos.y, car.pos.y, interpAlpha);
      carZ = THREE.MathUtils.lerp(car.prevPos.z, car.pos.z, interpAlpha);
      const dyaw = Math.atan2(Math.sin(car.yaw - car.prevYaw), Math.cos(car.yaw - car.prevYaw));
      carYaw = car.prevYaw + dyaw * interpAlpha;
    }

    const sinY = Math.sin(carYaw);
    const cosY = Math.cos(carYaw);
    const speedNorm = THREE.MathUtils.clamp(Math.abs(car.speed) / 92, 0, 1);
    const fovMult = THREE.MathUtils.clamp((settings.speedFovIntensity ?? 0) / 100, 0, 1.5);
    const distBoost = speedNorm * 0.75 * fovMult;

    let targetFov = 62 + speedNorm * 12 * fovMult;

    if (camId === 'chase_far') {
      const dist = 7.2 + distBoost;
      const height = 2.4 + (car.airborne ? 0.6 : 0);
      camDesiredPosScratch.set(carX - sinY * dist, carY + height, carZ - cosY * dist);
      camDesiredLookScratch.set(carX + sinY * 10, carY + 1.02, carZ + cosY * 10);
    } else if (camId === 'chase_close') {
      const dist = 5.3 + distBoost * 0.6;
      camDesiredPosScratch.set(carX - sinY * dist, carY + 1.82, carZ - cosY * dist);
      camDesiredLookScratch.set(carX + sinY * 12, carY + 0.9, carZ + cosY * 12);
    } else if (camId === 'hood') {
      camDesiredPosScratch.set(carX + sinY * 0.55, carY + 1.25, carZ + cosY * 0.55);
      camDesiredLookScratch.set(carX + sinY * 22, carY + 0.85, carZ + cosY * 22);
      targetFov = 68 + speedNorm * 10 * fovMult;
    } else if (camId === 'bumper') {
      camDesiredPosScratch.set(carX + sinY * 2.15, carY + 0.58, carZ + cosY * 2.15);
      camDesiredLookScratch.set(carX + sinY * 26, carY + 0.55, carZ + cosY * 26);
      targetFov = 74 + speedNorm * 10 * fovMult;
    } else {
      camDesiredPosScratch.set(carX - sinY * 0.15, carY + 1.08, carZ - cosY * 0.15);
      camDesiredLookScratch.set(carX + sinY * 24, carY + 0.92, carZ + cosY * 24);
      targetFov = 64 + speedNorm * 8 * fovMult;
    }

    const stiffness = camId === 'chase_far' || camId === 'chase_close' ? 14.0 : 42.0;
    const alpha = 1 - Math.exp(-dt * stiffness);
    camPosSmooth.lerp(camDesiredPosScratch, alpha);
    camLookSmooth.lerp(camDesiredLookScratch, 1 - Math.exp(-dt * 20));

    // Prevent camera from dipping below terrain or elevated decks in Open World!
    if (appState === 'open_world') {
      const groundAtCam = worldNetwork.getGroundHeight(camPosSmooth.x, camPosSmooth.z, settings.season || 'autumn', false, carY);
      if (camPosSmooth.y < groundAtCam + 0.75) camPosSmooth.y = groundAtCam + 0.75;
    }

    camera.position.copy(camPosSmooth);
    camera.lookAt(camLookSmooth);
    if (Math.abs(camera.fov - targetFov) > 0.12) {
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();
    }
  };

  // Sync dynamic remote Open-World Convoy cars with 55m Client Detail Budget & Soft Spring-Damper Collision!
  const syncOpenWorldRemotePeers = (dt: number, nowMs: number) => {
    if (!mp.isConnected || !playerCar) return;

    const activePeerIds = new Set<string>();
    for (const m of mp.members) {
      if (m.peerId === mp.localPeerId) continue;
      activePeerIds.add(m.peerId);
      const snap = mp.getRemoteSnap(m.peerId);
      const desiredTeamId = snap?.carId || m.teamId || 'ferrari';
      let entry = remoteCars.get(m.peerId);

      if (!entry || entry.teamId !== desiredTeamId) {
        if (entry) {
          scene.remove(entry.visual.root);
          disposeObject3D(entry.visual.root);
        }
        const team = TEAMS.find((t) => t.id === desiredTeamId) || TEAMS[0];
        const spawn = snap ? snap.targetPos.clone() : new THREE.Vector3(12, 2.05, -20);
        const st = createOpenWorldCarState({
          id: m.peerId,
          team,
          number: team.number,
          code: m.code,
          isPlayer: false,
          spawnPos: spawn,
          spawnYaw: snap?.targetYaw ?? 0,
          settings
        });
        st.isRemotePlayer = true;
        st.remotePeerId = m.peerId;
        st.driverName = m.name;

        const vis = buildF1Car(team, {
          isPlayer: false,
          quality: settings.quality,
          customPaintColor: snap?.customPaintColor || m.customPaintColor || '',
          customPaintFinish: (snap?.customPaintFinish || m.customPaintFinish || 'default') as BuildCarOptions['customPaintFinish'],
          customPlateText: snap?.plateText || m.plateText || 'CONVOY'
        });
        const tag = createDriverNametagSprite(m.name, '#22c55e', snap?.piClass || m.piClass || 'S1', snap?.piScore || m.piScore || 850);
        vis.root.add(tag);
        scene.add(vis.root);
        entry = { state: st, visual: vis, teamId: desiredTeamId };
        remoteCars.set(m.peerId, entry);
      }

      mp.stepRemoteCar(entry.state, null, dt);

      // Spatial Interest & Client Budget: cull beyond 600m, disable costly exhaust flames beyond 55m!
      const dx = playerCar.pos.x - entry.state.pos.x;
      const dz = playerCar.pos.z - entry.state.pos.z;
      const distSq = dx * dx + dz * dz;
      entry.visual.root.visible = distSq <= 600 * 600;
      if (entry.visual.root.visible) {
        updateCarVisuals(entry.visual, entry.state, dt, nowMs);
        if (distSq > 55 * 55) {
          entry.visual.exhaustCone.visible = false;
        }
      }

      // Soft Spring-Damper Vehicle Separation (prevents harsh high-speed rubber-banding on side-by-side contact!)
      if (distSq < 2.95 * 2.95 && distSq > 0.01 && Math.abs(playerCar.pos.y - entry.state.pos.y) < 2.0) {
        const dist = Math.sqrt(distSq);
        const pen = 2.95 - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        playerCar.pos.x += nx * pen * 0.45;
        playerCar.pos.z += nz * pen * 0.45;
        playerCar.vel.x += nx * pen * 6.5;
        playerCar.vel.z += nz * pen * 6.5;
      }
    }

    // Remove peers who left
    for (const [pid, entry] of remoteCars.entries()) {
      if (!activePeerIds.has(pid)) {
        scene.remove(entry.visual.root);
        disposeObject3D(entry.visual.root);
        remoteCars.delete(pid);
      }
    }
  };

  // Show ready showroom & hide loading overlay
  showroom.setVisible(true, getHorizonEnv(), settings.season || 'autumn');
  refreshShowroomCar(horizonUI.getSelectedTeam());
  loadFill.style.width = '100%';
  setTimeout(() => {
    loadOverlay.classList.add('hidden');
    horizonUI.show();
  }, 160);

  // Check shareable ?room= invite link parameter!
  try {
    const url = new URL(window.location.href);
    const invCode = url.searchParams.get('room');
    if (invCode) {
      mp.joinRoom(invCode, horizonUI.getSelectedTeam().id, settings.compound);
      horizonUI.setTab('online');
    }
  } catch {
    // ignore
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    applyRendererQuality();
  });

  // Accurate full-frame GPU stats even when EffectComposer runs multiple passes
  renderer.info.autoReset = false;
  let lastFrameCalls = 0;
  let lastFrameTriangles = 0;
  const renderFrame = (dtSec: number) => {
    renderer.info.reset();
    if (!isSoftwareRenderer && QUALITY_CONFIG[settings.quality].postProcessing) {
      postPipeline.render(dtSec);
    } else {
      renderer.render(scene, camera);
    }
    lastFrameCalls = renderer.info.render.calls;
    lastFrameTriangles = renderer.info.render.triangles;
  };

  // Expose lightweight debug, benchmark & studio thumbnail capture hook on window
  (window as unknown as Record<string, unknown>).__apexDebug = {
    getState: () => ({
      appState,
      quality: settings.quality,
      season: settings.season,
      gpuRenderer: gpuRendererName,
      isSoftwareRenderer,
      fps: Number(fpsSmooth.toFixed(1)),
      frameMs: Number(frameMsSmooth.toFixed(2)),
      drawCalls: lastFrameCalls,
      triangles: lastFrameTriangles,
      credits: career.profile.credits,
      level: career.profile.level,
      ownedCars: career.profile.ownedCarIds.length,
      totalCars: TEAMS.length,
      allCarIds: TEAMS.map((t) => t.id),
      playerPos: playerCar ? { x: Number(playerCar.pos.x.toFixed(1)), y: Number(playerCar.pos.y.toFixed(1)), z: Number(playerCar.pos.z.toFixed(1)) } : null,
      speedKmh: playerCar ? Math.round(Math.abs(playerCar.speed) * 3.6) : 0,
      onlineCount: mp.isConnected ? mp.members.length : 0
    }),
    _internals: () => ({ renderer, scene, camera, showroom, postPipeline }),
    setQuality: (q: GameSettings['quality']) => {
      settings.quality = q;
      applyRendererQuality(true);
      if (appState === 'menu') refreshShowroomCar(horizonUI.getSelectedTeam());
      if (horizonUI.isVisible()) horizonUI.renderActiveTab();
    },
    setSeason: (sn: SeasonType) => {
      settings.season = sn;
      showroom.setSeasonTheme(sn);
      openWorldScene?.setSeason(sn);
      vfx?.setSeason(sn);
      if (horizonUI.isVisible()) horizonUI.renderActiveTab();
    },
    setWeather: (w: WeatherType) => {
      settings.weather = w;
      openWorldScene?.setTimeOfDay(settings.timeOfDay || 'day', w);
      if (horizonUI.isVisible()) horizonUI.renderActiveTab();
    },
    setTimeOfDay: (tod: TimeOfDayType) => {
      settings.timeOfDay = tod;
      openWorldScene?.setTimeOfDay(tod, settings.weather);
      if (horizonUI.isVisible()) horizonUI.renderActiveTab();
    },
    setTab: (tab: Parameters<HorizonUIController['setTab']>[0]) => horizonUI.setTab(tab),
    openWheelspin: (mode: 'single' | 'super' = 'super') => wheelspinUI.open(mode),
    spinWheel: (mode: 'single' | 'super' = 'super') => wheelspinUI.triggerSpin(mode),
    closeWheelspin: () => wheelspinUI.close(),
    launchOpenWorld: (online = false, eventId?: string) => launchOpenWorld({ online, eventId }),
    launchCircuit: (trackId = 'monza') => launchClassicCircuit(trackId, 'quick_race'),
    toggleMap: () => {
      if (appState === 'open_world' && playerCar) {
        if (worldMapUI.isOpen()) worldMapUI.close();
        else worldMapUI.open({
          playerX: playerCar.pos.x,
          playerZ: playerCar.pos.z,
          playerYaw: playerCar.yaw,
          season: settings.season || 'autumn',
          gpsRoute,
          onlinePlayers: onlineMapPlayers
        });
      }
    },
    togglePhotoMode: () => {
      if (playerCar) {
        if (photoMode.active) photoMode.exit();
        else { hud.hide(); photoMode.enter(camera, playerCar.pos, playerCar.yaw, settings.timeOfDay || 'day'); }
      }
    },
    setMapLayer: (layer: 'road' | 'sputnik' | 'aerial3d') => worldMapUI.setLayerMode(layer),
    setHudPreset: (preset: 'horizon' | 'classic' | 'f1' | 'minimal') => {
      settings.hudPreset = preset;
      hud.applyPreset(preset);
      saveSettings(settings);
    },
    openPauseSettings: () => {
      if (appState !== 'menu') {
        paused = true;
        openInGameSettings();
      }
    },
    toggleTelemetry: () => hud.toggleTelemetry(),
    buyAeroAndExhaust: () => {
      const team = horizonUI.getSelectedTeam();
      const upg = career.getUpgrades(team.id);
      upg.aeroLevel = 2;
      upg.exhaustLevel = 2;
      career.save();
      refreshShowroomCar(team);
      if (horizonUI.isVisible()) horizonUI.renderActiveTab();
    },
    setThumbStudio: (carId: string, bgHex = '#000000') => {
      thumbStudioLock = true;
      const team = TEAMS.find((t) => t.id === carId) || TEAMS[0];
      horizonUI.hide();
      hud.hide();
      appState = 'menu';
      settings.quality = 'medium';
      applyRendererQuality();
      showroom.setVisible(true, getHorizonEnv(), 'autumn');
      showroom.setReflectorEnabled(false);
      refreshShowroomCar(team);
      // Hide Pavilion arches & stage scenery so ONLY the 3D vehicle + studio lights render!
      showroom.group.children.forEach((ch) => {
        if ((ch as THREE.Light).isLight) {
          ch.visible = true;
        } else if (ch.name === 'showroom_turntable') {
          ch.visible = true;
          ch.rotation.set(0, 0, 0);
          ch.children.forEach((sub) => {
            sub.visible = sub.type === 'Group';
          });
        } else {
          ch.visible = false;
        }
      });
      scene.background = new THREE.Color(bgHex);
      scene.fog = null;
      const isF1 = !team.vehicleModelId || team.vehicleModelId === 'f1_gp';
      camera.fov = 30;
      camera.position.set(isF1 ? 4.9 : 4.2, isF1 ? 1.55 : 1.48, isF1 ? 4.9 : 4.15);
      camera.lookAt(0, isF1 ? 0.36 : 0.56, 0);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    returnToMenu,
    driveForwardTest: (on: boolean) => {
      if (on) input.keys.add('KeyW');
      else input.keys.delete('KeyW');
    },
    driveReverseTest: (on: boolean) => {
      if (on) input.keys.add('KeyS');
      else input.keys.delete('KeyS');
    },
    teleportAlpine: () => {
      if (playerCar) {
        const y = worldNetwork.getGroundHeight(-110, 420, settings.season || 'autumn');
        resetCarInOpenWorld(playerCar, new THREE.Vector3(-110, y, 420), -0.45);
      }
    },
    teleportTo: (x: number, z: number, yaw = 0, yOverride?: number) => {
      if (!playerCar || !playerVisual) return null;
      const y = yOverride !== undefined ? yOverride : worldNetwork.getGroundHeight(x, z, settings.season || 'autumn', false, yOverride ?? -999);
      resetCarInOpenWorld(playerCar, new THREE.Vector3(x, y, z), yaw);
      camPosSmooth.set(x - Math.sin(yaw) * 7.8, y + 2.6, z - Math.cos(yaw) * 7.8);
      camLookSmooth.set(x + Math.sin(yaw) * 14, y + 1.1, z + Math.cos(yaw) * 14);
      updateCarVisuals(playerVisual, playerCar, 0.016, performance.now(), false, 1.0);
      openWorldScene?.update(0.016, playerCar.pos);
      updateDrivingCamera(playerCar, 0.5, 1.0);
      renderFrame(0.016);
      return { x: playerCar.pos.x, y: playerCar.pos.y, z: playerCar.pos.z };
    },
    teleportDowntown: () => {
      if (!playerCar) return;
      const y = worldNetwork.getGroundHeight(1880, -180, settings.season || 'autumn');
      resetCarInOpenWorld(playerCar, new THREE.Vector3(1880, y, -180), 0.08);
      camPosSmooth.set(1880 - 1.2, y + 3.2, -180 - 9.5);
      camLookSmooth.set(1880 + 4, y + 4.5, -180 + 45);
      openWorldScene?.update(0.016, playerCar.pos);
    },
    teleportParkingRoof: () => {
      if (!playerCar) return;
      resetCarInOpenWorld(playerCar, new THREE.Vector3(GARAGE_CENTER_X + 20, GARAGE_ROOF_Y, GARAGE_CENTER_Z + 18), -Math.PI * 0.5);
      camPosSmooth.set(GARAGE_CENTER_X + 30, GARAGE_ROOF_Y + 3.2, GARAGE_CENTER_Z + 18);
      camLookSmooth.set(GARAGE_CENTER_X - 40, GARAGE_ROOF_Y + 1.0, GARAGE_CENTER_Z + 18);
      openWorldScene?.update(0.016, playerCar.pos);
    },
    teleportBridge: () => {
      if (!playerCar) return;
      resetCarInOpenWorld(playerCar, new THREE.Vector3(240, 22.0, -2092), Math.PI * 0.5);
      camPosSmooth.set(229, 25.4, -2092);
      camLookSmooth.set(420, 24.5, -2092);
      openWorldScene?.update(0.016, playerCar.pos);
    },
    teleportRedCanyon: () => {
      if (!playerCar) return;
      const y = worldNetwork.getGroundHeight(-1840, 85, settings.season || 'autumn');
      resetCarInOpenWorld(playerCar, new THREE.Vector3(-1840, y, 85), Math.PI);
      camPosSmooth.set(-1840, y + 3.2, 95);
      camLookSmooth.set(-1840, y + 4.0, -25);
      openWorldScene?.update(0.016, playerCar.pos);
    },
    teleportStadium: () => {
      if (!playerCar) return;
      resetCarInOpenWorld(playerCar, new THREE.Vector3(STADIUM_CENTER_X, 6.05, STADIUM_CENTER_Z - 125), 0);
      camPosSmooth.set(STADIUM_CENTER_X, 9.6, STADIUM_CENTER_Z - 135);
      camLookSmooth.set(STADIUM_CENTER_X, 9.0, STADIUM_CENTER_Z);
      openWorldScene?.update(0.016, playerCar.pos);
    },
    teleportAlpineTunnel: () => {
      if (!playerCar) return;
      const seg = worldNetwork.segments.find((s) => s.roadId === 'alpine_pass' && s.isTunnel);
      if (!seg) return;
      const mx = (seg.x0 + seg.x1) * 0.5;
      const my = (seg.y0 + seg.y1) * 0.5;
      const mz = (seg.z0 + seg.z1) * 0.5;
      const yaw = Math.atan2(seg.dirX, seg.dirZ);
      resetCarInOpenWorld(playerCar, new THREE.Vector3(mx, my, mz), yaw);
      camPosSmooth.set(mx - Math.sin(yaw) * 7.5, my + 2.4, mz - Math.cos(yaw) * 7.5);
      camLookSmooth.set(mx + Math.sin(yaw) * 18, my + 1.2, mz + Math.cos(yaw) * 18);
      openWorldScene?.update(0.016, playerCar.pos);
    },
    teleportToNearestSmashable: () => {
      if (!playerCar || !smashMgr) return null;
      const prop = smashMgr.getNearestIntactProp(playerCar.pos.x, playerCar.pos.z);
      if (!prop) return null;
      resetCarInOpenWorld(playerCar, new THREE.Vector3(prop.x, prop.y, prop.z - 8), 0);
      return prop;
    },
    buyHouseTest: (houseId: string) => {
      career.profile.credits = Math.max(career.profile.credits, 500000);
      const res = career.buyHouse(houseId);
      return { ...res, fastTravelCost: career.getFastTravelCost(), ownedHouses: career.profile.ownedHouseIds };
    },
    triggerPoliceTest: () => {
      if (!playerCar || !trafficMgr) return false;
      return trafficMgr.triggerPolicePursuit(playerCar, 1, settings.season || 'autumn');
    },
    teleportNearPortal: (eventId: string) => {
      if (!playerCar || !owEvents) return null;
      const ev = worldNetwork.events.find((e) => e.id === eventId);
      if (!ev) return null;
      const y = worldNetwork.getGroundHeight(ev.x, ev.z, settings.season || 'autumn');
      resetCarInOpenWorld(playerCar, new THREE.Vector3(ev.x - Math.sin(ev.yaw) * 4, y, ev.z - Math.cos(ev.yaw) * 4), ev.yaw);
      owEvents.update(0.016, playerCar, 1.0);
      snapCameraBehindPlayer();
      openWorldScene?.update(0.016, playerCar.pos);
      return { id: ev.id, name: ev.name, nearbyPortalId: owEvents.nearbyPortal?.id || null };
    },
    getVisualTerrainHeight: (x: number, z: number) => worldNetwork.sampleVisualTerrainHeight(x, z),
    getV30State: () => ({
      pos: playerCar ? { x: Number(playerCar.pos.x.toFixed(1)), y: Number(playerCar.pos.y.toFixed(1)), z: Number(playerCar.pos.z.toFixed(1)) } : null,
      yaw: playerCar ? Number(playerCar.yaw.toFixed(4)) : 0,
      inTunnel: Boolean(playerCar?.inTunnel),
      surfaceType: playerCar?.surfaceType || null,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      smashedProps: career.profile.stats.smashedPropsTotal || 0,
      smashTotalCatalog: smashMgr?.getTotalCount() || 0,
      fastTravelCost: career.getFastTravelCost(),
      policeHeat: trafficMgr?.getPoliceHeat() || 0,
      activeEvent: owEvents?.activeHud?.title || null,
      controlsLocked: Boolean(owEvents?.controlsLocked),
      countdownText: owEvents?.activeHud?.countdownText || null,
      nearbyPortalId: owEvents?.nearbyPortal?.id || null,
      eventsCount: worldNetwork.events.length,
      boardsCount: worldNetwork.bonusBoards.length,
      barnsCount: worldNetwork.barnFinds.length,
      housesCount: worldNetwork.houses.length,
      obstaclesCount: worldNetwork.obstacles.length,
      skillActive: skillChain.state.active,
      skillScore: Math.round(skillChain.state.baseScore),
      skillLabel: skillChain.state.lastSkillLabel
    }),
    stepPhysicsSim: (seconds: number) => {
      if (appState !== 'open_world' || !playerCar || !owEvents) return null;
      const season = settings.season || 'autumn';
      const weatherWet = settings.weather === 'rain';
      const queryFn = (x: number, z: number, y: number) =>
        worldNetwork.queryWorld(x, z, y, season, weatherWet);
      const step = GAME_CONSTANTS.FIXED_DT;
      const steps = Math.max(1, Math.round(seconds / step));
      for (let i = 0; i < steps; i++) {
        input.applyToPlayer(playerCar, step, settings);
        stepOpenWorldCarPhysics(playerCar, queryFn, settings, step, owEvents.controlsLocked);
        owEvents.update(step, playerCar, 1.0);
        if (smashMgr) {
          const hit = smashMgr.update(step, playerCar);
          if (hit) {
            career.profile.stats.smashedPropsTotal = (career.profile.stats.smashedPropsTotal || 0) + hit.count;
            skillChain.addSkill(hit.label, hit.points, playerCar.team.id, career);
          }
        }
      }
      if (playerVisual) {
        updateCarVisuals(playerVisual, playerCar, step, performance.now(), false, 1.0);
        updateDrivingCamera(playerCar, 0.25, 1.0);
      }
      const visH = worldNetwork.sampleVisualTerrainHeight(playerCar.pos.x, playerCar.pos.z);
      return {
        signedSpeedKmh: Math.round(playerCar.speed * 3.6),
        absSpeedKmh: Math.round(Math.abs(playerCar.speed) * 3.6),
        gear: playerCar.gear,
        yaw: Number(playerCar.yaw.toFixed(4)),
        steerInput: Number(playerCar.steerInput.toFixed(3)),
        throttleInput: Number(playerCar.throttleInput.toFixed(3)),
        clutchInput: Number((playerCar.clutchInput ?? 0).toFixed(3)),
        controlsLocked: owEvents.controlsLocked,
        countdownText: owEvents.activeHud?.countdownText || null,
        activeRaceRouteLen: owEvents.activeRaceRoute.length,
        inTunnel: Boolean(playerCar.inTunnel),
        smashedProps: career.profile.stats.smashedPropsTotal || 0,
        x: Number(playerCar.pos.x.toFixed(2)),
        y: Number(playerCar.pos.y.toFixed(3)),
        z: Number(playerCar.pos.z.toFixed(2)),
        visualTerrainH: visH !== null ? Number(visH.toFixed(3)) : null
      };
    },
    driftTest: (on: boolean) => {
      if (on) { input.keys.add('KeyW'); input.keys.add('KeyA'); input.keys.add('Space'); }
      else { input.keys.delete('KeyW'); input.keys.delete('KeyA'); input.keys.delete('Space'); }
    }
  };

  // Zero-allocation 3D -> Screen-Space Sun Projection for FH6 Golden-Hour Sun God-Rays & Anamorphic Glint
  const sunWorldScratch = new THREE.Vector3();
  const camFwdScratch = new THREE.Vector3();
  const sunScreenOut = { x: 0.5, y: 0.75, vis: 0.0 };
  const computeSunScreen = (sunDir: THREE.Vector3, strength = 1.0) => {
    camera.getWorldDirection(camFwdScratch);
    const alignment = camFwdScratch.dot(sunDir);
    if (alignment <= 0.12 || strength <= 0.01) {
      sunScreenOut.vis = 0.0;
      return sunScreenOut;
    }
    sunWorldScratch.copy(camera.position).addScaledVector(sunDir, 900).project(camera);
    sunScreenOut.x = sunWorldScratch.x * 0.5 + 0.5;
    sunScreenOut.y = sunWorldScratch.y * 0.5 + 0.5;
    const visRamp = THREE.MathUtils.smoothstep(alignment, 0.12, 0.52);
    const edgeFade = 1.0 - THREE.MathUtils.smoothstep(Math.max(Math.abs(sunWorldScratch.x), Math.abs(sunWorldScratch.y)), 1.05, 1.45);
    sunScreenOut.vis = visRamp * edgeFade * strength;
    return sunScreenOut;
  };

  // ==================== MAIN 60–144Hz RENDER & 240Hz PHYSICS LOOP ====================
  let lastFrameMs = performance.now();
  let thumbStudioLock = false;

  const tick = (nowMs: number) => {
    requestAnimationFrame(tick);

    const rawDt = (nowMs - lastFrameMs) * 0.001;
    lastFrameMs = nowMs;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    frameMsSmooth += (rawDt * 1000 - frameMsSmooth) * 0.12;
    fpsSmooth = frameMsSmooth > 0.1 ? 1000 / frameMsSmooth : 60;

    if (thumbStudioLock) return;

    // Gentle Adaptive Dynamic Resolution Governor: only intervenes if sustained <22 FPS (never blurs RTX/dedicated GPUs!)
    if (settings.adaptiveFpsGovernor !== false && nowMs - lastGovCheckMs > 2500) {
      lastGovCheckMs = nowMs;
      if (fpsSmooth < 22 && dynResScale > 0.72) {
        dynResScale = Math.max(0.72, Number((dynResScale - 0.06).toFixed(2)));
        applyCanvasResolution();
      } else if (fpsSmooth > 45 && dynResScale < 1.0) {
        dynResScale = Math.min(1.0, Number((dynResScale + 0.08).toFixed(2)));
        applyCanvasResolution();
      }
    }

    const userBloomMult = THREE.MathUtils.clamp((settings.bloomIntensity ?? 100) / 100, 0, 1.5);

    if (appState === 'menu') {
      if (nowMs - lastMenuFpsMs > 450) {
        lastMenuFpsMs = nowMs;
        horizonUI.updateLiveFps(fpsSmooth, frameMsSmooth);
      }
      showroom.update(dt, nowMs);
      if (!isSoftwareRenderer && QUALITY_CONFIG[settings.quality].postProcessing) {
        const s = computeSunScreen(showroom.sunDir, 0.55);
        postPipeline.updateDynamic(0, 0, false, 0.92 * userBloomMult, 0.85, s.x, s.y, s.vis);
      }
      renderFrame(dt);
      return;
    }

    // Photo Mode (Freezes world unless Drone Live mode is toggled!)
    if (photoMode.active) {
      photoMode.applyToCamera(camera, dt);
      if (!photoMode.droneMode) {
        renderFrame(dt);
        return;
      }
    }

    // Live 3D Aerial Satellite World Map Mode ("VISTA 3D LIVE") — sweeps the real 3D camera high above Horizon Valley!
    if (aerialMapState.active && appState === 'open_world' && openWorldScene) {
      const alt = THREE.MathUtils.clamp(125 / Math.max(0.11, aerialMapState.zoom), 120, 960);
      const groundY = worldNetwork.getGroundHeight(aerialMapState.centerX, aerialMapState.centerZ, settings.season || 'autumn');
      camera.fov = 50;
      camera.position.set(aerialMapState.centerX, groundY + alt, aerialMapState.centerZ - alt * 0.42);
      camera.lookAt(aerialMapState.centerX, groundY, aerialMapState.centerZ);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      openWorldScene.update(dt * 0.4, camera.position);
      renderFrame(dt);
      worldMapUI.render();
      return;
    }

    if (paused) {
      renderFrame(dt);
      return;
    }

    const crMult = 1 + computeDifficultyCreditBonus(settings).totalPct / 100;

    // ==================== OPEN WORLD "HORIZON VALLEY" TICK ====================
    if (appState === 'open_world' && playerCar && playerVisual && openWorldScene && owEvents && trafficMgr) {
      const season = settings.season || 'autumn';
      const weatherWet = settings.weather === 'rain';

      if (rewind.active) {
        rewind.update([playerCar], dt);
      } else {
        input.applyToPlayer(playerCar, dt, settings);

        // Fixed 240Hz physics sub-stepping (capped at 5 steps to prevent spiral of death)
        physAccum += dt;
        const step = GAME_CONSTANTS.FIXED_DT;
        let steps = 0;
        const queryFn = (x: number, z: number, y: number) =>
          worldNetwork.queryWorld(x, z, y, season, weatherWet);

        while (physAccum >= step && steps < 5) {
          stepOpenWorldCarPhysics(playerCar, queryFn, settings, step, owEvents.controlsLocked);
          physAccum -= step;
          sessionClock += step;
          steps++;
        }

        // Record Forza 10s Rewind snapshot
        rewind.record([playerCar], sessionClock, dt);

        // Turbo BOV & Backfire Audio triggers
        if (playerCar.throttleInput < 0.15 && lastBrakePopCheck > 0.7 && playerCar.speed > 26) {
          if (playerCar.effectiveSpec?.turboType && playerCar.effectiveSpec.turboType !== 'none') {
            sound.playTurboFlutter();
          }
          if (playerCar.effectiveSpec?.backfireEnabled) {
            sound.playBackfirePops();
          }
        }
        lastBrakePopCheck = playerCar.throttleInput;
      }

      const owRenderAlpha = rewind.active ? 1.0 : THREE.MathUtils.clamp(physAccum / GAME_CONSTANTS.FIXED_DT, 0, 1);
      updateCarVisuals(playerVisual, playerCar, dt, nowMs, CAM_MODES[activeCamIdx] === 'cockpit', owRenderAlpha);
      openWorldScene.update(dt, playerCar.pos);

      // Update 650+ Destructible Roadside Smashables (Cones, Bollards, Fences, Cacti — 4 Draw Calls!)
      if (smashMgr && !rewind.active) {
        const smashHit = smashMgr.update(dt, playerCar);
        if (smashHit) {
          career.profile.stats.smashedPropsTotal = (career.profile.stats.smashedPropsTotal || 0) + smashHit.count;
          skillChain.addSkill(smashHit.label, smashHit.points, playerCar.team.id, career);
          sound.playSmashCrunch(smashHit.primaryKind);
          const plDone = career.checkPlaylistProgress();
          if (plDone.length > 0) {
            hud.showToast({
              title: `SFIDA COMPLETATA: ${plDone[0].title}`,
              subtitle: 'FESTIVAL PLAYLIST',
              detail: `+${plDone[0].rewardCR.toLocaleString('it-IT')} CR · +${plDone[0].rewardFP} FP`,
              accentColor: '#fbbf24',
              sound: 'fanfare'
            }, 3.6);
          }
        }
      }

      // Update Civilian Traffic + 10 Free-Roam Drivatars + Optional Free-Roam Police Interceptors
      const policeEnabled = settings.policePursuitEnabled !== false;
      const trafEv = trafficMgr.update(dt, playerCar, !rewind.active, policeEnabled, owEvents.isBusy(), season);
      sound.setPolicePursuitAudio(trafEv.policeState.sirenIntensity01);
      if (trafEv.nearMisses > 0) {
        skillChain.addSkill('SFIORAMENTO VELOCE', 650 * trafEv.nearMisses, playerCar.team.id, career);
      }
      if (trafEv.collisions > 0) {
        sound.playImpact(0.65);
        skillChain.breakChain();
      }
      if (trafEv.policeResult) {
        const pr = trafEv.policeResult;
        if (pr.kind === 'started') {
          hud.showToast({
            title: `INSEGUIMENTO POLIZIA · HEAT ${pr.heat}`,
            subtitle: 'HORIZON INTERCEPTOR ALLERTATI',
            detail: 'Semina le volanti oltre 340m per incassare il bonus fuga!',
            accentColor: '#ef4444',
            sound: 'tick'
          }, 4.2);
        } else if (pr.kind === 'escaped') {
          career.profile.stats.policeEscapes = (career.profile.stats.policeEscapes || 0) + 1;
          career.addCreditsAndXP(pr.rewardCr, 1200 * pr.heat, playerCar.team.id);
          sound.playFanfare(true);
          hud.showToast({
            title: 'INSEGUIMENTO SEMINATO!',
            subtitle: `FUGA RIUSCITA · HEAT ${pr.heat}`,
            detail: `+${pr.rewardCr.toLocaleString('it-IT')} CR · +${(1200 * pr.heat).toLocaleString('it-IT')} XP`,
            accentColor: '#22c55e',
            sound: 'fanfare'
          }, 4.5);
        } else if (pr.kind === 'busted') {
          const fine = Math.abs(pr.rewardCr);
          career.profile.credits = Math.max(0, career.profile.credits - fine);
          career.save();
          sound.playImpact(0.8);
          hud.showToast({
            title: 'FERMATO DALLA POLIZIA',
            subtitle: 'MULTA PER ECCESSO DI VELOCITÀ',
            detail: `-${fine.toLocaleString('it-IT')} CR · Torna in strada più veloce!`,
            accentColor: '#f59e0b',
            sound: 'tick'
          }, 4.0);
        }
      }

      // Live Skill Chain feeding (Drift, Speed, Air Jump)
      const spdKmh = Math.abs(playerCar.speed) * 3.6;
      if (playerCar.lastJumpDistM && playerCar.lastJumpDistM > 14) {
        skillChain.addSkill(`GRANDE SALTO (${Math.round(playerCar.lastJumpDistM)}m)`, Math.round(playerCar.lastJumpDistM * 25), playerCar.team.id, career);
      }
      const banked = skillChain.update(
        dt,
        spdKmh,
        playerCar.driftAngleDeg ?? 0,
        Boolean(playerCar.isDrifting),
        Boolean(playerCar.airborne),
        playerCar.wallImpact,
        career,
        playerCar.team.id
      );
      if (banked.bankedTotal >= 1000) {
        sound.playFanfare(banked.skillPointsEarned > 0);
        hud.showToast({
          title: `CATENA INCASSATA: +${banked.bankedTotal.toLocaleString()} PTS`,
          subtitle: banked.skillPointsEarned > 0 ? `+${banked.skillPointsEarned} PUNTI ABILITÀ (SP)!` : 'ESPERIENZA ABILITÀ',
          detail: `+${Math.round(banked.bankedTotal * 0.08).toLocaleString()} CR · +${Math.round(banked.bankedTotal * 0.05).toLocaleString()} XP`,
          accentColor: '#ffb703',
          sound: 'fanfare'
        }, 3.2);
      }

      // Update Open-World Events, Drag Tree, Bonus Boards, Barn Finds & Player Houses!
      const toasts = owEvents.update(dt, playerCar, crMult);
      for (const t of toasts) {
        hud.showToast(t, 4.2);
        if (t.sound === 'fanfare' || t.sound === 'barn') sound.playFanfare(t.sound === 'barn');
        else if (t.sound === 'board') {
          sound.playFanfare(false);
          if (t.shatterPos) vfx?.emitBonusBoardShatter(t.shatterPos, t.accentColor);
        } else if (t.sound === 'tick') sound.playStartBeep(t.title.includes('VIA'));

        // High-speed (>220 km/h) Speed Trap triggers optional Free-Roam Police Pursuit!
        if (t.speedTrapKmh && t.speedTrapKmh > 220 && policeEnabled && !owEvents.isBusy()) {
          if (trafficMgr.triggerPolicePursuit(playerCar, 1, season)) {
            hud.showToast({
              title: `AUTOVELOX ${t.speedTrapKmh} KM/H — ALLERTA POLIZIA!`,
              subtitle: 'HORIZON INTERCEPTOR ALL’INSEGUIMENTO',
              detail: 'Semina le volanti oltre 340m o disattiva in Opzioni → Difficoltà',
              accentColor: '#ef4444',
              sound: 'tick'
            }, 4.2);
          }
        }
      }

      // Multiplayer Convoy Real-Time Sync
      if (mp.isConnected) {
        mp.broadcastLocalTelemetry(playerCar, sessionClock);
        syncOpenWorldRemotePeers(dt, nowMs);
      }

      // Assemble online + Drivatar pins for Minimap & World Map + nearest rival for [X] H2H!
      onlineMapPlayers = [];
      nearbyRival = null;
      let nearestRivalDist = 80;
      for (const [pid, rc] of remoteCars.entries()) {
        onlineMapPlayers.push({
          id: pid,
          name: rc.state.driverName || 'CONVOY',
          piClass: rc.state.piClass || 'S1',
          piScore: rc.state.piScore || 850,
          x: rc.state.pos.x,
          z: rc.state.pos.z,
          isDrivatar: false
        });
        const d = Math.hypot(rc.state.pos.x - playerCar.pos.x, rc.state.pos.z - playerCar.pos.z);
        if (d < nearestRivalDist) {
          nearestRivalDist = d;
          nearbyRival = { id: pid, name: rc.state.driverName || 'CONVOY', speedKmh: 185, isHuman: true };
        }
      }
      for (const ag of trafficMgr.agents) {
        if (!ag.isDrivatar) continue;
        onlineMapPlayers.push({
          id: ag.id,
          name: ag.driverName,
          piClass: ag.piClass,
          piScore: ag.piScore,
          x: ag.pos.x,
          z: ag.pos.z,
          isDrivatar: true
        });
      }
      if (!nearbyRival && trafEv.nearestDrivatar) {
        nearbyRival = {
          id: trafEv.nearestDrivatar.agent.id,
          name: trafEv.nearestDrivatar.agent.driverName,
          speedKmh: Math.round(trafEv.nearestDrivatar.agent.targetSpeedMS * 3.6),
          isHuman: false
        };
      }

      // Update Particles & Audio
      const allVfxCars = [playerCar, ...Array.from(remoteCars.values()).map((r) => r.state)];
      vfx?.updateForCars(allVfxCars, null, settings.weather, playerCar.pos, dt);
      sound.update(playerCar, allVfxCars);

      if (!photoMode.active) {
        updateDrivingCamera(playerCar, dt, owRenderAlpha);
        hud.updateTelemetry({
          player: playerCar,
          settings,
          fps: fpsSmooth,
          frameMs: frameMsSmooth,
          credits: career.profile.credits,
          level: career.profile.level,
          radioLabel: RADIO_LABELS[settings.radioStation || 'pulse'],
          onlineCount: mp.isConnected ? mp.members.length : 1,
          roomCode: mp.isConnected ? mp.roomCode : '',
          skillChain: skillChain.state,
          activeEvent: owEvents.activeHud,
          nearbyPortal: owEvents.nearbyPortal,
          nearbyHouse: owEvents.nearbyHouse,
          nearbyHouseOwned: owEvents.nearbyHouse ? career.isHouseOwned(owEvents.nearbyHouse.id) : false,
          prStuntRecords: career.profile.prStuntRecords,
          policeState: trafEv.policeState,
          nearbyRivalName: nearbyRival?.name || null,
          dt
        });
        const liveMinimapRoute = owEvents.activeRaceRoute.length > 1 ? owEvents.activeRaceRoute : gpsRoute;
        hud.updateOpenWorldMinimap({
          player: playerCar,
          network: worldNetwork,
          season,
          gpsRoute: liveMinimapRoute,
          onlinePlayers: onlineMapPlayers,
          nextCheckpoint: owEvents.getNextCheckpointXZ(),
          routeColor: owEvents.activeRaceRoute.length > 1 ? owEvents.getActiveAccentColor() : '#00e5ff'
        });
      }
    }

    // ==================== CLASSIC GP CIRCUIT TICK ====================
    if (appState === 'circuit' && playerCar && activeTrack) {
      if (gpStartPhase === 'lights') {
        gpStartTimer += dt;
        const lit = Math.min(5, Math.floor(gpStartTimer / 0.72));
        if (lit > gpLightsLit) {
          gpLightsLit = lit;
          sound.playStartBeep(false);
          hud.setStartLights(gpLightsLit, false, true);
        }
        if (gpStartTimer >= 4.2) {
          gpStartPhase = 'racing';
          sound.playStartBeep(true);
          hud.setStartLights(5, true, true);
          setTimeout(() => hud.setStartLights(0, false, false), 1100);
        }
      }

      const raceActive = gpStartPhase === 'racing';

      if (rewind.active) {
        rewind.update(gpCars, dt);
      } else {
        input.applyToPlayer(playerCar, dt, settings);
        physAccum += dt;
        const step = GAME_CONSTANTS.FIXED_DT;
        let steps = 0;
        while (physAccum >= step && steps < 5) {
          for (const c of gpCars) {
            if (!c.isPlayer) updateAIDriver(c, activeTrack, gpCars, raceActive, sessionClock, step);
            stepCarPhysics(c, activeTrack, gpCars, raceActive, sessionClock, settings, gpSessionBest, false, step);
          }
          const cols = resolveCarCollisions(gpCars, settings.damageEnabled ? 1.0 : 0.0);
          for (const col of cols) {
            vfx?.emitCarCollisionVFX(col);
            if (col.involvesPlayer) sound.playImpact(col.intensity);
          }
          physAccum -= step;
          if (raceActive) sessionClock += step;
          steps++;
        }
        rewind.record(gpCars, sessionClock, dt);
      }

      const gpRenderAlpha = rewind.active ? 1.0 : THREE.MathUtils.clamp(physAccum / GAME_CONSTANTS.FIXED_DT, 0, 1);
      const gpCockpit = CAM_MODES[activeCamIdx] === 'cockpit';
      for (const c of gpCars) {
        const vis = gpVisuals.get(c.id);
        if (vis) updateCarVisuals(vis, c, dt, nowMs, c.isPlayer && gpCockpit, gpRenderAlpha);
      }

      // Snap GP directional shadow smoothly around player car
      const sPos = activeTrack.config.sunPos;
      activeTrack.dirLight.position.set(playerCar.pos.x + sPos[0], playerCar.pos.y + sPos[1], playerCar.pos.z + sPos[2]);
      activeTrack.dirLight.target.position.copy(playerCar.pos);
      activeTrack.dirLight.target.updateMatrixWorld();

      vfx?.updateForCars(gpCars, activeTrack, settings.weather, playerCar.pos, dt);
      sound.update(playerCar, gpCars);

      if (!photoMode.active) {
        updateDrivingCamera(playerCar, dt, gpRenderAlpha);
        hud.updateTelemetry({
          player: playerCar,
          settings,
          fps: fpsSmooth,
          frameMs: frameMsSmooth,
          credits: career.profile.credits,
          level: career.profile.level,
          radioLabel: RADIO_LABELS[settings.radioStation || 'pulse'],
          onlineCount: mp.isConnected ? mp.members.length : 1,
          roomCode: mp.isConnected ? mp.roomCode : '',
          dt
        });
        hud.updateClassicGP(gpCars, playerCar, activeTrack);
      }

      // Check GP Race Finish!
      if (playerCar.finished && gpStartPhase === 'racing') {
        gpStartPhase = 'finished';
        const sorted = [...gpCars].sort((a, b) => {
          if (a.finished && b.finished) return a.finishTime - b.finishTime;
          if (a.finished) return -1;
          if (b.finished) return 1;
          return b.raceDistance - a.raceDistance;
        });
        const myPos = sorted.findIndex((c) => c.isPlayer) + 1;
        const baseCr = Math.max(6000, (11 - myPos) * 4200);
        const earnedCr = Math.round(baseCr * crMult);
        const earnedXp = 1400 + Math.max(0, 10 - myPos) * 350;
        const prevWs = career.profile.wheelspins;
        career.profile.stats.racesCompleted++;
        if (myPos === 1) career.profile.stats.wins++;
        if (myPos <= 3) career.profile.stats.podiums++;
        career.profile.forzathonPoints += myPos <= 3 ? 30 : 10;
        career.addCreditsAndXP(earnedCr, earnedXp, playerCar.team.id);
        career.checkPlaylistProgress();
        sound.playFanfare(myPos === 1);

        hud.showFinishModal({
          title: myPos === 1 ? 'VITTORIA GRAN PREMIO!' : `POSIZIONE FINALE: P${myPos}`,
          subtitle: `${activeTrack.config.name} · Bonus Difficoltà +${Math.round((crMult - 1) * 100)}% CR`,
          rows: sorted.map((c, idx) => ({
            pos: idx + 1,
            name: c.isPlayer ? mp.driverName : c.code,
            car: c.team.shortName,
            time: c.finished ? formatTime(c.finishTime) : `+${Math.round(Math.max(0, sorted[0].raceDistance - c.raceDistance))}m`,
            isPlayer: c.isPlayer
          })),
          earnedCr,
          earnedXp,
          wheelspinEarned: career.profile.wheelspins > prevWs
        });
      }
    }

    // Final High-FPS Render Pass with Live FH6 Golden-Hour Sun God-Rays & Granular User Bloom/Shake
    if (!isSoftwareRenderer && QUALITY_CONFIG[settings.quality].postProcessing) {
      const fxMult = THREE.MathUtils.clamp((settings.speedFovIntensity ?? 0) / 100, 0, 1.5);
      const shakeMult = THREE.MathUtils.clamp((settings.cameraShakeIntensity ?? 0) / 100, 0, 1.5);
      const spdNorm = playerCar ? THREE.MathUtils.clamp(Math.abs(playerCar.speed) / 96, 0, 1) * fxMult : 0;
      const shake = playerCar ? Math.max(playerCar.wallImpact, playerCar.carImpact) * shakeMult : 0;
      const isNight = settings.timeOfDay === 'night' || (activeTrack ? activeTrack.skyUniforms.uNightFactor.value > 0.5 : false);
      const weatherSunMult = settings.weather === 'rain' ? 0.25 : settings.weather === 'overcast' ? 0.55 : 1.0;
      let sunX = 0.5;
      let sunY = 0.75;
      let sunVis = 0.0;
      if (!isNight) {
        const activeSunDir = appState === 'open_world' && openWorldScene
          ? openWorldScene.sunDir
          : activeTrack
            ? activeTrack.skyUniforms.uSunDir.value
            : null;
        if (activeSunDir) {
          const s = computeSunScreen(activeSunDir, weatherSunMult);
          sunX = s.x;
          sunY = s.y;
          sunVis = s.vis;
        }
      }
      postPipeline.updateDynamic(spdNorm, shake, isNight, userBloomMult, 1.0, sunX, sunY, sunVis);
    }
    renderFrame(dt);
  };

  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error('[APEX HORIZON 2.0] Boot error:', err);
});
