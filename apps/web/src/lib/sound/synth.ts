/**
 * Every sound of the city, made from numbers: no sound files, no licences, and nothing to download. Pure: a sound is a list
 * of samples from -1 to 1. A loop ends where it starts, so it has no click.
 */
export const RATE = 44100;
const TAU = Math.PI * 2;

/** Noise that is the same at every start. */
function noise(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 2147483648 - 1;
  };
}
/** Keeps the low part of a signal. `hz` is where it starts to cut. */
const low = (hz: number) => { const k = 1 - Math.exp((-TAU * hz) / RATE); let y = 0; return (x: number) => (y += k * (x - y)); };
/** Keeps the part round one pitch. */
function band(hz: number, q: number) {
  const w = (TAU * hz) / RATE;
  const a = Math.sin(w) / (2 * q);
  const [b0, a0, a1, a2] = [a, 1 + a, -2 * Math.cos(w), 1 - a];
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  return (x: number) => { const y = (b0 * x - b0 * x2 - a1 * y1 - a2 * y2) / a0; [x2, x1, y2, y1] = [x1, x, y1, y]; return y; };
}
const make = (seconds: number, f: (t: number, i: number) => number) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => f(i / RATE, i));

/** Mix the end into the start, so the loop is smooth, and bring the loudest sample to `peak`. */
function loop(seconds: number, f: (t: number, i: number) => number, peak = 0.9): Float32Array {
  const fade = Math.min(0.25, seconds / 4);
  const raw = make(seconds + fade, f);
  const [n, m] = [Math.round(seconds * RATE), Math.round(fade * RATE)];
  const out = raw.slice(0, n);
  for (let i = 0; i < m; i++) { const k = i / m; out[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k); }
  return level(out, peak);
}
function level(a: Float32Array, peak: number) {
  let top = 1e-6;
  for (const v of a) top = Math.max(top, Math.abs(v));
  return a.map((v) => (v / top) * peak);
}
/** Comes up in `rise` seconds and dies away: a sound that starts at once has a click. */
const swell = (t: number, rise: number, die: number) => (t <= 0 ? 0 : (1 - Math.exp((-t * 3) / rise)) * Math.exp(-t / die));
/** A hit with several pitches that die away: metal, wood, a bell. */
const hit = (t: number, tones: readonly (readonly [hz: number, loud: number, die: number])[]) => (t < 0 ? 0 : tones.reduce((n, [hz, loud, die]) => n + Math.sin(TAU * hz * t) * loud * Math.exp(-t * die), 0) * Math.min(1, t * 500));
/** A diesel engine: bursts of low noise, `beat` times each second, over a deep tone. */
function diesel(beat: number, seed: number, rattle: number) {
  const n = noise(seed);
  const [soft, sharp] = [low(180), band(900, 1.2)];
  return (t: number) => {
    const p = (t * beat) % 1;
    const push = Math.exp(-p * 5) * (1 + 0.25 * Math.sin(TAU * t * beat * 0.25));
    const r = n();
    return soft(r) * push * 5 + sharp(r) * push * rattle + Math.sin(TAU * beat * 2 * t) * 0.18 + Math.sin(TAU * beat * t) * 0.22;
  };
}

