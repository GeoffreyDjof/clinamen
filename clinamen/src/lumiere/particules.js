// Simulation déterministe des particules (capacité 40 000, typed arrays, PRNG semé).
// Traduit chaque organe, chaque clinamen, chaque collision et chaque geste humain en matière lumineuse.

import { creerPRNG, hashChaine } from '../hasard.js';
import { bornerEtirement, hzVersMidi } from '../solfege.js';
import { couleurNote, couleurEvenement, hslVersRgb } from './synesthesie.js';

export const CAPACITE_PARTICULES = 40000;
export const FLOATS_PAR_INSTANCE = 12; // posX, posY, vx, vy, r, g, b, a, size, kind, age01, seed

function valDebut(v, def = 0) {
  if (v === undefined || v === null) return def;
  return typeof v === 'object' && 'de' in v ? v.de : v;
}

function evalRampe(v, frac, def = 0) {
  if (v === undefined || v === null) return def;
  if (typeof v === 'object' && 'de' in v) {
    return v.de + (v.a - v.de) * Math.max(0, Math.min(1, frac));
  }
  return v;
}

export class SystemeParticules {
  constructor({ graine = 1, aspect = 16 / 9 } = {}) {
    this.cap = CAPACITE_PARTICULES;
    this.aspect = aspect;

    // État physique sur tableaux typés
    this.x = new Float32Array(this.cap);
    this.y = new Float32Array(this.cap);
    this.vx = new Float32Array(this.cap);
    this.vy = new Float32Array(this.cap);
    this.r = new Float32Array(this.cap);
    this.g = new Float32Array(this.cap);
    this.b = new Float32Array(this.cap);
    this.a = new Float32Array(this.cap);
    this.size = new Float32Array(this.cap);
    this.kind = new Uint8Array(this.cap);
    this.age = new Float32Array(this.cap);
    this.vie = new Float32Array(this.cap);
    this.seed = new Float32Array(this.cap);
    this.courbure = new Float32Array(this.cap);
    this.estAtomeFond = new Uint8Array(this.cap);

    // Tampon entrelacé prêt pour gl.bufferSubData
    this.gpuData = new Float32Array(this.cap * FLOATS_PAR_INSTANCE);
    this.nbActifs = 0;

    // Pointeur humain (temps réel) et puits gravitationnel tactile
    this.pointeur = { actif: false, x: 0, y: 0, vx: 0, vy: 0, energie: 0 };
    this.puitsVisuel = { uvX: 0.5, uvY: 0.5, force: 0 };
    this._accumTactile = 0;

    this.reinitialiser(graine);
  }

  reinitialiser(graine = 1) {
    this.graine = graine;
    this.rng = creerPRNG(hashChaine('lumiere', graine));
    this.nbActifs = 0;
    this.tCourant = 0;
    this.accumVide = 0;
    this.accumBriquets = 0;
    this._accumTactile = 0;
    this.luminanceLissee = 0;
    this.puitsVisuel = { uvX: 0.5, uvY: 0.5, force: 0 };

    // États persistants (rampes de lumière, événements tenus, cordes vibrantes)
    this.etat = {
      clinamen: 0.08,
      memoire: 0.942,
      noirBlanc: 0,
      briquets: 0,
      teinte: 0,
      intensite: 1.0,
      grain: 0.025,
    };
    this.rampes = [];
    this.continus = [];
    this.cordes = [];
    this.flammes = [];

    // Pré-peupler le vide d'une pluie blanche parallèle fine dès t = 0
    for (let i = 0; i < 160; i++) {
      this.emettre({
        x: this.rng.entre(-this.aspect, this.aspect),
        y: this.rng.entre(-1.05, 1.05),
        vx: 0,
        vy: -this.rng.entre(0.32, 0.72),
        r: 0.92,
        g: 0.91,
        b: 0.89,
        a: this.rng.entre(0.11, 0.26),
        size: this.rng.entre(0.004, 0.0085),
        kind: 0,
        vie: this.rng.entre(2.0, 4.5),
        age: this.rng.entre(0, 2.0),
        courbure: 0,
        estAtomeFond: 1,
      });
    }
  }

  definirPointeur(nx, ny, actif) {
    const x = (nx * 2 - 1) * this.aspect;
    const y = (1 - ny * 2);
    if (actif && this.pointeur.actif) {
      const dx = x - this.pointeur.x;
      const dy = y - this.pointeur.y;
      this.pointeur.vx = this.pointeur.vx * 0.5 + dx * 18;
      this.pointeur.vy = this.pointeur.vy * 0.5 + dy * 18;
      this.pointeur.energie = Math.min(1.5, this.pointeur.energie + Math.hypot(dx, dy) * 3.5);
    } else if (!actif) {
      this.pointeur.vx *= 0.7;
      this.pointeur.vy *= 0.7;
    }
    this.pointeur.x = x;
    this.pointeur.y = y;
    this.pointeur.actif = actif;
  }

  emettre({
    x,
    y,
    vx = 0,
    vy = 0,
    r = 1,
    g = 1,
    b = 1,
    a = 0.6,
    size = 0.02,
    kind = 0,
    vie = 2,
    age = 0,
    courbure = 0,
    estAtomeFond = 0,
    seed = null,
  }) {
    if (this.nbActifs >= this.cap) return -1;
    const i = this.nbActifs++;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.r[i] = r;
    this.g[i] = g;
    this.b[i] = b;
    this.a[i] = a;
    this.size[i] = size;
    this.kind[i] = kind;
    this.age[i] = age;
    this.vie[i] = Math.max(0.08, vie);
    this.seed[i] = seed !== null ? seed : this.rng.next();
    this.courbure[i] = courbure;
    this.estAtomeFond[i] = estAtomeFond;
    return i;
  }

