/**
 * APEX HORIZON 2.0 — True Career Economy, Dynamic PI (D→X), Mechanical Upgrades,
 * Car Mastery Tree, Festival Playlist, Fortune Wheelspin / Super Wheelspin & Skill Chain Engine
 */
import type {
  CarUpgrades,
  CareerProfileV2,
  EffectiveCarSpec,
  GameSettings,
  PIClass,
  RarityTier,
  SkillChainState,
  TeamConfig,
  TireUpgradeType,
  TurboUpgradeType,
  SuspensionUpgradeType,
  WheelspinReward
} from './types';
import { TEAMS } from './config';

export const CAREER_STORAGE_KEY = 'apex_horizon_v2_career_profile';

export const PI_CLASS_COLORS: Record<PIClass, { bg: string; fg: string; label: string }> = {
  D:  { bg: '#25a8ff', fg: '#ffffff', label: 'D' },
  C:  { bg: '#f4c430', fg: '#11151d', label: 'C' },
  B:  { bg: '#ff7b00', fg: '#ffffff', label: 'B' },
  A:  { bg: '#e6233a', fg: '#ffffff', label: 'A' },
  S1: { bg: '#8a2be2', fg: '#ffffff', label: 'S1' },
  S2: { bg: '#1e50ff', fg: '#ffffff', label: 'S2' },
  X:  { bg: '#00c975', fg: '#0a1218', label: 'X' }
};

export const RARITY_META: Record<RarityTier, { label: string; color: string; bg: string }> = {
  common:        { label: 'COMUNE',         color: '#22c55e', bg: 'linear-gradient(135deg,#15803d,#22c55e)' },
  rare:          { label: 'RARO',           color: '#25a8ff', bg: 'linear-gradient(135deg,#0369a1,#25a8ff)' },
  epic:          { label: 'EPICO',          color: '#a855f7', bg: 'linear-gradient(135deg,#6b21a8,#a855f7)' },
  legendary:     { label: 'LEGGENDARIO',    color: '#ffb703', bg: 'linear-gradient(135deg,#b45309,#ffb703)' },
  forza_edition: { label: 'FORZA EDITION',  color: '#ff1464', bg: 'linear-gradient(135deg,#ff1464,#ffb703,#00d4ff)' }
};

export const STARTER_CAR_IDS = ['bmw_m4', 'subaru_wrx', 'ferrari'];

export interface CarCatalogMeta {
  priceCR: number;
  rarity: RarityTier;
  unlockSource: 'starter' | 'autoshow' | 'wheelspin' | 'barn_find';
}

export function getCarCatalogMeta(team: TeamConfig): CarCatalogMeta {
  // Single mega-exclusive Wheelspin-only Hypercar drop!
  if (team.id === 'koenigsegg_jesko') {
    return { priceCR: 3200000, rarity: 'legendary', unlockSource: 'wheelspin' };
  }
  if (team.priceCR !== undefined && team.rarity && team.unlockSource) {
    return { priceCR: team.priceCR, rarity: team.rarity, unlockSource: team.unlockSource };
  }
  if (STARTER_CAR_IDS.includes(team.id)) {
    return { priceCR: 65000, rarity: 'rare', unlockSource: 'starter' };
  }
  const cat = team.vehicleCategory || 'f1';
  if (cat === 'f1') {
    const isTop = team.id === 'redbull' || team.id === 'mclaren' || team.id === 'mercedes';
    return {
      priceCR: isTop ? 950000 : 520000,
      rarity: isTop ? 'legendary' : 'epic',
      unlockSource: 'autoshow'
    };
  }
  if (cat === 'hypercar') {
    return {
      priceCR: team.id === 'bugatti_chiron' ? 2400000 : 2800000,
      rarity: 'legendary',
      unlockSource: 'autoshow'
    };
  }
  if (team.id === 'mclaren_720s' || team.id === 'ferrari_488' || team.id === 'lambo_huracan') {
    return { priceCR: 480000, rarity: 'epic', unlockSource: 'autoshow' };
  }
  if (team.id === 'porsche_911_gt3' || team.id === 'audi_r8' || team.id === 'amg_gt') {
    return { priceCR: 295000, rarity: 'rare', unlockSource: 'autoshow' };
  }
  if (team.id === 'nissan_gtr' || team.id === 'corvette_c8' || team.id === 'mustang_gt500') {
    return { priceCR: 145000, rarity: 'rare', unlockSource: 'autoshow' };
  }
  return { priceCR: 95000, rarity: 'common', unlockSource: 'autoshow' };
}

export function createDefaultUpgrades(team?: TeamConfig): CarUpgrades {
  const defaultTire: TireUpgradeType =
    !team || !team.vehicleCategory || team.vehicleCategory === 'f1'
      ? 'slick'
      : team.vehicleCategory === 'rally' || team.vehicleCategory === 'offroad'
      ? 'rally'
      : team.vehicleCategory === 'drift'
      ? 'drift'
      : team.vehicleCategory === 'hypercar' || team.vehicleCategory === 'supercar'
      ? 'semislick'
      : 'sport';

  return {
    engineLevel: 0,
    exhaustLevel: 0,
    turboType: 'none',
    drivetrain: 'stock',
    tires: defaultTire,
    suspension: 'stock',
    brakesLevel: 0,
    weightLevel: 0,
    aeroLevel: 0,
    paintColor: '',
    paintFinish: 'default',
    liveryStyle: 'stock',
    rimColor: '',
    caliperColor: '#ff1e16',
    underglowColor: '',
    plateText: 'HORIZON',
    masteryNodes: []
  };
}

