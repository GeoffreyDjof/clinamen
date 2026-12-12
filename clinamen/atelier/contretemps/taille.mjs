export function graver(ctx, w, h, frames) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#eee7d6";
  ctx.fillRect(0, 0, w, h);
  ctx.setTransform(w, 0, 0, h * .465, w / 2, h / 2);

  const N = 216, pas = 1 / Math.max(48, Math.min(156, w / 3.2));
  const { sin, cos, exp, tanh, max } = Math;
  const profil = [];
  for (let i = 0; i <= N; i++) {
    const u = 2 * i / N - 1;
    let a = 0, b = 0, c = 0;
    for (let j = 0; j < frames.length; j++) {
      const f = frames[frames.length - 1 - j], t = j / 125;
      const r = .052 + .075 * t, vie = (1 - t) ** 2;
      const x = vie * exp(-(((u + .94 * t) / r) ** 2));
      const y = vie * exp(-(((u - .94 * t) / r) ** 2));
      const [m, g] = f.mains;
      a += x * (.095 * f.oreille[0] + (m < 0 ? 0 : .38 + .13 * m));
      b += y * (.095 * f.oreille[1] + (g < 0 ? 0 : .38 + .13 * g));
      if (f.coupe) c += .13 * (x + y);
    }
    profil.push([u, tanh(a), tanh(b), tanh(c)]);
  }

  function taille(bords) {
    ctx.beginPath();
    for (let i = 0; i <= N; i++) ctx.lineTo(bords[i][0], 2 * i / N - 1);
    for (let i = N; i >= 0; i--) ctx.lineTo(bords[i][1], 2 * i / N - 1);
    ctx.closePath();
    ctx.fill();
  }

  for (const s of [-1, 1]) {
    const rive = profil.map(([u, a, b, c]) => {
      const autre = s < 0 ? b : a, soi = s < 0 ? a : b;
      const pli = -.123 * sin(3.64 * u) + .014 * sin(7.1 * u);
      const blanc = .058 + .052 * u * u + .69 * u ** 6;
      const prise = .023 * soi - .055 * autre + .067 * c;
      return [u, pli + s * blanc, prise, autre, c];
    });

    ctx.fillStyle = "#1c1b18";
    for (let k = 0; k * pas < .84; k++) {
      const d = k * pas, grain = sin(73.71 * k + 5.3 * s);
      taille(rive.map(([u, x, p]) => {
        const pente = 1 + .29 * s * u + .12 * cos(5 * u + 3 * d);
        const fil = .13 * sin(13 * u + k * 2.39) + .047 * sin(51 * u + k);
        const bord = x + s * (d * pente + p * exp(-6 * d) + pas * fil);
        const noir = .96 - .83 * d + .27 * sin(21 * d + 4 * s * u);
        const morsure = .31 * grain + .17 * cos(8 * u + k * 1.73);
        return [bord, bord + s * pas * pente * max(.025, noir + morsure)];
      }));
    }

    ctx.fillStyle = "#db361e";
    taille(rive.map(([u, x, p, autre, c]) => {
      const q = max(0, 1 - ((u - s * .245) / .385) ** 2);
      const pointe = x + s * (p - .006 - .01 * q);
      return [pointe, pointe - s * q ** 1.4 * (.014 + .009 * autre) * (1 - c)];
    }));
  }
  ctx.restore();
}
