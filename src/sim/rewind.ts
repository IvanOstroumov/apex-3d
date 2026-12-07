/**
 * APEX HORIZON 2.0 — Forza-Style 10-Second Rewind Ring Buffer (Zero-Lag)
 * Captures lightweight car kinematics at 20 Hz and smoothly rewinds backward on [Backspace] / [Y].
 */
import * as THREE from 'three';
import type { CarState } from '../core/types';

interface RewindFrame {
  t: number;
  cars: Array<{
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    yaw: number;
    pitch: number;
    roll: number;
    speed: number;
    gear: number;
    rpm: number;
    splineIndex: number;
    raceDistance: number;
    prevS: number;
    airborne: boolean;
  }>;
}

export class RewindManager {
  private buffer: RewindFrame[] = [];
  private maxFrames = 200; // 10s @ 20Hz
  private sampleAccum = 0;
  public active = false;
  private rewindStepsLeft = 0;
  private stepAccum = 0;
  private onCompleteCb: (() => void) | null = null;

  public clear(): void {
    this.buffer.length = 0;
    this.sampleAccum = 0;
    this.active = false;
    this.rewindStepsLeft = 0;
  }

  public record(cars: CarState[], clock: number, dt: number): void {
    if (this.active) return;
    this.sampleAccum += dt;
    if (this.sampleAccum < 0.05) return;
    this.sampleAccum = 0;

    this.buffer.push({
      t: clock,
      cars: cars.map((c) => ({
        x: c.pos.x,
        y: c.pos.y,
        z: c.pos.z,
        vx: c.vel.x,
        vy: c.vel.y,
        vz: c.vel.z,
        yaw: c.yaw,
        pitch: c.roadPitch,
        roll: c.roadRoll,
        speed: c.speed,
        gear: c.gear,
        rpm: c.rpm,
        splineIndex: c.splineIndex,
        raceDistance: c.raceDistance,
        prevS: c.prevS,
        airborne: !!c.airborne
      }))
    });
    if (this.buffer.length > this.maxFrames) this.buffer.shift();
  }

  public trigger(onDone?: () => void): boolean {
    if (this.active || this.buffer.length < 10) return false;
    this.active = true;
    this.rewindStepsLeft = Math.min(48, this.buffer.length - 1); // ~2.4 seconds back per press!
    this.stepAccum = 0;
    this.onCompleteCb = onDone || null;
    return true;
  }

  public update(cars: CarState[], dt: number): boolean {
    if (!this.active) return false;
    this.stepAccum += dt * 55; // Smooth fast-reverse visual rewind
    while (this.stepAccum >= 1 && this.rewindStepsLeft > 0 && this.buffer.length > 1) {
      this.stepAccum -= 1;
      this.rewindStepsLeft--;
      const frame = this.buffer.pop()!;
      for (let i = 0; i < cars.length && i < frame.cars.length; i++) {
        const c = cars[i];
        if (c.isRemotePlayer) continue;
        const f = frame.cars[i];
        c.pos.set(f.x, f.y, f.z);
        c.prevPos.set(f.x, f.y, f.z);
        c.vel.set(f.vx, f.vy, f.vz);
        c.yaw = f.yaw;
        c.prevYaw = f.yaw;
        c.roadPitch = f.pitch;
        c.roadRoll = f.roll;
        c.speed = f.speed;
        c.gear = f.gear;
        c.rpm = f.rpm;
        c.splineIndex = f.splineIndex;
        c.raceDistance = f.raceDistance;
        c.prevS = f.prevS;
        c.airborne = f.airborne;
        c.wallImpact = 0;
        c.carImpact = 0;
        c.yawRate = 0;
      }
    }

    if (this.rewindStepsLeft <= 0 || this.buffer.length <= 1) {
      this.active = false;
      this.onCompleteCb?.();
      this.onCompleteCb = null;
      return false;
    }
    return true;
  }

  public getBufferFillRatio(): number {
    return THREE.MathUtils.clamp(this.buffer.length / this.maxFrames, 0, 1);
  }
}
