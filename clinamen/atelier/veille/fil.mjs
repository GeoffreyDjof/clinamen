// Envoyer les causes acoustiques d'une seule nuit. Pas de PCM, d'état de
// réseau, de sol ni de graine des mains. Aucune écriture publique dans le bois.
import { GHOST } from '../place-vide/futurs.mjs';

export class Fil {
  #plan;
  #t;
  #pulsions;
  ouvrir() {
    if (!this.#plan) return null;
    return { t: this.#t, plan: this.#plan, pulsions: this.#pulsions };
  }
  trame(bois, { frame, debut, decisions }) {
    const { t, nuit, nodes, links, fin, pulsions } = frame;
    this.#t = t;
    this.#pulsions = pulsions.map((x) => Math.round(x * 255));
    // Les parents et les cordes du paysage ne changent qu'aux deux frontières.
    // Les gestes hérités et les décisions sont distincts : même les contacts
    // au pas 0, déjà consommés par pas(), doivent arriver à la bonne table.
    if (debut || !this.#plan || (this.#plan.fin && fin === 0)) {
      const gestes = bois.jeu.flatMap(({ fruit }, cote) =>
        fruit.gestes.map((g) => ({ ...g, cote, id: GHOST })),
      );
      this.#plan = {
        debut: t,
        nuit,
        nodes,
        links,
        fin,
        tables: bois.chambre?.tables.map((x) => x.seed) ?? [],
        gestes,
      };
      gestes.push(...decisions);
      return this.ouvrir();
    }
    if (decisions.length) this.#plan.gestes.push(...decisions);
    return { t, pulsions: this.#pulsions, ...(decisions.length ? { plus: decisions } : {}) };
  }
}
