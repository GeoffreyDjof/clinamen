// Lanceur Chrome via Playwright pour les outils d'écoute, de film et les tests navigateur.
// Essaie SwiftShader en headless, puis sans flags SwiftShader, puis headless:false si WebGL2 manque.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

export async function ouvrirClinamen({
  fichierHtml = path.join(ROOT, 'dist', 'clinamen.html'),
  exigerWebGL2 = false,
  viewport = { width: 1280, height: 720 },
  avantChargement = null,
  // Le nom de l'objet que la page pose sur « window » une fois chargée (« Un rien » pose UN_RIEN).
  api = 'CLINAMEN',
} = {}) {
  // Playwright est une dépendance de développement (npm install) ; chargé seulement quand on ouvre Chrome.
  const { chromium } = require('playwright');
  const url = pathToFileURL(path.resolve(fichierHtml)).href;

  const tentatives = [
    {
      nom: 'headless-swiftshader',
      headless: true,
      args: [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--autoplay-policy=no-user-gesture-required',
        '--disable-gpu-sandbox',
      ],
    },
    {
      nom: 'headless-defaut',
      headless: true,
      args: ['--autoplay-policy=no-user-gesture-required'],
    },
    {
      nom: 'headed-fallback',
      headless: false,
      args: ['--autoplay-policy=no-user-gesture-required'],
    },
  ];

  let derniereErreur = null;

  for (const essai of tentatives) {
    let browser = null;
    try {
      browser = await chromium.launch({
        channel: 'chrome',
        headless: essai.headless,
        args: essai.args,
      });
      const context = await browser.newContext({ viewport, offline: true });
      const page = await context.newPage();
      const erreursConsole = [];
      const requetesReseau = [];

      page.on('pageerror', (err) => erreursConsole.push(String(err.message || err)));
      page.on('console', (msg) => {
        if (msg.type() === 'error') erreursConsole.push(msg.text());
      });
      page.on('request', (req) => {
        if (/^https?:\/\//i.test(req.url())) requetesReseau.push(req.url());
      });

      if (avantChargement) {
        await avantChargement(page);
      }

      await page.goto(url, { waitUntil: 'load' });
      const okApi = await page.evaluate((nom) => Boolean(window[nom]), api);
      if (!okApi) {
        const msg = erreursConsole.length
          ? `Erreur de chargement ${path.basename(fichierHtml)} : ${erreursConsole.join(' | ')}`
          : `window.${api} absent après chargement`;
        await browser.close();
        throw new Error(msg);
      }

      if (exigerWebGL2) {
        const aWebGL2 = await page.evaluate(() => {
          const c = document.createElement('canvas');
          const gl = c.getContext('webgl2');
          // Ce contexte d'essai est rendu sur-le-champ : laissé au ramasse-miettes, il serait détruit plus tard, à un
          // instant quelconque, sur le fil principal, qui attend alors le processus graphique — une tâche de 90 à
          // 160 ms en rendu logiciel, au milieu de ce que l'outil mesure, et qui ne vient pas de l'instrument.
          gl?.getExtension('WEBGL_lose_context')?.loseContext();
          return Boolean(gl);
        });
        if (!aWebGL2) {
          await browser.close();
          derniereErreur = new Error(`WebGL2 indisponible en mode ${essai.nom}`);
          continue;
        }
      }

      return {
        browser,
        context,
        page,
        mode: essai.nom,
        erreursConsole,
        requetesReseau,
        async fermer() {
          await browser.close();
        },
      };
    } catch (err) {
      derniereErreur = err;
      if (browser) await browser.close().catch(() => {});
    }
  }

  throw derniereErreur || new Error('Impossible de lancer Chrome');
}
