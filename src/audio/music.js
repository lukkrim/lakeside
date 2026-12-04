// Generative lofi, composed live in the browser (no recordings, nothing to license).
//
// The engine here plays a "theme" as a short song rather than a loop. A theme has two chord
// progressions (A, the main one, and B, the bridge), its own tempo, swing, instruments and
// groove, and the song walks through sections before starting again:
//
//   intro 2 bars   soft chords, dark tone, a little percussion
//   A     8 bars   the main progression, full groove, a melody: a phrase and its answer
//   B     8 bars   the bridge: a brighter tone, a walking bass, its own melody
//   break 4 bars   drums drop out, long chords, the tone dims, a riser leads back in
//   A     8 bars   the main theme again, a little brighter and busier
//   outro 2 bars   chords only, fading darker
//
// That's 32 bars, a minute and a half to two minutes depending on the tempo. Every section ends
// with a little fill. The melodies are composed from the theme (so the main phrase keeps its
// identity) and their answers change on each pass, along with the improvised bits.
//
// Each scene brings its own themes (scenes/<name>/music.js) and registers them with
// registerThemes(); the vibe picker shows the showing scene's themes.
//
//   comp    'rhodes' (electric piano, sustained) or 'piano' (soft felt piano, fades away)
//   bass    'sine' (round, held) or 'upright' (plucked, short)
//   drums   'swing' (lazy hip-hop kit), 'brush' (brushes and a soft kick) or 'sparse' (kick + rim)
//   leadVoice 'rhodes' or 'bell' (little music-box notes), played now and then through tape delay
//   tone    how bright the music is (low-pass, Hz); crackle: vinyl noise level
//
// The music also follows the scene (setMood): rain softens the drums, night and rain darken the
// tone, and a thunderclap dips it for a moment (duckFor). beatPulse() says how close the last
// beat was, from the audio clock, so the fairy lights can glow in time.
import { A, st, gain, biq, osc, loop, chain, set, buf, musicLevel } from './context.js';
import { rng } from '../core/utils.js';

// All registered themes by id, and the default one (the lakeside's first).
const THEMES = new Map();
export function registerThemes(list) { for (const t of list) THEMES.set(t.id, t); }
export const themeOf = id => THEMES.get(id);

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const DEF = { comp: 'rhodes', bass: 'sine', drums: 'swing', leadVoice: 'rhodes', tone: 2300, crackle: 0.06 };

let cur = null, pending = null;
let SPB = 60 / 72, ST = SPB / 4;
let timer = null, nextT = 0, step = 0, chord = '', delayIn = null, delayNode = null;
let bar = 0, pass = 0, motifs = null;   // where we are in the song, and its melodies
const mood = { drums: 1, tone: 1 };      // set by the weather and time of day (setMood)
const beats = [];                        // recently scheduled beats: time, strength, ...
export const currentChord = () => chord;
// where the song is: section, bar within it, and how many times it has come round
export const songPos = () => (cur ? { theme: cur.id, ...where(bar), pass } : null);

// Pick a theme by id. If music is playing it changes at the start of the next bar so the beat
// never stumbles (switching scenes hands over on a bar line too).
export function setVibe(id) {
  const t = THEMES.get(id); if (!t) return;
  const v = Object.assign({}, DEF, t);
  if (timer) { pending = v; return; }
  applyTheme(v);
}
function applyTheme(v) {
  cur = v; pending = null;
  bar = 0; pass = 0; step = 0; motifs = makeMotifs(v, 0);
  SPB = 60 / v.bpm; ST = SPB / 4;
  if (A.ac) {
    if (delayNode) delayNode.delayTime.setTargetAtTime(SPB * 0.75, A.ac.currentTime, 0.1);
    if (A.N.tone) A.N.tone.frequency.setTargetAtTime(v.tone * mood.tone, A.ac.currentTime, 0.8);
    if (A.N.crackle) set(A.N.crackle.gain, v.crackle * musicLevel(), 0.8);
  }
}