/** The sounds that go on and on. */
export const LOOPS = {
  /** Tyres and a small engine. */
  car: () => { const n = noise(3); const [road, hiss] = [low(420), band(1300, 0.7)]; return loop(3, (t) => { const r = n(); return road(r) * 2.2 + hiss(r) * 0.35 + (Math.sin(TAU * 58 * t) + 0.5 * Math.sin(TAU * 116 * t) + 0.3 * Math.sin(TAU * 174 * t)) * 0.16; }); },
  truck: () => loop(3, diesel(24, 5, 0.5)),
  digger: () => { const d = diesel(27, 7, 0.9); const n = noise(8); const pump = band(1900, 6); return loop(3, (t) => d(t) + pump(n()) * 0.35 * (0.5 + 0.5 * Math.sin((TAU * t) / 3))); },
  /** Tracks of steel plates over the ground. */
  bulldozer: () => { const d = diesel(22, 9, 0.7); return loop(3, (t) => d(t) + hit((t * 6) % 1 / 6, [[740, 0.2, 40], [1330, 0.14, 55]])); },
  mixer: () => { const d = diesel(20, 11, 0.4); const n = noise(12); const slosh = band(520, 0.8); return loop(3.93, (t) => d(t) * 0.6 + slosh(n()) * 1.6 * (0.55 + 0.45 * Math.sin((TAU * t * 2) / 3.93))); },
  /** The beeps of a machine that drives back. */
  reverse: () => loop(1, (t) => (t % 1 < 0.48 ? Math.sin(TAU * 1050 * t) * Math.min(1, (t % 1) * 90, (0.48 - (t % 1)) * 90) : 0), 0.5),
  /** The electric motor of a crane. */
  crane: () => { const n = noise(14); const air = low(900); return loop(3, (t) => Math.sin(TAU * 220 * t) * 0.3 + Math.sin(TAU * 440 * t + Math.sin(TAU * 7 * t) * 0.4) * 0.22 + Math.sin(TAU * 660 * t) * 0.1 + air(n()) * 0.35, 0.6); },
  hammer: () => loop(1 / 1.7, (t) => hit(t - 0.02, [[620, 0.5, 26], [1840, 0.6, 38], [2930, 0.4, 52], [4310, 0.2, 70], [150, 0.7, 34]])),
  /** Water that falls and runs. */
  water: () => { const n = noise(16); const [a, b, c] = [band(900, 0.6), band(2600, 0.7), band(5200, 0.8)]; const m = noise(17); let drop = 0; return loop(4, () => { const r = n(); if (m() > 0.9992) drop = 1; drop *= 0.997; return a(r) + b(r) * 0.8 + c(r) * 0.35 + b(r) * drop * 1.4; }, 0.7); },
  /** Many people talk, and no word can be heard. */
  talk: () => {
    const voices = Array.from({ length: 5 }, (_, k) => { const n = noise(20 + k); return { pitch: 105 + k * 27, a: band(480 + (k % 3) * 120, 4), b: band(1250 + (k % 4) * 260, 5), n, rate: 2.7 + k * 0.37, late: k * 1.7 }; });
    return loop(4, (t) => voices.reduce((sum, v) => {
      const syllable = Math.max(0, Math.sin(TAU * v.rate * t + v.late)) ** 1.5 * (Math.sin(TAU * 0.23 * t + v.late) > -0.35 ? 1 : 0);
      const buzz = ((t * v.pitch * (1 + 0.05 * Math.sin(TAU * 0.9 * t + v.late))) % 1) - 0.5 + v.n() * 0.12;
      return sum + (v.a(buzz) + v.b(buzz) * 0.6) * syllable;
    }, 0), 0.7);
  },
  train: () => { const n = noise(30); const [deep, rail] = [low(130), band(1700, 2)]; return loop(3.2, (t) => { const c = t % 0.8; const r = n(); return deep(r) * 5 + rail(r) * 0.25 + hit(c, [[190, 0.5, 30], [820, 0.25, 45]]) + hit(c - 0.13, [[180, 0.4, 30], [790, 0.2, 45]]); }); },
  tram: () => { const n = noise(32); const deep = low(200); return loop(3, (t) => deep(n()) * 2.4 + Math.sin(TAU * 310 * t) * 0.16 + Math.sin(TAU * 155 * t) * 0.2 + Math.sin(TAU * 933 * t) * 0.04); },
  plane: () => loop(2, (t) => { const p = (t * 46) % 1; return (p < 0.35 ? 1 : -0.35) * 0.4 + Math.sin(TAU * 92 * t) * 0.4 + Math.sin(TAU * 184 * t) * 0.2; }, 0.7),
  /** The blades of a wind turbine pass one after the other. */
  turbine: () => { const n = noise(36); const air = band(420, 0.7); return loop(2.62, (t) => air(n()) * (0.25 + 0.75 * (0.5 + 0.5 * Math.sin((TAU * t) / 2.62)) ** 3), 0.8); },
  /** Fans of a data centre, and the hum of its transformers. */
  fans: () => { const n = noise(38); const air = band(700, 0.5); return loop(3, (t) => air(n()) * 1.5 + Math.sin(TAU * 120 * t) * 0.3 + Math.sin(TAU * 240 * t) * 0.16 + Math.sin(TAU * 360 * t) * 0.07, 0.7); },
  factory: () => { const n = noise(40); const [steam, deep] = [band(3100, 0.8), low(160)]; return loop(4, (t) => { const r = n(); return deep(r) * 2.4 + hit(t % 1, [[95, 0.9, 14], [240, 0.3, 24], [610, 0.14, 30]]) + steam(r) * (t % 2 > 1.5 ? 0.6 * Math.exp(-(t % 2 - 1.5) * 5) : 0); }); },

  // ── All round you: these have no place. ──
  wind: () => { const n = noise(50); const [a, b] = [band(260, 0.5), band(700, 0.9)]; return loop(8, (t) => { const r = n(); const gust = 0.55 + 0.3 * Math.sin((TAU * t) / 8) + 0.15 * Math.sin((TAU * t * 3) / 8); return a(r) * gust + b(r) * gust * gust * 0.6; }); },
  /** A city far below: one soft rumble. */
  hum: () => { const n = noise(52); const [a, b] = [low(150), low(150)]; return loop(6, (t) => b(a(n())) * (1 + 0.15 * Math.sin((TAU * t) / 6))); },
  rain: () => { const n = noise(54); const m = noise(55); const [a, b] = [band(3600, 0.4), band(1500, 3)]; return loop(4, () => { const r = n(); const drop = m() > 0.996 ? m() * 9 : 0; return a(r) + b(drop) * 1.2; }, 0.7); },
  crickets: () => loop(3, (t) => [[4300, 0, 1], [4750, 0.41, 0.7], [3950, 0.77, 0.5]].reduce((s, [hz, late, loud]) => { const c = (t + late) % 0.75; const pulse = c < 0.3 ? Math.max(0, Math.sin(TAU * 30 * c)) : 0; return s + Math.sin(TAU * hz * t) * pulse * loud; }, 0), 0.5),
  /** The air of a big hall. */
  room: () => { const n = noise(58); const a = low(240); return loop(4, (t) => a(n()) * 2 + Math.sin(TAU * 100 * t) * 0.05, 0.5); }
} as const satisfies Record<string, () => Float32Array>;
export type LoopKind = keyof typeof LOOPS;
/**
 * The last part of a room or a street: what comes back from the walls. Left and right are not the same, so it sounds wide.
 * `rate` is the rate of the computer: an echo filter takes no other one, and throws.
 */
