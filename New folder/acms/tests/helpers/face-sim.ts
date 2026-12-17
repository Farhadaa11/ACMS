// شبیه‌ساز دادهٔ «فرد واقعی» و حمله‌ها برای آزمون منطق سرور.
// اینها سیگنال‌های ساختگی‌اند، نه ضبط واقعی دوربین.
import { DESC_LEN, type Step } from '../../lib/face/core';
import { toRow, type Frame } from '../../lib/face/liveness';
import {
  newSpec,
  type Row,
  type Store,
  type Cipher,
  type Ctx,
} from '../../lib/face/challenge-session';

/* ───────────────────────── تولید عدد تصادفی و بردار چهره ───────────────────────── */

/** مولد شبه‌تصادفی قطعی (mulberry32) برای تکرارپذیری آزمون‌ها. */
export function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** نمونهٔ نرمال استاندارد (Box–Muller). */
export const gauss = (r: () => number): number => {
  let u = 0;
  let v = 0;
  while (!u) u = r();
  while (!v) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

/** بردار پایهٔ یک «فرد» مشخص. */
export const person = (seed: number): number[] => {
  const r = prng(seed);
  return Array.from({ length: DESC_LEN }, () => gauss(r) * 0.09);
};

/** یک نمونهٔ نویزی از همان فرد (مثل فریم‌های متفاوت دوربین). */
export const sample = (base: number[], seed: number, noise = 0.018): number[] => {
  const r = prng(seed);
  return base.map((v) => v + gauss(r) * noise);
};

/* ───────────────────────── ذخیرهٔ حافظه‌ای چالش ───────────────────────── */

export class MemStore implements Store {
  rows = new Map<string, Row>();

  create(
    purpose: string,
    now: number,
    rnd: () => number,
    userId: string | null = 'u1',
    familyMemberId: string | null = null,
    method = 'PASSWORD',
  ): Row {
    const spec = newSpec({ now, rnd });
    const id = 'ch_' + Math.floor(rnd() * 1e9).toString(36) + this.rows.size;
    const row: Row = {
      id,
      purpose,
      userId,
      familyMemberId,
      steps: JSON.stringify(spec.steps),
      method,
      voiceCode: spec.voiceCode,
      stage: 0,
      attempts: 0,
      softFails: 0,
      expiresAt: spec.expiresAt,
      consumedAt: null,
      createdAt: new Date(now),
      busyUntil: null,
      progress: '{}',
      evidenceEnc: null,
      outcome: null,
      riskScore: null,
    };
    this.rows.set(id, row);
    return { ...row };
  }

  async get(id: string) {
    const r = this.rows.get(id);
    return r ? { ...r } : null;
  }

  async claim(id: string, expect: number, now: Date, busyMs: number, max: number) {
    const r = this.rows.get(id);
    if (
      !r ||
      r.consumedAt ||
      r.expiresAt <= now ||
      r.stage !== expect ||
      r.attempts >= max ||
      (r.busyUntil && r.busyUntil > now)
    ) {
      return null;
    }
    r.busyUntil = new Date(now.getTime() + busyMs);
    return { ...r };
  }

  async save(id: string, patch: Partial<Row>) {
    const r = this.rows.get(id)!;
    Object.assign(r, { busyUntil: null }, patch);
  }

  async consume(id: string, now: Date, outcome: string, risk: number) {
    const r = this.rows.get(id)!;
    if (r.consumedAt) return false;
    r.consumedAt = now;
    r.outcome = outcome;
    r.riskScore = risk;
    return true;
  }

}

export const cipher: Cipher = {
  enc: (s) => Buffer.from(s, 'utf8').toString('base64'),
  dec: (s) => Buffer.from(s, 'base64').toString('utf8'),
};

export const ctxOf = (now: number, template: number[] | null, rnd = prng(99)): Ctx => ({
  now,
  cipher,
  template,
  rnd,
});

/* ───────────────────────── شبیه‌ساز حرکت سر ───────────────────────── */

export type FrameOpts = {
  lead?: number;
  dt?: number;
  rnd: () => number;
  frozen?: boolean;
  teleport?: boolean;
  static?: boolean;
  coupled?: boolean;
  clean?: boolean;
  mar?: (t: number) => number;
  roll?: number;
};

const TARGET: Record<string, { axis: 'yaw' | 'pitch'; v: number }> = {
  TURN_LEFT: { axis: 'yaw', v: +0.2 },
  TURN_RIGHT: { axis: 'yaw', v: -0.2 },
  LOOK_UP: { axis: 'pitch', v: -0.12 },
  LOOK_DOWN: { axis: 'pitch', v: +0.12 },
};

/**
 * ردیابی سر: ۶ فریم طبیعی ← برای هر گام: ۶ فریم رفت، ۴ فریم نگه‌داشتن،
 * ۶ فریم برگشت، ۴ فریم طبیعی.
 */
export function headFrames(steps: Step[], o: FrameOpts) {
  const dt = o.dt ?? 140;
  const r = o.rnd;
  const frames: Frame[] = [];
  const prompts: { step: Step; t: number }[] = [];
  let t = 0;

  const push = (yaw: number, pitch: number, moving: number) => {
    t += dt;
    const jitter = () => gauss(r) * 0.003;
    const diff = o.frozen ? 0.004 : o.clean ? 0.02 : 0.3 + Math.abs(gauss(r)) * 0.08;
    const fc = 0.4 + moving * 30;
    const bg = o.coupled ? fc * 0.9 : 0.2 + Math.abs(gauss(r)) * 0.03;
    frames.push({
      t: Math.round(t),
      yaw: yaw + jitter(),
      pitch: pitch + jitter(),
      roll: (o.roll ?? 1) + gauss(r) * 0.5,
      w: 0.4,
      mar: o.mar ? o.mar(t) : 0.3 + gauss(r) * 0.003,
      lum: 120 + gauss(r) * 0.4,
      sharp: 4,
      diff,
      bg,
      fc,
    });
  };

  for (let i = 0; i < (o.lead ?? 6); i++) push(0.5, 0.55, 0);

  for (const s of steps) {
    const T = TARGET[s];
    if (!T) continue;

    prompts.push({ step: s, t: t + 1 });
    for (let i = 0; i < 3; i++) push(0.5, 0.55, 0); // واکنش انسانی ≈ ۴۲۰ms

    const at = (k: number) => ({
      yaw: 0.5 + (T.axis === 'yaw' ? T.v * k : 0),
      pitch: 0.55 + (T.axis === 'pitch' ? T.v * k : 0),
    });

    const ramp = o.static ? [] : o.teleport ? [1] : [1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1];
    for (const k of ramp) {
      const a = at(k);
      push(a.yaw, a.pitch, Math.abs(k) * 0.3);
    }

    if (!o.static) {
      for (let i = 0; i < 4; i++) {
        const a = at(1);
        push(a.yaw, a.pitch, 0.01);
      }
    } else {
      for (let i = 0; i < 14; i++) push(0.5, 0.55, 0);
    }

    const back = o.static ? [] : o.teleport ? [0] : [5 / 6, 4 / 6, 3 / 6, 2 / 6, 1 / 6, 0];
    for (const k of back) {
      const a = at(k);
      push(a.yaw, a.pitch, k * 0.3);
    }
    for (let i = 0; i < 4; i++) push(0.5, 0.55, 0);
  }

  return { frames, prompts, clientMs: Math.round(t + 100) };
}