  /**
   * Traduit l'état tactile continu (5 gestes abstraits + tremblement) en forces physiques et matière lumineuse.
   */
  appliquerChampTactile(etatTactile, dt = 1 / 60) {
    const h = Math.max(1e-4, Math.min(0.08, dt));
    if (!etatTactile) {
      this.puitsVisuel.force *= Math.exp(-h * 4);
      return;
    }

    const {
      actif,
      nxLisse = 0.5,
      nyLisse = 0.5,
      laminarite = 0,
      turbulence = 0,
      chaleur = 0,
      masseGravite = 0,
      puits = null,
      tremblement = 0,
    } = etatTactile;

    // 1. Lentille gravitationnelle (transmise à FRAG_FINAL via uPuits)
    if (puits && puits.actif && puits.masse > 0.02) {
      this.puitsVisuel.uvX += (puits.nx - this.puitsVisuel.uvX) * Math.min(1, h * 14);
      this.puitsVisuel.uvY += ((1 - puits.ny) - this.puitsVisuel.uvY) * Math.min(1, h * 14);
      this.puitsVisuel.force += (puits.masse - this.puitsVisuel.force) * Math.min(1, h * 10);
    } else {
      this.puitsVisuel.force *= Math.exp(-h * 5);
      if (this.puitsVisuel.force < 0.002) this.puitsVisuel.force = 0;
    }

    const wx = (nxLisse * 2 - 1) * this.aspect;
    const wy = 1 - nyLisse * 2;
    const n = this.nbActifs;

    // 2. Forces sur les particules existantes (atomes & étincelles)
    if (actif && (laminarite > 0.08 || turbulence > 0.08 || chaleur > 0.08 || masseGravite > 0.06)) {
      const r2Max = 0.52 + masseGravite * 0.65;
      for (let i = 0; i < n; i++) {
        const k = this.kind[i];
        if (k !== 0 && k !== 6) continue;
        const dx = this.x[i] - wx;
        const dy = this.y[i] - wy;
        const d2 = dx * dx + dy * dy + 0.018;
        if (d2 > r2Max) continue;
        const inv = 1 / Math.sqrt(d2);
        const prox = Math.max(0, 1 - d2 / r2Max);

        // Caresse laminaire : alignement soyeux dans le sens du flux + nacre turquoise
        if (laminarite > 0.08) {
          const fLam = laminarite * prox * 2.4 * h;
          this.vx[i] *= Math.max(0.5, 1 - fLam * 0.4);
          this.vy[i] += (-0.68 - this.vy[i]) * Math.min(0.6, fLam * 0.45);
          this.r[i] = this.r[i] * 0.97 + 0.34 * 0.03;
          this.g[i] = Math.min(1, this.g[i] * 0.97 + 0.88 * 0.03);
          this.b[i] = Math.min(1, this.b[i] * 0.97 + 0.95 * 0.03);
        }

        // Rebrousse-poil (Kolmogorov) : tourbillons de curl + incandescence ambre-carmin
        if (turbulence > 0.08) {
          const curl = turbulence * prox * 3.6 * h;
          const sens = (i & 1) ? 1 : -1;
          this.vx[i] += (-dy * inv * sens + dx * inv * 0.35) * curl;
          this.vy[i] += (dx * inv * sens + 0.65) * curl;
          this.r[i] = Math.min(1, this.r[i] * 0.96 + 1.0 * 0.04);
          this.g[i] = this.g[i] * 0.96 + 0.52 * 0.04;
          this.b[i] = this.b[i] * 0.96 + 0.24 * 0.04;
        }

        // Chaleur de Boltzmann : agitation thermique douce + dorure
        if (chaleur > 0.08) {
          const agit = chaleur * prox * 2.2 * h;
          const ang = this.seed[i] * 62.8318 + this.tCourant * 9.0;
          this.vx[i] += Math.cos(ang) * agit;
          this.vy[i] += Math.sin(ang) * agit;
          this.r[i] = Math.min(1, this.r[i] * 0.97 + 1.0 * 0.03);
          this.g[i] = Math.min(1, this.g[i] * 0.97 + 0.82 * 0.03);
          this.b[i] = this.b[i] * 0.97 + 0.38 * 0.03;
        }

        // Puits de gravité : attraction centripète + dérive orbitale elliptique
        if (masseGravite > 0.06) {
          const pull = (0.35 + masseGravite * 1.15) * prox * h / (Math.sqrt(d2) + 0.08);
          const orb = (0.42 + masseGravite * 0.9) * prox * h;
          this.vx[i] += (-dx * inv * pull - dy * inv * orb);
          this.vy[i] += (-dy * inv * pull + dx * inv * orb);
        }
      }
    }

    // 3. Émissions dédiées (halo d'accrétion, braises Boltzmann, lucioles de tremblement)
    this._accumTactile += h;
    if (this._accumTactile >= 0.055) {
      this._accumTactile = 0;

      if (masseGravite > 0.16) {
        const [gr, gg, gb] = hslVersRgb(205 + masseGravite * 38, 0.85, 0.62);
        this.emettre({
          x: wx,
          y: wy,
          r: gr,
          g: gg,
          b: gb,
          a: 0.14 + 0.22 * masseGravite,
          size: 0.16 + 0.18 * masseGravite,
          kind: 8,
          vie: 0.65,
          seed: this.rng.entre(0.02, 0.45), // < 0.5 => halo gravitationnel
        });
      }

      if (chaleur > 0.22) {
        const [cr, cg, cb] = hslVersRgb(this.rng.entre(26, 46), 0.96, 0.62);
        this.emettre({
          x: wx + this.rng.entre(-0.14, 0.14),
          y: wy + this.rng.entre(-0.14, 0.14),
          vx: this.rng.entre(-0.18, 0.18),
          vy: this.rng.entre(0.06, 0.28),
          r: cr,
          g: cg,
          b: cb,
          a: 0.24 * chaleur,
          size: this.rng.entre(0.011, 0.022),
          kind: 6,
          vie: this.rng.entre(0.6, 1.3),
          courbure: this.rng.entre(-0.6, 0.6),
        });
      }

      if (tremblement > 0.15) {
        const nbLuc = 1 + Math.floor(tremblement * 3);
        for (let k = 0; k < nbLuc; k++) {
          const ang = this.rng.entre(0, Math.PI * 2);
          const rad = this.rng.entre(0.03, 0.16);
          const [tr, tg, tb] = hslVersRgb(this.rng.entre(38, 62), 0.95, 0.72);
          this.emettre({
            x: wx + Math.cos(ang) * rad,
            y: wy + Math.sin(ang) * rad,
            vx: Math.cos(ang) * this.rng.entre(0.08, 0.28),
            vy: Math.sin(ang) * this.rng.entre(0.08, 0.28),
            r: tr,
            g: tg,
            b: tb,
            a: 0.34 * tremblement,
            size: this.rng.entre(0.01, 0.022),
            kind: 6,
            vie: this.rng.entre(0.7, 1.5),
            courbure: this.rng.entre(-1.3, 1.3),
          });
        }
      }
    }
  }

