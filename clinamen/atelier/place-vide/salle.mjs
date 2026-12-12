import { diptych } from './pli.mjs';
import { Light } from './lumiere.mjs';
import { Scene, partition } from './scene.mjs';
import { SAMPLES, HZ, SR, NAMES } from './table.mjs';
const $ = (q) => document.querySelector(q),
  go = $('#go'),
  take = $('#take'),
  echo = $('#echo'),
  stop = $('#stop'),
  dark = $('#dark'),
  hands = [...document.querySelectorAll('[data-id]')],
  sheet = $('#stage'),
  light = new Light(sheet),
  direct = location.protocol === 'http:' && location.pathname === '/direct',
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const say = (s) => ($('#status').textContent = s),
  clock = (n) => `${Math.floor(n / 60)}:${('0' + Math.floor(n % 60)).slice(-2)}`;
let context,
  session = null,
  active = null,
  blind = false;
const prem = PREMIERE;
echo.hidden = take.hidden = direct || !prem;
go.textContent = direct ? 'Entrer dans le direct' : 'Ouvrir la salle';
$('#mode').textContent = direct ? 'Plateau · en direct' : 'Trois résidentes · hors ligne';
$('#explain').textContent = direct
  ? 'Le Studio tient une seule scène. Tes gestes et les retraits de mains changent le son de tous les sièges. Silence ne ferme que le tien.'
  : 'Ouvrir la salle lance trois petits réseaux ici et maintenant, avec une graine neuve. La première nuit rejoue les gestes des invitées recueillis au Studio ; les trois résidentes recalculent leurs réponses. Aucun grand modèle ne tourne dans ce fichier.';
