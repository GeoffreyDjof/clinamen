// Moteur tactile pur & déterministe (zéro DOM, zéro Math.random) :
// 1. ExtracteurTremblement : sépare la trajectoire intentionnelle (passe-bas 2 pôles 1,6 Hz)
//    du tremblement fin (> 2,8 Hz) qui devient un clinamen doré.
// 2. GrilleTuringSpectrale : réaction-diffusion Gray-Scott 32×18 couplée au spectre audio (zéro readPixels).
// 3. SystemeTactile : 5 gestes abstraits (caresse/turbulence, chaleur Boltzmann, puits/fronde,
//    fente/mitose contrapuntique, dilatation spectrale α & torsion) + tremblement.

export const PHI = 1.618033988749895;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Sépare la position intentionnelle lissée (passe-bas 2 pôles à 1,6 Hz)
 * du tremblement haute fréquence (passe-haut 3 pôles à 2,8 Hz + détecteur d'enveloppe).
 */
export class ExtracteurTremblement {
  constructor({
    fcBas = 1.6,
    fcHaut = 2.8,
    attaque = 0.06,
    relache = 0.24,
    seuilBruit = 0.0014,
    gain = 92,
  } = {}) {
    this.fcBas = fcBas;
    this.fcHaut = fcHaut;
    this.attaque = attaque;
    this.relache = relache;
    this.seuilBruit = seuilBruit;
    this.gain = gain;
    this.reinitialiser(0.5, 0.5);
  }

  reinitialiser(nx = 0.5, ny = 0.5) {
    this.nxLisse = nx;
    this.nyLisse = ny;
    this._lp1x = nx;
    this._lp1y = ny;
    this._hp1x = nx;
    this._hp1y = ny;
    this._hp2x = 0;
    this._hp2y = 0;
    this._hp3x = 0;
    this._hp3y = 0;
    this.residuX = 0;
    this.residuY = 0;
    this.enveloppe = 0;
    this.tremblement = 0;
    this._age = 0;
  }

  mettreAJour(nx, ny, dt) {
    const pas = clamp(Number.isFinite(dt) ? dt : 1 / 60, 1e-4, 0.1);
    this._age += pas;

    // 1. Passe-bas 2 pôles en cascade pour la position macro intentionnelle
    const aBas = 1 - Math.exp(-2 * Math.PI * this.fcBas * pas);
    this._lp1x += (nx - this._lp1x) * aBas;
    this._lp1y += (ny - this._lp1y) * aBas;
    this.nxLisse += (this._lp1x - this.nxLisse) * aBas;
    this.nyLisse += (this._lp1y - this.nyLisse) * aBas;

    // 2. Passe-haut 3 pôles en cascade (rejette les glissandos lents et les rampes linéaires)
    const aHaut = 1 - Math.exp(-2 * Math.PI * this.fcHaut * pas);
    this._hp1x += (nx - this._hp1x) * aHaut;
    this._hp1y += (ny - this._hp1y) * aHaut;
    const h1x = nx - this._hp1x;
    const h1y = ny - this._hp1y;

    this._hp2x += (h1x - this._hp2x) * aHaut;
    this._hp2y += (h1y - this._hp2y) * aHaut;
    const h2x = h1x - this._hp2x;
    const h2y = h1y - this._hp2y;

    this._hp3x += (h2x - this._hp3x) * aHaut;
    this._hp3y += (h2y - this._hp3y) * aHaut;
    const h3x = h2x - this._hp3x;
    const h3y = h2y - this._hp3y;

    this.residuX = h3x;
    this.residuY = h3y;

    // 3. Détecteur d'enveloppe asymétrique (attaque 60 ms, relâche 240 ms)
    const mag = Math.hypot(h3x, h3y);
    const kEnv = mag > this.enveloppe
      ? 1 - Math.exp(-pas / this.attaque)
      : 1 - Math.exp(-pas / this.relache);
    this.enveloppe += (mag - this.enveloppe) * kEnv;

    const amorce = clamp(this._age / 0.08, 0, 1);
    const brut = Math.max(0, this.enveloppe - this.seuilBruit) * this.gain * amorce;
    this.tremblement = clamp(Math.tanh(brut), 0, 1);

    return {
      nxLisse: this.nxLisse,
      nyLisse: this.nyLisse,
      tremblement: this.tremblement,
      residuX: this.residuX,
      residuY: this.residuY,
    };
  }
}

/**
 * Grille CPU Gray-Scott basse résolution (32×18 = 576 cellules) couplée en temps réel
 * à la synthèse spectrale, sans jamais provoquer de stall gl.readPixels().
 */
export class GrilleTuringSpectrale {
  constructor({
    largeur = 32,
    hauteur = 18,
    Du = 0.16,
    Dv = 0.08,
    feed = 0.037,
    kill = 0.060,
  } = {}) {
    this.largeur = largeur;
    this.hauteur = hauteur;
    this.taille = largeur * hauteur;
    this.Du = Du;
    this.Dv = Dv;
    this.feed = feed;
    this.kill = kill;

    this.u = new Float32Array(this.taille);
    this.v = new Float32Array(this.taille);
    this._uNext = new Float32Array(this.taille);
    this._vNext = new Float32Array(this.taille);

    this.reinitialiserGerme();
  }

  reinitialiserGerme() {
    this.u.fill(1.0);
    this.v.fill(0.0);
    // Trois germes organiques déterministes près du centre pour amorcer la floraison
    this.deposerCatalyseur(0.5, 0.5, 0.09, 0.82);
    this.deposerCatalyseur(0.41, 0.47, 0.065, 0.68);
    this.deposerCatalyseur(0.59, 0.53, 0.065, 0.68);
  }

  deposerCatalyseur(nx, ny, rayon = 0.085, dose = 0.85) {
    const w = this.largeur;
    const h = this.hauteur;
    const cx = clamp(nx, 0, 1) * (w - 1);
    const cy = clamp(ny, 0, 1) * (h - 1);
    const rX = Math.max(1.25, rayon * w);
    const rY = Math.max(1.25, rayon * h * (w / h) * 0.72);
    const d = clamp(dose, 0.05, 1.0);

    const x0 = Math.max(0, Math.floor(cx - rX));
    const x1 = Math.min(w - 1, Math.ceil(cx + rX));
    const y0 = Math.max(0, Math.floor(cy - rY));
    const y1 = Math.min(h - 1, Math.ceil(cy + rY));

    for (let y = y0; y <= y1; y++) {
      const dy = (y - cy) / rY;
      for (let x = x0; x <= x1; x++) {
        const dx = (x - cx) / rX;
        const r2 = dx * dx + dy * dy;
        if (r2 > 1.0) continue;
        const idx = y * w + x;
        const wgt = (1 - r2) * d;
        this.v[idx] = clamp(Math.max(this.v[idx], 0.28 + 0.62 * wgt), 0, 1);
        this.u[idx] = clamp(this.u[idx] * (1 - 0.52 * wgt), 0, 1);
      }
    }
  }

  pas(dt = 1 / 60, { feed = this.feed, kill = this.kill, vitesse = 1.0 } = {}) {
    const w = this.largeur;
    const h = this.hauteur;
    const f = clamp(feed, 0.015, 0.085);
    const k = clamp(kill, 0.042, 0.078);
    const Du = this.Du;
    const Dv = this.Dv;
    const pasSec = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0.001, 0.08);
    const nbSousPas = Math.max(1, Math.min(4, Math.round(pasSec * 120 * clamp(vitesse, 0.25, 2.0))));
    const dtSim = 0.85;

    for (let s = 0; s < nbSousPas; s++) {
      const u = this.u;
      const v = this.v;
      const uN = this._uNext;
      const vN = this._vNext;

      for (let y = 0; y < h; y++) {
        const ym = y > 0 ? y - 1 : 0;
        const yp = y < h - 1 ? y + 1 : h - 1;
        const row = y * w;
        const rowM = ym * w;
        const rowP = yp * w;

        for (let x = 0; x < w; x++) {
          const xm = x > 0 ? x - 1 : 0;
          const xp = x < w - 1 ? x + 1 : w - 1;
          const idx = row + x;
          const uc = u[idx];
          const vc = v[idx];

          // Laplacien isotrope 9 points (somme des poids = 0)
          const lapU =
            0.2 * (u[row + xm] + u[row + xp] + u[rowM + x] + u[rowP + x]) +
            0.05 * (u[rowM + xm] + u[rowM + xp] + u[rowP + xm] + u[rowP + xp]) -
            uc;
          const lapV =
            0.2 * (v[row + xm] + v[row + xp] + v[rowM + x] + v[rowP + x]) +
            0.05 * (v[rowM + xm] + v[rowM + xp] + v[rowP + xm] + v[rowP + xp]) -
            vc;

          const uvv = uc * vc * vc;
          let nu = uc + (Du * lapU - uvv + f * (1 - uc)) * dtSim;
          let nv = vc + (Dv * lapV + uvv - (f + k) * vc) * dtSim;

          if (!Number.isFinite(nu)) nu = 1.0;
          if (!Number.isFinite(nv)) nv = 0.0;
          uN[idx] = clamp(nu, 0, 1);
          vN[idx] = clamp(nv, 0, 1);
        }
      }

      // Échange des tampons
      this.u = uN;
      this.v = vN;
      this._uNext = u;
      this._vNext = v;
    }
  }

  profilSpectral(nbPartiels = 16) {
    const n = Math.max(1, Math.floor(nbPartiels));
    const poids = new Float32Array(n);
    const w = this.largeur;
    const h = this.hauteur;
    const v = this.v;

    let sommeV = 0;
    let sommeX = 0;
    let sommeGrad = 0;

    for (let y = 0; y < h; y++) {
      const row = y * w;
      const rowM = Math.max(0, y - 1) * w;
      for (let x = 0; x < w; x++) {
        const val = v[row + x];
        sommeV += val;
        sommeX += val * (x / Math.max(1, w - 1));
        const gx = Math.abs(val - v[row + Math.max(0, x - 1)]);
        const gy = Math.abs(val - v[rowM + x]);
        sommeGrad += gx + gy;
      }
    }

    const activiteMoyenne = clamp(sommeV / this.taille, 0, 1);
    const rugositeChimique = clamp((sommeGrad / this.taille) * 3.8, 0, 1);
    const barycentreX = sommeV > 1e-6 ? clamp(sommeX / sommeV, 0, 1) : 0.5;

    // Projeter les colonnes sur les nbPartiels bandes (densité + relief vertical)
    let maxBande = 0;
    for (let b = 0; b < n; b++) {
      const fx0 = (b / n) * w;
      const fx1 = ((b + 1) / n) * w;
      const x0 = Math.floor(fx0);
      const x1 = Math.max(x0 + 1, Math.min(w, Math.ceil(fx1)));
      let acc = 0;
      let grad = 0;
      let cnt = 0;
      for (let x = x0; x < x1; x++) {
        for (let y = 0; y < h; y++) {
          const val = v[y * w + x];
          acc += val;
          if (y > 0) grad += Math.abs(val - v[(y - 1) * w + x]);
          cnt++;
        }
      }
      const energie = cnt > 0 ? (acc / cnt) * 1.85 + (grad / cnt) * 2.4 : 0;
      poids[b] = energie;
      if (energie > maxBande) maxBande = energie;
    }

    const norm = Math.max(0.28, maxBande);
    for (let b = 0; b < n; b++) {
      const brut = poids[b] / norm;
      // Garder une assise douce pour ne jamais couper brutalement la fondamentale
      const plancher = b === 0 ? 0.35 : 0.08;
      poids[b] = clamp(plancher + (1 - plancher) * brut, 0.05, 1.0);
    }

    return {
      poids,
      activiteMoyenne,
      rugositeChimique,
      barycentreX,
    };
  }
}

