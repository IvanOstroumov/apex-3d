/**
 * APEX HORIZON 2.0 — Animated Fortune Wheelspin (1 Reel) & Super Wheelspin (3 Reels) UI
 * Features smooth physics deceleration, synchronized tick audio, 5-tier FH4 rarity cards,
 * canvas confetti celebration, and duplicate Keep vs Sell (+50% CR) actions.
 */
import type { RarityTier, WheelspinReward } from '../core/types';
import { CareerManager } from '../core/progression';
import type { SoundEngine } from '../audio/soundEngine';

const RARITY_STYLES: Record<RarityTier, { label: string; bg: string; border: string; text: string }> = {
  common: { label: 'COMUNE', bg: 'linear-gradient(135deg,#2a3140,#1c212c)', border: '#64748b', text: '#cbd5e1' },
  rare: { label: 'RARO', bg: 'linear-gradient(135deg,#0f3c68,#0a2240)', border: '#38bdf8', text: '#7dd3fc' },
  epic: { label: 'EPICO', bg: 'linear-gradient(135deg,#4c1d95,#271052)', border: '#c084fc', text: '#e9d5ff' },
  legendary: { label: 'LEGGENDARIO', bg: 'linear-gradient(135deg,#854d0e,#422006)', border: '#fbbf24', text: '#fde68a' },
  forza_edition: { label: 'HORIZON EDITION', bg: 'linear-gradient(135deg,#9d174d,#4c0519)', border: '#ff1464', text: '#fbcfe8' }
};

const DECOY_ITEMS: Array<{ title: string; subtitle: string; rarity: RarityTier; icon: string }> = [
  { title: '15.000 CR', subtitle: 'CREDITI', rarity: 'common', icon: 'CR' },
  { title: '45.000 CR', subtitle: 'CREDITI', rarity: 'rare', icon: 'CR' },
  { title: '125.000 CR', subtitle: 'JACKPOT CR', rarity: 'epic', icon: 'CR' },
  { title: '350.000 CR', subtitle: 'MEGA JACKPOT', rarity: 'legendary', icon: 'CR' },
  { title: 'FERRARI F40', subtitle: 'AUTO LEGGENDARIA', rarity: 'legendary', icon: 'CAR' },
  { title: 'SKYLINE GT-R R34', subtitle: 'AUTO EPICA', rarity: 'epic', icon: 'CAR' },
  { title: 'KOENIGSEGG JESKO', subtitle: 'HYPERCAR', rarity: 'legendary', icon: 'CAR' },
  { title: 'GT3 RS HORIZON ED.', subtitle: 'EDIZIONE SPECIALE', rarity: 'forza_edition', icon: 'FE' },
  { title: 'VERNICE CAMALEONTE', subtitle: 'ESTETICA', rarity: 'epic', icon: 'PNT' },
  { title: 'CLACSON FESTIVAL', subtitle: 'CLACSON', rarity: 'rare', icon: 'HRN' },
  { title: '25.000 CR', subtitle: 'CREDITI', rarity: 'common', icon: 'CR' },
  { title: '80.000 CR', subtitle: 'CREDITI', rarity: 'rare', icon: 'CR' }
];

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  color: string;
  w: number;
  h: number;
  life: number;
}

export class WheelspinOverlayUI {
  private root: HTMLElement;
  private isSpinning = false;
  private currentMode: 'single' | 'super' = 'single';
  private pendingRewards: WheelspinReward[] = [];
  private confettiCanvas: HTMLCanvasElement;
  private confettiCtx: CanvasRenderingContext2D;
  private confetti: ConfettiPiece[] = [];
  private animRaf = 0;

