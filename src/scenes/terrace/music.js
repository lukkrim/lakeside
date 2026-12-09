// The terrace's theme music: warm and unhurried, a summer room by the sea. The electric piano
// by day, a little bossa down at the harbour, a felt piano for the evening.
// Each theme is a little song: prog is the main progression (A), B the bridge; audio/music.js
// arranges them into sections. Chord notes are MIDI numbers (60 = middle C); b is the bass note.
import { registerThemes } from '../../audio/music.js';

const SEA = { comp: 'rhodes', bass: 'upright', leadVoice: 'bell', tone: 2000 };

export const THEMES = [
  // D major, lazy and bright: the afternoon, the shutters half closed
  { ...SEA, id: 'siesta', name: 'siesta', desc: 'warm electric piano, lazy brushes', drums: 'brush', bpm: 70, swing: .18, lead: .18,
    prog: [
      { n: 'Dmaj9', b: 38, c: [54, 57, 61, 64] },
      { n: 'Bm9', b: 47, c: [50, 54, 57, 61] },
      { n: 'Em9', b: 40, c: [55, 59, 62, 66] },
      { n: 'A13', b: 45, c: [55, 61, 64, 66] },
    ],
    // bridge: over to G, down through F#m, and a suspended A that leans back home
    B: [
      { n: 'Gmaj9', b: 43, c: [54, 57, 59, 62] },
      { n: 'F#m7', b: 42, c: [52, 57, 61, 64] },
      { n: 'Em9', b: 40, c: [55, 59, 62, 66] },
      { n: 'A7sus4', b: 45, c: [55, 62, 64, 67] },
    ],
    scale: [62, 64, 66, 69, 71, 74, 76, 78] },
  // A minor bossa: boats and the café on the quay
  { ...SEA, id: 'harbour', name: 'harbour', desc: 'a little bossa, piano and brushes', comp: 'piano', drums: 'brush', bpm: 84, swing: .1, lead: .2, tone: 2200,
    prog: [
      { n: 'Am9', b: 45, c: [55, 59, 60, 64] },
      { n: 'D9', b: 38, c: [54, 57, 60, 64] },
      { n: 'Gmaj9', b: 43, c: [54, 57, 59, 62] },
      { n: 'Cmaj9', b: 36, c: [52, 55, 59, 62] },
    ],
    // bridge: F, D minor, then the half-diminished B and E7 that pull back to A minor
    B: [
      { n: 'Fmaj7', b: 41, c: [52, 57, 60, 64] },
      { n: 'Dm9', b: 38, c: [53, 57, 60, 64] },
      { n: 'Bm7b5', b: 47, c: [50, 53, 57, 59] },
      { n: 'E7b9', b: 40, c: [53, 56, 59, 62] },
    ],
    scale: [64, 67, 69, 71, 72, 74, 76, 79] },
  // E minor, slow: the sun gone down behind the island, the lamp on
  { ...SEA, id: 'evening', name: 'evening', desc: 'slow felt piano, the lamp on', comp: 'piano', drums: 'sparse', bpm: 60, swing: .22, lead: .14, tone: 1600,
    prog: [
      { n: 'Em9', b: 40, c: [55, 59, 62, 66] },
      { n: 'Cmaj9', b: 36, c: [52, 55, 59, 62] },
      { n: 'Am9', b: 45, c: [55, 59, 60, 64] },
      { n: 'B7b9', b: 47, c: [51, 54, 57, 60] },
    ],
    // bridge: a warmer turn to G and D, then C and B7 back to E minor
    B: [
      { n: 'Gmaj9', b: 43, c: [54, 57, 59, 62] },
      { n: 'Dmaj9', b: 38, c: [54, 57, 61, 64] },
      { n: 'Cmaj9', b: 36, c: [52, 55, 59, 62] },
      { n: 'B7b9', b: 47, c: [51, 54, 57, 60] },
    ],
    scale: [64, 66, 67, 71, 74, 76, 78, 79] },
];
registerThemes(THEMES);
