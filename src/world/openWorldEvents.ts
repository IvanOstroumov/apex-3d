/**
 * APEX HORIZON 2.0 — Zero-Reload Open-World Events, PR Stunts, Drag Tree,
 * Hillclimb Scalata, Bonus Boards & Barn Finds State Machine
 */
import * as THREE from 'three';
import type { CarState } from '../core/types';
import { HorizonWorldNetwork, type WorldEventDef, type WorldHouseDef } from './roadNetwork';
import type { DragTreeState, OpenWorldSceneHandle } from './openWorldBuilder';
import { CareerManager } from '../core/progression';
import { TEAMS } from '../core/config';

export interface ActiveEventHUDState {
  active: boolean;
  title: string;
  subtitle: string;
  accentColor: string;
  kind:
    | 'drift_zone'
    | 'speed_zone'
    | 'drag'
    | 'checkpoint_race'
    | 'head_to_head'
    | 'forzathon_live';
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryLabel: string;
  secondaryValue: string;
  progressText: string;
  // Drag Racing Christmas Tree UI
  dragTreeState?: DragTreeState;
  dragStats?: {
    rtMs: number | null;
    zeroTo100: number | null;
    zeroTo200: number | null;
    trapKmh: number;
    etSec: number;
  };
}

export interface WorldToastEvent {
  title: string;
  subtitle: string;
  detail: string;
  stars?: number; // 0..3
  accentColor: string;
  sound: 'fanfare' | 'wheelspin' | 'tick' | 'barn' | 'board';
  shatterPos?: THREE.Vector3;
  speedTrapKmh?: number;
}

export class OpenWorldEventController {
  public nearbyPortal: WorldEventDef | null = null;
  public nearbyHouse: WorldHouseDef | null = null;
  public activeHud: ActiveEventHUDState | null = null;
  public controlsLocked = false;

  // Cooldown per Speed Trap / Danger Sign so you don't re-trigger 10 times in 1 second
  private stuntCooldowns = new Map<string, number>();

  // Active zone / race / drag / Forzathon Live state
  private activeEvent: WorldEventDef | null = null;
  private activeKind: ActiveEventHUDState['kind'] | null = null;
  private timerSec = 0;
  private accumScore = 0;
  private speedSampleSum = 0;
  private speedSampleCount = 0;
  private checkpointIdx = 0;
  private waypoints: Array<[number, number, number]> = [];
  private h2hTargetName = '';
  private h2hRivalRemainingM = 0;
  private h2hRivalSpeedMS = 48;

  // Forzathon Live 3-Round state
  private flRound: 1 | 2 | 3 = 1;
  private flRoundProgress = 0;
  private flTimeLeftSec = 240;

  // Drag Racing state
  private dragPhase: 'idle' | 'staging' | 'amber1' | 'amber2' | 'amber3' | 'running' = 'idle';
  private dragPhaseTimer = 0;
  private dragGreenClock = 0;
  private dragRtMs: number | null = null;
  private drag0to100: number | null = null;
  private drag0to200: number | null = null;
  private dragTargetDistM = 402.3;
  private dragStartZ = -410;

  // Danger sign arming
  private armedDangerSign: WorldEventDef | null = null;

  constructor(
    private readonly network: HorizonWorldNetwork,
    private readonly worldScene: OpenWorldSceneHandle,
    private readonly career: CareerManager
  ) {}

  public isBusy(): boolean {
    return this.activeKind !== null;
  }

  public cancelActiveEvent(): void {
    this.activeEvent = null;
    this.activeKind = null;
    this.activeHud = null;
    this.controlsLocked = false;
    this.dragPhase = 'idle';
    this.worldScene.setDragTreeLight('off');
    this.worldScene.setRaceCheckpoints([], 0);
  }

  /**
   * Buy or activate a nearby Player House right from its driveway in Open World!
   */
  public interactNearbyHouse(onOpenHub?: () => void): WorldToastEvent | null {
    const house = this.nearbyHouse;
    if (!house) return null;
    if (this.career.isHouseOwned(house.id)) {
      this.career.setActiveHouse(house.id);
      onOpenHub?.();
      return {
        title: `${house.name.toUpperCase()} — RESIDENZA ATTIVA`,
        subtitle: `PERK: ${house.perkTitle}`,
        detail: 'Impostata come base di partenza in Horizon Valley!',
        accentColor: '#ffb703',
        sound: 'fanfare'
      };
    }
    const res = this.career.buyHouse(house.id);
    return {
      title: res.ok ? `NUOVA CASA ACQUISTATA!` : `CREDITI INSUFFICIENTI`,
      subtitle: house.name.toUpperCase(),
      detail: res.msg,
      stars: res.ok ? 3 : undefined,
      accentColor: res.ok ? '#ffb703' : '#ef4444',
      sound: res.ok ? 'barn' : 'tick'
    };
  }