  constructor(
    private readonly career: CareerManager,
    private readonly sound: SoundEngine,
    private readonly onChanged: () => void
  ) {
    this.root = document.createElement('div');
    this.root.id = 'fh4-wheelspin-modal';
    this.root.className = 'fh4-modal hidden';
    this.root.innerHTML = `
      <canvas class="ws-confetti-canvas"></canvas>
      <div class="ws-dialog">
        <div class="ws-header">
          <div>
            <div class="ws-eyebrow">HORIZON FESTIVAL FORTUNE</div>
            <h2 class="ws-title" id="ws-modal-title">HORIZON WHEELSPIN</h2>
          </div>
          <div class="ws-header-counts">
            <span class="ws-pill" id="ws-count-single">WHEELSPIN: 0</span>
            <span class="ws-pill ws-pill-gold" id="ws-count-super">SUPER: 0</span>
            <button class="fh4-btn-ghost" id="ws-close-btn">CHIUDI</button>
          </div>
        </div>
        <div class="ws-reels-wrap" id="ws-reels-wrap"></div>
        <div class="ws-result-banner hidden" id="ws-result-banner"></div>
        <div class="ws-actions">
          <button class="fh4-btn-primary" id="ws-spin-single-btn">GIRA WHEELSPIN</button>
          <button class="fh4-btn-gold" id="ws-spin-super-btn">GIRA SUPER WHEELSPIN (3X)</button>
          <button class="fh4-btn-secondary" id="ws-buy-spin-btn">COMPRA WHEELSPIN (40.000 CR)</button>
        </div>
      </div>
    `;
    document.body.appendChild(this.root);

    this.confettiCanvas = this.root.querySelector('.ws-confetti-canvas') as HTMLCanvasElement;
    this.confettiCtx = this.confettiCanvas.getContext('2d')!;

    this.root.querySelector('#ws-close-btn')?.addEventListener('click', () => this.close());
    this.root.querySelector('#ws-spin-single-btn')?.addEventListener('click', () => this.triggerSpin('single'));
    this.root.querySelector('#ws-spin-super-btn')?.addEventListener('click', () => this.triggerSpin('super'));
    this.root.querySelector('#ws-buy-spin-btn')?.addEventListener('click', () => {
      if (this.isSpinning) return;
      if (this.career.profile.credits >= 40000) {
        this.career.profile.credits -= 40000;
        this.career.profile.wheelspins++;
        this.career.save();
        this.sound.playWheelspinTick(1.3);
        this.refreshCounts();
        this.onChanged();
      }
    });
  }

  public open(mode: 'single' | 'super' = 'single'): void {
    this.currentMode = mode;
    this.root.classList.remove('hidden');
    this._resizeConfetti();
    this.refreshCounts();
    this._renderIdleReels(mode === 'super' ? 3 : 1);
    const banner = this.root.querySelector('#ws-result-banner') as HTMLElement;
    banner.classList.add('hidden');
  }

  public close(): void {
    if (this.isSpinning) return;
    this.root.classList.add('hidden');
    if (this.animRaf) cancelAnimationFrame(this.animRaf);
  }

  public refreshCounts(): void {
    const p = this.career.profile;
    const sEl = this.root.querySelector('#ws-count-single');
    const supEl = this.root.querySelector('#ws-count-super');
    const titleEl = this.root.querySelector('#ws-modal-title');
    if (sEl) sEl.textContent = `WHEELSPIN: ${p.wheelspins}`;
    if (supEl) supEl.textContent = `SUPER WHEELSPIN: ${p.superWheelspins}`;
    if (titleEl) titleEl.textContent = this.currentMode === 'super' ? 'HORIZON SUPER WHEELSPIN' : 'HORIZON WHEELSPIN';

    const btnSingle = this.root.querySelector('#ws-spin-single-btn') as HTMLButtonElement | null;
    const btnSuper = this.root.querySelector('#ws-spin-super-btn') as HTMLButtonElement | null;
    const btnBuy = this.root.querySelector('#ws-buy-spin-btn') as HTMLButtonElement | null;
    if (btnSingle) btnSingle.disabled = this.isSpinning || p.wheelspins <= 0;
    if (btnSuper) btnSuper.disabled = this.isSpinning || p.superWheelspins <= 0;
    if (btnBuy) btnBuy.disabled = this.isSpinning || p.credits < 40000;
  }