export function echo(side: 0 | 1, rate: number): Float32Array {
  const n = noise(300 + side);
  const soft = low((2400 * RATE) / rate);
  return level(Float32Array.from({ length: Math.round(0.9 * rate) }, (_, i) => soft(n()) * Math.exp((-i / rate) * 6.5) * Math.min(1, (i / rate) * 60)), 0.5);
}

/** Short sounds. `variant` gives another bird, or another step. */
export const SHOTS = {
  bird(variant: number) {
    // A song of notes that slide: each kind of bird has its own pitch, number of notes, and slide.
    const n = noise(100 + variant);
    const base = 2300 + ((variant * 730) % 2600);
    const notes = 2 + (variant % 5);
    const gap = 0.09 + ((variant * 7) % 5) * 0.022;
    const slides = Array.from({ length: notes }, () => [base * (1 + n() * 0.18), n() * 0.28]);
    let phase = 0;
    return level(make(notes * gap + 0.12, (t) => {
      const k = Math.min(notes - 1, Math.floor(t / gap));
      const u = (t - k * gap) / (gap * 0.8);
      const [hz, slide] = slides[k];
      phase += (TAU * hz * (1 + slide * Math.sin(Math.min(1, u) * Math.PI) + 0.02 * Math.sin(TAU * 38 * t))) / RATE;
      return u < 1 ? Math.sin(phase) * Math.sin(Math.max(0, u) * Math.PI) ** 1.3 : 0;
    }), 0.8);
  },
  /** A soft shoe on stone: the heel lands with a dull knock, and then the sole rolls down. */
  step(variant: number) {
    const n = noise(200 + variant);
    const [body, sole, dust] = [low(420 + variant * 35), band(900 + variant * 70, 0.7), band(2600 + variant * 160, 0.6)];
    const pitch = 96 + variant * 5;
    return level(make(0.24, (t) => {
      const r = n();
      const knock = (body(r) * 3 + Math.sin(TAU * (pitch - 90 * t) * t) * 0.5) * swell(t, 0.004, 0.022);
      const roll = (sole(r) * 0.55 + dust(r) * 0.18) * swell(t - 0.055, 0.02, 0.03);
      return (knock + roll) * Math.min(1, (0.24 - t) * 40);
    }), 0.8);
  },
  /** A shoe on grass: no knock, only blades that bend. */
  grass(variant: number) {
    const n = noise(230 + variant);
    const [body, a, b] = [low(260), band(1300, 0.5), band(3000 + variant * 200, 0.6)];
    return level(make(0.3, (t) => { const r = n(); return (body(r) * 1.6 * swell(t, 0.01, 0.03) + (a(r) + b(r) * 0.5) * swell(t - 0.02, 0.035, 0.05)) * Math.min(1, (0.3 - t) * 30); }), 0.6);
  },
  dog(variant: number) {
    const n = noise(260 + variant);
    const [a, b] = [band(620, 3), band(1450, 4)];
    let phase = 0;
    return level(make(0.42, (t) => { const u = t % 0.24; const hz = (330 + variant * 40) * (1 + 0.5 * Math.exp(-u * 18)); phase += hz / RATE; const buzz = (phase % 1) - 0.5 + n() * 0.35; return u < 0.15 ? (a(buzz) + b(buzz) * 0.8) * Math.sin((u / 0.15) * Math.PI) : 0; }), 0.8);
  },
  /** A gull calls: some long notes that fall. */
  gull(variant: number) {
    const n = noise(280 + variant);
    const [a, b, c] = [band(1250, 2.4), band(2450, 3), band(3900, 3)];
    const [notes, gap] = [2 + (variant % 3), 0.34];
    let phase = 0;
    return level(make(notes * gap + 0.15, (t) => {
      const u = (t - Math.min(notes - 1, Math.floor(t / gap)) * gap) / 0.29;
      const hz = (variant % 2 ? 700 : 780) * (1 + 0.42 * Math.sin(Math.min(1, u * 1.5) * Math.PI) - 0.2 * u);
      phase += (hz * (1 + 0.012 * Math.sin(TAU * 26 * t))) / RATE;
      const reed = (phase % 1) - 0.5 + n() * 0.12;
      return u < 1 ? (a(reed) + b(reed) * 0.9 + c(reed) * 0.4) * Math.sin(Math.max(0, u) * Math.PI) ** 0.7 : 0;
    }), 0.7);
  },
  /** One beat of the wings: soft air. */
  wings(variant: number) { const n = noise(290 + variant); const [a, b] = [low(300), band(700, 0.6)]; return level(make(0.3, (t) => { const r = n(); return (a(r) * 2 + b(r) * 0.4) * Math.sin(Math.min(1, t / 0.28) * Math.PI) ** 2; }), 0.6); },
  /** The door of a car falls shut. */
  door: () => { const n = noise(296); const a = low(240); return level(make(0.3, (t) => (a(n()) * 4 + Math.sin(TAU * (92 - 60 * t) * t)) * swell(t, 0.004, 0.04) + hit(t - 0.012, [[410, 0.12, 60], [980, 0.05, 80]])), 0.8); },
  /** The bell of the tram. */
  bell: () => level(make(1.6, (t) => hit(t, [[880, 0.6, 3], [2217, 0.4, 5], [3520, 0.25, 8]]) + hit(t - 0.35, [[880, 0.6, 3], [2217, 0.4, 5], [3520, 0.25, 8]])), 0.7),
  horn: (variant: number) => level(make(0.34, (t) => ([392 + variant * 22, 494 + variant * 22].reduce((s, hz) => s + Math.sign(Math.sin(TAU * hz * t)) * 0.3 + Math.sin(TAU * hz * t) * 0.4, 0)) * Math.min(1, t * 60, (0.34 - t) * 60)), 0.6),
  click: () => level(make(0.12, (t) => Math.sin(TAU * 440 * t) * swell(t, 0.006, 0.02) * Math.min(1, (0.12 - t) * 50)), 0.5)
} as const satisfies Record<string, (variant: number) => Float32Array>;
export type ShotKind = keyof typeof SHOTS;
