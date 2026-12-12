// L'adresse publique n'est pas un proxy vers clairiere.mjs. Aucun contrôle
// d'interprète, fichier arbitraire ou réseau domestique derrière ce serveur.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MS } from '../place-vide/table.mjs';
import { Fauteuils } from './fauteuils.mjs';
import { Fil } from './fil.mjs';
import { reserve, premierHiver } from './reserve.mjs';

// Chemins constants lus une seule fois. Ni répertoire exposé ni chemin construit
// à partir de la requête ; les modules sont ceux du moteur réel de l'atelier.
const fichiers = new Map(
  [
    ['/', ['text/html', 'atelier/veille/seuil.html']],
    ['/bois.css', ['text/css', 'atelier/veille/bois.css']],
    ...[
      'atelier/veille/public.mjs',
      'atelier/veille/echo.mjs',
      'atelier/foret/gravure.mjs',
      'atelier/foret/chambre.mjs',
      'atelier/foret/fruit.mjs',
      'atelier/foret/nerf.mjs',
      'atelier/foret/membrane.mjs',
      'atelier/place-vide/attente.mjs',
      'atelier/place-vide/table.mjs',
      'atelier/place-vide/futurs.mjs',
      'src/hasard.js',
      'src/solfege.js',
      'src/son/perception.js',
    ].map((p) => ['/' + p, ['text/javascript', p]]),
  ].map(([route, [type, rel]]) => [
    route,
    [type, readFileSync(new URL('../../' + rel, import.meta.url))],
  ]),
);

export async function ouvrir({ fichier, port = 0, hote = '127.0.0.1', limite = 12 }) {
  const sol = reserve(fichier),
    bois = sol.bois,
    fil = new Fil(),
    salle = new Fauteuils(limite);
  let minuteur,
    ferme = false,
    bilan,
    dernier = bois.t,
    retards = 0;
  const fin = new Promise((r) => {
    bilan = r;
  });
  const serveur = createServer(
    {
      maxHeaderSize: 8192,
      headersTimeout: 8000,
      requestTimeout: 10000,
      highWaterMark: 131072,
      keepAliveTimeout: 5000,
    },
    (req, res) => {
      const repondre = (code, data, type = 'application/json') => {
        if (res.destroyed || res.headersSent) return;
        res.writeHead(code, { 'Content-Type': type + '; charset=utf-8' });
        res.end(type === 'application/json' ? JSON.stringify(data) : data);
      };
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      );
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('Allow', 'GET, HEAD');
        res.setHeader('Connection', 'close');
        return repondre(405, 'Lecture seule.');
      }
      if (req.headers['transfer-encoding'] || Number(req.headers['content-length'] || 0) > 0) {
        res.setHeader('Connection', 'close');
        return repondre(400, 'Sans corps.');
      }
      if (ferme) return repondre(503, 'La salle ferme.');
      const route = req.url.split('?', 1)[0];
      const fichier = fichiers.get(route);
      if (fichier) return repondre(200, fichier[1], fichier[0]);
      if (route === '/sante') return repondre(200, { etat: bois.fini ? 'extinction' : 'veille' });
      if (route === '/etat')
        return repondre(200, {
          format: 'clinamen/veille-1',
          t: bois.t,
          nuit: bois.nuit,
          hiver: dernier,
          fin: bois.fini,
          veille: bois.places.length,
          ms: MS,
          jeu: bois.jeu.length,
        });
      if (route === '/fruit') {
        const p = bois.places[0];
        if (!p) return repondre(404, 'Aucun fruit disponible.');
        res.setHeader('Content-Disposition', `attachment; filename="clinamen-${p.id}.json"`);
        return repondre(200, p.fruit);
      }
      if (route === '/flux') {
        if (bois.fini) return repondre(410, 'La forêt est éteinte.');
        if (req.method === 'HEAD') return repondre(200, '', 'text/event-stream');
        if (!salle.rejoindre(res, fil.ouvrir())) {
          if (!res.headersSent && !res.destroyed) {
            res.setHeader('Retry-After', '10');
            repondre(503, 'Salle pleine.');
          }
        }
        return;
      }
      return repondre(404, 'Hors salle.');
    },
  );
  serveur.maxConnections = 64;
  serveur.maxRequestsPerSocket = 256;
  try {
    await new Promise((ok, non) => {
      serveur.once('error', non);
      serveur.listen(port, hote, () => {
        serveur.off('error', non);
        ok();
      });
    });
  } catch (e) {
    sol.fermer();
    throw e;
  }
  function fermer(erreur) {
    if (ferme) return;
    ferme = true;
    clearTimeout(minuteur);
    // Un redémarrage technique n'est pas un geste musical. On revient au
    // dernier hiver validé, on ne crée pas une coupe arbitraire de plus.
    salle.finir();
    serveur.close(() => bilan({ erreur, dernier, retards }));
    serveur.closeAllConnections();
    sol.fermer();
  }
  serveur.on('error', fermer);
  let prochain = performance.now();
  function jouer() {
    if (ferme || bois.fini) return;
    try {
      const bloc = bois.pas();
      const paquet = fil.trame(bois, bloc);
      if (bloc.bilan) {
        sol.sauver();
        dernier = bois.t;
      }
      if (salle.taille) salle.diffuser(paquet.t, JSON.stringify(paquet));
      if (bois.fini) {
        salle.finir(true);
        return;
      }
      prochain += MS;
      const maintenant = performance.now();
      if (prochain < maintenant - MS) {
        prochain = maintenant;
        retards++;
      }
      minuteur = setTimeout(jouer, Math.max(0, prochain - maintenant));
    } catch (e) {
      fermer(e);
    }
  }
  const adresse = serveur.address();
  jouer();
  return { port: adresse.port, fermer, fin };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const fichier = process.env.SOL || './veille.sqlite';
  if (process.argv[2] === 'init') {
    const sol = reserve(fichier, premierHiver());
    sol.fermer();
    console.log('Hiver 1000 déposé.');
  } else {
    if (process.argv[2]) throw Error('Usage : node serveur.mjs [init]');
    const port = Number(process.env.PORT ?? 4190);
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('PORT invalide.');
    const direct = await ouvrir({
      fichier,
      hote: process.env.CLINAMEN_PUBLIC === '1' ? '0.0.0.0' : '127.0.0.1',
      port,
    });
    for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => direct.fermer());
    console.log(JSON.stringify({ port: direct.port }));
    const { erreur, dernier, retards } = await direct.fin;
    console.log(JSON.stringify({ dernier, retards }));
    if (erreur) throw erreur;
  }
}