  private _renderIdleReels(count: number): void {
    const wrap = this.root.querySelector('#ws-reels-wrap') as HTMLElement;
    wrap.innerHTML = '';
    for (let r = 0; r < count; r++) {
      const col = document.createElement('div');
      col.className = 'ws-reel-col';
      col.innerHTML = `
        <div class="ws-reel-pointer"></div>
        <div class="ws-reel-window">
          <div class="ws-reel-strip" id="ws-strip-${r}">
            ${this._tileHtml(DECOY_ITEMS[(r * 3) % DECOY_ITEMS.length])}
            ${this._tileHtml(DECOY_ITEMS[(r * 3 + 4) % DECOY_ITEMS.length])}
            ${this._tileHtml(DECOY_ITEMS[(r * 3 + 7) % DECOY_ITEMS.length])}
          </div>
        </div>
      `;
      wrap.appendChild(col);
    }
  }

  private _tileHtml(item: { title: string; subtitle: string; rarity: RarityTier; icon: string }): string {
    const st = RARITY_STYLES[item.rarity];
    return `
      <div class="ws-tile" style="background:${st.bg};border-color:${st.border}">
        <div class="ws-tile-badge" style="color:${st.text}">${st.label}</div>
        <div class="ws-tile-icon">${item.icon}</div>
        <div class="ws-tile-title">${item.title}</div>
        <div class="ws-tile-sub">${item.subtitle}</div>
      </div>
    `;
  }

  public triggerSpin(mode: 'single' | 'super'): void {
    if (this.isSpinning) return;
    this.currentMode = mode;
    if (mode === 'super') {
      if (this.career.profile.superWheelspins <= 0) return;
      this.career.profile.superWheelspins--;
    } else {
      if (this.career.profile.wheelspins <= 0) return;
      this.career.profile.wheelspins--;
    }
    this.career.profile.stats.wheelspinsUsed++;
    const count = mode === 'super' ? 3 : 1;
    const rewards: WheelspinReward[] = [];
    for (let i = 0; i < count; i++) {
      rewards.push(this.career.rollWheelspinReward(mode === 'super'));
    }
    this.career.save();

    this.isSpinning = true;
    this.pendingRewards = rewards;
    this.refreshCounts();

    const banner = this.root.querySelector('#ws-result-banner') as HTMLElement;
    banner.classList.add('hidden');
    banner.innerHTML = '';

    const wrap = this.root.querySelector('#ws-reels-wrap') as HTMLElement;
    wrap.innerHTML = '';

    const TILE_H = 116;
    const TARGET_INDEX = 26;
    const strips: Array<{ el: HTMLElement; durMs: number; lastTickIdx: number; targetY: number }> = [];

    rewards.forEach((rw, rIdx) => {
      const col = document.createElement('div');
      col.className = 'ws-reel-col';
      const win = document.createElement('div');
      win.className = 'ws-reel-window';
      const strip = document.createElement('div');
      strip.className = 'ws-reel-strip';

      let html = '';
      for (let i = 0; i < TARGET_INDEX + 4; i++) {
        if (i === TARGET_INDEX) {
          const icon = rw.type === 'car' ? 'CAR' : rw.type === 'credits' ? 'CR' : rw.type === 'paint' ? 'PNT' : rw.type === 'forzathon' ? 'FP' : 'HRN';
          const sub = rw.type === 'car' ? 'VEICOLO' : rw.type === 'credits' ? 'CREDITI' : rw.type.toUpperCase();
          html += this._tileHtml({ title: rw.label, subtitle: sub, rarity: rw.rarity, icon });
        } else {
          const d = DECOY_ITEMS[(i * 7 + rIdx * 5) % DECOY_ITEMS.length];
          html += this._tileHtml(d);
        }
      }
      strip.innerHTML = html;
      win.appendChild(strip);
      col.innerHTML = `<div class="ws-reel-pointer"></div>`;
      col.appendChild(win);
      wrap.appendChild(col);

      const targetY = (TARGET_INDEX - 1) * TILE_H;
      strips.push({
        el: strip,
        durMs: 2400 + rIdx * 550,
        lastTickIdx: 0,
        targetY
      });
    });

    const startTime = performance.now();
    const totalDur = strips[strips.length - 1].durMs;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      let anyMoving = false;
      for (let i = 0; i < strips.length; i++) {
        const s = strips[i];
        const t = Math.min(1, elapsed / s.durMs);
        if (t < 1) anyMoving = true;
        const eased = 1 - Math.pow(1 - t, 4);
        const curY = eased * s.targetY;
        s.el.style.transform = `translate3d(0, ${-curY.toFixed(1)}px, 0)`;
        const tileIdx = Math.floor(curY / TILE_H);
        if (tileIdx !== s.lastTickIdx) {
          s.lastTickIdx = tileIdx;
          this.sound.playWheelspinTick(0.85 + t * 0.45);
        }
      }

      if (anyMoving && elapsed < totalDur + 80) {
        this.animRaf = requestAnimationFrame(tick);
      } else {
        this._finishSpin(rewards);
      }
    };