export function setupMusic() {
  const N = A.N;
  N.crackle = gain(0); chain(loop(buf('crackle', 6)), biq('highpass', 900), N.crackle, A.master);
  delayIn = gain(1);
  const dl = delayNode = A.ac.createDelay(2); dl.delayTime.value = SPB * 0.75;
  const fb = gain(0.36), dlp = biq('lowpass', 1700);
  chain(delayIn, dl, dlp, fb, dl); chain(dlp, gain(0.55), A.musicBus);
  N.wow = gain(7); chain(osc(0.55), N.wow);
  N.drums = gain(mood.drums); N.drums.connect(A.musicBus); // the kit has its own level (rain softens it)
  // the tab was hidden: fill the longer schedule now rather than at the next (slowed) tick
  document.addEventListener('visibilitychange', () => { if (timer) tick(); });
  if (!cur) { const first = THEMES.values().next().value; if (first) applyTheme(Object.assign({}, DEF, first)); }
  else applyTheme(cur);
}

// ---- instruments
// electric piano: two detuned partials, a quick bloom then a long sustain
function epVoice(f, t, dur, v) {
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
// felt piano: a soft hammer and a few partials that die away (upper ones faster), muffled
function feltVoice(f, t, dur, v) {
  const ac = A.ac, out = ac.createGain(); out.gain.value = 1;
  const lp = biq('lowpass', Math.min(4200, 900 + f * 2.2), 0.3);
  const parts = [[1, 1, 1.1], [2.001, 0.32, 0.55], [3.004, 0.1, 0.3]];
  for (const [m, a, dec] of parts) {
    const o = ac.createOscillator(); o.type = m === 1 ? 'triangle' : 'sine'; o.frequency.value = f * m;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v * a, t + 0.006);
    g.gain.setTargetAtTime(0, t + 0.012, dec * Math.min(1.6, 0.6 + dur * 0.4));
    A.N.wow.connect(o.detune);
    o.connect(g); g.connect(lp); o.start(t); o.stop(t + dur + 4);
  }
  // the felt hammer: a tiny soft thump
  const s = ac.createBufferSource(); s.buffer = A.N.white;
  const hg = ac.createGain(); hg.gain.setValueAtTime(v * 0.25, t); hg.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
  chain(s, biq('lowpass', 700), hg, lp); s.start(t, Math.random()); s.stop(t + 0.05);
  lp.connect(out); out.connect(A.musicBus);
  return out;
}
// music box / celesta: a bright bell an octave up with a quick shimmer
function bellVoice(f, t, dur, v) {
  const ac = A.ac, out = ac.createGain();
  for (const [m, a, dec] of [[2, 1, 0.9], [5.4, 0.25, 0.12], [8.1, 0.08, 0.06]]) {
    const o = ac.createOscillator(); o.frequency.value = f * m;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.006, dec);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dec * 6 + 0.2);
  }
  out.connect(A.musicBus);
  return out;
}
function comp(notes, t, dur, vel) {
  const piano = cur.comp === 'piano';
  notes.forEach((n, i) => {
    const at = t + i * (piano ? 0.022 : 0.013) + Math.random() * 0.008; // rolled a little, like a hand
    if (piano) feltVoice(mtof(n), at, dur, vel * 0.11); else epVoice(mtof(n), at, dur, vel * 0.075);
  });
}
function bass(n, t, dur) {
  const ac = A.ac, o = ac.createOscillator(); o.frequency.value = mtof(n);
  const g = ac.createGain(); g.gain.setValueAtTime(0, t);
  if (cur.bass === 'upright') {
    // plucked: a fast attack that falls away, plus a little finger noise
    o.type = 'triangle';
    g.gain.linearRampToValueAtTime(0.24, t + 0.008); g.gain.setTargetAtTime(0.06, t + 0.02, 0.18); g.gain.setTargetAtTime(0, t + dur * 0.8, 0.1);
    const lp = biq('lowpass', 600); o.connect(g); g.connect(lp); lp.connect(A.musicBus);
    noiseHit(t, 'bandpass', 300, 1.2, 0.03, 0.04);
  } else {
    g.gain.linearRampToValueAtTime(0.2, t + 0.02);
    g.gain.setTargetAtTime(0.11, t + 0.05, 0.3); g.gain.setTargetAtTime(0, t + dur, 0.12);
    o.connect(g); g.connect(A.musicBus);
  }
  o.start(t); o.stop(t + dur + 0.8);
}
function kick(t, v = 1) {
  const ac = A.ac, o = ac.createOscillator(); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
  const g = ac.createGain(); g.gain.setValueAtTime(0.5 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
  o.connect(g); g.connect(A.N.drums); o.start(t); o.stop(t + 0.4);
}
function noiseHit(t, type, f, q, v, dec, attack = 0, out = A.musicBus) {
  const s = A.ac.createBufferSource(); s.buffer = A.N.white;
  const g = A.ac.createGain();
  if (attack) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + attack + dec); }
  else { g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dec); }
  chain(s, biq(type, f, q), g, out); s.start(t, Math.random() * 2); s.stop(t + attack + dec + 0.05);
}
function snare(t) {
  noiseHit(t, 'bandpass', 1800, 0.7, 0.14, 0.2, 0, A.N.drums);
  const o = A.ac.createOscillator(); o.type = 'triangle'; o.frequency.value = 185;
  const g = A.ac.createGain(); g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  o.connect(g); g.connect(A.N.drums); o.start(t); o.stop(t + 0.12);
}
const hat = (t, v) => noiseHit(t, 'highpass', 7600, 0.5, 0.04 * v, 0.05, 0, A.N.drums);
const brushSwish = (t, v) => noiseHit(t, 'bandpass', 3200, 0.45, 0.035 * v, 0.22, 0.05, A.N.drums); // a brush sweeping the snare
const brushTap = (t, v) => noiseHit(t, 'bandpass', 2400, 0.8, 0.05 * v, 0.07, 0, A.N.drums);
const rim = t => noiseHit(t, 'bandpass', 2600, 6, 0.09, 0.03, 0, A.N.drums);
function lead(n, t, dur) {
  const g = cur.leadVoice === 'bell' ? bellVoice(mtof(n), t, dur, 0.035) : epVoice(mtof(n), t, dur, 0.045);
  g.connect(delayIn);
}

