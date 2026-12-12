// « Le bois dort debout » — gravure vivante. Matière : le fil du bois (douze cordes gravées)
// s'écarte en œil de nœud autour du fruit qui joue. Rien ne bouge sans son ni intention.
const TAU = Math.PI * 2,
  FOND = '#090d12',
  CUIVRE = '#d9763a',
  IVOIRE = '#f4ecd8',
  MER = '#3fb8a0',
  BRAISE = '#8a3a22',
  NOIR = '#020304';
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const m12 = (n) => ((n % 12) + 12) % 12;
// Corde vibrante de a vers b ajoutée au tracé courant : enveloppe en fuseau, `modes` ventres, phase `ph`.
const corde = (g, ax, ay, bx, by, amp, ph, modes) => {
  const dx = bx - ax,
    dy = by - ay,
    L = Math.hypot(dx, dy) || 1,
    nx = -dy / L,
    ny = dx / L;
  g.moveTo(ax, ay);
  for (let i = 1; i <= 16; i++) {
    const s = i / 16,
      o = amp * Math.sin(Math.PI * s) * Math.sin(modes * Math.PI * s + ph);
    g.lineTo(ax + dx * s + nx * o, ay + dy * s + ny * o);
  }
};

export class Gravure {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.m = new Map();
    this.ex = new Float32Array(12);
    this.k = new Float32Array(12); // excitation par corde ; 3 nœuds × (x, y, rayon, poids)
  }

  draw(f) {
    const g = this.g,
      W = this.c.width,
      H = this.c.height,
      u = Math.min(W, H) / 720,
      m = this.m,
      ex = this.ex,
      K = this.k;
    const t = f.t | 0,
      nuit = f.nuit | 0,
      nodes = f.nodes || [],
      links = f.links || [],
      field = f.field || [],
      ear = f.ear || [];
    const gestes = f.gestes || [],
      puls = f.pulsions || [],
      pend = f.pending || [];
    const rms = ear[3] || 0,
      flux = ear[4] || 0,
      cen = ear[5] || 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = FOND;
    g.fillRect(0, 0, W, H);
    g.lineCap = 'round';
    g.lineJoin = 'round';

    // Index des fruits, nœuds du bois (fruits en jeu ; à défaut la spore la plus forte, pour que la graine soit déjà un œil).
    m.clear();
    ex.fill(0);
    let nk = 0,
      seul = null;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      m.set(n.id, n);
      if (n.etat === 'jeu' && nk < 3) {
        const o = nk * 4;
        K[o] = n.x * W;
        K[o + 1] = n.y * H;
        K[o + 2] = u * (46 + 130 * rms + 60 * (puls[nk] || 0));
        K[o + 3] = 0.7 + 0.6 * n.force;
        nk++;
      } else if (n.etat === 'veille' && (!seul || n.force > seul.force)) seul = n;
    }
    const nj = nk;
    if (!nk && seul) {
      K[0] = seul.x * W;
      K[1] = seul.y * H;
      K[2] = u * (30 + 60 * rms);
      K[3] = 0.35;
      nk = 1;
    }
    for (let i = 0; i < gestes.length; i++) {
      const q = gestes[i],
        r = m12(q.reed | 0),
        v = (q.force || 0) * Math.max(0, 1 - (t - q.t) / 32);
      if (v > ex[r]) ex[r] = v;
    }

    // Le fil du bois : 12 cordes × 3 tailles ; chaque nuit incline la planche, chaque geste blanchit sa corde (invité compris).
    const pente = Math.sin(nuit * 2.399) * 0.05 * H,
      pas = (H * 0.84) / 12;
    for (let i = 0; i < 12; i++) {
      const a = field[i] || 0,
        e = ex[i],
        w = t * (0.22 + i * 0.035) + nuit;
      g.beginPath();
      for (let s = 0; s < 3; s++) {
        const y0 = H * 0.08 + pas * (i + (s + 0.5) / 3),
          amp = a * H * 0.11 * Math.cos(w + s * 2.1);
        for (let j = 0; j <= 64; j++) {
          const xn = j / 64,
            x = xn * W;
          let y = y0 + (xn - 0.5) * pente + amp * Math.sin(Math.PI * xn * ((i % 4) + s + 1));
          for (let k = 0; k < nk; k++) {
            const o = k * 4,
              dx = x - K[o],
              dy = y0 - K[o + 1],
              R = K[o + 2];
            y +=
              (((K[o + 3] * 0.55 * R * dy) / (Math.abs(dy) + 5 * u)) * R * R) /
              (dx * dx + dy * dy + R * R);
          }
          if (j) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
      }
      g.strokeStyle = e > 0.02 ? IVOIRE : i % 4 === 3 ? CUIVRE : MER;
      g.globalAlpha = Math.min(0.9, 0.17 + 1.5 * a + 0.8 * e);
      g.lineWidth = u * (0.8 + 2.2 * e + 1.5 * a);
      g.stroke();
    }

    if (f.amande) {
      const alpha = nj ? Math.max(0, 1 - f.t / 45) : 1;
      const R = Math.min(H * 0.405, W * 0.28) * (0.32 + 0.68 * alpha);
      if (alpha > 0) amande(g, seul?.x * W || K[0], seul?.y * H || K[1], R, f.amande, alpha);
    }
    // Enracinement : tout fruit éveillé une fois descend une racine qui s'allonge avec l'âge et ploie avec sa corde.
    g.beginPath();
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.etat === 'veille') continue;
      const x = n.x * W,
        y = n.y * H,
        L = u * (12 + 90 * Math.min(1, n.age / 900)) * (n.etat === 'fin' ? 0.5 : 1);
      const b =
        (hash(n.id) - 0.5) * 26 * u + (field[m12(n.id)] || 0) * 60 * u * Math.sin(t * 0.5 + n.id);
      g.moveTo(x, y);
      g.quadraticCurveTo(x + b, y + L * 0.5, x + b * 0.4, y + L);
      g.moveTo(x + b * 0.62, y + L * 0.6);
      g.lineTo(x + b * 1.6 + 5 * u, y + L * 0.92);
    }
    g.strokeStyle = CUIVRE;
    g.globalAlpha = 0.38;
    g.lineWidth = u;
    g.stroke();

    // Liens : cordes d'ivoire, droites dans le silence, vibrantes selon leur corde et la proximité du jeu.
    g.beginPath();
    for (let i = 0; i < links.length; i++) {
      const l = links[i],
        a = m.get(l.a),
        b = m.get(l.b);
      if (!a || !b || l.greffe) continue;
      const hot = a.etat === 'jeu' || b.etat === 'jeu' ? 1 : 0;
      corde(
        g,
        a.x * W,
        a.y * H,
        b.x * W,
        b.y * H,
        u * (50 * (field[m12(l.a + l.b)] || 0) + 14 * hot * rms),
        t * 0.9 + i,
        2 + (i % 3),
      );
    }
    g.strokeStyle = IVOIRE;
    g.globalAlpha = 0.3 + 0.4 * rms;
    g.lineWidth = u * 1.1;
    g.stroke();

    // Greffes : deux brins tressés cuivre / vert de mer, et la chambre partagée au milieu, qui s'ouvre avec le son.
    for (let i = 0; i < links.length; i++) {
      const l = links[i],
        a = m.get(l.a),
        b = m.get(l.b);
      if (!a || !b || !l.greffe) continue;
      const ax = a.x * W,
        ay = a.y * H,
        bx = b.x * W,
        by = b.y * H,
        vivant = a.etat === 'jeu' && b.etat === 'jeu',
        v = vivant ? Math.tanh(5 * f.croisement) : 0,
        amp = u * (5 + 60 * v),
        ph = i * 1.7 + 8 * v * Math.sin(t * 0.7);
      g.globalAlpha = vivant ? 0.95 : 0.18;
      g.lineWidth = u * (vivant ? 2.3 : 1);
      g.beginPath();
      corde(g, ax, ay, bx, by, amp, ph, 3);
      g.strokeStyle = CUIVRE;
      g.stroke();
      g.beginPath();
      corde(g, ax, ay, bx, by, -amp, ph, 3);
      g.strokeStyle = MER;
      g.stroke();
      if (!vivant || !v) continue;
      g.beginPath();
      g.ellipse(
        (ax + bx) / 2,
        (ay + by) / 2,
        u * (11 + 40 * v),
        u * (6 + 22 * v),
        Math.atan2(by - ay, bx - ax),
        0,
        TAU,
      );
      g.fillStyle = FOND;
      g.globalAlpha = 0.55;
      g.fill();
      g.strokeStyle = IVOIRE;
      g.globalAlpha = 0.85;
      g.lineWidth = u * 1.2;
      g.stroke();
    }

    // Spores dormantes : petit anneau d'ivoire sur sa tige — le bois dort debout ; elles respirent avec le rms.
    g.beginPath();
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.etat !== 'veille') continue;
      const x = n.x * W,
        y = n.y * H,
        r = u * (2.6 + 2.5 * n.force + 2 * rms);
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, TAU);
      g.moveTo(x, y + r);
      g.lineTo(x, y + r + u * (5 + 6 * n.force));
    }
    g.strokeStyle = IVOIRE;
    g.globalAlpha = 0.5;
    g.lineWidth = u * 1.1;
    g.stroke();

    // Ancêtres : cernes de cuivre entrouverts, un cerne de plus par tranche d'âge.
    g.beginPath();
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.etat !== 'trace') continue;
      const x = n.x * W,
        y = n.y * H,
        c = 1 + Math.min(3, (n.age / 300) | 0),
        a0 = hash(n.id) * TAU;
      for (let j = 0; j < c; j++) {
        const r = u * (4 + 4.5 * j + 3 * n.force);
        g.moveTo(x + r * Math.cos(a0 + j), y + r * Math.sin(a0 + j));
        g.arc(x, y, r, a0 + j, a0 + j + TAU * 0.82);
      }
    }
    g.strokeStyle = CUIVRE;
    g.globalAlpha = 0.7;
    g.lineWidth = u * 1.2;
    g.stroke();

    // Extinctions (noircissement, halo de braise qui s'érode avec l'âge) puis les corps qui jouent, par-dessus tout.
    let kj = 0;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i],
        x = n.x * W,
        y = n.y * H,
        a0 = hash(n.id) * TAU;
      if (n.etat === 'fin') {
        const r = u * (5 + 7 * n.force);
        g.globalAlpha = 1;
        g.fillStyle = NOIR;
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
        g.globalAlpha = 0.65;
        g.strokeStyle = BRAISE;
        g.lineWidth = u * 1.4;
        g.beginPath();
        g.arc(x, y, r + 2 * u, a0, a0 + TAU * Math.max(0.12, 1 - n.age / 600));
        g.stroke();
      } else if (n.etat === 'jeu') {
        const p = puls[kj++] || 0,
          R = u * (60 + 170 * rms + 80 * p),
          gr = g.createRadialGradient(x, y, 0, x, y, R);
        gr.addColorStop(0, 'rgba(244,236,216,.95)');
        gr.addColorStop(0.1, 'rgba(217,118,58,.6)');
        gr.addColorStop(0.4, 'rgba(217,118,58,.12)');
        gr.addColorStop(1, 'rgba(63,184,160,0)');
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.55 + 0.45 * n.force;
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, R, 0, TAU);
        g.fill();
        g.beginPath(); // douze coups de burin, un par corde
        for (let j = 0; j < 12; j++) {
          const an = a0 + (j / 12) * TAU,
            r1 = u * (33 + 21 * flux),
            r2 = r1 + u * (6 + 300 * (field[j] || 0) + 40 * ex[j]),
            cs = Math.cos(an),
            sn = Math.sin(an);
          g.moveTo(x + cs * r1, y + sn * r1);
          g.lineTo(x + cs * r2, y + sn * r2);
        }
        g.strokeStyle = IVOIRE;
        g.globalAlpha = 0.9;
        g.lineWidth = u * 1.5;
        g.stroke();
        g.beginPath(); // trois anneaux que la tension de la main referme
        for (let j = 0; j < 3; j++) {
          const r = u * (10 + 9 * j) * (1 + 0.7 * flux),
            s0 = cen * TAU + j * 2.1 + a0;
          g.moveTo(x + r * Math.cos(s0), y + r * Math.sin(s0));
          g.arc(x, y, r, s0, s0 + TAU * (0.3 + 0.7 * p));
        }
        g.strokeStyle = MER;
        g.lineWidth = u * 2;
        g.stroke();
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
        g.fillStyle = IVOIRE;
        g.beginPath();
        g.arc(x, y, u * (4 + 6 * n.force + 5 * (ear[0] || 0)), 0, TAU);
        g.fill();
      }
    }

    // Gestes : onde de cuivre au lieu du contact, qui s'élargit et s'éteint en 32 trames.
    g.strokeStyle = CUIVRE;
    for (let i = 0; i < gestes.length; i++) {
      const q = gestes[i],
        n = m.get(q.id),
        k = (t - q.t) / 32;
      if (!n || k < 0 || k > 1) continue;
      const fo = q.force || 0;
      g.globalAlpha = (1 - k) * (1 - k);
      g.lineWidth = u * (1 + 3 * fo * (1 - k));
      g.beginPath();
      g.arc(n.x * W, n.y * H, u * (9 + 80 * k * (0.4 + fo)), 0, TAU);
      g.stroke();
    }

    // Intentions : trois griffes d'ivoire se resserrent sur le point visé ; un grain de cuivre quitte le foyer vers lui.
    for (let i = 0; i < pend.length; i++) {
      const q = pend[i],
        n = m.get(q.id);
      if (!n) continue;
      const d = Math.min(1, Math.max(0, q.dans / 100)),
        x = n.x * W,
        y = n.y * H,
        r = u * (7 + 85 * d),
        s0 = ((q.reed | 0) / 12) * TAU + d * 4,
        fo = q.force || 0;
      g.globalAlpha = (1 - d) * (0.35 + 0.65 * fo);
      g.strokeStyle = IVOIRE;
      g.lineWidth = u * 1.3;
      g.beginPath();
      for (let j = 0; j < 3; j++) {
        const s = s0 + (j * TAU) / 3;
        g.moveTo(x + r * Math.cos(s), y + r * Math.sin(s));
        g.arc(x, y, r, s, s + 0.7);
      }
      g.stroke();
      if (nj) {
        g.fillStyle = CUIVRE;
        g.globalAlpha = 0.9;
        g.beginPath();
        g.arc(K[0] + (x - K[0]) * (1 - d), K[1] + (y - K[1]) * (1 - d), u * (1.6 + 3 * fo), 0, TAU);
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }
}