export const UPGRADE_CATALOG = {
  engine: [
    { level: 0, name: 'Stock', cost: 0, powerMult: 1.00 },
    { level: 1, name: 'Street Intake & ECU', cost: 12000, powerMult: 1.12 },
    { level: 2, name: 'Sport Camshaft & Valvetrain', cost: 28000, powerMult: 1.26 },
    { level: 3, name: 'Race Blueprint Engine', cost: 58000, powerMult: 1.44 }
  ],
  exhaust: [
    { level: 0, name: 'Stock', cost: 0, powerMult: 1.00, backfire: false },
    { level: 1, name: 'Sport Titanium', cost: 8500, powerMult: 1.04, backfire: true },
    { level: 2, name: 'Race Anti-Lag (Pops & Bangs)', cost: 22000, powerMult: 1.09, backfire: true }
  ],
  turbo: [
    { type: 'none' as TurboUpgradeType, name: 'Originale / Aspirato', cost: 0, powerMult: 1.00, massAdd: 0 },
    { type: 'single' as TurboUpgradeType, name: 'Single Turbo (BOV Flutter)', cost: 24000, powerMult: 1.18, massAdd: 18 },
    { type: 'twin' as TurboUpgradeType, name: 'Twin-Turbo Race (+34% CV)', cost: 48000, powerMult: 1.34, massAdd: 28 },
    { type: 'supercharger' as TurboUpgradeType, name: 'Supercharger (Coppia Istantanea)', cost: 34000, powerMult: 1.24, massAdd: 24 }
  ],
  drivetrain: [
    { type: 'stock' as const, name: 'Trazione Originale', cost: 0 },
    { type: 'RWD' as const, name: 'Swap RWD (Drift & Puro)', cost: 18000 },
    { type: 'AWD' as const, name: 'Swap AWD (Launch Drag & Rally)', cost: 32000 }
  ],
  tires: [
    { type: 'street' as TireUpgradeType, name: 'Stradali', cost: 0, grip: 0.92, offroad: 0.72, snow: 0.65, drift: 1.05 },
    { type: 'sport' as TireUpgradeType, name: 'Sportive', cost: 9000, grip: 1.00, offroad: 0.68, snow: 0.62, drift: 1.00 },
    { type: 'semislick' as TireUpgradeType, name: 'Semi-Slick Corsa', cost: 22000, grip: 1.10, offroad: 0.56, snow: 0.52, drift: 0.92 },
    { type: 'slick' as TireUpgradeType, name: 'Slick Racing Pista', cost: 38000, grip: 1.19, offroad: 0.48, snow: 0.45, drift: 0.85 },
    { type: 'drift' as TireUpgradeType, name: 'Mescola Drift Pro', cost: 16000, grip: 0.88, offroad: 0.64, snow: 0.60, drift: 1.35 },
    { type: 'rally' as TireUpgradeType, name: 'Rally Sterrato', cost: 18000, grip: 0.96, offroad: 1.28, snow: 1.12, drift: 1.10 },
    { type: 'snow' as TireUpgradeType, name: 'Invernali Chiodate', cost: 18000, grip: 0.94, offroad: 1.18, snow: 1.34, drift: 1.05 }
  ],
  suspension: [
    { type: 'stock' as SuspensionUpgradeType, name: 'Originale', cost: 0, rideOff: 0, camber: 0, steerMult: 1.0, gripBonus: 1.0, offroadBonus: 1.0 },
    { type: 'race' as SuspensionUpgradeType, name: 'Race Coilover Ribassate', cost: 19000, rideOff: -0.045, camber: 0.055, steerMult: 1.08, gripBonus: 1.08, offroadBonus: 0.90 },
    { type: 'drift' as SuspensionUpgradeType, name: 'Drift Kit Sterzo 60°', cost: 21000, rideOff: -0.04, camber: 0.095, steerMult: 1.42, gripBonus: 0.96, offroadBonus: 0.88 },
    { type: 'rally' as SuspensionUpgradeType, name: 'Rally Lunga Escursione', cost: 21000, rideOff: 0.085, camber: 0.02, steerMult: 1.10, gripBonus: 0.97, offroadBonus: 1.24 }
  ],
  brakes: [
    { level: 0, name: 'Stock', cost: 0, mult: 1.00 },
    { level: 1, name: 'Sport Forati', cost: 9500, mult: 1.14 },
    { level: 2, name: 'Carbon-Ceramici Race', cost: 24000, mult: 1.30 }
  ],
  weight: [
    { level: 0, name: 'Stock', cost: 0, mult: 1.00 },
    { level: 1, name: 'Interni Allegeriti (-9%)', cost: 16000, mult: 0.91 },
    { level: 2, name: 'Telaio Carbonio Race (-18%)', cost: 38000, mult: 0.82 }
  ],
  aero: [
    { level: 0, name: 'Stock', cost: 0, clMult: 1.00, cdMult: 1.00 },
    { level: 1, name: 'Splitter & Diffusore Sport', cost: 12000, clMult: 1.14, cdMult: 1.02 },
    { level: 2, name: 'Kit Aero Forza GT', cost: 29000, clMult: 1.32, cdMult: 1.05 }
  ]
};

export interface CarMasteryNode {
  id: string;
  row: number;
  col: number;
  costSP: number;
  title: string;
  desc: string;
  rewardType: 'xp_boost' | 'skill_mult' | 'second_life' | 'credits' | 'wheelspin' | 'super_wheelspin' | 'drift_boost';
  value: number;
  requires?: string;
}

export const CAR_MASTERY_NODES: CarMasteryNode[] = [
  { id: 'm_xp1',    row: 0, col: 0, costSP: 1, title: 'Avvio Rapido',        desc: '+15% XP in tutti gli eventi',               rewardType: 'xp_boost',        value: 0.15 },
  { id: 'm_drift1', row: 0, col: 1, costSP: 1, title: 'Re della Derapata',   desc: '+25% Punti Abilità Drift',                  rewardType: 'drift_boost',     value: 0.25, requires: 'm_xp1' },
  { id: 'm_cr1',    row: 0, col: 2, costSP: 2, title: 'Bonus Sponsor',       desc: 'Incassa subito 25.000 CR',                  rewardType: 'credits',         value: 25000, requires: 'm_drift1' },
  { id: 'm_ws1',    row: 0, col: 3, costSP: 3, title: 'Ruota Fortuna',       desc: 'Sblocca 1 Horizon Wheelspin gratis',        rewardType: 'wheelspin',       value: 1, requires: 'm_cr1' },
  { id: 'm_life',   row: 1, col: 0, costSP: 2, title: 'Seconda Vita',        desc: 'La Skill Chain sopravvive al 1° urto',      rewardType: 'second_life',     value: 1, requires: 'm_xp1' },
  { id: 'm_mult',   row: 1, col: 1, costSP: 3, title: 'Moltiplicatore x6',   desc: 'Porta il moltiplicatore max a x6.0',        rewardType: 'skill_mult',      value: 6, requires: 'm_drift1' },
  { id: 'm_cr2',    row: 1, col: 2, costSP: 4, title: 'Premio Scuderia',     desc: 'Incassa subito 65.000 CR',                  rewardType: 'credits',         value: 65000, requires: 'm_cr1' },
  { id: 'm_sws',    row: 1, col: 3, costSP: 5, title: 'SUPER WHEELSPIN',     desc: 'Sblocca 1 Super Wheelspin (3 rulli!)',      rewardType: 'super_wheelspin', value: 1, requires: 'm_ws1' }
];

export interface PlaylistChallenge {
  id: string;
  title: string;
  desc: string;
  category: 'drift' | 'speed' | 'drag' | 'jump' | 'race' | 'explore';
  target: number;
  unit: string;
  rewardCR: number;
  rewardFP: number;
  rewardWheelspin?: number;
  rewardSuperWheelspin?: number;
}

