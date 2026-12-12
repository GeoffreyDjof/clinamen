// La suite d'« Un rien » : quand la main se retire, le texte de la loi est compilé tel quel et joué par le chemin
// même d'« Écrire » — compiler, accorder le moteur, ordonnancer. Rien n'est tiré à la volée, et la main ne dévie
// pas la suite (aucun écart vivant) : ce qu'on entend est ce que l'instrument joue pour le même texte.

import { compiler } from '../langue/compile.js';
import { Ordonnanceur } from '../son/ordonnanceur.js';

// Rend { compile, ordonnanceur }. « ordonnanceur » est nul si le texte ne compile pas, ou si « poursuivre » dit non
// après l'accordage (la main est revenue entre-temps).
export async function jouerSuite({ ctx, moteur, texte, poursuivre = () => true, onFin = null }) {
  const compile = compiler(texte);
  if (!compile.ok) return { compile, ordonnanceur: null };

  moteur.configurerEspace(compile.meta.espace);
  moteur.gainFondu.gain.cancelScheduledValues(ctx.currentTime);
  moteur.gainFondu.gain.setValueAtTime(1, ctx.currentTime);
  await moteur.preparer(compile.evenements, { ceder: true });
  if (!poursuivre()) return { compile, ordonnanceur: null };

  // La suite finie, plus rien ne tourne : le tic s'arrête, sans couper la résonance de la dernière note.
  const ordonnanceur = new Ordonnanceur(ctx, moteur, compile, {
    onFin: () => {
      ordonnanceur.reposer();
      onFin?.();
    },
  });
  ordonnanceur.demarrer();
  return { compile, ordonnanceur };
}
