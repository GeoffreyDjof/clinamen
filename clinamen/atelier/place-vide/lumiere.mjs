// A moving plate, printed once per sound block. Horizontal is elapsed time,
// not an unrelated animation loop. The voices read the same FFT as the ink.
const inks = [
  '#ff8b57',
  '#81e0d5',
  '#c1aeff',
  '#f4e58c',
  '#e984aa',
  '#f9f2dd',
  '#d6eFFF',
  '#fff6bd',
];
const tau = 2 * Math.PI;
export class Light {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.reset();
  }
  reset() {
    this.clear();
    this.draw();
  }
  clear() {
    this.history = [];
    this.energy = Array(12).fill(0);
    this.opacity = Array(3).fill(1);
    this.owners = Array(12).fill(0);
    this.focus = 0;
    this.pulses = [];
    this.phase = 0;
    this.frame = null;
  }
  add(f) {
    if (f.night || f.curtain || f.turn) this.clear();
    if (f.curtain) {
      this.frame = f;
      return;
    }
    this.frame = f;
    this.history.push(f);
    if (this.history.length > 139) this.history.shift();
    this.energy = this.energy.map((v, i) => 0.76 * v + 0.24 * Math.min(1, f.field[i] * 2.15));
    this.opacity = this.opacity.map((v, i) => v + 0.077 * ((f.away[i] ? 0 : 1) - v));
    this.phase += 0.009 + 0.046 * f.ear[3];
    this.focus = 0.84 * this.focus + 0.16 * f.ear[5];
    for (const a of f.gestures) {
      this.pulses.push(a);
      if (!['vide', 'retient'].includes(a.kind)) this.owners[a.reed] = a.id;
    }
    this.pulses = this.pulses.filter((a) => f.t - a.at < 54);
  }
  draw() {
    const g = this.g,
      w = this.canvas.width,
      h = this.canvas.height,
      now = this.frame?.t ?? 0;
    g.setTransform(w / 1280, 0, 0, h / 720, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    if (this.frame?.curtain) {
      g.fillStyle = '#070814';
      g.fillRect(0, 0, 1280, 720);
      return;
    }
    if (!this.sky) {
      this.sky = g.createRadialGradient(612, 337, 60, 612, 337, 720);
      this.sky.addColorStop(0, '#1c2432');
      this.sky.addColorStop(0.6, '#0e1220');
      this.sky.addColorStop(1, '#070814');
    }
    g.fillStyle = this.sky;
    g.fillRect(0, 0, 1280, 720);
    const phi = this.phase,
      lo = this.frame?.ear[0] ?? 0.22,
      hi = this.focus;
    function dot(x, y, r, ink) {
      g.beginPath();
      g.arc(x, y, r, 0, tau);
      g.fillStyle = ink;
      g.fill();
    }
    // The rim is rotated by accumulated pressure; twelve ribs carry the actual
    // energy of the resonances before stereo projection. No independent clock.
    g.save();
    g.translate(640, 350);
    g.rotate(-0.08 + 0.085 * Math.sin(phi * 0.5));
    const R = 232 + 24 * lo,
      rx = 1.49 - 0.18 * hi;
    const polar = (a, r) => [Math.cos(a) * r * rx, Math.sin(a) * r];
    for (let j = 0; j < 133; j++) {
      let a = tau * (j / 133) + phi * 0.051,
        r = 291 + 2 * Math.cos(j * 143),
        [x, y] = polar(a, r);
      g.globalAlpha = j % 7 ? 0.15 : 0.49;
      dot(x, y, j % 7 ? 0.8 : 1.55, '#c9cdc8');
    }
    // An engraving of the sound field: each filament is one cross-section of
    // the same surface. The absent hand leaves a recognisable break in its arc.
    g.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 12; j++) {
      let energy = this.energy[j],
        a0 = (j * tau) / 12 + phi * 0.12,
        ink = inks[this.owners[j] ?? 0];
      let dx = 0.1 + 0.68 * energy;
      for (let k = 0; k < 16; k++) {
        const p = k / 15,
          offset = (p - 0.5) * (55 + 133 * energy);
        g.beginPath();
        for (let n = 0; n <= 40; n++) {
          const u = n / 40,
            s = Math.sin(Math.PI * u),
            a = a0 + (tau / 12) * (u + 0.045 * Math.sin(p * 7 + s));
          const z = energy * (0.35 + 0.65 * s),
            r =
              R +
              offset -
              28 * Math.sin(3 * a + phi) -
              s * (50 + 108 * z + 26 * Math.cos(phi + a * 5 + p * 3)) +
              13 * Math.sin(a * 7 - phi) * p;
          const x = Math.cos(a) * r * rx,
            y = Math.sin(a) * r;
          if (n) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.strokeStyle = energy > 0.01 ? ink : '#827a9a';
        g.globalAlpha = (0.075 + dx * 0.48) * Math.sin(0.21 + k * 0.17);
        g.lineWidth = 1.05 + 1.65 * energy;
        g.stroke();
      }
      let [x, y] = polar(a0, R - 28 * Math.sin(3 * a0 + phi));
      g.globalAlpha = 0.35 + energy * 0.55;
      dot(x, y, 1.3 + 4 * energy, ink);
    }
    for (let i = 0; i < 3; i++) {
      const [exp, loss] = this.frame?.traces[i] ?? [0.14, 0];
      for (let k = 0; k < 15; k++) {
        g.beginPath();
        for (let j = 0; j <= 96; j++) {
          const p = j / 96,
            a = ((i + p) * tau) / 3 + phi * 0.12,
            r =
              49 +
              exp * 78 +
              (0.37 + loss) * k * 4 +
              10 * Math.cos(a * 4 - phi) +
              loss * 53 * Math.sin(18 * p + k * 0.12);
          const x = Math.cos(a) * r * rx,
            y = Math.sin(a) * r;
          if (j) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.strokeStyle = inks[i];
        g.lineWidth = k === 0 ? 2 : 1;
        g.globalAlpha = (0.16 + loss * 0.41) * this.opacity[i];
        g.stroke();
      }
    }
    g.globalAlpha = 0.6;
    dot(0, 0, 1.6, '#f8ebc5');
    // The point reaches the site of the attack (radius 129) on the
    // scheduled block. No lottery, and no drawing of an undecided note.
    for (const a of this.frame?.flight ?? []) {
      const eta = a.at - now,
        angle = ((a.reed + 0.5) * tau) / 12 + phi * 0.12;
      const ink = inks[a.id],
        span = 182 * (1 - Math.exp(-eta / 35));
      g.strokeStyle = ink;
      for (let k = -2; k <= 2; k++) {
        g.beginPath();
        for (let i = 0; i <= 24; i++) {
          const u = i / 24,
            r = 129 + span * u;
          const b = angle + ((0.25 + 0.026 * k) * Math.sin(u * Math.PI) * span) / 182;
          const x = r * Math.cos(b) * rx,
            y = r * Math.sin(b);
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.globalAlpha = (a.id === 7 ? 0.44 : 0.26) / (1 + Math.abs(k));
        g.lineWidth = k ? 1 : 1.75;
        g.stroke();
      }
      const [x, y] = polar(angle, 129 + span);
      g.beginPath();
      g.arc(x, y, 3.8 + 5.4 * a.force, 0, tau);
      g.lineWidth = 1.65;
      g.globalAlpha = 0.91;
      g.stroke();
      if (a.id === 7) dot(x, y, 2.1, ink);
    }
    for (const a of this.pulses) {
      const age = (now - a.at) / 54,
        z = Math.sqrt(age),
        angle = ((a.reed + 0.5) * tau) / 12 + phi * 0.12;
      const [x, y] = polar(angle, a.kind === 'retient' ? 216 * (1 - z) : 129 + 212 * z);
      g.strokeStyle = inks[a.id];
      g.globalAlpha = 0.72 * (1 - age) ** 2;
      g.lineWidth = 1.4;
      g.beginPath();
      g.ellipse(x, y, (5 + 64 * z) * rx, 5 + 64 * z, -0.1, 0, tau);
      g.stroke();
      if (a.kind !== 'vide') dot(x, y, (2 + 5 * a.force) * (1 - age), inks[a.id]);
    }
    g.restore();
    // The wings are an unrolled negative: the last 5.56 s of prediction error.
    const row = this.history;
    g.lineWidth = 1.25;
    for (let off = 0; off < row.length; off++) {
      let f = row[row.length - 1 - off];
      let u = off / 139;
      for (let i = 0; i < 3; i++) {
        const x = 17 + u * 177,
          y = 191 + i * 156 + 27 * Math.sin(3 * u + i);
        let [pred, loss] = f.traces[i];
        g.globalAlpha = (0.15 + 0.66 * (1 - u)) * (f.away[i] ? 0.16 : 1);
        g.strokeStyle = inks[i];
        g.beginPath();
        g.moveTo(x, y - 38 * pred);
        g.lineTo(x, y + loss * 79 + 1.6);
        g.stroke();
        g.beginPath();
        g.moveTo(1280 - x, 720 - y - 69 * f.ear[i]);
        g.lineTo(1280 - x, 720 - y + 1.2);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
}