export const FESTIVAL_PLAYLIST: PlaylistChallenge[] = [
  { id: 'pl_speed_300', title: 'Sfondamento Sonico',   desc: 'Supera 300 km/h in Open World o Speed Trap', category: 'speed',   target: 300,   unit: 'km/h', rewardCR: 45000,  rewardFP: 60,  rewardWheelspin: 1 },
  { id: 'pl_drift_25k', title: 'Artista del Controsterzo', desc: 'Accumula 25.000 punti Drift totali',     category: 'drift',   target: 25000, unit: 'pt',   rewardCR: 55000,  rewardFP: 80,  rewardWheelspin: 1 },
  { id: 'pl_jump_90',   title: 'Decollo Orizzonte',    desc: 'Esegui un salto oltre 90 metri su una Rampa', category: 'jump',   target: 90,    unit: 'm',    rewardCR: 50000,  rewardFP: 70,  rewardWheelspin: 1 },
  { id: 'pl_drag_win',  title: 'Re del 1/4 di Miglio', desc: 'Vinci una gara Drag all\'Aeroporto',         category: 'drag',    target: 1,     unit: 'vitt.', rewardCR: 60000,  rewardFP: 90,  rewardWheelspin: 1 },
  { id: 'pl_chain_50k', title: 'Catena Inarrestabile', desc: 'Chiudi una Skill Chain da almeno 50.000 pt', category: 'drift',   target: 50000, unit: 'pt',   rewardCR: 75000,  rewardFP: 100, rewardSuperWheelspin: 1 },
  { id: 'pl_barn_1',    title: 'Cacciatore di Tesori', desc: 'Scopri almeno 1 Barn Find nascosto',         category: 'explore', target: 1,     unit: 'barn', rewardCR: 100000, rewardFP: 120, rewardSuperWheelspin: 1 },
  { id: 'pl_smash_30',  title: 'Demolitore Horizon',   desc: 'Distruggi 30 oggetti stradali in Free-Roam', category: 'explore', target: 30,    unit: 'prop', rewardCR: 40000,  rewardFP: 75,  rewardWheelspin: 1 },
  { id: 'pl_house_1',   title: 'Residenza Horizon',    desc: 'Acquista la tua prima Casa del Giocatore',   category: 'explore', target: 1,     unit: 'casa', rewardCR: 65000,  rewardFP: 100, rewardSuperWheelspin: 1 },
  { id: 'pl_goliath',   title: 'Leggenda The Goliath', desc: 'Completa il giro completo The Goliath (18 km)', category: 'race', target: 1,     unit: 'gara', rewardCR: 150000, rewardFP: 200, rewardSuperWheelspin: 2 }
];

export interface PlayerHouseCatalogItem {
  id: string;
  name: string;
  biomeLabel: string;
  priceCR: number;
  perkTitle: string;
  perkDesc: string;
  perkType: 'free_fast_travel' | 'alpine_xp_sws' | 'downtown_sws2' | 'canyon_offroad_cr';
  x: number;
  z: number;
  spawnYaw: number;
  accentColor: string;
}

export const PLAYER_HOUSES: PlayerHouseCatalogItem[] = [
  {
    id: 'house_costa_azzurra',
    name: 'Villa Costa Azzurra',
    biomeLabel: 'Costa Mediterranea',
    priceCR: 150000,
    perkTitle: 'VIAGGIO RAPIDO GRATIS',
    perkDesc: 'Sblocca Viaggio Rapido a 0 CR ovunque in Horizon Valley + 1 Wheelspin.',
    perkType: 'free_fast_travel',
    x: 1545,
    z: -1655,
    spawnYaw: -Math.PI * 0.45,
    accentColor: '#00d4ff'
  },
  {
    id: 'house_alpine_chalet',
    name: 'Chalet Vetta Alpina',
    biomeLabel: 'Passo Alpino',
    priceCR: 220000,
    perkTitle: '+1 SUPER WHEELSPIN & +20% XP',
    perkDesc: 'Vista sulle Alpi, +1 Super Wheelspin immediato e +20% XP bonus globale.',
    perkType: 'alpine_xp_sws',
    x: -555,
    z: 1265,
    spawnYaw: Math.PI * 0.85,
    accentColor: '#22c55e'
  },
  {
    id: 'house_downtown_penthouse',
    name: 'Attico Neon Downtown',
    biomeLabel: 'Coastal City & Downtown',
    priceCR: 350000,
    perkTitle: '+2 SUPER WHEELSPIN & SPAWN CITY',
    perkDesc: 'Attico panoramico nel cuore dei grattacieli + 2 Super Wheelspin immediati.',
    perkType: 'downtown_sws2',
    x: 1695,
    z: -245,
    spawnYaw: 0,
    accentColor: '#ff1464'
  },
  {
    id: 'house_canyon_ranch',
    name: 'Ranch Red Canyon',
    biomeLabel: 'Red Canyon & Baja Desert',
    priceCR: 180000,
    perkTitle: '+25% CR BONUS & +1 WHEELSPIN',
    perkDesc: 'Base desertica tra le mesas rosse + 25% Crediti bonus su gare ed eventi.',
    perkType: 'canyon_offroad_cr',
    x: -1835,
    z: -215,
    spawnYaw: Math.PI * 0.5,
    accentColor: '#f97316'
  }
];

export function piToClass(pi: number): PIClass {
  if (pi >= 999) return 'X';
  if (pi >= 901) return 'S2';
  if (pi >= 801) return 'S1';
  if (pi >= 701) return 'A';
  if (pi >= 601) return 'B';
  if (pi >= 501) return 'C';
  return 'D';
}

