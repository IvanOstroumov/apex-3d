/**
 * APEX HORIZON 2.0 — Full-Screen Interactive Forza Horizon Valley World Map [M]
 * Features:
 * - Pan & Zoom 2D tactical map of all 6 biomes + all roads + seasonal Emerald Lake
 * - Category Filters (Tutti / Eventi / PR Stunt / Drift / Drag / Tesori / Cartelli / Online)
 * - Live Player heading arrow, Live Online Convoy players, Drivatars, Active A* GPS Route
 * - Click any event, barn, or road to Set GPS Route, Fast Travel (CR), or Start Event Immediately!
 */
import * as THREE from 'three';
import type { SeasonType } from '../core/types';
import {
  HorizonWorldNetwork,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_RADIUS,
  type WorldEventDef
} from '../world/roadNetwork';
import type { CareerManager } from '../core/progression';

export type MapFilterId = 'all' | 'races' | 'pr' | 'drift' | 'drag' | 'collectibles' | 'online';

export interface OnlineMapPlayer {
  id: string;
  name: string;
  piClass: string;
  piScore: number;
  x: number;
  z: number;
  isDrivatar?: boolean;
}

export interface MapCallbacks {
  onSetGps: (x: number, z: number, label: string) => void;
  onFastTravel: (x: number, z: number, costCr: number) => boolean;
  onStartEvent: (ev: WorldEventDef) => void;
  onClose: () => void;
}

export class HorizonWorldMapUI {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private inspector: HTMLElement;
  private activeFilter: MapFilterId = 'all';

  // Camera pan/zoom state in world coordinates
  private centerX = 0;
  private centerZ = 0;
  private zoom = 0.24; // pixels per meter
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragMoved = false;

  private selectedEvent: WorldEventDef | null = null;
  private selectedPoint: { x: number; z: number; title: string; subtitle: string } | null = null;

