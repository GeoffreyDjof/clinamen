// Au fauteuil : remettre le bois en vibration, jamais recalculer une décision.
import { Table, SAMPLES } from '../place-vide/table.mjs';
import { Bouche } from '../foret/chambre.mjs';

export class Echo {
  recevoir({ t, plan, plus, pulsions }) {
    if (plan) {
      this.plan = plan;
      this.t = plan.debut;
      this.tables = plan.tables.map((seed) => new Table(seed));
      this.bouche = this.tables.length === 2 ? new Bouche() : null;
      this.jeu = plan.nodes.filter((n) => n.etat === 'jeu').map((n) => n.id);
      this.attente = plan.gestes.slice();
      this.histoire = [];
      // Un visiteur arrivé en pleine phrase reconstruit uniquement les résonances.
      // Le moteur borne chaque nuit à 285 pas. Ne jamais lever un retard arbitraire.
      if (t < this.t || (this.tables.length && t - this.t >= plan.fin))
        throw Error('Nuit incohérente.');
      if (!this.tables.length) this.t = t;
      while (this.t < t) this.pas();
    }
    if (t !== this.t) throw Error('Il manque un geste. Redemander une entrée.');
    if (plus) this.attente.push(...plus);
    const { nuit, nodes, links, fin, debut } = this.plan;
    const { pcm, sensory, field, croisement } = this.pas();
    return {
      pcm,
      frame: {
        t,
        nuit,
        links,
        fin: fin ? fin - (t - debut) : 0,
        nodes: nodes.map((n) => ({ ...n, age: n.age + (t - debut) })),
        gestes: this.histoire,
        pending: this.attente.map((g) => ({
          id: this.jeu[g.cote],
          reed: g.reed,
          force: g.force,
          dans: g.at - (t - debut),
        })),
        field,
        ear: sensory,
        croisement: croisement || 0,
        pulsions: pulsions.map((v) => v / 255),
      },
    };
  }
  pas() {
    const t = this.t++,
      k = t - this.plan.debut;
    if (!this.tables.length)
      return {
        pcm: new Int16Array(SAMPLES * 2),
        field: Array(12).fill(0),
        sensory: Array(6).fill(0),
      };
    this.histoire = this.histoire.filter((g) => t - g.t < 32);
    this.attente = this.attente.filter((g) => {
      if (g.at !== k) return true;
      this.tables[g.cote].excite(g, k);
      this.histoire.push({ t, reed: g.reed, kind: g.kind, force: g.force, id: this.jeu[g.cote] });
      return false;
    });
    const a = this.tables[0].render();
    const son = this.bouche ? this.bouche.croiser(a, this.tables[1].render()) : a;
    if (k + 1 === this.plan.fin) {
      for (let j = 0; j < 256; j++)
        for (let d = 0; d < 2; d++) {
          const i = (SAMPLES - 1 - j) * 2 + d;
          son.pcm[i] = Math.round((son.pcm[i] * j) / 255);
        }
    }
    return son;
  }
}
