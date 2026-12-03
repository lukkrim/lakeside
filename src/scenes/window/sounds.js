// The rainy window's sounds, heard from indoors: rain tapping on the glass, single drips, a low
// city hum, and the click of the lamp. (Wind and thunder are shared and come through muffled.)
import { A, gain, biq, osc, loop, chain, set, ambOn } from '../../audio/context.js';
import { registerSounds } from '../../audio/ambience.js';

const N = {};
registerSounds('window', {
  outdoor: 0.3,
  setup() {
    const bus = A.ambBus;
    // rain on the glass: softer and duller than out on the lake
    N.glass = gain(0); chain(loop(A.N.white), biq('bandpass', 1500, 0.5), biq('lowpass', 2600), N.glass, bus);
    // the city: a low hum that swells now and then
    const cmod = gain(0.75); N.city = gain(0);
    chain(loop(A.N.brown), biq('lowpass', 190), cmod, N.city, bus);
    chain(osc(0.045), gain(0.25), cmod.gain);
  },
  update(P, dt, showing, slow) {
    if (slow) {
      set(N.glass.gain, showing ? P.rain * 0.16 : 0);
      set(N.city.gain, showing ? 0.06 + 0.03 * (1 - P.night) : 0);
    }
    if (showing && P.rain > 0.15 && Math.random() < dt * P.rain * 5) drip();
  },
});

// A single drop landing on the glass: a tiny, bright tick.
function drip() {
  if (!A.ac || !ambOn()) return;
  const t = A.ac.currentTime + Math.random() * 0.05;
  const s = A.ac.createBufferSource(); s.buffer = A.N.white;
  const bp = biq('bandpass', 2500 + Math.random() * 3000, 4);
  const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035 + Math.random() * 0.03, t + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);
  const p = A.ac.createStereoPanner ? A.ac.createStereoPanner() : null;
  if (p) { p.pan.value = Math.random() * 1.4 - 0.7; chain(s, bp, g, p, A.ambBus); } else chain(s, bp, g, A.ambBus);
  s.start(t, Math.random() * 1.5); s.stop(t + 0.06);
}

// The lamp's switch: a small click (on: a little higher). Plays even with ambience off.
export function click(on) {
  if (!A.ac) return;
  const t = A.ac.currentTime;
  const s = A.ac.createBufferSource(); s.buffer = A.N.white;
  const bp = biq('bandpass', on ? 3200 : 2400, 3);
  const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
  chain(s, bp, g, A.master); s.start(t, Math.random()); s.stop(t + 0.04);
}
