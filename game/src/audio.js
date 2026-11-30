// EMBERFALL sounds: pure WebAudio synthesis, zero audio files, zero network.
// Every effect is a tiny oscillator/noise burst. Created lazily on the first
// user gesture (browsers block audio before that); M toggles mute.

let ctx = null;
let muted = false;
let silent = false; // screenshot staging: no audio at all, no warnings
let crackleTimer = null;

/** Screenshot mode calls this before staging so no AudioContext is made. */
export function setSilent(v) {
  silent = v;
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

function audio() {
  if (ctx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** Short oscillator blip: freq slides from f0 to f1 over `dur` seconds. */
function blip(f0, f1, dur, type, vol, when = 0) {
  if (silent || muted) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + when;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** Filtered noise burst (for chops, hisses, thuds). */
function noise(dur, vol, freq, when = 0) {
  if (silent || muted) return;
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + when;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  chop() { noise(0.09, 0.25, 900); blip(180, 90, 0.08, 'triangle', 0.18); },
  gather() { blip(520, 760, 0.12, 'sine', 0.16); blip(760, 1040, 0.1, 'sine', 0.1, 0.07); },
  build() { noise(0.07, 0.3, 1400); blip(240, 160, 0.07, 'square', 0.1); noise(0.07, 0.25, 1400, 0.09); },
  eat() { blip(300, 180, 0.09, 'sine', 0.2); blip(340, 200, 0.09, 'sine', 0.15, 0.1); },
  swing() { noise(0.14, 0.16, 2400); },
  banish() { blip(880, 180, 0.35, 'sawtooth', 0.12); noise(0.3, 0.2, 3200); },
  hurt() { blip(140, 70, 0.25, 'sawtooth', 0.22); },
  shadeSpawn() { noise(0.5, 0.1, 500); blip(90, 60, 0.5, 'sine', 0.12); },
  chime() { blip(660, 660, 0.35, 'sine', 0.14); blip(990, 990, 0.4, 'sine', 0.12, 0.12); },
  quest() { blip(523, 523, 0.12, 'sine', 0.16); blip(659, 659, 0.12, 'sine', 0.16, 0.1); blip(784, 784, 0.22, 'sine', 0.16, 0.2); },
  win() { [523, 659, 784, 1047].forEach((f, i) => blip(f, f, 0.4, 'sine', 0.15, i * 0.14)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => blip(f, f * 0.9, 0.4, 'triangle', 0.15, i * 0.16)); },
  click() { blip(700, 500, 0.05, 'square', 0.07); },
};

/** Gentle fire-crackle loop while a fire pit exists (a soft random pop). */
export function startCrackle() {
  if (silent || crackleTimer !== null) return;
  const pop = () => {
    if (!muted && Math.random() < 0.75) noise(0.05, 0.05 + Math.random() * 0.06, 500 + Math.random() * 900);
    crackleTimer = window.setTimeout(pop, 180 + Math.random() * 420);
  };
  crackleTimer = window.setTimeout(pop, 300);
}

export function stopCrackle() {
  if (crackleTimer !== null) {
    window.clearTimeout(crackleTimer);
    crackleTimer = null;
  }
}