  /**
   * Starts any Portal Event (Drag Strip, Hillclimb, Road Sprint, Street Scene, Dirt Rally, Drift Zone)
   * seamlessly inside Horizon Valley with zero reload!
   */
  public startPortalEvent(
    ev: WorldEventDef,
    player: CarState,
    onOpenFestivalHub?: () => void
  ): WorldToastEvent | null {
    if (ev.type === 'festival_hub') {
      onOpenFestivalHub?.();
      return null;
    }

    this.cancelActiveEvent();
    this.activeEvent = ev;
    this.timerSec = 0;
    this.accumScore = 0;
    this.speedSampleSum = 0;
    this.speedSampleCount = 0;

    if (ev.type === 'forzathon_live') {
      this.activeKind = 'forzathon_live';
      this.flRound = 1;
      this.flRoundProgress = 0;
      this.flTimeLeftSec = 240;
      return {
        title: 'FORZATHON LIVE AVVIATO!',
        subtitle: 'ROUND 1/3 · SPRINT VELOCITÀ (1.200m OLTRE 180 KM/H)',
        detail: 'Completa i 3 Round entro 4 minuti per +150 FP e 1 Super Wheelspin!',
        accentColor: '#ff1464',
        sound: 'fanfare'
      };
    }

    if (ev.type === 'drag_quarter' || ev.type === 'drag_half') {
      this.activeKind = 'drag';
      this.dragTargetDistM = ev.type === 'drag_quarter' ? 402.3 : 804.6;
      this.dragStartZ = ev.z;
      this.dragPhase = 'staging';
      this.dragPhaseTimer = 0.85;
      this.dragGreenClock = 0;
      this.dragRtMs = null;
      this.drag0to100 = null;
      this.drag0to200 = null;
      this.controlsLocked = true;

      // Place car cleanly on runway launch line
      player.pos.set(ev.x, ev.y, ev.z);
      player.prevPos.copy(player.pos);
      player.vel.set(0, 0, 0);
      player.speed = 0;
      player.lateralSpeed = 0;
      player.yaw = 0;
      player.prevYaw = 0;
      this.worldScene.setDragTreeLight('stage');
      this.worldScene.setRaceCheckpoints([[ev.x, ev.y, ev.z + this.dragTargetDistM]], 0, '#f97316');
      return {
        title: ev.name.toUpperCase(),
        subtitle: 'STAGING ATTIVO — PREPARATI AL VERDE',
        detail: 'Tieni premuto il gas per il Launch Control!',
        accentColor: '#f97316',
        sound: 'tick'
      };
    }

    if (ev.waypoints && ev.waypoints.length > 0) {
      this.activeKind = 'checkpoint_race';
      this.waypoints = ev.waypoints;
      this.checkpointIdx = 0;
      player.pos.set(ev.x, ev.y, ev.z);
      player.prevPos.copy(player.pos);
      player.vel.set(0, 0, 0);
      player.speed = 0;
      player.yaw = ev.yaw;
      player.prevYaw = ev.yaw;

      this.worldScene.setRaceCheckpoints(this.waypoints, 0, ev.color);
      this.worldScene.setGpsPath(this.waypoints.map(([x, y, z]) => new THREE.Vector3(x, y + 0.35, z)));

      return {
        title: ev.name.toUpperCase(),
        subtitle: ev.subtitle,
        detail: `Attraversa tutti i ${this.waypoints.length} checkpoint il più velocemente possibile!`,
        accentColor: ev.color,
        sound: 'fanfare'
      };
    }

    if (ev.type === 'drift_zone' && ev.endX !== undefined && ev.endZ !== undefined) {
      this.activeKind = 'drift_zone';
      player.pos.set(ev.x, ev.y, ev.z);
      player.prevPos.copy(player.pos);
      player.yaw = ev.yaw;
      this.worldScene.setRaceCheckpoints([[ev.endX, this.network.getGroundHeight(ev.endX, ev.endZ, 'autumn'), ev.endZ]], 0, '#ff1464');
      return {
        title: ev.name.toUpperCase(),
        subtitle: 'DRIFT ZONE AVVIATA',
        detail: `Target 3★: ${ev.starTargets[2].toLocaleString()} PTS — Usa SPAZIO (Freno a mano)!`,
        accentColor: '#ff1464',
        sound: 'tick'
      };
    }

    if (ev.type === 'speed_zone' && ev.endX !== undefined && ev.endZ !== undefined) {
      this.activeKind = 'speed_zone';
      player.pos.set(ev.x, ev.y, ev.z);
      player.prevPos.copy(player.pos);
      player.yaw = ev.yaw;
      this.worldScene.setRaceCheckpoints([[ev.endX, this.network.getGroundHeight(ev.endX, ev.endZ, 'autumn'), ev.endZ]], 0, '#00d4ff');
      return {
        title: ev.name.toUpperCase(),
        subtitle: 'SPEED ZONE AVVIATA',
        detail: `Mantieni media alta fino al traguardo! Target 3★: ${ev.starTargets[2]} km/h`,
        accentColor: '#00d4ff',
        sound: 'tick'
      };
    }

    return null;
  }

