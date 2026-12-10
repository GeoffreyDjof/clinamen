// Faux navigateur pour les tests (ce fichier n'est pas un test) : un Worker qui exécute le texte du Blob sur un
// faux « self », et le peu de DOM qu'il faut pour monter l'écran d'écriture.
import { resolveObjectURL } from 'node:buffer';

// Les workers créés depuis le dernier « avecFauxWorker ».
export const crees = [];

// Comme un vrai worker, il clone ce qui passe, détache les tampons transférés, et dit ses exceptions par « onerror ».
export class FauxWorker {
  constructor(adresse) {
    crees.push(this);
    this.termine = false;
    const self = {
      postMessage: (m, transferts = []) => {
        const copie = structuredClone(m, { transfer: transferts });
        queueMicrotask(() => { if (!this.termine) this.onmessage({ data: copie }); });
      },
    };
    this.pret = resolveObjectURL(adresse).text().then((texte) => {
      new Function('self', texte)(self);
      return self;
    });
  }
  postMessage(data) {
    const copie = structuredClone(data);
    this.pret.then((self) => {
      try {
        self.onmessage({ data: copie });
      } catch (erreur) {
        if (!this.termine) this.onerror({ message: String(erreur), preventDefault() {} });
      }
    });
  }
  terminate() {
    this.termine = true;
  }
}

// Exécute « corps » dans un monde où « window » et « Worker » existent.
export async function avecFauxWorker(corps) {
  crees.length = 0;
  const avant = { window: globalThis.window, Worker: globalThis.Worker };
  globalThis.window ??= globalThis;
  globalThis.Worker = FauxWorker;
  try {
    await corps();
  } finally {
    for (const [cle, valeur] of Object.entries(avant)) {
      if (valeur === undefined) delete globalThis[cle];
      else globalThis[cle] = valeur;
    }
  }
}

// Un élément de DOM minimal : ses enfants naissent à la demande (querySelector), ses écouteurs se rangent dans
// « ecouteurs », et « surAjout » voit passer ce qu'on lui ajoute.
export function fauxElement(surAjout = () => {}) {
  const enfants = new Map();
  return {
    classList: { add() {}, remove() {} },
    style: {},
    ecouteurs: {},
    setAttribute() {},
    addEventListener(nom, f) { this.ecouteurs[nom] = f; },
    removeEventListener() {},
    remove() {},
    click() {},
    querySelector(selecteur) {
      if (!enfants.has(selecteur)) enfants.set(selecteur, fauxElement(surAjout));
      return enfants.get(selecteur);
    },
    appendChild(enfant) { surAjout(enfant); },
  };
}