  /**
   * Fronde harmonique : relâchement explosif du puits de gravité en anneau et gerbe tangentielle.
   */
  declencherFronde(nx, ny, force = 0.7, teinte = 45) {
    const wx = (nx * 2 - 1) * this.aspect;
    const wy = 1 - ny * 2;
    const f = Math.max(0.25, Math.min(1.0, force));
    const [r, g, b] = hslVersRgb(teinte, 0.92, 0.68);

    // Chasser radialement les particules en orbite
    for (let i = 0; i < this.nbActifs; i++) {
      if (this.kind[i] !== 0 && this.kind[i] !== 6) continue;
      const dx = this.x[i] - wx;
      const dy = this.y[i] - wy;
      const d = Math.hypot(dx, dy);
      if (d < 0.75 && d > 0.005) {
        const kick = (1 - d / 0.75) * f * 0.95;
        this.vx[i] += (dx / d - dy / d * 0.4) * kick;
        this.vy[i] += (dy / d + dx / d * 0.4) * kick;
      }
    }

    // Anneau d'expansion lumineux
    this.emettre({
      x: wx,
      y: wy,
      r: 1.0,
      g: 0.95,
      b: 0.82,
      a: 0.42 * f,
      size: 0.44 * (0.75 + 0.4 * f),
      kind: 1,
      vie: 1.9,
    });

    // Cascade tangentielle d'étincelles
    const nb = Math.round(24 + 20 * f);
    for (let k = 0; k < nb; k++) {
      const ang = (k / nb) * Math.PI * 2 + this.rng.entre(-0.08, 0.08);
      const spd = this.rng.entre(0.32, 1.05) * (0.65 + 0.55 * f);
      this.emettre({
        x: wx,
        y: wy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        r,
        g,
        b,
        a: 0.58 * f,
        size: this.rng.entre(0.012, 0.026),
        kind: 6,
        vie: this.rng.entre(0.75, 1.65),
        courbure: this.rng.entre(-0.9, 0.9),
      });
    }
  }

  /**
   * Mitose contrapuntique : fente lumineuse orientée divisant les particules en deux hémisphères complémentaires.
   */
  declencherMitoseVisuelle(fente, teinte = 192) {
    if (!fente) return;
    const x0 = (fente.x0 * 2 - 1) * this.aspect;
    const y0 = 1 - fente.y0 * 2;
    const x1 = (fente.x1 * 2 - 1) * this.aspect;
    const y1 = 1 - fente.y1 * 2;
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const demiLong = Math.max(0.28, Math.hypot(dx, dy) * 0.58);
    const f = Math.max(0.35, Math.min(1.0, fente.force || 0.7));
    const [r, g, b] = hslVersRgb(teinte, 0.88, 0.65);

    // Ruban incandescent de la fente (kind 8, seed >= 0.5)
    for (let j = 0; j < 2; j++) {
      this.emettre({
        x: mx,
        y: my,
        vx: dx,
        vy: dy,
        r: j === 0 ? 1.0 : r,
        g: j === 0 ? 0.94 : g,
        b: j === 0 ? 0.84 : b,
        a: (j === 0 ? 0.52 : 0.34) * f,
        size: demiLong * (j === 0 ? 1.0 : 1.15),
        kind: 8,
        vie: 1.8 + j * 0.6,
        seed: 0.58 + j * 0.2,
      });
    }

    // Normale en coordonnées monde
    const len = Math.max(1e-4, Math.hypot(dx, dy));
    const nwx = -dy / len;
    const nwy = dx / len;
    const [rA, gA, bA] = hslVersRgb(42, 0.92, 0.66);
    const [rB, gB, bB] = hslVersRgb(192, 0.90, 0.66);

    // Séparer les atomes voisins de part et d'autre de la cicatrice
    for (let i = 0; i < this.nbActifs; i++) {
      if (this.kind[i] !== 0 && this.kind[i] !== 6) continue;
      const rx = this.x[i] - mx;
      const ry = this.y[i] - my;
      const distPlan = rx * nwx + ry * nwy;
      const along = (rx * dx + ry * dy) / len;
      if (Math.abs(distPlan) < 0.45 && Math.abs(along) < demiLong * 1.25) {
        const signe = distPlan >= 0 ? 1 : -1;
        const push = (1 - Math.abs(distPlan) / 0.45) * 0.65 * f;
        this.vx[i] += nwx * signe * push;
        this.vy[i] += nwy * signe * push;
        if (signe > 0) {
          this.r[i] = rA; this.g[i] = gA; this.b[i] = bA;
        } else {
          this.r[i] = rB; this.g[i] = gB; this.b[i] = bB;
        }
      }
    }
  }

