// Un volume local, un seul écrivain, un seul dernier hiver. Pas de graine de secours.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { Bois } from '../foret/bois.mjs';

export const premierHiver = () =>
  JSON.parse(readFileSync(new URL('../foret/temoins/hiver-long.json', import.meta.url)));

export function reserve(fichier, initial) {
  const neuf = initial !== undefined;
  if (neuf === existsSync(fichier))
    throw Error(neuf ? 'Volume déjà initialisé.' : 'Hiver absent. Aucune germination automatique.');
  // Deux processus qui ouvriraient un fichier neuf doivent encore obtenir le
  // verrou SQLite, et la création de la table n'écrase jamais un sol existant.
  const base = new DatabaseSync(fichier);
  try {
    base.exec(
      'PRAGMA busy_timeout=0; PRAGMA locking_mode=EXCLUSIVE; PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;',
    );
    base.exec('BEGIN EXCLUSIVE');
    if (neuf) {
      const sol = Bois.reprendre(initial).sauver();
      base.exec(
        'CREATE TABLE terre (id INTEGER PRIMARY KEY CHECK(id=1), hiver TEXT NOT NULL) STRICT',
      );
      base.prepare('INSERT INTO terre VALUES (1, ?)').run(JSON.stringify(sol));
    }
    const lire = base.prepare('SELECT hiver FROM terre WHERE id=1');
    const bois = Bois.reprendre(JSON.parse(lire.get().hiver));
    base.exec('COMMIT'); // locking_mode EXCLUSIVE conserve le verrou, même entre les nuits.
    const ecrire = base.prepare('UPDATE terre SET hiver=? WHERE id=1');
    return {
      bois,
      sauver() {
        const sol = bois.sauver();
        if (ecrire.run(JSON.stringify(sol)).changes !== 1) throw Error('Aucun sol écrit.');
      },
      fermer() {
        base.close();
      },
    };
  } catch (e) {
    base.close();
    throw e;
  }
}