/**
 * Orchestre le multi-pointeur et les 5 gestes abstraits de CLINAMEN :
 * 1. Caresse laminaire / Rebrousse-poil (Kolmogorov)
 * 2. Chaleur de Boltzmann (immobilité > 0,22 s)
 * 3. Puits de gravité (> 0,85 s) & Fronde harmonique au relâchement
 * 4. Fente / Mitose contrapuntique (balayage rapide >= 0,30 en < 0,42 s)
 * 5. Dilatation spectrale α & torsion (pincement 2 doigts ou molette)
 * + Tremblement → Clinamen (via ExtracteurTremblement)
 */
export class SystemeTactile {
  constructor({ alphaInitial = 1.0 } = {}) {
    this.alphaInitial = clamp(alphaInitial, 0.65, 1.95);
    this.reinitialiser();
  }

  reinitialiser() {
    this.pointeurs = new Map();
    this.alpha = this.alphaInitial;
    this._alphaBrut = this.alpha;
    this.torsion = 0;
    this.laminarite = 0;
    this.turbulence = 0;
    this.chaleur = 0;
    this.masseGravite = 0;
    this.tremblement = 0;

    this.nx = 0.5;
    this.ny = 0.5;
    this.nxLisse = 0.5;
    this.nyLisse = 0.5;
    this.vx = 0;
    this.vy = 0;

    this._fente = null;
    this._fenteNouvelle = false;
    this._dernierTempsFente = -10;
    this._frondeEnAttente = null;
    this._ageDerniereFronde = 10;

    this._pinchDistRef = null;
    this._pinchAlphaRef = this._alphaBrut;
    this._pinchAnglePrec = null;
    this._pinchAngleCumul = 0;
    this._dilatationRecente = 0;
  }