    this.animRaf = requestAnimationFrame(tick);
  }

  private _finishSpin(rewards: WheelspinReward[]): void {
    this.isSpinning = false;
    const hasHighRarity = rewards.some((r) => r.rarity === 'legendary' || r.rarity === 'forza_edition' || r.rarity === 'epic');
    this.sound.playFanfare(hasHighRarity);
    this._spawnConfetti(hasHighRarity ? 120 : 65);

    const msgs = rewards.map((rw) => this.career.claimWheelspinReward(rw, true));

    const banner = this.root.querySelector('#ws-result-banner') as HTMLElement;
    banner.classList.remove('hidden');
    banner.innerHTML = `
      <div class="ws-result-summary">
        <span class="ws-result-label">PREMI OTTENUTI:</span>
        <strong>${rewards.map((r) => r.label).join('  ·  ')}</strong>
      </div>
      <div class="ws-dupe-row">${msgs.join(' · ')}</div>
    `;

    this.refreshCounts();
    this.onChanged();
  }

  private _resizeConfetti(): void {
    this.confettiCanvas.width = window.innerWidth;
    this.confettiCanvas.height = window.innerHeight;
  }

  private _spawnConfetti(count: number): void {
    this._resizeConfetti();
    const colors = ['#ff1464', '#ffb703', '#00d4ff', '#ffffff', '#a855f7', '#22c55e'];
    for (let i = 0; i < count; i++) {
      this.confetti.push({
        x: window.innerWidth * (0.2 + Math.random() * 0.6),
        y: window.innerHeight * 0.35 + (Math.random() - 0.5) * 120,
        vx: (Math.random() - 0.5) * 520,
        vy: -200 - Math.random() * 420,
        rot: Math.random() * 6.28,
        vrot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        w: 6 + Math.random() * 7,
        h: 4 + Math.random() * 5,
        life: 1.6 + Math.random() * 1.2
      });
    }
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const ctx = this.confettiCtx;
      ctx.clearRect(0, 0, this.confettiCanvas.width, this.confettiCanvas.height);
      let alive = 0;
      for (const p of this.confetti) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) continue;
        alive++;
        p.vy += 680 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h);
        ctx.restore();
      }
      if (alive > 0 && !this.root.classList.contains('hidden')) {
        this.animRaf = requestAnimationFrame(step);
      } else {
        this.confetti = [];
        ctx.clearRect(0, 0, this.confettiCanvas.width, this.confettiCanvas.height);
      }
    };
    this.animRaf = requestAnimationFrame(step);
  }
}
