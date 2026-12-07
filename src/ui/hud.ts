/**
 * APEX HORIZON 2.0 — Ultra-Clean, Zero-Blur, High-FPS Forza Horizon 4 + GP Unified HUD
 * - Rotating Open-World GPS Minimap (Roads, Emerald Lake, Events, Online Convoy Players, Cyan GPS)
 * - Live Skill Chain Banner (x1.0 - x10.0) & PR Stunt / Barn Find / Bonus Board 3-Star Toasts
 * - Active Event Telemetry (Airport Drag Christmas Tree, Drift Zone, Hillclimb Sectors, H2H)
 * - Crisp Forza Tachometer Arc + Digital Speedo + Surface & Drift Telemetry
 * - Classic GP Race HUD (Start Lights, Timing Tower, Position, Lap, Finish Podium)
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
  getBiomeAt,
  type WorldEventDef
} from '../world/roadNetwork';
import type { ActiveEventHUDState, WorldToastEvent } from '../world/openWorldEvents';
import type { OnlineMapPlayer } from './worldMapUI';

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
  lake_rally: 'LAGO SMERALDO RALLY'
};

const SEASON_LABELS: Record<SeasonType, string> = {
  spring: 'PRIMAVERA',
  summer: 'ESTATE',
  autumn: 'AUTUNNO',
  winter: 'INVERNO'
};

export class HorizonHUD {
  private root: HTMLElement;
  private pauseModal: HTMLElement;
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
  private boostFillEl: HTMLElement;
  private driftPillEl: HTMLElement;
  private biomeEl: HTMLElement;
  private radioEl: HTMLElement;
  private fpsEl: HTMLElement;
  private convoyPillEl: HTMLElement;
  private crMiniEl: HTMLElement;

  private skillWrapEl: HTMLElement;
  private skillValEl: HTMLElement;
  private skillMultEl: HTMLElement;
  private skillLabelEl: HTMLElement;
  private skillBarEl: HTMLElement;

  private eventBoxEl: HTMLElement;
  private portalPromptEl: HTMLElement;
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

  private lastMiniDrawMs = 0;
  private lastTachDrawMs = 0;
  private lastGpTowerMs = 0;
  private lastFpsDrawMs = 0;
  private toastTimer = 0;
  private lastSpeedDisp = -1;
  private lastGearDisp = '';
  private lastSurfaceDisp = '';
  private lastUnitDisp = '';
  private lastCrDisp = '';
  private lastRadioDisp = '';
  private lastBiomeDisp = '';
  private lastPortalKey = '';
  private lastH2hKey = '';
  private lastEventHtml = '';

  constructor() {
    this.root = document.getElementById('fh4-hud-overlay')!;
    this.pauseModal = document.getElementById('fh4-pause-modal')!;
    this.finishModal = document.getElementById('fh4-finish-modal')!;

    this.tachCanvas = document.getElementById('fh4-tach-canvas') as HTMLCanvasElement;
    this.tachCtx = this.tachCanvas.getContext('2d')!;
    this.miniCanvas = document.getElementById('fh4-minimap-canvas') as HTMLCanvasElement;
    this.miniCtx = this.miniCanvas.getContext('2d')!;

    this.speedEl = document.getElementById('fh4-hud-speed')!;
    this.unitEl = document.getElementById('fh4-hud-unit')!;
    this.gearEl = document.getElementById('fh4-hud-gear')!;
    this.surfaceEl = document.getElementById('fh4-hud-surface')!;
    this.boostFillEl = document.getElementById('fh4-hud-boost-fill')!;
    this.driftPillEl = document.getElementById('fh4-hud-drift-pill')!;
    this.biomeEl = document.getElementById('fh4-hud-biome')!;
    this.radioEl = document.getElementById('fh4-hud-radio')!;
    this.fpsEl = document.getElementById('fh4-hud-fps')!;
    this.convoyPillEl = document.getElementById('fh4-hud-convoy')!;
    this.crMiniEl = document.getElementById('fh4-hud-cr-mini')!;

    this.skillWrapEl = document.getElementById('fh4-skill-chain')!;
    this.skillValEl = document.getElementById('fh4-skill-val')!;
    this.skillMultEl = document.getElementById('fh4-skill-mult')!;
    this.skillLabelEl = document.getElementById('fh4-skill-label')!;
    this.skillBarEl = document.getElementById('fh4-skill-bar-fill')!;

    this.eventBoxEl = document.getElementById('fh4-active-event')!;
    this.portalPromptEl = document.getElementById('fh4-portal-prompt')!;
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

  public show(isOpenWorld: boolean, hudPreset: 'horizon' | 'f1' | 'minimal' = 'horizon'): void {
    this.root.classList.remove('hidden');
    this.root.dataset.preset = hudPreset;
    this.gpTopBarEl.classList.toggle('hidden', isOpenWorld);
    this.gpTowerEl.classList.toggle('hidden', isOpenWorld || hudPreset === 'minimal');
    document.getElementById('fh4-minimap-dock')?.classList.toggle('hidden', hudPreset === 'minimal');
  }

  public hide(): void {
    this.root.classList.add('hidden');
    this.pauseModal.classList.add('hidden');
    this.finishModal.classList.add('hidden');
  }

  public setPaused(paused: boolean): void {
    this.pauseModal.classList.toggle('hidden', !paused);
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
    nearbyRivalName?: string | null;
    dt: number;
  }): void {
    const {
      player, settings, fps, frameMs, credits, level,
      radioLabel, onlineCount, roomCode, skillChain, activeEvent, nearbyPortal, nearbyRivalName, dt
    } = params;

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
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
    this.boostFillEl.style.width = `${Math.max(0, Math.min(100, player.ersEnergy)).toFixed(0)}%`;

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

    // Active Event Box (dirty-checked so innerHTML NEVER rebuilds identically 60x/sec!)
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

    // Event Portal Prompt (dirty-checked!)
    if (nearbyPortal && !activeEvent?.active) {
      if (this.lastPortalKey !== nearbyPortal.id) {
        this.lastPortalKey = nearbyPortal.id;
        this.portalPromptEl.innerHTML = `
          <span class="fh4-keycap">INVIO</span>
          <div>
            <strong>${nearbyPortal.name}</strong>
            <span>${nearbyPortal.subtitle}</span>
          </div>
        `;
      }
      this.portalPromptEl.classList.remove('hidden');
    } else if (this.lastPortalKey !== '') {
      this.lastPortalKey = '';
      this.portalPromptEl.classList.add('hidden');
    }

    // Head-to-Head Prompt (dirty-checked!)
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

    // Throttled 24Hz Forza Tachometer Arc redraw
    if (now - this.lastTachDrawMs > 40) {
      this.lastTachDrawMs = now;
      this._drawTachometer(player.rpm, player.team.physics.maxRpm ?? 9000, player.throttleInput, player.brakeInput);
    }
  }

  public updateOpenWorldMinimap(params: {
    player: CarState;
    network: HorizonWorldNetwork;
    season: SeasonType;
    gpsRoute: THREE.Vector3[];
    onlinePlayers: OnlineMapPlayer[];
  }): void {
    const { player, network, season, gpsRoute, onlinePlayers } = params;
    const biome = getBiomeAt(player.pos.x, player.pos.z);
    const biomeStr = `${BIOME_LABELS[biome] || 'HORIZON VALLEY'} · ${SEASON_LABELS[season]}`;
    if (biomeStr !== this.lastBiomeDisp) {
      this.lastBiomeDisp = biomeStr;
      this.biomeEl.textContent = biomeStr;
    }

    const now = performance.now();
    if (now - this.lastMiniDrawMs < 55) return; // Smooth ~18Hz minimap
    this.lastMiniDrawMs = now;

    const ctx = this.miniCtx;
    const w = this.miniCanvas.width;
    const h = this.miniCanvas.height;
    const cx = w * 0.5;
    const cy = h * 0.56;
    const scale = 0.24; // pixels per meter (~360m radius view)

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0e131d';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    // Rotate map heading-up (car forward points UP on minimap!)
    ctx.rotate(player.yaw);

    const toLocal = (wx: number, wz: number): [number, number] => [
      (wx - player.pos.x) * scale,
      -(wz - player.pos.z) * scale
    ];

    // Lake
    const [lx, ly] = toLocal(LAKE_CENTER_X, LAKE_CENTER_Z);
    if (Math.hypot(lx, ly) < 220) {
      ctx.fillStyle = season === 'winter' ? 'rgba(186,230,253,0.42)' : 'rgba(14,116,144,0.48)';
      ctx.beginPath();
      ctx.arc(lx, ly, LAKE_RADIUS * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Batched Roads within local range (2 canvas stroke() calls total instead of ~400!)
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    let hasDirt = false;
    for (let i = 0; i < network.segments.length; i++) {
      const seg = network.segments[i];
      if (Math.abs(seg.x0 - player.pos.x) > 480 || Math.abs(seg.z0 - player.pos.z) > 480) continue;
      if (seg.surface === 'dirt') { hasDirt = true; continue; }
      ctx.moveTo((seg.x0 - player.pos.x) * scale, -(seg.z0 - player.pos.z) * scale);
      ctx.lineTo((seg.x1 - player.pos.x) * scale, -(seg.z1 - player.pos.z) * scale);
    }
    ctx.stroke();

    if (hasDirt) {
      ctx.strokeStyle = '#b07d44';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let i = 0; i < network.segments.length; i++) {
        const seg = network.segments[i];
        if (seg.surface !== 'dirt') continue;
        if (Math.abs(seg.x0 - player.pos.x) > 480 || Math.abs(seg.z0 - player.pos.z) > 480) continue;
        ctx.moveTo((seg.x0 - player.pos.x) * scale, -(seg.z0 - player.pos.z) * scale);
        ctx.lineTo((seg.x1 - player.pos.x) * scale, -(seg.z1 - player.pos.z) * scale);
      }
      ctx.stroke();
    }

    // Active Cyan GPS Route
    if (gpsRoute.length > 1) {
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = 4;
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

    // Online Convoy Players (green) & Drivatars (silver)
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

    // Simple circuit minimap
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

    ctx.clearRect(0, 0, w, h);

    // Background arc
    const startA = Math.PI * 0.78;
    const endA = Math.PI * 2.18;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, endA);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Redline zone
    const redStart = startA + (endA - startA) * 0.82;
    ctx.beginPath();
    ctx.arc(cx, cy, r, redStart, endA);
    ctx.strokeStyle = 'rgba(255,20,100,0.42)';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Active RPM fill arc
    const frac = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
    const curA = startA + (endA - startA) * frac;
    ctx.beginPath();
    ctx.arc(cx, cy, r, startA, curA);
    ctx.strokeStyle = frac > 0.85 ? '#ff1464' : frac > 0.65 ? '#ffb703' : '#ffffff';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Crisp outer throttle (green) & brake (red) indicator arcs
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