  /**
   * Instant Free-Roam Head-to-Head Duel against a Drivatar or Online Convoy Rival!
   */
  public startHeadToHead(
    player: CarState,
    rivalName: string,
    rivalSpeedKmh: number,
    destX?: number,
    destZ?: number
  ): WorldToastEvent {
    this.cancelActiveEvent();
    this.activeKind = 'head_to_head';
    this.timerSec = 0;
    this.h2hTargetName = rivalName;
    this.h2hRivalSpeedMS = Math.max(42, rivalSpeedKmh / 3.6);

    // Pick a scenic road destination ~1.1km away if not specified
    let tx = destX ?? 0;
    let tz = destZ ?? 0;
    if (destX === undefined || destZ === undefined) {
      let bestNode = this.network.gpsNodes[0];
      let bestScore = Infinity;
      for (const n of this.network.gpsNodes) {
        const d = Math.hypot(n.x - player.pos.x, n.z - player.pos.z);
        const err = Math.abs(d - 1050);
        if (err < bestScore) {
          bestScore = err;
          bestNode = n;
        }
      }
      tx = bestNode.x;
      tz = bestNode.z;
    }

    const ty = this.network.getGroundHeight(tx, tz, 'autumn');
    this.waypoints = [[tx, ty, tz]];
    this.checkpointIdx = 0;
    this.h2hRivalRemainingM = Math.hypot(tx - player.pos.x, tz - player.pos.z) * 1.12;
    this.worldScene.setRaceCheckpoints(this.waypoints, 0, '#ffb703');
    this.worldScene.setGpsPath(this.network.computeGpsRoute(player.pos.x, player.pos.z, tx, tz));

    return {
      title: `TESTA A TESTA VS ${rivalName}`,
      subtitle: 'SFIDA FREE-ROAM ATTIVA',
      detail: 'Raggiungi il traguardo prima del rivale per +12.000 CR!',
      accentColor: '#ffb703',
      sound: 'fanfare'
    };
  }

  private _computeStars(value: number, targets: [number, number, number], lowerIsBetter: boolean): number {
    if (lowerIsBetter) {
      if (value <= targets[2]) return 3;
      if (value <= targets[1]) return 2;
      if (value <= targets[0]) return 1;
      return 0;
    }
    if (value >= targets[2]) return 3;
    if (value >= targets[1]) return 2;
    if (value >= targets[0]) return 1;
    return 0;
  }

  private _recordStunt(id: string, val: number, stars: number, lowerIsBetter = false): void {
    const prev = this.career.profile.prStuntRecords[id];
    const better = !prev || (lowerIsBetter ? val < prev.best : val > prev.best);
    const clampedStars = Math.max(prev?.stars ?? 0, Math.min(3, Math.max(0, stars))) as 0 | 1 | 2 | 3;
    this.career.profile.prStuntRecords[id] = {
      best: better ? val : prev.best,
      stars: clampedStars
    };
    this.career.save();
  }

  private _award(cr: number, xp: number, fp: number, carId?: string): void {
    if (fp > 0) this.career.profile.forzathonPoints += fp;
    this.career.addCreditsAndXP(cr, xp, carId);
  }

