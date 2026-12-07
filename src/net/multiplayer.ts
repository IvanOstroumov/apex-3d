/**
 * APEX GP 3D — Serverless WebRTC P2P + BroadcastChannel Multiplayer Room System
 * - Create Room -> Generates Room Code (e.g. APEX-4821) + Shareable Invite Link (?room=APEX-4821)
 * - Join Room -> Join via Code or auto-join from Invite Link URL parameter
 * - Hybrid Transport:
 *   1. Global Internet P2P via WebRTC DataChannels (PeerJS public signaling + Google/Twilio STUN)
 *   2. Instant Local Multi-Tab / LAN fallback via BroadcastChannel
 * - 30Hz Dead-Reckoned Car Telemetry Sync + 3D Floating Driver Nametags
 */
import * as THREE from 'three';
import Peer, { type DataConnection } from 'peerjs';
import type { CarState, GameMode, SeasonType, TimeOfDayType, TireCompoundId, TrackData, WeatherType } from '../core/types';

const PEER_ID_PREFIX = 'apexgp3d-room-v2-';
const DRIVER_NAME_KEY = 'apex_gp_3d_driver_name_v1';

export interface LobbyChatMessage {
  sender: string;
  text: string;
  color: string;
  time: string;
}

export interface RoomMember {
  peerId: string;
  name: string;
  code: string; // 3-letter FIA broadcast tag
  teamId: string;
  compound: TireCompoundId;
  isHost: boolean;
  ready: boolean;
  pingMs: number;
  lastSeenMs: number;
  piClass?: string;
  piScore?: number;
  customPaintColor?: string;
  customPaintFinish?: string;
  plateText?: string;
}

export interface RoomSettingsPayload {
  trackId: string;
  weather: WeatherType;
  timeOfDay?: TimeOfDayType;
  season?: SeasonType;
  mode?: GameMode;
  openWorldConvoy?: boolean;
  reverseTrack: boolean;
  fillWithBots: boolean;
}

export interface MultiplayerGridEntry {
  peerId: string | null; // null = AI Bot
  name: string;
  code: string;
  teamId: string;
  number: number;
  compound: TireCompoundId;
  gridSlot: number;
}

export interface MultiplayerRaceStartPacket {
  type: 'race_start';
  roomCode: string;
  settings: RoomSettingsPayload;
  grid: MultiplayerGridEntry[];
  timestamp: number;
}

export interface CarTelemetryPacket {
  type: 'car_telemetry';
  seq: number;
  ts: number;
  peerId: string;
  clock: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy?: number;
  vz: number;
  yaw: number;
  pitch?: number;
  speed: number;
  steer: number;
  throttle: number;
  brake: number;
  handbrake?: number;
  driftAngle?: number;
  gear: number;
  rpm: number;
  drs: boolean;
  brakeTemp: number;
  compound: TireCompoundId;
  tireWear: number;
  lap: number;
  raceDistance: number;
  bestLapTime: number;
  finished: boolean;
  finishTime: number;
  eliminated?: boolean;
  robberHealth?: number;
  robberArrested?: boolean;
  sirenActive?: boolean;
  infected?: boolean;
  carId?: string;
  customPaintColor?: string;
  customPaintFinish?: string;
  plateText?: string;
  piClass?: string;
  piScore?: number;
  hornSeq?: number;
}

export interface GameEventPacket {
  type: 'game_event';
  roomCode: string;
  event: 'infection' | 'arrest' | 'robber_damage' | 'knockout_elim';
  targetPeerId: string;
  hp?: number;
}

export interface ConvoyWorldSyncPacket {
  type: 'convoy_world_sync';
  season: SeasonType;
  timeOfDay: TimeOfDayType;
  weather: WeatherType;
}

export interface ConvoyH2HPacket {
  type: 'convoy_h2h';
  fromPeerId: string;
  fromName: string;
  targetPeerId: string;
  destX: number;
  destZ: number;
  action: 'invite' | 'accept';
}

export interface ConvoyDragSyncPacket {
  type: 'convoy_drag';
  fromPeerId: string;
  fromName: string;
  eventId: 'drag_quarter' | 'drag_half';
}

export interface ForzathonLivePacket {
  type: 'convoy_forzathon';
  active: boolean;
  title: string;
  targetScore: number;
  currentScore: number;
  remainingSec: number;
  centerX: number;
  centerZ: number;
}

type NetPacket =
  | { type: 'join_req'; member: RoomMember }
  | { type: 'member_update'; member: RoomMember }
  | { type: 'leave_notify'; peerId: string }
  | { type: 'lobby_state'; roomCode: string; hostId: string; settings: RoomSettingsPayload; members: RoomMember[] }
  | { type: 'chat_msg'; msg: LobbyChatMessage }
  | { type: 'ping_req'; fromId: string; sentAt: number }
  | { type: 'ping_ack'; fromId: string; toId: string; sentAt: number }
  | { type: 'client_ready'; peerId: string; roomCode: string }
  | { type: 'sync_go'; roomCode: string }
  | ConvoyWorldSyncPacket
  | ConvoyH2HPacket
  | ConvoyDragSyncPacket
  | ForzathonLivePacket
  | GameEventPacket
  | MultiplayerRaceStartPacket
  | CarTelemetryPacket;

interface RemoteCarSnap {
  seq: number;
  senderTimeMs: number;
  receivedAtMs: number;
  targetPos: THREE.Vector3;
  vel: THREE.Vector3;
  targetYaw: number;
  targetPitch: number;
  speed: number;
  steer: number;
  throttle: number;
  brake: number;
  handbrake: number;
  driftAngle: number;
  gear: number;
  rpm: number;
  drs: boolean;
  brakeTemp: number;
  compound: TireCompoundId;
  tireWear: number;
  lap: number;
  raceDistance: number;
  bestLapTime: number;
  finished: boolean;
  finishTime: number;
  eliminated?: boolean;
  robberHealth?: number;
  robberArrested?: boolean;
  sirenActive?: boolean;
  infected?: boolean;
  carId?: string;
  customPaintColor?: string;
  customPaintFinish?: string;
  plateText?: string;
  piClass?: string;
  piScore?: number;
  hornSeq?: number;
}

export function normalizeRoomCode(raw: string): string {
  const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';
  if (clean.startsWith('HORIZON')) return clean.slice(0, 14);
  if (clean.startsWith('APEX') && clean.length > 4) {
    return `APEX-${clean.slice(4, 8)}`;
  }
  return `APEX-${clean.slice(0, 4)}`;
}

export function generateRoomCode(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `APEX-${suffix}`;
}

export function makeDriverCode(name: string): string {
  const letters = name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return (letters + 'DRV').slice(0, 3);
}

const PI_BADGE_COLORS: Record<string, string> = {
  D: '#38bdf8',
  C: '#f59e0b',
  B: '#f97316',
  A: '#ef4444',
  S1: '#a855f7',
  S2: '#3b82f6',
  X: '#10b981'
};

