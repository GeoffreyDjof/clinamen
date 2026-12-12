// Plaque mince approchée par modes indépendants. Un seul champ, deux prises.
export const SR = 24000,
  MS = 24,
  W = 9,
  H = 7,
  PIX = W * H,
  MIC = 3 * W + 7;
export const SITES = [
    [0.22, 0.33],
    [0.46, 0.74],
    [0.73, 0.32],
  ],
  NACT = 9;
const PAIRS = [
  [1, 1],
  [2, 1],
  [1, 2],
  [2, 2],
  [3, 1],
  [1, 3],
  [3, 2],
  [2, 3],
  [4, 1],
  [3, 3],
  [2, 4],
  [4, 3],
];
const M = PAIRS.length,
  PI = Math.PI,
  F = Float64Array;
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const round = (n) => Number(n.toFixed(7));
function dot(a, b) {
  let v = 0;
  for (let i = 0; i < a.length; i++) v += a[i] * b[i];
  return v;
}
const mode = (p, q, x, y) => Math.sin(PI * p * x) * Math.sin(PI * q * y);
// Le point d'appui est un nœud localisé des formes approchées, pas une
// solution de plaque encastrée ; sa position ne sort jamais par les capteurs.
export class Plate {
  constructor(clamp) {
    this.q = new F(M);
    this.u = new F(M);
    this.clock = 0;
    this.setClamp(clamp);
  }
  setClamp(c) {
    this.clamp = c;
    let [cx, cy] = c;
    const at = (x, y) =>
      F.from(
        PAIRS,
        ([p, q]) =>
          mode(p, q, x, y) -
          Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 0.049) * mode(p, q, cx, cy),
      );
    this.at = at;
    this.pix = Array.from({ length: PIX }, (_, i) =>
      at(((i % W) + 0.5) / W, (((i / W) | 0) + 0.5) / H),
    );
    this.mic = this.pix[MIC];
    this.sites = SITES.map(([x, y]) => at(x, y));
    this.amb = at(0.33, 0.51);
    this.co = new F(M);
    this.si = new F(M);
    this.cc = new F(MS * M);
    this.ss = new F(MS * M);
    for (let m = 0; m < M; m++) {
      let [p, q] = PAIRS[m],
        pin = mode(p, q, cx, cy) ** 2;
      let hz = 58.3 * (p * p + 0.83 * q * q) * (1 + 0.104 * pin + 0.012 * Math.sin(7 * p + 3 * q)),
        decay = 1.85 + 1.6 * pin + 0.43 * (p + q);
      let w = (2 * PI * hz) / SR;
      for (let k = 0; k <= MS; k++) {
        let a = Math.exp((-decay * k) / SR),
          b = a * Math.cos(w * k),
          s = a * Math.sin(w * k);
        if (k === MS) {
          this.co[m] = b;
          this.si[m] = s;
        } else {
          this.cc[k * M + m] = b;
          this.ss[k * M + m] = s;
        }
      }
    }
  }
  kick(shape, amp) {
    for (let i = 0; i < M; i++) this.u[i] += (shape[i] * amp) / Math.sqrt(1 + i * 0.7);
  }
  touch(shape) {
    for (let i = 0; i < M; i++) {
      let d = Math.exp(-3.2 * shape[i] ** 2);
      this.q[i] *= d;
      this.u[i] *= d;
    }
  }
  micValue() {
    return dot(this.q, this.mic);
  }
  field() {
    return this.pix.map((p) => dot(p, this.q));
  }
  step() {
    for (let i = 0; i < M; i++) {
      let q = this.q[i],
        u = this.u[i],
        c = this.co[i],
        s = this.si[i];
      this.q[i] = q * c + u * s;
      this.u[i] = u * c - q * s;
    }
    this.clock++;
  }
  audio(out, index) {
    for (let k = 0; k < MS; k++) {
      let v = 0;
      for (let m = 0; m < M; m++)
        v += this.mic[m] * (this.q[m] * this.cc[k * M + m] + this.u[m] * this.ss[k * M + m]);
      out[index + k] = v;
    }
  }
}
// Tap, dry rub, damped contact. Integrated squared command = 1 for every ticket.
// Brush offsets are not notes; the interface has positions, friction, pressure.
const TICKETS = [
  [[0, 1]],
  [
    [0, 0.44],
    [11, -0.33],
    [24, 0.53],
    [39, -0.49],
    [60, 0.43],
    [78, -0.31],
  ],
  [
    [0, 0.84],
    [13, -0.54],
  ],
].map((a) => {
  let e = Math.sqrt(a.reduce((s, [, f]) => s + f * f, 0));
  return a.map(([t, f]) => [t, f / e]);
});
export const ticketEnergy = (a) => TICKETS[a % 3].reduce((s, [, f]) => s + f * f, 0);
export class Take {
  constructor(n) {
    this.pcm = new Float32Array(n * MS);
    this.frames = [];
    this.ms = 0;
  }
  write(p) {
    p.audio(this.pcm, this.ms * MS);
    if (this.ms % 40 === 0) this.frames.push(p.field());
    this.ms++;
  }
}
// Two strictly separate observations. Camera: squared field on 9×7 sensels,
// 100 fps. Ear: one physical pickup at 1 kHz; zero-crossings, lags, transients.
// Return values have no access to motor tickets, partner, clock, pin or reward.
export function listen(samples) {
  let e = 0,
    de = 0,
    d2 = 0,
    d4 = 0,
    cross = 0,
    early = 0,
    tail = 0,
    n = samples.length;
  for (let t = 0; t < n; t++) {
    let v = samples[t],
      v2 = v * v,
      prev = t ? samples[t - 1] : 0;
    e += v2;
    de += (v - prev) ** 2;
    d2 += (v - (samples[t - 2] || 0)) ** 2;
    d4 += (v - (samples[t - 4] || 0)) ** 2;
    if (prev * v < 0) cross++;
    if (t < 80) early += v2;
    if (t >= n - 60) tail += v2;
  }
  const norm = e + 1e-10,
    level = (x) => Math.tanh(2.4 * Math.sqrt(x));
  return {
    heard: e / n,
    ear: [
      level(e / n),
      level(early / 80),
      level(tail / 60),
      de / norm / 2 - 1,
      d2 / norm / 2 - 1,
      d4 / norm / 2 - 1,
      (2 * cross) / n - 1,
    ],
  };
}
export function slot(plate, id, length, disturb = 0, take = null, optical = true) {
  let pix = new F(PIX),
    nPic = 0,
    samples = new F(length);
  let kind = id < 0 ? 0 : id % 3,
    shape = id < 0 ? null : plate.sites[(id / 3) | 0],
    ticket = id < 0 ? [] : TICKETS[kind],
    next = 0;
  for (let t = 0; t < length; t++) {
    if (shape && kind === 2 && (t === 0 || t === 31)) plate.touch(shape);
    if (next < ticket.length && t === ticket[next][0]) plate.kick(shape, ticket[next++][1]);
    if (t === 3 && disturb) plate.kick(plate.amb, disturb);
    if (take) take.write(plate);
    samples[t] = plate.micValue();
    if (optical && t % 10 === 0) {
      for (let j = 0; j < PIX; j++) {
        let w = dot(plate.q, plate.pix[j]);
        pix[j] += w * w;
      }
      nPic++;
    }
    plate.step();
  }
  return {
    ...listen(samples),
    samples,
    eye: optical ? Array.from(pix, (v) => Math.tanh(2.4 * Math.sqrt(v / nPic))) : null,
    seen: optical ? pix[MIC] / nPic : 0,
  };
}
