/**
 * APEX HORIZON 3.0 — Multi-Layer Interactive World Map [M] (5.5 × 5.5 km · 10 Biomes!)
 * 3 Selectable Map Layers:
 *  1. STRADALE (Crisp Forza Vector Road Network + Mediterranean Sea + Emerald Lake)
 *  2. SPUTNIK SATELLITE (Pre-Baked 512×512 Orbital Relief Terrain + Red Canyon + Coast + City + Tactical Crosshair)
 *  3. VISTA 3D LIVE (Real-Time Overhead Photorealistic 3D Horizon Valley Camera + 3D-Projected Interactive Pins!)
 * Supports: 32 Events (incl. 18km The Goliath & Forzathon Live), 40 Bonus Boards, 7 Barn Finds, & 4 Purchasable Player Houses!
 */
import * as THREE from 'three';
import type { SeasonType } from '../core/types';
import {
  HorizonWorldNetwork,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_RADIUS,
  SEA_SHORE_Z,
  STADIUM_CENTER_X,
  STADIUM_CENTER_Z,
  STADIUM_RADIUS,
  WORLD_HALF_SIZE,
  getBiomeAt,
  type WorldEventDef,
  type WorldHouseDef
} from '../world/roadNetwork';
import type { CareerManager } from '../core/progression';

export type MapFilterId = 'all' | 'races' | 'pr' | 'drift' | 'drag' | 'houses' | 'collectibles' | 'online';
export type MapLayerMode = 'road' | 'sputnik' | 'aerial3d';

export interface OnlineMapPlayer {
  id: string;
  name: string;
  piClass: string;
  piScore: number;
  x: number;
  z: number;
  isDrivatar?: boolean;
}

export interface Aerial3DMapState {
  active: boolean;
  centerX: number;
  centerZ: number;
  zoom: number;
}

export interface MapCallbacks {
  onSetGps: (x: number, z: number, label: string) => void;
  onFastTravel: (x: number, z: number, costCr: number) => boolean;
  onStartEvent: (ev: WorldEventDef) => void;
  onBuyOrSelectHouse?: (house: WorldHouseDef) => { ok: boolean; msg: string };
  onClose: () => void;
  onAerial3DChange?: (state: Aerial3DMapState) => void;
  project3DToScreen?: (wx: number, wy: number, wz: number) => [number, number] | null;
}

const BIOME_IT: Record<string, string> = {
  festival: 'HORIZON FESTIVAL HUB',
  highway: 'AUTOSTRADA 4 CORSIE',
  airport: 'AEROPORTO & DRAG STRIP',
  alpine: 'PASSO ALPINO 12-TORNANTI',
  port: 'PORTO INDUSTRIALE DRIFT',
  lake_rally: 'LAGO SMERALDO',
  city: 'COASTAL CITY & NEON DOWNTOWN',
  coast: 'COSTA MEDITERRANEA & PONTE',
  canyon: 'RED CANYON & BAJA DESERT',
  stadium: 'HORIZON STUNT STADIUM'
};

export class HorizonWorldMapUI {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private inspector: HTMLElement;
  private sputnikReadout: HTMLElement;
  private activeFilter: MapFilterId = 'all';
  private layerMode: MapLayerMode = 'road';

  // Camera pan/zoom state in world coordinates (scaled cleanly for 5.5 × 5.5 km!)
  private centerX = 0;
  private centerZ = 0;
  private zoom = 0.112; // pixels per meter (frames all 10 biomes across 5.5x5.5 km cleanly!)
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;
  private hoverWorldX = 0;
  private hoverWorldZ = 0;
  private hoverScreenX = 0;
  private hoverScreenY = 0;
  private pointerInside = false;

  private selectedEvent: WorldEventDef | null = null;
  private selectedHouse: WorldHouseDef | null = null;
  private selectedPoint: { x: number; z: number; title: string; subtitle: string } | null = null;

  private playerX = 0;
  private playerZ = 0;
  private playerYaw = 0;
  private season: SeasonType = 'autumn';
  private gpsRoute: THREE.Vector3[] = [];
  private onlinePlayers: OnlineMapPlayer[] = [];

  // Pre-baked 512×512 Sputnik orbital satellite canvas cached by season
  private satCanvas: HTMLCanvasElement | null = null;
  private satBakedSeason: SeasonType | null = null;
  private readonly satSpan = (WORLD_HALF_SIZE + 250) * 2; // 6000m [-3000..+3000]

