import { SR } from './feuille.mjs';
import { piece } from './piece.mjs';
import { engrave } from './lumiere.mjs';
const $ = (q) => document.querySelector(q),
  canvas = $('#plate'),
  fig = $('figure'),
  stat = $('#status'),
  timeEl = $('#clock'),
  stopB = $('#stop');
let x,
  context,
  source,
  raf = 0,
  token = 0,
  blind = false,
  active = '',
  begin = 0,
  first = 0,
  last = 0;
const clockSec = (n) => `${Math.floor(n / 60)}:${('0' + Math.floor(n % 60)).slice(-2)}`;
function text(t) {
  stat.textContent = t;
}
function silence(notify = true) {
  token++;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (source) {
    source.onended = null;
    try {
      source.stop();
    } catch {}
    source.disconnect();
    source = null;
  }
  active = '';
  stopB.disabled = true;
  timeEl.textContent = '0:00';
  engrave(canvas, null);
  if (notify) text('Silence.');
}
function paint() {
  if (!source) return;
  let t = Math.min(last, first + Math.max(0, context.currentTime - begin) * 1000),
    i = Math.min(x.frames.length - 1, Math.floor(t / 40));
  if (!blind) engrave(canvas, active === 'zero' ? null : x.frames[i]);
  timeEl.textContent = clockSec(t / 1000);
  raf = requestAnimationFrame(paint);
}
async function play(key) {
  silence(false);
  let my = token;
  stopB.disabled = false;
  text('Les mains se préparent…');
  try {
    context ||= new (window.AudioContext || window.webkitAudioContext)();
    await context.resume();
    if (my !== token) return;
    x ||= piece();
    let bounds = x.spans[key] ?? [0, x.stats.ms];
    if (key === 'zero') bounds = [0, x.zero.ms];
    [first, last] = bounds;
    let samples =
      key === 'zero'
        ? x.zero.pcm
        : x.pcm.subarray(Math.round((first * SR) / 1000), Math.round((last * SR) / 1000));
    let buf = context.createBuffer(1, samples.length, SR);
    buf.copyToChannel(samples, 0);
    source = context.createBufferSource();
    source.buffer = buf;
    source.connect(context.destination);
    source.onended = () => {
      if (my !== token) return;
      silence(false);
      text('La feuille est libre.');
    };
    active = key;
    begin = context.currentTime + 0.035;
    source.start(begin);
    stopB.disabled = false;
    text(blind ? 'Écoute dans le noir.' : 'À l’écoute.');
    paint();
  } catch (e) {
    if (my === token) {
      silence(false);
      text('La sortie audio ne s’est pas ouverte : ' + e.message);
    }
  }
}
$('#play').onclick = () => play('tout');
stopB.onclick = () => silence();
for (let button of document.querySelectorAll('[data-key]'))
  button.onclick = () => play(button.dataset.key);
function blackout(v) {
  blind = v;
  fig.classList.toggle('blind', v);
  $('#blind').setAttribute('aria-pressed', String(v));
  $('#blind').textContent = v ? 'Revoir la feuille' : 'Écouter dans le noir';
  if (source) text(v ? 'Écoute dans le noir.' : 'À l’écoute.');
}
$('#blind').onclick = () => blackout(!blind);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    silence();
  }
});
window.addEventListener('pagehide', () => silence(false));
engrave(canvas, null);
if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) blackout(true);
// Reproducible projector hook, only when explicitly requested. No listener or network.
if (location.hash === '#projection')
  window.projection = () => {
    let p = piece();
    return {
      frames: p.frames.length,
      draw: (i) => {
        engrave(canvas, p.frames[i]);
        return canvas.toDataURL('image/jpeg', 0.91).split(',')[1];
      },
    };
  };