  public update(dt: number, player: CarState, difficultyCrMult = 1.0): WorldToastEvent[] {
    const toasts: WorldToastEvent[] = [];

    for (const [k, v] of this.stuntCooldowns.entries()) {
      if (v - dt <= 0) this.stuntCooldowns.delete(k);
      else this.stuntCooldowns.set(k, v - dt);
    }

    // 1. Check 25 Smashable Bonus Boards!
    for (const bd of this.network.bonusBoards) {
      if (this.career.profile.smashedBoardIds.includes(bd.id)) continue;
      const dist = Math.hypot(player.pos.x - bd.x, player.pos.z - bd.z);
      if (dist < 3.9 && Math.abs(player.pos.y - bd.y) < 3.5) {
        this.career.profile.smashedBoardIds.push(bd.id);
        this._award(2500, bd.kind === 'xp' ? bd.xpAmount : 1500, 10, player.team.id);
        this.worldScene.hideBonusBoard(bd.id);
        toasts.push({
          title: bd.kind === 'xp' ? `CARTELLO XP +${bd.xpAmount.toLocaleString()}` : 'CARTELLO VIAGGIO RAPIDO!',
          subtitle: `CARTELLI DISTRUTTI: ${this.career.profile.smashedBoardIds.length} / ${this.network.bonusBoards.length}`,
          detail: bd.kind === 'fast_travel'
            ? `Costo Viaggio Rapido: ${this.career.getFastTravelCost().toLocaleString()} CR`
            : '+2.500 CR Bonus Esplorazione!',
          accentColor: bd.kind === 'xp' ? '#ff1464' : '#00d4ff',
          sound: 'board',
          shatterPos: new THREE.Vector3(bd.x, bd.y, bd.z)
        });
      }
    }

    // 2. Check 5 Hidden Barn Finds!
    for (const bf of this.network.barnFinds) {
      if (this.career.profile.foundBarnIds.includes(bf.id)) continue;
      const dist = Math.hypot(player.pos.x - bf.x, player.pos.z - bf.z);
      if (dist < 15.5) {
        this.career.profile.foundBarnIds.push(bf.id);
        this.career.unlockCarFree(bf.rewardCarId);
        this._award(15000, 3500, 35, player.team.id);
        this.career.checkPlaylistProgress();
        const carName = TEAMS.find((t) => t.id === bf.rewardCarId)?.name || bf.rewardCarId;
        toasts.push({
          title: `TESORO ABBANDONATO SCOPERTO!`,
          subtitle: `${bf.name.toUpperCase()} — ${carName}`,
          detail: `Auto leggendaria restaurata e aggiunta al tuo Garage! (+15.000 CR)`,
          stars: 3,
          accentColor: '#ffb703',
          sound: 'barn'
        });
      }
    }

    // 3. Check Nearby Player Houses & Automatic Drive-Through Speed Traps / Danger Signs!
    this.nearbyHouse = null;
    for (const h of this.network.houses) {
      const dh = Math.hypot(player.pos.x - h.x, player.pos.z - h.z);
      if (dh < 26) {
        this.nearbyHouse = h;
        break;
      }
    }

    this.nearbyPortal = null;
    let bestPortalDist = 28;
    const speedKmh = Math.abs(player.speed) * 3.6;
    if (speedKmh > this.career.profile.stats.highestSpeedKmh) {
      this.career.profile.stats.highestSpeedKmh = Math.round(speedKmh);
    }

    for (const ev of this.network.events) {
      const dist = Math.hypot(player.pos.x - ev.x, player.pos.z - ev.z);
      if (dist < bestPortalDist) {
        bestPortalDist = dist;
        this.nearbyPortal = ev;
      }

      if (ev.type === 'speed_trap' && dist < 14 && speedKmh > 80 && !this.stuntCooldowns.has(ev.id)) {
        this.stuntCooldowns.set(ev.id, 8.0);
        const stars = this._computeStars(speedKmh, ev.starTargets, false);
        const cr = Math.round((3000 + stars * 4500) * difficultyCrMult);
        const xp = 600 + stars * 900;
        this._recordStunt(ev.id, Math.round(speedKmh), stars);
        this._award(cr, xp, stars * 10, player.team.id);
        this.career.checkPlaylistProgress();
        toasts.push({
          title: `${ev.name.toUpperCase()} — ${Math.round(speedKmh)} KM/H`,
          subtitle: stars > 0 ? `AUTOVELOX COMPLETATO (${stars}★)` : `VELOCITÀ REGISTRATA`,
          detail: `+${cr.toLocaleString()} CR · +${xp.toLocaleString()} XP · Target 3★: ${ev.starTargets[2]} km/h`,
          stars,
          accentColor: '#00d4ff',
          sound: 'fanfare',
          speedTrapKmh: Math.round(speedKmh)
        });
      }

      if (ev.type === 'danger_sign' && dist < 24 && speedKmh > 60) {
        this.armedDangerSign = ev;
      }

      if (!this.activeKind && (ev.type === 'drift_zone' || ev.type === 'speed_zone') && dist < 15 && speedKmh > 35 && !this.stuntCooldowns.has(ev.id)) {
        this.activeEvent = ev;
        this.activeKind = ev.type;
        this.timerSec = 0;
        this.accumScore = 0;
        this.speedSampleSum = 0;
        this.speedSampleCount = 0;
        if (ev.endX !== undefined && ev.endZ !== undefined) {
          this.worldScene.setRaceCheckpoints([[ev.endX, this.network.getGroundHeight(ev.endX, ev.endZ, 'autumn'), ev.endZ]], 0, ev.color);
        }
      }
    }

    if (player.lastJumpDistM && player.lastJumpDistM > 14 && this.armedDangerSign) {
      const ds = this.armedDangerSign;
      this.armedDangerSign = null;
      if (!this.stuntCooldowns.has(ds.id)) {
        this.stuntCooldowns.set(ds.id, 6.0);
        const distM = Math.round(player.lastJumpDistM);
        if (distM > this.career.profile.stats.longestJumpM) {
          this.career.profile.stats.longestJumpM = distM;
        }
        const stars = this._computeStars(distM, ds.starTargets, false);
        const cr = Math.round((3500 + stars * 5500) * difficultyCrMult);
        const xp = 800 + stars * 1100;
        this._recordStunt(ds.id, distM, stars);
        this._award(cr, xp, stars * 12, player.team.id);
        this.career.checkPlaylistProgress();
        toasts.push({
          title: `${ds.name.toUpperCase()} — ${distM} METRI!`,
          subtitle: stars > 0 ? `SALTO PERICOLOSO (${stars}★)` : `SALTO REGISTRATO`,
          detail: `+${cr.toLocaleString()} CR · +${xp.toLocaleString()} XP · Target 3★: ${ds.starTargets[2]} m`,
          stars,
          accentColor: '#ffb703',
          sound: 'fanfare'
        });
      }
    }

    if (this.activeKind === 'drag' && this.activeEvent) {
      this._updateDrag(dt, player, difficultyCrMult, toasts);
    } else if (this.activeKind === 'drift_zone' && this.activeEvent) {
      this._updateDriftZone(dt, player, difficultyCrMult, toasts);
    } else if (this.activeKind === 'speed_zone' && this.activeEvent) {
      this._updateSpeedZone(dt, player, difficultyCrMult, toasts);
    } else if (this.activeKind === 'checkpoint_race' && this.activeEvent) {
      this._updateCheckpointRace(dt, player, difficultyCrMult, toasts);
    } else if (this.activeKind === 'head_to_head') {
      this._updateHeadToHead(dt, player, difficultyCrMult, toasts);
    } else if (this.activeKind === 'forzathon_live') {
      this._updateForzathonLive(dt, player, difficultyCrMult, toasts);
    }

    return toasts;
  }

