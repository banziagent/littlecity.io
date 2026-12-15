// The guns, heard (design 11.3; lifted from the retired first build's cannon-sound.system.ts). Owner: Defence.
// (Little City 1.1: lights/main's src/life/lights/raid/cannon-sound.system.ts moved here without its Empire gate,
// so Free build's guns are heard too; lights/main drops its own copy when it takes this one.)
// Synthesized like the rest of the game's sound, no files.
//
//   the shot      a deep thump with a crack on top, and a tail that rolls off over the water
//   a splash      a ball into the sea: a plunk and a short hiss of spray
//   a hit         a ball on a hull: a crunch of timber
//   a thud        a ball on land: a dull knock
//
// Quieter with distance from where the player is looking (the eye in a job, else the builder's camera
// target, and quieter again from the whole-island view), so a gun close by booms and one across the
// island grumbles. Off until the player turns sound on (the town's switch and volume), and a few voices at
// most however many guns fire. Free build and Empire alike.

import { CELL_H } from '@/core/grid';
import { defineSystem } from '@/life/api';
import { onCannonSound, type CannonSound } from '@/life/cannon/guns';
import { holdAudio, releaseAudio } from '@/life/sound/context';
import { noiseBuffer } from '@/life/sound/synth';
import { readVolume, soundOn, SOUND_VOLUME_DEFAULT, SOUND_VOLUME_EVENT, SOUND_VOLUME_KEY } from '@/life/sound/volume';

interface Audio {
  ac: AudioContext;
  out: GainNode;
  noise: AudioBuffer;
}
interface State {
  audio: Audio | null;
  off: (() => void) | null;
  /** When the voices now sounding end (AudioContext seconds): a battery firing together is a few booms, not a din. */
  voices: number[];
  n: number;
}

const VOICES = 5;

/** How loud a sound at (x, y, z) is where the player is listening: 1 at the gun, about a third 12 squares off. */
export function loudness(x: number, y: number, z: number): number {
  type View = { getCamera?(): { zoom: number; target: readonly number[] }; getEyeCamera?(): { eye: readonly number[] } | null };
  const view = (globalThis as { __lc?: { view?: View } }).__lc?.view;
  const eye = view?.getEyeCamera?.();
  let lx = 24, ly = 0, lz = 24, far = 0.6;
  if (eye) [lx, ly, lz, far] = [eye.eye[0]!, eye.eye[1]!, eye.eye[2]!, 0];
  else if (view?.getCamera) {
    const c = view.getCamera();
    [lx, ly, lz] = [c.target[0]!, c.target[1]! * CELL_H, c.target[2]!];
    far = Math.max(0, Math.min(1, (6 - c.zoom) / (6 - 1.6)));
  }
  const d = Math.hypot(x - lx, y - ly, z - lz);
  return (1 / (1 + d / 6)) * (1 - 0.45 * far);
}

function ready(st: State): Audio | null {
  if (!soundOn() || typeof AudioContext === 'undefined') return null;
  if (!st.audio) {
    const ac = holdAudio();
    const out = ac.createGain();
    out.gain.value = 0.55 * readVolume(SOUND_VOLUME_KEY, SOUND_VOLUME_DEFAULT);
    out.connect(ac.destination);
    st.audio = { ac, out, noise: noiseBuffer(ac, 0xca770) };
    // The menu's volume slider (listened to once a gun has been heard).
    const volume = (e: Event): void => void out.gain.setTargetAtTime(0.55 * (e as CustomEvent<number>).detail, ac.currentTime, 0.08);
    window.addEventListener(SOUND_VOLUME_EVENT, volume);
    const offSound = st.off;
    st.off = () => {
      offSound?.();
      window.removeEventListener(SOUND_VOLUME_EVENT, volume);
    };
  }
  if (st.audio.ac.state === 'suspended') void st.audio.ac.resume();
  return st.audio;
}

/** A noise burst through a filter, rising fast and falling away. */
function noise(a: Audio, t: number, type: BiquadFilterType, f0: number, f1: number, q: number, peak: number, attack: number, len: number, offset: number): void {
  const { ac } = a;
  const src = ac.createBufferSource();
  src.buffer = a.noise;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + len);
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  src.connect(f).connect(g).connect(a.out);
  src.start(t, offset % 1.5);
  src.stop(t + len + 0.05);
}
/** A sine that drops in pitch: the body of a thump. */
function drop(a: Audio, t: number, f0: number, f1: number, peak: number, len: number): void {
  const { ac } = a;
  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(f1, t + len * 0.6);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(g).connect(a.out);
  osc.start(t);
  osc.stop(t + len + 0.05);
}

export function play(a: Audio, s: CannonSound, gain: number, n: number): number {
  const t = a.ac.currentTime + 0.005;
  const k = n * 0.37;
  switch (s.type) {
    case 'fire':
      drop(a, t, 95, 34, 0.75 * gain, 0.7); // the thump
      noise(a, t, 'bandpass', 2600, 1400, 0.8, 0.5 * gain, 0.003, 0.09, k); // the crack
      noise(a, t + 0.04, 'lowpass', 520, 110, 0.7, 0.28 * gain, 0.05, 1.9, k + 0.3); // the roll off over the water
      return 2;
    case 'splash':
      drop(a, t, 160, 70, 0.22 * gain, 0.22); // the plunk
      noise(a, t + 0.02, 'highpass', 1700, 700, 0.6, 0.1 * gain, 0.02, 0.55, k);
      return 0.6;
    case 'hit':
      noise(a, t, 'lowpass', 1600, 220, 1.2, 0.4 * gain, 0.004, 0.5, k); // timber crunching
      drop(a, t, 120, 55, 0.4 * gain, 0.35);
      return 0.6;
    case 'thud':
      drop(a, t, 90, 50, 0.3 * gain, 0.25);
      noise(a, t, 'lowpass', 600, 150, 0.7, 0.1 * gain, 0.005, 0.3, k);
      return 0.3;
  }
}

export default defineSystem<State>({
  id: 'cannon.sound',
  order: 103,
  create(ctx) {
    const st: State = { audio: null, off: null, voices: [], n: 0 };
    st.off = onCannonSound(ctx.stage, (s) => {
      const a = ready(st);
      if (!a) return;
      const now = a.ac.currentTime;
      st.voices = st.voices.filter((e) => e > now);
      if (st.voices.length >= VOICES) return;
      const gain = loudness(s.x, s.y, s.z);
      if (gain < 0.03) return;
      st.voices.push(now + play(a, s, gain, st.n++));
    });
    return st;
  },
  update() {},
  dispose(st) {
    st.off?.();
    if (st.audio) releaseAudio();
    st.audio = null;
  },
});