export function createDriverNametagSprite(driverName: string, accentHex: string, piClass?: string, piScore?: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 320, 72);
  ctx.fillStyle = 'rgba(11, 15, 24, 0.86)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(10, 10, 300, 52, 12);
  ctx.fill();
  ctx.stroke();

  if (piClass && piScore) {
    const pCol = PI_BADGE_COLORS[piClass] || '#ff1464';
    ctx.fillStyle = pCol;
    ctx.beginPath();
    ctx.roundRect(18, 18, 42, 36, 6);
    ctx.fill();
    ctx.font = '900 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(piClass, 39, 36);

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(62, 18, 46, 36, 6);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(String(piScore), 85, 36);

    ctx.font = '800 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(driverName.slice(0, 12).toUpperCase(), 118, 37);
  } else {
    ctx.fillStyle = accentHex;
    ctx.beginPath();
    ctx.arc(34, 36, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '900 21px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(driverName.slice(0, 14).toUpperCase(), 166, 37);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.85, 0.64, 1);
  sprite.position.set(0, 1.82, 0);
  sprite.renderOrder = 10;
  return sprite;
}

export class MultiplayerRoomManager {
  public localPeerId = `p_${Math.random().toString(36).slice(2, 10)}`;
  public driverName = 'PILOTA 16';
  public roomCode = '';
  public isHost = false;
  public isConnected = false;
  public statusText = '';
  public members: RoomMember[] = [];
  public chatMessages: LobbyChatMessage[] = [];
  public roomSettings: RoomSettingsPayload = {
    trackId: 'monza',
    weather: 'dry',
    timeOfDay: 'day',
    mode: 'quick_race',
    reverseTrack: false,
    fillWithBots: true
  };

  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private hostTelemetryConn: DataConnection | null = null;
  private guestConns = new Map<string, DataConnection>();
  private guestTelemetryConns = new Map<string, DataConnection>();
  private bc: BroadcastChannel | null = null;
  private pingInterval: number | null = null;

  private localTeamId = 'ferrari';
  private localCompound: TireCompoundId = 'soft';
  private localReady = true;
  private localPiClass = 'S1';
  private localPiScore = 880;
  private localPaintColor = '';
  private localPaintFinish = 'gloss';
  private localPlateText = 'HORIZON';
  private localHornSeq = 0;
  private lastRemoteHornSeq = new Map<string, number>();

  private lastTelemetrySentMs = 0;
  private localSeq = 0;
  private remoteSnaps = new Map<string, RemoteCarSnap>();
  private remoteBuffers = new Map<string, RemoteCarSnap[]>();
  private remoteClockOffsets = new Map<string, number>();
  private remoteAvgIntervalMs = new Map<string, number>();
  private readyPeers = new Set<string>();
  private syncTimeoutId: number | null = null;
  public waitingForSync = false;

  public onLobbyUpdated: (() => void) | null = null;
  public onRaceStart: ((pkt: MultiplayerRaceStartPacket) => void) | null = null;
  public onSyncGo: (() => void) | null = null;
  public onGameEvent: ((pkt: GameEventPacket) => void) | null = null;
  public onRaceChat: ((msg: LobbyChatMessage) => void) | null = null;
  public onHostDisconnected: ((promotedToHost: boolean) => void) | null = null;
  public onConvoyWorldSync: ((pkt: ConvoyWorldSyncPacket) => void) | null = null;
  public onConvoyH2H: ((pkt: ConvoyH2HPacket) => void) | null = null;
  public onConvoyDrag: ((pkt: ConvoyDragSyncPacket) => void) | null = null;
  public onForzathonLive: ((pkt: ForzathonLivePacket) => void) | null = null;
  public onRemoteHorn: ((peerId: string, name: string) => void) | null = null;

  public setLocalHorizonAppearance(opts: {
    teamId: string;
    piClass: string;
    piScore: number;
    paintColor?: string;
    paintFinish?: string;
    plateText?: string;
  }): void {
    this.localTeamId = opts.teamId;
    this.localPiClass = opts.piClass;
    this.localPiScore = opts.piScore;
    if (opts.paintColor !== undefined) this.localPaintColor = opts.paintColor;
    if (opts.paintFinish !== undefined) this.localPaintFinish = opts.paintFinish;
    if (opts.plateText !== undefined) this.localPlateText = opts.plateText;
    const me = this.members.find((m) => m.peerId === this.localPeerId);
    if (me) {
      me.teamId = this.localTeamId;
      me.piClass = this.localPiClass;
      me.piScore = this.localPiScore;
      me.customPaintColor = this.localPaintColor;
      me.customPaintFinish = this.localPaintFinish;
      me.plateText = this.localPlateText;
    }
    this._syncLocalMemberState();
  }

  public triggerLocalHorn(): void {
    this.localHornSeq++;
  }

  public broadcastConvoyWorldSync(season: SeasonType, timeOfDay: TimeOfDayType, weather: WeatherType): void {
    if (!this.isConnected || !this.isHost) return;
    this._broadcastPacket({ type: 'convoy_world_sync', season, timeOfDay, weather });
  }

  public sendHeadToHeadInvite(targetPeerId: string, destX: number, destZ: number, action: 'invite' | 'accept' = 'invite'): void {
    if (!this.isConnected) return;
    this._broadcastPacket({
      type: 'convoy_h2h',
      fromPeerId: this.localPeerId,
      fromName: this.driverName,
      targetPeerId,
      destX,
      destZ,
      action
    });
  }

  public broadcastDragSync(eventId: 'drag_quarter' | 'drag_half'): void {
    if (!this.isConnected) return;
    this._broadcastPacket({
      type: 'convoy_drag',
      fromPeerId: this.localPeerId,
      fromName: this.driverName,
      eventId
    });
  }

  public broadcastForzathonLive(pkt: Omit<ForzathonLivePacket, 'type'>): void {
    if (!this.isConnected) return;
    this._broadcastPacket({ type: 'convoy_forzathon', ...pkt });
  }

  /**
   * One-Click Real-Time Open-World Multiplayer ("HORIZON LIFE" Public or Private Convoy)!
   * Seamlessly joins an existing HORIZON-LIVE room or hosts it automatically if empty.
   * Works both across the Internet via WebRTC P2P AND instantly across browser tabs via BroadcastChannel!
   */
  public joinHorizonLife(
    teamId: string,
    season: SeasonType,
    timeOfDay: TimeOfDayType,
    weather: WeatherType,
    customCode?: string
  ): string {
    const code = customCode ? normalizeRoomCode(customCode) : 'HORIZONLIVE01';
    this.leaveRoom();
    this.localTeamId = teamId;
    this.roomCode = code;
    this.isHost = true;
    this.isConnected = true;
    this.localReady = true;
    this.roomSettings = {
      trackId: 'horizon_valley',
      weather,
      timeOfDay,
      season,
      mode: 'open_world',
      openWorldConvoy: true,
      reverseTrack: false,
      fillWithBots: false
    };

    const me: RoomMember = {
      peerId: this.localPeerId,
      name: this.driverName,
      code: makeDriverCode(this.driverName),
      teamId: this.localTeamId,
      compound: this.localCompound,
      isHost: true,
      ready: true,
      pingMs: 1,
      lastSeenMs: performance.now(),
      piClass: this.localPiClass,
      piScore: this.localPiScore,
      customPaintColor: this.localPaintColor,
      customPaintFinish: this.localPaintFinish,
      plateText: this.localPlateText
    };
    this.members = [me];
    this.statusText = `Horizon Life (${code}) • Connesso in Open World`;
    this._openBroadcastChannel(code);
    // Announce presence on BroadcastChannel so other open tabs immediately sync!
    this._sendBC({ type: 'join_req', member: me });

    // Try claiming public room host ID via PeerJS; if taken, automatically switch to Guest and connect!
    try {
      const hostPeerId = `${PEER_ID_PREFIX}${code}`;
      const peer = new Peer(hostPeerId, {
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' }
          ]
        }
      });
      this.peer = peer;
      peer.on('open', () => {
        this.isHost = true;
        this.statusText = `Horizon Life (${code}) • Host Open World (${this.members.length}/10)`;
        this._notifyUI();
      });
      peer.on('connection', (conn) => {
        const isTelemetry = conn.label === 'telemetry';
        conn.on('open', () => {
          if (isTelemetry) this.guestTelemetryConns.set(conn.peer, conn);
          else {
            this.guestConns.set(conn.peer, conn);
            this._broadcastLobbyState();
          }
        });
        conn.on('data', (data) => {
          if (data && typeof data === 'object') this._handlePacket(data as NetPacket, conn);
        });
        conn.on('close', () => {
          if (isTelemetry) this.guestTelemetryConns.delete(conn.peer);
          else {
            this.guestConns.delete(conn.peer);
            this._broadcastLobbyState();
          }
        });
      });
      peer.on('error', (err: { type?: string }) => {
        if (err?.type === 'unavailable-id') {
          // Another player is already hosting this Horizon Life session -> join them seamlessly!
          try { peer.destroy(); } catch { /* ignore */ }
          this.peer = null;
          this.isHost = false;
          me.isHost = false;
          this._initGuestPeer(code, me);
          this.statusText = `Horizon Life (${code}) • Ingresso nel Convoy live...`;
          this._notifyUI();
        }
      });
    } catch {
      // BroadcastChannel stays live
    }

    this._startHeartbeat();
    this._notifyUI();
    return code;
  }

  public getRemoteSnap(peerId: string): RemoteCarSnap | undefined {
    return this.remoteSnaps.get(peerId);
  }

  constructor() {
    try {
      const saved = localStorage.getItem(DRIVER_NAME_KEY);
      if (saved && saved.trim()) {
        this.driverName = saved.trim().slice(0, 16);
      } else {
        this.driverName = `PILOTA ${Math.floor(10 + Math.random() * 89)}`;
      }
    } catch {
      // ignore storage errors
    }
  }

  public sendChatMessage(rawText: string, color = '#00e5ff'): void {
    if (!this.isConnected) return;
    const text = rawText.trim().slice(0, 160);
    if (!text) return;
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const msg: LobbyChatMessage = {
      sender: this.driverName,
      text,
      color,
      time
    };
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 45) this.chatMessages.shift();
    this.onRaceChat?.(msg);
    this._broadcastPacket({ type: 'chat_msg', msg });
    this._notifyUI();
  }

  public broadcastGameEvent(
    event: GameEventPacket['event'],
    targetPeerId: string,
    hp?: number
  ): void {
    if (!this.isConnected || !this.isHost) return;
    this._broadcastPacket({
      type: 'game_event',
      roomCode: this.roomCode,
      event,
      targetPeerId,
      hp
    });
  }

  public setDriverName(name: string): void {
    const clean = name.trim().slice(0, 16) || 'PILOTA';
    this.driverName = clean;
    try {
      localStorage.setItem(DRIVER_NAME_KEY, clean);
    } catch {
      // ignore
    }
    this._syncLocalMemberState();
  }

  public setLocalLoadout(teamId: string, compound: TireCompoundId): void {
    this.localTeamId = teamId;
    this.localCompound = compound;
    this._syncLocalMemberState();
  }

  public toggleReady(): boolean {
    this.localReady = !this.localReady;
    this._syncLocalMemberState();
    return this.localReady;
  }

  public getInviteUrl(): string {
    if (!this.roomCode) return window.location.href;
    const url = new URL(window.location.href);
    url.searchParams.set('room', this.roomCode);
    return url.toString();
  }

  public createRoom(
    teamId: string,
    compound: TireCompoundId,
    settings: RoomSettingsPayload
  ): string {
    this.leaveRoom();

    this.localTeamId = teamId;
    this.localCompound = compound;
    this.roomSettings = { timeOfDay: 'day', mode: 'quick_race', ...settings };
    this.roomCode = generateRoomCode();
    this.isHost = true;
    this.isConnected = true;
    this.localReady = true;

    const hostMember: RoomMember = {
      peerId: this.localPeerId,
      name: this.driverName,
      code: makeDriverCode(this.driverName),
      teamId: this.localTeamId,
      compound: this.localCompound,
      isHost: true,
      ready: true,
      pingMs: 1,
      lastSeenMs: performance.now()
    };
    this.members = [hostMember];
    this.chatMessages = [{
      sender: 'SISTEMA',
      text: `Stanza ${this.roomCode} creata. Condividi il link o codice per invitare altri piloti!`,
      color: '#39ff14',
      time: 'LIVE'
    }];
    this.statusText = `Stanza ${this.roomCode} attiva (In attesa di piloti...)`;

    this._openBroadcastChannel(this.roomCode);
    this._initHostPeer(this.roomCode);
    this._startHeartbeat();
    this._notifyUI();
    return this.roomCode;
  }

  public joinRoom(
    rawCode: string,
    teamId: string,
    compound: TireCompoundId
  ): boolean {
    const code = normalizeRoomCode(rawCode);
    if (!code || code.length < 6) return false;

    this.leaveRoom();

    this.localTeamId = teamId;
    this.localCompound = compound;
    this.roomCode = code;
    this.isHost = false;
    this.isConnected = true;
    this.localReady = true;

    const guestMember: RoomMember = {
      peerId: this.localPeerId,
      name: this.driverName,
      code: makeDriverCode(this.driverName),
      teamId: this.localTeamId,
      compound: this.localCompound,
      isHost: false,
      ready: true,
      pingMs: 18,
      lastSeenMs: performance.now()
    };
    this.members = [guestMember];
    this.chatMessages = [{
      sender: 'SISTEMA',
      text: `Ingresso nella stanza ${code}...`,
      color: '#00e5ff',
      time: 'LIVE'
    }];
    this.statusText = `Connessione alla stanza ${code}...`;

    this._openBroadcastChannel(code);
    // Immediately send join_req on BroadcastChannel for instant local/multi-tab join
    this._sendBC({ type: 'join_req', member: guestMember });

    this._initGuestPeer(code, guestMember);
    this._startHeartbeat();
    this._notifyUI();
    return true;
  }

  public leaveRoom(): void {
    if (this.isConnected) {
      this._broadcastPacket({ type: 'leave_notify', peerId: this.localPeerId });
    }
    if (this.pingInterval !== null) {
      window.clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.hostConn) {
      try { this.hostConn.close(); } catch { /* ignore */ }
      this.hostConn = null;
    }
    for (const c of this.guestConns.values()) {
      try { c.close(); } catch { /* ignore */ }
    }
    this.guestConns.clear();
    if (this.peer) {
      try { this.peer.destroy(); } catch { /* ignore */ }
      this.peer = null;
    }
    if (this.bc) {
      try { this.bc.close(); } catch { /* ignore */ }
      this.bc = null;
    }

    this.roomCode = '';
    this.isHost = false;
    this.isConnected = false;
    this.members = [];
    this.chatMessages = [];
    this.remoteSnaps.clear();
    this.statusText = '';

    // Clean ?room= from URL bar if present
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // ignore
    }
    this._notifyUI();
  }

  public updateHostRoomSettings(partial: Partial<RoomSettingsPayload>): void {
    if (!this.isConnected || !this.isHost) return;
    this.roomSettings = { ...this.roomSettings, ...partial };
    this._broadcastLobbyState();
    this._notifyUI();
  }

  public startMultiplayerRace(allTeams: Array<{ id: string; number: number; aiNumber: number; code: string; aiCode: string }>): void {
    if (!this.isConnected || !this.isHost) return;

    const grid: MultiplayerGridEntry[] = [];
    const usedTeamCounts = new Map<string, number>();

    // 1. Place all human room members onto starting grid slots
    this.members.slice(0, 10).forEach((m, idx) => {
      const teamObj = allTeams.find((t) => t.id === m.teamId) || allTeams[0];
      const cnt = usedTeamCounts.get(teamObj.id) || 0;
      usedTeamCounts.set(teamObj.id, cnt + 1);
      grid.push({
        peerId: m.peerId,
        name: m.name,
        code: m.code,
        teamId: teamObj.id,
        number: cnt === 0 ? teamObj.number : teamObj.aiNumber,
        compound: m.compound,
        gridSlot: idx
      });
    });

    // 2. Optionally fill remaining slots up to 10 cars with AI Bots
    if (this.roomSettings.fillWithBots && grid.length < 10) {
      const aiCompounds: TireCompoundId[] = this.roomSettings.weather === 'rain'
        ? ['inter', 'wet', 'inter']
        : ['soft', 'medium', 'hard'];
      for (const t of allTeams) {
        if (grid.length >= 10) break;
        const cnt = usedTeamCounts.get(t.id) || 0;
        if (cnt === 0) {
          usedTeamCounts.set(t.id, 1);
          grid.push({
            peerId: null,
            name: `AI ${t.code}`,
            code: t.code,
            teamId: t.id,
            number: t.number,
            compound: aiCompounds[grid.length % aiCompounds.length],
            gridSlot: grid.length
          });
        }
      }
      // If still < 10, add second driver from teams
      for (const t of allTeams) {
        if (grid.length >= 10) break;
        const cnt = usedTeamCounts.get(t.id) || 0;
        if (cnt < 2) {
          usedTeamCounts.set(t.id, cnt + 1);
          grid.push({
            peerId: null,
            name: `AI ${t.aiCode}`,
            code: t.aiCode,
            teamId: t.id,
            number: t.aiNumber,
            compound: aiCompounds[grid.length % aiCompounds.length],
            gridSlot: grid.length
          });
        }
      }
    }

    const startPkt: MultiplayerRaceStartPacket = {
      type: 'race_start',
      roomCode: this.roomCode,
      settings: this.roomSettings,
      grid,
      timestamp: Date.now()
    };

    this.remoteSnaps.clear();
    this.remoteBuffers.clear();
    this.remoteClockOffsets.clear();
    this.readyPeers.clear();
    this.waitingForSync = true;
    if (this.syncTimeoutId !== null) window.clearTimeout(this.syncTimeoutId);
    this.syncTimeoutId = window.setTimeout(() => {
      this._fireSyncGo();
    }, 5000);

    this._broadcastPacket(startPkt);
    this.onRaceStart?.(startPkt);
  }

  public notifySceneLoaded(): void {
    if (!this.isConnected) {
      this.waitingForSync = false;
      this.onSyncGo?.();
      return;
    }
    if (this.isHost) {
      this.readyPeers.add(this.localPeerId);
      this._checkAllPeersReady();
    } else {
      this._broadcastPacket({
        type: 'client_ready',
        peerId: this.localPeerId,
        roomCode: this.roomCode
      });
    }
  }

  private _checkAllPeersReady(): void {
    if (!this.isHost || !this.waitingForSync) return;
    const allReady = this.members.every((m) => this.readyPeers.has(m.peerId));
    if (allReady) {
      this._fireSyncGo();
    }
  }

  private _fireSyncGo(): void {
    if (!this.waitingForSync) return;
    this.waitingForSync = false;
    if (this.syncTimeoutId !== null) {
      window.clearTimeout(this.syncTimeoutId);
      this.syncTimeoutId = null;
    }
    this._broadcastPacket({ type: 'sync_go', roomCode: this.roomCode });
    this.onSyncGo?.();
  }

  // Distance-based Telemetry Tick Rate LOD (30Hz near <140m, 15Hz mid 140-420m, 5Hz distant >420m)
  private _getAdaptiveTelemetryIntervalMs(player: CarState): number {
    if (this.remoteSnaps.size === 0) return 32;
    let minDistSq = Infinity;
    for (const snap of this.remoteSnaps.values()) {
      const dx = snap.targetPos.x - player.pos.x;
      const dz = snap.targetPos.z - player.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minDistSq) minDistSq = d2;
    }
    if (minDistSq < 140 * 140) return 32;      // ~30 Hz close proximity
    if (minDistSq < 420 * 420) return 66;      // ~15 Hz mid-range
    return 190;                                // ~5 Hz distant horizon LOD
  }

  /**
   * Compact 44-byte Binary Bit-Packed Telemetry Encoder (Chunk-Relative Quantized Int16)
   * Shrinks raw vehicle telemetry payloads by ~80% vs verbose JSON for unreliable UDP-style DataChannels.
   */
  public static packTelemetryBinary(pkt: CarTelemetryPacket): ArrayBuffer {
    const CHUNK = 460;
    const chunkX = Math.floor(pkt.x / CHUNK);
    const chunkZ = Math.floor(pkt.z / CHUNK);
    const relX = Math.max(-32767, Math.min(32767, Math.round((pkt.x - chunkX * CHUNK) * 64)));
    const relZ = Math.max(-32767, Math.min(32767, Math.round((pkt.z - chunkZ * CHUNK) * 64)));
    const buf = new ArrayBuffer(44);
    const dv = new DataView(buf);
    dv.setUint8(0, 0xA2); // Binary Horizon Telemetry magic byte
    const flags =
      (pkt.drs ? 1 : 0) |
      (pkt.brake > 0.1 ? 2 : 0) |
      ((pkt.handbrake ?? 0) > 0.1 ? 4 : 0) |
      (pkt.finished ? 8 : 0);
    dv.setUint8(1, flags);
    dv.setInt8(2, Math.max(-128, Math.min(127, chunkX)));
    dv.setInt8(3, Math.max(-128, Math.min(127, chunkZ)));
    dv.setUint32(4, pkt.seq, true);
    dv.setUint32(8, pkt.ts >>> 0, true);
    dv.setInt16(12, relX, true);
    dv.setInt16(14, Math.max(-32767, Math.min(32767, Math.round(pkt.y * 64))), true);
    dv.setInt16(16, relZ, true);
    dv.setInt16(18, Math.max(-32767, Math.min(32767, Math.round(pkt.vx * 64))), true);
    dv.setInt16(20, Math.max(-32767, Math.min(32767, Math.round((pkt.vy ?? 0) * 64))), true);
    dv.setInt16(22, Math.max(-32767, Math.min(32767, Math.round(pkt.vz * 64))), true);
    dv.setInt16(24, Math.max(-32767, Math.min(32767, Math.round(pkt.yaw * 4096))), true);
    dv.setInt16(26, Math.max(-32767, Math.min(32767, Math.round((pkt.pitch ?? 0) * 4096))), true);
    dv.setInt16(28, Math.max(-32767, Math.min(32767, Math.round(pkt.speed * 64))), true);
    dv.setInt16(30, Math.max(-32767, Math.min(32767, Math.round(pkt.steer * 10000))), true);
    dv.setInt16(32, Math.max(-32767, Math.min(32767, Math.round((pkt.driftAngle ?? 0) * 100))), true);
    dv.setUint16(34, Math.max(0, Math.min(65535, pkt.rpm)), true);
    dv.setInt8(36, pkt.gear);
    dv.setUint8(37, (pkt.hornSeq ?? 0) & 0xff);
    dv.setUint16(38, Math.max(0, Math.min(65535, pkt.piScore ?? 800)), true);
    dv.setFloat32(40, pkt.clock, true);
    return buf;
  }

  public broadcastLocalTelemetry(player: CarState, raceClock: number): void {
    if (!this.isConnected) return;
    const now = performance.now();
    const adaptiveInterval = this._getAdaptiveTelemetryIntervalMs(player);
    if (now - this.lastTelemetrySentMs < adaptiveInterval) return;
    this.lastTelemetrySentMs = now;
    this.localSeq++;

    const pkt: CarTelemetryPacket = {
      type: 'car_telemetry',
      seq: this.localSeq,
      ts: Math.round(now),
      peerId: this.localPeerId,
      clock: Number(raceClock.toFixed(3)),
      x: Number(player.pos.x.toFixed(3)),
      y: Number(player.pos.y.toFixed(3)),
      z: Number(player.pos.z.toFixed(3)),
      vx: Number(player.vel.x.toFixed(2)),
      vy: Number(player.vel.y.toFixed(2)),
      vz: Number(player.vel.z.toFixed(2)),
      yaw: Number(player.yaw.toFixed(4)),
      pitch: Number(player.roadPitch.toFixed(3)),
      speed: Number(player.speed.toFixed(2)),
      steer: Number(player.steerInput.toFixed(3)),
      throttle: Number(player.throttleInput.toFixed(2)),
      brake: Number(player.brakeInput.toFixed(2)),
      handbrake: Number((player.handbrakeInput ?? 0).toFixed(2)),
      driftAngle: Number((player.driftAngleDeg ?? 0).toFixed(1)),
      gear: player.gear,
      rpm: Math.round(player.rpm),
      drs: player.drsActive,
      brakeTemp: Math.round(player.brakeTemp),
      compound: player.compound,
      tireWear: Number(player.tireWear.toFixed(1)),
      lap: player.lap,
      raceDistance: Number(player.raceDistance.toFixed(2)),
      bestLapTime: Number.isFinite(player.bestLapTime) ? Number(player.bestLapTime.toFixed(3)) : -1,
      finished: player.finished,
      finishTime: Number(player.finishTime.toFixed(3)),
      eliminated: player.eliminated,
      robberHealth: player.robberHealth !== undefined ? Math.round(player.robberHealth) : undefined,
      robberArrested: player.robberArrested,
      sirenActive: player.sirenActive,
      infected: player.infected,
      carId: player.team.id,
      customPaintColor: this.localPaintColor || undefined,
      customPaintFinish: this.localPaintFinish || undefined,
      plateText: this.localPlateText || undefined,
      piClass: this.localPiClass,
      piScore: this.localPiScore,
      hornSeq: this.localHornSeq
    };

    this._broadcastTelemetryPacket(pkt);
  }

  public stepRemoteCar(car: CarState, track: TrackData | null, dt: number): void {
    if (!car.remotePeerId) return;
    const buf = this.remoteBuffers.get(car.remotePeerId);
    const latest = this.remoteSnaps.get(car.remotePeerId);
    if (!latest) return;

    // Adaptive 75-180ms jitter interpolation buffer based on measured inter-packet interval
    const avgInt = this.remoteAvgIntervalMs.get(car.remotePeerId) ?? 36;
    const jitterBufMs = Math.max(75, Math.min(180, avgInt * 2.1));

    // Interpolate strictly on SENDER's monotonic clock (never erratic local arrival timestamps!)
    const offset = this.remoteClockOffsets.get(car.remotePeerId) ?? (performance.now() - latest.senderTimeMs);
    const renderSenderMs = (performance.now() - offset) - jitterBufMs;

    let s0: RemoteCarSnap | null = null;
    let s1: RemoteCarSnap | null = null;
    if (buf && buf.length >= 2) {
      for (let i = buf.length - 2; i >= 0; i--) {
        if (buf[i].senderTimeMs <= renderSenderMs && buf[i + 1].senderTimeMs >= renderSenderMs) {
          s0 = buf[i];
          s1 = buf[i + 1];
          break;
        }
      }
    }

    car.prevPos.copy(car.pos);
    car.prevYaw = car.yaw;
    let tx = latest.targetPos.x;
    let ty = latest.targetPos.y;
    let tz = latest.targetPos.z;
    let targetYaw = latest.targetYaw;
    let targetPitch = latest.targetPitch;
    let targetSpeed = latest.speed;
    let targetSteer = latest.steer;
    let targetRpm = latest.rpm;

    if (s0 && s1) {
      const span = Math.max(1, s1.senderTimeMs - s0.senderTimeMs);
      const alpha = Math.max(0, Math.min(1, (renderSenderMs - s0.senderTimeMs) / span));
      tx = s0.targetPos.x + (s1.targetPos.x - s0.targetPos.x) * alpha;
      ty = s0.targetPos.y + (s1.targetPos.y - s0.targetPos.y) * alpha;
      tz = s0.targetPos.z + (s1.targetPos.z - s0.targetPos.z) * alpha;
      car.vel.x = s0.vel.x + (s1.vel.x - s0.vel.x) * alpha;
      car.vel.y = s0.vel.y + (s1.vel.y - s0.vel.y) * alpha;
      car.vel.z = s0.vel.z + (s1.vel.z - s0.vel.z) * alpha;

      let dYawS = s1.targetYaw - s0.targetYaw;
      while (dYawS > Math.PI) dYawS -= Math.PI * 2;
      while (dYawS < -Math.PI) dYawS += Math.PI * 2;
      targetYaw = s0.targetYaw + dYawS * alpha;
      targetPitch = s0.targetPitch + (s1.targetPitch - s0.targetPitch) * alpha;
      targetSpeed = s0.speed + (s1.speed - s0.speed) * alpha;
      targetSteer = s0.steer + (s1.steer - s0.steer) * alpha;
      targetRpm = s0.rpm + (s1.rpm - s0.rpm) * alpha;
    } else if (buf && buf.length > 0 && renderSenderMs < buf[0].senderTimeMs) {
      const oldest = buf[0];
      tx = oldest.targetPos.x;
      ty = oldest.targetPos.y;
      tz = oldest.targetPos.z;
      car.vel.copy(oldest.vel);
      targetYaw = oldest.targetYaw;
      targetPitch = oldest.targetPitch;
      targetSpeed = oldest.speed;
      targetSteer = oldest.steer;
      targetRpm = oldest.rpm;
    } else {
      const rawExtSec = Math.max(0, (renderSenderMs - latest.senderTimeMs) * 0.001);
      const extSec = 0.055 * (1 - Math.exp(-rawExtSec / 0.055));
      let evx = latest.vel.x;
      let evz = latest.vel.z;
      if (buf && buf.length >= 2) {
        const bPrev = buf[buf.length - 2];
        const bCurr = buf[buf.length - 1];
        const dtSnap = (bCurr.senderTimeMs - bPrev.senderTimeMs) * 0.001;
        if (dtSnap > 0.008 && dtSnap < 0.5) {
          evx = (bCurr.targetPos.x - bPrev.targetPos.x) / dtSnap;
          evz = (bCurr.targetPos.z - bPrev.targetPos.z) / dtSnap;
        }
      }
      tx = latest.targetPos.x + evx * extSec;
      ty = latest.targetPos.y;
      tz = latest.targetPos.z + evz * extSec;
      car.vel.set(evx, 0, evz);
    }

    // Smooth positional convergence with anti-backward-snap guard (snap only on teleport > 22m)
    const errX = tx - car.pos.x;
    const errZ = tz - car.pos.z;
    const errSq = errX * errX + errZ * errZ;
    if (errSq > 484) {
      car.pos.set(tx, ty, tz);
    } else {
      const blend = 1 - Math.exp(-dt * 16);
      const fwdX = Math.sin(car.yaw);
      const fwdZ = Math.cos(car.yaw);
      const fwdErr = errX * fwdX + errZ * fwdZ;
      if (car.speed > 4 && fwdErr < 0 && fwdErr > -6.0) {
        const latErrX = errX - fwdX * fwdErr;
        const latErrZ = errZ - fwdZ * fwdErr;
        car.pos.x += (latErrX + fwdX * fwdErr * 0.22) * blend;
        car.pos.z += (latErrZ + fwdZ * fwdErr * 0.22) * blend;
      } else {
        car.pos.x += errX * blend;
        car.pos.z += errZ * blend;
      }
      car.pos.y += (ty - car.pos.y) * blend;
    }

    // Shortest-angle yaw & pitch interpolation
    let dyaw = targetYaw - car.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    car.yaw += dyaw * (1 - Math.exp(-dt * 16));
    car.roadPitch += (targetPitch - car.roadPitch) * (1 - Math.exp(-dt * 14));

    car.speed = targetSpeed;
    car.steerInput += (targetSteer - car.steerInput) * (1 - Math.exp(-dt * 18));
    car.throttleInput = latest.throttle;
    car.brakeInput = latest.brake;
    car.handbrakeInput = latest.handbrake;
    car.driftAngleDeg = latest.driftAngle;
    car.isDrifting = latest.driftAngle > 8.5 && Math.abs(targetSpeed) > 8.5;
    car.gear = latest.gear;
    car.rpm = targetRpm;
    car.drsActive = latest.drs;
    car.brakeTemp = latest.brakeTemp;
    car.compound = latest.compound;
    car.tireWear = latest.tireWear;
    car.lap = latest.lap;
    car.raceDistance = latest.raceDistance;
    if (latest.bestLapTime > 0) car.bestLapTime = latest.bestLapTime;
    car.finished = latest.finished;
    car.finishTime = latest.finishTime;
    if (latest.eliminated !== undefined) car.eliminated = latest.eliminated;
    if (latest.robberHealth !== undefined) car.robberHealth = latest.robberHealth;
    if (latest.robberArrested !== undefined) car.robberArrested = latest.robberArrested;
    if (latest.sirenActive !== undefined) car.sirenActive = latest.sirenActive;
    if (latest.infected) car.infected = true;

    if (track) {
      car._tInfo = track.queryTrack(car.pos, car.splineIndex, car._tInfo);
      car.splineIndex = car._tInfo.index;
      car.onTrack = car._tInfo.onTrack;
      car.onCurb = car._tInfo.onCurb;
      car.offTrack = car._tInfo.offTrack;
      car.inTunnel = car._tInfo.isTunnel;
    } else {
      car._tInfo.surfaceY = car.pos.y;
      car.onTrack = true;
      car.offTrack = false;
    }
  }

  private _openBroadcastChannel(code: string): void {
    try {
      this.bc = new BroadcastChannel(`apexgp3d_mp_${code}`);
      this.bc.onmessage = (ev) => {
        if (ev.data && typeof ev.data === 'object') {
          this._handlePacket(ev.data as NetPacket);
        }
      };
    } catch {
      this.bc = null;
    }
  }

  private _sendBC(pkt: NetPacket): void {
    if (!this.bc) return;
    try {
      this.bc.postMessage(pkt);
    } catch {
      // ignore
    }
  }

  private _initHostPeer(code: string): void {
    try {
      const hostPeerId = `${PEER_ID_PREFIX}${code}`;
      const peer = new Peer(hostPeerId, {
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' }
          ]
        }
      });
      this.peer = peer;

      peer.on('open', () => {
        this.statusText = `Stanza ${code} online (WebRTC P2P pronto)`;
        this._notifyUI();
      });

      peer.on('connection', (conn) => {
        const isTelemetry = conn.label === 'telemetry';
        conn.on('open', () => {
          if (isTelemetry) {
            this.guestTelemetryConns.set(conn.peer, conn);
          } else {
            this.guestConns.set(conn.peer, conn);
            this._broadcastLobbyState();
          }
        });
        conn.on('data', (data) => {
          if (data && typeof data === 'object') {
            this._handlePacket(data as NetPacket, conn);
          }
        });
        conn.on('close', () => {
          if (isTelemetry) {
            this.guestTelemetryConns.delete(conn.peer);
          } else {
            this.guestConns.delete(conn.peer);
            this._checkAllPeersReady();
            this._broadcastLobbyState();
          }
        });
      });

      peer.on('error', () => {
        // BroadcastChannel still works locally even if public PeerJS broker has a hiccup
        this.statusText = `Stanza ${code} attiva`;
        this._notifyUI();
      });
    } catch {
      // fallback to BroadcastChannel
    }
  }

  private _initGuestPeer(code: string, guestMember: RoomMember): void {
    try {
      const peer = new Peer({
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:global.stun.twilio.com:3478' }
          ]
        }
      });
      this.peer = peer;

      peer.on('open', () => {
        const hostPeerId = `${PEER_ID_PREFIX}${code}`;
        const conn = peer.connect(hostPeerId, { reliable: true, label: 'control' });
        this.hostConn = conn;

        const telConn = peer.connect(hostPeerId, { reliable: false, label: 'telemetry' });
        this.hostTelemetryConn = telConn;
        telConn.on('data', (data) => {
          if (data && typeof data === 'object') {
            this._handlePacket(data as NetPacket);
          }
        });
        telConn.on('close', () => {
          if (this.hostTelemetryConn === telConn) this.hostTelemetryConn = null;
        });

        conn.on('open', () => {
          this.statusText = `Connesso alla stanza ${code}!`;
          conn.send({ type: 'join_req', member: guestMember } satisfies NetPacket);
          this._notifyUI();
        });
        conn.on('data', (data) => {
          if (data && typeof data === 'object') {
            this._handlePacket(data as NetPacket);
          }
        });
        conn.on('close', () => {
          if (!this.isConnected || this.isHost) return;
          // Host Migration: elect remaining member with lowest peerId
          const remaining = this.members.filter((m) => !m.isHost).sort((a, b) => a.peerId.localeCompare(b.peerId));
          const promoted = remaining[0]?.peerId === this.localPeerId;
          if (promoted) {
            this.isHost = true;
            this.members = remaining.map((m, idx) => ({ ...m, isHost: idx === 0 }));
            this.statusText = `Host disconnesso — Sei diventato il nuovo Host (${code})`;
            this._notifyUI();
          } else {
            this.statusText = `Host disconnesso dalla stanza ${code}`;
            this._notifyUI();
          }
          this.onHostDisconnected?.(promoted);
        });
      });

      peer.on('error', () => {
        // Keep BroadcastChannel active
      });
    } catch {
      // fallback
    }
  }

  private _syncLocalMemberState(): void {
    if (!this.isConnected) return;
    const me = this.members.find((m) => m.peerId === this.localPeerId);
    if (me) {
      me.name = this.driverName;
      me.code = makeDriverCode(this.driverName);
      me.teamId = this.localTeamId;
      me.compound = this.localCompound;
      me.ready = this.isHost ? true : this.localReady;
      me.lastSeenMs = performance.now();
    }
    if (this.isHost) {
      this._broadcastLobbyState();
    } else if (me) {
      this._broadcastPacket({ type: 'member_update', member: me });
    }
    this._notifyUI();
  }

  private _broadcastLobbyState(): void {
    if (!this.isHost) return;
    const pkt: NetPacket = {
      type: 'lobby_state',
      roomCode: this.roomCode,
      hostId: this.localPeerId,
      settings: this.roomSettings,
      members: this.members
    };
    this._broadcastPacket(pkt);
  }

  private _broadcastPacket(pkt: NetPacket, excludeConn?: DataConnection): void {
    this._sendBC(pkt);
    if (this.isHost) {
      for (const conn of this.guestConns.values()) {
        if (conn !== excludeConn && conn.open) {
          try { conn.send(pkt); } catch { /* ignore */ }
        }
      }
    } else if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(pkt); } catch { /* ignore */ }
    }
  }

  private _handlePacket(pkt: NetPacket, sourceConn?: DataConnection): void {
    if (!this.isConnected) return;

    if (pkt.type === 'join_req') {
      if (!this.isHost) return;
      const incoming = pkt.member;
      const existingIdx = this.members.findIndex((m) => m.peerId === incoming.peerId);
      if (existingIdx >= 0) {
        this.members[existingIdx] = { ...incoming, isHost: false, lastSeenMs: performance.now() };
      } else if (this.members.length < 10) {
        this.members.push({ ...incoming, isHost: false, lastSeenMs: performance.now() });
      }
      this.statusText = `Stanza ${this.roomCode} • ${this.members.length} piloti connessi`;
      this._broadcastLobbyState();
      this._notifyUI();
      return;
    }

    if (pkt.type === 'member_update') {
      if (!this.isHost) return;
      const idx = this.members.findIndex((m) => m.peerId === pkt.member.peerId);
      if (idx >= 0) {
        this.members[idx] = { ...pkt.member, isHost: this.members[idx].isHost, lastSeenMs: performance.now() };
      } else if (this.members.length < 10) {
        this.members.push({ ...pkt.member, isHost: false, lastSeenMs: performance.now() });
      }
      this._broadcastLobbyState();
      this._notifyUI();
      return;
    }

    if (pkt.type === 'leave_notify') {
      if (pkt.peerId === this.localPeerId) return;
      this.members = this.members.filter((m) => m.peerId !== pkt.peerId);
      this.remoteSnaps.delete(pkt.peerId);
      if (this.isHost) {
        this._broadcastLobbyState();
      }
      this._notifyUI();
      return;
    }

    if (pkt.type === 'lobby_state') {
      if (this.isHost || pkt.roomCode !== this.roomCode) return;
      this.roomSettings = { ...pkt.settings };
      this.members = pkt.members.map((m) =>
        m.peerId === this.localPeerId
          ? {
              ...m,
              name: this.driverName,
              code: makeDriverCode(this.driverName),
              teamId: this.localTeamId,
              compound: this.localCompound,
              ready: this.localReady
            }
          : m
      );
      this.statusText = `Connesso a ${this.roomCode} (${this.members.length} piloti in lobby)`;
      this._notifyUI();
      return;
    }

    if (pkt.type === 'chat_msg') {
      if (this.isHost && sourceConn) {
        for (const conn of this.guestConns.values()) {
          if (conn !== sourceConn && conn.open) {
            try { conn.send(pkt); } catch { /* ignore */ }
          }
        }
      }
      this.chatMessages.push(pkt.msg);
      if (this.chatMessages.length > 45) this.chatMessages.shift();
      this.onRaceChat?.(pkt.msg);
      this._notifyUI();
      return;
    }

    if (pkt.type === 'game_event') {
      if (this.isHost || pkt.roomCode !== this.roomCode) return;
      this.onGameEvent?.(pkt);
      return;
    }

    if (pkt.type === 'convoy_world_sync') {
      if (this.isHost) return;
      this.roomSettings.season = pkt.season;
      this.roomSettings.timeOfDay = pkt.timeOfDay;
      this.roomSettings.weather = pkt.weather;
      this.onConvoyWorldSync?.(pkt);
      return;
    }

    if (pkt.type === 'convoy_h2h') {
      if (pkt.fromPeerId === this.localPeerId) return;
      if (this.isHost && sourceConn) {
        this._broadcastPacket(pkt, sourceConn);
      }
      this.onConvoyH2H?.(pkt);
      return;
    }

    if (pkt.type === 'convoy_drag') {
      if (pkt.fromPeerId === this.localPeerId) return;
      if (this.isHost && sourceConn) {
        this._broadcastPacket(pkt, sourceConn);
      }
      this.onConvoyDrag?.(pkt);
      return;
    }

    if (pkt.type === 'convoy_forzathon') {
      if (this.isHost && sourceConn) {
        this._broadcastPacket(pkt, sourceConn);
      }
      this.onForzathonLive?.(pkt);
      return;
    }

    if (pkt.type === 'ping_req') {
      if (pkt.fromId === this.localPeerId) return;
      this._broadcastPacket({
        type: 'ping_ack',
        fromId: this.localPeerId,
        toId: pkt.fromId,
        sentAt: pkt.sentAt
      });
      return;
    }

    if (pkt.type === 'ping_ack') {
      if (pkt.toId !== this.localPeerId) return;
      const rtt = Math.max(1, Math.round(performance.now() - pkt.sentAt));
      const m = this.members.find((mem) => mem.peerId === pkt.fromId);
      if (m) {
        m.pingMs = rtt;
        m.lastSeenMs = performance.now();
        if (this.isHost) this._broadcastLobbyState();
        this._notifyUI();
      }
      return;
    }

    if (pkt.type === 'race_start') {
      if (this.isHost || pkt.roomCode !== this.roomCode) return;
      this.roomSettings = { ...pkt.settings };
      this.remoteSnaps.clear();
      this.remoteBuffers.clear();
      this.remoteClockOffsets.clear();
      this.remoteAvgIntervalMs.clear();
      this.waitingForSync = true;
      this.onRaceStart?.(pkt);
      return;
    }

    if (pkt.type === 'client_ready') {
      if (!this.isHost || pkt.roomCode !== this.roomCode) return;
      this.readyPeers.add(pkt.peerId);
      this._checkAllPeersReady();
      return;
    }

    if (pkt.type === 'sync_go') {
      if (this.isHost || pkt.roomCode !== this.roomCode) return;
      if (this.waitingForSync) {
        this.waitingForSync = false;
        this.onSyncGo?.();
      }
      return;
    }

    if (pkt.type === 'car_telemetry') {
      if (pkt.peerId === this.localPeerId) return;
      if (this.isHost && sourceConn) {
        for (const [peerId, telConn] of this.guestTelemetryConns) {
          if (peerId !== sourceConn.peer && telConn.open) {
            try { telConn.send(pkt); } catch { /* ignore */ }
          }
        }
        for (const [peerId, ctrlConn] of this.guestConns) {
          if (peerId !== sourceConn.peer && ctrlConn.open && !this.guestTelemetryConns.get(peerId)?.open) {
            try { ctrlConn.send(pkt); } catch { /* ignore */ }
          }
        }
      }
      const prev = this.remoteSnaps.get(pkt.peerId);
      if (prev && pkt.seq <= prev.seq) return;
      const nowMs = performance.now();
      const senderTimeMs = typeof pkt.ts === 'number' && Number.isFinite(pkt.ts) ? pkt.ts : nowMs;
      if (prev) {
        const dtInt = Math.max(12, Math.min(250, senderTimeMs - prev.senderTimeMs));
        const curAvg = this.remoteAvgIntervalMs.get(pkt.peerId) ?? dtInt;
        this.remoteAvgIntervalMs.set(pkt.peerId, curAvg + (dtInt - curAvg) * 0.18);
      }
      const measuredOffset = nowMs - senderTimeMs;
      const prevOffset = this.remoteClockOffsets.get(pkt.peerId);
      if (prevOffset === undefined || Math.abs(measuredOffset - prevOffset) > 1500) {
        this.remoteClockOffsets.set(pkt.peerId, measuredOffset);
      } else {
        const rate = measuredOffset < prevOffset ? 0.10 : 0.012;
        this.remoteClockOffsets.set(pkt.peerId, prevOffset + (measuredOffset - prevOffset) * rate);
      }

      if (pkt.hornSeq && pkt.hornSeq > (this.lastRemoteHornSeq.get(pkt.peerId) ?? 0)) {
        this.lastRemoteHornSeq.set(pkt.peerId, pkt.hornSeq);
        const mem = this.members.find((m) => m.peerId === pkt.peerId);
        this.onRemoteHorn?.(pkt.peerId, mem?.name || 'CONVOY');
      }

      const snap: RemoteCarSnap = {
        seq: pkt.seq,
        senderTimeMs,
        receivedAtMs: nowMs,
        targetPos: new THREE.Vector3(pkt.x, pkt.y, pkt.z),
        vel: new THREE.Vector3(pkt.vx, pkt.vy ?? 0, pkt.vz),
        targetYaw: pkt.yaw,
        targetPitch: pkt.pitch ?? 0,
        speed: pkt.speed,
        steer: pkt.steer,
        throttle: pkt.throttle,
        brake: pkt.brake,
        handbrake: pkt.handbrake ?? 0,
        driftAngle: pkt.driftAngle ?? 0,
        gear: pkt.gear,
        rpm: pkt.rpm,
        drs: pkt.drs,
        brakeTemp: pkt.brakeTemp,
        compound: pkt.compound,
        tireWear: pkt.tireWear,
        lap: pkt.lap,
        raceDistance: pkt.raceDistance,
        bestLapTime: pkt.bestLapTime,
        finished: pkt.finished,
        finishTime: pkt.finishTime,
        eliminated: pkt.eliminated,
        robberHealth: pkt.robberHealth,
        robberArrested: pkt.robberArrested,
        sirenActive: pkt.sirenActive,
        infected: pkt.infected,
        carId: pkt.carId,
        customPaintColor: pkt.customPaintColor,
        customPaintFinish: pkt.customPaintFinish,
        plateText: pkt.plateText,
        piClass: pkt.piClass,
        piScore: pkt.piScore,
        hornSeq: pkt.hornSeq
      };
      this.remoteSnaps.set(pkt.peerId, snap);
      let buf = this.remoteBuffers.get(pkt.peerId);
      if (!buf) {
        buf = [];
        this.remoteBuffers.set(pkt.peerId, buf);
      }
      buf.push(snap);
      if (buf.length > 14) buf.shift();
    }
  }

  private _broadcastTelemetryPacket(pkt: CarTelemetryPacket): void {
    this._sendBC(pkt);
    if (this.isHost) {
      for (const [peerId, telConn] of this.guestTelemetryConns) {
        if (telConn.open) {
          try { telConn.send(pkt); } catch { /* ignore */ }
        } else {
          const ctrlConn = this.guestConns.get(peerId);
          if (ctrlConn && ctrlConn.open) {
            try { ctrlConn.send(pkt); } catch { /* ignore */ }
          }
        }
      }
      // Also send to any guest without a telemetry entry yet
      for (const [peerId, ctrlConn] of this.guestConns) {
        if (!this.guestTelemetryConns.has(peerId) && ctrlConn.open) {
          try { ctrlConn.send(pkt); } catch { /* ignore */ }
        }
      }
    } else if (this.hostTelemetryConn && this.hostTelemetryConn.open) {
      try { this.hostTelemetryConn.send(pkt); } catch { /* ignore */ }
    } else if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(pkt); } catch { /* ignore */ }
    }
  }

  private _startHeartbeat(): void {
    if (this.pingInterval !== null) window.clearInterval(this.pingInterval);
    this.pingInterval = window.setInterval(() => {
      if (!this.isConnected) return;
      this._broadcastPacket({
        type: 'ping_req',
        fromId: this.localPeerId,
        sentAt: performance.now()
      });
      if (!this.isHost) {
        const me = this.members.find((m) => m.peerId === this.localPeerId);
        if (me) {
          this._broadcastPacket({ type: 'member_update', member: me });
        }
      }
    }, 1800);
  }

  private _notifyUI(): void {
    this.onLobbyUpdated?.();
  }
}