  injecterEvenement(evt, t) {
    const p = evt.params || {};
    const org = evt.organe;

    const fixerOuRamper = (cle, val) => {
      // Annuler toute ancienne rampe sur la même clé
      this.rampes = this.rampes.filter((r) => r.cle !== cle);
      if (val && typeof val === 'object' && 'de' in val) {
        if (evt.dur > 0.01) {
          this.rampes.push({ cle, t0: t, dur: evt.dur, de: val.de, a: val.a });
        } else {
          this.etat[cle] = val.a;
        }
      } else if (typeof val === 'number') {
        this.etat[cle] = val;
      }
    };

    if (org === 'clinamen') {
      fixerOuRamper('clinamen', p.valeur);
      return;
    }

    if (org === 'lumiere') {
      const mappage = ['memoire', 'noirBlanc', 'briquets', 'teinte', 'intensite'];
      for (const cle of mappage) {
        if (p[cle] !== undefined) fixerOuRamper(cle, p[cle]);
      }
      return;
    }

    const col = couleurEvenement(evt, { teinteDecal: this.etat.teinte, clinamen: this.etat.clinamen });
    const force = Math.max(0.05, Math.min(1.4, valDebut(p.force, 0.65)));
    const pan = valDebut(p.pan, 0);
    const estDevie = Boolean(evt.ecart?.devie);
    const estCollision = Boolean(evt.ecart?.collision);

    // --- Pré-écho causal (anti-cathédrale) : anneau implosif convergeant vers le foyer avant l'impact ---
    if (evt._estPreEchoVisuel) {
      const durPre = Math.max(0.2, Math.min(3.5, evt.preecho || 1.6));
      const fBase = p.fondamentale !== undefined ? valDebut(p.fondamentale, 220) : (evt.notes?.[0]?.hz || 293.66);
      const midiBase = evt.notes?.[0]?.midi ?? hzVersMidi(fBase);
      const cn = couleurNote(midiBase, force, { teinteDecal: this.etat.teinte });
      const cx = (pan !== 0 ? pan * 0.68 : 0) * this.aspect;
      const cy =
        org === 'cloche' || org === 'verre'
          ? Math.max(-0.72, Math.min(0.72, cn.registre * 1.32 - 0.66))
          : Math.max(-0.55, Math.min(0.55, (Math.log2(Math.max(40, fBase) / 55) / 6.5) * 1.4 - 0.7));
      const nb = 28;
      for (let k = 0; k < nb; k++) {
        const ang = (k / nb) * Math.PI * 2 + this.rng.entre(-0.08, 0.08);
        const dist = this.rng.entre(0.55, 0.95);
        const sx = cx + Math.cos(ang) * dist;
        const sy = cy + Math.sin(ang) * dist * 0.75;
        this.emettre({
          x: sx,
          y: sy,
          vx: (cx - sx) / durPre,
          vy: (cy - sy) / durPre,
          r: cn.r * 0.85 + 0.15,
          g: cn.g * 0.85 + 0.15,
          b: cn.b * 0.85 + 0.15,
          a: 0.34 * force,
          size: this.rng.entre(0.008, 0.015),
          kind: 0,
          vie: durPre * 0.98,
        });
      }
      return;
    }

    // --- Collision : anneau blanc pur + gerbe d'étincelles complémentaires ---
    if (estCollision) {
      const cx = (pan !== 0 ? pan * 0.7 : this.rng.entre(-0.72, 0.72)) * this.aspect;
      const cy = this.rng.entre(-0.55, 0.65);
      this.emettre({
        x: cx,
        y: cy,
        r: 1.0,
        g: 0.99,
        b: 0.97,
        a: 0.95 * force,
        size: 0.24 * col.echelleTaille,
        kind: 1,
        vie: 1.6,
      });
      for (let k = 0; k < 28; k++) {
        const ang = this.rng.entre(0, Math.PI * 2);
        const spd = this.rng.entre(0.18, 0.85) * col.echelleVitesse;
        this.emettre({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: col.r * 1.25,
          g: col.g * 1.25,
          b: col.b * 1.25,
          a: 0.85 * force,
          size: this.rng.entre(0.014, 0.032),
          kind: 6,
          vie: this.rng.entre(0.55, 1.5),
          courbure: this.rng.entre(-0.9, 0.9),
        });
      }
      return;
    }

    // --- Cloche et Verre : anneaux irisés concentriques + étincelles fines ---
    if (org === 'cloche' || org === 'verre') {
      const notes = evt.notes?.length ? evt.notes : [{ midi: 62 }];
      const res = valDebut(p.resonance, 1);
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const cn = couleurNote(n.midi, force, { teinteDecal: this.etat.teinte });
        const spread = notes.length > 1 ? ((i / (notes.length - 1)) * 2 - 1) * 0.52 : pan * 0.68;
        const cx = (spread + this.rng.entre(-0.18, 0.18)) * this.aspect;
        const cy = (cn.registre * 1.32 - 0.66) + this.rng.entre(-0.1, 0.1);
        const vie = (org === 'verre' ? 2.4 : 3.8) * Math.min(1.6, res);

        // Anneau principal + harmonique interne (dosés pour l'accumulation mémoire)
        this.emettre({
          x: cx,
          y: cy,
          vx: estDevie ? this.rng.entre(-0.14, 0.14) : 0,
          vy: estDevie ? this.rng.entre(-0.08, 0.08) : 0,
          r: cn.r * 1.1,
          g: cn.g * 1.1,
          b: cn.b * 1.1,
          a: 0.28 * force,
          size: (org === 'verre' ? 0.3 : 0.46) * cn.echelleTaille,
          kind: 1,
          vie,
          courbure: estDevie ? this.rng.entre(-0.7, 0.7) : 0,
        });
        this.emettre({
          x: cx,
          y: cy,
          r: cn.r * 0.85 + 0.15,
          g: cn.g * 0.85 + 0.15,
          b: cn.b * 0.85 + 0.15,
          a: 0.16 * force,
          size: (org === 'verre' ? 0.17 : 0.27) * cn.echelleTaille,
          kind: 1,
          vie: vie * 0.72,
        });

        // Quelques étincelles de frappe
        const nbEt = org === 'verre' ? 14 : 10;
        for (let k = 0; k < nbEt; k++) {
          const ang = this.rng.entre(0, Math.PI * 2);
          const spd = this.rng.entre(0.08, 0.42) * cn.echelleVitesse;
          this.emettre({
            x: cx,
            y: cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: cn.r,
            g: cn.g,
            b: cn.b,
            a: 0.65 * force,
            size: this.rng.entre(0.01, 0.024),
            kind: 6,
            vie: this.rng.entre(0.5, 1.3),
            courbure: estDevie ? this.rng.entre(-1.0, 1.0) : 0,
          });
        }
      }
      return;
    }

