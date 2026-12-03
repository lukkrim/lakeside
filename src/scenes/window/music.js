// The rainy window's theme music: quieter and closer, like a record playing in the room.
// A soft felt piano instead of the electric piano, brushes instead of the hip-hop kit, a plucked
// upright bass, little music-box notes on top, a darker tone and a bit more vinyl crackle.
// Each theme is a little song: prog is the main progression (A), B the bridge; audio/music.js
// arranges them into sections. Chord notes are MIDI numbers (60 = middle C); b is the bass note.
import { registerThemes } from '../../audio/music.js';

const ROOM = { comp: 'piano', bass: 'upright', leadVoice: 'bell', tone: 1750, crackle: 0.09 };

export const THEMES = [
  // a gentle walk down from F: rain on the glass on a grey afternoon
  { ...ROOM, id: 'rainy', name: 'rainy day', desc: 'soft piano and brushes', drums: 'brush', bpm: 66, swing: 0.2, lead: 0.16,
    prog: [
      { n: 'Fmaj9', b: 41, c: [57, 60, 64, 67] },
      { n: 'Em7', b: 40, c: [55, 59, 62, 64] },
      { n: 'Dm9', b: 38, c: [53, 57, 60, 64] },
      { n: 'Cmaj9', b: 36, c: [52, 55, 59, 62] },
    ],
    // bridge: drift to B-flat, then a suspended C that leans back into F
    B: [
      { n: 'Bbmaj9', b: 46, c: [57, 60, 62, 65] },
      { n: 'Am7', b: 45, c: [55, 60, 64, 67] },
      { n: 'Gm9', b: 43, c: [53, 57, 58, 62] },
      { n: 'C9sus4', b: 36, c: [53, 58, 62, 67] },
    ],
    scale: [64, 67, 69, 72, 74, 76, 79, 81] },
  // slow C minor, long chords, a kick and a rim click: the city asleep
  { ...ROOM, id: 'latenight', name: 'late night', desc: 'slow and minor, barely any drums', drums: 'sparse', bpm: 58, swing: 0.24, lead: 0.13, tone: 1500,
    prog: [
      { n: 'Cm9', b: 36, c: [51, 55, 58, 62] },
      { n: 'Abmaj9', b: 44, c: [55, 58, 60, 63] },
      { n: 'Fm9', b: 41, c: [56, 60, 63, 67] },
      { n: 'G7b9', b: 43, c: [53, 56, 59, 62] },
    ],
    // bridge: a warmer turn to E-flat and A-flat, then the half-diminished D and G7b9 back home
    B: [
      { n: 'Ebmaj9', b: 39, c: [55, 58, 62, 65] },
      { n: 'Abmaj9', b: 44, c: [55, 58, 60, 63] },
      { n: 'Dm7b5', b: 38, c: [53, 56, 60, 62] },
      { n: 'G7b9', b: 43, c: [53, 56, 59, 62] },
    ],
    scale: [63, 65, 67, 70, 72, 75, 77, 79] },
  // a little brighter, bossa-ish brushes: a café across the street
  { ...ROOM, id: 'cafe', name: 'café', desc: 'brighter, a little bossa', drums: 'brush', bpm: 82, swing: 0.12, lead: 0.2, tone: 2100, crackle: 0.07,
    prog: [
      { n: 'Gmaj9', b: 43, c: [54, 57, 59, 62] },
      { n: 'Em9', b: 40, c: [55, 59, 62, 66] },
      { n: 'Am9', b: 45, c: [55, 59, 60, 64] },
      { n: 'D13', b: 38, c: [54, 59, 60, 64] },
    ],
    // bridge: over to C, down through Bm and Em, and an A13 that turns back toward G
    B: [
      { n: 'Cmaj9', b: 36, c: [52, 55, 59, 62] },
      { n: 'Bm7', b: 47, c: [54, 57, 59, 62] },
      { n: 'Em9', b: 40, c: [55, 59, 62, 66] },
      { n: 'A13', b: 45, c: [55, 61, 64, 66] },
    ],
    scale: [62, 64, 67, 69, 71, 74, 76, 79] },
];
registerThemes(THEMES);
