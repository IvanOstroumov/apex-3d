/**
 * APEX HORIZON 2.0 — Bespoke Minimalist Monotone UI SVGs & Illustrated Wheelspin Art
 * Clean geometric stroke SVGs for FH4F navigation, Home tiles, Settings & HUD,
 * plus rich illustrated artwork for Wheelspin drops (Car 3D Previews, Bankroll/Coins,
 * Graffiti Spray Can with live paint color, Twin Airhorn, Horizon Crown).
 */
import type { SeasonType, WheelspinReward } from '../core/types';

export interface WheelspinVisualItem {
  type: WheelspinReward['type'];
  label: string;
  carId?: string;
  amount?: number;
  itemValue?: string;
  accentColor?: string;
}

type IconKey =
  | 'play'
  | 'online'
  | 'wheelspin'
  | 'events'
  | 'garage'
  | 'upgrade'
  | 'festival'
  | 'settings'
  | 'map'
  | 'camera'
  | 'graphics'
  | 'difficulty'
  | 'audio'
  | 'controls'
  | 'hud'
  | 'spring'
  | 'summer'
  | 'autumn'
  | 'winter'
  | 'flag'
  | 'drift'
  | 'drag'
  | 'mountain'
  | 'trophy'
  | 'chevron'
  | 'wiki'
  | 'profile'
  | 'telemetry'
  | 'rev'
  | 'lock'
  | 'satellite'
  | 'layers';

const ICON_PATHS: Record<IconKey, string> = {
  play: `<polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/>`,
  online: `<circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a13.5 13.5 0 0 1 0 18M12 3a13.5 13.5 0 0 0 0 18"/>`,
  wheelspin: `<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v6.5M12 14.5V21M3 12h6.5M14.5 12H21M5.6 5.6l4.6 4.6M13.8 13.8l4.6 4.6M18.4 5.6l-4.6 4.6M10.2 13.8l-4.6 4.6"/>`,
  events: `<path d="M4 21V4"/><path d="M4 5h14l-2.2 4.5L18 14H4"/><path d="M9 5v9M13.5 5v9M4 9.5h12"/>`,
  garage: `<path d="M3 14.5l1.6-4.2A2 2 0 0 1 6.5 9h11a2 2 0 0 1 1.9 1.3l1.6 4.2"/><path d="M2.5 14.5h19v3.2a1 1 0 0 1-1 1h-1.8a1 1 0 0 1-1-1v-.7H6.3v.7a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1v-3.2Z"/><circle cx="6.8" cy="15.3" r="1.1" fill="currentColor" stroke="none"/><circle cx="17.2" cy="15.3" r="1.1" fill="currentColor" stroke="none"/>`,
  upgrade: `<path d="M14.7 6.3a4.5 4.5 0 0 0-5.9 5.9L4 17l3 3 4.8-4.8a4.5 4.5 0 0 0 5.9-5.9l-2.6 2.6-2.2-2.2 1.8-3.4Z"/>`,
  festival: `<polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/>`,
  settings: `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.08a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>`,
  map: `<polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/>`,
  camera: `<path d="M4 8h3l1.5-2h7L17 8h3a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 20H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 8Z"/><circle cx="12" cy="14" r="3.5"/>`,
  graphics: `<rect x="2.5" y="4" width="19" height="12.5" rx="1.8"/><path d="M8 20h8M12 16.5V20"/>`,
  difficulty: `<path d="M12 3l8 4v5c0 4.8-3.4 8.2-8 9.5C7.4 20.2 4 16.8 4 12V7l8-4Z"/><path d="M9.5 12.2l1.8 1.8 3.6-4"/>`,
  audio: `<polygon points="11 5 6 9 2.5 9 2.5 15 6 15 11 19 11 5"/><path d="M15.2 8.8a5 5 0 0 1 0 6.4M18 6a9 9 0 0 1 0 12"/>`,
  controls: `<rect x="2.5" y="7" width="19" height="10" rx="4.5"/><path d="M7.5 10v4M5.5 12h4"/><circle cx="15.5" cy="11" r=".9" fill="currentColor" stroke="none"/><circle cx="17.8" cy="13" r=".9" fill="currentColor" stroke="none"/>`,
  hud: `<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 13l4-4"/><circle cx="12" cy="14" r="1.4" fill="currentColor" stroke="none"/>`,
  spring: `<path d="M12 21V11"/><path d="M12 11C12 6.5 8 4 4 4c0 4 2.5 7 8 7Z"/><path d="M12 13c0-4 3.5-7 8-7 0 4-2.5 7-8 7Z"/>`,
  summer: `<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>`,
  autumn: `<path d="M12 21v-7"/><path d="M12 3l2.2 4.6 4.8-1-2.1 4.2 3.6 2.7-4.8 1.4-3.7 3.1-3.7-3.1-4.8-1.4 3.6-2.7-2.1-4.2 4.8 1L12 3Z"/>`,
  winter: `<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2L3.8 16.8"/><path d="M9.5 4.5L12 6.5l2.5-2M9.5 19.5L12 17.5l2.5 2"/>`,
  flag: `<path d="M5 21V4h13l-2.5 4.5L18 13H5"/>`,
  drift: `<path d="M4 18c4 0 5-5 8-5s4-5 8-5"/><path d="M4 14c3 0 4.2-4 7-4"/><path d="M16 5l4 3-3 3"/>`,
  drag: `<path d="M13 3L5 14h6l-1 7 9-11h-6l0-7Z"/>`,
  mountain: `<path d="M3 19l6.5-11 4.2 6.4 2.3-3.2L21 19H3Z"/>`,
  trophy: `<path d="M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M7 6H4a2 2 0 0 0 2 4h1M17 6h3a2 2 0 0 1-2 4h-1"/><path d="M12 14v5M8.5 20h7"/>`,
  chevron: `<polyline points="9 6 15 12 9 18"/>`,
  wiki: `<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16.5H6.5A2.5 2.5 0 0 0 4 22V5.5Z"/><path d="M8 7h8M8 11h8M8 15h5"/>`,
  profile: `<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>`,
  telemetry: `<polyline points="3 16 7 10 11 14 15 7 21 12"/><line x1="3" y1="20" x2="21" y2="20"/>`,
  rev: `<path d="M12 2v4M4.9 4.9l2.8 2.8M2 12h4M19.1 4.9l-2.8 2.8M22 12h-4"/><circle cx="12" cy="14" r="4.5"/><path d="M12 14l2.5-2.5"/>`,
  lock: `<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/>`,
  satellite: `<circle cx="12" cy="12" r="3"/><path d="M4 12h4M16 12h4M12 4v4M12 16v4"/><circle cx="12" cy="12" r="8.5" stroke-dasharray="3 3"/>`,
  layers: `<polygon points="12 3 21 8 12 13 3 8 12 3"/><polyline points="3 13 12 18 21 13"/><polyline points="3 17 12 22 21 17"/>`
};

