// Shaders WebGL2 (GLSL ES 3.00) pour les passes de CLINAMEN :
// A. Mémoire (feedback ping-pong avec bruit de curl ∝ clinamen)
// B. Matière (quads instanciés, 9 SDF : atome, anneau, voile, colonne, rayure, flamme, étincelle, aurore spectrale, gravité/fente)
// M. Morphogenèse (réaction-diffusion Gray-Scott ping-pong GPU optionnelle, avec repli 16 bits packé RG/BA sur RGBA8)
// C. Bloom (extraction + flou gaussien séparable 2 passes)
// D. Final (lentille gravitationnelle optionnelle, corail Gray-Scott, ACES, bloom, aberration, grain, vignette, sépia, gamma)

export const VERT_PLEIN_ECRAN = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

// Passe A : feedback mémoire avec dérive de curl ∝ clinamen + anti-fantôme
export const FRAG_MEMOIRE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uPrev;
uniform float uMemoire;
uniform float uClinamen;
uniform float uTemps;
uniform float uReduit;
uniform vec2 uAspect;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

vec2 curl(vec2 p) {
  float e = 0.02;
  float n1 = noise(p + vec2(0.0, e));
  float n2 = noise(p - vec2(0.0, e));
  float n3 = noise(p + vec2(e, 0.0));
  float n4 = noise(p - vec2(e, 0.0));
  return vec2(n1 - n2, -(n3 - n4)) / (2.0 * e);
}

void main() {
  vec2 c = vUv - 0.5;
  float warp = (1.0 - uReduit) * clamp(uClinamen, 0.0, 1.8);
  // Léger zoom + rotation imperceptible
  float zoom = 1.0 - 0.0018 - 0.0015 * warp;
  float ang = 0.0012 * warp * sin(uTemps * 0.23);
  float ca = cos(ang), sa = sin(ang);
  vec2 rot = vec2(c.x * ca - c.y * sa, c.x * sa + c.y * ca);
  vec2 uv = rot * zoom + 0.5;

  // Champ de déplacement en bruit de curl
  vec2 flow = curl(vUv * vec2(3.2, 2.2) + vec2(uTemps * 0.06, -uTemps * 0.09));
  uv += flow * 0.0014 * warp / uAspect;

  vec3 col = texture(uPrev, clamp(uv, 0.001, 0.999)).rgb;
  // Décroissance mémoire + soustractif anti-fantôme vers le noir pur
  col = max(vec3(0.0), col * uMemoire - vec3(0.0022));
  fragColor = vec4(col, 1.0);
}
`;

// Passe B : particules instanciées (7 matières SDF)
export const VERT_MATIERE = `#version 300 es
precision highp float;

// Attributs du quad unitaire [-1..1]
layout(location = 0) in vec2 aQuad;
// Attributs par instance (12 floats = 3 vec4)
layout(location = 1) in vec4 aPosVel;  // xy = pos (aspect-norm), zw = vel
layout(location = 2) in vec4 aCol;     // rgba
layout(location = 3) in vec4 aMeta;    // x = size, y = kind, z = age01, w = seed

uniform float uAspect;

out vec2 vLocal;
out vec4 vCol;
out vec4 vMeta;

