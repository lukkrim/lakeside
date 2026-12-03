// The lakeside's theme music: warm electric piano, a lazy hip-hop kit, a round sine bass and
// the odd lead through tape delay. Three themes, picked with "vibe". Each is a little song:
// prog is the main progression (A), B the bridge; audio/music.js arranges them into sections.
// Chord notes are MIDI numbers (60 = middle C); b is the bass note.
import { registerThemes } from '../../audio/music.js';

export const THEMES = [
  // warm jazz-café ii–V–I in C
  { id: 'cozy', name: 'cozy', desc: 'warm jazz café', bpm: 72, swing: 0.22, lead: 0.2,
    prog: [
      { n: 'Dm9', b: 38, c: [53, 57, 60, 64] },
      { n: 'G13', b: 43, c: [53, 59, 64, 69] },
      { n: 'Cmaj9', b: 36, c: [52, 55, 59, 62] },
      { n: 'Am9', b: 45, c: [55, 60, 64, 71] },
    ],
    // bridge: up to the IV, down through a bright A7 and back to the V
    B: [
      { n: 'Fmaj9', b: 41, c: [57, 60, 64, 67] },
      { n: 'Em7', b: 40, c: [55, 59, 62, 64] },
      { n: 'A7b9', b: 45, c: [55, 58, 61, 64] },
      { n: 'G13', b: 43, c: [53, 59, 64, 69] },
    ],
    scale: [62, 65, 67, 69, 72, 74, 77, 79] },
  // bittersweet A minor with a tense E7b9 that pulls back home; slower and sparser
  { id: 'wistful', name: 'wistful', desc: 'bittersweet and slow', bpm: 64, swing: 0.26, lead: 0.26,
    prog: [
      { n: 'Am9', b: 45, c: [60, 64, 67, 71] },
      { n: 'Fmaj9', b: 41, c: [57, 60, 64, 67] },
      { n: 'Dm9', b: 38, c: [53, 57, 60, 64] },
      { n: 'E7b9', b: 40, c: [56, 59, 62, 65] },
    ],
    // bridge: a lift into major (F, G) before the E7b9 pulls back to A minor
    B: [
      { n: 'Fmaj9', b: 41, c: [57, 60, 64, 67] },
      { n: 'G13', b: 43, c: [53, 59, 64, 69] },
      { n: 'Em7', b: 40, c: [55, 59, 62, 64] },
      { n: 'E7b9', b: 40, c: [56, 59, 62, 65] },
    ],
    scale: [64, 67, 69, 72, 74, 76, 79, 81] },
  // floaty, hopeful E-flat major I–vi–IV–V; a touch quicker and brighter
  { id: 'dreamy', name: 'dreamy', desc: 'floaty and hopeful', bpm: 78, swing: 0.18, lead: 0.18,
    prog: [
      { n: 'Ebmaj9', b: 39, c: [55, 58, 62, 65] },
      { n: 'Cm9', b: 36, c: [51, 55, 58, 62] },
      { n: 'Abmaj9', b: 44, c: [60, 63, 67, 70] },
      { n: 'Bb13', b: 46, c: [56, 62, 65, 67] },
    ],
    // bridge: start on the IV and step down to the V
    B: [
      { n: 'Abmaj9', b: 44, c: [60, 63, 67, 70] },
      { n: 'Gm7', b: 43, c: [58, 62, 65, 67] },
      { n: 'Fm9', b: 41, c: [56, 60, 63, 67] },
      { n: 'Bb13', b: 46, c: [56, 62, 65, 67] },
    ],
    scale: [63, 65, 67, 70, 72, 75, 77, 79] },
];
registerThemes(THEMES);
