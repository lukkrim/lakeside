// Ambience: the sounds of whichever scene is showing.
//
// The wind, the rumble of heavy rain and thunder are shared here. Each scene brings the rest in
// its own sounds.js (scenes/lake/sounds.js, scenes/window/sounds.js) and registers it with
// registerSounds(); only the showing scene's sounds play.
import { A, st, gain, biq, osc, loop, chain, set, ambOn } from './context.js';
import { setMood } from './music.js';

// id -> { setup(), update(P, dt, showing), outdoor }  (outdoor: how loud wind/rumble are, 0..1)
const scenes = new Map();
export function registerSounds(id, s) { scenes.set(id, s); if (A.ac) s.setup(); }

export function setupAmbience() {
  const N = A.N, bus = A.ambBus;
  // heavy-rain rumble
  N.rumble = gain(0); chain(loop(N.brown), biq('lowpass', 240), N.rumble, bus);
  // wind: band-passed noise with a slowly wandering centre and gusts
  const wbp = biq('bandpass', 420, 0.8), wmod = gain(1);
  N.wind = gain(0); chain(loop(N.white), wbp, wmod, N.wind, bus);
  chain(osc(0.07), gain(260), wbp.frequency);
  chain(osc(0.17), gain(0.45), wmod.gain);
  for (const s of scenes.values()) s.setup();
}

// Follow the eased scene parameters (P). Gains update a few times a second.
let lastUpdate = 0;
export function updateAmbience(P, dt) {
  if (!A.ac) return;
  const N = A.N, now = performance.now(), slow = now - lastUpdate > 250;
  if (slow) {
    lastUpdate = now;
    const out = scenes.get(st.room)?.outdoor ?? 1;
    set(N.rumble.gain, (P.rain * 0.12 + P.storm * 0.22) * (0.5 + 0.5 * out));
    set(N.wind.gain, (0.02 + P.wind * 0.09 + P.storm * 0.05) * out);
    setMood(P, st.ambHeld); // the music follows the weather and time of day too (not for a photo)
  }
  for (const [id, s] of scenes) s.update(P, dt, id === st.room, slow);
}

// Returns whether it played (it doesn't with ambience off).
export function thunder(delay, strength) {
  if (!A.ac || !ambOn()) return false;
  const t = A.ac.currentTime + delay;
  const s = A.ac.createBufferSource(); s.buffer = A.N.brown;
  const lp = biq('lowpass', 420); lp.frequency.setValueAtTime(420, t); lp.frequency.exponentialRampToValueAtTime(90, t + 3);
  const g = A.ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * strength, t + 0.08);
  g.gain.exponentialRampToValueAtTime(0.001, t + 4.2);
  chain(s, lp, g, A.ambBus); s.start(t, Math.random()); s.stop(t + 4.5);
  return true;
}