void main() {
  vec2 pos = aPosVel.xy;
  vec2 vel = aPosVel.zw;
  float size = aMeta.x;
  int kind = int(aMeta.y + 0.5);
  float age = aMeta.z;

  vec2 q = aQuad;
  vec2 worldOffset;

  if (kind == 0) {
    // Atome : traînée fine allongée dans le sens de la vitesse (sans pointillés à 30 fps)
    float speed = length(vel);
    vec2 dir = speed > 0.001 ? vel / speed : vec2(0.0, -1.0);
    vec2 perp = vec2(-dir.y, dir.x);
    float longLen = max(size * (3.2 + min(7.5, speed * 5.8)), speed * 0.024);
    float width = size * 0.42;
    worldOffset = perp * (q.x * width) + dir * (q.y * longLen);
  } else if (kind == 1) {
    // Anneau en expansion (cloche / verre / collision)
    float r = size * (0.24 + 1.42 * pow(age, 0.72));
    worldOffset = q * r;
  } else if (kind == 2) {
    // Voile large (chœur / soupir)
    float breathe = 1.0 + 0.12 * sin(age * 6.2831 + aMeta.w * 6.2831);
    worldOffset = vec2(q.x * size * 1.45, q.y * size * 1.15) * breathe;
  } else if (kind == 3) {
    // Colonne verticale d'orgue (pilier de cathédrale)
    worldOffset = vec2(q.x * size * 0.34, q.y * size * 4.2);
  } else if (kind == 4) {
    // Rayure fine de pellicule (porte / concret)
    float ang = (aMeta.w - 0.5) * 0.35;
    float ca = cos(ang), sa = sin(ang);
    vec2 s = vec2(q.x * size * 0.14, q.y * size * 2.8);
    worldOffset = vec2(s.x * ca - s.y * sa, s.x * sa + s.y * ca);
  } else if (kind == 5) {
    // Flamme de briquet (goutte chaude qui vacille)
    worldOffset = vec2(q.x * size * 0.72, q.y * size * 1.35);
  } else if (kind == 7) {
    // Raie d'aurore spectrale (peigne de partiels f_k = f_0 * k^alpha)
    worldOffset = vec2(q.x * size * 2.8, q.y * size * 0.14);
  } else if (kind == 8) {
    // Corps tactile : seed < 0.5 = halo d'accrétion gravitationnel ; seed >= 0.5 = fente lumineuse de mitose
    if (aMeta.w < 0.5) {
      float rGrav = size * (0.92 + 0.22 * age);
      worldOffset = q * rGrav;
    } else {
      float len = length(vel);
      vec2 dir = len > 0.001 ? vel / len : vec2(1.0, 0.0);
      vec2 perp = vec2(-dir.y, dir.x);
      float epaisseur = max(0.042, size * 0.15);
      worldOffset = dir * (q.x * size) + perp * (q.y * epaisseur);
    }
  } else {
    // Étincelle (corde vibrante, collision, implosion pré-écho)
    worldOffset = q * size * 1.15;
  }

  vec2 p = pos + worldOffset;
  gl_Position = vec4(p.x / uAspect, p.y, 0.0, 1.0);
  vLocal = aQuad;
  vCol = aCol;
  vMeta = aMeta;
}
`;

export const FRAG_MATIERE = `#version 300 es
precision highp float;

in vec2 vLocal;
in vec4 vCol;
in vec4 vMeta;

uniform float uTemps;
uniform float uReduit;

out vec4 fragColor;

vec3 hsvIridescent(float a) {
  return 0.65 + 0.35 * cos(6.28318 * (a + vec3(0.0, 0.33, 0.67)));
}