export interface AvatarPreset {
  id: string;
  label: string;
  svgPath: string;
}

export const AVATAR_COLORS = [
  '#ff1464', '#00d4ff', '#ffb703', '#22c55e',
  '#a855f7', '#f97316', '#3b82f6', '#f8fafc'
];

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'helmet',
    label: 'Casco GP',
    svgPath: `<path d="M12 4a8 8 0 0 0-8 8v3.2c0 1.5 1.2 2.8 2.8 2.8H18a2.5 2.5 0 0 0 2.5-2.5v-1.2A9 9 0 0 0 12 4Z" fill="rgba(255,255,255,0.14)" stroke="currentColor" stroke-width="1.8"/><path d="M11 9.5h8.2c.6 0 1 .5 1 1.1v2.2c0 .7-.5 1.2-1.2 1.2H12.5a2 2 0 0 1-1.9-1.4L10 10.6c-.2-.6.3-1.1 1-1.1Z" fill="currentColor"/>`
  },
  {
    id: 'crown',
    label: 'Corona Apex',
    svgPath: `<path d="M3.5 17.5L5.5 7.5l4.2 4.2L12 5.5l2.3 6.2 4.2-4.2 2 10H3.5Z" fill="rgba(255,255,255,0.16)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><line x1="4" y1="20" x2="20" y2="20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`
  },
  {
    id: 'apex_wing',
    label: 'Ala GT3',
    svgPath: `<path d="M3 9h18l-2 3.5H5L3 9Z" fill="currentColor"/><path d="M8 12.5v5.5M16 12.5v5.5M4 18h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
  },
  {
    id: 'turbo',
    label: 'Turbina',
    svgPath: `<circle cx="12" cy="12" r="7.5" fill="rgba(255,255,255,0.12)" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="2.4" fill="currentColor"/><path d="M12 4.5c2.2 2.2 2.2 4.8 0 7.5M19.5 12c-2.2 2.2-4.8 2.2-7.5 0M12 19.5c-2.2-2.2-2.2-4.8 0-7.5M4.5 12c2.2-2.2 4.8-2.2 7.5 0" stroke="currentColor" stroke-width="1.5"/>`
  },
  {
    id: 'drift_tire',
    label: 'Drift King',
    svgPath: `<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2.8 2.8M14.7 14.7l2.8 2.8" stroke="currentColor" stroke-width="1.5"/>`
  },
  {
    id: 'checkered',
    label: 'Bandiera',
    svgPath: `<path d="M5 4v16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M5 5h14v9H5z" fill="rgba(255,255,255,0.12)" stroke="currentColor" stroke-width="1.6"/><rect x="5" y="5" width="4.5" height="4.5" fill="currentColor"/><rect x="14" y="5" width="5" height="4.5" fill="currentColor"/><rect x="9.5" y="9.5" width="4.5" height="4.5" fill="currentColor"/>`
  },
  {
    id: 'lightning',
    label: 'Saetta',
    svgPath: `<polygon points="13.5 2.5 5.5 13 11.5 13 10.5 21.5 18.5 11 12.5 11 13.5 2.5" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>`
  },
  {
    id: 'wolf',
    label: 'Lupo',
    svgPath: `<polygon points="4 5 8 10 12 8.5 16 10 20 5 18.5 14 12 20 5.5 14 4 5" fill="rgba(255,255,255,0.14)" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="9.2" cy="13" r="1.2" fill="currentColor"/><circle cx="14.8" cy="13" r="1.2" fill="currentColor"/>`
  },
  {
    id: 'dragon',
    label: 'Vipera',
    svgPath: `<path d="M12 3l6 4.5-2 4.5 3.5 4.5L12 21l-7.5-4.5L8 12 6 7.5 12 3Z" fill="rgba(255,255,255,0.14)" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9.5 11.5l2.5 2 2.5-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`
  },
  {
    id: 'star',
    label: 'Leggenda',
    svgPath: `<polygon points="12 3 14.8 8.8 21 9.6 16.5 14 17.6 20.2 12 17.2 6.4 20.2 7.5 14 3 9.6 9.2 8.8 12 3" fill="currentColor" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>`
  }
];

