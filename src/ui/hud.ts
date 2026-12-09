/**
 * APEX HORIZON 2.4 — Ultra-Clean, Zero-Blur, Multi-Style Forza Horizon + Classic Motorsport HUD
 * - 4 Selectable HUD Styles: HORIZON, CLASSICO (Detailed Analog Dial + 15 Shift LEDs + Pedal Bars + G-Force), F1, MINIMALE
 * - Zero artificial Open World Nitro/Boost (DRS bar shown strictly for Classic GP F1 cars!)
 * - Authentic Forza Live Telemetry Drawer ([L]: Power CV, RPM, G-Force, Tire Temp, Slip, Surface Grip)
 * - Forza Link Quick-Chat Convoy Toasts ([1-4])
 * - Rotating Open-World GPS Minimap & Classic GP Timing Tower
 */
import * as THREE from 'three';
import type {
  CarState,
  GameSettings,
  SeasonType,
  SkillChainState,
  TrackData
} from '../core/types';
import {
  HorizonWorldNetwork,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_RADIUS,
  SEA_SHORE_Z,
  getBiomeAt,
  type WorldEventDef,
  type WorldHouseDef
} from '../world/roadNetwork';
import type { ActiveEventHUDState, WorldToastEvent } from '../world/openWorldEvents';
import type { PolicePursuitHUDState } from '../world/trafficAI';
import type { OnlineMapPlayer } from './worldMapUI';
import { getEventPreviewMeta } from '../core/eventCatalog';

export type HudPresetId = 'horizon' | 'classic' | 'f1' | 'minimal';

export function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '--:--.---';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const ms = Math.floor((rem - whole) * 1000);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

const SURFACE_LABELS: Record<string, string> = {
  asphalt: 'ASFALTO',
  wet: 'BAGNATO',
  wet_asphalt: 'BAGNATO',
  dirt: 'STERRATO',
  sand: 'SABBIA',
  grass: 'FUORISTRADA',
  snow: 'NEVE',
  ice: 'GHIACCIO'
};

const BIOME_LABELS: Record<string, string> = {
  festival: 'HORIZON FESTIVAL HUB',
  highway: 'AUTOSTRADA 4 CORSIE',
  airport: 'AEROPORTO & DRAG STRIP',
  alpine: 'PASSO ALPINO 12-TORNANTI',
  port: 'INDUSTRIAL PORT DRIFT',
  lake_rally: 'LAGO SMERALDO RALLY',
  city: 'COASTAL CITY & NEON DOWNTOWN',
  coast: 'COSTA MEDITERRANEA & PONTE',
  canyon: 'RED CANYON & BAJA DESERT',
  stadium: 'HORIZON STUNT STADIUM'
};

const SEASON_LABELS: Record<SeasonType, string> = {
  spring: 'PRIMAVERA',
  summer: 'ESTATE',
  autumn: 'AUTUNNO',
  winter: 'INVERNO'
};

export class HorizonHUD {
  public onStartNearbyPortal?: () => void;

  private root: HTMLElement;
  private pauseModal: HTMLElement;
  private pauseCancelEvBtn: HTMLElement | null;
  private finishModal: HTMLElement;

  // Tachometer & Minimap canvases
  private tachCanvas: HTMLCanvasElement;
  private tachCtx: CanvasRenderingContext2D;
  private miniCanvas: HTMLCanvasElement;
  private miniCtx: CanvasRenderingContext2D;

  // Cached DOM nodes
  private speedEl: HTMLElement;
  private unitEl: HTMLElement;
  private gearEl: HTMLElement;
  private surfaceEl: HTMLElement;
  private drsBarEl: HTMLElement;
  private boostFillEl: HTMLElement;
  private driftPillEl: HTMLElement;
  private biomeEl: HTMLElement;
  private radioEl: HTMLElement;
  private fpsEl: HTMLElement;
  private convoyPillEl: HTMLElement;
  private crMiniEl: HTMLElement;

  // Classic / F1 Detailed HUD nodes
  private rpmLedsWrap: HTMLElement;
  private rpmLedNodes: HTMLElement[] = [];
  private classicPedalsWrap: HTMLElement;
  private thrBarEl: HTMLElement;
  private brkBarEl: HTMLElement;
  private gforceEl: HTMLElement;
  private tireTempEl: HTMLElement;

  // Forza Live Telemetry Drawer ([L])
  private telemetryDrawer: HTMLElement;
  private telemetryOpen = false;
  private telSurfaceEl: HTMLElement;
  private telHpEl: HTMLElement;
  private telRpmEl: HTMLElement;
  private telGEl: HTMLElement;
  private telTempEl: HTMLElement;
  private telThrEl: HTMLElement;
  private telBrkEl: HTMLElement;
  private telSlipEl: HTMLElement;

  // Quick-Chat Toast
  private quickChatEl: HTMLElement;
  private quickChatTimer = 0;

  private skillWrapEl: HTMLElement;
  private skillValEl: HTMLElement;
  private skillMultEl: HTMLElement;
  private skillLabelEl: HTMLElement;
  private skillBarEl: HTMLElement;

  private eventBoxEl: HTMLElement;
  private policeHudEl: HTMLElement;
  private portalPromptEl: HTMLElement;
  private portalCardEl: HTMLElement;
  private countdownOverlayEl: HTMLElement;
  private countdownNumEl: HTMLElement;
  private h2hPromptEl: HTMLElement;
  private rewindBannerEl: HTMLElement;
  private toastEl: HTMLElement;

  // GP Circuit HUD nodes
  private gpTopBarEl: HTMLElement;
  private gpTowerEl: HTMLElement;
  private gpPosEl: HTMLElement;
  private gpLapEl: HTMLElement;
  private gpTimeEl: HTMLElement;
  private gpBestEl: HTMLElement;
  private startLightsEl: HTMLElement;
  private lightPods: HTMLElement[];

