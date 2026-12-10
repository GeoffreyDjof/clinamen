// Solfège français : notes, fréquences, modes et accords.

const CLASSES = {
  do: 0,
  re: 2,
  ré: 2,
  mi: 4,
  fa: 5,
  sol: 7,
  la: 9,
  si: 11,
};

const NOMS_CLASSE = ['do', 'do#', 'ré', 'mib', 'mi', 'fa', 'fa#', 'sol', 'lab', 'la', 'sib', 'si'];

export const MODES = {
  ionien: [0, 2, 4, 5, 7, 9, 11],
  majeur: [0, 2, 4, 5, 7, 9, 11],
  dorien: [0, 2, 3, 5, 7, 9, 10],
  phrygien: [0, 1, 3, 5, 7, 8, 10],
  lydien: [0, 2, 4, 6, 7, 9, 11],
  mixolydien: [0, 2, 4, 5, 7, 9, 10],
  éolien: [0, 2, 3, 5, 7, 8, 10],
  eolien: [0, 2, 3, 5, 7, 8, 10],
  mineur: [0, 2, 3, 5, 7, 8, 10],
  locrien: [0, 1, 3, 5, 6, 8, 10],
  pentatonique: [0, 2, 4, 7, 9],
  chromatique: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

const NOTE_RE = /^(do|r[eé]|mi|fa|sol|la|si)([#♯b♭])?(-?\d)?([+-]\d+(?:[.,]\d+)?c)?$/i;

export function bornerEtirement(alpha) {
  return Math.max(0.5, Math.min(2.5, alpha));
}

export function midiVersHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function hzVersMidi(hz) {
  return 69 + 12 * Math.log2(hz / 440);
}

export function midiVersNom(midi) {
  const arr = Math.round(midi);
  const classe = ((arr % 12) + 12) % 12;
  const octave = Math.floor(arr / 12) - 1;
  return `${NOMS_CLASSE[classe]}${octave}`;
}

export function normaliserMode(nom) {
  if (!nom) return null;
  const cle = nom.toLowerCase();
  return MODES[cle] ? cle : null;
}

export function parserNote(brut) {
  if (typeof brut !== 'string') return null;
  const m = NOTE_RE.exec(brut.trim());
  if (!m) return null;

  const base = m[1].toLowerCase();
  let demiTon = CLASSES[base];
  if (demiTon === undefined) return null;

  const alt = m[2] || '';
  if (alt === '#' || alt === '♯') demiTon += 1;
  else if (alt === 'b' || alt === '♭') demiTon -= 1;

  const octave = m[3] !== undefined ? parseInt(m[3], 10) : 4;
  let cents = 0;
  if (m[4]) {
    cents = parseFloat(m[4].slice(0, -1).replace(',', '.'));
  }

  const midi = (octave + 1) * 12 + demiTon;
  const midiExact = midi + cents / 100;
  const classe = ((midi % 12) + 12) % 12;

  return {
    nom: brut.trim(),
    classe,
    octave,
    midi,
    midiExact,
    cents,
    hz: midiVersHz(midiExact),
  };
}

export function parserTonique(brut) {
  const n = parserNote(brut);
  return n ? n.classe : null;
}

export function gammeMode(toniqueClasse, nomMode = 'dorien', midiMin = 48, midiMax = 84) {
  const intervalles = MODES[nomMode?.toLowerCase()] || MODES.dorien;
  const set = new Set(intervalles.map((i) => (toniqueClasse + i) % 12));
  const res = [];
  for (let m = Math.ceil(midiMin); m <= Math.floor(midiMax); m++) {
    if (set.has(((m % 12) + 12) % 12)) res.push(m);
  }
  return res;
}

export function accordDegre(toniqueClasse, nomMode = 'dorien', degre = 1, octave = 3) {
  const intervalles = MODES[nomMode?.toLowerCase()] || MODES.dorien;
  const n = intervalles.length;
  const baseMidi = (octave + 1) * 12 + toniqueClasse;
  const idx = ((degre - 1) % n + n) % n;
  const noteAt = (k) => {
    const oct = Math.floor(k / n);
    const i = ((k % n) + n) % n;
    return baseMidi + intervalles[i] + oct * 12;
  };
  return [noteAt(idx), noteAt(idx + 2), noteAt(idx + 4), noteAt(idx + n)];
}