export function renderAvatarSvg(avatarId = 'helmet', accentColor = '#ff1464', size = 30): string {
  const preset = AVATAR_PRESETS.find((a) => a.id === avatarId) ?? AVATAR_PRESETS[0];
  return `
    <span class="fh4-avatar-badge" style="width:${size}px;height:${size}px;--av-col:${accentColor}">
      <svg width="${Math.round(size * 0.68)}" height="${Math.round(size * 0.68)}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${preset.svgPath}</svg>
    </span>
  `;
}

export function uiIcon(key: IconKey, size = 18, extraClass = ''): string {
  const cls = extraClass ? ` class="fh4-svg-icon ${extraClass}"` : ' class="fh4-svg-icon"';
  return `<svg${cls} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[key]}</svg>`;
}

export function seasonIcon(season: SeasonType, size = 14): string {
  return uiIcon(season, size);
}

export function getCarThumbUrl(carId: string): string {
  return `./assets/thumbs/${carId}.webp`;
}

/**
 * Rich, bespoke visual artwork for Fortune Wheelspin & Super Wheelspin prize slots!
 * - Cars: real 3D studio thumbnail preview (+ fallback geometric coupe SVG if offline)
 * - Credits: layered gold bills & Horizon CR coins SVG (scales by jackpot tier!)
 * - Paints: graffiti spray can ("bomboletta spray") tinted live to the exact dropped paint!
 * - Horns: twin chrome airhorn + acoustic pulse rings SVG
 */