export function computeEffectiveCarSpec(team: TeamConfig, upgrades?: CarUpgrades): EffectiveCarSpec {
  const up = upgrades || createDefaultUpgrades(team);
  const eng = UPGRADE_CATALOG.engine[up.engineLevel] || UPGRADE_CATALOG.engine[0];
  const exh = UPGRADE_CATALOG.exhaust[up.exhaustLevel] || UPGRADE_CATALOG.exhaust[0];
  const trb = UPGRADE_CATALOG.turbo.find((t) => t.type === up.turboType) || UPGRADE_CATALOG.turbo[0];
  const tire = UPGRADE_CATALOG.tires.find((t) => t.type === up.tires) || UPGRADE_CATALOG.tires[1];
  const susp = UPGRADE_CATALOG.suspension.find((s) => s.type === up.suspension) || UPGRADE_CATALOG.suspension[0];
  const brk = UPGRADE_CATALOG.brakes[up.brakesLevel] || UPGRADE_CATALOG.brakes[0];
  const wgt = UPGRADE_CATALOG.weight[up.weightLevel] || UPGRADE_CATALOG.weight[0];
  const aero = UPGRADE_CATALOG.aero[up.aeroLevel] || UPGRADE_CATALOG.aero[0];

  const isF1 = !team.vehicleCategory || team.vehicleCategory === 'f1';
  const totalPowerMult = eng.powerMult * exh.powerMult * trb.powerMult;
  const icePowerKW = team.physics.icePowerKW * totalPowerMult;
  const ersPowerKW = team.physics.ersPowerKW;
  const baseHP = team.powerHP || Math.round((team.physics.icePowerKW + team.physics.ersPowerKW) * 1.341);
  const powerHP = Math.round(baseHP * totalPowerMult);

  const drivetrain: 'RWD' | 'AWD' = up.drivetrain === 'stock' ? (team.physics.drivetrain || 'RWD') : up.drivetrain;
  const awdMassPenalty = up.drivetrain === 'AWD' && (team.physics.drivetrain || 'RWD') === 'RWD' ? 45 : 0;
  const mass = Math.max(680, Math.round(team.physics.mass * wgt.mult + trb.massAdd + awdMassPenalty));

  const mechGrip = team.physics.mechGrip * tire.grip * susp.gripBonus;
  const offroadBase = team.vehicleCategory === 'offroad' ? 1.25 : team.vehicleCategory === 'rally' ? 1.15 : isF1 ? 0.42 : 0.72;
  const offroadGrip = offroadBase * tire.offroad * susp.offroadBonus;
  const snowGrip = (team.vehicleCategory === 'rally' || team.vehicleCategory === 'offroad' ? 1.05 : 0.75) * tire.snow * (drivetrain === 'AWD' ? 1.18 : 0.88);
  const clA = team.physics.clA * aero.clMult;
  const cdA = team.physics.cdA * aero.cdMult;
  const maxBrakeForce = team.physics.maxBrakeForce * brk.mult;
  const gearSpeedMult = (team.physics.gearSpeedMult ?? 1.0) * (1 + (totalPowerMult - 1) * 0.24);

  const pwrRatio = powerHP / (mass / 1000); // HP per tonne
  const estTopSpeed = Math.round(Math.min(468, (team.topSpeedKmh || 345) * Math.pow(totalPowerMult / aero.cdMult, 0.28)));
  const launchBonus = drivetrain === 'AWD' ? 1.26 : 1.0;
  const zeroToHundredSec = Number(Math.max(1.45, Math.min(6.5, (1050 / Math.max(180, pwrRatio * mechGrip * launchBonus)))).toFixed(2));

  // Authentic Forza-style Performance Index (100..999)
  const rawPI =
    260 +
    Math.min(390, pwrRatio * 0.44) +
    Math.min(210, (mechGrip - 1.1) * 195) +
    Math.min(115, clA * 28) +
    (drivetrain === 'AWD' ? 22 : 0) +
    (isF1 ? 95 : 0);
  const pi = Math.max(100, Math.min(999, Math.round(rawPI)));

  return {
    pi,
    piClass: piToClass(pi),
    powerHP,
    icePowerKW,
    ersPowerKW,
    mass,
    drivetrain,
    mechGrip,
    offroadGrip,
    snowGrip,
    driftGripFactor: tire.drift,
    maxSteerAngleMult: susp.steerMult,
    clA,
    cdA,
    maxBrakeForce,
    gearSpeedMult,
    rideHeightOffsetM: susp.rideOff,
    camberRad: susp.camber,
    backfireEnabled: exh.backfire || team.vehicleCategory === 'hypercar' || team.vehicleCategory === 'drift',
    turboType: up.turboType,
    topSpeedKmh: estTopSpeed,
    zeroToHundredSec,
    stats10: {
      speed:    Number(Math.min(10, Math.max(3.5, (estTopSpeed - 170) / 26)).toFixed(1)),
      handling: Number(Math.min(10, Math.max(3.5, (mechGrip * 3.4 + clA * 0.95))).toFixed(1)),
      accel:    Number(Math.min(10, Math.max(3.8, (10.8 - zeroToHundredSec * 1.45))).toFixed(1)),
      launch:   Number(Math.min(10, Math.max(3.5, (drivetrain === 'AWD' ? 8.1 : 6.4) + (mechGrip - 1.4) * 2.6)).toFixed(1)),
      braking:  Number(Math.min(10, Math.max(4.0, (maxBrakeForce / Math.max(800, mass)) * 0.24)).toFixed(1)),
      offroad:  Number(Math.min(10, Math.max(2.5, offroadGrip * 5.8 + (drivetrain === 'AWD' ? 1.5 : 0))).toFixed(1))
    }
  };
}

export function xpRequiredForLevel(level: number): number {
  return Math.round(1200 + level * 420 + Math.min(20, level) * 160);
}

export function computeDifficultyCreditBonus(settings: GameSettings): { totalPct: number; breakdown: string[] } {
  let pct = 0;
  const breakdown: string[] = [];
  if (settings.difficulty === 'pro') { pct += 15; breakdown.push('AI Pro +15%'); }
  else if (settings.difficulty === 'ace') { pct += 30; breakdown.push('AI Esperto +30%'); }
  else if (settings.difficulty === 'legend') { pct += 50; breakdown.push('AI Leggenda +50%'); }
  if (!settings.abs) { pct += 10; breakdown.push('ABS OFF +10%'); }
  if (settings.tractionControl === 'off') { pct += 15; breakdown.push('TC OFF +15%'); }
  else if (settings.tractionControl === 'med') { pct += 5; breakdown.push('TC MED +5%'); }
  if (settings.manualGearbox) { pct += 10; breakdown.push('Cambio Manuale +10%'); }
  if (settings.rewindEnabled === false) { pct += 10; breakdown.push('Rewind OFF +10%'); }
  if (settings.damageEnabled) { pct += 5; breakdown.push('Danni Attivi +5%'); }
  return { totalPct: pct, breakdown };
}

const RARE_PAINTS = [
  { id: 'paint_chameleon_sunset', label: 'Vernice Camaleonte Tramonto', finish: 'chameleon', color: '#ff1464', rarity: 'epic' as RarityTier },
  { id: 'paint_chameleon_aurora', label: 'Vernice Camaleonte Aurora',   finish: 'chameleon', color: '#00e5ff', rarity: 'epic' as RarityTier },
  { id: 'paint_gold_chrome',      label: 'Oro Specchio 24K',            finish: 'chrome',    color: '#ffd166', rarity: 'legendary' as RarityTier },
  { id: 'paint_exposed_carbon',   label: 'Carbonio Integrale A Vista',  finish: 'carbon',    color: '#1b2029', rarity: 'epic' as RarityTier },
  { id: 'paint_pearl_sakura',     label: 'Perla Sakura Festival',       finish: 'pearl',     color: '#ff66a3', rarity: 'rare' as RarityTier },
  { id: 'paint_matte_stealth',    label: 'Nero Stealth Opaco',          finish: 'matte',     color: '#12151b', rarity: 'rare' as RarityTier }
];

const HORNS_POOL = [
  { id: 'horn_standard', label: 'Clacson Sportivo',     rarity: 'common' as RarityTier },
  { id: 'horn_airhorn',  label: 'Tromba Da Stadio',     rarity: 'rare' as RarityTier },
  { id: 'horn_police',   label: 'Sirena Inseguimento',  rarity: 'epic' as RarityTier },
  { id: 'horn_fanfare',  label: 'Fanfara Horizon',      rarity: 'legendary' as RarityTier },
  { id: 'horn_synth',    label: 'Drop Synth Festival',  rarity: 'epic' as RarityTier }
];