  constructor(
    private readonly network: HorizonWorldNetwork,
    private readonly career: CareerManager,
    private readonly callbacks: MapCallbacks
  ) {
    this.root = document.createElement('div');
    this.root.id = 'fh4-world-map-modal';
    this.root.className = 'fh4-map-modal hidden';
    this.root.innerHTML = `
      <div class="fh4-map-topbar">
        <div class="fh4-map-brand">
          <span class="fh4-map-kicker">HORIZON VALLEY EXPANDED · 5.5 × 5.5 KM · 10 BIOMI</span>
          <h2>MAPPA DEL MONDO</h2>
        </div>

        <div class="fh4-map-layers" id="fh4-map-layers">
          <button class="fh4-layer-btn active" data-layer="road">STRADALE</button>
          <button class="fh4-layer-btn" data-layer="sputnik">SPUTNIK SATELLITE</button>
          <button class="fh4-layer-btn" data-layer="aerial3d">VISTA 3D LIVE</button>
        </div>

        <div class="fh4-map-filters" id="fh4-map-filters">
          <button class="fh4-chip active" data-f="all">TUTTI</button>
          <button class="fh4-chip" data-f="races">GARE</button>
          <button class="fh4-chip" data-f="pr">PR STUNT</button>
          <button class="fh4-chip" data-f="drift">DRIFT</button>
          <button class="fh4-chip" data-f="drag">DRAG</button>
          <button class="fh4-chip" data-f="houses">CASE</button>
          <button class="fh4-chip" data-f="collectibles">TESORI</button>
          <button class="fh4-chip" data-f="online">ONLINE</button>
        </div>

        <button class="fh4-btn-ghost" id="fh4-map-close">CHIUDI [M]</button>
      </div>
      <div class="fh4-map-body">
        <div class="fh4-map-stage">
          <canvas class="fh4-map-canvas" id="fh4-map-canvas"></canvas>
          <div class="fh4-sputnik-readout hidden" id="fh4-sputnik-readout">SAT-ORBIT · X: 0m · Z: 0m · ALT: 2m</div>
        </div>
        <aside class="fh4-map-inspector" id="fh4-map-inspector"></aside>
      </div>
      <div class="fh4-map-footer">
        <span>TRASCINA PER SPOSTARE · ROTELLA PER ZOOM · CLICCA PER GPS, CASE O VIAGGIO RAPIDO</span>
        <span id="fh4-map-stats-summary"></span>
      </div>
    `;
    document.body.appendChild(this.root);

    this.canvas = this.root.querySelector('#fh4-map-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.inspector = this.root.querySelector('#fh4-map-inspector') as HTMLElement;
    this.sputnikReadout = this.root.querySelector('#fh4-sputnik-readout') as HTMLElement;

    this.root.querySelector('#fh4-map-close')?.addEventListener('click', () => this.close());
    this.root.querySelectorAll<HTMLButtonElement>('#fh4-map-filters .fh4-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeFilter = (btn.dataset.f as MapFilterId) || 'all';
        this.root.querySelectorAll('#fh4-map-filters .fh4-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLButtonElement>('#fh4-map-layers .fh4-layer-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.setLayerMode((btn.dataset.layer as MapLayerMode) || 'road');
      });
    });