void main() {
  int kind = int(vMeta.y + 0.5);
  float age = vMeta.z;
  float seed = vMeta.w;
  vec2 p = vLocal;
  float r = length(p);

  // Enveloppe douce naissance → disparition
  float env = smoothstep(0.0, 0.09, age) * (1.0 - smoothstep(0.68, 1.0, age));
  vec3 col = vCol.rgb;
  float intensity = 0.0;

  if (kind == 0) {
    // Atome : filament gaussien fin et net
    float core = exp(-(p.x * p.x * 16.0 + p.y * p.y * 2.6));
    float halo = exp(-(p.x * p.x * 4.5 + p.y * p.y * 1.5)) * 0.18;
    intensity = (core + halo) * env;
  } else if (kind == 1) {
    // Anneau irisé fin et cristallin (cloche / verre)
    float radius = 0.78;
    float thickness = mix(0.036, 0.013, age);
    float d = abs(r - radius);
    float ring = exp(-(d * d) / (thickness * thickness));
    float overtone = exp(-pow(abs(r - radius * 0.68) / (thickness * 0.8), 2.0)) * 0.28 * (1.0 - age);
    float ang = atan(p.y, p.x) / 6.28318 + seed + age * 0.35;
    vec3 iris = hsvIridescent(ang);
    col = mix(col, col * (0.65 + 0.55 * iris), 0.58);
    intensity = (ring * 0.95 + overtone) * (1.0 - smoothstep(0.55, 1.0, age));
  } else if (kind == 2) {
    // Voile de chœur / soupir : aurore translucide structurée d'ondes fines
    float wave = 0.65 + 0.35 * sin(p.x * 5.2 + uTemps * 1.1 + seed * 12.0) * cos(p.y * 3.8 - uTemps * 0.8);
    float g = exp(-r * r * 4.2) * wave;
    intensity = g * env * 0.42;
  } else if (kind == 3) {
    // Colonne d'orgue : pilier vertical de vitrail avec cœur fin et net
    float core = exp(-p.x * p.x * 28.0) * 1.15;
    float halo = 0.26 * exp(-p.x * p.x * 4.2);
    float vert = smoothstep(1.0, 0.08, abs(p.y));
    float shimmer = 0.88 + 0.12 * sin(p.y * 14.0 - uTemps * 2.2 + seed * 20.0);
    intensity = (core + halo) * vert * shimmer * env * 0.72;
  } else if (kind == 4) {
    // Rayure de pellicule : trait fin irrégulier
    float jitter = sin(p.y * 28.0 + seed * 90.0) * 0.08;
    float line = exp(-pow((p.x - jitter) * 8.5, 2.0));
    float grain = 0.65 + 0.35 * fract(sin(dot(floor(p * 32.0), vec2(12.9898, 78.233)) + seed * 17.0) * 43758.5453);
    float vert = smoothstep(1.0, 0.15, abs(p.y));
    intensity = line * vert * grain * env;
  } else if (kind == 5) {
    // Flamme de briquet : goutte chaude vacillante
    float sway = (1.0 - uReduit) * 0.14 * sin(uTemps * 5.2 + seed * 40.0) * max(0.0, p.y + 0.4);
    vec2 q = vec2(p.x - sway, p.y);
    float pinch = mix(1.0, 2.2, smoothstep(-0.3, 0.8, q.y));
    float d2 = (q.x * pinch) * (q.x * pinch) + (q.y * 0.85) * (q.y * 0.85);
    float body = exp(-d2 * 5.5);
    float heart = exp(-((q.x * 2.2) * (q.x * 2.2) + (q.y + 0.22) * (q.y + 0.22) * 8.0));
    col = mix(col, vec3(1.0, 0.96, 0.82), clamp(heart * 0.85, 0.0, 1.0));
    float flick = 1.0 - (1.0 - uReduit) * 0.12 * sin(uTemps * 9.0 + seed * 60.0);
    intensity = (body * 0.85 + heart * 0.65) * flick * env;
  } else if (kind == 7) {
    // Raie d'aurore spectrale : ruban horizontal fin traversé d'ondes stationnaires et diffraction prismatique
    float freqOnde = 5.0 + seed * 16.0;
    float onde = 0.74 + 0.26 * sin(p.x * freqOnde + uTemps * (1.8 + seed * 2.5) + seed * 31.4);
    float core = exp(-p.y * p.y * 18.0) * exp(-p.x * p.x * 1.6);
    float halo = exp(-p.y * p.y * 4.5) * exp(-p.x * p.x * 1.1) * 0.28;
    vec3 prism = hsvIridescent(seed + p.x * 0.16 + uTemps * 0.04);
    col = mix(col, col * (0.72 + 0.45 * prism), 0.38);
    intensity = (core + halo) * onde * env * 0.78;
  } else if (kind == 8) {
    if (seed < 0.5) {
      // Halo de lentille gravitationnelle et spirale d'accrétion
      float interieur = (r - 0.56) / 0.068;
      float einstein = exp(-interieur * interieur);
      float ang = atan(p.y, p.x);
      float spirale = 0.55 + 0.45 * sin(ang * 3.0 - r * 10.5 - uTemps * 2.4 * (1.0 - uReduit));
      float exterieur = (r - 0.58) / 0.24;
      float couronne = exp(-exterieur * exterieur) * spirale * 0.46;
      float horizon = smoothstep(0.16, 0.34, r);
      vec3 iris = hsvIridescent(ang / 6.28318 + seed * 2.0 + uTemps * 0.08);
      col = mix(col, col * (0.72 + 0.48 * iris), 0.45);
      intensity = (einstein * 0.85 + couronne) * horizon * env;
    } else {
      // Fente contrapuntique incandescente (mitose)
      float jitter = 0.085 * sin(p.x * 16.0 + seed * 42.0) * cos(p.x * 6.5 - uTemps * 3.2 * (1.0 - uReduit));
      float dy = p.y - jitter;
      float spine = exp(-dy * dy * 42.0);
      float aura = exp(-dy * dy * 7.5) * 0.38;
      float extremites = 1.0 - smoothstep(0.14, 1.0, abs(p.x));
      vec3 levreA = vec3(1.0, 0.86, 0.58);
      vec3 levreB = vec3(0.42, 0.92, 0.98);
      vec3 teinteLevres = mix(levreA, levreB, smoothstep(-0.22, 0.22, dy));
      col = mix(col, teinteLevres, 0.58);
      intensity = (spine + aura) * extremites * (1.0 - smoothstep(0.58, 1.0, age));
    }
  } else {
    // Étincelle avec aigrettes de diffraction en croix
    float core = exp(-r * r * 14.0);
    float crossX = exp(-abs(p.y) * 16.0) * exp(-abs(p.x) * 3.0) * 0.55;
    float crossY = exp(-abs(p.x) * 16.0) * exp(-abs(p.y) * 3.0) * 0.55;
    intensity = (core + crossX + crossY) * env;
  }

  float a = intensity * vCol.a;
  if (a < 0.001) discard;
  fragColor = vec4(col * a, a);
}
`;

// Passe M : Morphogenèse GPU Gray-Scott (ping-pong 288×162 avec repli 16 bits RG/BA sur RGBA8)
export const FRAG_MORPHOGENESE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform float uFeed;
uniform float uKill;
uniform vec4 uPointeur; // xy = uv, z = rayon, w = dose
uniform float uSeme;
uniform float uReduit;
uniform float uPack8;

vec2 decodeUV(vec4 s) {
  if (uPack8 > 0.5) {
    return clamp(vec2(s.r + s.g / 255.0, s.b + s.a / 255.0), 0.0, 1.0);
  }
  return clamp(s.rg, 0.0, 1.0);
}

vec4 encodeUV(vec2 c) {
  vec2 cl = clamp(c, 0.0, 1.0);
  if (uPack8 > 0.5) {
    float uHi = floor(cl.x * 255.0) / 255.0;
    float uLo = clamp((cl.x - uHi) * 255.0, 0.0, 1.0);
    float vHi = floor(cl.y * 255.0) / 255.0;
    float vLo = clamp((cl.y - vHi) * 255.0, 0.0, 1.0);
    return vec4(uHi, uLo, vHi, vLo);
  }
  return vec4(cl.x, cl.y, 0.0, 1.0);
}

vec2 lire(vec2 uv) {
  return decodeUV(texture(uPrev, clamp(uv, uTexel * 0.5, 1.0 - uTexel * 0.5)));
}

void main() {
  vec2 corr = vec2(uTexel.y / max(1e-6, uTexel.x), 1.0);

  if (uSeme > 0.5) {
    float d0 = length((vUv - vec2(0.50, 0.50)) * corr);
    float d1 = length((vUv - vec2(0.41, 0.53)) * corr);
    float d2 = length((vUv - vec2(0.59, 0.47)) * corr);
    float m = max(max(1.0 - smoothstep(0.025, 0.085, d0), 1.0 - smoothstep(0.018, 0.062, d1)), 1.0 - smoothstep(0.018, 0.062, d2));
    float onde = 0.76 + 0.24 * sin(vUv.x * 78.0 + vUv.y * 41.0) * cos(vUv.y * 63.0 - vUv.x * 29.0);
    float v0 = clamp(m * 0.62 * onde, 0.0, 1.0);
    float u0 = clamp(1.0 - v0 * 0.68, 0.0, 1.0);
    fragColor = encodeUV(vec2(u0, v0));
    return;
  }

  vec2 c = lire(vUv);
  vec2 dx = vec2(uTexel.x, 0.0);
  vec2 dy = vec2(0.0, uTexel.y);

  // Laplacien isotrope 9 points
  vec2 lap =
    0.20 * (lire(vUv + dx) + lire(vUv - dx) + lire(vUv + dy) + lire(vUv - dy)) +
    0.05 * (lire(vUv + dx + dy) + lire(vUv + dx - dy) + lire(vUv - dx + dy) + lire(vUv - dx - dy)) -
    c;

  float u = c.x;
  float v = c.y;
  float uvv = u * v * v;
  float dtSim = mix(0.88, 0.42, uReduit);
  float f = clamp(uFeed, 0.015, 0.085);
  float k = clamp(uKill, 0.042, 0.078);

  u += (0.16 * lap.x - uvv + f * (1.0 - u)) * dtSim;
  v += (0.08 * lap.y + uvv - (f + k) * v) * dtSim;

  // Dépôt de catalyseur sous la main / le souffle / le contacteur
  if (uPointeur.w > 0.001) {
    float r = max(0.025, uPointeur.z);
    float dist = length((vUv - uPointeur.xy) * corr);
    if (dist < r) {
      float falloff = 1.0 - smoothstep(0.0, r, dist);
      float grain = 0.8 + 0.2 * sin(vUv.x * 97.0 + uPointeur.x * 19.0) * cos(vUv.y * 83.0 - uPointeur.y * 23.0);
      float dose = falloff * clamp(uPointeur.w, 0.0, 1.0) * grain;
      v = max(v, 0.34 + 0.56 * dose);
      u *= (1.0 - 0.45 * dose);
    }
  }

  fragColor = encodeUV(vec2(u, v));
}
`;

