/**
 * APEX GP 3D — Warm, Balanced Multi-Harmonic V6 Turbo-Hybrid Web Audio Engine
 * - Comfortable default master gain (0.15) with live Master Volume slider support
 * - Warm V6 exhaust resonator (triangle fundamental + filtered harmonic + sub-bass + pink-noise exhaust breath)
 * - 3D Stereo Spatial Rival Audio with smooth Doppler shift
 * - Debounced deep carbon-chassis impact thud & soft rubber scrub
 */
import type { CarState } from '../core/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private duckGain!: GainNode;
  private engineGain!: GainNode;
  private engineFilter!: BiquadFilterNode;
  private tunnelDelay!: DelayNode;
  private tunnelDelay2!: DelayNode;
  private tunnelWet!: GainNode;
  private policeOsc!: OscillatorNode;
  private policeGain!: GainNode;
  private lastSmashTime = 0;
  private oscMain!: OscillatorNode;
  private oscHarm!: OscillatorNode;
  private oscSub!: OscillatorNode;
  private oscTurbo!: OscillatorNode;
  private turboGain!: GainNode;

  // 3D Spatial Rival Car Synth + Stereo Panner (Doppler)
  private rivalOsc!: OscillatorNode;
  private rivalFilter!: BiquadFilterNode;
  private rivalGain!: GainNode;
  private rivalPan!: StereoPannerNode;

  private screechFilter!: BiquadFilterNode;
  private screechGain!: GainNode;
  private rumbleGain!: GainNode;
  private windFilter!: BiquadFilterNode;
  private windGain!: GainNode;
  private noiseBuffer!: AudioBuffer;

  public muted = false;
  public initialized = false;
  private userVolumePct = 75;
  private lastImpactTime = 0;

  init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this._calcMasterGain();
    this.masterGain.connect(this.ctx.destination);

    // Radio ducking bus
    this.duckGain = this.ctx.createGain();
    this.duckGain.gain.value = 1.0;
    this.duckGain.connect(this.masterGain);

    // 1. Warm Player Exhaust Synth + Dual-Tap Stereo Concrete Tunnel Reverb!
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 480;
    this.engineFilter.Q.value = 1.25;

    const shaper = this.ctx.createWaveShaper();
    shaper.curve = this._makeWarmSaturationCurve(6);
    shaper.oversample = '2x';

    // Dual-tap concrete tunnel echo + resonant feedback tail
    this.tunnelDelay = this.ctx.createDelay(0.35);
    this.tunnelDelay.delayTime.value = 0.058;
    this.tunnelDelay2 = this.ctx.createDelay(0.35);
    this.tunnelDelay2.delayTime.value = 0.096;
    const tunnelWallFilter = this.ctx.createBiquadFilter();
    tunnelWallFilter.type = 'bandpass';
    tunnelWallFilter.frequency.value = 780;
    tunnelWallFilter.Q.value = 0.85;
    const tunnelFb = this.ctx.createGain();
    tunnelFb.gain.value = 0.42;
    this.tunnelWet = this.ctx.createGain();
    this.tunnelWet.gain.value = 0;

    this.oscMain = this.ctx.createOscillator();
    this.oscMain.type = 'triangle';
    this.oscMain.frequency.value = 95;

    this.oscHarm = this.ctx.createOscillator();
    this.oscHarm.type = 'sawtooth';
    this.oscHarm.frequency.value = 190;

    this.oscSub = this.ctx.createOscillator();
    this.oscSub.type = 'sine';
    this.oscSub.frequency.value = 47.5;

    this.oscTurbo = this.ctx.createOscillator();
    this.oscTurbo.type = 'triangle';
    this.oscTurbo.frequency.value = 620;

    const gMain = this.ctx.createGain(); gMain.gain.value = 0.46;
    const gHarm = this.ctx.createGain(); gHarm.gain.value = 0.14;
    const gSub = this.ctx.createGain(); gSub.gain.value = 0.42;
    this.turboGain = this.ctx.createGain(); this.turboGain.gain.value = 0;

    this.oscMain.connect(gMain).connect(shaper);
    this.oscHarm.connect(gHarm).connect(shaper);
    this.oscSub.connect(gSub).connect(shaper);
    shaper.connect(this.engineFilter).connect(this.engineGain);
    this.engineGain.connect(this.duckGain);

    // Connect rich dual-tap feedback tunnel echo bus!
    this.engineGain.connect(this.tunnelDelay);
    this.tunnelDelay.connect(tunnelWallFilter);
    tunnelWallFilter.connect(this.tunnelDelay2);
    this.tunnelDelay2.connect(tunnelFb).connect(this.tunnelDelay);
    tunnelWallFilter.connect(this.tunnelWet);
    this.tunnelDelay2.connect(this.tunnelWet);
    this.tunnelWet.connect(this.duckGain);

    const turboFilter = this.ctx.createBiquadFilter();
    turboFilter.type = 'bandpass';
    turboFilter.frequency.value = 820;
    turboFilter.Q.value = 1.5;
    this.oscTurbo.connect(turboFilter).connect(this.turboGain).connect(this.duckGain);

    // Dedicated Spatial Police Interceptor Pursuit Siren
    this.policeOsc = this.ctx.createOscillator();
    this.policeOsc.type = 'triangle';
    this.policeOsc.frequency.value = 720;
    const policeFlt = this.ctx.createBiquadFilter();
    policeFlt.type = 'bandpass';
    policeFlt.frequency.value = 920;
    policeFlt.Q.value = 1.8;
    this.policeGain = this.ctx.createGain();
    this.policeGain.gain.value = 0;
    this.policeOsc.connect(policeFlt).connect(this.policeGain).connect(this.duckGain);
    this.policeOsc.start();

    this.oscMain.start();
    this.oscHarm.start();
    this.oscSub.start();
    this.oscTurbo.start();

    // 2. 3D Spatial Rival Engine + Doppler Stereo Panner
    this.rivalOsc = this.ctx.createOscillator();
    this.rivalOsc.type = 'triangle';
    this.rivalOsc.frequency.value = 140;
    this.rivalFilter = this.ctx.createBiquadFilter();
    this.rivalFilter.type = 'lowpass';
    this.rivalFilter.frequency.value = 480;
    this.rivalFilter.Q.value = 1.1;
    this.rivalGain = this.ctx.createGain();
    this.rivalGain.gain.value = 0;
    this.rivalPan = this.ctx.createStereoPanner();
    this.rivalOsc.connect(this.rivalFilter).connect(this.rivalGain).connect(this.rivalPan).connect(this.duckGain);
    this.rivalOsc.start();

    // 3. Pink-tinted noise channels (Soft tire rubber scrub, Curb/Grass rumble, Aero wind)
    this.noiseBuffer = this._createPinkNoiseBuffer(2.0);

    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;
    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.value = 640;
    this.screechFilter.Q.value = 2.1;
    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.value = 0;
    screechSrc.connect(this.screechFilter).connect(this.screechGain).connect(this.duckGain);
    screechSrc.start();

    const rumbleSrc = this.ctx.createBufferSource();
    rumbleSrc.buffer = this.noiseBuffer;
    rumbleSrc.loop = true;
    const rumbleFilter = this.ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.value = 165;
    this.rumbleGain = this.ctx.createGain();
    this.rumbleGain.gain.value = 0;
    rumbleSrc.connect(rumbleFilter).connect(this.rumbleGain).connect(this.duckGain);
    rumbleSrc.start();

    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 380;
    this.windFilter.Q.value = 0.9;
    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter).connect(this.windGain).connect(this.duckGain);
    windSrc.start();

    this.initialized = true;
  }

  private _calcMasterGain(): number {
    return 0.16 * Math.max(0, Math.min(1.5, this.userVolumePct / 85));
  }

  public setMasterVolume(pct: number): void {
    this.userVolumePct = pct;
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this._calcMasterGain(), this.ctx.currentTime, 0.04);
    }
  }

  private _makeWarmSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
    const n = 256;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = Math.tanh(x * (1 + amount * 0.15));
    }
    return curve;
  }

  private _createPinkNoiseBuffer(seconds: number): AudioBuffer {
    const sr = this.ctx!.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = this.ctx!.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.0990460;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    }
    return buf;
  }

  setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : this._calcMasterGain(), this.ctx.currentTime, 0.04);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  stopEngine(): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, now, 0.08);
    this.turboGain.gain.setTargetAtTime(0, now, 0.08);
    this.rivalGain.gain.setTargetAtTime(0, now, 0.06);
    this.screechGain.gain.setTargetAtTime(0, now, 0.06);
    this.rumbleGain.gain.setTargetAtTime(0, now, 0.06);
    this.windGain.gain.setTargetAtTime(0, now, 0.06);
    this.policeGain.gain.setTargetAtTime(0, now, 0.06);
  }

  public setPolicePursuitAudio(intensity01: number): void {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1, intensity01));
    if (clamped <= 0.01) {
      this.policeGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    // Authentic European/Interceptor dual-tone sweep wail!
    const wail = 760 + Math.sin(now * 5.6) * 260;
    this.policeOsc.frequency.setTargetAtTime(wail, now, 0.025);
    this.policeGain.gain.setTargetAtTime(0.052 * clamped, now, 0.06);
  }

  public playSmashCrunch(kind: 'cone' | 'bollard' | 'fence' | 'cactus' = 'cone'): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastSmashTime < 0.09) return;
    this.lastSmashTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = kind === 'fence' ? 620 : kind === 'cactus' ? 480 : kind === 'bollard' ? 1150 : 880;
    flt.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(kind === 'fence' ? 0.16 : 0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(flt).connect(g).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.12);

    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(kind === 'bollard' ? 240 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
    og.gain.setValueAtTime(0.11, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(og).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  update(car: CarState, allCars: CarState[] = []): void {
    if (!this.initialized || !this.ctx || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    const maxRpm = car.team.physics.maxRpm ?? 15000;
    const minRpm = maxRpm * 0.25;
    const rpmNorm = Math.max(0, Math.min(1, (car.rpm - minRpm) / Math.max(1000, maxRpm - minRpm)));
    const speedNorm = Math.min(1, Math.abs(car.speed) / 98);

    const pu = car.team.physics.puTone;
    let pitchMult = 1.0;
    let harmRatio = 2.0;
    let subRatio = 0.5;
    let baseIdleHz = 72;
    let spanHz = 168;

    if (pu === 'v10_screamer') {
      // Audi R8 V10 / Huracán STO: 5-cyl-per-bank 2.5x harmonic wail
      baseIdleHz = 66; spanHz = 178; harmRatio = 2.5; subRatio = 0.5;
    } else if (pu === 'flat6_boxer') {
      // Porsche 911 GT3 RS: metallic 1.5x boxer rasp
      baseIdleHz = 68; spanHz = 172; harmRatio = 1.5; subRatio = 0.5;
    } else if (pu === 'v8_biturbo') {
      // Ferrari 488 / McLaren 720S / AMG GT / Jesko: flat-plane V8 growl
      baseIdleHz = 56; spanHz = 148; harmRatio = 2.0; subRatio = 0.5;
    } else if (pu === 'v8_supercharged') {
      // Mustang Shelby GT500: deep cross-plane V8 rumble + supercharger whine
      baseIdleHz = 46; spanHz = 122; harmRatio = 1.333; subRatio = 0.5;
    } else if (pu === 'w16_quadturbo') {
      baseIdleHz = 44; spanHz = 114; harmRatio = 2.0; subRatio = 0.375;
    } else if (pu === 'i6_turbo') {
      baseIdleHz = 58; spanHz = 144; harmRatio = 1.5; subRatio = 0.5;
    } else if (pu === 'rotary_rx7') {
      // Mazda 13B Rotary: screaming high-revving harmonic buzz
      baseIdleHz = 82; spanHz = 218; harmRatio = 2.5; subRatio = 0.5;
    } else if (pu === 'rally_boxer') {
      // Subaru EJ25 unequal-length boxer rumble
      baseIdleHz = 42; spanHz = 118; harmRatio = 1.48; subRatio = 0.49;
    } else {
      pitchMult = pu === 'ferrari' ? 1.04 : pu === 'honda' ? 0.94 : pu === 'monster' ? 1.01 : 0.98;
      harmRatio = pu === 'honda' ? 1.50 : 2.0;
    }

    const baseFreq = (baseIdleHz + rpmNorm * spanHz) * pitchMult;
    this.oscMain.frequency.setTargetAtTime(baseFreq, now, 0.025);
    this.oscHarm.frequency.setTargetAtTime(baseFreq * harmRatio, now, 0.025);
    this.oscSub.frequency.setTargetAtTime(baseFreq * subRatio, now, 0.025);

    const cutoff = 320 + rpmNorm * 920 + car.throttleInput * 360;
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.035);
    this.engineGain.gain.setTargetAtTime(0.11 + car.throttleInput * 0.10 + rpmNorm * 0.07, now, 0.035);

    this.tunnelWet.gain.setTargetAtTime(car.inTunnel ? 0.42 : 0.0, now, 0.07);

    // Police Siren Wail OR Supercharger/Turbo/MGU-H Whine
    const upTurbo = car.effectiveSpec?.turboType || 'none';
    if (car.sirenActive) {
      const sirenWail = 640 + Math.sin(now * 5.2) * 240;
      this.oscTurbo.frequency.setTargetAtTime(sirenWail, now, 0.03);
      this.turboGain.gain.setTargetAtTime(0.055, now, 0.04);
    } else {
      const isSupercharged = pu === 'v8_supercharged' || upTurbo === 'supercharger';
      const hasTurbo = upTurbo === 'single' || upTurbo === 'twin' || pu === 'v8_biturbo' || pu === 'i6_turbo' || pu === 'rally_boxer' || pu === 'rotary_rx7';
      const turboFreq = (isSupercharged ? 780 : 560) + rpmNorm * (isSupercharged ? 1040 : 740) + (car.ersActive ? 120 : 0);
      this.oscTurbo.frequency.setTargetAtTime(turboFreq, now, 0.04);
      const baseWhine = isSupercharged ? 0.025 * car.throttleInput : hasTurbo ? 0.015 * car.throttleInput : (car.ersActive ? 0.018 : 0.006 * car.throttleInput);
      const turboVol = baseWhine * (0.3 + rpmNorm * 0.7);
      this.turboGain.gain.setTargetAtTime(turboVol, now, 0.05);

      // Turbo Blow-Off Valve Flutter + Exhaust Backfire on hard throttle lift!
      const prevThrot = this._lastThrottle;
      this._lastThrottle = car.throttleInput;
      if (prevThrot > 0.72 && car.throttleInput < 0.18 && rpmNorm > 0.55) {
        if (hasTurbo && now - this._lastBovTime > 0.45) {
          this._lastBovTime = now;
          this.playTurboFlutter();
        }
        if (car.effectiveSpec?.backfireEnabled && now - this._lastBackfireTime > 0.35) {
          this._lastBackfireTime = now;
          this.playBackfirePops();
        }
      }
    }

    // 3D Spatial Rival Engine & Doppler Shift
    let closestDist = 24;
    let closestRival: CarState | null = null;
    for (let i = 0; i < allCars.length; i++) {
      const other = allCars[i];
      if (other === car) continue;
      const d = Math.hypot(other.pos.x - car.pos.x, other.pos.z - car.pos.z);
      if (d < closestDist) {
        closestDist = d;
        closestRival = other;
      }
    }
    if (closestRival) {
      const dx = closestRival.pos.x - car.pos.x;
      const dz = closestRival.pos.z - car.pos.z;
      const rightX = -Math.cos(car.yaw);
      const rightZ = Math.sin(car.yaw);
      const pan = Math.max(-1, Math.min(1, (dx * rightX + dz * rightZ) / Math.max(2, closestDist)));
      const relVel = ((car.vel.x - closestRival.vel.x) * dx + (car.vel.z - closestRival.vel.z) * dz) / Math.max(1, closestDist);
      const doppler = Math.max(0.80, Math.min(1.24, 1 + relVel / 343));
      const rRpmNorm = Math.max(0, Math.min(1, (closestRival.rpm - 4000) / 11000));
      const rFreq = (74 + rRpmNorm * 162) * doppler;

      this.rivalOsc.frequency.setTargetAtTime(rFreq, now, 0.035);
      this.rivalFilter.frequency.setTargetAtTime(rFreq * 2.2, now, 0.04);
      this.rivalPan.pan.setTargetAtTime(pan, now, 0.04);
      const proxVol = Math.pow(1 - closestDist / 24, 1.6) * 0.085;
      this.rivalGain.gain.setTargetAtTime(proxVol, now, 0.04);
    } else {
      this.rivalGain.gain.setTargetAtTime(0, now, 0.06);
    }

    if (car.justShifted) this.playShiftPop(false);
    if (car.justDownshifted) this.playShiftPop(true);

    const maxSlip = Math.max(car.slipRatio, car.frontLockup || 0, car.isDrifting ? 0.82 : 0);
    const onDirtOrSnow = car.surfaceType === 'dirt' || car.surfaceType === 'sand' || car.surfaceType === 'grass' || car.surfaceType === 'snow';
    const screechAmt = !onDirtOrSnow && !car.airborne && Math.abs(car.speed) > 10 && maxSlip > 0.34
      ? Math.min(0.13, (maxSlip - 0.32) * 0.20)
      : 0;
    this.screechGain.gain.setTargetAtTime(screechAmt, now, 0.045);
    this.screechFilter.frequency.setTargetAtTime(520 + speedNorm * 260, now, 0.05);

    const rumbleAmt = (car.offTrack || car.onCurb || onDirtOrSnow) && !car.airborne && Math.abs(car.speed) > 5
      ? (onDirtOrSnow ? 0.14 : car.offTrack ? 0.16 : 0.09) * Math.min(1, Math.abs(car.speed) / 35)
      : 0;
    this.rumbleGain.gain.setTargetAtTime(rumbleAmt, now, 0.05);

    const windVol = speedNorm * speedNorm * (0.065 + car.slipstream * 0.03);
    this.windGain.gain.setTargetAtTime(windVol, now, 0.06);
    this.windFilter.frequency.setTargetAtTime(320 + speedNorm * 480, now, 0.06);
  }

  private _lastThrottle = 0;
  private _lastBovTime = 0;
  private _lastBackfireTime = 0;
  private _radioTimer: number | null = null;
  private _radioStep = 0;
  public radioStation: 'off' | 'pulse' | 'bass' | 'synth' = 'off';

  public setRadioStation(station: 'off' | 'pulse' | 'bass' | 'synth'): void {
    this.radioStation = station;
    if (this._radioTimer !== null) {
      window.clearInterval(this._radioTimer);
      this._radioTimer = null;
    }
    if (station === 'off') return;
    const tempoMs = station === 'bass' ? 210 : station === 'pulse' ? 245 : 275;
    this._radioTimer = window.setInterval(() => {
      if (!this.initialized || !this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
      this._playRadioBeatStep(station, this._radioStep++);
    }, tempoMs);
  }

  private _playRadioBeatStep(station: 'pulse' | 'bass' | 'synth', step: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const bassNotes = station === 'pulse'
      ? [110, 110, 130.8, 146.8, 164.8, 146.8, 130.8, 98]
      : station === 'bass'
      ? [73.4, 73.4, 87.3, 73.4, 98, 87.3, 65.4, 73.4]
      : [82.4, 98, 110, 123.5, 110, 98, 82.4, 73.4];
    const leadNotes = station === 'pulse'
      ? [440, 523.2, 659.2, 587.3, 523.2, 440, 392, 493.8]
      : station === 'bass'
      ? [293.6, 349.2, 440, 392, 349.2, 293.6, 261.6, 329.6]
      : [329.6, 392, 493.8, 587.3, 493.8, 440, 392, 329.6];

    // Subtle kick on downbeats
    if (step % 2 === 0) {
      const kOsc = this.ctx.createOscillator();
      const kG = this.ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(110, now);
      kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
      kG.gain.setValueAtTime(0.055, now);
      kG.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      kOsc.connect(kG).connect(this.masterGain);
      kOsc.start(now);
      kOsc.stop(now + 0.12);
    }

    // Warm filtered synth bassline
    const bOsc = this.ctx.createOscillator();
    const bFlt = this.ctx.createBiquadFilter();
    const bG = this.ctx.createGain();
    bOsc.type = station === 'synth' ? 'sawtooth' : 'triangle';
    bOsc.frequency.setValueAtTime(bassNotes[step % bassNotes.length], now);
    bFlt.type = 'lowpass';
    bFlt.frequency.value = station === 'bass' ? 420 : 640;
    bG.gain.setValueAtTime(0.032, now);
    bG.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    bOsc.connect(bFlt).connect(bG).connect(this.masterGain);
    bOsc.start(now);
    bOsc.stop(now + 0.19);

    // Melodic arpeggio pulse every other beat
    if (step % 2 === 1) {
      const lOsc = this.ctx.createOscillator();
      const lG = this.ctx.createGain();
      lOsc.type = 'sine';
      lOsc.frequency.setValueAtTime(leadNotes[(step >> 1) % leadNotes.length], now);
      lG.gain.setValueAtTime(0.018, now);
      lG.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      lOsc.connect(lG).connect(this.masterGain);
      lOsc.start(now);
      lOsc.stop(now + 0.17);
    }
  }

  playTurboFlutter(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.062;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1700 - i * 240, t);
      flt.Q.value = 4.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.055 - i * 0.015, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.052);
      src.connect(flt).connect(g).connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.056);
    }
  }

  playBackfirePops(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.085 + Math.random() * 0.02;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 680;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      src.connect(flt).connect(g).connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.05);
    }
  }

  playWheelspinTick(pitch = 1.0): void {
    if (!this.initialized) this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(320 * pitch, now + 0.032);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.036);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playFanfare(isLegendary = false): void {
    if (!this.initialized) this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = isLegendary ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
    chord.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + idx * 0.065;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  playHorn(hornId = 'horn_standard'): void {
    if (!this.initialized) this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const freqs = hornId === 'horn_fanfare' ? [440, 554, 659]
      : hornId === 'horn_airhorn' ? [349, 440]
      : hornId === 'horn_synth' ? [261.6, 523.2]
      : [415, 523];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 1400;
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(flt).connect(g).connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  playShiftPop(isDownshift = false): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isDownshift ? 155 : 115, now);
    osc.frequency.exponentialRampToValueAtTime(isDownshift ? 72 : 38, now + 0.065);
    g.gain.setValueAtTime(isDownshift ? 0.09 : 0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playStartBeep(isGo = false): void {
    if (!this.initialized) this.init();
    if (!this.ctx || !this.masterGain || this.muted) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGo ? 780 : 440, now);
    const dur = isGo ? 0.32 : 0.14;
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isGo ? 0.20 : 0.14, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playRadioChime(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.duckGain.gain.setTargetAtTime(0.65, now, 0.05);
    this.duckGain.gain.setTargetAtTime(1.0, now + 2.2, 0.25);

    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 880 : 1120, now + i * 0.07);
      g.gain.setValueAtTime(0.07, now + i * 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.055);
      osc.connect(g).connect(this.masterGain);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.06);
    }
  }

  playImpact(intensity = 0.6): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastImpactTime < 0.12) return;
    this.lastImpactTime = now;

    const vol = Math.min(0.28, 0.08 + intensity * 0.22);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.14);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.16);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.value = 520;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.45, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(flt).connect(ng).connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.12);
  }
}