    // --- Corde : chaîne de ~160 étincelles suivant une onde stationnaire ---
    if (org === 'corde') {
      const notes = evt.notes?.length ? evt.notes : [{ midi: 52 }];
      const sature = valDebut(p.sature, 0);
      const larsen = valDebut(p.larsen, 0);
      for (let i = 0; i < notes.length; i++) {
        const n = notes[i];
        const cn = couleurNote(n.midi, force, { teinteDecal: this.etat.teinte });
        let r = cn.r, g = cn.g, b = cn.b;
        if (sature > 0.15) {
          const [ir, ig, ib] = hslVersRgb(16 + (1 - sature) * 18, 0.98, 0.56);
          const m = Math.min(1, sature * 1.15);
          r = r * (1 - m) + ir * m;
          g = g * (1 - m) + ig * m;
          b = b * (1 - m) + ib * m;
        }
        const yLigne = (cn.registre * 1.2 - 0.6) + (i - (notes.length - 1) * 0.5) * 0.11;
        this.cordes.push({
          t0: t,
          dur: Math.max(0.5, evt.dur || 3),
          y: yLigne,
          x0: -this.aspect * 0.88,
          x1: this.aspect * 0.88,
          amp: (0.09 + 0.16 * force) * (1 + 0.65 * sature),
          harmonique: 1 + Math.floor(cn.registre * 3) + (larsen > 0.2 ? 1 : 0),
          omega: 14 + cn.registre * 16,
          r,
          g,
          b,
          force,
          sature,
          larsen,
        });
      }
      return;
    }

    // --- Batterie : onde brève + gerbe rythmique ---
    if (org === 'batterie') {
      const coup = (p.coup || 'k').toLowerCase();
      if (coup === 'k') {
        this.emettre({
          x: 0,
          y: -0.35,
          r: 0.95,
          g: 0.52,
          b: 0.24,
          a: 0.55 * force,
          size: 0.72,
          kind: 1,
          vie: 0.55,
        });
      } else if (coup === 's') {
        for (let k = 0; k < 22; k++) {
          const ang = this.rng.entre(0, Math.PI * 2);
          const spd = this.rng.entre(0.25, 1.1);
          this.emettre({
            x: this.rng.entre(-0.12, 0.12),
            y: 0.05,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            r: 0.98,
            g: 0.92,
            b: 0.8,
            a: 0.75 * force,
            size: this.rng.entre(0.012, 0.026),
            kind: 6,
            vie: this.rng.entre(0.22, 0.55),
          });
        }
      } else if (coup === 'c') {
        for (let k = 0; k < 48; k++) {
          this.emettre({
            x: this.rng.entre(-this.aspect * 0.8, this.aspect * 0.8),
            y: this.rng.entre(0.2, 0.85),
            vx: this.rng.entre(-0.2, 0.2),
            vy: -this.rng.entre(0.15, 0.5),
            r: 1.0,
            g: 0.94,
            b: 0.75,
            a: 0.65 * force,
            size: this.rng.entre(0.015, 0.038),
            kind: 6,
            vie: this.rng.entre(0.8, 2.0),
          });
        }
      } else {
        // h, o, t
        const cx = (coup === 't' ? -0.35 : 0.4) * this.aspect;
        const cy = coup === 't' ? -0.15 : 0.45;
        for (let k = 0; k < 8; k++) {
          this.emettre({
            x: cx + this.rng.entre(-0.15, 0.15),
            y: cy + this.rng.entre(-0.1, 0.1),
            vx: this.rng.entre(-0.2, 0.2),
            vy: this.rng.entre(-0.2, 0.2),
            r: 0.92,
            g: 0.88,
            b: 0.82,
            a: 0.48 * force,
            size: 0.014,
            kind: 6,
            vie: coup === 'o' ? 0.55 : 0.2,
          });
        }
      }
      return;
    }