  private playerX = 0;
  private playerZ = 0;
  private playerYaw = 0;
  private season: SeasonType = 'autumn';
  private gpsRoute: THREE.Vector3[] = [];
  private onlinePlayers: OnlineMapPlayer[] = [];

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
          <span class="fh4-map-kicker">HORIZON VALLEY • 3.2 × 3.2 KM</span>
          <h2>MAPPA DEL MONDO</h2>
        </div>
        <div class="fh4-map-filters" id="fh4-map-filters">
          <button class="fh4-chip active" data-f="all">TUTTI</button>
          <button class="fh4-chip" data-f="races">GARE & SCALATA</button>
          <button class="fh4-chip" data-f="pr">PR STUNT</button>
          <button class="fh4-chip" data-f="drift">DRIFT</button>
          <button class="fh4-chip" data-f="drag">DRAG</button>
          <button class="fh4-chip" data-f="collectibles">TESORI & CARTELLI</button>
          <button class="fh4-chip" data-f="online">ONLINE</button>
        </div>
        <button class="fh4-btn-ghost" id="fh4-map-close">CHIUDI [M]</button>
      </div>
      <div class="fh4-map-body">
        <canvas class="fh4-map-canvas" id="fh4-map-canvas"></canvas>
        <aside class="fh4-map-inspector" id="fh4-map-inspector"></aside>
      </div>
      <div class="fh4-map-footer">
        <span>TRASCINA PER SPOSTARE · ROTELLA PER ZOOM · CLICCA PER GPS / VIAGGIO RAPIDO</span>
        <span id="fh4-map-stats-summary"></span>
      </div>
    `;
    document.body.appendChild(this.root);

    this.canvas = this.root.querySelector('#fh4-map-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;
    this.inspector = this.root.querySelector('#fh4-map-inspector') as HTMLElement;

    this.root.querySelector('#fh4-map-close')?.addEventListener('click', () => this.close());
    this.root.querySelectorAll<HTMLButtonElement>('#fh4-map-filters .fh4-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeFilter = (btn.dataset.f as MapFilterId) || 'all';
        this.root.querySelectorAll('#fh4-map-filters .fh4-chip').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.render();
      });
    });

    this._bindCanvasEvents();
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

    this.root.classList.remove('hidden');
    this._resize();
    this._renderInspector();
    this.render();
  }

  public close(): void {
    this.root.classList.add('hidden');
    this.callbacks.onClose();
  }

  public updateLiveState(playerX: number, playerZ: number, playerYaw: number, gpsRoute: THREE.Vector3[], onlinePlayers: OnlineMapPlayer[]): void {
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
    const w = this.canvas.width;
    const h = this.canvas.height;
    // +Z is North (Up on map), +X is East (Right on map)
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

  private _bindCanvasEvents(): void {
    this.canvas.addEventListener('mousedown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.centerX -= dx / this.zoom;
      this.centerZ += dy / this.zoom;
      this.centerX = THREE.MathUtils.clamp(this.centerX, -1550, 1550);
      this.centerZ = THREE.MathUtils.clamp(this.centerZ, -1550, 1550);
      this.render();
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const mult = e.deltaY < 0 ? 1.15 : 0.87;
      this.zoom = THREE.MathUtils.clamp(this.zoom * mult, 0.14, 0.95);
      this.render();
    }, { passive: false });

    this.canvas.addEventListener('click', (e) => {
      if (this.dragMoved) return;
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const [wx, wz] = this._screenToWorld(sx, sy);

      // Check closest visible event within 22px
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

      if (hitEv) {
        this.selectedEvent = hitEv;
        this.selectedPoint = { x: hitEv.x, z: hitEv.z, title: hitEv.name, subtitle: hitEv.subtitle };
      } else {
        this.selectedEvent = null;
        this.selectedPoint = {
          x: Math.round(wx),
          z: Math.round(wz),
          title: 'PUNTO SULLA MAPPA',
          subtitle: `Coordinate (${Math.round(wx)}m, ${Math.round(wz)}m)`
        };
      }
      this._renderInspector();
      this.render();
    });
  }

  private _passesFilter(ev: WorldEventDef): boolean {
    if (this.activeFilter === 'all') return true;
    if (this.activeFilter === 'races') return ['hillclimb', 'road_sprint', 'street_scene', 'dirt_rally', 'festival_hub'].includes(ev.type);
    if (this.activeFilter === 'pr') return ['speed_trap', 'speed_zone', 'danger_sign'].includes(ev.type);
    if (this.activeFilter === 'drift') return ev.type === 'drift_zone';
    if (this.activeFilter === 'drag') return ev.type === 'drag_quarter' || ev.type === 'drag_half';
    return false;
  }

  private _renderInspector(): void {
    const ftCost = this.career.getFastTravelCost();
    const sumEl = this.root.querySelector('#fh4-map-stats-summary');
    if (sumEl) {
      sumEl.textContent = `CARTELLI: ${this.career.profile.smashedBoardIds.length}/${this.network.bonusBoards.length} · TESORI: ${this.career.profile.foundBarnIds.length}/${this.network.barnFinds.length} · ONLINE: ${this.onlinePlayers.filter((p) => !p.isDrivatar).length + 1}`;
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

    // Default Overview Panel: Quick Jump to all 6 Biomes!
    this.inspector.innerHTML = `
      <div class="fh4-map-card">
        <div class="fh4-map-tag" style="background:#ff1464">HORIZON VALLEY</div>
        <h3>ESPLORA I 6 BIOMI</h3>
        <p class="fh4-map-sub">Clicca un'icona sulla mappa o scegli una destinazione rapida:</p>
        <div class="fh4-map-biome-list">
          <button class="fh4-biome-btn" data-x="0" data-z="20">Festival Central Hub</button>
          <button class="fh4-biome-btn" data-x="760" data-z="-410">Aeroporto & Drag Strip</button>
          <button class="fh4-biome-btn" data-x="-110" data-z="420">Passo Alpino (12 Tornanti)</button>
          <button class="fh4-biome-btn" data-x="420" data-z="-615">Industrial Port Drift Park</button>
          <button class="fh4-biome-btn" data-x="-340" data-z="-180">Lago Smeraldo & Dirt Rally</button>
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
        this.render();
      });
    });
  }

  public render(): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 1. Clean Forza Map Background tinted subtly by season
    ctx.fillStyle = this.season === 'winter' ? '#1c2a3a' : this.season === 'autumn' ? '#1b2028' : '#162126';
    ctx.fillRect(0, 0, w, h);

    // Subtle topographic grid
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let gx = -1600; gx <= 1600; gx += 400) {
      const [sx] = this._worldToScreen(gx, 0);
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();
    }
    for (let gz = -1600; gz <= 1600; gz += 400) {
      const [, sy] = this._worldToScreen(0, gz);
      ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(w, sy); ctx.stroke();
    }

    // 2. Emerald Lake (Icy white-blue in Winter!)
    const [lx, ly] = this._worldToScreen(LAKE_CENTER_X, LAKE_CENTER_Z);
    ctx.fillStyle = this.season === 'winter' ? 'rgba(186,230,253,0.48)' : 'rgba(14,116,144,0.52)';
    ctx.beginPath();
    ctx.arc(lx, ly, LAKE_RADIUS * this.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = this.season === 'winter' ? '#bae6fd' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Draw All Roads (grouped by surface style)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const seg of this.network.segments) {
      const [x0, y0] = this._worldToScreen(seg.x0, seg.z0);
      const [x1, y1] = this._worldToScreen(seg.x1, seg.z1);
      ctx.strokeStyle = seg.surface === 'dirt' ? '#b8864c' : seg.surface === 'concrete' ? '#94a3b8' : '#e2e8f0';
      ctx.lineWidth = Math.max(2, seg.halfWidth * this.zoom * 1.45);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // 4. Active Cyan A* GPS Route Line
    if (this.gpsRoute.length > 1) {
      ctx.strokeStyle = '#00d4ff';
      ctx.lineWidth = Math.max(3.5, 5.5 * this.zoom * 3);
      ctx.beginPath();
      this.gpsRoute.forEach((p, idx) => {
        const [px, py] = this._worldToScreen(p.x, p.z);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // 5. Biome Region Labels
    const biomeLabels: Array<[string, number, number]> = [
      ['HORIZON FESTIVAL', 0, 190],
      ['AIRPORT DRAG STRIP', 760, 0],
      ['PASSO ALPINO (12 TORNANTI)', -680, 960],
      ['INDUSTRIAL PORT DRIFT', 680, -880],
      [this.season === 'winter' ? 'LAGO GHIACCIATO' : 'EMERALD LAKE RALLY', -780, -760],
      ['AUTOSTRADA 4 CORSIE', 1120, 620]
    ];
    ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    for (const [lbl, bx, bz] of biomeLabels) {
      const [sx, sy] = this._worldToScreen(bx, bz);
      ctx.fillText(lbl, sx, sy);
    }

    // 6. Collectibles: Bonus Boards & Barn Finds
    if (this.activeFilter === 'all' || this.activeFilter === 'collectibles') {
      for (const bd of this.network.bonusBoards) {
        const smashed = this.career.profile.smashedBoardIds.includes(bd.id);
        const [bx, by] = this._worldToScreen(bd.x, bd.z);
        ctx.fillStyle = smashed ? 'rgba(148,163,184,0.32)' : bd.kind === 'xp' ? '#ff1464' : '#00d4ff';
        ctx.fillRect(bx - 3.5, by - 3.5, 7, 7);
      }
      for (const bf of this.network.barnFinds) {
        const found = this.career.profile.foundBarnIds.includes(bf.id);
        const [bx, by] = this._worldToScreen(bf.x, bf.z);
        ctx.strokeStyle = found ? '#22c55e' : '#ffb703';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = found ? '#22c55e' : '#ffb703';
        ctx.font = '900 10px sans-serif';
        ctx.fillText('B', bx, by + 3.5);
      }
    }

    // 7. 18 Event & PR Stunt Pins
    for (const ev of this.network.events) {
      if (!this._passesFilter(ev)) continue;
      const [ex, ey] = this._worldToScreen(ev.x, ev.z);
      const isSel = this.selectedEvent?.id === ev.id;
      ctx.beginPath();
      ctx.arc(ex, ey, isSel ? 12 : 8.5, 0, Math.PI * 2);
      ctx.fillStyle = ev.color;
      ctx.fill();
      ctx.lineWidth = isSel ? 3 : 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      const shortCode =
        ev.type === 'speed_trap' ? 'ST' :
        ev.type === 'speed_zone' ? 'SZ' :
        ev.type === 'drift_zone' ? 'DF' :
        ev.type === 'danger_sign' ? 'DS' :
        ev.type.startsWith('drag') ? 'DR' :
        ev.type === 'hillclimb' ? 'HC' :
        ev.type === 'festival_hub' ? 'H' : 'R';
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 9px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(shortCode, ex, ey + 3);
    }

    // 8. Live Online Convoy Players & Free-Roam Drivatars
    if (this.activeFilter === 'all' || this.activeFilter === 'online') {
      for (const p of this.onlinePlayers) {
        const [px, py] = this._worldToScreen(p.x, p.z);
        ctx.beginPath();
        ctx.arc(px, py, p.isDrivatar ? 5 : 7.5, 0, Math.PI * 2);
        ctx.fillStyle = p.isDrivatar ? '#94a3b8' : '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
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
    ctx.rotate(this.playerYaw);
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
  }
}