const TITLES_POOL = [
  { id: 'Rookie Festival', rarity: 'common' as RarityTier },
  { id: 'Re del Drift', rarity: 'rare' as RarityTier },
  { id: 'Demone della Velocità', rarity: 'epic' as RarityTier },
  { id: 'Leggenda Horizon', rarity: 'legendary' as RarityTier },
  { id: 'Asso del 1/4 di Miglio', rarity: 'rare' as RarityTier },
  { id: 'Cacciatore di Barn Find', rarity: 'epic' as RarityTier }
];

export class CareerManager {
  public profile: CareerProfileV2;
  public onChanged?: () => void;

  constructor() {
    this.profile = this._load();
  }

  private _createFresh(): CareerProfileV2 {
    const upgrades: Record<string, CarUpgrades> = {};
    for (const id of STARTER_CAR_IDS) {
      const t = TEAMS.find((x) => x.id === id);
      upgrades[id] = createDefaultUpgrades(t);
    }
    return {
      version: 2,
      driverName: 'APEX DRIVER',
      avatarId: 'helmet',
      avatarColor: '#ff1464',
      credits: 75000,
      xp: 0,
      level: 1,
      prestige: 0,
      forzathonPoints: 100,
      wheelspins: 2,
      superWheelspins: 1,
      skillPoints: 3,
      ownedCarIds: [...STARTER_CAR_IDS],
      favoriteCarIds: ['bmw_m4'],
      carUpgrades: upgrades,
      prStuntRecords: {},
      eventBestTimes: {},
      eventBestScores: {},
      discoveredRoadIds: [],
      smashedBoardIds: [],
      foundBarnIds: [],
      playlistCompletedIds: [],
      unlockedPaints: [],
      unlockedHorns: ['horn_standard'],
      equippedHorn: 'horn_standard',
      unlockedTitles: ['Rookie Festival'],
      equippedTitle: 'Rookie Festival',
      sandboxUnlockAll: false,
      ownedHouseIds: [],
      activeHouseId: '',
      stats: {
        racesCompleted: 0,
        wins: 0,
        podiums: 0,
        poles: 0,
        fastestLaps: 0,
        safetyRating: 94,
        skillRating: 1500,
        totalKmDriven: 0,
        highestSpeedKmh: 0,
        longestJumpM: 0,
        highestSkillChain: 0,
        totalDriftScore: 0,
        dragWins: 0,
        wheelspinsUsed: 0,
        smashedPropsTotal: 0,
        policeEscapes: 0,
        goliathCompleted: 0
      }
    };
  }

  private _load(): CareerProfileV2 {
    try {
      const raw = localStorage.getItem(CAREER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CareerProfileV2;
        if (parsed && parsed.version === 2 && Array.isArray(parsed.ownedCarIds)) {
          return { ...this._createFresh(), ...parsed, stats: { ...this._createFresh().stats, ...(parsed.stats || {}) } };
        }
      }
    } catch {
      // ignore storage errors
    }
    return this._createFresh();
  }

  public save(): void {
    try {
      localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // ignore quota error
    }
    this.onChanged?.();
  }

  public resetCareer(): void {
    this.profile = this._createFresh();
    this.save();
  }

  public exportJSON(): string {
    return JSON.stringify(this.profile, null, 2);
  }

