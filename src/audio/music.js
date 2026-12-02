// Generative lofi: a jazzy four-chord loop on an electric-piano voice, sine bass,
// soft drums with a lazy swing, an occasional pentatonic lead with tape delay,
// tape wow and vinyl crackle.
import { A, st, gain, biq, osc, loop, chain, set, buf } from './context.js';

// Three chord loops ("vibes"). Each has four chords (one per bar), its own tempo, the notes
// the random melody may pick from, how lazy the swing is, and how often the melody plays.
// Chord notes are MIDI numbers (60 = middle C); b is the bass note.
export const VIBES = {
  // warm jazz-café ii–V–I in C
  cozy: {
    bpm: 72, swing: 0.22, lead: 0.2,
    prog: [
      { n: 'Dm9',   b: 38, c: [53, 57, 60, 64] },
      { n: 'G13',   b: 43, c: [53, 59, 64, 69] },
      { n: 'Cmaj9', b: 36, c: [52, 55, 59, 62] },
      { n: 'Am9',   b: 45, c: [55, 60, 64, 71] },
    ],
    scale: [62, 65, 67, 69, 72, 74, 77, 79],
  },
  // bittersweet A minor with a tense E7b9 that pulls back home; slower and sparser
  wistful: {
    bpm: 64, swing: 0.26, lead: 0.26,
    prog: [
      { n: 'Am9',   b: 45, c: [60, 64, 67, 71] },
      { n: 'Fmaj9', b: 41, c: [57, 60, 64, 67] },
      { n: 'Dm9',   b: 38, c: [53, 57, 60, 64] },
      { n: 'E7b9',  b: 40, c: [56, 59, 62, 65] },
    ],
    scale: [64, 67, 69, 72, 74, 76, 79, 81],
  },
  // floaty, hopeful E-flat major I–vi–IV–V; a touch quicker and brighter
  dreamy: {
    bpm: 78, swing: 0.18, lead: 0.18,
    prog: [
      { n: 'Ebmaj9', b: 39, c: [55, 58, 62, 65] },
      { n: 'Cm9',    b: 36, c: [51, 55, 58, 62] },
      { n: 'Abmaj9', b: 44, c: [60, 63, 67, 70] },
      { n: 'Bb13',   b: 46, c: [56, 62, 65, 67] },
    ],
    scale: [63, 65, 67, 70, 72, 75, 77, 79],
  },
};
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

let cur = VIBES.cozy, pending = null;
let SPB = 60 / cur.bpm, ST = SPB / 4;
let timer = null, nextT = 0, step = 0, chord = '', delayIn = null, delayNode = null;
export const currentChord = () => chord;

// Pick a vibe. If music is playing it changes at the start of the next bar so the beat never stumbles.
export function setVibe(name) {
  const v = VIBES[name]; if (!v) return;
  if (timer) { pending = v; return; }
  applyVibe(v);
}
function applyVibe(v) {
  cur = v; pending = null;
  SPB = 60 / v.bpm; ST = SPB / 4;
  if (delayNode) delayNode.delayTime.setTargetAtTime(SPB * 0.75, A.ac.currentTime, 0.1);
}

export function setupMusic() {
  const N = A.N;
  N.crackle = gain(0); chain(loop(buf('crackle', 6)), biq('highpass', 900), N.crackle, A.master);
  delayIn = gain(1);
  const dl = delayNode = A.ac.createDelay(2); dl.delayTime.value = SPB * 0.75;
  const fb = gain(0.36), dlp = biq('lowpass', 1700);
  chain(delayIn, dl, dlp, fb, dl); chain(dlp, gain(0.55), A.musicBus);
  N.wow = gain(7); chain(osc(0.55), N.wow);
}

