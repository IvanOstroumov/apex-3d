/**
 * APEX HORIZON 2.0 — Clean Forza Horizon 4 Festival (FH4F) UI Controller
 * Manages the entire clean menu experience over the Open-Air 3D Festival Pavilion:
 * - Top FH4 Navigation Bar & Profile Strip (CR, XP, Level, Wheelspins, Season)
 * - Bento Home Hub over unobstructed 3D car showcase
 * - Open World & Classic GP Event Launcher
 * - Horizontal Garage & Autoshow Carousel with PI Badges & 6 FH4 Stat Bars
 * - Live 3D Upgrade Workshop (Engine, Exhaust, Turbo/Supercharger, Tires, Suspension, Brakes, Weight, Aero, Drivetrain, Paint/Plate/Underglow, 4x2 Car Mastery)
 * - Festival Playlist & Forzathon Shop
 * - Real-Time Online Convoy (Horizon Life + Private Rooms)
 * - 2-Column Clean Settings with FPS Impact & Credit Bonus Calculator
 */
import { QUALITY_CONFIG, TEAMS, TRACKS } from '../core/config';
import type {
  GameMode,
  GameSettings,
  PaintFinishType,
  PIClass,
  QualityPreset,
  SeasonType,
  TeamConfig,
  TimeOfDayType,
  WeatherType
} from '../core/types';
import {
  CAR_MASTERY_NODES,
  CareerManager,
  computeDifficultyCreditBonus,
  computeEffectiveCarSpec,
  FESTIVAL_PLAYLIST,
  getCarCatalogMeta,
  UPGRADE_CATALOG,
  xpRequiredForLevel
} from '../core/progression';
import type { MultiplayerRoomManager } from '../net/multiplayer';
import type { HorizonWorldNetwork, WorldEventDef } from '../world/roadNetwork';
import type { ShowroomCamPreset } from '../render/showroom';
import { getCarThumbUrl, seasonIcon, uiIcon } from './icons';

export type HorizonTabId =
  | 'home'
  | 'events'
  | 'garage'
  | 'autoshow'
  | 'upgrade'
  | 'festival'
  | 'online'
  | 'settings';

export type SettingsCategoryId = 'graphics' | 'difficulty' | 'audio' | 'controls' | 'career';

export interface GpuDiagnosticInfo {
  name: string;
  isSoftware: boolean;
}

export interface HorizonUICallbacks {
  onSelectCarPreview: (team: TeamConfig) => void;
  onCameraPreset: (preset: ShowroomCamPreset) => void;
  onSeasonChange: (season: SeasonType) => void;
  onSettingsChanged: () => void;
  onLaunchOpenWorld: (opts: { online: boolean; eventId?: string; roomCode?: string }) => void;
  onLaunchClassicCircuit: (trackId: string, mode: GameMode) => void;
  onOpenWheelspin: (mode: 'single' | 'super') => void;
  onRadioChange?: (station: 'pulse' | 'bass' | 'synth' | 'off') => void;
  onRequestWebHID?: () => Promise<string>;
}

const PI_COLORS: Record<PIClass, string> = {
  D: '#38bdf8',
  C: '#f59e0b',
  B: '#f97316',
  A: '#ef4444',
  S1: '#a855f7',
  S2: '#3b82f6',
  X: '#10b981'
};

const PAINT_SWATCHES = [
  '#dc2626', '#ff1464', '#f97316', '#ffb703', '#22c55e', '#00d4ff',
  '#2563eb', '#6366f1', '#9333ea', '#f8fafc', '#94a3b8', '#111827'
];

const FINISH_OPTIONS: Array<{ id: PaintFinishType; label: string }> = [
  { id: 'default', label: 'Originale' },
  { id: 'metallic', label: 'Metallizzato' },
  { id: 'matte', label: 'Opaco' },
  { id: 'chrome', label: 'Cromo' },
  { id: 'pearl', label: 'Perla' },
  { id: 'chameleon', label: 'Camaleonte' },
  { id: 'carbon', label: 'Carbonio' }
];

const SEASON_LABELS: Record<SeasonType, string> = {
  spring: 'PRIMAVERA',
  summer: 'ESTATE',
  autumn: 'AUTUNNO',
  winter: 'INVERNO'
};

export class HorizonUIController {
  public activeTab: HorizonTabId = 'home';
  private settingsCat: SettingsCategoryId = 'graphics';
  private upgradeSubTab: 'mech' | 'visual' | 'mastery' = 'mech';
  private garageFilter: 'all' | 'road' | 'f1' | 'fav' = 'all';
  private selectedCarId: string;
  private liveFpsText = '60 FPS · 16.6ms';

  private root: HTMLElement;
  private navButtons: Map<HorizonTabId, HTMLButtonElement> = new Map();
  private contentHost: HTMLElement;

  constructor(
    private readonly career: CareerManager,
    private readonly settings: GameSettings,
    private readonly mp: MultiplayerRoomManager,
    private readonly network: HorizonWorldNetwork,
    private readonly callbacks: HorizonUICallbacks,
    private readonly gpuInfo: GpuDiagnosticInfo = { name: 'WebGL2 GPU', isSoftware: false }
  ) {
    this.root = document.getElementById('fh4-menu-overlay') as HTMLElement;
    this.contentHost = document.getElementById('fh4-tab-content') as HTMLElement;
    this.selectedCarId = this.settings.teamId || this.career.profile.ownedCarIds[0] || 'bmw_m4';

    this._mountGpuDiagnosticBanner();
    this._bindTopNav();
    this.refreshHeader();
    this.setTab('home');
  }

  private _mountGpuDiagnosticBanner(): void {
    if (!this.gpuInfo.isSoftware) return;
    const existing = document.getElementById('fh4-gpu-warn-bar');
    if (existing) existing.remove();
    const bar = document.createElement('div');
    bar.id = 'fh4-gpu-warn-bar';
    bar.className = 'fh4-gpu-warn-bar';
    bar.innerHTML = `
      <div>
        <strong>GPU DEDICATA NON ATTIVA NEL BROWSER</strong> — WebGL sta usando il rendering CPU (<code>${this.gpuInfo.name}</code>), causando lag e grafica ridotta.
        Per sbloccare <strong>120+ FPS &amp; Grafica RTX Ultra</strong>:
        <strong>1)</strong> Apri <code>chrome://settings/system</code> e attiva <strong>"Usa accelerazione grafica quando disponibile"</strong> (riavvia il browser) ·
        <strong>2)</strong> Windows → Impostazioni → Schermo → Grafica → Browser → <strong>Prestazioni elevate (RTX/GPU dedicata)</strong>.
      </div>
      <button class="fh4-gpu-warn-close" id="fh4-gpu-warn-close" title="Chiudi avviso">✕</button>
    `;
    this.root.insertBefore(bar, this.contentHost);
    bar.querySelector('#fh4-gpu-warn-close')?.addEventListener('click', () => bar.remove());
  }

  public updateLiveFps(fps: number, frameMs: number): void {
    this.liveFpsText = `${Math.round(fps)} FPS · ${frameMs.toFixed(1)}ms`;
    const el = document.getElementById('fh4-set-live-fps');
    if (el) el.textContent = this.liveFpsText;
  }

  public getSelectedTeam(): TeamConfig {
    return TEAMS.find((t) => t.id === this.selectedCarId) ?? TEAMS[0];
  }

  public setSelectedCarId(id: string): void {
    this.selectedCarId = id;
    this.settings.teamId = id;
  }

  public show(): void {
    this.root.classList.remove('hidden');
    this.refreshHeader();
    this.renderActiveTab();
  }