  public importJSON(json: string): boolean {
    try {
      const parsed = JSON.parse(json) as CareerProfileV2;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.ownedCarIds)) {
        this.profile = { ...this._createFresh(), ...parsed };
        this.save();
        return true;
      }
    } catch {
      // invalid json
    }
    return false;
  }

  public isCarOwned(carId: string): boolean {
    return this.profile.sandboxUnlockAll || this.profile.ownedCarIds.includes(carId);
  }

  public getUpgrades(carId: string): CarUpgrades {
    if (!this.profile.carUpgrades[carId]) {
      const team = TEAMS.find((t) => t.id === carId);
      this.profile.carUpgrades[carId] = createDefaultUpgrades(team);
    }
    return this.profile.carUpgrades[carId];
  }

  public getEffectiveSpec(team: TeamConfig): EffectiveCarSpec {
    return computeEffectiveCarSpec(team, this.getUpgrades(team.id));
  }

  public buyCar(team: TeamConfig): { ok: boolean; msg: string } {
    const meta = getCarCatalogMeta(team);
    if (this.profile.ownedCarIds.includes(team.id)) return { ok: false, msg: 'Auto già nel tuo Garage.' };
    if (meta.unlockSource === 'barn_find') return { ok: false, msg: 'Esclusiva Barn Find: trovala nell\'Open World!' };
    if (meta.unlockSource === 'wheelspin') return { ok: false, msg: 'Esclusiva Fortune Wheelspin!' };
    if (this.profile.credits < meta.priceCR) return { ok: false, msg: `Servono ${meta.priceCR.toLocaleString('it-IT')} CR.` };
    this.profile.credits -= meta.priceCR;
    this.profile.ownedCarIds.push(team.id);
    this.profile.carUpgrades[team.id] = createDefaultUpgrades(team);
    this.save();
    return { ok: true, msg: `${team.name} aggiunta al Garage!` };
  }

  public unlockCarFree(carId: string): boolean {
    if (!this.profile.ownedCarIds.includes(carId)) {
      const team = TEAMS.find((t) => t.id === carId);
      this.profile.ownedCarIds.push(carId);
      this.profile.carUpgrades[carId] = createDefaultUpgrades(team);
      this.save();
      return true;
    }
    return false;
  }

  public applyUpgradePurchase(carId: string, cost: number, mutator: (up: CarUpgrades) => void): { ok: boolean; msg: string } {
    if (!this.isCarOwned(carId)) return { ok: false, msg: 'Devi prima possedere questa auto.' };
    if (!this.profile.sandboxUnlockAll && this.profile.credits < cost) {
      return { ok: false, msg: `Crediti insufficienti (${cost.toLocaleString('it-IT')} CR).` };
    }
    if (!this.profile.sandboxUnlockAll) this.profile.credits -= cost;
    const up = this.getUpgrades(carId);
    mutator(up);
    this.save();
    return { ok: true, msg: 'Upgrade installato!' };
  }

  public unlockMasteryNode(carId: string, nodeId: string): { ok: boolean; msg: string } {
    const node = CAR_MASTERY_NODES.find((n) => n.id === nodeId);
    if (!node) return { ok: false, msg: 'Nodo non trovato.' };
    const up = this.getUpgrades(carId);
    if (up.masteryNodes.includes(nodeId)) return { ok: false, msg: 'Già sbloccato.' };
    if (node.requires && !up.masteryNodes.includes(node.requires)) {
      return { ok: false, msg: 'Sblocca prima il perk precedente.' };
    }
    if (this.profile.skillPoints < node.costSP) {
      return { ok: false, msg: `Servono ${node.costSP} Skill Points.` };
    }
    this.profile.skillPoints -= node.costSP;
    up.masteryNodes.push(nodeId);
    if (node.rewardType === 'credits') this.profile.credits += node.value;
    else if (node.rewardType === 'wheelspin') this.profile.wheelspins += node.value;
    else if (node.rewardType === 'super_wheelspin') this.profile.superWheelspins += node.value;
    this.save();
    return { ok: true, msg: `${node.title} sbloccato!` };
  }

  public addCreditsAndXP(
    baseCR: number,
    baseXP: number,
    carId?: string
  ): { earnedCR: number; earnedXP: number; leveledUp: boolean; newLevel: number; wheelspinsWon: number } {
    const team = carId ? TEAMS.find((t) => t.id === carId) : undefined;
    const up = carId ? this.getUpgrades(carId) : undefined;
    const ownedHouses = this.profile.ownedHouseIds || [];
    const houseCrBonus = ownedHouses.includes('house_canyon_ranch') ? 1.25 : 1.0;
    const houseXpBonus = ownedHouses.includes('house_alpine_chalet') ? 1.20 : 1.0;
    const crMult = (team?.feBonus === 'credits' ? 1.30 : 1.0) * houseCrBonus;
    const xpMult = (up?.masteryNodes.includes('m_xp1') ? 1.15 : 1.0) * (team?.feBonus === 'xp' ? 1.25 : 1.0) * houseXpBonus;

    const earnedCR = Math.round(baseCR * crMult);
    const earnedXP = Math.round(baseXP * xpMult);
    this.profile.credits += earnedCR;
    this.profile.xp += earnedXP;

    let leveledUp = false;
    let wheelspinsWon = 0;
    while (this.profile.xp >= xpRequiredForLevel(this.profile.level)) {
      this.profile.xp -= xpRequiredForLevel(this.profile.level);
      this.profile.level++;
      leveledUp = true;
      wheelspinsWon++;
      this.profile.wheelspins++;
      if (this.profile.level % 10 === 0) {
        this.profile.superWheelspins++;
      }
      if (this.profile.level > 100) {
        this.profile.level = 1;
        this.profile.prestige++;
      }
    }
    this.save();
    return { earnedCR, earnedXP, leveledUp, newLevel: this.profile.level, wheelspinsWon };
  }

  public buyForzathonItem(item: 'wheelspin' | 'super_wheelspin' | 'porsche_gt3_fe'): { ok: boolean; msg: string } {
    if (item === 'wheelspin') {
      if (this.profile.forzathonPoints < 80) return { ok: false, msg: 'Servono 80 FP.' };
      this.profile.forzathonPoints -= 80;
      this.profile.wheelspins += 1;
      this.save();
      return { ok: true, msg: '+1 Horizon Wheelspin acquistato!' };
    }
    if (item === 'super_wheelspin') {
      if (this.profile.forzathonPoints < 200) return { ok: false, msg: 'Servono 200 FP.' };
      this.profile.forzathonPoints -= 200;
      this.profile.superWheelspins += 1;
      this.save();
      return { ok: true, msg: '+1 Super Wheelspin acquistato!' };
    }
    if (this.profile.forzathonPoints < 500) return { ok: false, msg: 'Servono 500 FP.' };
    if (this.profile.ownedCarIds.includes('porsche_gt3_fe')) return { ok: false, msg: 'Auto già posseduta!' };
    this.profile.forzathonPoints -= 500;
    this.unlockCarFree('porsche_gt3_fe');
    return { ok: true, msg: 'Porsche 911 GT3 RS Forza Edition sbloccata!' };
  }

  public generateWheelspinPool(): WheelspinReward[] {
    const pool: WheelspinReward[] = [
      { id: 'cr_10k',   type: 'credits',   rarity: 'common',        label: '10.000 CR',    sublabel: 'Crediti Festival', amount: 10000,   accentColor: RARITY_META.common.color },
      { id: 'cr_25k',   type: 'credits',   rarity: 'common',        label: '25.000 CR',    sublabel: 'Crediti Festival', amount: 25000,   accentColor: RARITY_META.common.color },
      { id: 'cr_50k',   type: 'credits',   rarity: 'rare',          label: '50.000 CR',    sublabel: 'Premio Raro',      amount: 50000,   accentColor: RARITY_META.rare.color },
      { id: 'cr_100k',  type: 'credits',   rarity: 'rare',          label: '100.000 CR',   sublabel: 'Premio Raro',      amount: 100000,  accentColor: RARITY_META.rare.color },
      { id: 'cr_200k',  type: 'credits',   rarity: 'epic',          label: '200.000 CR',   sublabel: 'Jackpot Epico',    amount: 200000,  accentColor: RARITY_META.epic.color },
      { id: 'cr_500k',  type: 'credits',   rarity: 'legendary',     label: '500.000 CR',   sublabel: 'MEGA JACKPOT',     amount: 500000,  accentColor: RARITY_META.legendary.color },
      { id: 'cr_1m',    type: 'credits',   rarity: 'legendary',     label: '1.000.000 CR', sublabel: 'HORIZON MILLION!', amount: 1000000, accentColor: RARITY_META.legendary.color },
      { id: 'fp_100',   type: 'forzathon', rarity: 'rare',          label: '100 FP',       sublabel: 'Forzathon Points', amount: 100,     accentColor: RARITY_META.rare.color },
      { id: 'fp_250',   type: 'forzathon', rarity: 'epic',          label: '250 FP',       sublabel: 'Forzathon Points', amount: 250,     accentColor: RARITY_META.epic.color }
    ];

    for (const p of RARE_PAINTS) {
      pool.push({
        id: p.id, type: 'paint', rarity: p.rarity, label: p.label, sublabel: 'Vernice Speciale',
        itemValue: `${p.finish}:${p.color}`, accentColor: RARITY_META[p.rarity].color
      });
    }
    for (const h of HORNS_POOL) {
      pool.push({
        id: h.id, type: 'horn', rarity: h.rarity, label: h.label, sublabel: 'Clacson Custom',
        itemValue: h.id, accentColor: RARITY_META[h.rarity].color
      });
    }
    for (const t of TITLES_POOL) {
      pool.push({
        id: `title_${t.id}`, type: 'title', rarity: t.rarity, label: t.id, sublabel: 'Titolo Pilota',
        itemValue: t.id, accentColor: RARITY_META[t.rarity].color
      });
    }

    // Add autoshow + wheelspin-exclusive cars (exclude barn_find so Barn Finds stay true exploration secrets!)
    for (const car of TEAMS) {
      const meta = getCarCatalogMeta(car);
      if (meta.unlockSource === 'barn_find') continue;
      pool.push({
        id: `car_${car.id}`,
        type: 'car',
        rarity: meta.rarity,
        label: car.shortName,
        sublabel: meta.rarity === 'forza_edition' ? 'FORZA EDITION ESCLUSIVA' : car.name,
        carId: car.id,
        amount: meta.priceCR,
        accentColor: RARITY_META[meta.rarity].color
      });
    }
    return pool;
  }

  public rollWheelspinReward(isSuper = false): WheelspinReward {
    const pool = this.generateWheelspinPool();
    const r = Math.random();
    let tier: RarityTier;
    if (isSuper) {
      if (r < 0.14) tier = 'forza_edition';
      else if (r < 0.42) tier = 'legendary';
      else if (r < 0.78) tier = 'epic';
      else tier = 'rare';
    } else {
      if (r < 0.05) tier = 'forza_edition';
      else if (r < 0.18) tier = 'legendary';
      else if (r < 0.44) tier = 'epic';
      else if (r < 0.76) tier = 'rare';
      else tier = 'common';
    }
    const candidates = pool.filter((item) => item.rarity === tier);
    const chosen = candidates.length > 0
      ? candidates[Math.floor(Math.random() * candidates.length)]
      : pool[Math.floor(Math.random() * pool.length)];
    return chosen;
  }

  public claimWheelspinReward(reward: WheelspinReward, sellDuplicate = false): string {
    if (reward.type === 'credits') {
      this.profile.credits += reward.amount || 0;
      this.save();
      return `+${(reward.amount || 0).toLocaleString('it-IT')} CR accreditati!`;
    }
    if (reward.type === 'forzathon') {
      this.profile.forzathonPoints += reward.amount || 0;
      this.save();
      return `+${reward.amount || 0} Forzathon Points!`;
    }
    if (reward.type === 'paint' && reward.itemValue) {
      if (!this.profile.unlockedPaints.includes(reward.itemValue)) {
        this.profile.unlockedPaints.push(reward.itemValue);
        this.save();
        return `Vernice "${reward.label}" sbloccata!`;
      }
      this.profile.credits += 15000;
      this.save();
      return `Duplicato convertito in +15.000 CR!`;
    }
    if (reward.type === 'horn' && reward.itemValue) {
      if (!this.profile.unlockedHorns.includes(reward.itemValue)) {
        this.profile.unlockedHorns.push(reward.itemValue);
        this.profile.equippedHorn = reward.itemValue;
        this.save();
        return `Clacson "${reward.label}" equipaggiato!`;
      }
      this.profile.credits += 12000;
      this.save();
      return `Duplicato convertito in +12.000 CR!`;
    }
    if (reward.type === 'title' && reward.itemValue) {
      if (!this.profile.unlockedTitles.includes(reward.itemValue)) {
        this.profile.unlockedTitles.push(reward.itemValue);
        this.profile.equippedTitle = reward.itemValue;
        this.save();
        return `Titolo "${reward.label}" sbloccato!`;
      }
      this.profile.credits += 10000;
      this.save();
      return `Duplicato convertito in +10.000 CR!`;
    }
    if (reward.type === 'car' && reward.carId) {
      const alreadyOwned = this.profile.ownedCarIds.includes(reward.carId);
      if (alreadyOwned && sellDuplicate) {
        const sellVal = Math.round((reward.amount || 100000) * 0.5);
        this.profile.credits += sellVal;
        this.save();
        return `Auto duplicata venduta per +${sellVal.toLocaleString('it-IT')} CR!`;
      }
      if (!alreadyOwned) {
        this.unlockCarFree(reward.carId);
        return `${reward.label} aggiunta al Garage!`;
      }
      const sellVal = Math.round((reward.amount || 100000) * 0.5);
      this.profile.credits += sellVal;
      this.save();
      return `Già in garage → +${sellVal.toLocaleString('it-IT')} CR!`;
    }
    return 'Premio riscattato!';
  }

  public checkPlaylistProgress(): PlaylistChallenge[] {
    const newlyCompleted: PlaylistChallenge[] = [];
    for (const ch of FESTIVAL_PLAYLIST) {
      if (this.profile.playlistCompletedIds.includes(ch.id)) continue;
      let val = 0;
      if (ch.id === 'pl_speed_300') val = this.profile.stats.highestSpeedKmh;
      else if (ch.id === 'pl_drift_25k') val = this.profile.stats.totalDriftScore;
      else if (ch.id === 'pl_jump_90') val = this.profile.stats.longestJumpM;
      else if (ch.id === 'pl_drag_win') val = this.profile.stats.dragWins;
      else if (ch.id === 'pl_chain_50k') val = this.profile.stats.highestSkillChain;
      else if (ch.id === 'pl_barn_1') val = this.profile.foundBarnIds.length;
      else if (ch.id === 'pl_smash_30') val = this.profile.stats.smashedPropsTotal || 0;
      else if (ch.id === 'pl_house_1') val = (this.profile.ownedHouseIds || []).length;
      else if (ch.id === 'pl_goliath') val = this.profile.stats.goliathCompleted || 0;

      if (val >= ch.target) {
        this.profile.playlistCompletedIds.push(ch.id);
        this.profile.credits += ch.rewardCR;
        this.profile.forzathonPoints += ch.rewardFP;
        if (ch.rewardWheelspin) this.profile.wheelspins += ch.rewardWheelspin;
        if (ch.rewardSuperWheelspin) this.profile.superWheelspins += ch.rewardSuperWheelspin;
        newlyCompleted.push(ch);
      }
    }
    if (newlyCompleted.length > 0) this.save();
    return newlyCompleted;
  }

  public isHouseOwned(houseId: string): boolean {
    return this.profile.sandboxUnlockAll || Boolean(this.profile.ownedHouseIds?.includes(houseId));
  }

  public hasFreeFastTravelPerk(): boolean {
    return this.isHouseOwned('house_costa_azzurra');
  }

  public getActiveHouse(): PlayerHouseCatalogItem | null {
    const id = this.profile.activeHouseId;
    if (!id) return null;
    return PLAYER_HOUSES.find((h) => h.id === id) || null;
  }

  public setActiveHouse(houseId: string): boolean {
    if (!this.isHouseOwned(houseId)) return false;
    this.profile.activeHouseId = houseId;
    this.save();
    return true;
  }

  public buyHouse(houseId: string): { ok: boolean; msg: string; house?: PlayerHouseCatalogItem } {
    const house = PLAYER_HOUSES.find((h) => h.id === houseId);
    if (!house) return { ok: false, msg: 'Proprietà non trovata.' };
    if (!this.profile.ownedHouseIds) this.profile.ownedHouseIds = [];
    if (this.profile.ownedHouseIds.includes(houseId)) {
      this.profile.activeHouseId = houseId;
      this.save();
      return { ok: true, msg: `${house.name} impostata come Residenza Attiva!`, house };
    }
    if (!this.profile.sandboxUnlockAll && this.profile.credits < house.priceCR) {
      return { ok: false, msg: `Servono ${house.priceCR.toLocaleString('it-IT')} CR per ${house.name}.` };
    }
    if (!this.profile.sandboxUnlockAll) this.profile.credits -= house.priceCR;
    this.profile.ownedHouseIds.push(houseId);
    this.profile.activeHouseId = houseId;

    if (house.perkType === 'free_fast_travel') this.profile.wheelspins += 1;
    else if (house.perkType === 'alpine_xp_sws') this.profile.superWheelspins += 1;
    else if (house.perkType === 'downtown_sws2') this.profile.superWheelspins += 2;
    else if (house.perkType === 'canyon_offroad_cr') this.profile.wheelspins += 1;

    this.checkPlaylistProgress();
    this.save();
    return { ok: true, msg: `${house.name} acquistata! Perk attivo: ${house.perkTitle}`, house };
  }

  public getFastTravelCost(): number {
    if (this.hasFreeFastTravelPerk()) return 0;
    const totalBoards = 40;
    const smashed = this.profile.smashedBoardIds.length;
    const ratio = Math.max(0, 1 - smashed / totalBoards);
    return Math.round(ratio * 10000 / 200) * 200;
  }
}

