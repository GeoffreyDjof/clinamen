// Panneau latéral de la partition vivante (touche P en concert ; en Jeu libre, la partition du duo qui s'écrit).
// Surligne chaque ligne qui sonne dans la couleur synesthésique de ses notes et affiche son écart en marge.

import { couleurEvenement } from '../lumiere/synesthesie.js';

function echapperHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function creerPartitionVivante(conteneur, source, { onFermer, raccourci = 'P' } = {}) {
  const panneau = document.createElement('aside');
  panneau.className = 'partition-panneau';
  panneau.setAttribute('aria-label', 'Partition vivante');
  panneau.innerHTML = `
    <div class="partition-entete">
      <span>Partition vivante</span>
      <button type="button" class="cmd-btn" data-fermer>Fermer (${raccourci})</button>
    </div>
    <div class="partition-corps"></div>
  `;

  const corps = panneau.querySelector('.partition-corps');
  const elementsLignes = new Map();
  const timers = new Map();
  let lignesTexte = [];

  function ajouterLigne(txt, num) {
    const row = document.createElement('div');
    const trim = txt.trim();
    let cls = 'part-ligne';
    if (trim.startsWith('#')) cls += ' commentaire';
    else if (trim.startsWith('section')) cls += ' section';
    row.className = cls;
    row.innerHTML = `
      <span class="part-num">${num}</span>
      <span class="part-code">${echapperHtml(txt || ' ')}</span>
      <span class="part-marge"></span>
    `;
    corps.appendChild(row);
    elementsLignes.set(num, row);
  }

  lignesTexte = String(source || '').split('\n');
  lignesTexte.forEach((txt, idx) => ajouterLigne(txt, idx + 1));

  panneau.querySelector('[data-fermer]').addEventListener('click', () => {
    basculer(false);
    if (onFermer) onFermer();
  });

  conteneur.appendChild(panneau);
  let ouvert = false;

  function basculer(etat) {
    ouvert = etat !== undefined ? Boolean(etat) : !ouvert;
    panneau.classList.toggle('ouvert', ouvert);
    return ouvert;
  }

  function illuminer(evt) {
    const row = elementsLignes.get(evt.ligne);
    if (!row) return;
    const col = couleurEvenement(evt);
    row.style.setProperty('--accent', col.css);
    row.classList.add('active');

    const marge = row.querySelector('.part-marge');
    if (evt.ecart?.collision) {
      marge.textContent = '⚡ col.';
    } else if (evt.ecart?.devie) {
      const c = Math.round(evt.ecart.cents || 0);
      const signe = c > 0 ? '+' : '';
      const marque = evt.ecart.vivant ? '✦ ' : '';
      marge.textContent = c !== 0 ? `${marque}${signe}${c}c` : `${marque}dév.`;
    }

    if (ouvert) {
      const rRect = row.getBoundingClientRect();
      const cRect = corps.getBoundingClientRect();
      if (rRect.top < cRect.top + 60 || rRect.bottom > cRect.bottom - 60) {
        row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }

    clearTimeout(timers.get(evt.ligne));
    const dureeLum = Math.max(900, Math.min(4500, (evt.dur || 1.2) * 1000));
    timers.set(
      evt.ligne,
      setTimeout(() => {
        row.classList.remove('active');
      }, dureeLum)
    );
  }

  // Une partition qui grandit (le duo du Jeu libre) : les lignes déjà affichées restent, les nouvelles s'ajoutent
  // en bas. Un texte qui ne prolonge pas le précédent est réécrit en entier.
  function ecrire(nouvelleSource) {
    const nouvelles = String(nouvelleSource || '').replace(/\n$/, '').split('\n');
    const prolonge = nouvelles.length >= lignesTexte.length && lignesTexte.every((l, i) => l === nouvelles[i]);
    if (!prolonge) {
      for (const id of timers.values()) clearTimeout(id);
      timers.clear();
      elementsLignes.clear();
      corps.replaceChildren();
      lignesTexte = [];
    }
    for (let i = lignesTexte.length; i < nouvelles.length; i++) ajouterLigne(nouvelles[i], i + 1);
    lignesTexte = nouvelles;
    if (ouvert) corps.scrollTop = corps.scrollHeight;
  }

  function detruire() {
    for (const id of timers.values()) clearTimeout(id);
    timers.clear();
    panneau.remove();
  }

  return {
    basculer,
    illuminer,
    ecrire,
    estOuvert: () => ouvert,
    detruire,
  };
}
