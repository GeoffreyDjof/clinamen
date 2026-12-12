import { SR, SAMPLES } from '../place-vide/table.mjs';
import { Gravure } from '../foret/gravure.mjs';
import { Echo } from './echo.mjs';
const $ = (id) => document.getElementById(id);
const toile = $('bois'),
  plaque = new Gravure(toile),
  bouton = $('entrer');
const avis = (s) => ($('avis').textContent = s);
let son,
  gain,
  source,
  temps = 0,
  file = [],
  derniere,
  animation,
  muet = false,
  volonte = false,
  essai = 0,
  reprise,
  fin = false;
$('immobile').checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
function peindre(f, forcer = false) {
  if (!f) return;
  if ($('voile').hidden && (forcer || !$('immobile').checked || f.nuit !== derniere?.nuit))
    plaque.draw(f);
  derniere = f;
  $('nuit').textContent = 'Nuit ' + f.nuit;
  $('etat').textContent = ['Dormance', 'Une table', 'Deux tables'][
    f.nodes.filter((n) => n.etat === 'jeu').length
  ];
  $('fruit').hidden = !f.nodes.some((n) => n.etat === 'veille');
}
new ResizeObserver(() => {
  const facteur = Math.min(devicePixelRatio || 1, 2, 1700 / Math.max(1, toile.clientWidth));
  toile.width = Math.round(toile.clientWidth * facteur);
  toile.height = Math.round(toile.clientHeight * facteur);
  peindre(derniere, true);
}).observe(toile);
function dessiner() {
  let vue;
  while (file.length && file[0].t <= son.currentTime) vue = file.shift().f;
  if (vue) peindre(vue);
  if (volonte || file.length) animation = requestAnimationFrame(dessiner);
}
function jouer({ pcm, frame }) {
  if (son.state !== 'running') return;
  const maintenant = son.currentTime;
  if (temps < maintenant + 0.008) temps = maintenant + 0.32;
  if (temps > maintenant + 0.8) return; // ne jamais accumuler du passé après une veille du navigateur
  const b = son.createBuffer(2, SAMPLES, SR);
  for (let d = 0; d < 2; d++) {
    const ch = b.getChannelData(d);
    for (let i = 0; i < SAMPLES; i++) ch[i] = pcm[2 * i + d] / 32768;
  }
  const voix = son.createBufferSource();
  voix.buffer = b;
  voix.connect(gain);
  voix.start(temps);
  file.push({ f: frame, t: temps });
  if (file.length > 30) file.shift();
  temps += SAMPLES / SR;
}
function retirer(message, eteint = false) {
  essai++;
  volonte = false;
  fin = eteint;
  clearTimeout(reprise);
  source?.close();
  source = null;
  bouton.classList.remove('actif');
  bouton.disabled = fin;
  bouton.textContent = fin ? 'Forêt éteinte' : 'Écouter le direct';
  if (!fin) {
    if (son?.state === 'running') gain?.gain.setTargetAtTime(0, son.currentTime, 0.012);
    else gain?.disconnect();
    file = [];
    temps = 0;
  }
  avis(message);
}
function relier(clef) {
  if (clef !== essai || !volonte) return;
  const canal = (source = new EventSource('/flux'));
  const echo = new Echo();
  let entre = false;
  function interrompre() {
    if (canal !== source) return;
    canal.close();
    source = null;
    avis('Le fil s’est rompu. Nouvelle écoute dans quelques secondes…');
    reprise = setTimeout(() => relier(clef), 5000 + Math.random() * 3500);
  }
  canal.onmessage = (e) => {
    if (canal !== source) return;
    try {
      const prise = echo.recevoir(JSON.parse(e.data));
      jouer(prise);
      if (!entre) {
        entre = true;
        avis('Tu es dans la même nuit que les autres.');
      }
    } catch {
      interrompre();
    }
  };
  canal.onerror = interrompre;
  canal.addEventListener('reprise', interrompre);
  canal.addEventListener('fin', () => {
    if (canal === source) {
      canal.close();
      source = null;
      retirer('Plus de fruit. La salle reste ouverte sur ce silence.', true);
      actualiser();
    }
  });
}
bouton.onclick = async () => {
  if (volonte) {
    retirer('Ton fauteuil est libre. Les autres restent.');
    actualiser();
    return;
  }
  const clef = ++essai;
  volonte = true;
  bouton.textContent = 'Quitter le direct';
  bouton.classList.add('actif');
  avis('Le fauteuil rejoint la nuit…');
  try {
    if (!son || son.state === 'closed') {
      son = new AudioContext();
      son.addEventListener('statechange', (e) => {
        if (e.target !== son || son.state === 'running' || !volonte) return;
        // Après un appel téléphonique, libérer la place et permettre à un vrai
        // geste de reprendre le contexte, sans jouer les blocs manqués.
        retirer('Son interrompu. Touche « Écouter le direct » pour rejoindre la nuit en cours.');
      });
    }
    await son.resume();
    if (clef !== essai) return;
    gain = son.createGain();
    gain.gain.value = muet ? 0 : 0.83;
    gain.connect(son.destination);
    relier(clef);
    cancelAnimationFrame(animation);
    animation = requestAnimationFrame(dessiner);
  } catch {
    if (clef === essai) retirer('Le son n’a pas pu démarrer.');
  }
};
$('muet').onclick = () => {
  muet = !muet;
  if (gain && volonte) gain.gain.setTargetAtTime(muet ? 0 : 0.83, son.currentTime, 0.012);
  $('muet').setAttribute('aria-pressed', String(muet));
  $('muet').textContent = muet ? 'Rétablir' : 'Silence';
};
$('noir').onclick = () => {
  const v = $('voile');
  v.hidden = !v.hidden;
  $('noir').setAttribute('aria-pressed', String(!v.hidden));
  $('noir').textContent = v.hidden ? 'Noir' : 'Lumière';
  if (v.hidden) peindre(derniere, true);
};
async function actualiser() {
  const clef = essai;
  if (volonte && source) return;
  try {
    const r = await fetch('/etat', { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw Error();
    const etat = await r.json();
    if (clef !== essai || source) return;
    $('nuit').textContent = 'Nuit ' + etat.nuit;
    $('fruit').hidden = !etat.veille;
    $('etat').textContent = etat.fin ? 'Extinction' : 'Bois en veille';
    if (etat.fin) {
      retirer('Plus de fruit. La salle reste ouverte sur ce silence.', true);
      return;
    }
    fin = false;
    bouton.disabled = false;
    if (!volonte) bouton.textContent = 'Écouter le direct';
  } catch {
    if (clef === essai && !volonte)
      avis('La salle est indisponible. Nouvelle tentative automatique.');
  }
}
window.addEventListener('pagehide', () => retirer('Ton fauteuil est libre.'));
actualiser();
setInterval(actualiser, 10000);
