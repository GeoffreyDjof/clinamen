// Scène lumineuse WebGL2 : orchestre les 4 passes (mémoire ping-pong, matière instanciée, bloom, final).
// Déterministe : un même ensemble (graine, événements, perception, pas dt) produit les mêmes images.

import {
  VERT_PLEIN_ECRAN,
  FRAG_MEMOIRE,
  VERT_MATIERE,
  FRAG_MATIERE,
  FRAG_MORPHOGENESE,
  FRAG_BLOOM_SEUIL,
  FRAG_FLOU,
  FRAG_FINAL,
} from './shaders.js';
import { SystemeParticules, CAPACITE_PARTICULES, FLOATS_PAR_INSTANCE } from './particules.js';

function compilerShader(gl, type, source) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, source);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Erreur shader WebGL2 : ${log}`);
  }
  return sh;
}

function creerProgramme(gl, vertSrc, fragSrc) {
  const v = compilerShader(gl, gl.VERTEX_SHADER, vertSrc);
  const f = compilerShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, v);
  gl.attachShader(prog, f);
  gl.linkProgram(prog);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error(`Erreur linkage WebGL2 : ${log}`);
  }
  return prog;
}

function creerFBO(gl, w, h, interne, format, type, filtre = gl.LINEAR) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, interne, w, h, 0, format, type, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filtre);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filtre);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!ok) {
    gl.deleteTexture(tex);
    gl.deleteFramebuffer(fbo);
    return null;
  }
  return { fbo, tex, w, h };
}

export class SceneLumiere {
  constructor(canvas, { largeur = null, hauteur = null, graine = 1, preserveDrawingBuffer = false, mouvementReduit = false } = {}) {
    this.canvas = canvas;
    this.mouvementReduit = mouvementReduit;
    this.dernierFlux = 0;
    this.dernierRms = 0;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer,
    });
    if (!gl) throw new Error('WebGL2 indisponible dans ce navigateur.');
    this.gl = gl;

    // Tester EXT_color_buffer_float pour RGBA16F (sinon repli RGBA8)
    this.aFloatFBO = Boolean(gl.getExtension('EXT_color_buffer_float'));

    // Programmes
    this.progMemoire = creerProgramme(gl, VERT_PLEIN_ECRAN, FRAG_MEMOIRE);
    this.progMatiere = creerProgramme(gl, VERT_MATIERE, FRAG_MATIERE);
    this.progMorpho = creerProgramme(gl, VERT_PLEIN_ECRAN, FRAG_MORPHOGENESE);
    this.progSeuil = creerProgramme(gl, VERT_PLEIN_ECRAN, FRAG_BLOOM_SEUIL);
    this.progFlou = creerProgramme(gl, VERT_PLEIN_ECRAN, FRAG_FLOU);
    this.progFinal = creerProgramme(gl, VERT_PLEIN_ECRAN, FRAG_FINAL);

    // Uniforms cachés
    this.uMem = {
      prev: gl.getUniformLocation(this.progMemoire, 'uPrev'),
      memoire: gl.getUniformLocation(this.progMemoire, 'uMemoire'),
      clinamen: gl.getUniformLocation(this.progMemoire, 'uClinamen'),
      temps: gl.getUniformLocation(this.progMemoire, 'uTemps'),
      reduit: gl.getUniformLocation(this.progMemoire, 'uReduit'),
      aspect: gl.getUniformLocation(this.progMemoire, 'uAspect'),
    };
    this.uMat = {
      aspect: gl.getUniformLocation(this.progMatiere, 'uAspect'),
      temps: gl.getUniformLocation(this.progMatiere, 'uTemps'),
      reduit: gl.getUniformLocation(this.progMatiere, 'uReduit'),
    };
    this.uMorpho = {
      prev: gl.getUniformLocation(this.progMorpho, 'uPrev'),
      texel: gl.getUniformLocation(this.progMorpho, 'uTexel'),
      feed: gl.getUniformLocation(this.progMorpho, 'uFeed'),
      kill: gl.getUniformLocation(this.progMorpho, 'uKill'),
      pointeur: gl.getUniformLocation(this.progMorpho, 'uPointeur'),
      seme: gl.getUniformLocation(this.progMorpho, 'uSeme'),
      reduit: gl.getUniformLocation(this.progMorpho, 'uReduit'),
      pack8: gl.getUniformLocation(this.progMorpho, 'uPack8'),
    };
    this.uSeuil = {
      tex: gl.getUniformLocation(this.progSeuil, 'uTex'),
    };
    this.uFlou = {
      tex: gl.getUniformLocation(this.progFlou, 'uTex'),
      dir: gl.getUniformLocation(this.progFlou, 'uDir'),
    };
    this.uFinal = {
      scene: gl.getUniformLocation(this.progFinal, 'uScene'),
      bloom: gl.getUniformLocation(this.progFinal, 'uBloom'),
      morpho: gl.getUniformLocation(this.progFinal, 'uMorpho'),
      temps: gl.getUniformLocation(this.progFinal, 'uTemps'),
      bloomForce: gl.getUniformLocation(this.progFinal, 'uBloomForce'),
      aberration: gl.getUniformLocation(this.progFinal, 'uAberration'),
      noirBlanc: gl.getUniformLocation(this.progFinal, 'uNoirBlanc'),
      intensite: gl.getUniformLocation(this.progFinal, 'uIntensite'),
      grain: gl.getUniformLocation(this.progFinal, 'uGrain'),
      reduit: gl.getUniformLocation(this.progFinal, 'uReduit'),
      morphoForce: gl.getUniformLocation(this.progFinal, 'uMorphoForce'),
      morphoTeinte: gl.getUniformLocation(this.progFinal, 'uMorphoTeinte'),
      morphoPack8: gl.getUniformLocation(this.progFinal, 'uMorphoPack8'),
      puits: gl.getUniformLocation(this.progFinal, 'uPuits'),
    };

    // VAO plein écran (triangle généré par gl_VertexID)
    this.vaoPlein = gl.createVertexArray();

    // VAO / VBO des particules instanciées
    this.vaoPart = gl.createVertexArray();
    gl.bindVertexArray(this.vaoPart);

    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    this.vboQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboQuad);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.vboInst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vboInst);
    gl.bufferData(gl.ARRAY_BUFFER, CAPACITE_PARTICULES * FLOATS_PAR_INSTANCE * 4, gl.DYNAMIC_DRAW);
    const stride = FLOATS_PAR_INSTANCE * 4;
    for (let k = 0; k < 3; k++) {
      gl.enableVertexAttribArray(1 + k);
      gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, stride, k * 16);
      gl.vertexAttribDivisor(1 + k, 1);
    }
    gl.bindVertexArray(null);

    this.memFBO = [null, null];
    this.bloomFBO = [null, null];
    this.morphoFBO = [null, null];
    this.ping = 0;
    this.morphoPing = 0;
    this.morphoPack8 = false;
    this.morphogenese = {
      actif: false,
      force: 0,
      forceCible: 0,
      feed: 0.037,
      kill: 0.060,
      teinte: 0.46,
      aSemer: true,
      depots: [],
    };
    this.contextePerdu = false;

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextePerdu = true;
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.contextePerdu = false;
      this.morphoFBO = [null, null];
      this._allouerCibles();
    });

    const w = largeur || canvas.clientWidth || 1280;
    const h = hauteur || canvas.clientHeight || 720;
    this.particules = new SystemeParticules({ graine, aspect: w / Math.max(1, h) });
    this.redimensionner(w, h);
  }

  _allouerCibles() {
    const gl = this.gl;
    const recreerCorail = this.morphoFBO.some(cible => !cible);
    const cibles = [this.memFBO, this.bloomFBO];
    if (recreerCorail) cibles.push(this.morphoFBO);
    for (const arr of cibles) {
      for (let i = 0; i < arr.length; i++) {
        if (arr[i]) {
          gl.deleteTexture(arr[i].tex);
          gl.deleteFramebuffer(arr[i].fbo);
          arr[i] = null;
        }
      }
    }

    const mw = Math.max(64, Math.round(this.largeur * 0.75));
    const mh = Math.max(64, Math.round(this.hauteur * 0.75));
    const bw = Math.max(32, Math.round(this.largeur * 0.25));
    const bh = Math.max(32, Math.round(this.hauteur * 0.25));

    const creerAvecRepli = (w, h) => {
      if (this.aFloatFBO) {
        const f16 = creerFBO(gl, w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
        if (f16) return f16;
      }
      return creerFBO(gl, w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    };

    this.memFBO[0] = creerAvecRepli(mw, mh);
    this.memFBO[1] = creerAvecRepli(mw, mh);
    this.bloomFBO[0] = creerAvecRepli(bw, bh);
    this.bloomFBO[1] = creerAvecRepli(bw, bh);

    this.viderMemoire();
    if (!recreerCorail) return;

    // Cibles Gray-Scott 288×162 : RGBA16F + LINEAR si dispo, sinon RGBA8 + NEAREST (pack 16 bits RG/BA)
    const gw = 288;
    const gh = 162;
    let m0 = null;
    let m1 = null;
    this.morphoPack8 = false;
    if (this.aFloatFBO) {
      m0 = creerFBO(gl, gw, gh, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
      m1 = creerFBO(gl, gw, gh, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR);
    }
    if (!m0 || !m1) {
      if (m0) { gl.deleteTexture(m0.tex); gl.deleteFramebuffer(m0.fbo); }
      if (m1) { gl.deleteTexture(m1.tex); gl.deleteFramebuffer(m1.fbo); }
      this.morphoPack8 = true;
      m0 = creerFBO(gl, gw, gh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
      m1 = creerFBO(gl, gw, gh, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST);
    }
    this.morphoFBO[0] = m0;
    this.morphoFBO[1] = m1;
    this.morphogenese.aSemer = true;
  }

  viderMemoire() {
    const gl = this.gl;
    for (const f of [...this.memFBO, ...this.bloomFBO]) {
      if (!f) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.fbo);
      gl.viewport(0, 0, f.w, f.h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  redimensionner(largeur, hauteur) {
    const w = Math.max(64, Math.round(largeur));
    const h = Math.max(64, Math.round(hauteur));
    if (this.largeur === w && this.hauteur === h && this.memFBO[0]) return;
    this.largeur = w;
    this.hauteur = h;
    this.canvas.width = w;
    this.canvas.height = h;
    this.particules.aspect = w / h;
    this._allouerCibles();
  }

  reinitialiser(graine = 1) {
    this.particules.reinitialiser(graine);
    this.dernierFlux = 0;
    this.dernierRms = 0;
    this.morphogenese.actif = false;
    this.morphogenese.force = 0;
    this.morphogenese.forceCible = 0;
    this.morphogenese.aSemer = true;
    this.morphogenese.depots.length = 0;
    this.viderMemoire();
  }

  definirMorphogenese(actif, { feed, kill, teinte, force, reinitialiser = false, immediat = false } = {}) {
    const etaitActif = this.morphogenese.actif;
    this.morphogenese.actif = Boolean(actif);
    this.morphogenese.forceCible = this.morphogenese.actif ? Math.max(0.05, Math.min(1.0, force ?? 0.92)) : 0;
    if (typeof feed === 'number' && Number.isFinite(feed)) this.morphogenese.feed = feed;
    if (typeof kill === 'number' && Number.isFinite(kill)) this.morphogenese.kill = kill;
    if (typeof teinte === 'number' && Number.isFinite(teinte)) this.morphogenese.teinte = teinte;
    if (reinitialiser || (!etaitActif && this.morphogenese.actif)) {
      this.morphogenese.aSemer = true;
      this.morphogenese.depots.length = 0;
    }
    if (!actif && immediat) {
      this.morphogenese.force = 0;
      this.morphogenese.depots.length = 0;
    }
  }

  deposerCatalyseur(nx, ny, rayon = 0.075, dose = 0.85) {
    if (!this.morphogenese.actif) return;
    this.morphogenese.depots.push([
      Math.max(0, Math.min(1, nx)),
      Math.max(0, Math.min(1, 1 - ny)),
      Math.max(0.025, Math.min(0.22, rayon)),
      Math.max(0, Math.min(1, dose)),
    ]);
  }

  definirMouvementReduit(v) {
    this.mouvementReduit = Boolean(v);
  }

  pas(dt, t, evenementsDuPas = [], perception = null) {
    const res = this.particules.pas(dt, t, evenementsDuPas, perception);
    this.dernierRms = res.rms;
    this.dernierFlux = res.flux;
  }

  dessiner() {
    if (this.contextePerdu) return;
    const gl = this.gl;
    const prev = this.memFBO[this.ping];
    const curr = this.memFBO[1 - this.ping];
    const b0 = this.bloomFBO[0];
    const b1 = this.bloomFBO[1];
    if (!prev || !curr || !b0 || !b1) return;
    const etat = this.particules.etat;
    const t = this.particules.tCourant;
    const reduit = this.mouvementReduit ? 1.0 : 0.0;
    const aspect = this.largeur / Math.max(1, this.hauteur);

    // --- Passe A : Mémoire (ping-pong avec curl ∝ clinamen) ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, curr.fbo);
    gl.viewport(0, 0, curr.w, curr.h);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progMemoire);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, prev.tex);
    gl.uniform1i(this.uMem.prev, 0);
    gl.uniform1f(this.uMem.memoire, Math.max(0.84, Math.min(0.985, etat.memoire)));
    gl.uniform1f(this.uMem.clinamen, etat.clinamen);
    gl.uniform1f(this.uMem.temps, t);
    gl.uniform1f(this.uMem.reduit, reduit);
    gl.uniform2f(this.uMem.aspect, aspect, 1.0);
    gl.bindVertexArray(this.vaoPlein);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // --- Passe B : Matière (quads instanciés en mélange additif dans curr) ---
    const nb = this.particules.nbActifs;
    if (nb > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.progMatiere);
      gl.uniform1f(this.uMat.aspect, aspect);
      gl.uniform1f(this.uMat.temps, t);
      gl.uniform1f(this.uMat.reduit, reduit);

      gl.bindVertexArray(this.vaoPart);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vboInst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particules.gpuData.subarray(0, nb * FLOATS_PAR_INSTANCE));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nb);
      gl.disable(gl.BLEND);
    }

    // --- Passe C : Bloom (seuil + flou gaussien H + flou gaussien V à ¼ résolution) ---
    gl.bindVertexArray(this.vaoPlein);

    // C1 : seuil
    gl.bindFramebuffer(gl.FRAMEBUFFER, b0.fbo);
    gl.viewport(0, 0, b0.w, b0.h);
    gl.useProgram(this.progSeuil);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, curr.tex);
    gl.uniform1i(this.uSeuil.tex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // C2 : flou horizontal
    gl.bindFramebuffer(gl.FRAMEBUFFER, b1.fbo);
    gl.viewport(0, 0, b1.w, b1.h);
    gl.useProgram(this.progFlou);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, b0.tex);
    gl.uniform1i(this.uFlou.tex, 0);
    gl.uniform2f(this.uFlou.dir, 1.0 / b0.w, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // C3 : flou vertical
    gl.bindFramebuffer(gl.FRAMEBUFFER, b0.fbo);
    gl.viewport(0, 0, b0.w, b0.h);
    gl.bindTexture(gl.TEXTURE_2D, b1.tex);
    gl.uniform2f(this.uFlou.dir, 0.0, 1.0 / b1.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // --- Passe M : Morphogenèse GPU Gray-Scott (strictement ignorée si inactive et force <= 0.002) ---
    const morpho = this.morphogenese;
    morpho.force += (morpho.forceCible - morpho.force) * 0.09;
    if (!morpho.actif && morpho.force < 0.002) morpho.force = 0;
    const m0 = this.morphoFBO[0];
    const m1 = this.morphoFBO[1];
    if ((morpho.actif || morpho.force > 0.002) && m0 && m1) {
      gl.disable(gl.BLEND);
      gl.useProgram(this.progMorpho);
      gl.bindVertexArray(this.vaoPlein);
      const nbPasMorpho = morpho.aSemer ? 1 : (this.mouvementReduit ? 2 : 4);
      for (let step = 0; step < nbPasMorpho; step++) {
        const src = this.morphoFBO[this.morphoPing];
        const dst = this.morphoFBO[1 - this.morphoPing];
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
        gl.viewport(0, 0, dst.w, dst.h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.uniform1i(this.uMorpho.prev, 0);
        gl.uniform2f(this.uMorpho.texel, 1.0 / dst.w, 1.0 / dst.h);
        gl.uniform1f(this.uMorpho.feed, morpho.feed);
        gl.uniform1f(this.uMorpho.kill, morpho.kill);
        const depot = !morpho.aSemer && morpho.depots.shift();
        if (depot) gl.uniform4f(this.uMorpho.pointeur, ...depot);
        else gl.uniform4f(this.uMorpho.pointeur, 0, 0, 0, 0);
        gl.uniform1f(this.uMorpho.seme, morpho.aSemer ? 1.0 : 0.0);
        gl.uniform1f(this.uMorpho.reduit, reduit);
        gl.uniform1f(this.uMorpho.pack8, this.morphoPack8 ? 1.0 : 0.0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        this.morphoPing = 1 - this.morphoPing;
        morpho.aSemer = false;
      }
    }

    // --- Passe D : Composite final sur l'écran ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.largeur, this.hauteur);
    gl.useProgram(this.progFinal);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, curr.tex);
    gl.uniform1i(this.uFinal.scene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b0.tex);
    gl.uniform1i(this.uFinal.bloom, 1);
    const morphoCourant = this.morphoFBO[this.morphoPing];
    if (morphoCourant) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, morphoCourant.tex);
      gl.uniform1i(this.uFinal.morpho, 2);
    }

    const bloomForce = 0.62 + this.dernierRms * 0.72;
    const aberration = etat.clinamen * 0.0045 + this.dernierFlux * 0.004;
    const puits = this.particules.puitsVisuel || { uvX: 0.5, uvY: 0.5, force: 0 };
    gl.uniform1f(this.uFinal.temps, t);
    gl.uniform1f(this.uFinal.bloomForce, bloomForce);
    gl.uniform1f(this.uFinal.aberration, aberration);
    gl.uniform1f(this.uFinal.noirBlanc, etat.noirBlanc);
    gl.uniform1f(this.uFinal.intensite, etat.intensite);
    gl.uniform1f(this.uFinal.grain, etat.grain);
    gl.uniform1f(this.uFinal.reduit, reduit);
    gl.uniform1f(this.uFinal.morphoForce, morpho.force);
    gl.uniform1f(this.uFinal.morphoTeinte, morpho.teinte);
    gl.uniform1f(this.uFinal.morphoPack8, this.morphoPack8 ? 1.0 : 0.0);
    gl.uniform4f(this.uFinal.puits, puits.uvX, puits.uvY, puits.force, aspect);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    this.ping = 1 - this.ping;
  }

  capturerDataURL(format = 'image/png', qualite = 0.92) {
    return this.canvas.toDataURL(format, qualite);
  }
}