  private _updateDrag(dt: number, player: CarState, crMult: number, toasts: WorldToastEvent[]): void {
    const ev = this.activeEvent!;
    const spdKmh = Math.abs(player.speed) * 3.6;

    if (this.dragPhase !== 'running') {
      this.dragPhaseTimer -= dt;
      if (this.dragPhaseTimer <= 0) {
        if (this.dragPhase === 'staging') {
          this.dragPhase = 'amber1';
          this.dragPhaseTimer = 0.5;
          this.worldScene.setDragTreeLight('amber1');
          toasts.push({ title: 'PRONTO...', subtitle: 'AMBER 1', detail: '', accentColor: '#fbbf24', sound: 'tick' });
        } else if (this.dragPhase === 'amber1') {
          this.dragPhase = 'amber2';
          this.dragPhaseTimer = 0.5;
          this.worldScene.setDragTreeLight('amber2');
        } else if (this.dragPhase === 'amber2') {
          this.dragPhase = 'amber3';
          this.dragPhaseTimer = 0.5;
          this.worldScene.setDragTreeLight('amber3');
        } else if (this.dragPhase === 'amber3') {
          this.dragPhase = 'running';
          this.controlsLocked = false;
          this.dragGreenClock = 0;
          this.worldScene.setDragTreeLight('green');
          toasts.push({ title: 'VIA!! FULL THROTTLE!', subtitle: 'LUCE VERDE', detail: '', accentColor: '#22c55e', sound: 'tick' });
        }
      }
    } else {
      this.dragGreenClock += dt;
      if (this.dragRtMs === null && (player.throttleInput > 0.25 || player.speed > 1.2)) {
        this.dragRtMs = Math.round(this.dragGreenClock * 1000);
      }
      if (this.drag0to100 === null && spdKmh >= 100) this.drag0to100 = this.dragGreenClock;
      if (this.drag0to200 === null && spdKmh >= 200) this.drag0to200 = this.dragGreenClock;

      const distRun = player.pos.z - this.dragStartZ;
      if (distRun >= this.dragTargetDistM) {
        const et = this.dragGreenClock;
        const trapKmh = Math.round(spdKmh);
        const stars = this._computeStars(et, ev.starTargets, true);
        const cr = Math.round((5000 + stars * 6500) * crMult);
        const xp = 1200 + stars * 1200;
        this._recordStunt(ev.id, Number(et.toFixed(2)), stars, true);
        if (stars >= 1) this.career.profile.stats.dragWins++;
        this._award(cr, xp, stars * 15, player.team.id);
        this.career.checkPlaylistProgress();

        const z100 = this.drag0to100 ? `${this.drag0to100.toFixed(2)}s` : '--';
        const z200 = this.drag0to200 ? `${this.drag0to200.toFixed(2)}s` : '--';
        toasts.push({
          title: `DRAG FINISH — ${et.toFixed(2)}s (${trapKmh} KM/H)`,
          subtitle: `RT: ${this.dragRtMs ?? 0}ms · 0-100: ${z100} · 0-200: ${z200}`,
          detail: `+${cr.toLocaleString()} CR · +${xp.toLocaleString()} XP · ${stars}★`,
          stars,
          accentColor: '#f97316',
          sound: 'fanfare'
        });
        this.cancelActiveEvent();
        return;
      }
    }

    const distRun = Math.max(0, player.pos.z - this.dragStartZ);
    const treeState: DragTreeState =
      this.dragPhase === 'staging' ? 'stage' :
      this.dragPhase === 'amber1' ? 'amber1' :
      this.dragPhase === 'amber2' ? 'amber2' :
      this.dragPhase === 'amber3' ? 'amber3' : 'green';

    this.activeHud = {
      active: true,
      title: ev.name,
      subtitle: 'DRAG RACING TELEMETRY',
      accentColor: '#f97316',
      kind: 'drag',
      primaryMetricLabel: 'TEMPO ET',
      primaryMetricValue: `${this.dragGreenClock.toFixed(2)}s`,
      secondaryLabel: 'DISTANZA',
      secondaryValue: `${Math.round(distRun)} / ${Math.round(this.dragTargetDistM)}m`,
      progressText: `0-100: ${this.drag0to100 ? this.drag0to100.toFixed(2) + 's' : '--'} · 0-200: ${this.drag0to200 ? this.drag0to200.toFixed(2) + 's' : '--'}`,
      dragTreeState: treeState,
      dragStats: {
        rtMs: this.dragRtMs,
        zeroTo100: this.drag0to100,
        zeroTo200: this.drag0to200,
        trapKmh: Math.round(spdKmh),
        etSec: this.dragGreenClock
      }
    };
  }