    this._bindCanvasEvents();
  }

  public setLayerMode(mode: MapLayerMode): void {
    this.layerMode = mode;
    this.root.querySelectorAll<HTMLButtonElement>('#fh4-map-layers .fh4-layer-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.layer === mode);
    });
    this.root.classList.toggle('map-aerial-3d', mode === 'aerial3d');
    this.sputnikReadout.classList.toggle('hidden', mode === 'road');
    if (mode === 'sputnik') {
      this._ensureSatelliteTexture();
    }
    this._notifyAerial3D();
    this.render();
  }

  public getLayerMode(): MapLayerMode {
    return this.layerMode;
  }

  private _notifyAerial3D(): void {
    this.callbacks.onAerial3DChange?.({
      active: this.isOpen() && this.layerMode === 'aerial3d',
      centerX: this.centerX,
      centerZ: this.centerZ,
      zoom: this.zoom
    });
  }

  public isOpen(): boolean {
    return !this.root.classList.contains('hidden');
  }

  public open(params: {
    playerX: number;
    playerZ: number;
    playerYaw: number;
    season: SeasonType;
    gpsRoute: THREE.Vector3[];
    onlinePlayers: OnlineMapPlayer[];
  }): void {
    this.playerX = params.playerX;
    this.playerZ = params.playerZ;
    this.playerYaw = params.playerYaw;
    this.season = params.season;
    this.gpsRoute = params.gpsRoute;
    this.onlinePlayers = params.onlinePlayers;
    this.centerX = params.playerX * 0.45;
    this.centerZ = params.playerZ * 0.45;
    this.hoverWorldX = params.playerX;
    this.hoverWorldZ = params.playerZ;

    this.root.classList.remove('hidden');
    this.root.classList.toggle('map-aerial-3d', this.layerMode === 'aerial3d');
    this._resize();
    if (this.layerMode === 'sputnik') this._ensureSatelliteTexture();
    this._notifyAerial3D();
    this._renderInspector();
    this.render();
  }

  public close(): void {
    this.root.classList.add('hidden');
    this.root.classList.remove('map-aerial-3d');
    this.callbacks.onAerial3DChange?.({
      active: false,
      centerX: this.centerX,
      centerZ: this.centerZ,
      zoom: this.zoom
    });
    this.callbacks.onClose();
  }

  public updateLiveState(
    playerX: number,
    playerZ: number,
    playerYaw: number,
    gpsRoute: THREE.Vector3[],
    onlinePlayers: OnlineMapPlayer[]
  ): void {
    this.playerX = playerX;
    this.playerZ = playerZ;
    this.playerYaw = playerYaw;
    this.gpsRoute = gpsRoute;
    this.onlinePlayers = onlinePlayers;
    if (this.isOpen()) this.render();
  }

  private _resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.max(400, Math.floor(rect.width));
    this.canvas.height = Math.max(300, Math.floor(rect.height));
  }

  private _worldToScreen(wx: number, wz: number): [number, number] {
    if (this.layerMode === 'aerial3d' && this.callbacks.project3DToScreen) {
      const wy = this.network.getGroundHeight(wx, wz, this.season);
      const proj = this.callbacks.project3DToScreen(wx, wy + 2.5, wz);
      if (proj) {
        const rect = this.canvas.getBoundingClientRect();
        return [proj[0] - rect.left, proj[1] - rect.top];
      }
    }
    const w = this.canvas.width;
    const h = this.canvas.height;
    const sx = w * 0.5 + (wx - this.centerX) * this.zoom;
    const sy = h * 0.5 - (wz - this.centerZ) * this.zoom;
    return [sx, sy];
  }

  private _screenToWorld(sx: number, sy: number): [number, number] {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const wx = this.centerX + (sx - w * 0.5) / this.zoom;
    const wz = this.centerZ - (sy - h * 0.5) / this.zoom;
    return [wx, wz];
  }

  /**
   * Generates a crisp 460×460 Orbital Sputnik Satellite Relief Texture spanning the entire
   * 6×6 km world with Mediterranean Sea, Red Canyon terracotta mesas, Coastal City footprint & Alpine peaks!
   */
  private _ensureSatelliteTexture(): void {
    if (this.satCanvas && this.satBakedSeason === this.season) return;
    const size = 460;
    const span = this.satSpan;
    const c = this.satCanvas ?? document.createElement('canvas');
    c.width = size;
    c.height = size;
    const sctx = c.getContext('2d')!;
    const img = sctx.createImageData(size, size);
    const d = img.data;
    const isWin = this.season === 'winter';
    const isAut = this.season === 'autumn';
    const isSpr = this.season === 'spring';

    for (let py = 0; py < size; py++) {
      const wz = (0.5 - py / size) * span;
      for (let px = 0; px < size; px++) {
        const wx = (px / size - 0.5) * span;
        const h0 = this.network.getGroundHeight(wx, wz, this.season, true);
        const hx = this.network.getGroundHeight(wx + 16, wz, this.season, true);
        const hz = this.network.getGroundHeight(wx, wz + 16, this.season, true);
        const slopeX = (hx - h0) / 16;
        const slopeZ = (hz - h0) / 16;
        const shade = THREE.MathUtils.clamp(0.84 - slopeX * 0.52 + slopeZ * 0.42, 0.36, 1.32);

        const dLake = Math.hypot(wx - LAKE_CENTER_X, wz - LAKE_CENTER_Z);
        const isSea = wz < SEA_SHORE_Z + 120 && h0 < 0.05;
        let r = 64, g = 92, b = 56;

        if (dLake < LAKE_RADIUS + 8 || isSea) {
          const depth = isSea
            ? THREE.MathUtils.clamp(-h0 / 6.0, 0, 1)
            : 1 - dLake / (LAKE_RADIUS + 8);
          if (isWin && !isSea) {
            r = 165 + depth * 40;
            g = 208 + depth * 32;
            b = 238 + depth * 15;
          } else {
            r = 10 + (1 - depth) * 26;
            g = 68 + (1 - depth) * 58;
            b = 108 + (1 - depth) * 48;
          }
        } else {
          const biome = getBiomeAt(wx, wz);
          const fbm =
            Math.sin(wx * 0.0083 + wz * 0.0041) * 0.45 +
            Math.cos(wx * 0.0147 - wz * 0.0193) * 0.30 +
            Math.sin(wx * 0.0371 + wz * 0.0289) * 0.16;
          const grain = fbm * 14;
          const wobble = fbm * 140;

          // Base seasonal forest / meadow / alpine palette
          if (isWin) {
            r = 178 + grain; g = 192 + grain; b = 208 + grain;
          } else if (biome === 'alpine' || h0 > 36) {
            const snowCap = THREE.MathUtils.clamp((h0 - 50) / 38, 0, 1);
            r = THREE.MathUtils.lerp(98, 212, snowCap) + grain * 0.7;
            g = THREE.MathUtils.lerp(104, 220, snowCap) + grain * 0.7;
            b = THREE.MathUtils.lerp(98, 230, snowCap) + grain * 0.7;
          } else if (biome === 'airport' || biome === 'port') {
            r = 76 + grain * 0.4; g = 82 + grain * 0.4; b = 88 + grain * 0.4;
          } else if (biome === 'stadium') {
            const inPitch = Math.hypot(wx - STADIUM_CENTER_X, wz - STADIUM_CENTER_Z) < STADIUM_RADIUS;
            r = inPitch ? 52 : 76 + grain * 0.5;
            g = inPitch ? 136 : 104 + grain * 0.5;
            b = inPitch ? 68 : 66 + grain * 0.5;
          } else if (isAut) {
            const autBlend = THREE.MathUtils.clamp((fbm + 0.35) * 0.85, 0, 1);
            r = THREE.MathUtils.lerp(66, 134, autBlend) + grain * 0.4;
            g = THREE.MathUtils.lerp(92, 86, autBlend) + grain * 0.4;
            b = THREE.MathUtils.lerp(48, 42, autBlend) + grain * 0.4;
          } else if (isSpr) {
            r = 62 + grain * 0.7; g = 112 + grain * 0.7; b = 58 + grain * 0.7;
          } else {
            r = 72 + grain * 0.7; g = 104 + grain * 0.7; b = 54 + grain * 0.7;
          }

          // Smooth organic feathered transition into Red Canyon & Baja Desert (West)
          const canyonBlend = THREE.MathUtils.smoothstep(-wx - wobble, 1180, 1520);
          if (canyonBlend > 0.01) {
            const mesa = THREE.MathUtils.clamp((h0 - 16) / 38, 0, 1);
            const cr = THREE.MathUtils.lerp(168, 186, mesa) + grain * 0.6;
            const cg = THREE.MathUtils.lerp(98, 82, mesa) + grain * 0.4;
            const cb = THREE.MathUtils.lerp(64, 52, mesa) + grain * 0.3;
            r = THREE.MathUtils.lerp(r, cr, canyonBlend);
            g = THREE.MathUtils.lerp(g, cg, canyonBlend);
            b = THREE.MathUtils.lerp(b, cb, canyonBlend);
          }

          // Smooth feathered transition into Coastal City & Neon Downtown concrete urban grid (East)
          const cityX = THREE.MathUtils.smoothstep(wx + wobble * 0.4, 1360, 1540) * (1 - THREE.MathUtils.smoothstep(wx, 2450, 2600));
          const cityZ = THREE.MathUtils.smoothstep(wz + wobble * 0.4, -1080, -900) * (1 - THREE.MathUtils.smoothstep(wz - wobble * 0.4, 900, 1080));
          const cityBlend = cityX * cityZ;
          if (cityBlend > 0.01) {
            r = THREE.MathUtils.lerp(r, 74 + grain * 0.3, cityBlend);
            g = THREE.MathUtils.lerp(g, 80 + grain * 0.3, cityBlend);
            b = THREE.MathUtils.lerp(b, 92 + grain * 0.4, cityBlend);
          }

          // Smooth golden Mediterranean sandy beach blend along Southern shoreline
          const beachBlend = THREE.MathUtils.smoothstep(-wz + wobble * 0.35, 1460, 1720) * (1 - THREE.MathUtils.smoothstep(h0, 2.5, 9.0));
          if (beachBlend > 0.01) {
            r = THREE.MathUtils.lerp(r, 192 + grain * 0.5, beachBlend);
            g = THREE.MathUtils.lerp(g, 172 + grain * 0.5, beachBlend);
            b = THREE.MathUtils.lerp(b, 128 + grain * 0.4, beachBlend);
          }

          if (Math.abs(h0 % 18) < 0.85) {
            r *= 0.86; g *= 0.86; b *= 0.86;
          }
          r *= shade; g *= shade; b *= shade;
        }

        const idx = (py * size + px) * 4;
        d[idx] = THREE.MathUtils.clamp(Math.round(r), 0, 255);
        d[idx + 1] = THREE.MathUtils.clamp(Math.round(g), 0, 255);
        d[idx + 2] = THREE.MathUtils.clamp(Math.round(b), 0, 255);
        d[idx + 3] = 255;
      }
    }
    sctx.putImageData(img, 0, 0);
    this.satCanvas = c;
    this.satBakedSeason = this.season;
  }

  private _bindCanvasEvents(): void {
    this.canvas.addEventListener('mousedown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.pointerInside = false;
      if (this.isOpen() && this.layerMode !== 'road') this.render();
    });
    window.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        this.pointerInside = true;
        this.hoverScreenX = e.clientX - rect.left;
        this.hoverScreenY = e.clientY - rect.top;
        const [wx, wz] = this._screenToWorld(this.hoverScreenX, this.hoverScreenY);
        this.hoverWorldX = wx;
        this.hoverWorldZ = wz;
      }

      if (!this.dragging) {
        if (this.isOpen() && this.layerMode !== 'road') {
          this._updateSputnikReadout();
          this.render();
        }
        return;
      }
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.centerX -= dx / this.zoom;
      this.centerZ += dy / this.zoom;
      const lim = WORLD_HALF_SIZE;
      this.centerX = THREE.MathUtils.clamp(this.centerX, -lim, lim);
      this.centerZ = THREE.MathUtils.clamp(this.centerZ, -lim, lim);
      this._notifyAerial3D();
      this._updateSputnikReadout();
      this.render();
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const mult = e.deltaY < 0 ? 1.15 : 0.87;
      this.zoom = THREE.MathUtils.clamp(this.zoom * mult, 0.085, 0.95);
      this._notifyAerial3D();
      this.render();
    }, { passive: false });

    this.canvas.addEventListener('click', (e) => {
      if (this.dragMoved) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const [wx, wz] = this._screenToWorld(sx, sy);

      // 1. Check click on 4 Player Houses
      let hitHouse: WorldHouseDef | null = null;
      if (this.activeFilter === 'all' || this.activeFilter === 'houses') {
        for (const h of this.network.houses) {
          const [hx, hy] = this._worldToScreen(h.x, h.z);
          if (Math.hypot(hx - sx, hy - sy) < 22) {
            hitHouse = h;
            break;
          }
        }
      }
      if (hitHouse) {
        this.selectedHouse = hitHouse;
        this.selectedEvent = null;
        this.selectedPoint = null;
        this._renderInspector();
        this.render();
        return;
      }

      // 2. Check click on 32 Events
      let hitEv: WorldEventDef | null = null;
      let hitDist = 24;
      for (const ev of this.network.events) {
        if (!this._passesFilter(ev)) continue;
        const [ex, ey] = this._worldToScreen(ev.x, ev.z);
        const d = Math.hypot(ex - sx, ey - sy);
        if (d < hitDist) {
          hitDist = d;
          hitEv = ev;
        }
      }

      this.selectedHouse = null;
      if (hitEv) {
        this.selectedEvent = hitEv;
        this.selectedPoint = { x: hitEv.x, z: hitEv.z, title: hitEv.name, subtitle: hitEv.subtitle };
      } else {
        this.selectedEvent = null;
        this.selectedPoint = {
          x: Math.round(wx),
          z: Math.round(wz),
          title: 'PUNTO SULLA MAPPA',
          subtitle: `${BIOME_IT[getBiomeAt(wx, wz)] || 'HORIZON VALLEY'} (${Math.round(wx)}m, ${Math.round(wz)}m)`
        };
      }
      this._renderInspector();
      this.render();
    });
  }

  private _updateSputnikReadout(): void {
    const tx = this.pointerInside ? this.hoverWorldX : this.centerX;
    const tz = this.pointerInside ? this.hoverWorldZ : this.centerZ;
    const alt = Math.round(this.network.getGroundHeight(tx, tz, this.season));
    const bio = BIOME_IT[getBiomeAt(tx, tz)] || 'HORIZON VALLEY';
    const tag = this.layerMode === 'aerial3d' ? 'DRONE 3D LIVE' : 'SPUTNIK ORBITAL';
    this.sputnikReadout.textContent = `${tag} · X: ${Math.round(tx)}m · Z: ${Math.round(tz)}m · ALT: ${alt}m · ${bio}`;
  }

  private _passesFilter(ev: WorldEventDef): boolean {
    if (this.activeFilter === 'all') return true;
    if (this.activeFilter === 'races') return ['hillclimb', 'road_sprint', 'street_scene', 'dirt_rally', 'goliath', 'forzathon_live', 'festival_hub'].includes(ev.type);
    if (this.activeFilter === 'pr') return ['speed_trap', 'speed_zone', 'danger_sign'].includes(ev.type);
    if (this.activeFilter === 'drift') return ev.type === 'drift_zone';
    if (this.activeFilter === 'drag') return ev.type === 'drag_quarter' || ev.type === 'drag_half';
    return false;
  }

  private _renderInspector(): void {
    const ftCost = this.career.getFastTravelCost();
    const ownedHousesCount = (this.career.profile.ownedHouseIds || []).length;
    const sumEl = this.root.querySelector('#fh4-map-stats-summary');
    if (sumEl) {
      sumEl.textContent = `CASE: ${ownedHousesCount}/${this.network.houses.length} · CARTELLI: ${this.career.profile.smashedBoardIds.length}/${this.network.bonusBoards.length} · TESORI: ${this.career.profile.foundBarnIds.length}/${this.network.barnFinds.length} · ONLINE: ${this.onlinePlayers.filter((p) => !p.isDrivatar).length + 1}`;
    }

    if (this.selectedHouse) {
      const h = this.selectedHouse;
      const owned = this.career.isHouseOwned(h.id);
      const isActive = this.career.profile.activeHouseId === h.id;
      this.inspector.innerHTML = `
        <div class="fh4-map-card">
          <div class="fh4-map-tag" style="background:#ffb703;color:#111">CASA DEL GIOCATORE</div>
          <h3>${h.name}</h3>
          <p class="fh4-map-sub">${h.biomeLabel} · ${owned ? (isActive ? 'RESIDENZA ATTIVA' : 'POSSEDUTA') : h.priceCR.toLocaleString('it-IT') + ' CR'}</p>
          <div class="fh4-map-pb" style="border-left:3px solid ${h.accentColor};padding-left:10px;margin:10px 0;">
            <strong>PERK: ${h.perkTitle}</strong><br/>
            <span style="opacity:.82;font-size:12px;">${h.perkDesc}</span>
          </div>
          <div class="fh4-map-btns">
            <button class="fh4-btn-primary" id="map-house-action">
              ${owned ? (isActive ? 'RESIDENZA GIÀ ATTIVA' : 'IMPOSTA COME CASA BASE') : `ACQUISTA (${h.priceCR.toLocaleString('it-IT')} CR)`}
            </button>
            <button class="fh4-btn-secondary" id="map-act-gps">IMPOSTA PERCORSO GPS</button>
            <button class="fh4-btn-gold" id="map-act-ft">VIAGGIO RAPIDO (${ftCost === 0 ? 'GRATIS' : ftCost.toLocaleString() + ' CR'})</button>
          </div>
        </div>
      `;
      this.inspector.querySelector('#map-house-action')?.addEventListener('click', () => {
        if (this.callbacks.onBuyOrSelectHouse) {
          this.callbacks.onBuyOrSelectHouse(h);
        } else {
          this.career.buyHouse(h.id);
        }
        this._renderInspector();
        this.render();
      });
      this.inspector.querySelector('#map-act-gps')?.addEventListener('click', () => {
        this.callbacks.onSetGps(h.x, h.z, h.name);
        this.render();
      });
      this.inspector.querySelector('#map-act-ft')?.addEventListener('click', () => {
        if (this.callbacks.onFastTravel(h.x, h.z, ftCost)) this.close();
      });
      return;
    }

    if (this.selectedEvent) {
      const ev = this.selectedEvent;
      const rec = this.career.profile.prStuntRecords[ev.id];
      const starsStr = rec ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : '☆☆☆';
      this.inspector.innerHTML = `
        <div class="fh4-map-card">
          <div class="fh4-map-tag" style="background:${ev.color}">${ev.type.replace(/_/g, ' ').toUpperCase()}</div>
          <h3>${ev.name}</h3>
          <p class="fh4-map-sub">${ev.subtitle}</p>
          <div class="fh4-map-stars">${starsStr}</div>
          ${ev.starTargets[2] > 0 ? `
            <div class="fh4-map-targets">
              <div><span>1★</span><strong>${ev.starTargets[0]} ${ev.unit}</strong></div>
              <div><span>2★</span><strong>${ev.starTargets[1]} ${ev.unit}</strong></div>
              <div><span>3★</span><strong>${ev.starTargets[2]} ${ev.unit}</strong></div>
            </div>
          ` : ''}
          ${rec ? `<div class="fh4-map-pb">Record Personale: <strong>${rec.best} ${ev.unit}</strong></div>` : ''}
          <div class="fh4-map-btns">
            <button class="fh4-btn-primary" id="map-act-start">AVVIA EVENTO ORA</button>
            <button class="fh4-btn-secondary" id="map-act-gps">IMPOSTA PERCORSO GPS</button>
            <button class="fh4-btn-gold" id="map-act-ft">VIAGGIO RAPIDO (${ftCost === 0 ? 'GRATIS' : ftCost.toLocaleString() + ' CR'})</button>
          </div>
        </div>
      `;
      this.inspector.querySelector('#map-act-start')?.addEventListener('click', () => {
        this.callbacks.onStartEvent(ev);
        this.close();
      });
      this.inspector.querySelector('#map-act-gps')?.addEventListener('click', () => {
        this.callbacks.onSetGps(ev.x, ev.z, ev.name);
        this.render();
      });
      this.inspector.querySelector('#map-act-ft')?.addEventListener('click', () => {
        if (this.callbacks.onFastTravel(ev.x, ev.z, ftCost)) this.close();
      });
      return;
    }

    if (this.selectedPoint) {
      const pt = this.selectedPoint;
      this.inspector.innerHTML = `
        <div class="fh4-map-card">
          <div class="fh4-map-tag" style="background:#00d4ff">GPS WAYPOINT</div>
          <h3>${pt.title}</h3>
          <p class="fh4-map-sub">${pt.subtitle}</p>
          <div class="fh4-map-btns">
            <button class="fh4-btn-primary" id="map-act-gps">IMPOSTA PERCORSO GPS</button>
            <button class="fh4-btn-gold" id="map-act-ft">VIAGGIO RAPIDO (${ftCost === 0 ? 'GRATIS' : ftCost.toLocaleString() + ' CR'})</button>
          </div>
        </div>
      `;
      this.inspector.querySelector('#map-act-gps')?.addEventListener('click', () => {
        this.callbacks.onSetGps(pt.x, pt.z, pt.title);
        this.render();
      });
      this.inspector.querySelector('#map-act-ft')?.addEventListener('click', () => {
        if (this.callbacks.onFastTravel(pt.x, pt.z, ftCost)) this.close();
      });
      return;
    }

    this.inspector.innerHTML = `
      <div class="fh4-map-card">
        <div class="fh4-map-tag" style="background:#ff1464">HORIZON VALLEY 3.0</div>
        <h3>ESPLORA I 10 BIOMI</h3>
        <p class="fh4-map-sub">Scegli una destinazione o clicca una Casa / Evento sulla mappa:</p>
        <div class="fh4-map-biome-list">
          <button class="fh4-biome-btn" data-x="0" data-z="20">Festival Central Hub</button>
          <button class="fh4-biome-btn" data-x="1880" data-z="0">Coastal City &amp; Neon Downtown</button>
          <button class="fh4-biome-btn" data-x="420" data-z="-2095">Ponte Sospeso 800m &amp; Costa</button>
          <button class="fh4-biome-btn" data-x="-1840" data-z="-20">Red Canyon &amp; Baja Desert</button>
          <button class="fh4-biome-btn" data-x="1220" data-z="1940">Horizon Stunt Stadium</button>
          <button class="fh4-biome-btn" data-x="-110" data-z="420">Passo Alpino (12 Tornanti + Tunnel)</button>
          <button class="fh4-biome-btn" data-x="760" data-z="-410">Aeroporto &amp; Drag Strip</button>
          <button class="fh4-biome-btn" data-x="420" data-z="-615">Industrial Port Drift Park</button>
          <button class="fh4-biome-btn" data-x="-340" data-z="-180">Lago Smeraldo &amp; Dirt Rally</button>
          <button class="fh4-biome-btn" data-x="0" data-z="-620">Autostrada 4 Corsie</button>
        </div>
      </div>
    `;
    this.inspector.querySelectorAll<HTMLButtonElement>('.fh4-biome-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bx = Number(btn.dataset.x);
        const bz = Number(btn.dataset.z);
        this.callbacks.onSetGps(bx, bz, btn.textContent || 'GPS');
        this.centerX = bx;
        this.centerZ = bz;
        this._notifyAerial3D();
        this.render();
      });
    });
  }

  public render(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    ctx.clearRect(0, 0, w, h);

    if (this.layerMode === 'road') {
      ctx.fillStyle = this.season === 'winter' ? '#1c2a3a' : this.season === 'autumn' ? '#1b2028' : '#162126';
      ctx.fillRect(0, 0, w, h);

      // Mediterranean Sea fill along South Coast!
      const [, seaY] = this._worldToScreen(0, SEA_SHORE_Z);
      ctx.fillStyle = this.season === 'winter' ? 'rgba(30,64,104,0.68)' : 'rgba(12,96,138,0.58)';
      ctx.fillRect(0, seaY, w, Math.max(0, h - seaY));

      // Subtle Red Canyon west tint & Downtown east tint
      const [canyonEdge] = this._worldToScreen(-1380, 0);
      ctx.fillStyle = 'rgba(180, 83, 52, 0.14)';
      ctx.fillRect(0, 0, Math.max(0, canyonEdge), Math.min(h, seaY));

      const [cityEdge] = this._worldToScreen(1380, 0);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(Math.max(0, cityEdge), 0, Math.max(0, w - cityEdge), Math.min(h, seaY));

      // 500m World Coordinate Grid
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let gx = -2500; gx <= 2500; gx += 500) {
        const [sx] = this._worldToScreen(gx, 0);
        ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
      }
      for (let gz = -2500; gz <= 2500; gz += 500) {
        const [, sy] = this._worldToScreen(0, gz);
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
      }

      // Emerald Lake
      const [lx, ly] = this._worldToScreen(LAKE_CENTER_X, LAKE_CENTER_Z);
      ctx.fillStyle = this.season === 'winter' ? 'rgba(186,230,253,0.48)' : 'rgba(14,116,144,0.56)';
      ctx.beginPath();
      ctx.arc(lx, ly, LAKE_RADIUS * this.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.season === 'winter' ? '#bae6fd' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Horizon Stunt Stadium Ring
      const [stx, sty] = this._worldToScreen(STADIUM_CENTER_X, STADIUM_CENTER_Z);
      ctx.fillStyle = 'rgba(34,197,94,0.22)';
      ctx.beginPath();
      ctx.arc(stx, sty, STADIUM_RADIUS * this.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff1464';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (this.layerMode === 'sputnik') {
      this._ensureSatelliteTexture();
      ctx.fillStyle = '#0c1118';
      ctx.fillRect(0, 0, w, h);
      if (this.satCanvas) {
        const half = this.satSpan * 0.5;
        const [x0, y0] = this._worldToScreen(-half, half);
        const [x1, y1] = this._worldToScreen(half, -half);
        ctx.drawImage(this.satCanvas, x0, y0, x1 - x0, y1 - y0);
      }
      ctx.strokeStyle = 'rgba(0, 212, 255, 0.10)';
      ctx.lineWidth = 1;
      for (let gx = -2500; gx <= 2500; gx += 500) {
        const [sx] = this._worldToScreen(gx, 0);
        ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
      }
      for (let gz = -2500; gz <= 2500; gz += 500) {
        const [, sy] = this._worldToScreen(0, gz);
        ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
      }
    }

    // 2. Roads (Road & Sputnik layers)
    if (this.layerMode !== 'aerial3d') {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const seg of this.network.segments) {
        const [x0, y0] = this._worldToScreen(seg.x0, seg.z0);
        const [x1, y1] = this._worldToScreen(seg.x1, seg.z1);
        ctx.strokeStyle = seg.isBridge
          ? '#f87171'
          : this.layerMode === 'sputnik'
            ? (seg.surface === 'dirt' ? 'rgba(217,154,84,0.88)' : seg.surface === 'concrete' ? 'rgba(203,213,225,0.92)' : 'rgba(30,36,48,0.92)')
            : (seg.surface === 'dirt' ? '#b8864c' : seg.surface === 'concrete' ? '#94a3b8' : '#e2e8f0');
        ctx.lineWidth = Math.max(1.8, seg.halfWidth * this.zoom * (seg.isBridge ? 1.85 : 1.5));
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }

    // 3. Active Cyan A* GPS Route Line
    if (this.gpsRoute.length > 1) {
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = Math.max(3.2, 5.5 * this.zoom * 3.2);
      ctx.beginPath();
      this.gpsRoute.forEach((p, idx) => {
        const [px, py] = this._worldToScreen(p.x, p.z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // 4. All 10 Biome Region Labels!
    const biomeLabels: Array<[string, number, number]> = [
      ['HORIZON FESTIVAL', 0, 210],
      ['AIRPORT DRAG', 760, 0],
      ['PASSO ALPINO', -680, 960],
      ['PORT DRIFT', 680, -880],
      [this.season === 'winter' ? 'LAGO GHIACCIATO' : 'EMERALD LAKE', -780, -760],
      ['NEON DOWNTOWN', 1960, 140],
      ['PONTE ORIZZONTE 800m', 420, -2210],
      ['COSTA AZZURRA', 1620, -1720],
      ['RED CANYON & BAJA', -2080, 180],
      ['STUNT STADIUM', STADIUM_CENTER_X, STADIUM_CENTER_Z + 260]
    ];
    ctx.font = '800 10px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const [lbl, bx, bz] of biomeLabels) {
      const [sx, sy] = this._worldToScreen(bx, bz);
      if (this.layerMode !== 'road') {
        ctx.fillStyle = 'rgba(8,12,20,0.66)';
        const tw = ctx.measureText(lbl).width + 10;
        ctx.fillRect(sx - tw * 0.5, sy - 10, tw, 15);
        ctx.fillStyle = '#f8fafc';
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
      }
      ctx.fillText(lbl, sx, sy);
    }

    // 5. Collectibles: 40 Bonus Boards & 7 Barn Finds
    if (this.activeFilter === 'all' || this.activeFilter === 'collectibles') {
      for (const bd of this.network.bonusBoards) {
        const smashed = this.career.profile.smashedBoardIds.includes(bd.id);
        const [bx, by] = this._worldToScreen(bd.x, bd.z);
        ctx.fillStyle = smashed ? 'rgba(148,163,184,0.32)' : bd.kind === 'xp' ? '#ff1464' : '#00d4ff';
        ctx.fillRect(bx - 3, by - 3, 6, 6);
      }
      for (const bf of this.network.barnFinds) {
        const found = this.career.profile.foundBarnIds.includes(bf.id);
        const [bx, by] = this._worldToScreen(bf.x, bf.z);
        ctx.strokeStyle = found ? '#22c55e' : '#ffb703';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 9, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = found ? '#22c55e' : '#ffb703';
        ctx.font = '900 9px sans-serif';
        ctx.fillText('B', bx, by + 3);
      }
    }

    // 6. 4 Purchasable Player Houses (House Icon Pentagon!)
    if (this.activeFilter === 'all' || this.activeFilter === 'houses') {
      for (const house of this.network.houses) {
        const owned = this.career.isHouseOwned(house.id);
        const isSel = this.selectedHouse?.id === house.id;
        const [hx, hy] = this._worldToScreen(house.x, house.z);
        ctx.save();
        ctx.translate(hx, hy);
        ctx.fillStyle = owned ? '#ffb703' : '#f8fafc';
        ctx.strokeStyle = isSel ? '#ff1464' : '#0f172a';
        ctx.lineWidth = isSel ? 3 : 2;
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(10, -2);
        ctx.lineTo(7, 9);
        ctx.lineTo(-7, 9);
        ctx.lineTo(-10, -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = '900 9px sans-serif';
        ctx.fillText('H', 0, 5);
        ctx.restore();
      }
    }

    // 7. 32 Event & PR Stunt Pins (Gold Crown Ring for THE GOLIATH & Pulse Ring for FORZATHON LIVE!)
    for (const ev of this.network.events) {
      if (!this._passesFilter(ev)) continue;
      const [ex, ey] = this._worldToScreen(ev.x, ev.z);
      const isSel = this.selectedEvent?.id === ev.id;
      const isSpecial = ev.type === 'goliath' || ev.type === 'forzathon_live';

      if (isSpecial) {
        ctx.beginPath();
        ctx.arc(ex, ey, 16, 0, Math.PI * 2);
        ctx.strokeStyle = ev.type === 'goliath' ? '#ffb703' : '#ff1464';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(ex, ey, isSel ? 12 : isSpecial ? 11 : 8.5, 0, Math.PI * 2);
      ctx.fillStyle = ev.color;
      ctx.fill();
      ctx.lineWidth = isSel ? 3 : 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      const shortCode =
        ev.type === 'goliath' ? 'G' :
        ev.type === 'forzathon_live' ? 'FL' :
        ev.type === 'speed_trap' ? 'ST' :
        ev.type === 'speed_zone' ? 'SZ' :
        ev.type === 'drift_zone' ? 'DF' :
        ev.type === 'danger_sign' ? 'DS' :
        ev.type.startsWith('drag') ? 'DR' :
        ev.type === 'hillclimb' ? 'HC' :
        ev.type === 'festival_hub' ? 'H' : 'R';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 8.5px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shortCode, ex, ey + 3);
    }

    // 8. Live Online Convoy Players & 10 Drivatars
    if (this.activeFilter === 'all' || this.activeFilter === 'online') {
      for (const p of this.onlinePlayers) {
        const [px, py] = this._worldToScreen(p.x, p.z);
        ctx.beginPath();
        ctx.arc(px, py, p.isDrivatar ? 4.5 : 7.5, 0, Math.PI * 2);
        ctx.fillStyle = p.isDrivatar ? '#94a3b8' : '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        if (!p.isDrivatar) {
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 10px sans-serif';
          ctx.fillText(`${p.name} [${p.piClass}]`, px, py - 11);
        }
      }
    }

    // 9. Local Player Heading Arrow
    const [plx, ply] = this._worldToScreen(this.playerX, this.playerZ);
    ctx.save();
    ctx.translate(plx, ply);
    ctx.rotate(this.layerMode === 'aerial3d' ? -this.playerYaw : this.playerYaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ff1464';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 10. Sputnik Tactical Crosshair Reticle
    if (this.layerMode === 'sputnik' || this.layerMode === 'aerial3d') {
      const rx = this.pointerInside ? this.hoverScreenX : w * 0.5;
      const ry = this.pointerInside ? this.hoverScreenY : h * 0.5;
      ctx.save();
      ctx.strokeStyle = this.layerMode === 'sputnik' ? 'rgba(0, 212, 255, 0.72)' : 'rgba(255, 20, 100, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rx, ry, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rx - 38, ry); ctx.lineTo(rx - 10, ry);
      ctx.moveTo(rx + 10, ry); ctx.lineTo(rx + 38, ry);
      ctx.moveTo(rx, ry - 38); ctx.lineTo(rx, ry - 10);
      ctx.moveTo(rx, ry + 10); ctx.lineTo(rx, ry + 38);
      ctx.stroke();
      ctx.restore();
      this._updateSputnikReadout();
    }
  }
}
