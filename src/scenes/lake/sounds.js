// The lakeside's sounds: rain on the water, lapping waves, crickets at night, birdsong, the
// creak of the swing, and the creak and knock when you push it. (Wind, rumble and thunder are
// shared: audio/ambience.js.)
import { A, gain, biq, osc, loop, chain, set, ambOn } from '../../audio/context.js';
import { registerSounds } from '../../audio/ambience.js';

const N = {};
registerSounds('lake', {
  outdoor: 1,
  setup() {
    const bus = A.ambBus;
    // rain hiss
    N.rain = gain(0); chain(loop(A.N.white), biq('highpass', 650), biq('lowpass', 5200), N.rain, bus);
    // water lapping
    const lmod = gain(0.7); N.water = gain(0);
    chain(loop(A.N.brown), biq('lowpass', 560), lmod, N.water, bus);
    chain(osc(0.23), gain(0.32), lmod.gain);
    // crickets: a 4.6k tone gated twice
    const a1 = gain(0.5), a2 = gain(0.5); N.crickets = gain(0);
    chain(osc(26, 'square'), gain(0.5), a1.gain);
    chain(osc(1.15, 'square'), gain(0.5), a2.gain);
    chain(osc(4600), a1, a2, N.crickets, bus);
  },
  update(P, dt, showing, slow) {
    if (slow) {
      set(N.rain.gain, showing ? P.rain * 0.3 : 0);
      set(N.water.gain, showing ? 0.12 * (1 - P.rain * 0.6) : 0);
      set(N.crickets.gain, showing ? 0.01 * P.night * P.crick * (1 - P.rain) * (1 - P.snow) : 0);
    }
    if (showing && P.birds > 0.35 && Math.random() < dt * 0.14 * P.birds) chirp();
  },
});

function chirp() {
  if (!A.ac || !ambOn()) return;
  const ac = A.ac;
  let t = ac.currentTime + 0.05; const n = 2 + (Math.random() * 3) | 0, base = 2600 + Math.random() * 1400;
  for (let i = 0; i < n; i++) {
    const o = ac.createOscillator(); o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * 1.45, t + 0.07);
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) { p.pan.value = Math.random() * 1.6 - 0.8; chain(o, g, p, A.ambBus); } else chain(o, g, A.ambBus);
    o.start(t); o.stop(t + 0.12); t += 0.11 + Math.random() * 0.06;
  }
}

export function creak(amount) {
  if (!A.ac || !ambOn()) return;
  const t = A.ac.currentTime, o = A.ac.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(140 + Math.random() * 40, t); o.frequency.linearRampToValueAtTime(110, t + 0.35);
  const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.012 * amount, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.4);
  chain(o, biq('bandpass', 1100, 6), g, A.ambBus); o.start(t); o.stop(t + 0.45);
}

// A push on the swing: the rope creaks on the branch and the seat knocks. Heard even with the
// ambience off, like the lamp's click in the window scene: it's the answer to your tap.
export function push() {
  if (!A.ac) return;
  const t = A.ac.currentTime, o = A.ac.createOscillator(); o.type = 'sawtooth';
  o.frequency.setValueAtTime(170 + Math.random() * 30, t); o.frequency.linearRampToValueAtTime(120, t + 0.3);
  const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.34);
  chain(o, biq('bandpass', 1200, 7), g, A.master); o.start(t); o.stop(t + 0.36);
  const k = A.ac.createOscillator(); k.frequency.setValueAtTime(210, t); k.frequency.exponentialRampToValueAtTime(140, t + 0.05);
  const kg = A.ac.createGain(); kg.gain.setValueAtTime(0.06, t); kg.gain.exponentialRampToValueAtTime(0.0005, t + 0.08);
  chain(k, kg, A.master); k.start(t); k.stop(t + 0.1);
}