  private _updateDriftZone(dt: number, player: CarState, crMult: number, toasts: WorldToastEvent[]): void {
    const ev = this.activeEvent!;
    this.timerSec += dt;
    if (player.isDrifting) {
      const ang = Math.min(58, player.driftAngleDeg ?? 0);
      this.accumScore += ang * Math.abs(player.speed) * dt * 26;
    }

    const distToEnd = Math.hypot(player.pos.x - (ev.endX ?? 0), player.pos.z - (ev.endZ ?? 0));
    if (distToEnd < 24) {
      const score = Math.round(this.accumScore);
      const stars = this._computeStars(score, ev.starTargets, false);
      const cr = Math.round((4500 + stars * 6000) * crMult);
      const xp = 1000 + stars * 1200;
      this.career.profile.stats.totalDriftScore += score;
      this._recordStunt(ev.id, score, stars);
      this._award(cr, xp, stars * 12, player.team.id);
      this.career.checkPlaylistProgress();
      this.stuntCooldowns.set(ev.id, 10);
      toasts.push({
        title: `${ev.name.toUpperCase()} — ${score.toLocaleString()} PTS`,
        subtitle: `DRIFT ZONE COMPLETATA (${stars}★)`,
        detail: `+${cr.toLocaleString()} CR · +${xp.toLocaleString()} XP`,
        stars,
        accentColor: '#ff1464',
        sound: 'fanfare'
      });
      this.cancelActiveEvent();
      return;
    }

    if (this.timerSec > 110) {
      this.cancelActiveEvent();
      return;
    }

    this.activeHud = {
      active: true,
      title: ev.name,
      subtitle: 'DRIFT ZONE ATTIVA',
      accentColor: '#ff1464',
      kind: 'drift_zone',
      primaryMetricLabel: 'PUNTI DRIFT',
      primaryMetricValue: Math.round(this.accumScore).toLocaleString(),
      secondaryLabel: 'TRAGUARDO',
      secondaryValue: `${Math.round(distToEnd)}m`,
      progressText: `1★ ${ev.starTargets[0].toLocaleString()} · 2★ ${ev.starTargets[1].toLocaleString()} · 3★ ${ev.starTargets[2].toLocaleString()}`
    };
  }

  private _updateSpeedZone(dt: number, player: CarState, crMult: number, toasts: WorldToastEvent[]): void {
    const ev = this.activeEvent!;
    this.timerSec += dt;
    this.speedSampleSum += Math.abs(player.speed) * 3.6;
    this.speedSampleCount++;
    const avgKmh = this.speedSampleSum / Math.max(1, this.speedSampleCount);
    const distToEnd = Math.hypot(player.pos.x - (ev.endX ?? 0), player.pos.z - (ev.endZ ?? 0));

    if (distToEnd < 24) {
      const avgRound = Math.round(avgKmh);
      const stars = this._computeStars(avgRound, ev.starTargets, false);
      const cr = Math.round((4500 + stars * 5500) * crMult);
      const xp = 950 + stars * 1100;
      this._recordStunt(ev.id, avgRound, stars);
      this._award(cr, xp, stars * 10, player.team.id);
      this.career.checkPlaylistProgress();
      this.stuntCooldowns.set(ev.id, 10);
      toasts.push({
        title: `${ev.name.toUpperCase()} — MEDIA ${avgRound} KM/H`,
        subtitle: `SPEED ZONE COMPLETATA (${stars}★)`,
        detail: `+${cr.toLocaleString()} CR · +${xp.toLocaleString()} XP`,
        stars,
        accentColor: '#00d4ff',
        sound: 'fanfare'
      });
      this.cancelActiveEvent();
      return;
    }

    if (this.timerSec > 90) {
      this.cancelActiveEvent();
      return;
    }

    this.activeHud = {
      active: true,
      title: ev.name,
      subtitle: 'ZONA VELOCITÀ ATTIVA',
      accentColor: '#00d4ff',
      kind: 'speed_zone',
      primaryMetricLabel: 'VELOCITÀ MEDIA',
      primaryMetricValue: `${Math.round(avgKmh)} km/h`,
      secondaryLabel: 'TRAGUARDO',
      secondaryValue: `${Math.round(distToEnd)}m`,
      progressText: `Target 3★: ${ev.starTargets[2]} km/h`
    };
  }