export function renderWheelspinPrizeArt(prize: WheelspinVisualItem): string {
  if (prize.type === 'car' && prize.carId) {
    return `
      <div class="ws-art-wrap ws-art-car">
        <img class="ws-car-thumb" src="${getCarThumbUrl(prize.carId)}" alt="${prize.label}" loading="eager"
          onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';" />
        <div class="ws-car-fallback" style="display:none;">
          ${uiIcon('garage', 48)}
        </div>
      </div>
    `;
  }

  if (prize.type === 'credits') {
    const cr = prize.amount ?? 25000;
    const isJackpot = cr >= 200000;
    const isMid = cr >= 75000;
    const mainGradA = isJackpot ? '#ffd166' : isMid ? '#4ade80' : '#38bdf8';
    const mainGradB = isJackpot ? '#f59e0b' : isMid ? '#16a34a' : '#0284c7';
    const strokeCol = isJackpot ? '#fef3c7' : isMid ? '#dcfce7' : '#e0f2fe';
    const uid = `cr_${cr}_${Math.floor(Math.random() * 99999)}`;

    return `
      <div class="ws-art-wrap ws-art-credits">
        <svg viewBox="0 0 140 84" width="122" height="72" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${mainGradA}"/>
              <stop offset="100%" stop-color="${mainGradB}"/>
            </linearGradient>
          </defs>
          <ellipse cx="70" cy="74" rx="46" ry="6" fill="rgba(0,0,0,0.45)"/>
          ${isJackpot ? `<rect x="26" y="14" width="88" height="42" rx="7" fill="${mainGradB}" opacity="0.55" transform="rotate(-5 70 36)"/>` : ''}
          ${isMid || isJackpot ? `<rect x="24" y="19" width="90" height="42" rx="7" fill="${mainGradB}" opacity="0.78" transform="rotate(3 70 41)"/>` : ''}
          <rect x="22" y="23" width="94" height="44" rx="7" fill="url(#${uid})" stroke="${strokeCol}" stroke-width="1.5"/>
          <rect x="28" y="29" width="82" height="32" rx="4" fill="none" stroke="${strokeCol}" stroke-opacity="0.55" stroke-width="1.2" stroke-dasharray="4 3"/>
          <rect x="57" y="23" width="24" height="44" fill="rgba(15,23,42,0.22)"/>
          <circle cx="69" cy="45" r="12.5" fill="rgba(15,23,42,0.28)" stroke="${strokeCol}" stroke-width="1.4"/>
          <text x="69" y="49.5" text-anchor="middle" fill="#fff" font-family="Inter,system-ui,sans-serif" font-weight="900" font-size="11" letter-spacing="0.5">CR</text>
          <g transform="translate(95,48)">
            <ellipse cx="12" cy="17" rx="12" ry="4.5" fill="#b45309"/>
            <ellipse cx="12" cy="13" rx="12" ry="4.5" fill="#f59e0b" stroke="#fef3c7" stroke-width="1"/>
            <ellipse cx="12" cy="9" rx="12" ry="4.5" fill="#fbbf24" stroke="#fef3c7" stroke-width="1"/>
            <text x="12" y="11.2" text-anchor="middle" fill="#78350f" font-family="Inter,sans-serif" font-weight="900" font-size="7">CR</text>
          </g>
          ${isJackpot ? `<path d="M62 11l4 5 4-6 4 6 4-5-2 8H64l-2-8Z" fill="#fde047" stroke="#fef9c3" stroke-width="1"/>` : ''}
        </svg>
      </div>
    `;
  }

  if (prize.type === 'paint') {
    const rawVal = prize.itemValue || 'chameleon:#ff1464';
    const [finishRaw, colorRaw] = rawVal.includes(':') ? rawVal.split(':') : [rawVal, prize.accentColor || '#ff1464'];
    const finish = finishRaw || 'chameleon';
    const colA = colorRaw || prize.accentColor || '#ff1464';
    const colB = finish === 'chameleon' ? '#00e5ff' : finish === 'chrome' ? '#ffffff' : finish === 'carbon' ? '#475569' : '#fbbf24';
    const colC = finish === 'chameleon' ? '#a855f7' : colA;
    const uid = `pnt_${finish}_${Math.floor(Math.random() * 99999)}`;

    return `
      <div class="ws-art-wrap ws-art-paint">
        <svg viewBox="0 0 140 84" width="120" height="72" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}_can" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${colA}"/>
              <stop offset="50%" stop-color="${colC}"/>
              <stop offset="100%" stop-color="${colB}"/>
            </linearGradient>
            <radialGradient id="${uid}_mist" cx="18%" cy="50%" r="82%">
              <stop offset="0%" stop-color="${colA}" stop-opacity="0.92"/>
              <stop offset="55%" stop-color="${colB}" stop-opacity="0.45"/>
              <stop offset="100%" stop-color="${colC}" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <path d="M65 17 L126 4 L132 39 L65 23 Z" fill="url(#${uid}_mist)"/>
          <circle cx="94" cy="17" r="2.2" fill="${colA}" opacity="0.9"/>
          <circle cx="107" cy="24" r="3" fill="${colB}" opacity="0.85"/>
          <circle cx="116" cy="13" r="1.8" fill="#fff" opacity="0.8"/>
          <circle cx="100" cy="29" r="1.6" fill="${colC}" opacity="0.8"/>
          <ellipse cx="52" cy="77" rx="22" ry="4" fill="rgba(0,0,0,0.45)"/>
          <g transform="rotate(-12 52 47)">
            <path d="M36 26 C36 18, 68 18, 68 26 Z" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1"/>
            <rect x="47" y="11" width="10" height="8" rx="1.8" fill="#f8fafc" stroke="#94a3b8" stroke-width="1"/>
            <circle cx="55.5" cy="14.8" r="1.5" fill="#0f172a"/>
            <rect x="35" y="26" width="34" height="48" rx="4" fill="#1e293b" stroke="#e2e8f0" stroke-width="1.3"/>
            <path d="M35 35 h34 v26 h-34 Z" fill="url(#${uid}_can)"/>
            <path d="M40 61 v7 a2.5 2.5 0 0 0 5 0 v-7 M53 61 v10 a2.5 2.5 0 0 0 5 0 v-10" fill="url(#${uid}_can)"/>
            <rect x="39" y="28" width="5" height="42" rx="2" fill="#ffffff" opacity="0.26"/>
            <rect x="35" y="70" width="34" height="4" rx="1.5" fill="#94a3b8"/>
          </g>
        </svg>
      </div>
    `;
  }

  if (prize.type === 'forzathon' || prize.type === 'title') {
    return `
      <div class="ws-art-wrap ws-art-fp">
        <svg viewBox="0 0 120 84" width="104" height="72" aria-hidden="true">
          <ellipse cx="60" cy="74" rx="28" ry="5" fill="rgba(0,0,0,0.42)"/>
          <polygon points="60,8 92,24 92,58 60,74 28,58 28,24" fill="#1e293b" stroke="#fbbf24" stroke-width="2.4"/>
          <polygon points="60,15 86,28 86,54 60,67 34,54 34,28" fill="rgba(251,191,36,0.18)" stroke="#fde68a" stroke-width="1.2"/>
          <polygon points="60,23 64.5,35.5 78,36 67,44 71,57 60,49.5 49,57 53,44 42,36 55.5,35.5" fill="#fbbf24" stroke="#fef9c3" stroke-width="1"/>
        </svg>
      </div>
    `;
  }

  return `
    <div class="ws-art-wrap ws-art-horn">
      <svg viewBox="0 0 140 84" width="120" height="72" aria-hidden="true">
        <ellipse cx="64" cy="74" rx="34" ry="5" fill="rgba(0,0,0,0.42)"/>
        <path d="M98 26 a18 18 0 0 1 0 28" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M107 18 a28 28 0 0 1 0 44" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" opacity="0.68"/>
        <path d="M116 12 a38 38 0 0 1 0 56" fill="none" stroke="#a855f7" stroke-width="1.7" stroke-linecap="round" opacity="0.42"/>
        <path d="M26 49 L64 45 L89 35 L89 61 L64 52 L26 55 Z" fill="#475569" stroke="#cbd5e1" stroke-width="1.3" stroke-linejoin="round"/>
        <path d="M22 35 L62 31 L91 18 L91 50 L62 39 L22 42 Z" fill="#e11d48" stroke="#fecdd3" stroke-width="1.4" stroke-linejoin="round"/>
        <ellipse cx="91" cy="34" rx="4.2" ry="15.5" fill="#0f172a" stroke="#fecdd3" stroke-width="1.4"/>
        <rect x="20" y="32" width="12" height="27" rx="4" fill="#94a3b8" stroke="#f8fafc" stroke-width="1.2"/>
      </svg>
    </div>
  `;
}
