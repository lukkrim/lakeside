// Nature sounds that follow the scene: rain, wind, lapping water, crickets, birds,
// thunder and the creak of the swing.
import { A, gain, biq, osc, loop, chain, set, ambOn } from './context.js';

export function setupAmbience() {
  const N = A.N, bus = A.ambBus;
  // rain hiss + heavy-rain rumble
  N.rain = gain(0); chain(loop(N.white), biq('highpass', 650), biq('lowpass', 5200), N.rain, bus);
  N.rumble = gain(0); chain(loop(N.brown), biq('lowpass', 240), N.rumble, bus);
  // wind: band-passed noise with a slowly wandering centre and gusts
  const wbp = biq('bandpass', 420, 0.8), wmod = gain(1);
  N.wind = gain(0); chain(loop(N.white), wbp, wmod, N.wind, bus);
  chain(osc(0.07), gain(260), wbp.frequency);
  chain(osc(0.17), gain(0.45), wmod.gain);
  // water lapping
  const lmod = gain(0.7); N.water = gain(0);
  chain(loop(N.brown), biq('lowpass', 560), lmod, N.water, bus);
  chain(osc(0.23), gain(0.32), lmod.gain);
  // crickets: a 4.6k tone gated twice
  const a1 = gain(0.5), a2 = gain(0.5); N.crickets = gain(0);
  chain(osc(26, 'square'), gain(0.5), a1.gain);
  chain(osc(1.15, 'square'), gain(0.5), a2.gain);
  chain(osc(4600), a1, a2, N.crickets, bus);
}

// Follow the eased scene parameters (P). Gains update a few times a second.
let lastUpdate = 0;
export function updateAmbience(P, dt) {
  if (!A.ac) return;
  const N = A.N, now = performance.now();
  if (now - lastUpdate > 250) {
    lastUpdate = now;
    set(N.rain.gain, P.rain * 0.3);
    set(N.rumble.gain, P.rain * 0.12 + P.storm * 0.22);
    set(N.wind.gain, 0.02 + P.wind * 0.09 + P.storm * 0.05);
    set(N.water.gain, 0.12 * (1 - P.rain * 0.6));
    set(N.crickets.gain, 0.01 * P.night * P.crick * (1 - P.rain) * (1 - P.snow));
  }
  if (P.birds > 0.35 && Math.random() < dt * 0.14 * P.birds) chirp();
}

// ---- one-shots
export function thunder(delay, strength) {
  if (!A.ac || !ambOn()) return;
  const t = A.ac.currentTime + delay;
  const s = A.ac.createBufferSource(); s.buffer = A.N.brown;
  const lp = biq('lowpass', 420); lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(90, t + 3);
  const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * strength, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.001, t + 4.2);
  chain(s, lp, g, A.ambBus); s.start(t, Math.random()); s.stop(t + 4.5);
}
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
