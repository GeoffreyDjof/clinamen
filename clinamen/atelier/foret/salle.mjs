import { Bois } from './bois.mjs';
import { Gravure } from './gravure.mjs';
import { SR, SAMPLES } from '../place-vide/table.mjs';
import graine from './temoins/b.json';
import apresFilm from './temoins/apres-le-film.json';
import hiverLong from './temoins/hiver-long.json';
import sansNote from './temoins/fruit-1626.json';

const $ = (id) => document.getElementById(id);
const direct = document.documentElement.hasAttribute('data-direct');
const toile = $('bois'),
  plaque = new Gravure(toile);
const nouveau = () => new Bois(crypto.getRandomValues(new Uint32Array(1))[0], [graine]);
let b = nouveau(),
  image = b.image(),
  audio,
  gain,
  source,
  file = [],
  prochain = 0,
  actif = false,
  muet = false,
  corde = 5;
let outil = '',
  version = 0,
  dernier = -1;
const avis = (s) => ($('avis').textContent = s);
$('immobile').checked = matchMedia('(prefers-reduced-motion: reduce)').matches;
function peindre(f, force = false) {
  image = f;
  if (force || !$('immobile').checked || dernier !== f.nuit) {
    if ($('voile').hidden) plaque.draw(f);
  }
  dernier = f.nuit;
  const corps = f.nodes.filter((n) => n.etat === 'jeu').length;
  const attente = f.nodes.filter((n) => n.etat === 'veille').length;
  $('nuit').textContent = f.nuit ? 'Nuit ' + f.nuit : 'Prologue';
  $('etat').textContent = !actif
    ? direct
      ? 'Fauteuil libre'
      : b.fini
        ? 'Forêt éteinte'
        : b.t
          ? 'En suspens'
          : 'La graine'
    : corps === 2
      ? 'Deux tables'
      : corps === 1
        ? 'Une table'
        : 'Dormance';
  $('dormantes').textContent = `${attente} en veille · ${f.pending.length} en chemin`;
}
function taille() {
  const scale = Math.min(2, 1700 / toile.clientWidth, window.devicePixelRatio || 1);
  toile.width = Math.max(1, Math.round(toile.clientWidth * scale));
  toile.height = Math.max(1, Math.round(toile.clientHeight * scale));
  peindre(image, true);
}
new ResizeObserver(taille).observe(toile);
function outils() {
  $('jouer').disabled = !direct && b.fini;
  $('jouer').textContent = direct
    ? actif
      ? 'Quitter le direct'
      : 'Écouter le direct'
    : actif
      ? 'Suspendre'
      : b.t
        ? 'Reprendre'
        : 'Entrer dans le bois';
  if (direct) return;
  $('couper').disabled = !b.chambre;
  const sel = $('choix'),
    ancien = sel.value;
  sel.replaceChildren(...b.places.map((p) => new Option(`n° ${p.id}`, p.id)));
  if (b.places.some((p) => String(p.id) === ancien)) sel.value = ancien;
  for (const id of ['choix', 'reveil', 'prendre']) $(id).disabled = !sel.value;
}
// Garder seulement l’enveloppe du dernier bloc déjà confié à Web Audio.
// Ne pas altérer le PCM de la chambre ni utiliser le bouton Silence pour la coupe.
let dernierBloc;
function relacher() {
  if (!dernierBloc || !audio || prochain <= audio.currentTime) return;
  const debut = Math.max(audio.currentTime, prochain - 256 / SR);
  dernierBloc.gain.setValueAtTime(1, debut);
  dernierBloc.gain.linearRampToValueAtTime(0, prochain);
  dernierBloc = null;
}
function son({ frame, pcm }) {
  const t = audio.currentTime;
  if (prochain < t + 0.004) prochain = t + (direct ? 0.22 : 0.045);
  if (prochain > t + 0.65) return;
  const buf = audio.createBuffer(2, SAMPLES, SR);
  for (let d = 0; d < 2; d++) {
    const canal = buf.getChannelData(d);
    for (let i = 0; i < SAMPLES; i++) canal[i] = pcm[i * 2 + d] / 32768;
  }
  const voix = audio.createBufferSource();
  voix.buffer = buf;
  dernierBloc = audio.createGain();
  voix.connect(dernierBloc).connect(gain);
  voix.start(prochain);
  file.push({ frame, temps: prochain });
  prochain += SAMPLES / SR;
  if (file.length > 40) file.shift();
}
function dessiner() {
  let vue;
  while (file.length && file[0].temps <= audio.currentTime) vue = file.shift().frame;
  if (vue) peindre(vue);
  if (actif || file.length) animation = requestAnimationFrame(dessiner);
  else peindre(direct ? image : b.image(), true);
}
let pompe, animation;
function arret(message) {
  if (direct) relacher();
  version++;
  actif = false;
  source?.close();
  source = null;
  clearInterval(pompe);
  outils();
  avis(message);
  if (!file.length) peindre(direct ? image : b.image(), true);
}
function jouer() {
  if (audio.state !== 'running') return;
  // A slow table must still let the audience press Stop. Never chase
  // a moving target, and leave the browser after at most three blocks.
  const seuil = audio.currentTime + 0.115;
  for (let i = 0; i < 3 && prochain < seuil; i++) {
    const bloc = b.pas();
    if (!bloc) {
      arret('Plus de courant, plus de geste. La forêt s’est éteinte.');
      return;
    }
    son(bloc);
    if (bloc.debut || bloc.bilan) outils();
  }
}
function rejoindre() {
  const s = (source = new EventSource('/plateau'));
  s.onmessage = (e) => {
    if (source !== s || audio.state !== 'running') return;
    const { pcm, frame } = JSON.parse(e.data);
    const octets = Uint8Array.from(atob(pcm), (c) => c.charCodeAt(0));
    son({ frame, pcm: new Int16Array(octets.buffer) });
  };
  s.addEventListener('fin', () => arret('La clairière s’est refermée.'));
  s.onerror = () => {
    if (source === s) arret('Le direct s’est interrompu.');
  };
}
$('jouer').onclick = async () => {
  if (actif)
    return arret(
      direct
        ? 'Tu quittes la salle. Les autres restent.'
        : 'Le temps est suspendu. Les gestes attendent.',
    );
  const essai = ++version;
  try {
    if (!audio) {
      audio = new AudioContext();
      gain = audio.createGain();
      gain.gain.value = muet ? 0 : 0.85;
      gain.connect(audio.destination);
    }
    await audio.resume();
    if (essai !== version) return;
    actif = true;
    outils();
    avis(
      direct
        ? 'Tu entres dans le concert en cours.'
        : 'Touche la table. Coupe avant que ta pince arrive.',
    );
    if (direct) rejoindre();
    else {
      pompe = setInterval(jouer, 22);
      jouer();
    }
    cancelAnimationFrame(animation);
    animation = requestAnimationFrame(dessiner);
  } catch {
    arret('Ouverture du son impossible. Essaie un navigateur récent.');
  }
};
$('son').onclick = () => {
  muet = !muet;
  if (gain) gain.gain.setTargetAtTime(muet ? 0 : 0.85, audio.currentTime, 0.01);
  $('son').textContent = muet ? 'Rétablir' : 'Silence';
  $('son').setAttribute('aria-pressed', String(muet));
};
$('noir').onclick = () => {
  $('voile').hidden = !$('voile').hidden;
  $('noir').setAttribute('aria-pressed', String(!$('voile').hidden));
  $('noir').textContent = $('voile').hidden ? 'Noir' : 'Lumière';
  if ($('voile').hidden) peindre(image, true);
};
if (!$('planche').requestFullscreen) $('plein').hidden = true;
$('plein').onclick = () => {
  if (!$('voile').hidden) $('noir').click();
  $('planche')
    .requestFullscreen()
    .catch(() => avis('Plein écran indisponible.'));
};
$('immobile').onchange = () => peindre(image, true);
function couper() {
  const l = b.couper();
  if (!l) return;
  relacher();
  avis(
    l.enfants.length
      ? `${l.gestes} geste(s) et ${l.courants} courant(s) passent à ${l.enfants.length} fruit(s).`
      : 'Cette branche ne laisse rien.',
  );
  outils();
  if (!actif) peindre(b.image(), true);
}
$('couper').onclick = couper;
function toucher(reed) {
  if (direct || !actif) return;
  corde = reed;
  const ok = b.toucher(
    { kind: 'pince', reed, force: 0.78 },
    24,
    Number(b.jeu.length === 2 && reed > 5),
  );
  avis(
    ok
      ? `Corde ${reed + 1} en chemin. C pour couper.`
      : 'Entre deux nuits, les mains sont fermées.',
  );
}
toile.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0) return;
  const r = toile.getBoundingClientRect();
  toucher(Math.max(0, Math.min(11, Math.floor((12 * (e.clientX - r.left)) / r.width))));
};
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.target.matches('input,select')) return;
  if (e.key === 'Escape' && actif && !document.fullscreenElement) $('jouer').click();
  if (e.key.toLowerCase() === 'n') $('noir').click();
  if (direct) return;
  if (e.key.toLowerCase() === 'c') couper();
  if (e.target !== toile) return;
  if (e.key === ' ') {
    e.preventDefault();
    toucher(corde);
  }
  if (['ArrowRight', 'ArrowLeft'].includes(e.key)) {
    e.preventDefault();
    corde = (corde + (e.key === 'ArrowRight' ? 1 : 11)) % 12;
    avis('Corde ' + (corde + 1));
  }
});
function telecharger(nom, f) {
  const a = document.createElement('a');
  a.download = nom + '.json';
  a.href = URL.createObjectURL(new Blob([JSON.stringify(f) + '\n'], { type: 'application/json' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
$('reveil').onclick = () => {
  if (b.reveiller(Number($('choix').value))) avis('Fruit disponible après le repos. Il peut encore attendre.');
};
$('prendre').onclick = () => {
  const p = b.places.find((p) => p.id === Number($('choix').value));
  if (p) telecharger('bouture-' + p.id, p.fruit);
};
$('hiver').onclick = () => {
  couper();
  arret('Copie du sol en hiver. Tu peux reprendre ici ou ouvrir la copie ailleurs.');
  telecharger('hiver-' + b.nuit, b.sauver());
};
function remplacer(n, texte) {
  if ((b.t || b.places.length > 1) && !confirm('Remplacer le bois actuel sans le conserver ?'))
    return false;
  b = n;
  file = [];
  arret(texte);
  peindre(b.image(), true);
  return true;
}
function entrer(etat, indication) {
  if (!remplacer(etat, indication)) return;
  $('jouer').click();
  $('jouer').focus({ preventScroll: true });
}
$('suite').onclick = () => entrer(Bois.reprendre(apresFilm), 'La nuit qui manquait au film.');
$('mille').onclick = () => entrer(Bois.reprendre(hiverLong), 'Le millième hiver vient de finir.');
$('seule').onclick = () =>
  entrer(new Bois(53, [sansNote]), 'Sans note : six courants et pas un geste.');
$('neuf').onclick = () => remplacer(nouveau(), 'Nouvelles mains, même premier fruit.');
for (const cle of ['planter', 'ouvrir'])
  $(cle).onclick = () => {
    outil = cle;
    $('fichier').value = '';
    $('fichier').click();
  };
$('fichier').onchange = async (e) => {
  const fichier = e.target.files[0];
  if (!fichier) return;
  const op = outil;
  try {
    if (fichier.size > 524288) throw Error('Document trop volumineux.');
    const f = JSON.parse(await fichier.text());
    if (op === 'ouvrir')
      remplacer(Bois.reprendre(f), 'L’hiver est fini. Les dessins des mortes ont disparu.');
    else {
      b.planter(f);
      outils();
      if (!actif) peindre(b.image(), true);
      avis('Un fruit étranger attend son heure.');
    }
  } catch {
    avis('Impossible de lire ce document ici. Vérifie le format et la place disponible.');
  }
};
if (direct) {
  $('seuils').hidden = true;
  $('jardin').hidden = $('couper').hidden = $('raccourcis').hidden = true;
  $('source').textContent = 'Clairière · direct';
  avis('Les interprètes jouent, même sans nous.');
  $('invitation').textContent =
    'Ce fauteuil écoute une scène locale commune. La quitter ne coupe pas la nuit.';
  toile.setAttribute('aria-label', 'Gravure sonore du concert en direct');
  toile.style.cursor = 'default';
}
outils();
taille();
