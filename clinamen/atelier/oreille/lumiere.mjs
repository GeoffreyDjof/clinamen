import { W, H, MIC } from './feuille.mjs';
// One fixed rake of light. Signed height measurements on the camera lattice
// are interpolated, not invented from loudness or spectrum.
export function engrave(canvas, field) {
  const g = canvas.getContext('2d', { alpha: false }),
    w = canvas.width,
    h = canvas.height;
  g.fillStyle = '#111719';
  g.fillRect(0, 0, w, h);
  const grad = g.createRadialGradient(w * 0.49, h * 0.51, h * 0.08, w * 0.49, h * 0.51, w * 0.63);
  grad.addColorStop(0, '#2c3433');
  grad.addColorStop(1, '#0e1214');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  const dx = 34,
    dy = 25,
    amp = 0.085 * h;
  function lattice(u, n) {
    return u < 0.5 / n
      ? 2 * u * n - 1
      : u > 1 - 0.5 / n
        ? n - 1 + (u - 1 + 0.5 / n) * 2 * n
        : u * n - 0.5;
  }
  function z(u, v) {
    let x = lattice(u, W),
      y = lattice(v, H),
      px = Math.floor(x),
      py = Math.floor(y),
      fx = x - px,
      fy = y - py;
    function read(i, j) {
      return i < 0 || i >= W || j < 0 || j >= H ? 0 : (field?.[j * W + i] ?? 0);
    }
    return (
      (1 - fy) * ((1 - fx) * read(px, py) + fx * read(px + 1, py)) +
      fy * ((1 - fx) * read(px, py + 1) + fx * read(px + 1, py + 1))
    );
  }
  function loc(u, v, zz) {
    return [
      w * (0.5 + 0.78 * (u - 0.5) + 0.095 * (v - 0.5)),
      h * (0.52 + 0.63 * (v - 0.5) - 0.14 * (u - 0.5)) - amp * zz,
    ];
  }
  let grid = [];
  for (let j = 0; j <= dy; j++) {
    let row = [];
    for (let i = 0; i <= dx; i++) {
      let u = i / dx,
        v = j / dy,
        zz = z(u, v);
      row.push([...loc(u, v, zz), zz]);
    }
    grid.push(row);
  }
  const line = (p, q, ink, width) => {
    g.beginPath();
    g.strokeStyle = ink;
    g.lineWidth = width;
    g.moveTo(p[0], p[1]);
    g.lineTo(q[0], q[1]);
    g.stroke();
  };
  for (let j = 0; j < dy; j++)
    for (let i = 0; i < dx; i++) {
      let a = grid[j][i],
        b = grid[j][i + 1],
        c = grid[j + 1][i + 1],
        d = grid[j + 1][i];
      let slope = (b[2] - a[2]) * dx * 0.35 - (d[2] - a[2]) * dy * 0.8;
      let glint = Math.tanh(slope * 0.83),
        t = 0.5 + 0.5 * glint,
        brush = 2 * Math.sin(i * 0.62 + j * 5.2),
        r = 65 + 113 * t + brush,
        green = 82 + 65 * t + brush,
        blue = 84 + 32 * t + brush;
      let ink = `rgb(${r | 0} ${green | 0} ${blue | 0})`;
      g.beginPath();
      g.fillStyle = ink;
      g.strokeStyle = ink;
      g.lineWidth = 0.65;
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.lineTo(c[0], c[1]);
      g.lineTo(d[0], d[1]);
      g.closePath();
      g.fill();
      g.stroke();
      line(a, b, `rgba(246,219,168,${0.09 + 0.3 * t * t})`, 0.8);
      if (Math.abs(glint) > 0.45)
        line(
          [(a[0] + d[0]) * 0.5, (a[1] + d[1]) * 0.5],
          [(b[0] + c[0]) * 0.5, (b[1] + c[1]) * 0.5],
          `rgba(251,233,196,${0.35 * Math.abs(glint)})`,
          0.8,
        );
    }
  let u = ((MIC % W) + 0.5) / W,
    v = (((MIC / W) | 0) + 0.5) / H,
    [x, y] = loc(u, v, z(u, v));
  g.strokeStyle = '#263a3c';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(x, y, Math.max(3, w * 0.0042), 0, Math.PI * 2);
  g.stroke();
  g.beginPath();
  g.moveTo(x - 3, y);
  g.lineTo(x + 3, y);
  g.stroke();
}