// ---- the song
const FORM = [
  { sec: 'intro', bars: 2, tone: 0.55 },
  { sec: 'A', bars: 8, tone: 1 },
  { sec: 'B', bars: 8, tone: 1.12 },
  { sec: 'break', bars: 4, tone: 0.65 },
  { sec: 'A', bars: 8, tone: 1.1, lift: true },
  { sec: 'outro', bars: 2, tone: 0.55 },
];
const SONG_BARS = FORM.reduce((n, f) => n + f.bars, 0);
function where(b) {
  let n = b % SONG_BARS;
  for (const f of FORM) { if (n < f.bars) return { ...f, at: n }; n -= f.bars; }
}
// the chord for a bar: intro plays the last two chords of A (they lead into its first),
// the break plays B, the outro the first two of A
function chordAt(w) {
  const A_ = cur.prog, B_ = cur.B || cur.prog;
  if (w.sec === 'intro') return A_[(A_.length - 2 + w.at) % A_.length];
  if (w.sec === 'B' || w.sec === 'break') return B_[w.at % B_.length];
  return A_[w.at % A_.length];
}

// Melodies: a two-bar phrase is 5-8 notes on a rhythm, moving mostly by step through the
// theme's scale. The answer keeps the start of the phrase and changes its ending.
const RHYTHMS = [
  [[0, 3], [3, 3], [6, 2], [8, 6], [16, 3], [19, 3], [22, 8]],
  [[2, 2], [4, 3], [7, 5], [12, 4], [18, 2], [20, 3], [23, 7]],
  [[0, 6], [6, 4], [10, 6], [16, 6], [22, 4], [26, 2], [28, 4]],
  [[0, 2], [2, 2], [4, 4], [10, 6], [16, 2], [18, 2], [20, 4], [26, 6]],
];
function phrase(r, len) {
  const rh = RHYTHMS[(r() * RHYTHMS.length) | 0];
  let d = Math.floor(len / 2 + (r() - 0.5) * 2);
  return rh.map(([s, dur]) => {
    const jump = r();
    d += jump < 0.15 ? (r() < 0.5 ? -3 : 3) : jump < 0.75 ? (r() < 0.5 ? -1 : 1) : 0;
    d = Math.max(0, Math.min(len - 1, d));
    return { s, dur, d };
  });
}
function answer(r, p, len) {
  return p.map((n, i) => (i < p.length / 2 ? n : { ...n, d: Math.max(0, Math.min(len - 1, n.d + ((r() * 5) | 0) - 2)) }));
}
function hashId(id) { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }
function makeMotifs(v, ps) {
  const n = v.scale.length;
  const main = rng(hashId(v.id)), bridge = rng(hashId(v.id) + 99), vary = rng(hashId(v.id) + 7 * (ps + 1));
  const A_ = phrase(main, n), B_ = phrase(bridge, n);
  return { A: A_, A2: answer(vary, A_, n), B: B_, B2: answer(vary, B_, n) };
}
// a melody note: on the strong beats it settles on a note of the chord
function melodyNote(deg, ch, k) {
  let m = cur.scale[deg];
  if (k % 8 === 0) {
    let best = m, bd = 99;
    for (const c of ch.c) for (const o of [12, 24]) { const x = c + o; if (Math.abs(x - m) < bd) { bd = Math.abs(x - m); best = x; } }
    m = best;
  }
  return m;
}
// which phrase plays in this bar of a section (null: improvise or rest)
function phraseFor(w) {
  const half = Math.floor(w.at / 2);
  if (w.sec === 'A') return [motifs.A, motifs.A2, motifs.A, null][half];
  if (w.sec === 'B') return [motifs.B, motifs.B2, motifs.B, motifs.B2][half];
  if (w.sec === 'break') return half === 0 ? motifs.B : null;
  return null;
}