  public hide(): void {
    this.root.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  private _bindTopNav(): void {
    const tabs: HorizonTabId[] = ['home', 'events', 'garage', 'autoshow', 'upgrade', 'festival', 'online', 'settings'];
    tabs.forEach((tab) => {
      const btn = document.querySelector<HTMLButtonElement>(`#fh4-nav-${tab}`);
      if (btn) {
        this.navButtons.set(tab, btn);
        btn.addEventListener('click', () => this.setTab(tab));
      }
    });

    document.getElementById('fh4-nav-wheelspin')?.addEventListener('click', () => {
      const mode = this.career.profile.superWheelspins > 0 ? 'super' : 'single';
      this.callbacks.onOpenWheelspin(mode);
    });

    document.getElementById('fh4-hdr-wheelspin-btn')?.addEventListener('click', () => {
      const mode = this.career.profile.superWheelspins > 0 ? 'super' : 'single';
      this.callbacks.onOpenWheelspin(mode);
    });

    document.getElementById('fh4-hdr-season-btn')?.addEventListener('click', () => {
      const order: SeasonType[] = ['autumn', 'winter', 'spring', 'summer'];
      const cur = this.settings.season || 'autumn';
      const next = order[(order.indexOf(cur) + 1) % order.length];
      this.settings.season = next;
      this.callbacks.onSeasonChange(next);
      this.refreshHeader();
      if (this.activeTab === 'home' || this.activeTab === 'events') this.renderActiveTab();
    });
  }

  public setTab(tab: HorizonTabId): void {
    this.activeTab = tab;
    this.navButtons.forEach((btn, id) => btn.classList.toggle('active', id === tab));

    if (tab === 'home' || tab === 'events' || tab === 'online' || tab === 'festival') {
      this.callbacks.onCameraPreset('home');
    } else if (tab === 'garage' || tab === 'autoshow') {
      this.callbacks.onCameraPreset('garage');
    } else if (tab === 'upgrade') {
      this.callbacks.onCameraPreset(this.upgradeSubTab === 'visual' ? 'paint' : 'upgrade');
    } else if (tab === 'settings') {
      this.callbacks.onCameraPreset('forzavista');
    }

    this.renderActiveTab();
  }

  public refreshHeader(): void {
    const p = this.career.profile;
    const setText = (id: string, val: string) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    const season = this.settings.season || 'autumn';
    setText('fh4-hdr-driver', this.mp.driverName.toUpperCase());
    setText('fh4-hdr-lvl', `${p.prestige > 0 ? `★${p.prestige} ` : ''}LV ${p.level}`);
    setText('fh4-hdr-cr', `${p.credits.toLocaleString()} CR`);

    const seasonEl = document.getElementById('fh4-hdr-season');
    if (seasonEl) {
      seasonEl.innerHTML = `${seasonIcon(season, 13)}<span>${SEASON_LABELS[season]}</span>`;
    }

    const xpFill = document.getElementById('fh4-hdr-xp-fill');
    if (xpFill) {
      const req = xpRequiredForLevel(p.level);
      const pct = Math.min(100, (p.xp / Math.max(1, req)) * 100);
      xpFill.style.width = `${pct.toFixed(1)}%`;
    }
  }

  public renderActiveTab(): void {
    this.refreshHeader();
    if (this.activeTab === 'home') this._renderHome();
    else if (this.activeTab === 'events') this._renderEvents();
    else if (this.activeTab === 'garage') this._renderCarBrowser('garage');
    else if (this.activeTab === 'autoshow') this._renderCarBrowser('autoshow');
    else if (this.activeTab === 'upgrade') this._renderUpgradeWorkshop();
    else if (this.activeTab === 'festival') this._renderFestival();
    else if (this.activeTab === 'online') this._renderOnline();
    else if (this.activeTab === 'settings') this._renderSettings();
  }

  private _piBadgeHtml(piClass: PIClass, pi: number): string {
    const col = PI_COLORS[piClass] || '#ff1464';
    return `<span class="fh4-pi-badge"><span class="fh4-pi-cls" style="background:${col}">${piClass}</span><span class="fh4-pi-num">${pi}</span></span>`;
  }

  private _renderHome(): void {
    const team = this.getSelectedTeam();
    const spec = computeEffectiveCarSpec(team, this.career.getUpgrades(team.id));
    const p = this.career.profile;
    const wsBadge = p.superWheelspins > 0 && p.wheelspins > 0
      ? `${p.superWheelspins}+${p.wheelspins}`
      : p.superWheelspins > 0
        ? `${p.superWheelspins}S`
        : p.wheelspins > 0
          ? `${p.wheelspins}`
          : '';

    this.contentHost.innerHTML = `
      <div class="fh4-home-layout">
        <div class="fh4-home-car-badge">
          <div class="fh4-home-car-row">
            <h1>${team.name}</h1>
            ${this._piBadgeHtml(spec.piClass, spec.pi)}
          </div>
          <div class="fh4-home-specs-inline">
            <span>${spec.powerHP} CV</span>
            <span>${spec.drivetrain}</span>
            <span>${spec.mass} KG</span>
          </div>
        </div>

        <div class="fh4-bento-minimal">
          <button class="fh4-mtile fh4-mtile-play" id="home-drive-ow">
            <div class="fh4-mtile-ico">${uiIcon('play', 26)}</div>
            <div class="fh4-mtile-label">PLAY</div>
          </button>

          <button class="fh4-mtile fh4-mtile-online" id="home-drive-online">
            <div class="fh4-mtile-ico">${uiIcon('online', 24)}</div>
            <div class="fh4-mtile-label">ONLINE${this.mp.isConnected ? ` <span class="fh4-mtile-pill">${this.mp.members.length}</span>` : ''}</div>
          </button>

          <button class="fh4-mtile fh4-mtile-gold" id="home-open-ws">
            <div class="fh4-mtile-ico">${uiIcon('wheelspin', 24)}</div>
            <div class="fh4-mtile-label">WHEELSPIN${wsBadge ? ` <span class="fh4-mtile-pill">${wsBadge}</span>` : ''}</div>
          </button>

          <button class="fh4-mtile" id="home-open-events">
            <div class="fh4-mtile-ico">${uiIcon('events', 22)}</div>
            <div class="fh4-mtile-label">EVENTI E CIRCUITI</div>
          </button>

          <button class="fh4-mtile" id="home-open-garage">
            <div class="fh4-mtile-ico">${uiIcon('garage', 22)}</div>
            <div class="fh4-mtile-label">GARAGE</div>
          </button>

          <button class="fh4-mtile" id="home-open-upgrade">
            <div class="fh4-mtile-ico">${uiIcon('upgrade', 22)}</div>
            <div class="fh4-mtile-label">UPGRADE</div>
          </button>
        </div>
      </div>
    `;

    this.contentHost.querySelector('#home-drive-ow')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: false });
    });
    this.contentHost.querySelector('#home-drive-online')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: true });
    });
    this.contentHost.querySelector('#home-open-ws')?.addEventListener('click', () => {
      this.callbacks.onOpenWheelspin(p.superWheelspins > 0 ? 'super' : 'single');
    });
    this.contentHost.querySelector('#home-open-garage')?.addEventListener('click', () => this.setTab('garage'));
    this.contentHost.querySelector('#home-open-events')?.addEventListener('click', () => this.setTab('events'));
    this.contentHost.querySelector('#home-open-upgrade')?.addEventListener('click', () => this.setTab('upgrade'));
  }

  private _renderEvents(): void {
    const featuredEvents: Array<{ evId: string; badge: string; accent: string }> = [
      { evId: 'drag_quarter', badge: 'DRAG 1/4 MIGLIO', accent: '#f97316' },
      { evId: 'drag_half', badge: 'DRAG 1/2 MIGLIO', accent: '#ea580c' },
      { evId: 'dz_port_park', badge: 'DRIFT ZONE', accent: '#ff1464' },
      { evId: 'hillclimb_alpine', badge: 'SCALATA 12 TORNANTI', accent: '#22c55e' },
      { evId: 'race_road_sprint', badge: 'ROAD SPRINT', accent: '#2563eb' },
      { evId: 'race_street_scene', badge: 'STREET SCENE NOTTE', accent: '#a855f7' },
      { evId: 'race_dirt_rally', badge: 'DIRT RALLY', accent: '#eab308' },
      { evId: 'ds_airport', badge: 'SALTO PERICOLOSO', accent: '#ffb703' }
    ];

    const owCards = featuredEvents.map((f) => {
      const ev = this.network.events.find((e) => e.id === f.evId) as WorldEventDef | undefined;
      if (!ev) return '';
      const rec = this.career.profile.prStuntRecords[ev.id];
      const stars = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';
      return `
        <button class="fh4-event-card" data-ow-ev="${ev.id}" style="--ev-accent:${f.accent}">
          <div class="fh4-ev-top">
            <span class="fh4-ev-badge" style="background:${f.accent}">${f.badge}</span>
            <span class="fh4-ev-stars">${stars}</span>
          </div>
          <div class="fh4-ev-name">${ev.name}</div>
          <div class="fh4-ev-sub">${ev.subtitle}</div>
          <div class="fh4-ev-meta">Target 3★: ${ev.starTargets[2]} ${ev.unit}</div>
        </button>
      `;
    }).join('');

    const gpCards = TRACKS.map((tr) => `
      <button class="fh4-event-card fh4-gp-card" data-gp-track="${tr.id}">
        <div class="fh4-ev-top">
          <span class="fh4-ev-badge" style="background:#334155">CIRCUITO GP</span>
          <span class="fh4-ev-stars">${tr.badge}</span>
        </div>
        <div class="fh4-ev-name">${tr.name}</div>
        <div class="fh4-ev-sub">${tr.theme.toUpperCase()} · ${tr.laps} GIRI</div>
      </button>
    `).join('');

    this.contentHost.innerHTML = `
      <div class="fh4-panel-scroll">
        <div class="fh4-section-header">
          <div>
            <div class="fh4-kicker">HORIZON VALLEY · ZERO CARICAMENTI</div>
            <h2>EVENTI OPEN WORLD & PR STUNT</h2>
          </div>
          <div class="fh4-inline-actions">
            <button class="fh4-btn-primary" id="ev-freeroam-solo">FREE ROAM SOLO</button>
            <button class="fh4-btn-cyan" id="ev-freeroam-online">HORIZON LIFE ONLINE</button>
          </div>
        </div>
        <div class="fh4-card-grid">${owCards}</div>

        <div class="fh4-section-header" style="margin-top:26px">
          <div>
            <div class="fh4-kicker">CAMPIONATO & ARCADE SU CIRCUITO CHIUSO</div>
            <h2>CIRCUITI GP CLASSICI</h2>
          </div>
          <div class="fh4-mode-pills">
            <select id="ev-gp-mode-sel" class="fh4-select">
              <option value="quick_race">Gara Veloce GP (10 Auto)</option>
              <option value="time_attack">Time Attack / Giro Secco</option>
              <option value="knockout">Eliminazione (Knockout)</option>
              <option value="cops_robbers">Guardie e Ladri</option>
              <option value="infection">Infezione Virus</option>
            </select>
          </div>
        </div>
        <div class="fh4-card-grid">${gpCards}</div>
      </div>
    `;

    this.contentHost.querySelector('#ev-freeroam-solo')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: false });
    });
    this.contentHost.querySelector('#ev-freeroam-online')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: true });
    });
    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-ow-ev]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.callbacks.onLaunchOpenWorld({ online: this.mp.isConnected, eventId: btn.dataset.owEv });
      });
    });
    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-gp-track]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modeSel = document.getElementById('ev-gp-mode-sel') as HTMLSelectElement | null;
        const mode = (modeSel?.value as GameMode) || 'quick_race';
        this.callbacks.onLaunchClassicCircuit(btn.dataset.gpTrack || 'monza', mode);
      });
    });
  }

  private _renderCarBrowser(mode: 'garage' | 'autoshow'): void {
    const ownedSet = new Set(this.career.profile.ownedCarIds);
    const favSet = new Set(this.career.profile.favoriteCarIds);
    const sandboxAll = Boolean(this.career.profile.sandboxUnlockAll);

    let list = TEAMS.filter((t) => {
      const isOwned = sandboxAll || ownedSet.has(t.id);
      if (mode === 'garage' && !isOwned) return false;
      const isF1 = !t.vehicleModelId || t.vehicleModelId === 'f1_gp';
      if (this.garageFilter === 'road') return !isF1;
      if (this.garageFilter === 'f1') return isF1;
      if (this.garageFilter === 'fav') return favSet.has(t.id);
      return true;
    });
    if (list.length === 0) list = TEAMS.slice(0, 6);

    if (!list.some((t) => t.id === this.selectedCarId)) {
      this.selectedCarId = list[0].id;
      this.callbacks.onSelectCarPreview(list[0]);
    }

    const activeTeam = this.getSelectedTeam();
    const meta = getCarCatalogMeta(activeTeam);
    const isOwned = this.career.isCarOwned(activeTeam.id);
    const isFav = favSet.has(activeTeam.id);
    const spec = computeEffectiveCarSpec(activeTeam, this.career.getUpgrades(activeTeam.id));
    const isBarnOnly = meta.unlockSource === 'barn_find' && !isOwned;
    const isWheelOnly = meta.unlockSource === 'wheelspin' && !isOwned;

    const statBar = (label: string, val: number) => `
      <div class="fh4-stat-row">
        <span>${label}</span>
        <div class="fh4-stat-track"><div class="fh4-stat-fill" style="width:${Math.min(100, val * 10)}%"></div></div>
        <strong>${val.toFixed(1)}</strong>
      </div>
    `;

    const cardsHtml = list.map((t) => {
      const sp = computeEffectiveCarSpec(t, this.career.getUpgrades(t.id));
      const m = getCarCatalogMeta(t);
      const owned = this.career.isCarOwned(t.id);
      const sel = t.id === this.selectedCarId;
      const isF1Car = !t.vehicleModelId || t.vehicleModelId === 'f1_gp';
      return `
        <button class="fh4-car-tile ${sel ? 'selected' : ''} ${owned ? 'owned' : 'locked'}" data-car-id="${t.id}">
          <div class="fh4-car-tile-top">
            ${this._piBadgeHtml(sp.piClass, sp.pi)}
            <span class="fh4-car-status">${owned ? (favSet.has(t.id) ? '★' : 'IN GARAGE') : (m.priceCR.toLocaleString() + ' CR')}</span>
          </div>
          <div class="fh4-car-thumb-box" style="--car-accent:${t.primaryColor}">
            <img class="fh4-car-thumb-img" src="${getCarThumbUrl(t.id)}" alt="${t.shortName}" loading="lazy"
              onerror="this.style.display='none'; this.nextElementSibling.style.display='block';" />
            <div class="fh4-car-swatch" style="display:none;background:${t.primaryColor}"></div>
          </div>
          <div class="fh4-car-tile-name">${t.shortName}</div>
          <div class="fh4-car-tile-sub">${isF1Car ? 'F1' : sp.drivetrain} · ${sp.powerHP} CV</div>
        </button>
      `;
    }).join('');

    this.contentHost.innerHTML = `
      <div class="fh4-garage-layout">
        <div class="fh4-car-inspector fh4-car-inspector-right">
          <div class="fh4-kicker">${mode === 'garage' ? 'GARAGE' : 'AUTOSHOW'} · ${meta.rarity.toUpperCase()}</div>
          <div class="fh4-home-car-row">
            <h2>${activeTeam.name}</h2>
            ${this._piBadgeHtml(spec.piClass, spec.pi)}
          </div>
          <div class="fh4-car-meta-strip">
            <span>${spec.powerHP} CV</span>
            <span>${spec.mass} KG</span>
            <span>${spec.drivetrain}</span>
            <span>${spec.topSpeedKmh} KM/H</span>
          </div>
          <div class="fh4-stats-block">
            ${statBar('VELOCITÀ', spec.stats10.speed)}
            ${statBar('MANEGGEVOLEZZA', spec.stats10.handling)}
            ${statBar('ACCELERAZIONE', spec.stats10.accel)}
            ${statBar('PARTENZA', spec.stats10.launch)}
            ${statBar('FRENATA', spec.stats10.braking)}
            ${statBar('OFFROAD', spec.stats10.offroad)}
          </div>
          <div class="fh4-inspector-actions">
            ${isOwned ? `
              <button class="fh4-btn-primary" id="car-act-drive">${uiIcon('play', 14)} GUIDA</button>
              <button class="fh4-btn-secondary" id="car-act-upgrade">${uiIcon('upgrade', 14)} UPGRADE</button>
              <button class="fh4-btn-ghost" id="car-act-fav">${isFav ? '★' : '☆'}</button>
            ` : isBarnOnly ? `
              <div class="fh4-unlock-hint">Tesoro nascosto in Horizon Valley o restauro diretto:</div>
              <button class="fh4-btn-gold" id="car-act-buy" ${this.career.profile.credits < meta.priceCR ? 'disabled' : ''}>RESTAURA (${meta.priceCR.toLocaleString()} CR)</button>
            ` : isWheelOnly ? `
              <div class="fh4-unlock-hint">Esclusiva Wheelspin o acquisto diretto:</div>
              <button class="fh4-btn-gold" id="car-act-buy" ${this.career.profile.credits < meta.priceCR ? 'disabled' : ''}>ACQUISTA (${meta.priceCR.toLocaleString()} CR)</button>
            ` : `
              <button class="fh4-btn-gold" id="car-act-buy" ${this.career.profile.credits < meta.priceCR ? 'disabled' : ''}>
                ACQUISTA (${meta.priceCR.toLocaleString()} CR)
              </button>
            `}
          </div>
        </div>

        <div class="fh4-car-strip-dock">
          <div class="fh4-filter-bar">
            <button class="fh4-chip ${this.garageFilter === 'all' ? 'active' : ''}" data-gf="all">TUTTE (${list.length})</button>
            <button class="fh4-chip ${this.garageFilter === 'road' ? 'active' : ''}" data-gf="road">STRADALI & JDM</button>
            <button class="fh4-chip ${this.garageFilter === 'f1' ? 'active' : ''}" data-gf="f1">FORMULA 1</button>
            <button class="fh4-chip ${this.garageFilter === 'fav' ? 'active' : ''}" data-gf="fav">PREFERITE ★</button>
          </div>
          <div class="fh4-car-carousel">${cardsHtml}</div>
        </div>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-gf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.garageFilter = (btn.dataset.gf as 'all' | 'road' | 'f1' | 'fav') || 'all';
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-car-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.carId!;
        this.selectedCarId = id;
        const found = TEAMS.find((t) => t.id === id);
        if (found) {
          if (this.career.isCarOwned(id)) {
            this.settings.teamId = id;
          }
          this.callbacks.onSelectCarPreview(found);
          this.renderActiveTab();
        }
      });
    });

    this.contentHost.querySelector('#car-act-drive')?.addEventListener('click', () => {
      this.settings.teamId = activeTeam.id;
      this.callbacks.onLaunchOpenWorld({ online: this.mp.isConnected });
    });

    this.contentHost.querySelector('#car-act-upgrade')?.addEventListener('click', () => {
      this.settings.teamId = activeTeam.id;
      this.setTab('upgrade');
    });

    this.contentHost.querySelector('#car-act-fav')?.addEventListener('click', () => {
      const idx = this.career.profile.favoriteCarIds.indexOf(activeTeam.id);
      if (idx >= 0) this.career.profile.favoriteCarIds.splice(idx, 1);
      else this.career.profile.favoriteCarIds.push(activeTeam.id);
      this.career.save();
      this.renderActiveTab();
    });

    this.contentHost.querySelector('#car-act-buy')?.addEventListener('click', () => {
      const res = this.career.buyCar(activeTeam);
      if (res.ok) {
        this.settings.teamId = activeTeam.id;
        this.callbacks.onSelectCarPreview(activeTeam);
        this.renderActiveTab();
      }
    });
  }

  private _renderUpgradeWorkshop(): void {
    const team = this.getSelectedTeam();
    const upg = this.career.getUpgrades(team.id);
    const spec = computeEffectiveCarSpec(team, upg);

    let bodyHtml = '';
    if (this.upgradeSubTab === 'mech') {
      const nextEng = UPGRADE_CATALOG.engine[upg.engineLevel + 1];
      const nextExh = UPGRADE_CATALOG.exhaust[upg.exhaustLevel + 1];
      const nextBrk = UPGRADE_CATALOG.brakes[upg.brakesLevel + 1];
      const nextWgt = UPGRADE_CATALOG.weight[upg.weightLevel + 1];
      const nextAero = UPGRADE_CATALOG.aero[upg.aeroLevel + 1];

      const row = (label: string, curName: string, nextBtnHtml: string) => `
        <div class="fh4-upg-row">
          <div>
            <div class="fh4-upg-name">${label}</div>
            <div class="fh4-upg-tier">${curName}</div>
          </div>
          <div class="fh4-upg-right">${nextBtnHtml}</div>
        </div>
      `;

      const deltaTag = (mutator: (u: typeof upg) => void) => {
        const clone = { ...upg };
        mutator(clone);
        const diff = computeEffectiveCarSpec(team, clone).pi - spec.pi;
        return diff >= 0 ? `+${diff} PI` : `${diff} PI`;
      };

      bodyHtml = `
        <div class="fh4-upg-presets">
          <button class="fh4-chip" data-preset="drift">BUILD DRIFT</button>
          <button class="fh4-chip" data-preset="drag">BUILD DRAG</button>
          <button class="fh4-chip" data-preset="rally">BUILD RALLY</button>
          <button class="fh4-chip" data-preset="max">MAX S2 / X</button>
        </div>
        <div class="fh4-upg-list">
          ${row(
            'Motore & ECU',
            UPGRADE_CATALOG.engine[upg.engineLevel].name,
            nextEng
              ? `<button class="fh4-btn-gold" data-upg="engine" ${this.career.profile.credits < nextEng.cost ? 'disabled' : ''}>${deltaTag((u) => u.engineLevel++)} · ${nextEng.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX</span>`
          )}
          ${row(
            'Scarico & Anti-Lag',
            UPGRADE_CATALOG.exhaust[upg.exhaustLevel].name,
            nextExh
              ? `<button class="fh4-btn-gold" data-upg="exhaust" ${this.career.profile.credits < nextExh.cost ? 'disabled' : ''}>${deltaTag((u) => u.exhaustLevel++)} · ${nextExh.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX</span>`
          )}
          ${row(
            'Sovralimentazione',
            UPGRADE_CATALOG.turbo.find((t) => t.type === upg.turboType)?.name || 'Stock',
            `<div class="fh4-seg-group">${UPGRADE_CATALOG.turbo.map((t) => `
              <button class="fh4-seg-btn ${upg.turboType === t.type ? 'active' : ''}" data-turbo="${t.type}">${t.type === 'none' ? 'NA' : t.type.toUpperCase()}</button>
            `).join('')}</div>`
          )}
          ${row(
            'Mescola Pneumatici',
            UPGRADE_CATALOG.tires.find((t) => t.type === upg.tires)?.name || upg.tires,
            `<select id="upg-tires-sel" class="fh4-select">${UPGRADE_CATALOG.tires.map((t) => `
              <option value="${t.type}" ${upg.tires === t.type ? 'selected' : ''}>${t.name} (${t.cost > 0 ? t.cost.toLocaleString() + ' CR' : 'GRATIS'})</option>
            `).join('')}</select>`
          )}
          ${row(
            'Assetto & Sospensioni',
            UPGRADE_CATALOG.suspension.find((s) => s.type === upg.suspension)?.name || upg.suspension,
            `<div class="fh4-seg-group">${UPGRADE_CATALOG.suspension.map((s) => `
              <button class="fh4-seg-btn ${upg.suspension === s.type ? 'active' : ''}" data-susp="${s.type}">${s.type.toUpperCase()}</button>
            `).join('')}</div>`
          )}
          ${row(
            'Conversione Trazione',
            `ATTUALE: ${spec.drivetrain}`,
            `<div class="fh4-seg-group">${UPGRADE_CATALOG.drivetrain.map((d) => `
              <button class="fh4-seg-btn ${upg.drivetrain === d.type ? 'active' : ''}" data-dt="${d.type}">${d.type.toUpperCase()}</button>
            `).join('')}</div>`
          )}
          ${row(
            'Impianto Frenante',
            UPGRADE_CATALOG.brakes[upg.brakesLevel].name,
            nextBrk
              ? `<button class="fh4-btn-gold" data-upg="brakes" ${this.career.profile.credits < nextBrk.cost ? 'disabled' : ''}>${nextBrk.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX</span>`
          )}
          ${row(
            'Riduzione Peso',
            UPGRADE_CATALOG.weight[upg.weightLevel].name,
            nextWgt
              ? `<button class="fh4-btn-gold" data-upg="weight" ${this.career.profile.credits < nextWgt.cost ? 'disabled' : ''}>${deltaTag((u) => u.weightLevel++)} · ${nextWgt.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX</span>`
          )}
          ${row(
            'Aerodinamica Forza GT',
            UPGRADE_CATALOG.aero[upg.aeroLevel].name,
            nextAero
              ? `<button class="fh4-btn-gold" data-upg="aero" ${this.career.profile.credits < nextAero.cost ? 'disabled' : ''}>${deltaTag((u) => u.aeroLevel++)} · ${nextAero.cost.toLocaleString()} CR</button>`
              : `<span class="fh4-max-badge">MAX</span>`
          )}
        </div>
      `;
    } else if (this.upgradeSubTab === 'visual') {
      bodyHtml = `
        <div class="fh4-visual-block">
          <div class="fh4-field-label">COLORE CARROZZERIA</div>
          <div class="fh4-swatch-grid">
            ${PAINT_SWATCHES.map((hex) => `
              <button class="fh4-swatch-btn ${upg.paintColor === hex ? 'active' : ''}" data-paint="${hex}" style="background:${hex}"></button>
            `).join('')}
          </div>

          <div class="fh4-field-label" style="margin-top:14px">FINITURA MATERIALE</div>
          <div class="fh4-chip-wrap">
            ${FINISH_OPTIONS.map((f) => `
              <button class="fh4-chip ${upg.paintFinish === f.id ? 'active' : ''}" data-finish="${f.id}">${f.label}</button>
            `).join('')}
          </div>

          <div class="fh4-field-label" style="margin-top:14px">TARGA POSTERIORE 3D PERSONALIZZATA</div>
          <div class="fh4-inline-row">
            <input type="text" id="upg-plate-input" class="fh4-input" maxlength="8" value="${upg.plateText || 'HORIZON'}" placeholder="HORIZON">
            <button class="fh4-btn-secondary" id="upg-plate-apply">APPLICA</button>
          </div>

          <div class="fh4-field-label" style="margin-top:14px">NEON SOTTOSCOCCA (UNDERGLOW)</div>
          <div class="fh4-swatch-grid">
            <button class="fh4-swatch-btn ${!upg.underglowColor ? 'active' : ''}" data-ug="" style="background:#1e293b">OFF</button>
            ${['#ff1464', '#00d4ff', '#ffb703', '#22c55e', '#a855f7', '#ffffff'].map((hex) => `
              <button class="fh4-swatch-btn ${upg.underglowColor === hex ? 'active' : ''}" data-ug="${hex}" style="background:${hex}"></button>
            `).join('')}
          </div>
        </div>
      `;
    } else {
      const unlocked = upg.masteryNodes;
      bodyHtml = `
        <div class="fh4-mastery-head">
          <span>PUNTI ABILITÀ DISPONIBILI: <strong>${this.career.profile.skillPoints} SP</strong></span>
        </div>
        <div class="fh4-mastery-grid">
          ${CAR_MASTERY_NODES.map((node) => {
            const done = unlocked.includes(node.id);
            const prereqOk = !node.requires || unlocked.includes(node.requires);
            const canBuy = !done && prereqOk && this.career.profile.skillPoints >= node.costSP;
            return `
              <button class="fh4-mastery-node ${done ? 'unlocked' : ''}" data-mnode="${node.id}" ${!canBuy && !done ? 'disabled' : ''}>
                <div class="fh4-mnode-cost">${done ? 'ATTIVO' : `${node.costSP} SP`}</div>
                <div class="fh4-mnode-title">${node.title}</div>
                <div class="fh4-mnode-desc">${node.desc}</div>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    this.contentHost.innerHTML = `
      <div class="fh4-workshop-layout">
        <div class="fh4-workshop-panel">
          <div class="fh4-kicker">OFFICINA HORIZON · ${spec.powerHP} CV · ${spec.mass} KG · ${spec.topSpeedKmh} KM/H</div>
          <div class="fh4-home-car-row">
            <h2>${team.name}</h2>
            ${this._piBadgeHtml(spec.piClass, spec.pi)}
          </div>
          <div class="fh4-subtabs">
            <button class="fh4-chip ${this.upgradeSubTab === 'mech' ? 'active' : ''}" data-usub="mech">MECCANICA</button>
            <button class="fh4-chip ${this.upgradeSubTab === 'visual' ? 'active' : ''}" data-usub="visual">VERNICE & TARGA</button>
            <button class="fh4-chip ${this.upgradeSubTab === 'mastery' ? 'active' : ''}" data-usub="mastery">MAESTRIA (${this.career.profile.skillPoints} SP)</button>
          </div>
          ${bodyHtml}
        </div>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-usub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.upgradeSubTab = (btn.dataset.usub as 'mech' | 'visual' | 'mastery') || 'mech';
        this.callbacks.onCameraPreset(this.upgradeSubTab === 'visual' ? 'paint' : 'upgrade');
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.upg;
        if (k === 'engine') {
          const nxt = UPGRADE_CATALOG.engine[upg.engineLevel + 1];
          if (nxt) this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.engineLevel++; });
        } else if (k === 'exhaust') {
          const nxt = UPGRADE_CATALOG.exhaust[upg.exhaustLevel + 1];
          if (nxt) this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.exhaustLevel++; });
        } else if (k === 'brakes') {
          const nxt = UPGRADE_CATALOG.brakes[upg.brakesLevel + 1];
          if (nxt) this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.brakesLevel++; });
        } else if (k === 'weight') {
          const nxt = UPGRADE_CATALOG.weight[upg.weightLevel + 1];
          if (nxt) this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.weightLevel++; });
        } else if (k === 'aero') {
          const nxt = UPGRADE_CATALOG.aero[upg.aeroLevel + 1];
          if (nxt) this.career.applyUpgradePurchase(team.id, nxt.cost, (u) => { u.aeroLevel++; });
        }
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-turbo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = UPGRADE_CATALOG.turbo.find((t) => t.type === btn.dataset.turbo);
        if (item && upg.turboType !== item.type) {
          this.career.applyUpgradePurchase(team.id, item.cost, (u) => { u.turboType = item.type; });
          this.renderActiveTab();
        }
      });
    });

    this.contentHost.querySelector('#upg-tires-sel')?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value;
      const item = UPGRADE_CATALOG.tires.find((t) => t.type === val);
      if (item && upg.tires !== item.type) {
        this.career.applyUpgradePurchase(team.id, item.cost, (u) => { u.tires = item.type; });
        this.renderActiveTab();
      }
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-susp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = UPGRADE_CATALOG.suspension.find((s) => s.type === btn.dataset.susp);
        if (item && upg.suspension !== item.type) {
          this.career.applyUpgradePurchase(team.id, item.cost, (u) => { u.suspension = item.type; });
          this.callbacks.onSelectCarPreview(team);
          this.renderActiveTab();
        }
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-dt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = UPGRADE_CATALOG.drivetrain.find((d) => d.type === btn.dataset.dt);
        if (item && upg.drivetrain !== item.type) {
          this.career.applyUpgradePurchase(team.id, item.cost, (u) => { u.drivetrain = item.type; });
          this.renderActiveTab();
        }
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = btn.dataset.preset;
        const cost = 25000;
        if (this.career.profile.credits < cost) return;
        this.career.applyUpgradePurchase(team.id, cost, (u) => {
          if (p === 'drift') {
            u.engineLevel = Math.max(u.engineLevel, 2) as 0 | 1 | 2 | 3;
            u.turboType = 'single';
            u.tires = 'drift';
            u.suspension = 'drift';
            u.drivetrain = 'RWD';
          } else if (p === 'drag') {
            u.engineLevel = 3;
            u.turboType = 'twin';
            u.tires = 'slick';
            u.drivetrain = 'AWD';
            u.weightLevel = Math.max(u.weightLevel, 1) as 0 | 1 | 2;
          } else if (p === 'rally') {
            u.engineLevel = Math.max(u.engineLevel, 2) as 0 | 1 | 2 | 3;
            u.tires = 'rally';
            u.suspension = 'rally';
            u.drivetrain = 'AWD';
          } else if (p === 'max') {
            u.engineLevel = 3;
            u.exhaustLevel = 2;
            u.turboType = 'twin';
            u.tires = 'slick';
            u.suspension = 'race';
            u.brakesLevel = 2;
            u.weightLevel = 2;
            u.aeroLevel = 2;
          }
        });
        this.callbacks.onSelectCarPreview(team);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-paint]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.dataset.paint || '';
        upg.paintColor = hex;
        this.settings.customPaintColor = hex;
        this.career.save();
        this.callbacks.onSelectCarPreview(team);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-finish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fin = (btn.dataset.finish as PaintFinishType) || 'default';
        upg.paintFinish = fin;
        this.settings.customPaintFinish = fin;
        this.career.save();
        this.callbacks.onSelectCarPreview(team);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelector('#upg-plate-apply')?.addEventListener('click', () => {
      const inp = this.contentHost.querySelector('#upg-plate-input') as HTMLInputElement | null;
      const txt = (inp?.value || 'HORIZON').toUpperCase().slice(0, 8);
      upg.plateText = txt;
      this.career.save();
      this.callbacks.onSelectCarPreview(team);
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-ug]').forEach((btn) => {
      btn.addEventListener('click', () => {
        upg.underglowColor = btn.dataset.ug || '';
        this.career.save();
        this.callbacks.onSelectCarPreview(team);
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-mnode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = this.career.unlockMasteryNode(team.id, btn.dataset.mnode || '');
        if (res.ok) this.renderActiveTab();
      });
    });
  }

  private _renderFestival(): void {
    const p = this.career.profile;
    const season = this.settings.season || 'autumn';
    const tasksHtml = FESTIVAL_PLAYLIST.map((ch) => {
      const done = p.playlistCompletedIds.includes(ch.id);
      let cur = 0;
      if (ch.id === 'pl_speed_300') cur = p.stats.highestSpeedKmh;
      else if (ch.id === 'pl_drift_25k') cur = p.stats.totalDriftScore;
      else if (ch.id === 'pl_jump_90') cur = p.stats.longestJumpM;
      else if (ch.id === 'pl_drag_win') cur = p.stats.dragWins;
      else if (ch.id === 'pl_chain_50k') cur = p.stats.highestSkillChain;
      else if (ch.id === 'pl_barn_1') cur = p.foundBarnIds.length;
      const pct = Math.min(100, (cur / Math.max(1, ch.target)) * 100);
      const rewText = `+${ch.rewardCR.toLocaleString()} CR · +${ch.rewardFP} FP${ch.rewardSuperWheelspin ? ' · SUPER WS' : ch.rewardWheelspin ? ' · WS' : ''}`;
      return `
        <div class="fh4-playlist-card ${done ? 'claimed' : ''}">
          <div class="fh4-pl-top">
            <strong>${ch.title}</strong>
            <span class="fh4-pl-rew">${rewText}</span>
          </div>
          <p class="fh4-muted">${ch.desc}</p>
          <div class="fh4-stat-track"><div class="fh4-stat-fill" style="width:${pct.toFixed(0)}%"></div></div>
          <div class="fh4-pl-bot">
            <span>${Math.min(cur, ch.target).toLocaleString()} / ${ch.target.toLocaleString()} ${ch.unit}</span>
            ${done ? `<span class="fh4-max-badge">COMPLETATA</span>` : `<span>IN CORSO</span>`}
          </div>
        </div>
      `;
    }).join('');

    this.contentHost.innerHTML = `
      <div class="fh4-panel-scroll">
        <div class="fh4-section-header">
          <div>
            <div class="fh4-kicker">STAGIONE ATTIVA: ${SEASON_LABELS[season]} · PUNTI FORZATHON: ${p.forzathonPoints} FP</div>
            <h2>FESTIVAL PLAYLIST & FORZATHON SHOP</h2>
          </div>
        </div>
        <div class="fh4-card-grid">${tasksHtml}</div>

        <div class="fh4-section-header" style="margin-top:24px">
          <div>
            <div class="fh4-kicker">SPENDI I TUOI PUNTI FORZATHON (FP)</div>
            <h2>NEGOZIO FORZATHON</h2>
          </div>
        </div>
        <div class="fh4-card-grid">
          <div class="fh4-playlist-card">
            <strong>HORIZON WHEELSPIN</strong>
            <p class="fh4-muted">1 giro della ruota della fortuna Horizon.</p>
            <button class="fh4-btn-primary" data-fp-buy="wheelspin" ${p.forzathonPoints < 80 ? 'disabled' : ''}>ACQUISTA (80 FP)</button>
          </div>
          <div class="fh4-playlist-card">
            <strong>SUPER WHEELSPIN (3 RULLI)</strong>
            <p class="fh4-muted">3 premi contemporanei con alte probabilità di Auto Leggendarie.</p>
            <button class="fh4-btn-gold" data-fp-buy="super_wheelspin" ${p.forzathonPoints < 200 ? 'disabled' : ''}>ACQUISTA (200 FP)</button>
          </div>
          <div class="fh4-playlist-card">
            <strong>PORSCHE 911 GT3 RS HORIZON EDITION</strong>
            <p class="fh4-muted">Edizione speciale Forza con livrea e bonus esclusivi!</p>
            <button class="fh4-btn-gold" data-fp-buy="porsche_gt3_fe" ${p.forzathonPoints < 450 || this.career.isCarOwned('porsche_gt3_fe') ? 'disabled' : ''}>
              ${this.career.isCarOwned('porsche_gt3_fe') ? 'GIÀ IN GARAGE' : 'ACQUISTA (450 FP)'}
            </button>
          </div>
        </div>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-fp-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = btn.dataset.fpBuy as 'wheelspin' | 'super_wheelspin' | 'porsche_gt3_fe';
        if (this.career.buyForzathonItem(item).ok) this.renderActiveTab();
      });
    });
  }

  private _renderOnline(): void {
    const membersHtml = this.mp.members.map((m) => `
      <div class="fh4-member-row">
        <div>
          <strong>${m.name}</strong> ${m.isHost ? '<span class="fh4-host-tag">HOST</span>' : ''}
          <span class="fh4-member-car">${TEAMS.find((t) => t.id === m.teamId)?.shortName || m.teamId}</span>
        </div>
        <div>
          ${m.piClass && m.piScore ? this._piBadgeHtml(m.piClass as PIClass, m.piScore) : ''}
          <span class="fh4-ping">${m.pingMs}ms</span>
        </div>
      </div>
    `).join('');

    const chatHtml = this.mp.chatMessages.slice(-8).map((c) => `
      <div class="fh4-chat-line"><strong style="color:${c.color}">${c.sender}:</strong> ${c.text}</div>
    `).join('');

    this.contentHost.innerHTML = `
      <div class="fh4-panel-scroll">
        <div class="fh4-section-header">
          <div>
            <div class="fh4-kicker">WEBRTC P2P + MULTI-TAB SYNC · FINO A 10 GIOCATORI</div>
            <h2>HORIZON LIFE & CONVOY MULTIPLAYER</h2>
          </div>
        </div>

        <div class="fh4-online-grid">
          <div class="fh4-online-card">
            <div class="fh4-kicker">OPEN WORLD IN TEMPO REALE</div>
            <h3>GUIDA CON ALTRI GIOCATORI IN HORIZON VALLEY</h3>
            <p class="fh4-muted">Unisciti alla sessione pubblica Horizon Life o crea un Convoy privato con i tuoi amici. Tutti guidano insieme nella mappa 3.2×3.2 km con targhette 3D PI, sfide Testa a Testa [X], Drag sincronizzati e Clacson [T]!</p>

            <div class="fh4-inline-row" style="margin:12px 0">
              <input type="text" id="mp-driver-name" class="fh4-input" value="${this.mp.driverName}" maxlength="16" placeholder="Nome Pilota">
              <button class="fh4-btn-secondary" id="mp-save-name">SALVA NOME</button>
            </div>

            <div class="fh4-online-actions">
              <button class="fh4-btn-primary" id="mp-join-horizon-life">ENTRA IN HORIZON LIFE (OPEN WORLD LIVE)</button>
              <button class="fh4-btn-cyan" id="mp-create-convoy">CREA CONVOY PRIVATO</button>
            </div>

            <div class="fh4-inline-row" style="margin-top:12px">
              <input type="text" id="mp-join-code" class="fh4-input" placeholder="Codice Convoy (es. APEX-4821)">
              <button class="fh4-btn-gold" id="mp-join-btn">ENTRA CON CODICE</button>
            </div>
          </div>

          <div class="fh4-online-card">
            <div class="fh4-kicker">STATO SESSIONE CONVOY</div>
            <h3>${this.mp.isConnected ? `STANZA ${this.mp.roomCode}` : 'NON CONNESSO'}</h3>
            <p class="fh4-muted">${this.mp.statusText || 'Scegli Horizon Life o crea un Convoy per invitare amici.'}</p>

            ${this.mp.isConnected ? `
              <div class="fh4-inline-row" style="margin:10px 0">
                <button class="fh4-btn-secondary" id="mp-copy-invite">COPIA LINK INVITO</button>
                <button class="fh4-btn-primary" id="mp-enter-ow-now">VAI IN OPEN WORLD ORA</button>
                <button class="fh4-btn-ghost" id="mp-leave-btn">ESCI</button>
              </div>
              <div class="fh4-member-list">${membersHtml}</div>
              <div class="fh4-chat-box">${chatHtml || '<div class="fh4-muted">Nessun messaggio...</div>'}</div>
              <div class="fh4-inline-row" style="margin-top:8px">
                <input type="text" id="mp-chat-input" class="fh4-input" placeholder="Scrivi in chat Convoy...">
                <button class="fh4-btn-secondary" id="mp-chat-send">INVIA</button>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;

    this.contentHost.querySelector('#mp-save-name')?.addEventListener('click', () => {
      const inp = document.getElementById('mp-driver-name') as HTMLInputElement | null;
      if (inp?.value) {
        this.mp.setDriverName(inp.value);
        this.refreshHeader();
      }
    });
    this.contentHost.querySelector('#mp-join-horizon-life')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: true });
    });
    this.contentHost.querySelector('#mp-create-convoy')?.addEventListener('click', () => {
      this.mp.createRoom(this.selectedCarId, this.settings.compound, {
        trackId: 'horizon_valley',
        weather: this.settings.weather,
        timeOfDay: this.settings.timeOfDay,
        season: this.settings.season || 'autumn',
        mode: 'open_world',
        openWorldConvoy: true,
        reverseTrack: false,
        fillWithBots: false
      });
      this.renderActiveTab();
    });
    this.contentHost.querySelector('#mp-join-btn')?.addEventListener('click', () => {
      const code = (document.getElementById('mp-join-code') as HTMLInputElement | null)?.value || '';
      if (this.mp.joinRoom(code, this.selectedCarId, this.settings.compound)) {
        this.renderActiveTab();
      }
    });
    this.contentHost.querySelector('#mp-copy-invite')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(this.mp.getInviteUrl()).catch(() => {});
      const btn = document.getElementById('mp-copy-invite');
      if (btn) btn.textContent = 'LINK COPIATO!';
    });
    this.contentHost.querySelector('#mp-enter-ow-now')?.addEventListener('click', () => {
      this.callbacks.onLaunchOpenWorld({ online: true, roomCode: this.mp.roomCode });
    });
    this.contentHost.querySelector('#mp-leave-btn')?.addEventListener('click', () => {
      this.mp.leaveRoom();
      this.renderActiveTab();
    });
    this.contentHost.querySelector('#mp-chat-send')?.addEventListener('click', () => {
      const inp = document.getElementById('mp-chat-input') as HTMLInputElement | null;
      if (inp?.value.trim()) {
        this.mp.sendChatMessage(inp.value);
        inp.value = '';
        this.renderActiveTab();
      }
    });
  }

  private _renderSettings(): void {
    const s = this.settings;
    const bonusObj = computeDifficultyCreditBonus(s);
    const qCfg = QUALITY_CONFIG[s.quality];
    const season = s.season || 'autumn';

    let rightHtml = '';
    if (this.settingsCat === 'graphics') {
      const gpuLabel = this.gpuInfo.isSoftware
        ? `CPU FALLBACK: ${this.gpuInfo.name}`
        : `GPU ATTIVA: ${this.gpuInfo.name}`;
      const fxDesc = this.gpuInfo.isSoftware
        ? 'Safe Fast Path (Attiva Accelerazione Hardware in Chrome per FH6 Ultra 60+ FPS!)'
        : s.quality === 'ultra'
          ? 'WebGL2 MSAA 2x + Linear HDR Bloom + ACES Filmic + Sun God-Rays'
          : qCfg.postProcessing
            ? 'WebGL2 MSAA 2x + Fast HDR Bloom + ForzaTech Grading'
            : 'Direct Swapchain Fast Path';

      rightHtml = `
        <div class="fh4-set-banner">
          <div>
            <strong>PRESET ATTIVO: ${qCfg.label.toUpperCase()}</strong>
            <div class="fh4-muted">DPR max ${this.gpuInfo.isSoftware ? '0.80x (CPU)' : `${qCfg.maxDpr}x`} · Ombre ${!this.gpuInfo.isSoftware && qCfg.shadows ? qCfg.shadowMapSize + 'px PCF' : 'OFF'} · ${fxDesc}</div>
            <div class="fh4-gpu-chip-row">
              <span class="fh4-gpu-pill ${this.gpuInfo.isSoftware ? 'warn' : ''}">${gpuLabel}</span>
              <span class="fh4-menu-fps-pill" id="fh4-set-live-fps">${this.liveFpsText}</span>
            </div>
          </div>
          <span class="fh4-fps-badge">${this.gpuInfo.isSoftware ? 'MODALITÀ CPU SAFE' : s.quality === 'low' ? 'MAX FPS' : s.quality === 'ultra' ? 'FH6 ULTRA' : '90+ FPS'}</span>
        </div>

        <div class="fh4-set-row">
          <div><strong>Qualità Grafica</strong><div class="fh4-muted">Ultra FH6: Linear HDR Bloom, Sun God-Rays, pozzanghere speculari, erba &amp; felci 3D, MSAA 2x (60+ FPS RTX)</div></div>
          <div class="fh4-seg-group">
            ${(['low', 'medium', 'high', 'ultra'] as QualityPreset[]).map((q) => `
              <button class="fh4-seg-btn ${s.quality === q ? 'active' : ''}" data-set="quality" data-val="${q}">${q.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Stagione Horizon Valley</strong><div class="fh4-muted">Cambia bioma, foglie, neve e ghiaccia il Lago Smeraldo in Inverno</div></div>
          <div class="fh4-seg-group">
            ${(['spring', 'summer', 'autumn', 'winter'] as SeasonType[]).map((sn) => `
              <button class="fh4-seg-btn ${season === sn ? 'active' : ''}" data-set="season" data-val="${sn}">${SEASON_LABELS[sn]}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Ora del Giorno</strong><div class="fh4-muted">Illuminazione atmosferica dinamica</div></div>
          <div class="fh4-seg-group">
            ${(['day', 'sunset', 'dawn', 'night'] as TimeOfDayType[]).map((td) => `
              <button class="fh4-seg-btn ${(s.timeOfDay || 'day') === td ? 'active' : ''}" data-set="timeOfDay" data-val="${td}">${td.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Meteo</strong><div class="fh4-muted">Asciutto, Nuvoloso o Pioggia con asfalto bagnato</div></div>
          <div class="fh4-seg-group">
            ${(['dry', 'overcast', 'rain'] as WeatherType[]).map((wt) => `
              <button class="fh4-seg-btn ${s.weather === wt ? 'active' : ''}" data-set="weather" data-val="${wt}">${wt.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Densità Traffico Open World</strong><div class="fh4-muted">Auto civili su autostrade e strade</div></div>
          <div class="fh4-seg-group">
            ${(['off', 'low', 'normal'] as const).map((td) => `
              <button class="fh4-seg-btn ${(s.trafficDensity || 'normal') === td ? 'active' : ''}" data-set="trafficDensity" data-val="${td}">${td.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Mostra Contatore FPS</strong><div class="fh4-muted">FPS + millisecondi frame in tempo reale</div></div>
          <button class="fh4-toggle ${s.showFps !== false ? 'on' : ''}" data-toggle="showFps">${s.showFps !== false ? 'ATTIVO' : 'DISATTIVO'}</button>
        </div>
      `;
    } else if (this.settingsCat === 'difficulty') {
      rightHtml = `
        <div class="fh4-set-banner fh4-banner-gold">
          <div>
            <strong>BONUS CREDITI DIFFICOLTÀ</strong>
            <div class="fh4-muted">${bonusObj.breakdown.join(' · ') || 'Disattiva gli aiuti per guadagnare fino a +95% CR extra!'}</div>
          </div>
          <span class="fh4-fps-badge" style="background:#ffb703;color:#111">+${bonusObj.totalPct}% CR</span>
        </div>

        <div class="fh4-set-row">
          <div><strong>Livello Drivatar / IA</strong></div>
          <div class="fh4-seg-group">
            ${(['rookie', 'pro', 'ace', 'legend'] as const).map((d) => `
              <button class="fh4-seg-btn ${s.difficulty === d ? 'active' : ''}" data-set="difficulty" data-val="${d}">${d.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>ABS (Antibloccaggio Freni)</strong><div class="fh4-muted">OFF = +10% CR</div></div>
          <button class="fh4-toggle ${s.abs ? 'on' : ''}" data-toggle="abs">${s.abs ? 'ON' : 'OFF (+10% CR)'}</button>
        </div>

        <div class="fh4-set-row">
          <div><strong>Controllo Trazione (TCS)</strong><div class="fh4-muted">OFF = +15% CR</div></div>
          <div class="fh4-seg-group">
            ${(['off', 'med', 'full'] as const).map((tc) => `
              <button class="fh4-seg-btn ${s.tractionControl === tc ? 'active' : ''}" data-set="tractionControl" data-val="${tc}">${tc.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>

        <div class="fh4-set-row">
          <div><strong>Cambio Manuale (Q/E)</strong><div class="fh4-muted">Manuale = +10% CR</div></div>
          <button class="fh4-toggle ${s.manualGearbox ? 'on' : ''}" data-toggle="manualGearbox">${s.manualGearbox ? 'MANUALE (+10% CR)' : 'AUTOMATICO'}</button>
        </div>

        <div class="fh4-set-row">
          <div><strong>Assistenza Controsterzo Drift</strong><div class="fh4-muted">Mantiene derapate fluide stile Forza Horizon</div></div>
          <button class="fh4-toggle ${s.driftAssist !== false ? 'on' : ''}" data-toggle="driftAssist">${s.driftAssist !== false ? 'ON' : 'OFF'}</button>
        </div>

        <div class="fh4-set-row">
          <div><strong>Riavvolgimento Forza [BACKSPACE / Y]</strong><div class="fh4-muted">OFF = +10% CR</div></div>
          <button class="fh4-toggle ${s.rewindEnabled !== false ? 'on' : ''}" data-toggle="rewindEnabled">${s.rewindEnabled !== false ? 'ATTIVO' : 'OFF (+10% CR)'}</button>
        </div>
      `;
    } else if (this.settingsCat === 'audio') {
      rightHtml = `
        <div class="fh4-set-row">
          <div><strong>Audio Master</strong></div>
          <button class="fh4-toggle ${s.audioEnabled !== false ? 'on' : ''}" data-toggle="audioEnabled">${s.audioEnabled !== false ? 'ATTIVO' : 'MUTO'}</button>
        </div>
        <div class="fh4-set-row">
          <div><strong>Stazione Radio Festival [N]</strong><div class="fh4-muted">Musica procedurale sincronizzata al Festival</div></div>
          <div class="fh4-seg-group">
            ${(['pulse', 'bass', 'synth', 'off'] as const).map((st) => `
              <button class="fh4-seg-btn ${(s.radioStation || 'pulse') === st ? 'active' : ''}" data-set="radioStation" data-val="${st}">${st.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>
        <div class="fh4-set-row">
          <div><strong>Volume Master</strong><span>${s.masterVolume}%</span></div>
          <input type="range" class="fh4-range" min="0" max="100" value="${s.masterVolume}" data-range="masterVolume">
        </div>
        <div class="fh4-set-row">
          <div><strong>Volume Motore & Scarico</strong><span>${s.engineVolume}%</span></div>
          <input type="range" class="fh4-range" min="0" max="150" value="${s.engineVolume}" data-range="engineVolume">
        </div>
      `;
    } else if (this.settingsCat === 'controls') {
      rightHtml = `
        <div class="fh4-set-row">
          <div><strong>Sensibilità Sterzo</strong><span>${s.steerSensitivity}%</span></div>
          <input type="range" class="fh4-range" min="50" max="160" value="${s.steerSensitivity}" data-range="steerSensitivity">
        </div>
        <div class="fh4-set-row">
          <div><strong>Linearità Sterzo</strong><span>${s.steerLinearity}%</span></div>
          <input type="range" class="fh4-range" min="80" max="200" value="${s.steerLinearity}" data-range="steerLinearity">
        </div>
        <div class="fh4-set-row">
          <div><strong>Volante Sim-Racing / Gamepad USB</strong><div class="fh4-muted">Logitech, Thrustmaster, Fanatec, Xbox/PS Controller</div></div>
          <button class="fh4-btn-secondary" id="set-webhid-btn">RILEVA VOLANTE USB</button>
        </div>
        <div class="fh4-controls-legend">
          <div><kbd>WASD</kbd> / <kbd>Frecce</kbd> Guida</div>
          <div><kbd>SPAZIO</kbd> Freno a mano (Drift)</div>
          <div><kbd>SHIFT</kbd> Boost / DRS</div>
          <div><kbd>M</kbd> Mappa Open World</div>
          <div><kbd>F</kbd> Modalità Foto & Drone</div>
          <div><kbd>BACKSPACE</kbd> / <kbd>Y</kbd> Riavvolgi 10s</div>
          <div><kbd>INVIO</kbd> Avvia Evento al Portale</div>
          <div><kbd>X</kbd> Sfida Testa a Testa</div>
          <div><kbd>T</kbd> Clacson · <kbd>N</kbd> Radio · <kbd>C</kbd> Camera</div>
        </div>
      `;
    } else {
      const sb = Boolean(this.career.profile.sandboxUnlockAll);
      rightHtml = `
        <div class="fh4-set-row">
          <div><strong>Stile HUD di Guida</strong><div class="fh4-muted">Zero sfocature costose per garantire massimi FPS</div></div>
          <div class="fh4-seg-group">
            ${(['horizon', 'f1', 'minimal'] as const).map((hp) => `
              <button class="fh4-seg-btn ${(s.hudPreset || 'horizon') === hp ? 'active' : ''}" data-set="hudPreset" data-val="${hp}">${hp.toUpperCase()}</button>
            `).join('')}
          </div>
        </div>
        <div class="fh4-set-row">
          <div><strong>Unità Velocità</strong></div>
          <div class="fh4-seg-group">
            <button class="fh4-seg-btn ${s.speedUnits === 'kmh' ? 'active' : ''}" data-set="speedUnits" data-val="kmh">KM/H</button>
            <button class="fh4-seg-btn ${s.speedUnits === 'mph' ? 'active' : ''}" data-set="speedUnits" data-val="mph">MPH</button>
          </div>
        </div>
        <div class="fh4-set-row">
          <div><strong>Modalità Sandbox (Sblocca tutte le 28 Auto)</strong><div class="fh4-muted">Opzionale: disattiva per la Carriera Vera progressiva</div></div>
          <button class="fh4-toggle ${sb ? 'on' : ''}" id="set-sandbox-toggle">${sb ? 'SANDBOX ATTIVO' : 'CARRIERA VERA'}</button>
        </div>
        <div class="fh4-set-row">
          <div><strong>Salvataggio Carriera JSON</strong><div class="fh4-muted">Esporta backup o ripristina progressi</div></div>
          <div class="fh4-inline-actions">
            <button class="fh4-btn-secondary" id="car-export-save">ESPORTA JSON</button>
            <button class="fh4-btn-ghost" id="car-reset-save">RESET CARRIERA</button>
          </div>
        </div>
      `;
    }

    this.contentHost.innerHTML = `
      <div class="fh4-settings-layout">
        <aside class="fh4-settings-rail">
          <div class="fh4-kicker">IMPOSTAZIONI</div>
          <button class="fh4-rail-btn ${this.settingsCat === 'graphics' ? 'active' : ''}" data-scat="graphics">${uiIcon('graphics', 16)}<span>Grafica & FPS</span></button>
          <button class="fh4-rail-btn ${this.settingsCat === 'difficulty' ? 'active' : ''}" data-scat="difficulty">${uiIcon('difficulty', 16)}<span>Difficoltà & CR</span></button>
          <button class="fh4-rail-btn ${this.settingsCat === 'audio' ? 'active' : ''}" data-scat="audio">${uiIcon('audio', 16)}<span>Audio & Radio</span></button>
          <button class="fh4-rail-btn ${this.settingsCat === 'controls' ? 'active' : ''}" data-scat="controls">${uiIcon('controls', 16)}<span>Comandi & Volante</span></button>
          <button class="fh4-rail-btn ${this.settingsCat === 'career' ? 'active' : ''}" data-scat="career">${uiIcon('hud', 16)}<span>HUD & Carriera</span></button>
        </aside>
        <div class="fh4-settings-body">${rightHtml}</div>
      </div>
    `;

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-scat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settingsCat = (btn.dataset.scat as SettingsCategoryId) || 'graphics';
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.set as keyof GameSettings;
        const val = btn.dataset.val!;
        (this.settings as unknown as Record<string, unknown>)[key] = val;
        if (key === 'season') this.callbacks.onSeasonChange(val as SeasonType);
        if (key === 'radioStation') this.callbacks.onRadioChange?.(val as 'pulse' | 'bass' | 'synth' | 'off');
        this.callbacks.onSettingsChanged();
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.toggle as keyof GameSettings;
        const cur = Boolean((this.settings as unknown as Record<string, unknown>)[key]);
        (this.settings as unknown as Record<string, unknown>)[key] = !cur;
        this.callbacks.onSettingsChanged();
        this.renderActiveTab();
      });
    });

    this.contentHost.querySelectorAll<HTMLInputElement>('[data-range]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const key = inp.dataset.range as keyof GameSettings;
        (this.settings as unknown as Record<string, unknown>)[key] = Number(inp.value);
        this.callbacks.onSettingsChanged();
      });
    });

    this.contentHost.querySelector('#set-sandbox-toggle')?.addEventListener('click', () => {
      this.career.profile.sandboxUnlockAll = !this.career.profile.sandboxUnlockAll;
      this.career.save();
      this.renderActiveTab();
    });

    this.contentHost.querySelector('#set-webhid-btn')?.addEventListener('click', async () => {
      const res = await this.callbacks.onRequestWebHID?.();
      const btn = document.getElementById('set-webhid-btn');
      if (btn && res) btn.textContent = res.slice(0, 24);
    });

    this.contentHost.querySelector('#car-export-save')?.addEventListener('click', () => {
      const json = this.career.exportJSON();
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `apex-horizon-2.0-save.json`;
      a.click();
    });

    this.contentHost.querySelector('#car-reset-save')?.addEventListener('click', () => {
      this.career.resetCareer();
      this.selectedCarId = this.career.profile.ownedCarIds[0] || 'bmw_m4';
      this.settings.teamId = this.selectedCarId;
      this.callbacks.onSelectCarPreview(this.getSelectedTeam());
      this.renderActiveTab();
    });
  }
}