  _aimanterAlpha(brut) {
    const a = clamp(brut, 0.65, 1.95);
    // Attraction magnétique douce vers l'octave harmonique (1,0) et le nombre d'or (φ)
    const ancres = [1.0, PHI];
    for (const ancre of ancres) {
      const ecart = a - ancre;
      if (Math.abs(ecart) < 0.032) {
        return ancre + ecart * 0.45;
      }
    }
    return a;
  }

  pointerDown(id, nx, ny, t = 0) {
    const x = clamp(nx, 0, 1);
    const y = clamp(ny, 0, 1);
    const extracteur = new ExtracteurTremblement();
    extracteur.reinitialiser(x, y);

    this.pointeurs.set(id, {
      id,
      nx: x,
      ny: y,
      nx0: x,
      ny0: y,
      nxLissePrec: x,
      nyLissePrec: y,
      t0: t,
      tDernier: t,
      nxDerniereMesure: x,
      nyDerniereMesure: y,
      dernierExtracteurT: t,
      vx: 0,
      vy: 0,
      vitesseMax: 0,
      distParcourue: 0,
      tempsImmobile: 0,
      masseGravite: 0,
      aFendu: false,
      extracteur,
    });

    if (this.pointeurs.size === 1) {
      this.nx = x;
      this.ny = y;
      this.nxLisse = x;
      this.nyLisse = y;
    } else if (this.pointeurs.size === 2) {
      this._initPincement();
    }
  }

