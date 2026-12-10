// Système de synesthésie de CLINAMEN :
// teinte(classe) = (45° + 30° × indiceQuintes(classe)) mod 360°
// Consonance (quinte/quarte) = teintes voisines ; triton = couleur complémentaire exacte.
// Registre → luminosité, taille et vitesse ; force → saturation.

export function indiceQuintes(classe) {
  const c = ((Math.round(classe) % 12) + 12) % 12;
  return (c * 7) % 12;
}

export function teinteMidi(midi) {
  const base = Math.floor(midi);
  const frac = midi - base;
  const h0 = (45 + 30 * indiceQuintes(base)) % 360;
  if (Math.abs(frac) < 1e-4) return h0;
  // Interpolation microtonale douce sur le cercle chromatique
  const h1 = (45 + 30 * indiceQuintes(base + 1)) % 360;
  let diff = h1 - h0;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return ((h0 + diff * frac) % 360 + 360) % 360;
}

export function hslVersRgb(hDeg, s, l) {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const sat = Math.max(0, Math.min(1, s));
  const lum = Math.max(0, Math.min(1, l));
  if (sat === 0) return [lum, lum, lum];
  const q = lum < 0.5 ? lum * (1 + sat) : lum + sat - lum * sat;
  const p = 2 * lum - q;
  const hue2rgb = (t) => {
    let u = t;
    if (u < 0) u += 1;
    if (u > 1) u -= 1;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [hue2rgb(h + 1 / 3), hue2rgb(h), hue2rgb(h - 1 / 3)];
}

export function couleurNote(midi, force = 0.7, { teinteDecal = 0, complementaire = false } = {}) {
  let teinte = (teinteMidi(midi) + teinteDecal + (complementaire ? 180 : 0)) % 360;
  if (teinte < 0) teinte += 360;

  // Registre normalisé 0 (grave, midi ≤ 36) → 1 (aigu, midi ≥ 84)
  const reg = Math.max(0, Math.min(1, (midi - 36) / 48));
  const f = Math.max(0, Math.min(1, force));
  const sat = 0.42 + 0.54 * f;
  const lum = 0.36 + 0.32 * reg + 0.08 * f;
  const [r, g, b] = hslVersRgb(teinte, sat, lum);

  return {
    r,
    g,
    b,
    teinte,
    registre: reg,
    echelleTaille: 1.55 - 0.85 * reg, // grave = grand, aigu = fin
    echelleVitesse: 0.55 + 1.05 * reg, // grave = lent, aigu = vif
    css: `hsl(${Math.round(teinte)} ${Math.round(sat * 100)}% ${Math.round(Math.min(78, lum * 100 + 10))}%)`,
  };
}

export function couleurEvenement(evt, { teinteDecal = 0, clinamen = 0.15 } = {}) {
  const p = evt.params || {};
  const force = typeof p.force === 'object' ? (p.force.de + p.force.a) * 0.5 : (p.force ?? 0.65);

  if (evt.organe === 'porte' || evt.organe === 'soupir') {
    return { r: 0.86, g: 0.83, b: 0.77, teinte: 40, registre: 0.5, echelleTaille: 1, echelleVitesse: 1, css: '#ede6d6' };
  }
  if (evt.organe === 'foule') {
    const [r, g, b] = hslVersRgb(34, 0.88, 0.58);
    return { r, g, b, teinte: 34, registre: 0.5, echelleTaille: 1, echelleVitesse: 1, css: '#f2a444' };
  }
  if (evt.organe === 'corde') {
    const sature = typeof p.sature === 'object' ? p.sature.de : (p.sature ?? 0);
    const midi = evt.notes?.[0]?.midi ?? 52;
    const base = couleurNote(midi, force, { teinteDecal });
    if (sature > 0.15) {
      // Vers le rouge-orangé incandescent lorsque la saturation monte
      const [ir, ig, ib] = hslVersRgb(18 + (1 - sature) * 16, 0.96, 0.56);
      const m = Math.min(1, sature * 1.1);
      return {
        ...base,
        r: base.r * (1 - m) + ir * m,
        g: base.g * (1 - m) + ig * m,
        b: base.b * (1 - m) + ib * m,
        css: `hsl(${Math.round(18 + (1 - sature) * 16)} 94% 62%)`,
      };
    }
    return base;
  }
  if (evt.organe === 'pluie') {
    const midi = p.hauteur?.midi ?? 62;
    const base = couleurNote(midi, force, { teinteDecal });
    // Vide = blanc pur ; couleur qui s'infiltre dès que le clinamen s'éveille
    const teinteMix = Math.max(0, Math.min(1, (clinamen - 0.06) * 1.6));
    return {
      ...base,
      r: 0.94 * (1 - teinteMix) + base.r * teinteMix,
      g: 0.93 * (1 - teinteMix) + base.g * teinteMix,
      b: 0.92 * (1 - teinteMix) + base.b * teinteMix,
    };
  }
  if (evt.notes && evt.notes.length > 0) {
    const midi = evt.notes[0].midi;
    return couleurNote(midi, force, { teinteDecal, complementaire: Boolean(evt.ecart?.collision) });
  }
  return { r: 0.93, g: 0.9, b: 0.84, teinte: 45, registre: 0.5, echelleTaille: 1, echelleVitesse: 1, css: '#ede6d6' };
}