function enable(b) {
  for (let h of hands) h.disabled = !b;
}
enable(false);
function flag(state) {
  for (let i = 0; i < 3; i++) hands[i].setAttribute('aria-pressed', String(state[i]));
}
function hush(msg = 'Silence.') {
  let a = active;
  active = null;
  enable(false);
  flag([false, false, false]);
  if (a) {
    clearTimeout(a.pump);
    clearTimeout(a.end);
    cancelAnimationFrame(a.raf);
    a.bus?.close();
    for (let node of a.nodes) {
      node.stop();
      node.disconnect();
    }
    a.master?.disconnect();
  }
  light.reset();
  $('#clock').textContent = '0:00';
  stop.disabled = true;
  go.disabled = false;
  echo.disabled = take.disabled = false;
  say(msg);
}
function schedule(a, frame, pcm) {
  let now = context.currentTime;
  if (
    a.origin == null ||
    a.origin + frame.t / HZ < now + 0.008 ||
    a.origin + frame.t / HZ > now + 1.25
  ) {
    if (a.origin != null) {
      for (let node of a.nodes) {
        node.stop();
        node.disconnect();
      }
      a.nodes.clear();
      a.queue.length = 0;
      light.reset();
      say('Le fauteuil a repris le temps de la salle.');
    }
    a.origin = now + (direct ? 0.26 : 0.08) - frame.t / HZ;
  }
  let buf = context.createBuffer(2, SAMPLES, SR);
  for (let c = 0; c < 2; c++) {
    let channel = buf.getChannelData(c);
    for (let k = 0; k < SAMPLES; k++) channel[k] = pcm[2 * k + c] / 32768;
  }
  const node = context.createBufferSource();
  node.buffer = buf;
  node.connect(a.master);
  a.nodes.add(node);
  node.onended = () => {
    a.nodes.delete(node);
    node.disconnect();
  };
  node.start(a.origin + frame.t / HZ);
  a.queue.push(frame);
  if (a.queue.length > 150) a.queue.shift();
  a.recent = frame.t;
}
function paint(a) {
  if (a !== active) return;
  let dirty = false;
  let due = (context.currentTime - a.origin) * HZ;
  while (a.queue.length && a.queue[0].t <= due) {
    let f = a.queue.shift();
    if (f.turn) {
      light.reset();
      say(f.turn === 1 ? 'I　·　Les deux grains de Qwen.' : 'II　·　Sans le second grain.');
    }
    light.add(f);
    dirty = true;
    flag(f.away);
    $('#clock').textContent = clock(f.t / HZ);
  }
  if (dirty && !blind && (!reduced || light.frame.t % 6 === 0)) light.draw();
  a.raf = requestAnimationFrame(() => paint(a));
}
function local(a, replay) {
  const pair = replay === 'pair' ? diptych(prem) : null;
  const seed = replay ? prem.seed : crypto.getRandomValues(new Uint32Array(1))[0],
    scene = new Scene(seed);
  a.scene = scene;
  let step = replay ? partition(prem.events) : (s) => s.tick();
  say(
    replay
      ? 'La première nuit · reprise des gestes du Studio, réponses calculées ici.'
      : 'Trois réseaux dans cette salle. Tu peux te taire.',
  );
  function pump() {
    if (a !== active) return;
    while (a.origin == null || a.origin + scene.at / HZ < context.currentTime + 0.135) {
      if (replay && scene.at >= (pair ? pair.length : prem.ticks)) {
        a.end = setTimeout(
          () => {
            if (a === active)
              hush(
                pair
                  ? 'Sans le grain de Qwen, Éclisse pince à 1,04 s dans le second passage.'
                  : 'Fin de la première nuit.',
              );
          },
          Math.max(0, 1000 * (a.origin + scene.at / HZ - context.currentTime)),
        );
        return;
      }
      let { frame, pcm } = pair ? pair[scene.at++] : step(scene);
      schedule(a, frame, pcm);
    }
    a.pump = setTimeout(pump, 20);
  }
  pump();
}
function live(a) {
  const bus = new EventSource('/plateau');
  a.bus = bus;
  bus.addEventListener('salle', (e) => {
    if (a !== active) return;
    let info = JSON.parse(e.data);
    session = info.session;
    $('#invites').textContent = info.models.length
      ? `Invitées sollicitées : ${info.models.join(' et ')}. Une arrivée hors délai ne joue pas.`
      : 'Aucun modèle de conversation invité.';
    say('Tu viens d’entrer. Les autres fauteuils entendent la même scène.');
    enable(true);
  });
  bus.onmessage = (e) => {
    if (a !== active) return;
    const { frame, audio } = JSON.parse(e.data),
      bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
    schedule(a, frame, new Int16Array(bytes.buffer));
  };
  bus.addEventListener('fin', () => {
    bus.close();
    if (a === active) {
      enable(false);
      a.end = setTimeout(
        () => {
          if (a === active) hush('Rideau.');
        },
        Math.max(0, 1000 * (a.origin + (a.recent + 1) / HZ - context.currentTime)),
      );
    }
  });
  bus.onerror = () => {
    if (a === active) {
      enable(false);
      say('Le plateau ne répond pas. Reconnexion…');
    }
  };
}
async function start(replay) {
  hush('Ouverture…');
  go.disabled = true;
  echo.disabled = take.disabled = true;
  stop.disabled = false;
  let a = { queue: [], nodes: new Set(), origin: null, recent: -1 };
  active = a;
  try {
    context ||= new (window.AudioContext || window.webkitAudioContext)();
    a.master = context.createGain();
    a.master.gain.value = 0.78;
    a.master.connect(context.destination);
    await context.resume();
    if (a !== active) return;
    if (direct) live(a);
    else {
      local(a, replay);
      enable(!replay);
    }
    paint(a);
  } catch (e) {
    if (active === a) hush('La salle n’a pas pu ouvrir le son. ' + e.message);
  }
}
async function offer(g) {
  const a = active;
  if (!a || hands[0].disabled || a.recent < 0) return;
  g.at = direct ? a.recent + 6 : a.scene.at;
  let status;
  try {
    if (direct) {
      const r = await fetch('/geste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Clinamen': session },
        body: JSON.stringify([g]),
      });
      status = (await r.json()).status;
    } else status = a.scene.offer(g);
  } catch {
    status = 'hors ligne';
  }
  if (a !== active) return;
  if (status !== 'reçu') say('Geste non joué : ' + status + '.');
  else if (g.id < 3)
    say(
      `${NAMES[g.id]} ${g.away ? 'retire sa main, mais reste à l’écoute.' : 'reprend sa place.'}`,
    );
}
function leave(i) {
  offer({ id: i, away: hands[i].getAttribute('aria-pressed') !== 'true' });
}
const strike = (p = 0.44) =>
  offer({ id: 6, kind: 'pince', reed: Math.max(0, Math.min(11, Math.floor(p * 12))), force: 0.83 });
hands.forEach((b, i) => (b.onclick = () => leave(i)));
sheet.onpointerdown = (e) => {
  const box = sheet.getBoundingClientRect();
  strike((e.clientX - box.left) / box.width);
};
go.onclick = () => {
  go.blur();
  start(false);
};
take.onclick = () => {
  take.blur();
  start(true);
};
echo.onclick = () => {
  echo.blur();
  start('pair');
};
stop.onclick = () => hush();
dark.onclick = () => {
  blind = !blind;
  dark.setAttribute('aria-pressed', String(blind));
  $('figure').classList.toggle('blind', blind);
  if (!blind) light.draw();
};
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
  if (e.key === 'Escape') hush();
  else if (e.key.toLowerCase() === 'n') dark.click();
  else if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) leave(Number(e.code.slice(-1)) - 1);
  else if (e.code === 'Space' && !e.target.closest('button,summary')) {
    e.preventDefault();
    if (active) strike();
    else go.click();
  }
});
addEventListener('pagehide', () => hush());