  private currentPreset: HudPresetId = 'horizon';
  private isOpenWorldMode = true;

  private lastMiniDrawMs = 0;
  private lastTachDrawMs = 0;
  private lastGpTowerMs = 0;
  private lastFpsDrawMs = 0;
  private lastTelDrawMs = 0;
  private toastTimer = 0;
  private lastSpeedDisp = -1;
  private lastGearDisp = '';
  private lastSurfaceDisp = '';
  private lastUnitDisp = '';
  private lastCrDisp = '';
  private lastRadioDisp = '';
  private lastBiomeDisp = '';
  private lastPortalKey = '';
  private lastPortalCardKey = '';
  private lastCountdownDisp = '';
  private lastH2hKey = '';
  private lastEventHtml = '';
  private lastPoliceHtml = '';

  constructor() {
    this.root = document.getElementById('fh4-hud-overlay')!;
    this.pauseModal = document.getElementById('fh4-pause-modal')!;
    this.pauseCancelEvBtn = document.getElementById('fh4-pause-cancel-event');
    this.finishModal = document.getElementById('fh4-finish-modal')!;

    this.tachCanvas = document.getElementById('fh4-tach-canvas') as HTMLCanvasElement;
    this.tachCtx = this.tachCanvas.getContext('2d')!;
    this.miniCanvas = document.getElementById('fh4-minimap-canvas') as HTMLCanvasElement;
    this.miniCtx = this.miniCanvas.getContext('2d')!;

    this.speedEl = document.getElementById('fh4-hud-speed')!;
    this.unitEl = document.getElementById('fh4-hud-unit')!;
    this.gearEl = document.getElementById('fh4-hud-gear')!;
    this.surfaceEl = document.getElementById('fh4-hud-surface')!;
    this.drsBarEl = document.getElementById('fh4-hud-drs-bar')!;
    this.boostFillEl = document.getElementById('fh4-hud-boost-fill')!;
    this.driftPillEl = document.getElementById('fh4-hud-drift-pill')!;
    this.biomeEl = document.getElementById('fh4-hud-biome')!;
    this.radioEl = document.getElementById('fh4-hud-radio')!;
    this.fpsEl = document.getElementById('fh4-hud-fps')!;
    this.convoyPillEl = document.getElementById('fh4-hud-convoy')!;
    this.crMiniEl = document.getElementById('fh4-hud-cr-mini')!;

    this.rpmLedsWrap = document.getElementById('fh4-rpm-leds')!;
    this.rpmLedsWrap.innerHTML = Array.from({ length: 15 }, (_, i) => {
      const cls = i < 5 ? 'g' : i < 10 ? 'r' : 'b';
      return `<span class="rpm-led ${cls}"></span>`;
    }).join('');
    this.rpmLedNodes = Array.from(this.rpmLedsWrap.querySelectorAll('.rpm-led'));

    this.classicPedalsWrap = document.getElementById('fh4-classic-pedals')!;
    this.thrBarEl = document.getElementById('fh4-hud-thr-bar')!;
    this.brkBarEl = document.getElementById('fh4-hud-brk-bar')!;
    this.gforceEl = document.getElementById('fh4-hud-gforce')!;
    this.tireTempEl = document.getElementById('fh4-hud-tiretemp')!;

    this.telemetryDrawer = document.getElementById('fh4-telemetry-drawer')!;
    this.telSurfaceEl = document.getElementById('fh4-tel-surface')!;
    this.telHpEl = document.getElementById('fh4-tel-hp')!;
    this.telRpmEl = document.getElementById('fh4-tel-rpm')!;
    this.telGEl = document.getElementById('fh4-tel-g')!;
    this.telTempEl = document.getElementById('fh4-tel-temp')!;
    this.telThrEl = document.getElementById('fh4-tel-thr')!;
    this.telBrkEl = document.getElementById('fh4-tel-brk')!;
    this.telSlipEl = document.getElementById('fh4-tel-slip')!;

    this.quickChatEl = document.getElementById('fh4-quickchat-toast')!;

    this.skillWrapEl = document.getElementById('fh4-skill-chain')!;
    this.skillValEl = document.getElementById('fh4-skill-val')!;
    this.skillMultEl = document.getElementById('fh4-skill-mult')!;
    this.skillLabelEl = document.getElementById('fh4-skill-label')!;
    this.skillBarEl = document.getElementById('fh4-skill-bar-fill')!;

    this.eventBoxEl = document.getElementById('fh4-active-event')!;
    this.policeHudEl = document.createElement('div');
    this.policeHudEl.id = 'fh4-police-hud';
    this.policeHudEl.className = 'fh4-police-hud hidden';
    (this.root.querySelector('.fh4-top-center') ?? this.root).appendChild(this.policeHudEl);

    this.portalPromptEl = document.getElementById('fh4-portal-prompt')!;
    this.portalCardEl = document.getElementById('fh4-portal-card')!;
    this.portalCardEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement | null)?.closest('[data-start-portal]') as HTMLElement | null;
      if (btn) {
        btn.blur();
        this.onStartNearbyPortal?.();
      }
    });
    this.countdownOverlayEl = document.getElementById('fh4-countdown-overlay')!;
    this.countdownNumEl = document.getElementById('fh4-cd-num')!;
    this.h2hPromptEl = document.getElementById('fh4-h2h-prompt')!;
    this.rewindBannerEl = document.getElementById('fh4-rewind-banner')!;
    this.toastEl = document.getElementById('fh4-world-toast')!;

    this.gpTopBarEl = document.getElementById('fh4-gp-topbar')!;
    this.gpTowerEl = document.getElementById('fh4-gp-tower')!;
    this.gpPosEl = document.getElementById('fh4-gp-pos')!;
    this.gpLapEl = document.getElementById('fh4-gp-lap')!;
    this.gpTimeEl = document.getElementById('fh4-gp-time')!;
    this.gpBestEl = document.getElementById('fh4-gp-best')!;
    this.startLightsEl = document.getElementById('fh4-start-lights')!;
    this.lightPods = [1, 2, 3, 4, 5].map((i) => document.getElementById(`fh4-light-${i}`)!);
  }

  public show(isOpenWorld: boolean, hudPreset: HudPresetId = 'horizon'): void {
    this.isOpenWorldMode = isOpenWorld;
    this.currentPreset = hudPreset;
    this.root.classList.remove('hidden');
    this.applyPreset(hudPreset);
  }

  public applyPreset(hudPreset: HudPresetId): void {
    this.currentPreset = hudPreset;
    this.root.dataset.preset = hudPreset;
    this.gpTopBarEl.classList.toggle('hidden', this.isOpenWorldMode);
    this.gpTowerEl.classList.toggle('hidden', this.isOpenWorldMode || hudPreset === 'minimal');
    document.getElementById('fh4-minimap-dock')?.classList.toggle('hidden', hudPreset === 'minimal');

    const showDetailed = hudPreset === 'classic' || hudPreset === 'f1';
    this.rpmLedsWrap.classList.toggle('hidden', !showDetailed);
    this.classicPedalsWrap.classList.toggle('hidden', !showDetailed);
    // DRS bar shown ONLY on Classic GP F1 tracks — NEVER artificial Nitro in Open World!
    this.drsBarEl.classList.toggle('hidden', this.isOpenWorldMode);
  }

  public toggleTelemetry(): boolean {
    this.telemetryOpen = !this.telemetryOpen;
    this.telemetryDrawer.classList.toggle('hidden', !this.telemetryOpen);
    return this.telemetryOpen;
  }

  public showQuickChat(sender: string, text: string): void {
    this.quickChatTimer = 3.6;
    this.quickChatEl.innerHTML = `<span class="qc-badge">FORZA LINK</span> <strong>${sender}:</strong> ${text}`;
    this.quickChatEl.classList.remove('hidden');
  }

  public hide(): void {
    this.root.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.finishModal.classList.add('hidden');
    this.telemetryDrawer.classList.add('hidden');
    this.portalCardEl.classList.add('hidden');
    this.countdownOverlayEl.classList.add('hidden');
    this.lastPortalCardKey = '';
    this.lastCountdownDisp = '';
    this.telemetryOpen = false;
  }

  public setPaused(paused: boolean, hasActiveEvent = false): void {
    this.pauseModal.classList.toggle('hidden', !paused);
    this.pauseCancelEvBtn?.classList.toggle('hidden', !hasActiveEvent);
  }

  public setRewinding(rewinding: boolean): void {
    this.rewindBannerEl.classList.toggle('hidden', !rewinding);
  }

  public showToast(ev: WorldToastEvent, durationSec = 4.2): void {
    this.toastTimer = durationSec;
    const starsHtml = ev.stars !== undefined
      ? `<div class="fh4-toast-stars">${'★'.repeat(ev.stars)}${'☆'.repeat(3 - ev.stars)}</div>`
      : '';
    this.toastEl.style.borderLeftColor = ev.accentColor;
    this.toastEl.innerHTML = `
      <div class="fh4-toast-sub" style="color:${ev.accentColor}">${ev.subtitle}</div>
      <div class="fh4-toast-title">${ev.title}</div>
      ${starsHtml}
      ${ev.detail ? `<div class="fh4-toast-detail">${ev.detail}</div>` : ''}
    `;
    this.toastEl.classList.remove('hidden');
  }

  public setStartLights(count: number, go = false, visible = true): void {
    this.startLightsEl.classList.toggle('hidden', !visible);
    this.lightPods.forEach((el, idx) => {
      el.classList.toggle('red', !go && idx < count);
      el.classList.toggle('green', go);
    });
  }

  public showFinishModal(params: {
    title: string;
    subtitle: string;
    rows: Array<{ pos: number; name: string; car: string; time: string; isPlayer: boolean }>;
    earnedCr: number;
    earnedXp: number;
    wheelspinEarned: boolean;
  }): void {
    const titleEl = document.getElementById('fh4-fin-title');
    const subEl = document.getElementById('fh4-fin-sub');
    const rewEl = document.getElementById('fh4-fin-rewards');
    const bodyEl = document.getElementById('fh4-fin-tbody');
    if (titleEl) titleEl.textContent = params.title;
    if (subEl) subEl.textContent = params.subtitle;
    if (rewEl) {
      rewEl.innerHTML = `
        <span class="fh4-rew-pill">+${params.earnedCr.toLocaleString()} CR</span>
        <span class="fh4-rew-pill fh4-rew-cyan">+${params.earnedXp.toLocaleString()} XP</span>
        ${params.wheelspinEarned ? `<span class="fh4-rew-pill fh4-rew-gold">+1 WHEELSPIN GUADAGNATO!</span>` : ''}
      `;
    }
    if (bodyEl) {
      bodyEl.innerHTML = params.rows.map((r) => `
        <tr class="${r.isPlayer ? 'player-row' : ''}">
          <td>P${r.pos}</td>
          <td>${r.name}</td>
          <td>${r.car}</td>
          <td>${r.time}</td>
        </tr>
      `).join('');
    }
    this.finishModal.classList.remove('hidden');
  }

  public hideFinishModal(): void {
    this.finishModal.classList.add('hidden');
  }

  public updateTelemetry(params: {
    player: CarState;
    settings: GameSettings;
    fps: number;
    frameMs: number;
    credits: number;
    level: number;
    radioLabel: string;
    onlineCount: number;
    roomCode: string;
    skillChain?: SkillChainState;
    activeEvent?: ActiveEventHUDState | null;
    nearbyPortal?: WorldEventDef | null;
    nearbyHouse?: WorldHouseDef | null;
    nearbyHouseOwned?: boolean;
    prStuntRecords?: Record<string, { best: number; stars: number }>;
    policeState?: PolicePursuitHUDState | null;
    nearbyRivalName?: string | null;
    dt: number;
  }): void {
    const {
      player, settings, fps, frameMs, credits, level,
      radioLabel, onlineCount, roomCode, skillChain, activeEvent, nearbyPortal,
      nearbyHouse, nearbyHouseOwned, prStuntRecords, policeState, nearbyRivalName, dt
    } = params;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
    }
    if (this.quickChatTimer > 0) {
      this.quickChatTimer -= dt;
      if (this.quickChatTimer <= 0) this.quickChatEl.classList.add('hidden');
    }

    const rawKmh = Math.abs(player.speed) * 3.6;
    const dispSpd = settings.speedUnits === 'mph' ? Math.round(rawKmh * 0.621371) : Math.round(rawKmh);
    if (dispSpd !== this.lastSpeedDisp) {
      this.lastSpeedDisp = dispSpd;
      this.speedEl.textContent = String(dispSpd);
    }
    const unitStr = settings.speedUnits === 'mph' ? 'MPH' : 'KM/H';
    if (unitStr !== this.lastUnitDisp) {
      this.lastUnitDisp = unitStr;
      this.unitEl.textContent = unitStr;
    }

    const gStr = player.gear === -1 ? 'R' : player.gear === 0 ? 'N' : String(player.gear);
    if (gStr !== this.lastGearDisp) {
      this.lastGearDisp = gStr;
      this.gearEl.textContent = gStr;
    }

    const surfStr = SURFACE_LABELS[player.surfaceType || 'asphalt'] || 'ASFALTO';
    if (surfStr !== this.lastSurfaceDisp) {
      this.lastSurfaceDisp = surfStr;
      this.surfaceEl.textContent = surfStr;
    }

    // Only update F1 DRS/ERS bar in Classic GP mode
    if (!this.isOpenWorldMode) {
      this.boostFillEl.style.width = `${Math.max(0, Math.min(100, player.ersEnergy)).toFixed(0)}%`;
    }

    if (player.isDrifting && (player.driftAngleDeg ?? 0) > 8) {
      this.driftPillEl.textContent = `DRIFT ${Math.round(player.driftAngleDeg ?? 0)}°`;
      this.driftPillEl.classList.remove('hidden');
    } else {
      this.driftPillEl.classList.add('hidden');
    }

    const now = performance.now();
    this.fpsEl.classList.toggle('hidden', !settings.showFps);
    if (settings.showFps && now - this.lastFpsDrawMs > 180) {
      this.lastFpsDrawMs = now;
      this.fpsEl.textContent = `${Math.round(fps)} FPS · ${frameMs.toFixed(1)}ms`;
    }

    const crStr = `LV ${level} · ${credits.toLocaleString()} CR`;
    if (crStr !== this.lastCrDisp) {
      this.lastCrDisp = crStr;
      this.crMiniEl.textContent = crStr;
    }
    if (radioLabel !== this.lastRadioDisp) {
      this.lastRadioDisp = radioLabel;
      this.radioEl.textContent = radioLabel;
    }

    if (roomCode) {
      this.convoyPillEl.textContent = `HORIZON LIFE · ${onlineCount} ONLINE · ${roomCode}`;
      this.convoyPillEl.classList.remove('hidden');
    } else {
      this.convoyPillEl.classList.add('hidden');
    }

    // Skill Chain Banner
    if (skillChain && skillChain.active && skillChain.baseScore >= 50) {
      this.skillWrapEl.classList.remove('hidden');
      this.skillValEl.textContent = Math.round(skillChain.baseScore).toLocaleString();
      this.skillMultEl.textContent = `×${skillChain.multiplier.toFixed(1)}`;
      this.skillLabelEl.textContent = `${skillChain.lastSkillLabel}  (+${Math.round(skillChain.baseScore * skillChain.multiplier).toLocaleString()})`;
      const pct = Math.max(0, Math.min(100, (skillChain.timer / Math.max(0.1, skillChain.maxTimer)) * 100));
      this.skillBarEl.style.width = `${pct.toFixed(0)}%`;
    } else {
      this.skillWrapEl.classList.add('hidden');
    }

    // Free-Roam Police Interceptor Pursuit HUD (ONLY visible during active chase!)
    if (policeState && policeState.active) {
      const isBust = policeState.bustProgress01 > 0.05;
      const isEsc = policeState.escapeProgress01 > 0.02;
      const barPct = Math.round((isBust ? policeState.bustProgress01 : policeState.escapeProgress01) * 100);
      const statusText = isBust
        ? 'ATTENZIONE: TI STANNO FERMANDO!'
        : isEsc
          ? `FUGA IN CORSO (${barPct}%) — DISTANZA ${policeState.nearestDistM}m`
          : `INSEGUIMENTO VOLANTE · INTERCEPTOR A ${policeState.nearestDistM}m`;
      const pHtml = `
        <div class="fh4-pol-row">
          <span class="fh4-pol-badge">POLIZIA · HEAT ${policeState.heat}/3</span>
          <span class="fh4-pol-status">${statusText}</span>
        </div>
        <div class="fh4-pol-bar"><div class="fh4-pol-fill ${isBust ? 'bust' : 'escape'}" style="width:${barPct}%"></div></div>
      `;
      if (pHtml !== this.lastPoliceHtml) {
        this.lastPoliceHtml = pHtml;
        this.policeHudEl.innerHTML = pHtml;
      }
      this.policeHudEl.classList.remove('hidden');
    } else if (this.lastPoliceHtml !== '') {
      this.lastPoliceHtml = '';
      this.policeHudEl.classList.add('hidden');
    }

    // Active Event Box + Giant Forza Start Countdown (3 · 2 · 1 · VIA!)
    const cdText = activeEvent?.active && activeEvent.countdownText ? activeEvent.countdownText : '';
    if (cdText !== this.lastCountdownDisp) {
      this.lastCountdownDisp = cdText;
      if (cdText) {
        this.toastTimer = 0;
        this.toastEl.classList.add('hidden');
        this.countdownNumEl.textContent = cdText;
        this.countdownNumEl.classList.toggle('is-go', cdText === 'VIA!');
        this.countdownNumEl.classList.toggle('is-stage', cdText === 'PRONTI');
        // Restart crisp CSS pop animation on each tick
        this.countdownNumEl.style.animation = 'none';
        void this.countdownNumEl.offsetWidth;
        this.countdownNumEl.style.animation = '';
        this.countdownOverlayEl.classList.remove('hidden');
      } else {
        this.countdownOverlayEl.classList.add('hidden');
      }
    }

    if (activeEvent && activeEvent.active) {
      this.eventBoxEl.classList.remove('hidden');
      this.eventBoxEl.style.borderTopColor = activeEvent.accentColor;
      let treeHtml = '';
      if (activeEvent.kind === 'drag' && activeEvent.dragTreeState) {
        const st = activeEvent.dragTreeState;
        treeHtml = `
          <div class="fh4-drag-tree">
            <span class="dt-bulb ${st !== 'off' ? 'white' : ''}"></span>
            <span class="dt-bulb ${st === 'amber1' || st === 'amber2' || st === 'amber3' ? 'amber' : ''}"></span>
            <span class="dt-bulb ${st === 'amber2' || st === 'amber3' ? 'amber' : ''}"></span>
            <span class="dt-bulb ${st === 'amber3' ? 'amber' : ''}"></span>
            <span class="dt-bulb ${st === 'green' ? 'green' : ''}"></span>
          </div>
        `;
      }
      const evHtml = `
        <div class="fh4-ev-hud-head">
          <span>${activeEvent.subtitle}</span>
          <strong>${activeEvent.title}</strong>
        </div>
        ${treeHtml}
        <div class="fh4-ev-hud-metrics">
          <div><span>${activeEvent.primaryMetricLabel}</span><strong>${activeEvent.primaryMetricValue}</strong></div>
          <div><span>${activeEvent.secondaryLabel}</span><strong>${activeEvent.secondaryValue}</strong></div>
        </div>
        <div class="fh4-ev-hud-prog">${activeEvent.progressText}</div>
      `;
      if (evHtml !== this.lastEventHtml) {
        this.lastEventHtml = evHtml;
        this.eventBoxEl.innerHTML = evHtml;
      }
    } else if (this.lastEventHtml !== '') {
      this.lastEventHtml = '';
      this.eventBoxEl.classList.add('hidden');
    }

    // Player House Driveway Prompt (bottom center) OR Right-Side Event Preview Card!
    if (nearbyHouse && !activeEvent?.active) {
      const hKey = `house_${nearbyHouse.id}_${nearbyHouseOwned ? 1 : 0}`;
      if (this.lastPortalKey !== hKey) {
        this.lastPortalKey = hKey;
        this.portalPromptEl.innerHTML = `
          <span class="fh4-keycap" style="background:#ffb703;color:#111">INVIO</span>
          <div>
            <strong>${nearbyHouse.name}</strong>
            <span>${nearbyHouseOwned ? 'IMPOSTA RESIDENZA & APRI HUB' : `ACQUISTA CASA · ${nearbyHouse.priceCR.toLocaleString('it-IT')} CR (${nearbyHouse.perkTitle})`}</span>
          </div>
        `;
      }
      this.portalPromptEl.classList.remove('hidden');
      if (this.lastPortalCardKey !== '') {
        this.lastPortalCardKey = '';
        this.portalCardEl.classList.add('hidden');
      }
    } else if (nearbyPortal && !activeEvent?.active) {
      if (this.lastPortalKey !== '') {
        this.lastPortalKey = '';
        this.portalPromptEl.classList.add('hidden');
      }
      const rec = prStuntRecords?.[nearbyPortal.id];
      const stars = rec?.stars ?? 0;
      const cardKey = `${nearbyPortal.id}_${stars}_${rec?.best ?? ''}`;
      if (this.lastPortalCardKey !== cardKey) {
        this.lastPortalCardKey = cardKey;
        const meta = getEventPreviewMeta(nearbyPortal);
        const starsHtml = '★'.repeat(stars) + '☆'.repeat(3 - stars);
        const isHub = nearbyPortal.type === 'festival_hub';
        const showTargets = !isHub && nearbyPortal.starTargets[2] > 0;
        const unit = nearbyPortal.unit ? ` ${nearbyPortal.unit}` : '';
        const targetsHtml = showTargets ? `
          <div class="fh4-pcard-targets">
            <div class="fh4-pcard-tbox"><span>★ 1 STELLA</span><strong>${nearbyPortal.starTargets[0].toLocaleString('it-IT')}${unit}</strong></div>
            <div class="fh4-pcard-tbox"><span>★★ 2 STELLE</span><strong>${nearbyPortal.starTargets[1].toLocaleString('it-IT')}${unit}</strong></div>
            <div class="fh4-pcard-tbox gold"><span>★★★ 3 STELLE</span><strong>${nearbyPortal.starTargets[2].toLocaleString('it-IT')}${unit}</strong></div>
          </div>
        ` : '';
        const pbHtml = rec ? `<div class="fh4-pcard-pb">TUO RECORD: ${rec.best.toLocaleString('it-IT')}${unit} (${stars}★)</div>` : '';
        const ctaLabel = isHub ? 'APRI FESTIVAL HUB' : 'AVVIA EVENTO';
        this.portalCardEl.style.borderTopColor = meta.accent;
        this.portalCardEl.innerHTML = `
          <div class="fh4-pcard-hero">
            <img src="${meta.photo}" alt="${nearbyPortal.name}" />
            ${!isHub ? `<div class="fh4-pcard-stars">${starsHtml}</div>` : ''}
          </div>
          <div class="fh4-pcard-body">
            <div class="fh4-pcard-title">${nearbyPortal.name}</div>
            <div class="fh4-pcard-desc">${meta.desc}</div>
            ${targetsHtml}
            <div class="fh4-pcard-reward">
              <span>${isHub ? 'SERVIZI' : 'PREMIO 3★'}</span>
              <strong>${meta.rewardText}</strong>
            </div>
            ${pbHtml}
            <button type="button" class="fh4-pcard-cta" data-start-portal="1" style="background:${meta.accent}">
              <span class="fh4-pcard-key">INVIO</span>
              <span>${ctaLabel}</span>
            </button>
          </div>
        `;
      }
      this.portalCardEl.classList.remove('hidden');
    } else {
      if (this.lastPortalKey !== '') {
        this.lastPortalKey = '';
        this.portalPromptEl.classList.add('hidden');
      }
      if (this.lastPortalCardKey !== '') {
        this.lastPortalCardKey = '';
        this.portalCardEl.classList.add('hidden');
      }
    }

    // Head-to-Head Prompt
    if (nearbyRivalName && !activeEvent?.active) {
      if (this.lastH2hKey !== nearbyRivalName) {
        this.lastH2hKey = nearbyRivalName;
        this.h2hPromptEl.innerHTML = `<span class="fh4-keycap">X</span> SFIDA TESTA A TESTA VS <strong>${nearbyRivalName}</strong>`;
      }
      this.h2hPromptEl.classList.remove('hidden');
    } else if (this.lastH2hKey !== '') {
      this.lastH2hKey = '';
      this.h2hPromptEl.classList.add('hidden');
    }

    // Throttled 24Hz Tachometer + Classic/F1 Shift LEDs & Pedals
    if (now - this.lastTachDrawMs > 40) {
      this.lastTachDrawMs = now;
      const maxRpm = player.team.physics.maxRpm ?? 9000;
      const rpmFrac = Math.max(0, Math.min(1, player.rpm / Math.max(1000, maxRpm)));
      this._drawTachometer(player.rpm, maxRpm, player.throttleInput, player.brakeInput);

      if (this.currentPreset === 'classic' || this.currentPreset === 'f1') {
        const litCount = Math.round(Math.max(0, (rpmFrac - 0.32) / 0.68) * 15);
        for (let i = 0; i < 15; i++) {
          this.rpmLedNodes[i].classList.toggle('lit', i < litCount);
        }
        this.thrBarEl.style.width = `${Math.round(player.throttleInput * 100)}%`;
        this.brkBarEl.style.width = `${Math.round(player.brakeInput * 100)}%`;
        const gTot = Math.hypot(player.gLat || 0, player.gLong || 0);
        this.gforceEl.textContent = `${gTot.toFixed(1)}G`;
        this.tireTempEl.textContent = `${Math.round(player.tireTemp || 84)}°C`;
      }
    }

    // Live Forza Telemetry Drawer ([L])
    if (this.telemetryOpen && now - this.lastTelDrawMs > 65) {
      this.lastTelDrawMs = now;
      const maxRpm = player.team.physics.maxRpm ?? 9000;
      const rpmFrac = Math.max(0, Math.min(1, player.rpm / Math.max(1000, maxRpm)));
      const peakHp = player.effectiveSpec?.powerHP ?? Math.round(player.team.physics.icePowerKW * 1.3596);
      const estHp = Math.round(peakHp * Math.max(0.06, player.throttleInput * (0.45 + 0.55 * rpmFrac)));
      const gripPct = player.surfaceType === 'ice' ? 42 : player.surfaceType === 'snow' ? 68 : player.surfaceType === 'sand' ? 74 : player.surfaceType === 'dirt' ? 78 : player.surfaceType === 'grass' ? 64 : player.surfaceType === 'wet' ? 86 : 100;
      this.telSurfaceEl.textContent = `${surfStr} · ${gripPct}% GRIP`;
      this.telHpEl.textContent = `${estHp} CV`;
      this.telRpmEl.textContent = `${Math.round(player.rpm).toLocaleString()} RPM`;
      this.telGEl.textContent = `${(player.gLat || 0).toFixed(1)}G / ${(player.gLong || 0).toFixed(1)}G`;
      this.telTempEl.textContent = `${Math.round(player.tireTemp || 85)}°C`;
      this.telThrEl.style.width = `${Math.round(player.throttleInput * 100)}%`;
      this.telBrkEl.style.width = `${Math.round(player.brakeInput * 100)}%`;
      const slipPct = Math.min(100, Math.round((Math.abs(player.driftAngleDeg || 0) / 48) * 100 + (player.isDrifting ? 20 : 0)));
      this.telSlipEl.style.width = `${slipPct}%`;
    }
  }

  public updateOpenWorldMinimap(params: {
    player: CarState;
    network: HorizonWorldNetwork;
    season: SeasonType;
    gpsRoute: THREE.Vector3[];
    onlinePlayers: OnlineMapPlayer[];
    nextCheckpoint?: [number, number] | null;
    routeColor?: string;
  }): void {
    const { player, network, season, gpsRoute, onlinePlayers, nextCheckpoint, routeColor } = params;
    const biome = getBiomeAt(player.pos.x, player.pos.z);
    const biomeStr = `${BIOME_LABELS[biome] || 'HORIZON VALLEY'} · ${SEASON_LABELS[season]}`;
    if (biomeStr !== this.lastBiomeDisp) {
      this.lastBiomeDisp = biomeStr;
      this.biomeEl.textContent = biomeStr;
    }

    const now = performance.now();
    if (now - this.lastMiniDrawMs < 55) return;
    this.lastMiniDrawMs = now;

    const ctx = this.miniCtx;
    const w = this.miniCanvas.width;
    const h = this.miniCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.56;
    const scale = 0.24;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0e131d';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(player.yaw);

    const toLocal = (wx: number, wz: number): [number, number] => [
      -(wx - player.pos.x) * scale,
      -(wz - player.pos.z) * scale
    ];

    // Mediterranean Sea along Southern Coast
    const [, seaLocalY] = toLocal(player.pos.x, SEA_SHORE_Z);
    if (seaLocalY < 280) {
      ctx.fillStyle = season === 'winter' ? 'rgba(30,64,104,0.60)' : 'rgba(12,96,138,0.52)';
      ctx.fillRect(-480, seaLocalY, 960, 640);
    }

    // Lake
    const [lx, ly] = toLocal(LAKE_CENTER_X, LAKE_CENTER_Z);
    if (Math.hypot(lx, ly) < 220) {
      ctx.fillStyle = season === 'winter' ? 'rgba(186,230,253,0.42)' : 'rgba(14,116,144,0.48)';
      ctx.beginPath();
      ctx.arc(lx, ly, LAKE_RADIUS * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Batched Roads
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    let hasDirt = false;
    for (let i = 0; i < network.segments.length; i++) {
      const seg = network.segments[i];
      if (Math.abs(seg.x0 - player.pos.x) > 520 && Math.abs(seg.x1 - player.pos.x) > 520) continue;
      if (Math.abs(seg.z0 - player.pos.z) > 520 && Math.abs(seg.z1 - player.pos.z) > 520) continue;
      if (seg.surface === 'dirt') { hasDirt = true; continue; }
      ctx.moveTo(-(seg.x0 - player.pos.x) * scale, -(seg.z0 - player.pos.z) * scale);
      ctx.lineTo(-(seg.x1 - player.pos.x) * scale, -(seg.z1 - player.pos.z) * scale);
    }
    ctx.stroke();

    if (hasDirt) {
      ctx.strokeStyle = '#b07d44';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let i = 0; i < network.segments.length; i++) {
        const seg = network.segments[i];
        if (seg.surface !== 'dirt') continue;
        if (Math.abs(seg.x0 - player.pos.x) > 520 && Math.abs(seg.x1 - player.pos.x) > 520) continue;
        if (Math.abs(seg.z0 - player.pos.z) > 520 && Math.abs(seg.z1 - player.pos.z) > 520) continue;
        ctx.moveTo(-(seg.x0 - player.pos.x) * scale, -(seg.z0 - player.pos.z) * scale);
        ctx.lineTo(-(seg.x1 - player.pos.x) * scale, -(seg.z1 - player.pos.z) * scale);
      }
      ctx.stroke();
    }

    // Active GPS / Race Highlight Route
    const lineCol = routeColor || '#00e5ff';
    if (gpsRoute.length > 1) {
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 5;
      ctx.beginPath();
      let started = false;
      for (const p of gpsRoute) {
        const [px, py] = toLocal(p.x, p.z);
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Event Pins
    for (const ev of network.events) {
      if (Math.abs(ev.x - player.pos.x) > 450 || Math.abs(ev.z - player.pos.z) > 450) continue;
      const [ex, ey] = toLocal(ev.x, ev.z);
      ctx.fillStyle = ev.color;
      ctx.beginPath();
      ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Next Race Checkpoint Glowing Target Circle (clamped near minimap border when far away!)
    if (nextCheckpoint) {
      let [tx, ty] = toLocal(nextCheckpoint[0], nextCheckpoint[1]);
      const d = Math.hypot(tx, ty);
      const maxR = 86;
      if (d > maxR) {
        tx = (tx / d) * maxR;
        ty = (ty / d) * maxR;
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(tx, ty, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tx, ty, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Online Convoy Players & Drivatars
    for (const op of onlinePlayers) {
      const [px, py] = toLocal(op.x, op.z);
      if (Math.hypot(px, py) > 130) continue;
      ctx.fillStyle = op.isDrivatar ? '#cbd5e1' : '#22c55e';
      ctx.beginPath();
      ctx.arc(px, py, op.isDrivatar ? 3.2 : 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Fixed Player Arrow pointing UP
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ff1464';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 9);
    ctx.lineTo(cx + 6.5, cy + 6);
    ctx.lineTo(cx, cy + 2.5);
    ctx.lineTo(cx - 6.5, cy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  public updateClassicGP(cars: CarState[], player: CarState, track: TrackData): void {
    this.biomeEl.textContent = track.config.name.toUpperCase();
    const sorted = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.raceDistance - a.raceDistance;
    });
    const myPos = sorted.findIndex((c) => c.id === player.id) + 1;
    this.gpPosEl.textContent = `P${myPos}/${cars.length}`;
    this.gpLapEl.textContent = `GIRO ${Math.min(player.lap, player.maxLaps)}/${player.maxLaps}`;
    this.gpTimeEl.textContent = formatTime(player.currentLapTime);
    this.gpBestEl.textContent = Number.isFinite(player.bestLapTime) ? formatTime(player.bestLapTime) : '--:--.---';

    const now = performance.now();
    if (now - this.lastGpTowerMs > 220) {
      this.lastGpTowerMs = now;
      this.gpTowerEl.innerHTML = sorted.slice(0, 8).map((c, idx) => `
        <div class="fh4-gp-row ${c.isPlayer ? 'me' : ''}">
          <span class="pos">${idx + 1}</span>
          <span class="dot" style="background:${c.team.primaryColor}"></span>
          <span class="code">${c.code}</span>
          <span class="spd">${Math.round(Math.abs(c.speed) * 3.6)}</span>
        </div>
      `).join('');
    }

    if (now - this.lastMiniDrawMs > 60) {
      this.lastMiniDrawMs = now;
      const ctx = this.miniCtx;
      const w = this.miniCanvas.width;
      const h = this.miniCanvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0e131d';
      ctx.fillRect(0, 0, w, h);

      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (let i = 0; i < track.samples.length; i += 6) {
        const s = track.samples[i].pos;
        if (s.x < minX) minX = s.x;
        if (s.x > maxX) maxX = s.x;
        if (s.z < minZ) minZ = s.z;
        if (s.z > maxZ) maxZ = s.z;
      }
      const scl = Math.min((w - 28) / Math.max(1, maxX - minX), (h - 28) / Math.max(1, maxZ - minZ));
      const ox = (w - (maxX - minX) * scl) * 0.5 - minX * scl;
      const oz = (h - (maxZ - minZ) * scl) * 0.5 - minZ * scl;

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < track.samples.length; i += 4) {
        const p = track.samples[i].pos;
        const x = p.x * scl + ox;
        const y = p.z * scl + oz;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();

      for (const c of cars) {
        ctx.fillStyle = c.isPlayer ? '#ff1464' : '#ffffff';
        ctx.beginPath();
        ctx.arc(c.pos.x * scl + ox, c.pos.z * scl + oz, c.isPlayer ? 4.5 : 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private _drawTachometer(rpm: number, maxRpm: number, throttle: number, brake: number): void {
    const ctx = this.tachCtx;
    const w = this.tachCanvas.width;
    const h = this.tachCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const r = Math.min(w, h) * 0.43;
    const frac = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
    const startA = Math.PI * 0.78;
    const endA = Math.PI * 2.18;

    ctx.clearRect(0, 0, w, h);

    if (this.currentPreset === 'classic') {
      // Detailed Classic Analog Motorsport Dial (graduated ticks, numbers & luminous needle!)
      ctx.beginPath();
      ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(8, 12, 20, 0.88)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.stroke();

      const maxTicks = Math.max(7, Math.min(15, Math.round(maxRpm / 1000)));
      for (let i = 0; i <= maxTicks; i++) {
        const t = i / maxTicks;
        const ang = startA + (endA - startA) * t;
        const isRed = t >= 0.82;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * (r - 12), cy + Math.sin(ang) * (r - 12));
        ctx.lineTo(cx + Math.cos(ang) * (r + 1), cy + Math.sin(ang) * (r + 1));
        ctx.strokeStyle = isRed ? '#ff1464' : 'rgba(255,255,255,0.72)';
        ctx.lineWidth = i % 2 === 0 ? 2.4 : 1.4;
        ctx.stroke();

        if (maxTicks <= 10 || i % 2 === 0) {
          ctx.fillStyle = isRed ? '#ff5588' : 'rgba(226,232,240,0.78)';
          ctx.font = '800 10px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(i), cx + Math.cos(ang) * (r - 22), cy + Math.sin(ang) * (r - 22));
        }
      }

      // Active outer glow sweep + needle
      const curA = startA + (endA - startA) * frac;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2, startA, curA);
      ctx.strokeStyle = frac > 0.84 ? '#ff1464' : '#00d4ff';
      ctx.lineWidth = 5;
      ctx.stroke();

      // Analog Racing Needle
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(curA) * 44, cy + Math.sin(curA) * 44);
      ctx.lineTo(cx + Math.cos(curA) * (r - 2), cy + Math.sin(curA) * (r - 2));
      ctx.strokeStyle = '#ff1464';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.stroke();
      return;
    }

    // Standard Horizon / F1 / Minimal Crisp Arc
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = this.currentPreset === 'f1' ? 12 : 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    const redStart = startA + (endA - startA) * 0.82;
    ctx.beginPath();
    ctx.arc(cx, cy, r, redStart, endA);
    ctx.strokeStyle = 'rgba(255,20,100,0.42)';
    ctx.lineWidth = this.currentPreset === 'f1' ? 12 : 10;
    ctx.stroke();

    const curA = startA + (endA - startA) * frac;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, curA);
    ctx.strokeStyle = frac > 0.85 ? '#ff1464' : frac > 0.65 ? '#ffb703' : (this.currentPreset === 'f1' ? '#00d4ff' : '#ffffff');
    ctx.lineWidth = this.currentPreset === 'f1' ? 12 : 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    if (throttle > 0.04) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + 9, Math.PI * 0.82, Math.PI * 0.82 + throttle * 0.72);
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    if (brake > 0.04) {
      ctx.beginPath();
      ctx.arc(cx, cy, r + 9, Math.PI * 0.74 - brake * 0.65, Math.PI * 0.74);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
  }
}