// Une coupe dans la graine : la forme dépend du fruit, jamais d'un arbre
// fictif. Six plis par anneau, une étamine par contact encore en route.
function amande(g, x, y, R, fruit, ouverture) {
  const { gestes, traces } = fruit;
  const pli = Array.from(
    { length: 6 },
    (_, k) => traces.reduce((s, v) => s + v[k] / 127, 0) / Math.max(1, traces.length),
  );
  const pente = gestes.reduce((s, q) => s + (q.reed - 5.5) * q.force, 0) / (gestes.length || 1);
  g.save();
  g.translate(x, y);
  g.rotate(-0.16 + 0.027 * pente);
  g.scale(R, R);
  const lueur = g.createRadialGradient(0, 0, 0.03, 0, 0, 1.9);
  lueur.addColorStop(0, '#ffb85a66');
  lueur.addColorStop(0.28, '#ae452e30');
  lueur.addColorStop(0.65, '#166a6327');
  lueur.addColorStop(1, '#166a6300');
  g.globalAlpha = ouverture;
  g.fillStyle = lueur;
  g.fillRect(-2, -2, 4, 4);
  const n = 96;
  for (let i = 0; i < 42; i++) {
    const p = (i + 0.5) / 42;
    g.beginPath();
    for (let j = 0; j <= n; j++) {
      const a = (TAU * j) / n,
        k = Math.floor((6 * j) / n),
        u = (6 * j) / n - k;
      const charge = (1 - u) * pli[k % 6] + u * pli[(k + 1) % 6];
      const r =
        (0.15 + 0.85 * p) *
        (1 + 0.18 * charge + 0.065 * Math.sin(5 * a + 7 * p) + 0.04 * Math.sin(11 * a - 5 * p));
      const X = 1.48 * r * Math.cos(a) - 0.36 * p * Math.sin(a),
        Y = 0.89 * r * Math.sin(a) + 0.11 * Math.sin(3 * a) * p;
      if (j) g.lineTo(X, Y);
      else g.moveTo(X, Y);
    }
    g.closePath();
    g.globalAlpha = ouverture * (i % 7 === 0 ? 0.89 : 0.14 + 0.25 * hash(i));
    g.strokeStyle = i % 7 === 0 ? IVOIRE : p < 0.46 ? CUIVRE : MER;
    g.lineWidth = i % 7 === 0 ? 0.008 : 0.005;
    g.stroke();
  }
  for (let i = 0; i < gestes.length; i++) {
    const q = gestes[i],
      a = TAU * (q.reed / 12 + 0.024 * i),
      r = 0.49 + 0.46 * q.force;
    const X = 1.31 * r * Math.cos(a),
      Y = 0.89 * r * Math.sin(a);
    g.globalAlpha = ouverture;
    g.strokeStyle = q.kind === 'retient' ? CUIVRE : MER;
    g.lineWidth = 0.012;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(X * 0.2 + 0.22 * Math.sin(q.at), Y * 0.91, X, Y);
    g.stroke();
    g.beginPath();
    g.arc(X, Y, 0.033 + 0.028 * q.force, 0, TAU);
    g.fillStyle = q.kind === 'retient' ? NOIR : IVOIRE;
    g.fill();
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, 0.055, 0, TAU);
  g.fillStyle = IVOIRE;
  g.fill();
  g.restore();
}
