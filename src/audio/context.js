// Shared WebAudio state and node helpers used by the music and ambience modules.
// Everything is synthesized; there are no audio files.

// A holds the live audio graph once start() has run.
export const A = {
  ac: null,        // AudioContext
  master: null,    // master volume -> compressor -> speakers
  ambBus: null,    // nature sounds
  musicBus: null,  // lofi music (low-passed)
  N: {},           // named nodes and noise buffers
};

// User-facing switches (persisted by the dock).
// vol, musicVol, ambVol: slider positions 0..1 (overall, music, ambience).
export const st = { music: true, amb: true, vol: 0.75, musicVol: 1, ambVol: 1, muted: false, started: false, ambHeld: false, room: 'lake' }; // ambHeld: a photo is showing; room: which scene's sounds
export const ambOn = () => st.amb && !st.ambHeld;
// Ears hear loudness on a log scale, so a slider that set the gain directly would do almost all
// its work in the bottom fifth. Squaring it spreads the change evenly along the slider.
export const curve = v => v * v;
export const masterLevel = () => (st.muted ? 0 : curve(st.vol));
export const musicLevel = () => (st.music ? curve(st.musicVol) : 0);
export const ambLevel = () => (ambOn() ? curve(st.ambVol) : 0);

export const gain = v => { const g = A.ac.createGain(); g.gain.value = v; return g; };
export const biq = (type, f, q) => { const b = A.ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; };
export const osc = (f, type = 'sine') => { const o = A.ac.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
export const loop = b => { const s = A.ac.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; };
export const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
export const set = (param, v, tc = 0.6) => param.setTargetAtTime(v, A.ac.currentTime, tc);

// Noise buffers: 'white', 'brown' (deep rumble) or 'crackle' (vinyl pops).
export function buf(kind, sec) {
  const ac = A.ac, len = Math.floor(ac.sampleRate * sec), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    else {
      d[i] = w * 0.012;
      if (Math.random() < 0.00045) { const a = (0.3 + Math.random() * 0.7) * (Math.random() < .5 ? -1 : 1); for (let k = 0; k < 40 && i + k < len; k++) d[i + k] += a * Math.exp(-k / 6); }
    }
  }
  return b;
}

// Builds the context, master chain and the two buses.
export function createContext() {
  A.ac = new (window.AudioContext || window.webkitAudioContext)();
  A.master = gain(masterLevel());
  const comp = A.ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
  chain(A.master, comp, A.ac.destination);
  A.ambBus = gain(ambLevel()); A.ambBus.connect(A.master);
  // the music's tone control (each theme sets how bright it is)
  A.musicBus = gain(0); A.N.tone = biq('lowpass', 2300, 0.4); chain(A.musicBus, A.N.tone, A.master);
  A.N.white = buf('white', 3); A.N.brown = buf('brown', 4);
}