export class SkillChainTracker {
  public state: SkillChainState = {
    active: false,
    baseScore: 0,
    multiplier: 1.0,
    maxMultiplier: 5.0,
    timer: 0,
    maxTimer: 4.5,
    lastSkillLabel: '',
    lastSkillPoints: 0,
    skillSongActive: false,
    secondLifeAvailable: false,
    recentSkills: [],
    bankedToastText: '',
    bankedToastTimer: 0
  };

  private driftCooldown = 0;
  private speedCooldown = 0;
  private cleanCooldown = 0;
  private driftAccum = 0;

  public configureForCar(career: CareerManager, carId: string, skillSongActive = false): void {
    const up = career.getUpgrades(carId);
    const hasMult6 = up.masteryNodes.includes('m_mult');
    this.state.skillSongActive = skillSongActive;
    this.state.maxMultiplier = skillSongActive ? 10.0 : hasMult6 ? 6.0 : 5.0;
    this.state.secondLifeAvailable = up.masteryNodes.includes('m_life');
  }

  public addSkill(label: string, pts: number, carId?: string, career?: CareerManager): void {
    let effPts = pts;
    if (career && carId && label.includes('DRIFT')) {
      const up = career.getUpgrades(carId);
      if (up.masteryNodes.includes('m_drift1')) effPts = Math.round(effPts * 1.25);
    }
    if (!this.state.active) {
      this.state.active = true;
      this.state.baseScore = 0;
      this.state.multiplier = 1.0;
      this.state.recentSkills = [];
    }
    this.state.baseScore += effPts;
    this.state.multiplier = Math.min(
      this.state.maxMultiplier,
      Number((1.0 + Math.floor(this.state.baseScore / 3200) * 0.5).toFixed(1))
    );
    this.state.timer = this.state.maxTimer;
    this.state.lastSkillLabel = label;
    this.state.lastSkillPoints = effPts;
    this.state.recentSkills.unshift({ label, pts: effPts, time: performance.now() });
    if (this.state.recentSkills.length > 3) this.state.recentSkills.pop();
  }