// ---- instruments
function voice(f, t, dur, v) {
  const ac = A.ac, g = ac.createGain(); g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + 0.014);
  g.gain.setTargetAtTime(v * 0.35, t + 0.03, 0.45);
  g.gain.setTargetAtTime(0, t + dur, 0.28);
  const o1 = ac.createOscillator(); o1.frequency.value = f;
  const o2 = ac.createOscillator(); o2.frequency.value = f * 2.003;
  const g2 = gain(0.22); g2.gain.setTargetAtTime(0.02, t, 0.18);
  A.N.wow.connect(o1.detune); A.N.wow.connect(o2.detune);
  o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(A.musicBus);
  o1.start(t); o2.start(t); o1.stop(t + dur + 1.6); o2.stop(t + dur + 1.6);
  return g;
}
function rhodes(notes, t, dur, vel) { notes.forEach((n, i) => voice(mtof(n), t + i * 0.013 + Math.random() * 0.006, dur, vel * 0.075)); }
function bass(n, t, dur) {
  const ac = A.ac, o = ac.createOscillator(); o.frequency.value = mtof(n);
  const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.2, t + 0.02);
  g.gain.setTargetAtTime(0.11, t + 0.05, 0.3); g.gain.setTargetAtTime(0, t + dur, 0.12);
  o.connect(g); g.connect(A.musicBus); o.start(t); o.stop(t + dur + 0.8);
}
function kick(t, v = 1) {
  const ac = A.ac, o = ac.createOscillator(); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
  const g = ac.createGain(); g.gain.setValueAtTime(0.5 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  o.connect(g); g.connect(A.musicBus); o.start(t); o.stop(t + 0.4);
}
function noiseHit(t, type, f, q, v, dec) {
  const s = A.ac.createBufferSource(); s.buffer = A.N.white;
  const g = A.ac.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dec);
  chain(s, biq(type, f, q), g, A.musicBus); s.start(t, Math.random() * 2); s.stop(t + dec + 0.05);
}
function snare(t) {
  noiseHit(t, 'bandpass', 1800, 0.7, 0.14, 0.2);
  const o = A.ac.createOscillator(); o.type = 'triangle'; o.frequency.value = 185;
  const g = A.ac.createGain(); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  o.connect(g); g.connect(A.musicBus); o.start(t); o.stop(t + 0.12);
}
const hat = (t, v) => noiseHit(t, 'highpass', 7600, 0.5, 0.04 * v, 0.05);
function lead(n, t, dur) { const g = voice(mtof(n), t, dur, 0.045); g.connect(delayIn); }

// ---- sequencer: 16 steps per bar, one chord per bar
function playStep(s, time) {
  const bar = Math.floor(s / 16) % 4, k = s % 16, ch = cur.prog[bar];
  const t = time + ((k % 2) ? ST * cur.swing : 0); // lazy swing
  if (k === 0) { chord = ch.n; rhodes(ch.c, t, SPB * 2.8, 0.55); bass(ch.b, t, SPB * 1.7); kick(t); }
  if (k === 4 || k === 12) snare(t);
  if (k === 6 && Math.random() < 0.45) rhodes(ch.c.slice(1), t, SPB * 1.2, 0.3);
  if (k === 10) { rhodes(ch.c, t, SPB * 1.8, 0.38); bass(ch.b + (Math.random() < 0.5 ? 12 : 7), t, SPB * 1.1); kick(t, 0.7); }
  if (k === 7 && Math.random() < 0.3) kick(t, 0.45);
  if (k % 2 === 0) hat(t, k % 4 === 0 ? 1 : 0.65); else if (Math.random() < 0.16) hat(t, 0.35);
  if ((k === 2 || k === 5 || k === 9 || k === 13) && Math.random() < cur.lead) lead(cur.scale[(Math.random() * cur.scale.length) | 0], t, SPB * (0.4 + Math.random()));
}
// Schedules slightly ahead of the audio clock so timing stays tight.
// A requested vibe change lands on a bar line and restarts at its first chord.
function tick() {
  while (nextT < A.ac.currentTime + 0.16) {
    if (pending && step % 16 === 0) { applyVibe(pending); step = 0; }
    playStep(step, nextT); nextT += ST; step++;
  }
}

export function syncMusic() {
  if (!A.ac) return;
  set(A.musicBus.gain, st.music ? 0.95 : 0, 0.4);
  set(A.N.crackle.gain, st.music ? 0.06 : 0, 0.4);
  if (st.music && !timer) { nextT = A.ac.currentTime + 0.08; timer = setInterval(tick, 25); }
  if (!st.music && timer) { setTimeout(() => { if (!st.music) { clearInterval(timer); timer = null; } }, 1500); }
}