  _initPincement() {
    const it = this.pointeurs.values();
    const a = it.next().value;
    const b = it.next().value;
    if (!a || !b) return;
    this._pinchDistRef = Math.max(0.04, Math.hypot(b.nx - a.nx, b.ny - a.ny));
    this._pinchAlphaRef = this._alphaBrut;
    this._pinchAnglePrec = Math.atan2(b.ny - a.ny, b.nx - a.nx);
    this._pinchAngleCumul = 0;
  }

  _verifierFente(p, t) {
    if (p.aFendu) return;
    const duree = t - p.t0;
    if (duree <= 0 || duree >= 0.42) return;
    if (t - this._dernierTempsFente < 0.45) return;
    const dx = p.nx - p.nx0;
    const dy = p.ny - p.ny0;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.30) return;

    p.aFendu = true;
    this._dernierTempsFente = t;
    const nxPerp = -dy / dist;
    const nyPerp = dx / dist;
    this._fente = {
      x0: p.nx0,
      y0: p.ny0,
      x1: p.nx,
      y1: p.ny,
      nxPerp,
      nyPerp,
      force: clamp(p.vitesseMax / 2.6, 0.42, 1.0),
      vie: 3.4,
      age: 0,
    };
    this._fenteNouvelle = true;
  }

  pointerMove(id, nx, ny, t = 0) {
    const p = this.pointeurs.get(id);
    if (!p) return;

    const x = clamp(nx, 0, 1);
    const y = clamp(ny, 0, 1);
    const dtMove = t - p.tDernier;
    if (dtMove > 1e-4) {
      const dx = x - p.nxDerniereMesure;
      const dy = y - p.nyDerniereMesure;
      const dtClampe = clamp(dtMove, 1e-3, 0.1);
      const vxInst = dx / dtClampe;
      const vyInst = dy / dtClampe;
      p.vx = p.vx * 0.45 + vxInst * 0.55;
      p.vy = p.vy * 0.45 + vyInst * 0.55;
      const vit = Math.hypot(vxInst, vyInst);
      if (vit > p.vitesseMax) p.vitesseMax = vit;
      p.distParcourue += Math.hypot(dx, dy);

      const dtExt = t - p.dernierExtracteurT;
      if (dtExt > 1e-4) {
        p.extracteur.mettreAJour(x, y, dtExt);
        p.dernierExtracteurT = t;
      }
      p.tDernier = t;
      p.nxDerniereMesure = x;
      p.nyDerniereMesure = y;
    }

    p.nx = x;
    p.ny = y;

    if (this.pointeurs.size === 1) {
      this._verifierFente(p, t);
    } else if (this.pointeurs.size >= 2) {
      this._majPincement();
    }
  }

  _majPincement() {
    const it = this.pointeurs.values();
    const a = it.next().value;
    const b = it.next().value;
    if (!a || !b) return;
    if (this._pinchDistRef === null) {
      this._initPincement();
      return;
    }

    const dist = Math.max(0.03, Math.hypot(b.nx - a.nx, b.ny - a.ny));
    const ratio = dist / this._pinchDistRef;
    this._alphaBrut = clamp(this._pinchAlphaRef * Math.pow(ratio, 0.85), 0.65, 1.95);
    this.alpha = this._aimanterAlpha(this._alphaBrut);

    const ang = Math.atan2(b.ny - a.ny, b.nx - a.nx);
    let dAng = ang - this._pinchAnglePrec;
    if (dAng > Math.PI) dAng -= 2 * Math.PI;
    if (dAng < -Math.PI) dAng += 2 * Math.PI;
    this._pinchAnglePrec = ang;
    this._pinchAngleCumul += dAng;
    this.torsion = clamp(this._pinchAngleCumul / (Math.PI * 0.5), -1, 1);
    this._dilatationRecente = 0.65;
  }

  pointerUp(id, t = 0) {
    const p = this.pointeurs.get(id);
    if (!p) return;

    if (this.pointeurs.size === 1) {
      this._verifierFente(p, t);
    }

    if (p.masseGravite >= 0.32) {
      this._frondeEnAttente = {
        x: p.extracteur.nxLisse,
        y: p.extracteur.nyLisse,
        force: clamp(p.masseGravite, 0.32, 1.0),
        t,
      };
      this._ageDerniereFronde = 0;
    }

    const paire = this.pointeurs.keys();
    const dansPaire = paire.next().value === id || paire.next().value === id;
    this.pointeurs.delete(id);
    if (this.pointeurs.size < 2) {
      this._pinchDistRef = null;
      this._pinchAnglePrec = null;
    } else if (dansPaire) {
      this._initPincement();
      this.torsion = 0;
    }
  }

  molette(deltaY) {
    if (!Number.isFinite(deltaY) || deltaY === 0) return this.alpha;
    const pas = -clamp(deltaY, -160, 160) * 0.0012;
    this._alphaBrut = clamp(this._alphaBrut + pas, 0.65, 1.95);
    this.alpha = this._aimanterAlpha(this._alphaBrut);
    this._dilatationRecente = 0.65;
    return this.alpha;
  }

  pas(dt = 1 / 60, t = 0, fluxLocal = { vx: 0, vy: -1 }) {
    const h = clamp(Number.isFinite(dt) ? dt : 1 / 60, 1e-4, 0.1);
    this._ageDerniereFronde += h;
    this._dilatationRecente = Math.max(0, this._dilatationRecente - h);

    // Vieillir la fente active
    let fenteCourante = null;
    if (this._fente) {
      if (this._fenteNouvelle) {
        fenteCourante = { ...this._fente, nouvelle: true };
        this._fenteNouvelle = false;
      } else {
        this._fente.age += h;
        if (this._fente.age >= this._fente.vie) {
          this._fente = null;
        } else {
          fenteCourante = { ...this._fente, nouvelle: false };
        }
      }
    }

    // Consommer l'événement one-shot de fronde
    const fronde = this._frondeEnAttente;
    this._frondeEnAttente = null;

    const nb = this.pointeurs.size;
    const fNorm = Math.hypot(fluxLocal.vx || 0, fluxLocal.vy || -1) || 1;
    const fx = (fluxLocal.vx || 0) / fNorm;
    const fy = (fluxLocal.vy ?? -1) / fNorm;

    if (nb === 0) {
      const decRapide = Math.exp(-h * 3.0);
      const decLent = Math.exp(-h * 1.8);
      this.laminarite *= decRapide;
      this.turbulence *= decRapide;
      this.chaleur *= decLent;
      this.masseGravite *= Math.exp(-h * 4.5);
      this.tremblement *= decRapide;
      this.torsion *= decRapide;
      this.vx *= decRapide;
      this.vy *= decRapide;
    } else {
      let maxTremb = 0;
      let maxImmobile = 0;
      let sumNx = 0;
      let sumNy = 0;
      let sumNxL = 0;
      let sumNyL = 0;
      let sumVx = 0;
      let sumVy = 0;
      let puitsCandidat = null;

      for (const p of this.pointeurs.values()) {
        // Si aucun pointerMove n'a mis à jour l'extracteur sur ce pas, le faire avancer en position tenue
        if (t - p.dernierExtracteurT > 1e-4) {
          p.extracteur.mettreAJour(p.nx, p.ny, h);
          p.dernierExtracteurT = t;
          p.vx *= Math.exp(-h * 10);
          p.vy *= Math.exp(-h * 10);
        }

        // Vitesse sur la position LISSÉE : une main qui tremble au repos reste immobile !
        const vitLissee = Math.hypot(
          p.extracteur.nxLisse - p.nxLissePrec,
          p.extracteur.nyLisse - p.nyLissePrec
        ) / h;
        p.nxLissePrec = p.extracteur.nxLisse;
        p.nyLissePrec = p.extracteur.nyLisse;

        if (vitLissee < 0.14 && nb === 1) {
          p.tempsImmobile += h;
        } else if (vitLissee > 0.24 || nb >= 2) {
          p.tempsImmobile = Math.max(0, p.tempsImmobile - h * 2.6);
        }

        p.masseGravite = p.tempsImmobile > 0.85
          ? clamp((p.tempsImmobile - 0.85) / 1.9, 0, 1)
          : Math.max(0, p.masseGravite - h * 2.5);

        if (p.extracteur.tremblement > maxTremb) maxTremb = p.extracteur.tremblement;
        if (p.tempsImmobile > maxImmobile) {
          maxImmobile = p.tempsImmobile;
          puitsCandidat = p;
        }

        sumNx += p.nx;
        sumNy += p.ny;
        sumNxL += p.extracteur.nxLisse;
        sumNyL += p.extracteur.nyLisse;
        sumVx += p.vx;
        sumVy += p.vy;
      }

      this.nx = sumNx / nb;
      this.ny = sumNy / nb;
      this.nxLisse = sumNxL / nb;
      this.nyLisse = sumNyL / nb;
      this.vx = sumVx / nb;
      this.vy = sumVy / nb;
      this.tremblement = maxTremb;

      // 1. Caresse laminaire vs Rebrousse-poil (en coordonnées monde où +Y est vers le haut, donc -vy écran)
      const pvxMonde = this.vx;
      const pvyMonde = -this.vy;
      const vitesse = Math.hypot(pvxMonde, pvyMonde);
      let cibleLam = 0;
      let cibleTurb = 0;
      if (vitesse > 0.08 && nb === 1) {
        const align = (pvxMonde * fx + pvyMonde * fy) / vitesse;
        const intensiteVit = clamp((vitesse - 0.06) / 0.55, 0, 1);
        if (align > 0.15) {
          cibleLam = clamp(align * intensiteVit, 0, 1);
        } else if (align < -0.15) {
          cibleTurb = clamp(-align * intensiteVit, 0, 1);
        }
      }
      const kFlux = 1 - Math.exp(-h * 6.5);
      this.laminarite += (cibleLam - this.laminarite) * kFlux;
      this.turbulence += (cibleTurb - this.turbulence) * kFlux;

      // 2. Chaleur de Boltzmann (immobilité > 0,22 s)
      const cibleChaleur = maxImmobile > 0.22 ? clamp((maxImmobile - 0.22) / 1.15, 0, 1) : 0;
      const kChal = cibleChaleur > this.chaleur
        ? 1 - Math.exp(-h * 5.0)
        : 1 - Math.exp(-h * 2.4);
      this.chaleur += (cibleChaleur - this.chaleur) * kChal;

      // 3. Puits de gravité (immobilité > 0,85 s)
      const cibleGrav = puitsCandidat ? puitsCandidat.masseGravite : 0;
      const kGrav = 1 - Math.exp(-h * 4.5);
      this.masseGravite += (cibleGrav - this.masseGravite) * kGrav;

      if (nb < 2) {
        this.torsion *= Math.exp(-h * 3.2);
      }
    }

    const dilatationActive = nb >= 2 || this._dilatationRecente > 0.05;
    let gesteDominant = 'repos';
    if (fenteCourante && fenteCourante.age < 0.85) {
      gesteDominant = 'mitose';
    } else if (dilatationActive) {
      gesteDominant = 'dilatation';
    } else if (this.masseGravite >= 0.25) {
      gesteDominant = 'gravite';
    } else if (this.tremblement >= 0.30) {
      gesteDominant = 'tremblement';
    } else if (this.chaleur >= 0.25) {
      gesteDominant = 'chaleur';
    } else if (this.turbulence >= 0.25) {
      gesteDominant = 'turbulence';
    } else if (this.laminarite >= 0.25) {
      gesteDominant = 'caresse';
    }

    return {
      actif: nb > 0,
      nbPointeurs: nb,
      nx: this.nx,
      ny: this.ny,
      nxLisse: this.nxLisse,
      nyLisse: this.nyLisse,
      vx: this.vx,
      vy: this.vy,
      laminarite: this.laminarite,
      turbulence: this.turbulence,
      chaleur: this.chaleur,
      masseGravite: this.masseGravite,
      puits: {
        actif: this.masseGravite > 0.04,
        nx: this.nxLisse,
        ny: this.nyLisse,
        masse: this.masseGravite,
      },
      fronde,
      fente: fenteCourante,
      alpha: this.alpha,
      torsion: this.torsion,
      tremblement: this.tremblement,
      gesteDominant,
    };
  }
}
