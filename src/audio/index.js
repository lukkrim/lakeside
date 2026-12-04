// Public sound API used by the rest of the app.
//
// Autoplay: browsers only let a page make sound after the visitor clicks, taps or presses a
// key (unless they've allowed autoplay for the site). So we create the audio graph on load and
// ask to start; if the browser says "not yet", it stays paused and resumes on the first gesture.
import { A, st, set, createContext, masterLevel, ambLevel } from './context.js';
import { setupMusic, syncMusic, currentChord, setVibe, duckFor, beatPulse } from './music.js';
import { setupAmbience, updateAmbience, thunder } from './ambience.js';

const listeners = [];
const notify = () => listeners.forEach(cb => cb(Sound.running));

export const Sound = {
  state: st,
  get started() { return st.started; },
  get running() { return !!A.ac && A.ac.state === 'running'; },
  get chord() { return st.music && Sound.running ? currentChord() : ''; },
  // Call whenever we might be allowed to play (on load, on any gesture). Safe to repeat.
  start() {
    if (!A.ac) {
      try { createContext(); setupAmbience(); setupMusic(); } catch (e) { return; }
      A.ac.addEventListener('statechange', notify);
    }
    st.started = true; syncMusic();
    if (A.ac.state !== 'running') A.ac.resume().catch(() => {});
  },
  // cb(running) fires whenever audio starts or stops being audible.
  onChange(cb) { listeners.push(cb); },
  setMusic(on) { st.music = on; syncMusic(); },
  setVibe,
  setAmb(on) { st.amb = on; if (A.ac) set(A.ambBus.gain, ambLevel(), 0.3); },
  // Nature sounds belong to the built-in scenes: a photo holds them off (the switch itself is unchanged).
  holdAmb(held) { st.ambHeld = held; if (A.ac) set(A.ambBus.gain, ambLevel(), 0.4); },
  // the sliders (0..1, as the slider shows them; context.js turns them into gain)
  setVol(v) { st.vol = v; if (A.ac) set(A.master.gain, masterLevel(), 0.08); },
  setMusicVol(v) { st.musicVol = v; syncMusic(0.08); },
  setAmbVol(v) { st.ambVol = v; if (A.ac) set(A.ambBus.gain, ambLevel(), 0.08); },
  // Mute everything without touching the music/ambience switches, so unmuting restores them.
  setMuted(m) { st.muted = m; if (A.ac) set(A.master.gain, masterLevel(), 0.08); },
  // which scene's sounds to play: 'lake' or 'window'
  setRoom(r) { st.room = r; },
  update: updateAmbience,
  // thunder (when it's heard) dips the music under it
  thunder(delay, strength) { if (thunder(delay, strength)) duckFor(delay, strength); },
  beatPulse,
};
