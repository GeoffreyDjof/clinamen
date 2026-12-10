// Organe Batterie : grosse caisse (k), caisse claire (s), charleston (h/o), tom (t), crash (c).

import { connecterSortie, obtenirTamponBruit, valDebut } from '../commun.js';

export function jouerBatterie(ctx, moteur, evt, quand) {
  const p = evt.params || {};
  const coup = (p.coup || 'k').toLowerCase();
  const force = Math.max(0.05, Math.min(1.5, valDebut(p.force, 0.7)));
  const bruitBuf = obtenirTamponBruit(ctx);

  if (coup === 'k') {
    // Grosse caisse : sinus 150 → 45 Hz en 80 ms + léger clic d'impact
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, quand);
    osc.frequency.exponentialRampToValueAtTime(46, quand + 0.08);
    osc.frequency.exponentialRampToValueAtTime(36, quand + 0.32);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, quand);
    g.gain.linearRampToValueAtTime(0.75 * force, quand + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0005, quand + 0.36);

    // Clic de batte 8 ms
    const clic = ctx.createBufferSource();
    clic.buffer = bruitBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, quand);
    bp.Q.setValueAtTime(1.2, quand);
    const gc = ctx.createGain();
    gc.gain.setValueAtTime(0.18 * force, quand);
    gc.gain.exponentialRampToValueAtTime(0.0005, quand + 0.014);

    osc.connect(g);
    clic.connect(bp);
    bp.connect(gc);
    gc.connect(g);

    connecterSortie(ctx, g, moteur, p, quand, 0.4, { reverbeDefaut: 0.18 });
    osc.start(quand);
    osc.stop(quand + 0.4);
    clic.start(quand);
    clic.stop(quand + 0.02);
    return 6;
  }

  if (coup === 's') {
    // Caisse claire : bruit passe-bande 1.8 kHz + ton 185 Hz
    const mix = ctx.createGain();
    mix.gain.setValueAtTime(1, quand);

    const noise = ctx.createBufferSource();
    noise.buffer = bruitBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, quand);
    bp.Q.setValueAtTime(0.85, quand);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(450, quand);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.55 * force, quand);
    gn.gain.exponentialRampToValueAtTime(0.0005, quand + 0.22);

    noise.connect(bp);
    bp.connect(hp);
    hp.connect(gn);
    gn.connect(mix);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(205, quand);
    osc.frequency.exponentialRampToValueAtTime(160, quand + 0.06);
    const go = ctx.createGain();
    go.gain.setValueAtTime(0.42 * force, quand);
    go.gain.exponentialRampToValueAtTime(0.0005, quand + 0.12);

    osc.connect(go);
    go.connect(mix);

    connecterSortie(ctx, mix, moteur, p, quand, 0.25, { reverbeDefaut: 0.42 });
    noise.start(quand);
    noise.stop(quand + 0.26);
    osc.start(quand);
    osc.stop(quand + 0.15);
    return 8;
  }

  if (coup === 'h' || coup === 'o') {
    // Charleston fermé (h) ou ouvert (o) : bruit passe-haut 7 kHz
    const dur = coup === 'o' ? 0.42 : 0.065;
    const noise = ctx.createBufferSource();
    noise.buffer = bruitBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7000, quand);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.24 * force, quand);
    g.gain.exponentialRampToValueAtTime(0.0005, quand + dur);

    noise.connect(hp);
    hp.connect(g);
    connecterSortie(ctx, g, moteur, p, quand, dur, { reverbeDefaut: 0.22, panDefaut: 0.22 });
    noise.start(quand);
    noise.stop(quand + dur + 0.03);
    return 4;
  }

  if (coup === 't') {
    // Tom : sinus glissant
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, quand);
    osc.frequency.exponentialRampToValueAtTime(86, quand + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55 * force, quand);
    g.gain.exponentialRampToValueAtTime(0.0005, quand + 0.36);

    osc.connect(g);
    connecterSortie(ctx, g, moteur, p, quand, 0.38, { reverbeDefaut: 0.35, panDefaut: -0.2 });
    osc.start(quand);
    osc.stop(quand + 0.4);
    return 3;
  }

  if (coup === 'c') {
    // Crash : bruit long + anneaux métalliques
    const mix = ctx.createGain();
    const noise = ctx.createBufferSource();
    noise.buffer = bruitBuf;
    noise.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3800, quand);
    const gn = ctx.createGain();
    gn.gain.setValueAtTime(0.001, quand);
    gn.gain.linearRampToValueAtTime(0.32 * force, quand + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.0005, quand + 2.4);

    noise.connect(hp);
    hp.connect(gn);
    gn.connect(mix);

    // Anneaux métalliques inharmoniques
    const freqs = [3120, 4680, 6840];
    for (const f of freqs) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, quand);
      const go = ctx.createGain();
      go.gain.setValueAtTime(0.035 * force, quand);
      go.gain.exponentialRampToValueAtTime(0.0003, quand + 1.8);
      o.connect(go);
      go.connect(mix);
      o.start(quand);
      o.stop(quand + 1.9);
    }

    connecterSortie(ctx, mix, moteur, p, quand, 2.5, { reverbeDefaut: 0.5, panDefaut: -0.3 });
    noise.start(quand);
    noise.stop(quand + 2.5);
    return 10;
  }

  return 0;
}