  private _updateCheckpointRace(dt: number, player: CarState, crMult: number, toasts: WorldToastEvent[]): void {
    const ev = this.activeEvent!;
    this.timerSec += dt;
    const wp = this.waypoints[this.checkpointIdx];
    const dist = Math.hypot(player.pos.x - wp[0], player.pos.z - wp[2]);

    if (dist < 22) {
      this.checkpointIdx++;
      if (this.checkpointIdx >= this.waypoints.length) {
        const finalTime = this.timerSec;
        const stars = this._computeStars(finalTime, ev.starTargets, true);
        const isGoliath = ev.type === 'goliath';
        const cr = Math.round(((isGoliath ? 85000 : 8500) + stars * (isGoliath ? 25000 : 9000)) * crMult);
        const xp = (isGoliath ? 12000 : 2200) + stars * (isGoliath ? 4000 : 1800);
        const fp = isGoliath ? 80 + stars * 25 : stars * 18;
        this._recordStunt(ev.id, Number(finalTime.toFixed(2)), stars, true);
        this.career.profile.stats.racesCompleted++;
        if (stars >= 1) this.career.profile.stats.wins++;
        if (isGoliath) {
          this.career.profile.stats.goliathCompleted = (this.career.profile.stats.goliathCompleted || 0) + 1;
          this.career.profile.wheelspins += 2;
        }
        this._award(cr, xp, fp, player.team.id);
        this.career.checkPlaylistProgress();
        toasts.push({
          title: `${ev.name.toUpperCase()} — ${finalTime.toFixed(2)}s!`,
          subtitle: isGoliath ? `THE GOLIATH COMPLETATO! (+2 WHEELSPIN)` : stars >= 2 ? `VITTORIA HORIZON (${stars}★)` : `EVENTO COMPLETATO (${stars}★)`,
          detail: `+${cr.toLocaleString()} CR · +${xp.toLocaleString()} XP · Target 3★: ${ev.starTargets[2]}s`,
          stars,
          accentColor: ev.color,
          sound: isGoliath ? 'barn' : 'fanfare'
        });
        this.cancelActiveEvent();
        return;
      } else {
        this.worldScene.setRaceCheckpoints(this.waypoints, this.checkpointIdx, ev.color);
        toasts.push({
          title: `CHECKPOINT ${this.checkpointIdx}/${this.waypoints.length}`,
          subtitle: `SPLIT: ${this.timerSec.toFixed(2)}s`,
          detail: '',
          accentColor: ev.color,
          sound: 'tick'
        });
      }
    }

    const sectorNum = Math.min(5, Math.floor((this.checkpointIdx / Math.max(1, this.waypoints.length)) * 5) + 1);
    this.activeHud = {
      active: true,
      title: ev.name,
      subtitle: ev.type === 'hillclimb' ? `SCALATA · SETTORE ${sectorNum}/5` : ev.subtitle,
      accentColor: ev.color,
      kind: 'checkpoint_race',
      primaryMetricLabel: 'CRONOMETRO',
      primaryMetricValue: `${this.timerSec.toFixed(2)}s`,
      secondaryLabel: 'PROSSIMO GATE',
      secondaryValue: `${Math.round(dist)}m`,
      progressText: `CHECKPOINT ${this.checkpointIdx + 1} / ${this.waypoints.length}`
    };
  }