// Passe C1 : extraction des hautes lumières pour le bloom
export const FRAG_BLOOM_SEUIL = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = smoothstep(0.22, 0.9, luma);
  fragColor = vec4(c * k, 1.0);
}
`;

// Passe C2 : flou gaussien séparable 9 prises
export const FRAG_FLOU = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  const float W[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);
  vec3 sum = texture(uTex, vUv).rgb * W[0];
  for (int i = 1; i < 5; i++) {
    vec2 off = uDir * float(i) * 1.45;
    sum += texture(uTex, clamp(vUv + off, 0.001, 0.999)).rgb * W[i];
    sum += texture(uTex, clamp(vUv - off, 0.001, 0.999)).rgb * W[i];
  }
  fragColor = vec4(sum, 1.0);
}
`;

// Passe D : composition finale (lentille gravitationnelle, morphogenèse, bloom, aberration, ACES, grain, vignette, sépia, gamma)
export const FRAG_FINAL = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uMorpho;
uniform float uTemps;
uniform float uBloomForce;
uniform float uAberration;
uniform float uNoirBlanc;
uniform float uIntensite;
uniform float uGrain;
uniform float uReduit;
uniform float uMorphoForce;
uniform float uMorphoTeinte;
uniform float uMorphoPack8;
uniform vec4 uPuits; // xy = uv, z = force [0..1], w = aspect

