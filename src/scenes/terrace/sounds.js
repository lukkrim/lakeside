// The terrace's sounds: the sea below (a slow swell and now and then a wave washing in), gulls
// by day, and the things you set off: the wind chime in a breeze and the lamp's click.
import { A, gain, biq, osc, loop, chain, set, ambOn } from '../../audio/context.js';
import { registerSounds } from '../../audio/ambience.js';

const N = {};
let nextWave = 4, nextGull = 9;
registerSounds('terrace', {
  outdoor: 0.6,
  setup() {
    const bus = A.ambBus;
    // the sea: low, filtered noise that rises and falls like a slow swell
    const swell = gain(.7); N.sea = gain(0);
    chain(loop(A.N.brown), biq('lowpass', 520, .5), swell, N.sea, bus);
    chain(osc(.085), gain(.3), swell.gain);
  },
  update(P, dt, showing, slow) {
    if (slow) set(N.sea.gain, showing ? .11 + P.wind * .05 + P.storm * .08 : 0);
    if (!showing) return;
    if ((nextWave -= dt) < 0) { nextWave = 5 + Math.random() * 7; wave(.5 + P.wind * .5 + P.storm); }
    if ((nextGull -= dt) < 0) {
      nextGull = 12 + Math.random() * 22;
      if (P.night < .4 && P.rain < .5) gull(1 + Math.floor(Math.random() * 3));
    }
  },
});

// A wave washing up on the rocks below: a soft rush of noise that swells and drains away.
function wave(k) {
  if (!A.ac || !ambOn()) return;
  const t = A.ac.currentTime, s = A.ac.createBufferSource(); s.buffer = A.N.white;
  const bp = biq('bandpass', 700, .6); bp.frequency.setValueAtTime(500, t); bp.frequency.linearRampToValueAtTime(1100, t + 1.2); bp.frequency.linearRampToValueAtTime(600, t + 3.5);
  const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05 * k, t + 1.1); g.gain.exponentialRampToValueAtTime(.0005, t + 3.8);
  chain(s, bp, g, A.ambBus); s.start(t, Math.random() * 2); s.stop(t + 4);
}

// A gull calling a few times: a falling, slightly rough cry, far off.
function gull(n) {
  if (!A.ac || !ambOn()) return;
  let t = A.ac.currentTime + .1;
  for (let i = 0; i < n; i++) {
    const o = A.ac.createOscillator(); o.type = 'sawtooth';
    const f = 1250 + Math.random() * 200;
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * .62, t + .32);
    const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.012, t + .04); g.gain.exponentialRampToValueAtTime(.0005, t + .38);
    const p = A.ac.createStereoPanner ? A.ac.createStereoPanner() : null;
    const bp = biq('bandpass', 1800, 2.5);
    if (p) { p.pan.value = Math.random() * 1.4 - .7; chain(o, bp, g, p, A.ambBus); } else chain(o, bp, g, A.ambBus);
    o.start(t); o.stop(t + .4); t += .42 + Math.random() * .25;
  }
}

// The shell chime by the door in a breeze: a few soft, bell-like notes. Plays even with the
// ambience off: it's the answer to your tap.
export function chime() {
  if (!A.ac) return;
  const notes = [76, 79, 81, 83, 86, 88], mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  let t = A.ac.currentTime + .02;
  for (let i = 0; i < 4 + Math.floor(Math.random() * 3); i++) {
    const f = mtof(notes[Math.floor(Math.random() * notes.length)]);
    for (const [m, a, dec] of [[1, 1, 1.4], [2.76, .3, .4], [5.4, .12, .15]]) {
      const o = A.ac.createOscillator(); o.frequency.value = f * m;
      const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.025 * a, t + .004); g.gain.setTargetAtTime(0, t + .01, dec * .35);
      o.connect(g); g.connect(A.master); o.start(t); o.stop(t + dec * 2.5);
    }
    t += .09 + Math.random() * .22;
  }
}

// The lamp's pull-cord switch: a small click (on: a little higher).
export function click(on) {
  if (!A.ac) return;
  const t = A.ac.currentTime, s = A.ac.createBufferSource(); s.buffer = A.N.white;
  const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.12, t + .001); g.gain.exponentialRampToValueAtTime(.0005, t + .03);
  chain(s, biq('bandpass', on ? 3200 : 2400, 3), g, A.master); s.start(t, Math.random()); s.stop(t + .04);
}