    // --- Événements soutenus (pluie, orgue, chœur, porte, soupir, foule, spectre, chimère) ---
    if (
      org === 'pluie' ||
      org === 'orgue' ||
      org === 'choeur' ||
      org === 'porte' ||
      org === 'soupir' ||
      org === 'foule' ||
      org === 'spectre' ||
      org === 'chimere'
    ) {
      this.continus.push({
        evt,
        t0: t,
        dur: Math.max(0.3, evt.dur || 4),
        accum: 0,
      });
    }
  }

  // Avance la simulation d'un pas fixe dt (1/60 temps réel ou 1/30 hors-ligne)
  pas(dt, t, evenementsDuPas = [], perception = null) {
    this.tCourant = t;

    // 1. Injecter les nouveaux événements
    for (let i = 0; i < evenementsDuPas.length; i++) {
      this.injecterEvenement(evenementsDuPas[i], t);
    }

    // 2. Mettre à jour les rampes de lumière / clinamen
    for (let i = this.rampes.length - 1; i >= 0; i--) {
      const r = this.rampes[i];
      const frac = Math.max(0, Math.min(1, (t - r.t0) / r.dur));
      this.etat[r.cle] = r.de + (r.a - r.de) * frac;
      if (frac >= 1) this.rampes.splice(i, 1);
    }

    // 3. Perception audio (lissage lent pour sécurité photosensible < 3 Hz)
    const rms = perception?.rms ?? 0;
    const flux = perception?.flux ?? 0;
    const centroide = perception?.centroide ?? 0;
    this.luminanceLissee += (rms - this.luminanceLissee) * Math.min(1, dt * 2.8);
    const teintePercep = centroide > 100 ? Math.min(28, (centroide - 500) / 220) : 0;
    const teinteTot = this.etat.teinte + teintePercep;

    // 4. Pluie du vide permanente (retour au vide dans le silence : traits blancs parallèles)
    const clin = this.etat.clinamen;
    const tauxVide = 36 + clin * 20;
    this.accumVide += tauxVide * dt;
    while (this.accumVide >= 1) {
      this.accumVide -= 1;
      const devie = clin > 0.08 && this.rng.next() < Math.min(0.85, clin * 0.65);
      let r = 0.93, g = 0.92, b = 0.90;
      if (devie) {
        const cn = couleurNote(this.rng.entre(48, 80), 0.55, { teinteDecal: teinteTot });
        const m = Math.min(0.85, clin * 0.7);
        r = r * (1 - m) + cn.r * m;
        g = g * (1 - m) + cn.g * m;
        b = b * (1 - m) + cn.b * m;
      }
      this.emettre({
        x: this.rng.entre(-this.aspect * 1.05, this.aspect * 1.05),
        y: 1.08,
        vx: devie ? this.rng.entre(-0.18, 0.18) * clin : 0,
        vy: -this.rng.entre(0.36, 0.78),
        r,
        g,
        b,
        a: this.rng.entre(0.11, 0.26),
        size: this.rng.entre(0.004, 0.0085),
        kind: 0,
        vie: this.rng.entre(2.6, 5.0),
        courbure: devie ? this.rng.entre(-0.6, 0.6) * clin : 0,
        estAtomeFond: 1,
      });
    }

    // 5. Événements soutenus (pluie, orgue, chœur, porte, soupir, foule)
    let grainCible = 0.015 + this.etat.noirBlanc * 0.045;
    for (let i = this.continus.length - 1; i >= 0; i--) {
      const c = this.continus[i];
      const age = t - c.t0;
      if (age > c.dur) {
        this.continus.splice(i, 1);
        continue;
      }
      const frac = age / c.dur;
      const evt = c.evt;
      const p = evt.params || {};
      const force = Math.max(0.05, evalRampe(p.force, frac, 0.6));

      if (evt.organe === 'pluie') {
        const dens = Math.max(0.05, evalRampe(p.densite, frac, 0.25));
        const col = couleurEvenement(evt, { teinteDecal: teinteTot, clinamen: Math.max(clin, p.clinamen ?? 0) });
        c.accum += (26 + dens * 160) * dt;
        while (c.accum >= 1) {
          c.accum -= 1;
          const dev = (p.clinamen ?? clin) > 0.1 && this.rng.next() < (p.clinamen ?? clin);
          this.emettre({
            x: this.rng.entre(-this.aspect, this.aspect),
            y: 1.08,
            vx: dev ? this.rng.entre(-0.25, 0.25) * (p.clinamen ?? clin) : 0,
            vy: -this.rng.entre(0.45, 1.1) * col.echelleVitesse,
            r: col.r,
            g: col.g,
            b: col.b,
            a: Math.min(0.48, (0.14 + 0.34 * force)),
            size: this.rng.entre(0.004, 0.009) * col.echelleTaille,
            kind: 0,
            vie: this.rng.entre(1.8, 3.6),
            courbure: dev ? this.rng.entre(-0.85, 0.85) * (p.clinamen ?? clin) : 0,
          });
        }
      } else if (evt.organe === 'orgue') {
        const notes = evt.notes?.length ? evt.notes : [{ midi: 50 }];
        const jeu = p.jeu || 'principal';
        const taux = jeu === 'pleinjeu' ? 11 : 7;
        c.accum += taux * dt;
        while (c.accum >= 1) {
          c.accum -= 1;
          const idx = Math.floor(this.rng.next() * notes.length);
          const n = notes[idx];
          const cn = couleurNote(n.midi, force, { teinteDecal: teinteTot });
          // Colonnes réparties harmonieusement sur toute la nef
          const posX = ((n.midi - 44) / 36 - 0.5) * this.aspect * 1.6 + this.rng.entre(-0.18, 0.18);
          this.emettre({
            x: Math.max(-this.aspect * 0.92, Math.min(this.aspect * 0.92, posX)),
            y: this.rng.entre(-0.12, 0.12),
            vx: 0,
            vy: this.rng.entre(-0.02, 0.04),
            r: cn.r,
            g: cn.g,
            b: cn.b,
            a: (jeu === 'pleinjeu' ? 0.048 : 0.032) * force,
            size: (0.13 + 0.1 * cn.echelleTaille) * (jeu === 'pleinjeu' ? 1.2 : 1.0),
            kind: 3,
            vie: this.rng.entre(1.1, 2.0),
          });
        }
      } else if (evt.organe === 'choeur') {
        const notes = evt.notes?.length ? evt.notes : [{ midi: 62 }];
        const nSyl = evt.syllabes?.length || 1;
        const sIdx = Math.min(nSyl - 1, Math.floor(frac * nSyl));
        const note = notes[sIdx % notes.length];
        const cn = couleurNote(note.midi, force, { teinteDecal: teinteTot });
        const glosso = evalRampe(p.glossolalie, frac, 0);
        c.accum += (7 + 6 * force) * dt;
        while (c.accum >= 1) {
          c.accum -= 1;
          const x = this.rng.entre(-0.82, 0.82) * this.aspect;
          const y = (cn.registre * 1.1 - 0.5) + this.rng.entre(-0.32, 0.32);
          // En glossolalie, la teinte dérive par sauts
          const cSyl = glosso > 0.1 && this.rng.next() < glosso
            ? couleurNote(note.midi + this.rng.entre(-7, 7), force, { teinteDecal: teinteTot })
            : cn;
          this.emettre({
            x,
            y,
            vx: this.rng.entre(-0.09, 0.09) * (1 + glosso * 2.2),
            vy: this.rng.entre(0.02, 0.12),
            r: cSyl.r,
            g: cSyl.g,
            b: cSyl.b,
            a: 0.032 * force,
            size: this.rng.entre(0.22, 0.42) * cSyl.echelleTaille,
            kind: 2,
            vie: this.rng.entre(1.2, 2.2),
            courbure: glosso * this.rng.entre(-0.9, 0.9),
          });
          // Fines particules ascendantes qui respirent avec les syllabes
          if (this.rng.next() < 0.75) {
            this.emettre({
              x: x + this.rng.entre(-0.14, 0.14),
              y: y + this.rng.entre(-0.1, 0.1),
              vx: this.rng.entre(-0.06, 0.06),
              vy: this.rng.entre(0.08, 0.22),
              r: cSyl.r * 1.15,
              g: cSyl.g * 1.15,
              b: cSyl.b * 1.15,
              a: 0.18 * force,
              size: this.rng.entre(0.009, 0.018),
              kind: 6,
              vie: this.rng.entre(0.9, 1.8),
              courbure: this.rng.entre(-0.4, 0.4) * (1 + glosso),
            });
          }
        }
      } else if (evt.organe === 'porte') {
        grainCible = Math.max(grainCible, 0.065);
        const tens = evalRampe(p.tension, frac, 0.5);
        c.accum += (12 + tens * 36) * dt;
        while (c.accum >= 1) {
          c.accum -= 1;
          this.emettre({
            x: this.rng.entre(-this.aspect * 0.92, this.aspect * 0.92),
            y: this.rng.entre(-0.6, 0.6),
            vx: this.rng.entre(-0.12, 0.12) * tens,
            vy: this.rng.entre(-0.3, 0.3),
            r: 0.9,
            g: 0.87,
            b: 0.8,
            a: (0.14 + 0.24 * tens) * force,
            size: this.rng.entre(0.06, 0.19),
            kind: 4,
            vie: this.rng.entre(0.25, 0.8),
          });
        }
      } else if (evt.organe === 'soupir') {
        grainCible = Math.max(grainCible, 0.05);
        const env = Math.sin(frac * Math.PI);
        c.accum += (6 + 8 * env) * dt;
        while (c.accum >= 1) {
          c.accum -= 1;
          this.emettre({
            x: this.rng.entre(-0.7, 0.7) * this.aspect,
            y: this.rng.entre(-0.35, 0.35),
            vx: this.rng.entre(-0.18, 0.18),
            vy: this.rng.entre(-0.04, 0.08),
            r: 0.86,
            g: 0.84,
            b: 0.79,
            a: 0.032 * env * force,
            size: this.rng.entre(0.24, 0.46),
            kind: 2,
            vie: this.rng.entre(1.0, 1.9),
          });
        }
      } else if (evt.organe === 'spectre' || evt.organe === 'chimere') {
        // Peigne d'aurore spectrale (kind 7) : raies lumineuses individuelles à y_k ∝ log2(f_0 * k^alpha)
        const f0 = p.fondamentale !== undefined
          ? Math.max(28, evalRampe(p.fondamentale, frac, 110))
          : (evt.notes?.[0]?.hz || 110);
        const alpha = bornerEtirement(evalRampe(p.etirement, frac, evt.organe === 'chimere' ? 1.618 : 1.0));
        const imp = Math.max(0, Math.min(1, evalRampe(p.impairs, frac, 0)));
        const nbPartielsAudio = Math.max(1, Math.min(96, Math.round(evalRampe(p.partiels, frac, 32))));
        const nbRaies = Math.min(22, nbPartielsAudio <= 6 ? nbPartielsAudio : Math.max(6, Math.round(nbPartielsAudio * 0.5)));
        const hyb = evt.organe === 'chimere' ? Math.max(0, Math.min(1, evalRampe(p.hybridation, frac, 0.65))) : 1.0;
        const panEvt = evalRampe(p.pan, frac, 0);
        const spir = evalRampe(p.spirale, frac, 0);

        c.accum += (10 + 8 * force) * dt;
        while (c.accum >= 1) {
          c.accum -= 1;
          const k = 1 + Math.floor(this.rng.next() * nbRaies);
          if (k % 2 === 0 && imp > 0.7 && this.rng.next() < imp) continue;
          let fk = f0 * Math.pow(k, alpha);
          if (Math.abs(spir) > 0.01) {
            const octShift = ((age * spir) % 3 + 3) % 3 - 1.5;
            fk = f0 * Math.pow(2, ((k - 1) % 6) * alpha + octShift);
          }
          if (fk > 12000 || fk < 28) continue;

          const midiK = hzVersMidi(fk);
          const cn = couleurNote(midiK, force, { teinteDecal: teinteTot });
          const yK = Math.max(-0.9, Math.min(0.9, (Math.log2(fk / 55) / 7.2) * 1.72 - 0.86));
          const xK = (panEvt * 0.55 + this.rng.entre(-0.34, 0.34)) * this.aspect;
          const poidsK = 1 / Math.pow(k, 0.48);

          this.emettre({
            x: xK,
            y: yK,
            vx: this.rng.entre(-0.04, 0.04),
            vy: Math.abs(spir) > 0.01 ? spir * 0.14 : this.rng.entre(-0.012, 0.012),
            r: cn.r * 1.08,
            g: cn.g * 1.08,
            b: cn.b * 1.08,
            a: 0.044 * force * poidsK * (0.45 + 0.55 * hyb),
            size: (0.28 + 0.14 * poidsK) * (0.85 + 0.3 * cn.echelleTaille),
            kind: 7,
            vie: this.rng.entre(0.9, 1.8),
          });

          // Sur une chimère, mêler la matière du corps (rayures porte ou voile soupir) proportionnellement à 1 - hybridation
          if (evt.organe === 'chimere' && hyb < 0.85 && this.rng.next() < (1 - hyb) * 0.7) {
            const estPorte = (p.corps || 'porte') === 'porte';
            this.emettre({
              x: xK + this.rng.entre(-0.3, 0.3),
              y: yK + this.rng.entre(-0.15, 0.15),
              vx: this.rng.entre(-0.08, 0.08),
              vy: this.rng.entre(-0.1, 0.1),
              r: estPorte ? 0.92 : cn.r * 0.7 + 0.25,
              g: estPorte ? 0.88 : cn.g * 0.7 + 0.25,
              b: estPorte ? 0.82 : cn.b * 0.7 + 0.25,
              a: (estPorte ? 0.15 : 0.03) * (1 - hyb) * force,
              size: estPorte ? this.rng.entre(0.06, 0.15) : this.rng.entre(0.2, 0.38),
              kind: estPorte ? 4 : 2,
              vie: this.rng.entre(0.35, 1.1),
            });
          }
        }
      } else if (evt.organe === 'foule') {
        const app = evalRampe(p.applaudit, frac, 0.5);
        c.accum += (18 + 42 * app) * dt;
        while (c.accum >= 1) {
          c.accum -= 1;
          const [fr, fg, fb] = hslVersRgb(this.rng.entre(24, 42), 0.92, this.rng.entre(0.48, 0.62));
          this.emettre({
            x: this.rng.entre(-this.aspect * 0.95, this.aspect * 0.95),
            y: this.rng.entre(-0.88, -0.15),
            vx: Math.sin(t * 1.4) * 0.05,
            vy: this.rng.entre(0.01, 0.06),
            r: fr,
            g: fg,
            b: fb,
            a: (0.14 + 0.18 * app) * force,
            size: this.rng.entre(0.016, 0.032),
            kind: 5,
            vie: this.rng.entre(0.8, 1.7),
          });
        }
      }
    }
    this.etat.grain += (grainCible - this.etat.grain) * Math.min(1, dt * 4);

    // 6. Champ de briquets du Stade de France (`lumière briquets 0→1`)
    if (this.etat.briquets > 0.01) {
      const tauxFl = this.etat.briquets * 155;
      this.accumBriquets += tauxFl * dt;
      while (this.accumBriquets >= 1) {
        this.accumBriquets -= 1;
        const [fr, fg, fb] = hslVersRgb(this.rng.entre(24, 42), 0.95, this.rng.entre(0.48, 0.62));
        // Perspective de gradins : plus serré vers l'horizon
        const profondeur = Math.pow(this.rng.next(), 1.35);
        const y = -0.92 + profondeur * 1.12;
        const taille = (0.015 + (1 - profondeur) * 0.024) * (0.7 + 0.3 * this.etat.briquets);
        this.emettre({
          x: this.rng.entre(-this.aspect * 0.98, this.aspect * 0.98),
          y,
          vx: Math.sin(t * 1.6 + profondeur * 3.0) * 0.06,
          vy: 0.01,
          r: fr,
          g: fg,
          b: fb,
          a: 0.24 * this.etat.briquets,
          size: taille,
          kind: 5,
          vie: this.rng.entre(1.4, 2.6),
        });
      }
    }

    // 7. Cordes vibrantes (~160 étincelles en onde stationnaire)
    for (let i = this.cordes.length - 1; i >= 0; i--) {
      const c = this.cordes[i];
      const age = t - c.t0;
      if (age > c.dur) {
        this.cordes.splice(i, 1);
        continue;
      }
      const frac = age / c.dur;
      const dec = Math.exp(-frac * (c.larsen > 0.3 ? 0.6 : 2.1)) + c.larsen * 0.45 * frac;
      const nb = 160;
      const phase = Math.sin(age * c.omega);
      for (let k = 0; k < nb; k++) {
        const u = k / (nb - 1);
        const x = c.x0 + (c.x1 - c.x0) * u;
        const onde = Math.sin(u * Math.PI * c.harmonique) * phase + 0.35 * Math.sin(u * Math.PI * (c.harmonique + 1)) * Math.cos(age * c.omega * 1.5);
        const y = c.y + onde * c.amp * dec;
        this.emettre({
          x,
          y,
          vx: 0,
          vy: onde * 0.05,
          r: c.r * (1 + 0.5 * c.sature),
          g: c.g * (1 + 0.25 * c.sature),
          b: c.b,
          a: Math.min(0.65, (0.16 + 0.25 * c.force) * dec),
          size: 0.009 + 0.009 * c.sature,
          kind: 6,
          vie: dt * 2.2, // rafraîchie à chaque pas pour dessiner la corde vivante sans surcharger
        });
      }
    }

    // 8. Intégration physique des particules et compactage swap-pop + remplissage gpuData
    const pActif = this.pointeur.actif || this.pointeur.energie > 0.02;
    const px = this.pointeur.x;
    const py = this.pointeur.y;
    const pvx = this.pointeur.vx;
    const pvy = this.pointeur.vy;
    const pEn = this.pointeur.energie;
    this.pointeur.energie *= Math.exp(-dt * 3.5);

    let outIdx = 0;
    let i = 0;
    while (i < this.nbActifs) {
      this.age[i] += dt;
      if (this.age[i] >= this.vie[i]) {
        // Swap-pop O(1)
        const last = --this.nbActifs;
        if (i < last) {
          this.x[i] = this.x[last];
          this.y[i] = this.y[last];
          this.vx[i] = this.vx[last];
          this.vy[i] = this.vy[last];
          this.r[i] = this.r[last];
          this.g[i] = this.g[last];
          this.b[i] = this.b[last];
          this.a[i] = this.a[last];
          this.size[i] = this.size[last];
          this.kind[i] = this.kind[last];
          this.age[i] = this.age[last];
          this.vie[i] = this.vie[last];
          this.seed[i] = this.seed[last];
          this.courbure[i] = this.courbure[last];
          this.estAtomeFond[i] = this.estAtomeFond[last];
        }
        continue;
      }

      // Déviation courbe (clinamen)
      const cb = this.courbure[i];
      if (cb !== 0) {
        const ax = -this.vy[i] * cb * 0.65;
        const ay = this.vx[i] * cb * 0.35;
        this.vx[i] += ax * dt;
        this.vy[i] += ay * dt;
      }

      // Champ de déviation du pointeur humain en direct
      if (pActif && this.kind[i] === 0) {
        const dx = this.x[i] - px;
        const dy = this.y[i] - py;
        const d2 = dx * dx + dy * dy + 0.015;
        if (d2 < 0.38) {
          const f = (0.045 + 0.12 * pEn) / d2;
          this.vx[i] += (dx * f + pvx * 0.08) * dt;
          this.vy[i] += (dy * f + pvy * 0.08) * dt;
          // L'atome dévié par la main prend une nuance dorée-émeraude
          if (this.estAtomeFond[i]) {
            this.r[i] = Math.min(1, this.r[i] * 0.96 + 0.06);
            this.g[i] = Math.min(1, this.g[i] * 0.98 + 0.04);
            this.b[i] = Math.max(0.25, this.b[i] * 0.94);
          }
        }
      }

      // Amortissement léger pour étincelles
      if (this.kind[i] === 6) {
        const damp = Math.exp(-dt * 1.4);
        this.vx[i] *= damp;
        this.vy[i] *= damp;
      }

      const rubanMitose = this.kind[i] === 8 && this.seed[i] >= 0.5;
      if (!rubanMitose) {
        this.x[i] += this.vx[i] * dt;
        this.y[i] += this.vy[i] * dt;
      }

      // Remplir le tampon GPU entrelacé
      const age01 = this.age[i] / this.vie[i];
      this.gpuData[outIdx++] = this.x[i];
      this.gpuData[outIdx++] = this.y[i];
      this.gpuData[outIdx++] = this.vx[i];
      this.gpuData[outIdx++] = this.vy[i];
      this.gpuData[outIdx++] = this.r[i];
      this.gpuData[outIdx++] = this.g[i];
      this.gpuData[outIdx++] = this.b[i];
      this.gpuData[outIdx++] = this.a[i];
      this.gpuData[outIdx++] = this.size[i];
      this.gpuData[outIdx++] = this.kind[i];
      this.gpuData[outIdx++] = age01;
      this.gpuData[outIdx++] = this.seed[i];

      i++;
    }

    return {
      rms: this.luminanceLissee,
      flux,
      centroide,
    };
  }
}
