/**
 * APEX HORIZON 2.0 — Forza Photo Mode [F] & Drone Free-Cam
 * - Freeze-frame Photo Mode or live Drone Camera with WASD + Q/E + Mouse Orbit
 * - Real-time FOV (24°–85°), Camera Roll (-25°..+25°), Exposure, Time-of-Day sliders
 * - Clean Hide-UI toggle & 1-click PNG Snapshot Download!
 */
import * as THREE from 'three';
import type { TimeOfDayType } from '../core/types';

export interface PhotoModeCallbacks {
  onTimeOfDayChange?: (tod: TimeOfDayType) => void;
  onExposureChange?: (exp: number) => void;
  onBeforeCapture?: () => void;
  onExit: () => void;
}

export class HorizonPhotoMode {
  public active = false;
  public droneMode = false;

  private root: HTMLElement;
  private camPos = new THREE.Vector3();
  private yaw = 0;
  private pitch = -0.15;
  private fov = 46;
  private rollDeg = 0;
  private exposure = 1.15;
  private uiHidden = false;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private keys = new Set<string>();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly callbacks: PhotoModeCallbacks
  ) {
    this.root = document.createElement('div');
    this.root.id = 'fh4-photo-mode-overlay';
    this.root.className = 'fh4-photo-overlay hidden';
    this.root.innerHTML = `
      <div class="fh4-photo-bar">
        <div class="fh4-photo-title">
          <span class="fh4-photo-tag">HORIZON PHOTO STUDIO</span>
          <strong id="photo-mode-label">MODALITÀ FOTO (PAUSA)</strong>
        </div>
        <div class="fh4-photo-controls">
          <label>FOV <input type="range" id="pm-fov" min="24" max="85" value="46"><span id="pm-fov-v">46°</span></label>
          <label>INCLINAZIONE <input type="range" id="pm-roll" min="-25" max="25" value="0"><span id="pm-roll-v">0°</span></label>
          <label>ESPOSIZIONE <input type="range" id="pm-exp" min="60" max="180" value="115"><span id="pm-exp-v">1.15</span></label>
          <label>ORA
            <select id="pm-tod">
              <option value="day">Giorno</option>
              <option value="sunset">Tramonto</option>
              <option value="dawn">Alba</option>
              <option value="night">Notte</option>
            </select>
          </label>
        </div>
        <div class="fh4-photo-actions">
          <button class="fh4-btn-secondary" id="pm-drone-btn">DRONE LIVE</button>
          <button class="fh4-btn-secondary" id="pm-hide-btn">NASCONDI UI [H]</button>
          <button class="fh4-btn-primary" id="pm-snap-btn">SCATTA PNG</button>
          <button class="fh4-btn-ghost" id="pm-exit-btn">ESCI [F / ESC]</button>
        </div>
      </div>
      <div class="fh4-photo-hint">WASD Muovi Camera · Q/E Altezza · Trascina Mouse per Ruotare</div>
    `;
    document.body.appendChild(this.root);

    this.root.querySelector('#pm-fov')?.addEventListener('input', (e) => {
      this.fov = Number((e.target as HTMLInputElement).value);
      const lbl = this.root.querySelector('#pm-fov-v');
      if (lbl) lbl.textContent = `${this.fov}°`;
    });
    this.root.querySelector('#pm-roll')?.addEventListener('input', (e) => {
      this.rollDeg = Number((e.target as HTMLInputElement).value);
      const lbl = this.root.querySelector('#pm-roll-v');
      if (lbl) lbl.textContent = `${this.rollDeg}°`;
    });
    this.root.querySelector('#pm-exp')?.addEventListener('input', (e) => {
      this.exposure = Number((e.target as HTMLInputElement).value) / 100;
      const lbl = this.root.querySelector('#pm-exp-v');
      if (lbl) lbl.textContent = this.exposure.toFixed(2);
      this.callbacks.onExposureChange?.(this.exposure);
    });
    this.root.querySelector('#pm-tod')?.addEventListener('change', (e) => {
      this.callbacks.onTimeOfDayChange?.((e.target as HTMLSelectElement).value as TimeOfDayType);
    });
    this.root.querySelector('#pm-drone-btn')?.addEventListener('click', () => {
      this.droneMode = !this.droneMode;
      const lbl = this.root.querySelector('#photo-mode-label');
      const btn = this.root.querySelector('#pm-drone-btn');
      if (lbl) lbl.textContent = this.droneMode ? 'MODALITÀ DRONE (LIVE)' : 'MODALITÀ FOTO (PAUSA)';
      if (btn) btn.textContent = this.droneMode ? 'PAUSA FOTO' : 'DRONE LIVE';
    });
    this.root.querySelector('#pm-hide-btn')?.addEventListener('click', () => this.toggleHideUI());
    this.root.querySelector('#pm-snap-btn')?.addEventListener('click', () => this.capturePNG());
    this.root.querySelector('#pm-exit-btn')?.addEventListener('click', () => this.exit());

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      this.keys.add(e.code);
      if (e.code === 'KeyH') this.toggleHideUI();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
    window.addEventListener('mousedown', (e) => {
      if (!this.active) return;
      if ((e.target as HTMLElement)?.closest('.fh4-photo-bar')) return;
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    });
    window.addEventListener('mousemove', (e) => {
      if (!this.active || !this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.yaw -= dx * 0.0045;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * 0.004, -1.25, 1.25);
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
  }

  public enter(camera: THREE.PerspectiveCamera, carPos: THREE.Vector3, carYaw: number, currentTod: TimeOfDayType): void {
    this.active = true;
    this.droneMode = false;
    this.uiHidden = false;
    this.root.classList.remove('hidden', 'ui-hidden');

    const dist = 6.2;
    this.camPos.set(
      carPos.x - Math.sin(carYaw - 0.55) * dist,
      carPos.y + 1.85,
      carPos.z - Math.cos(carYaw - 0.55) * dist
    );
    this.yaw = Math.atan2(carPos.x - this.camPos.x, carPos.z - this.camPos.z);
    this.pitch = -0.14;
    this.fov = 46;
    this.rollDeg = 0;

    const todSel = this.root.querySelector('#pm-tod') as HTMLSelectElement | null;
    if (todSel) todSel.value = currentTod;
    const lbl = this.root.querySelector('#photo-mode-label');
    if (lbl) lbl.textContent = 'MODALITÀ FOTO (PAUSA)';

    this.applyToCamera(camera, 0.016);
  }

  public exit(): void {
    if (!this.active) return;
    this.active = false;
    this.droneMode = false;
    this.keys.clear();
    this.root.classList.add('hidden');
    this.callbacks.onExit();
  }

  public toggleHideUI(): void {
    this.uiHidden = !this.uiHidden;
    this.root.classList.toggle('ui-hidden', this.uiHidden);
  }

  public applyToCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    if (!this.active) return;
    const spd = (this.keys.has('ShiftLeft') ? 28 : 11) * dt;
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const rightX = -Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
      this.camPos.x += fwdX * spd;
      this.camPos.z += fwdZ * spd;
    }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
      this.camPos.x -= fwdX * spd;
      this.camPos.z -= fwdZ * spd;
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      this.camPos.x -= rightX * spd;
      this.camPos.z -= rightZ * spd;
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      this.camPos.x += rightX * spd;
      this.camPos.z += rightZ * spd;
    }
    if (this.keys.has('KeyE') || this.keys.has('Space')) {
      this.camPos.y += spd * 0.75;
    }
    if (this.keys.has('KeyQ') || this.keys.has('ControlLeft')) {
      this.camPos.y = Math.max(0.5, this.camPos.y - spd * 0.75);
    }

    camera.position.copy(this.camPos);
    const lookX = this.camPos.x + Math.sin(this.yaw) * Math.cos(this.pitch) * 10;
    const lookY = this.camPos.y + Math.sin(this.pitch) * 10;
    const lookZ = this.camPos.z + Math.cos(this.yaw) * Math.cos(this.pitch) * 10;
    camera.lookAt(lookX, lookY, lookZ);
    camera.rotateZ(THREE.MathUtils.degToRad(this.rollDeg));

    if (Math.abs(camera.fov - this.fov) > 0.1) {
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }
  }

  public capturePNG(): void {
    try {
      this.callbacks.onBeforeCapture?.();
      const dataUrl = this.renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `apex-horizon-2.0-photo-${Date.now()}.png`;
      a.click();
    } catch {
      // Ignore WebGL restrictions if any
    }
  }
}
