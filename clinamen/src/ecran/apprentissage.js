// Voile d'apprentissage : une œuvre à réseau (langue 2, « réseau ») s'apprend avant que le concert ne se monte.
// Le concert compile sa partition au montage ; sans ce voile, l'apprentissage gèlerait la page plusieurs secondes.
// Branché dans main.js (naviguer, destination « concert ») : un seul endroit couvre tous les chemins vers le concert.
// Sans réseau à apprendre, c'est le montage habituel, tel quel et dans le même tour.

import { apprendre, resteAApprendre } from '../langue/apprendre.js';

export function monterApresApprentissage(conteneur, app, options, monter) {
  const source = options.sourceDirecte ?? options.oeuvre?.source ?? '';
  if (!resteAApprendre(source)) return monter(conteneur, app, options);

  const el = document.createElement('section');
  el.className = 'ecran concert apprentissage';
  el.setAttribute('aria-label', 'Le réseau apprend');
  el.innerHTML = `
    <div class="concert-accord">
      <div class="concert-accord-texte">Le réseau apprend…</div>
      <div class="concert-jauge"><div class="concert-jauge-barre"></div></div>
      <button type="button" class="cmd-btn" data-cmd="retour" style="margin-top: 1.1rem">Retour (Échap)</button>
    </div>
  `;
  conteneur.appendChild(el);
  requestAnimationFrame(() => el.classList.add('actif'));
  const texte = el.querySelector('.concert-accord-texte');
  const barre = el.querySelector('.concert-jauge-barre');

  let demonte = false;
  let demonterConcert = null;

  // Le concert n'a pas encore monté son écouteur : Échap ramène d'où l'on vient.
  function surTouche(e) {
    if (e.key === 'Escape' && !app.aideOuverte) {
      e.preventDefault();
      app.naviguer(options.retour ?? 'repertoire');
    }
  }
  function retirerVoile() {
    window.removeEventListener('keydown', surTouche);
    el.remove();
  }
  window.addEventListener('keydown', surTouche);
  // Au doigt, sans clavier, le même retour.
  el.querySelector('[data-cmd="retour"]').addEventListener('click', () => app.naviguer(options.retour ?? 'repertoire'));

  apprendre(source, {
    poursuivre: () => !demonte,
    onProgres: (part) => {
      const pourCent = Math.round(100 * part);
      texte.textContent = `Le réseau apprend… ${pourCent} %`;
      barre.style.width = `${pourCent}%`;
    },
  })
    // Si l'apprentissage échoue, on le dit, et le concert se monte quand même : sa compilation apprendra elle-même,
    // en bloquant.
    .catch((erreur) => {
      console.error(erreur);
      return true;
    })
    .then((appris) => {
      if (demonte || !appris) return;
      retirerVoile();
      demonterConcert = monter(conteneur, app, options);
    });

  return function demonter() {
    demonte = true;
    if (demonterConcert) demonterConcert();
    else retirerVoile();
  };
}