// ---- grooves: 16 steps per bar, one chord per bar
function drums(k, t, w, last) {
  const intro = w.sec === 'intro', brk = w.sec === 'break', out = w.sec === 'outro';
  if (out) return;
  if (cur.drums === 'brush') {
    if (brk) { if (k % 8 === 0) brushSwish(t, 0.35); return; }
    if (intro) { if (k % 4 === 0) brushSwish(t, 0.4); return; }
    if (k === 0) kick(t, 0.55);
    if (k % 4 === 0) brushSwish(t, k % 8 === 4 ? 1 : 0.7);
    if (k === 4 || k === 12) brushTap(t, 1);
    if (k % 4 === 2 && Math.random() < (w.sec === 'B' ? 0.8 : 0.6)) brushTap(t, 0.45);
    if (k === 10) kick(t, 0.4);
    if (last && k >= 13) brushTap(t, 0.5 + (k - 13) * 0.2);
  } else if (cur.drums === 'sparse') {
    if (brk) { if (k === 8 && Math.random() < 0.5) rim(t); return; }
    if (intro) { if (k === 8) rim(t); return; }
    if (k === 0) kick(t, 0.5);
    if (k === 8) rim(t);
    if (k === 11 && Math.random() < 0.5) kick(t, 0.3);
    if (k % 4 === 2 && Math.random() < (w.lift ? 0.5 : 0.3)) brushTap(t, 0.3);
    if (w.sec === 'B' && k % 4 === 0 && k) brushSwish(t, 0.4);
    if (last && k === 14) { rim(t); kick(t, 0.35); }
  } else {
    if (brk) { if (k % 4 === 2) hat(t, 0.45); return; }
    if (intro) { if (k % 2 === 0) hat(t, k % 4 === 0 ? 0.6 : 0.4); return; }
    if (k === 0) kick(t);
    if (k === 4 || k === 12) snare(t);
    if (k === 10) kick(t, 0.7);
    if (k === 7 && Math.random() < 0.3) kick(t, 0.45);
    if (k % 2 === 0) hat(t, k % 4 === 0 ? 1 : 0.65); else if (Math.random() < (w.lift ? 0.3 : 0.16)) hat(t, 0.35);
    if (last && k >= 13) snare(t);
  }
}
function playStep(k, time) {
  const w = where(bar), ch = chordAt(w), last = w.at === w.bars - 1;
  const next = chordAt(where(bar + 1));
  const t = time + ((k % 2) ? ST * cur.swing : 0); // lazy swing
  const quiet = w.sec === 'intro' || w.sec === 'outro', brk = w.sec === 'break';
  // remember the beats (for the lights): strong on the bar line, softer in the quiet sections
  if (k % 4 === 0) {
    beats.push(time, (k === 0 ? 1 : 0.6) * (quiet || brk ? 0.45 : 1));
    if (beats.length > 32) beats.splice(0, 2);
  }
  // chords
  if (k === 0) {
    chord = ch.n;
    comp(ch.c, t, SPB * (quiet || brk ? 3.8 : cur.drums === 'swing' ? 2.8 : 3.2), quiet ? 0.42 : brk ? 0.5 : 0.6);
  }
  if (!quiet && !brk) {
    if (k === 6 && Math.random() < 0.4) comp(ch.c.slice(1), t, SPB * 1.2, 0.3);
    if (k === 10) comp(cur.drums === 'swing' ? ch.c : ch.c.slice(0, 3), t, SPB * 1.8, 0.37);
  }
  if (w.sec === 'outro' && k === 8) comp(ch.c.slice(1), t, SPB * 2, 0.25);
  // bass: on 1 (and 3) in A, walking in B, long notes in the break, just the root at the ends
  const minor = /m(?!aj)/.test(ch.n);
  if (w.sec === 'B') {
    if (k === 0) bass(ch.b, t, SPB * 0.9);
    if (k === 4) bass(ch.b + (minor ? 3 : 4), t, SPB * 0.9);
    if (k === 8) bass(ch.b + 7, t, SPB * 0.9);
    if (k === 12) bass(next.b + (next.b > ch.b ? -1 : 1), t, SPB * 0.9);   // a step into the next chord
  } else if (brk || w.sec === 'outro') {
    if (k === 0) bass(ch.b, t, SPB * 3);
  } else if (w.sec === 'A') {
    if (k === 0) bass(ch.b, t, SPB * (cur.drums === 'sparse' ? 2.4 : 1.7));
    if (k === 10) bass(ch.b + (Math.random() < 0.5 ? 12 : 7), t, SPB * 1.1);
    if (cur.drums === 'sparse' && k === 14) bass(ch.b + 12, t, SPB * 0.5);
  }
  drums(k, t, w, last);
  // the riser at the end of the break and the intro leads into the next section
  if ((brk || w.sec === 'intro') && last && k === 8) noiseHit(t, 'bandpass', 1400, 0.6, 0.025, 0.12, SPB * 2);
  // melody: the composed phrase, or a few improvised notes where there isn't one
  const p = phraseFor(w), off = (w.at % 2) * 16;
  if (p) {
    for (const n of p) if (n.s === k + off) lead(melodyNote(n.d, ch, k), t, ST * n.dur * (brk ? 1.5 : 1));
  } else if ((w.sec === 'A' || w.lift) && (k === 2 || k === 5 || k === 9 || k === 13) && Math.random() < cur.lead * (w.lift ? 1.5 : 1)) {
    lead(melodyNote((Math.random() * cur.scale.length) | 0, ch, k), t, SPB * (0.4 + Math.random()));
  }
}
// Schedules ahead of the audio clock so timing stays tight. Each bar line moves the song along
// (and sets that section's tone); a requested theme change lands on a bar line and starts its
// song from the top.
//
// Lofi often plays in a background tab, where browsers run timers as little as once a second.
// So while the page is hidden it schedules 1.5 s ahead instead of 0.16 s. If the timer was held
// up for longer than that anyway, the steps it missed are skipped (the song keeps its place)
// rather than all played at once.
const AHEAD = 0.16, AHEAD_HIDDEN = 1.5;
function tick() {
  const now = A.ac.currentTime, until = now + (document.hidden ? AHEAD_HIDDEN : AHEAD);
  while (nextT < until) {
    if (step % 16 === 0) {
      if (pending) applyTheme(pending);
      else if (step > 0) {
        bar++;
        if (bar % SONG_BARS === 0) { pass++; motifs = makeMotifs(cur, pass); }
      }
      if (cur && A.N.tone) A.N.tone.frequency.setTargetAtTime(cur.tone * where(bar).tone * mood.tone, Math.max(nextT, now), 1.4);
      step = 0;
    }
    if (cur && nextT >= now) playStep(step, nextT);
    nextT += ST; step++;
  }
}