  private _updateForzathonLive(dt: number, player: CarState, crMult: number, toasts: WorldToastEvent[]): void {
    this.flTimeLeftSec -= dt;
    const speedKmh = Math.abs(player.speed) * 3.6;

    if (this.flTimeLeftSec <= 0) {
      toasts.push({
        title: 'FORZATHON LIVE TERMINATO',
        subtitle: `ARRIVATO AL ROUND ${this.flRound}/3`,
        detail: `+${this.flRound * 25} FP guadagnati!`,
        accentColor: '#ef4444',
        sound: 'tick'
      });
      this._award(this.flRound * 4500, this.flRound * 800, this.flRound * 25, player.team.id);
      this.cancelActiveEvent();
      return;
    }

    let target = 1200;
    let label = 'ROUND 1/3 · SPRINT >180 KM/H';
    let unit = 'm';

    if (this.flRound === 1) {
      if (speedKmh >= 180) {
        this.flRoundProgress += Math.abs(player.speed) * dt;
      }
      target = 1200;
      label = 'ROUND 1/3 · SPRINT >180 KM/H';
      unit = 'm';
    } else if (this.flRound === 2) {
      if (player.isDrifting) {
        this.flRoundProgress += Math.min(55, player.driftAngleDeg ?? 0) * Math.abs(player.speed) * dt * 28;
      }
      target = 25000;
      label = 'ROUND 2/3 · DRIFT CHALLENGE';
      unit = 'pts';
    } else {
      if (player.airborne) {
        this.flRoundProgress += Math.abs(player.speed) * dt * 2.5;
      } else if (speedKmh >= 220) {
        this.flRoundProgress += Math.abs(player.speed) * dt * 0.6;
      }
      target = 800;
      label = 'ROUND 3/3 · AIR & HYPER SPEED';
      unit = 'pts';
    }

    if (this.flRoundProgress >= target) {
      if (this.flRound < 3) {
        this.flRound = (this.flRound + 1) as 2 | 3;
        this.flRoundProgress = 0;
        toasts.push({
          title: `FORZATHON ROUND ${this.flRound - 1} COMPLETATO!`,
          subtitle: this.flRound === 2 ? 'AVANTI: ROUND 2/3 — DRIFT 25.000 PTS' : 'FINALE: ROUND 3/3 — SALTI & ALTA VELOCITÀ!',
          detail: `Tempo residuo: ${Math.ceil(this.flTimeLeftSec)}s`,
          accentColor: '#ff1464',
          sound: 'fanfare'
        });
      } else {
        const cr = Math.round(35000 * crMult);
        this.career.profile.superWheelspins += 1;
        this._award(cr, 5000, 150, player.team.id);
        this.career.checkPlaylistProgress();
        toasts.push({
          title: 'FORZATHON LIVE COMPLETATO (3/3)!',
          subtitle: '+150 FP · +1 SUPER WHEELSPIN!',
          detail: `+${cr.toLocaleString()} CR · +5.000 XP`,
          stars: 3,
          accentColor: '#ffb703',
          sound: 'barn'
        });
        this.cancelActiveEvent();
        return;
      }
    }

    const mins = Math.floor(this.flTimeLeftSec / 60);
    const secs = Math.floor(this.flTimeLeftSec % 60).toString().padStart(2, '0');
    this.activeHud = {
      active: true,
      title: 'FORZATHON LIVE',
      subtitle: label,
      accentColor: '#ff1464',
      kind: 'forzathon_live',
      primaryMetricLabel: 'PROGRESSO',
      primaryMetricValue: `${Math.round(this.flRoundProgress).toLocaleString()} / ${target.toLocaleString()} ${unit}`,
      secondaryLabel: 'TIMER',
      secondaryValue: `${mins}:${secs}`,
      progressText: `ROUND ${this.flRound} DI 3 · PREMIO: +150 FP & SUPER WHEELSPIN`
    };
  }

  private _updateHeadToHead(dt: number, player: CarState, crMult: number, toasts: WorldToastEvent[]): void {
    this.timerSec += dt;
    this.h2hRivalRemainingM = Math.max(0, this.h2hRivalRemainingM - this.h2hRivalSpeedMS * dt);
    const wp = this.waypoints[0];
    const dist = Math.hypot(player.pos.x - wp[0], player.pos.z - wp[2]);

    if (dist < 26) {
      const won = this.h2hRivalRemainingM > 0;
      const cr = Math.round((won ? 12000 : 3500) * crMult);
      const xp = won ? 2800 : 800;
      if (won) this.career.profile.stats.wins++;
      this._award(cr, xp, won ? 25 : 5, player.team.id);
      this.career.checkPlaylistProgress();
      toasts.push({
        title: won ? `VITTORIA TESTA A TESTA!` : `SCONFITTA CONTRO ${this.h2hTargetName}`,
        subtitle: `TEMPO: ${this.timerSec.toFixed(2)}s`,
        detail: `+${cr.toLocaleString()} CR · +${xp.toLocaleString()} XP`,
        stars: won ? 3 : 1,
        accentColor: won ? '#ffb703' : '#ef4444',
        sound: 'fanfare'
      });
      this.cancelActiveEvent();
      return;
    }

    if (this.h2hRivalRemainingM <= 0 && this.timerSec > 8) {
      toasts.push({
        title: `${this.h2hTargetName} HA VINTO IL DUELLO`,
        subtitle: `TI MANCAVANO ${Math.round(dist)}m`,
        detail: `+2.500 CR Premio Partecipazione`,
        accentColor: '#ef4444',
        sound: 'tick'
      });
      this._award(2500, 400, 0, player.team.id);
      this.cancelActiveEvent();
      return;
    }

    const gapM = Math.round(this.h2hRivalRemainingM - dist);
    this.activeHud = {
      active: true,
      title: `TESTA A TESTA VS ${this.h2hTargetName}`,
      subtitle: gapM >= 0 ? `SEI IN TESTA (+${gapM}m)` : `RIVALE AVANTI (${gapM}m)`,
      accentColor: '#ffb703',
      kind: 'head_to_head',
      primaryMetricLabel: 'TRAGUARDO',
      primaryMetricValue: `${Math.round(dist)}m`,
      secondaryLabel: 'DISTACCO',
      secondaryValue: gapM >= 0 ? `+${gapM}m` : `${gapM}m`,
      progressText: `CRONO ${this.timerSec.toFixed(1)}s`
    };
  }
}
