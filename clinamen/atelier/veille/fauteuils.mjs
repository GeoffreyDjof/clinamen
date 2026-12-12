export class Fauteuils {
  #limite;
  #clients = new Set();

  constructor(limite = 12) {
    this.#limite = limite;
  }

  get taille() {
    return this.#clients.size;
  }

  rejoindre(res, premier) {
    if (this.taille >= this.#limite || this.#clients.has(res)) return false;
    if (res.destroyed || res.writableEnded || res.headersSent) return false;

    this.#clients.add(res);
    try {
      const retirer = () => this.#clients.delete(res);
      res.on('error', () => this.#couper(res));
      res.once('close', retirer);
      res.once('finish', retirer);

      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      const accueil = premier
        ? `id: ${premier.t}\ndata: ${JSON.stringify(premier)}\n\n`
        : ': bienvenue\n\n';
      return this.#ecrire(res, accueil);
    } catch {
      this.#couper(res);
      return false;
    }
  }

  #couper(res) {
    this.#clients.delete(res);
    try {
      if (!res.destroyed) res.destroy();
    } catch {}
  }

  #ecrire(res, trame) {
    try {
      if (!res.destroyed && !res.writableEnded && res.write(trame)) {
        return this.#clients.has(res);
      }
    } catch {}
    // Contre-pression : déconnexion immédiate, sans attente de drain.
    this.#couper(res);
    return false;
  }

  diffuser(id, texte) {
    const trame = `id: ${id}\ndata: ${texte}\n\n`;
    for (const res of this.#clients) this.#ecrire(res, trame);
  }

  finir(extinction = false) {
    for (const res of this.#clients) {
      this.#clients.delete(res);
      try {
        res.end(extinction ? 'event: fin\ndata: {}\n\n' : 'event: reprise\ndata: {}\n\n');
      } catch {
        this.#couper(res);
      }
    }
  }
}