export function syncMusic(tc = 0.4) {
  if (!A.ac) return;
  set(A.musicBus.gain, 0.95 * musicLevel(), tc);
  set(A.N.crackle.gain, (cur ? cur.crackle : 0.06) * musicLevel(), tc);
  if (st.music && !timer) { nextT = A.ac.currentTime + 0.08; timer = setInterval(tick, 25); }
  if (!st.music && timer) { setTimeout(() => { if (!st.music) { clearInterval(timer); timer = null; } }, 1500); }
}

// Follow the scene: rain softens the drums (down to about half in a downpour), night and rain
// make the tone darker. P is the eased look (state/params.js); a photo has no weather, so it
// gets the music as written. Called a few times a second; changes glide over a few seconds.
export function setMood(P, neutral) {
  const wet = neutral ? 0 : Math.min(1, P.rain + P.storm * 0.5);
  const drums = 1 - 0.45 * wet, tone = neutral ? 1 : (1 - 0.18 * P.night) * (1 - 0.1 * wet);
  if (Math.abs(drums - mood.drums) < 0.01 && Math.abs(tone - mood.tone) < 0.01) return;
  mood.drums = drums; mood.tone = tone;
  if (!A.ac || !A.N.drums) return;
  set(A.N.drums.gain, drums, 2);
  if (cur) A.N.tone.frequency.setTargetAtTime(cur.tone * where(bar).tone * tone, A.ac.currentTime, 2);
}

// Thunder in `delay` seconds: the music dips under it and comes back up over a couple of
// seconds, without touching anyone's volume setting.
export function duckFor(delay, strength) {
  if (!A.ac) return;
  const g = A.N.duck.gain, t = A.ac.currentTime + delay;
  g.cancelScheduledValues(t); g.setTargetAtTime(1 - 0.45 * strength, t, 0.06); g.setTargetAtTime(1, t + 0.7, 1);
}

// How close the last beat was: 1 right on it, fading to 0 before the next. Uses the audio clock
// (less the time sound takes to reach the speakers), so lights pulse with what you hear.
export function beatPulse() {
  if (!A.ac || !st.music || !timer || A.ac.state !== 'running') return 0;
  const now = A.ac.currentTime - (A.ac.outputLatency || A.ac.baseLatency || 0);
  let p = 0;
  for (let i = 0; i < beats.length; i += 2) if (beats[i] <= now) p = Math.max(p, beats[i + 1] * Math.exp(-(now - beats[i]) * 5));
  return p * Math.min(1, musicLevel() * 1.5);
}
