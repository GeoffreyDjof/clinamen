import { branches, graftStudy } from './coupe.mjs';
import { MAX_BYTES, readSpore, remains } from './futurs.mjs';
import { diptych } from './pli.mjs';
import { Light } from './lumiere.mjs';
import { Scene, partition } from './scene.mjs';
import { SAMPLES, HZ, SR, NAMES } from './table.mjs';
const $ = (q) => document.querySelector(q),
  go = $('#go'),
  take = $('#take'),
  graft = $('#graft'),
  piece = $('#piece'),
  grow = $('#grow'),
  cut = $('#cut'),
  save = $('#save'),
  load = $('#load'),
  file = $('#file'),
  root = $('#root'),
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
const prem = PREMIERE,
  halo = SPORE;
let bud = halo;
$('#succession').hidden = direct;
piece.hidden = graft.hidden = $('#forkInfo').hidden = direct || !halo;
function buttons() {
  const n = bud?.gestes.length;
  $('#bud').textContent = !bud
    ? 'En attente d’une spore'
    : bud === halo
      ? 'Le halo de Gemma'
      : !n
        ? 'Fin de lignée'
        : `${n} geste${n > 1 ? 's' : ''} en attente`;
  grow.hidden = !!active?.branch;
  cut.hidden = !active?.branch;
  cut.disabled = !!active?.cutting;
  root.hidden = !halo || bud === halo;
  root.disabled = load.disabled = piece.disabled = graft.disabled = !!active;
  save.disabled = grow.disabled = !!active || !n;
}
buttons();
echo.hidden = take.hidden = direct || !prem;
go.textContent = direct ? 'Entrer dans le direct' : 'Ouvrir la salle';
$('#mode').textContent = direct ? 'Plateau · en direct' : 'Trois résidentes · hors ligne';
$('#explain').textContent = direct
  ? 'Le Studio tient une seule scène. Tes gestes et les retraits de mains changent le son de tous les sièges. Silence ne ferme que le tien.'
  : !prem
    ? 'Salle vierge. Charge une spore reçue, puis fais pousser. Sans spore, seul le jeu libre est disponible. Aucune lettre de concert dans ce fichier.'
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
  buttons();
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
      say(f.turn === 1 ? 'I　·　Les deux grains de Qwen.' : 'II　·　Sans le second grain.');
    }
    if (f.night)
      say(
        a.graft
          ? ['I', 'II', 'III'][f.night.branch]
          : `${f.night.branch ? 'II' : 'I'}　·　Nuit ${f.night.night + 1} / 3`,
      );
    light.add(f);
    dirty = true;
    if (f.away) flag(f.away);
    for (const [id, { until }] of a.locks) if (f.t >= until) a.locks.delete(id);
    $('#clock').textContent = clock(f.t / HZ);
  }
  if (dirty && !blind && (!reduced || light.frame.t % 6 === 0)) light.draw();
  a.raf = requestAnimationFrame(() => paint(a));
}
function local(a, replay) {
  const suite = a.graft ? graftStudy(halo) : replay === 'coupe' ? branches(halo) : null;
  const pair = replay === 'pair' ? diptych(prem) : null;
  const seed = replay ? prem.seed : crypto.getRandomValues(new Uint32Array(1))[0],
    scene = suite ? { at: 0 } : new Scene(seed, { spore: a.branch ? bud : undefined });
  a.scene = scene;
  let step = replay && !suite && !pair ? partition(prem.events) : (s) => s.tick();
  say(
    suite
      ? a.graft
        ? 'Trois témoins, un seul changement.'
        : 'Deux branches, trois nuits chacune.'
      : replay
        ? 'La première nuit · reprise des gestes du Studio, réponses calculées ici.'
        : 'Trois réseaux dans cette salle. Tu peux te taire.',
  );
  if (a.branch)
    say(
      'Touche la table. Le trajet dure deux secondes. Coupe avant le contact pour le transmettre.',
    );
  function pump() {
    if (a !== active || a.cutting) return;
    while (a.origin == null || a.origin + scene.at / HZ < context.currentTime + 0.135) {
      const next = suite?.next();
      if (suite ? next.done : replay && scene.at >= (pair ? pair.length : prem.ticks)) {
        a.end = setTimeout(
          () => {
            if (a === active)
              hush(
                a.graft
                  ? 'III : le grain de I greffé sur II, une nuit avant ces trois écoutes.'
                  : suite
                    ? 'Deux lignées. Entre les deux premières coupes : 40 millisecondes.'
                    : pair
                      ? 'Sans le grain de Qwen, Éclisse pince à 1,04 s dans le second passage.'
                      : 'Fin de la première nuit.',
              );
          },
          Math.max(0, 1000 * (a.origin + scene.at / HZ - context.currentTime)),
        );
        return;
      }
      let { frame, pcm } = suite ? next.value : pair ? pair[scene.at++] : step(scene);
      if (suite) scene.at++;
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
    if (session !== info.session) a.locks.clear();
    session = info.session;
    a.succession = info.succession;
    $('#invites').textContent = info.models.length
      ? `Invitées sollicitées : ${info.models.join(' et ')}. Une arrivée hors délai ne joue pas.`
      : 'Aucun modèle de conversation invité.';
    say(
      info.succession
        ? 'Les futurs empêchés · La régie recueillera les gestes en vol au rideau.'
        : 'Tu viens d’entrer. Les autres fauteuils entendent la même scène.',
    );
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
  let a = {
    queue: [],
    nodes: new Set(),
    origin: null,
    recent: -1,
    branch: replay === 'bud',
    graft: replay === 'graft',
    locks: new Map(),
  };
  active = a;
  buttons();
  try {
    context ||= new (window.AudioContext || window.webkitAudioContext)();
    a.master = context.createGain();
    a.master.gain.value = 0.78;
    a.master.connect(context.destination);
    await context.resume();
    if (a !== active) return;
    if (direct) live(a);
    else {
      local(a, a.branch ? false : replay);
      enable(!replay || a.branch);
    }
    paint(a);
  } catch (e) {
    if (active === a) hush('La salle n’a pas pu ouvrir le son. ' + e.message);
  }
}
async function offer(g) {
  const a = active;
  if (!a || hands[0].disabled || a.recent < 0) return;
  g.at = direct ? a.recent + 9 : a.scene.at;
  if ((a.branch || a.succession) && g.id === 6) g.at += 2 * HZ;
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
  if (g.id < 3) {
    if (status === 'reçu' && a.locks.has(g.id)) a.locks.get(g.id).until = g.at;
    else a.locks.delete(g.id);
  }
  if (status !== 'reçu') say('Geste non joué : ' + status + '.');
  else if (g.id < 3)
    say(
      `${NAMES[g.id]} ${g.away ? 'retire sa main, mais reste à l’écoute.' : 'reprend sa place.'}`,
    );
}
function leave(i) {
  if (!active || hands[i].disabled || active.recent < 0 || active.locks.has(i)) return;
  active.locks.set(i, {});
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
graft.onclick = () => {
  graft.blur();
  start('graft');
};
piece.onclick = () => {
  piece.blur();
  start('coupe');
};
grow.onclick = () => {
  grow.blur();
  start('bud');
};
// Stop generating now, drain the blocks Web Audio already owns. Esc is
// deliberately not a cut; the old spore remains available after an abort.
cut.onclick = () => {
  const a = active;
  if (!a?.branch || a.cutting || !a.scene) return;
  let next;
  try {
    next = remains(a.scene);
  } catch {
    say('Trop de gestes en vol. Laisse-en sonner avant de couper.');
    return;
  }
  a.cutting = true;
  clearTimeout(a.pump);
  enable(false);
  buttons();
  const wait = Math.max(0, a.origin + a.scene.at / HZ - context.currentTime);
  a.master.gain.setTargetAtTime(0, context.currentTime + Math.max(0, wait - 0.007), 0.001);
  a.end = setTimeout(() => {
    if (active !== a) return;
    bud = next;
    hush(
      next.gestes.length
        ? 'Coupe. Fais pousser la suite ici ou emporte la spore.'
        : 'Aucun geste en vol. La lignée s’arrête ici.',
    );
  }, wait * 1000);
};
root.onclick = () => {
  bud = halo;
  buttons();
  say('Le halo prévu à 120,68 s.');
};
save.onclick = () => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(bud) + '\n'], { type: 'application/json' }),
  );
  const link = document.createElement('a');
  link.download = 'spore.json';
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
load.onclick = () => file.click();
file.onchange = async () => {
  const f = file.files[0];
  file.value = '';
  if (!f || active) return;
  try {
    if (f.size > MAX_BYTES) throw Error('Spore trop volumineuse.');
    const next = readSpore(JSON.parse(await f.text()));
    if (active) return;
    if (!next.gestes.length) throw Error('Spore vide : fin de lignée.');
    bud = next;
    buttons();
    say('Spore reçue. Fais pousser.');
  } catch (e) {
    if (!active) say('Fichier refusé. La spore précédente est intacte.');
  }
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
  else if (e.key.toLowerCase() === 'c' && active?.branch) cut.click();
  else if (e.key.toLowerCase() === 'n') dark.click();
  else if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) leave(Number(e.code.slice(-1)) - 1);
  else if (e.code === 'Space' && !e.target.closest('button,summary')) {
    e.preventDefault();
    if (active) strike();
    else go.click();
  }
});
addEventListener('pagehide', () => hush());