vec3 aces(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float rand(vec2 co) {
  return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
}

float decodeMorphoV(vec4 s) {
  if (uMorphoPack8 > 0.5) {
    return clamp(s.b + s.a / 255.0, 0.0, 1.0);
  }
  return clamp(s.g, 0.0, 1.0);
}

float sampleMorphoV(vec2 uv) {
  vec2 c = clamp(uv, 0.002, 0.998);
  if (uMorphoPack8 > 0.5) {
    // Interpolation bilinéaire douce côté shader pour le mode RGBA8 NEAREST
    vec2 dims = vec2(288.0, 162.0);
    vec2 p = c * dims - 0.5;
    vec2 f = fract(p);
    vec2 base = (floor(p) + 0.5) / dims;
    vec2 stepUv = 1.0 / dims;
    float v00 = decodeMorphoV(texture(uMorpho, clamp(base, 0.002, 0.998)));
    float v10 = decodeMorphoV(texture(uMorpho, clamp(base + vec2(stepUv.x, 0.0), 0.002, 0.998)));
    float v01 = decodeMorphoV(texture(uMorpho, clamp(base + vec2(0.0, stepUv.y), 0.002, 0.998)));
    float v11 = decodeMorphoV(texture(uMorpho, clamp(base + stepUv, 0.002, 0.998)));
    return mix(mix(v00, v10, f.x), mix(v01, v11, f.x), f.y);
  }
  return decodeMorphoV(texture(uMorpho, c));
}

vec3 corailIridescent(float t) {
  return 0.55 + 0.45 * cos(6.28318 * (t + vec3(0.0, 0.28, 0.58)));
}

void main() {
  // Déviation gravitationnelle douce (lentille d'Einstein, strictement nulle si uReduit > 0.5)
  vec2 uv = vUv;
  if (uPuits.z > 0.001 && uReduit < 0.5) {
    vec2 dP = vUv - uPuits.xy;
    float asp = max(0.5, uPuits.w);
    vec2 dCorr = vec2(dP.x * asp, dP.y);
    float rP = length(dCorr);
    float bend = clamp(uPuits.z, 0.0, 1.0) * 0.017 * exp(-rP * rP * 16.0) / (rP + 0.085);
    vec2 dirP = rP > 1e-4 ? dP / max(1e-4, length(dP)) : vec2(0.0);
    uv = clamp(vUv - dirP * bend, 0.001, 0.999);
  }

  vec2 centered = uv - 0.5;
  float dist = length(centered);

  // Aberration chromatique radiale ∝ écart + flux (nulle en mouvement réduit)
  float ab = (1.0 - uReduit) * min(0.012, uAberration) * dist;
  vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);

  vec3 base;
  base.r = texture(uScene, clamp(uv + dir * ab, 0.001, 0.999)).r;
  base.g = texture(uScene, uv).g;
  base.b = texture(uScene, clamp(uv - dir * ab, 0.001, 0.999)).b;

  vec3 bloom = texture(uBloom, uv).rgb;
  vec3 col = (base + bloom * uBloomForce) * uIntensite;

  // Corail bioluminescent Gray-Scott (fondu linéaire avant ACES, plafonné pour éviter tout brûlage blanc)
  if (uMorphoForce > 0.001) {
    float vC = sampleMorphoV(uv);
    vec2 eps = vec2(1.6 / 288.0, 1.6 / 162.0);
    float gx = sampleMorphoV(uv + vec2(eps.x, 0.0)) - sampleMorphoV(uv - vec2(eps.x, 0.0));
    float gy = sampleMorphoV(uv + vec2(0.0, eps.y)) - sampleMorphoV(uv - vec2(0.0, eps.y));
    float crete = clamp(length(vec2(gx, gy)) * 3.4, 0.0, 1.0);
    float corps = smoothstep(0.09, 0.42, vC);
    vec3 abyssal = vec3(0.03, 0.16, 0.22);
    vec3 nacre = corailIridescent(uMorphoTeinte + vC * 0.42 + (gx - gy) * 0.6 + uTemps * 0.015 * (1.0 - uReduit));
    vec3 lumCorail = abyssal * corps * 0.65 + nacre * (crete * 0.58 + corps * 0.24);
    col += min(lumCorail, vec3(0.36)) * clamp(uMorphoForce, 0.0, 1.0);
  }

  // Fond noir profond (#050508 en linéaire)
  col += vec3(0.0022, 0.0022, 0.0036);

  // Tonemapping ACES
  col = aces(col);

  // Mélange noir-blanc / sépia argentique (ex. Porte et soupir)
  if (uNoirBlanc > 0.001) {
    float g = dot(col, vec3(0.299, 0.587, 0.114));
    vec3 sepia = vec3(g * 1.04, g * 0.99, g * 0.91);
    col = mix(col, sepia, clamp(uNoirBlanc, 0.0, 1.0));
  }

  // Vignette douce
  float vig = smoothstep(1.08, 0.28, dist);
  col *= mix(0.68, 1.0, vig);

  // Grain cinématographique léger
  float gAmt = uGrain * (1.0 - 0.6 * uReduit);
  float gr = (rand(vUv * vec2(1280.0, 720.0) + fract(uTemps * 17.3)) - 0.5) * gAmt;
  col = clamp(col + vec3(gr), 0.0, 1.0);

  // Gamma sRGB
  col = pow(col, vec3(1.0 / 2.2));
  fragColor = vec4(col, 1.0);
}
`;