  public breakChain(): boolean {
    if (!this.state.active) return false;
    if (this.state.secondLifeAvailable) {
      this.state.secondLifeAvailable = false;
      this.state.bankedToastText = 'SECONDA VITA! CATENA SALVATA';
      this.state.bankedToastTimer = 2.0;
      return false;
    }
    this.state.active = false;
    this.state.baseScore = 0;
    this.state.multiplier = 1.0;
    this.state.timer = 0;
    this.state.bankedToastText = 'CATENA INTERROTTA';
    this.state.bankedToastTimer = 2.2;
    return true;
  }

  public update(
    dt: number,
    speedKmh: number,
    driftAngleDeg: number,
    isDrifting: boolean,
    airborne: boolean,
    wallImpact: number,
    career: CareerManager,
    carId: string
  ): { bankedTotal: number; skillPointsEarned: number } {
    let bankedTotal = 0;
    let skillPointsEarned = 0;

    if (this.state.bankedToastTimer > 0) {
      this.state.bankedToastTimer = Math.max(0, this.state.bankedToastTimer - dt);
    }

    if (wallImpact > 0.52) {
      this.breakChain();
      return { bankedTotal: 0, skillPointsEarned: 0 };
    }

    this.driftCooldown = Math.max(0, this.driftCooldown - dt);
    this.speedCooldown = Math.max(0, this.speedCooldown - dt);
    this.cleanCooldown = Math.max(0, this.cleanCooldown - dt);

    if (isDrifting && speedKmh > 42 && !airborne) {
      this.driftAccum += (driftAngleDeg * speedKmh * dt) * 0.45;
      if (this.driftCooldown <= 0 && this.driftAccum > 420) {
        const pts = Math.min(2500, Math.round(this.driftAccum));
        const lbl = pts >= 1800 ? 'ULTIMATE DRIFT' : pts >= 1000 ? 'GREAT DRIFT' : 'DRIFT';
        this.addSkill(lbl, pts, carId, career);
        career.profile.stats.totalDriftScore += pts;
        this.driftAccum = 0;
        this.driftCooldown = 1.1;
      }
    } else {
      this.driftAccum = Math.max(0, this.driftAccum - dt * 600);
    }

    if (speedKmh > 240 && this.speedCooldown <= 0 && !airborne) {
      const lbl = speedKmh > 330 ? 'ULTIMATE SPEED' : speedKmh > 280 ? 'GREAT SPEED' : 'SPEED';
      this.addSkill(lbl, speedKmh > 330 ? 1500 : speedKmh > 280 ? 900 : 500, carId, career);
      this.speedCooldown = 2.6;
    }

    if (speedKmh > 130 && !isDrifting && this.cleanCooldown <= 0 && wallImpact < 0.05) {
      this.addSkill('CLEAN RACING', 400, carId, career);
      this.cleanCooldown = 6.0;
    }

    if (this.state.active) {
      this.state.timer -= dt;
      if (this.state.timer <= 0) {
        bankedTotal = Math.round(this.state.baseScore * this.state.multiplier);
        skillPointsEarned = Math.min(10, Math.max(bankedTotal >= 8000 ? 1 : 0, Math.floor(bankedTotal / 25000)));
        if (bankedTotal > career.profile.stats.highestSkillChain) {
          career.profile.stats.highestSkillChain = bankedTotal;
        }
        career.profile.skillPoints += skillPointsEarned;
        career.addCreditsAndXP(Math.round(bankedTotal * 0.08), Math.round(bankedTotal * 0.05), carId);
        this.state.active = false;
        this.state.baseScore = 0;
        this.state.multiplier = 1.0;
        this.state.bankedToastText = `+${bankedTotal.toLocaleString('it-IT')} SKILL${skillPointsEarned > 0 ? ` (+${skillPointsEarned} SP)` : ''}`;
        this.state.bankedToastTimer = 2.8;
      }
    }

    return { bankedTotal, skillPointsEarned };
  }
}
