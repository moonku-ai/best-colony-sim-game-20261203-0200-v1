// All sound is synthesised with the Web Audio API: no audio files,
// no network. SFX are short enveloped voices on one bus; music is a

const SFX_LIMIT = 12;

export function createAudio() {
  let ctx = null;
  let master = null;
  let sfxBus = null;
  let musicBus = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;
  let musicIntensity = 0;
  let activeVoices = 0;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;
      sfxBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.22;
      musicBus.connect(master);
      return true;
    } catch {
      return false;
    }
  }

  function unlock() {
    if (ensure() && ctx.state === 'suspended') ctx.resume();
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensure() || muted || activeVoices >= SFX_LIMIT) return;
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(sfxBus);
    activeVoices++;
    osc.onended = () => { activeVoices--; };
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, filterFreq, delay) {
    if (!ensure() || muted || activeVoices >= SFX_LIMIT) return;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(sfxBus);
    activeVoices++;
    src.onended = () => { activeVoices--; };
    src.start(t0);
  }

  // Every meaningful action has its own voice, pitched a little
  // differently each time so repetition never drones.
  const sfx = {
    click() { tone(660, 0.07, 'square', 0.12); },
    chop() { noise(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.2, 70); },
    mine() { tone(190, 0.06, 'square', 0.16, 120); noise(0.05, 0.12, 2400); },
    plant() { tone(420, 0.1, 'sine', 0.14, 620); },
    harvest() { tone(880, 0.09, 'sine', 0.16, 1320); tone(1320, 0.12, 'sine', 0.1, 1760, 0.07); },
    build() { tone(240, 0.05, 'square', 0.18); tone(180, 0.05, 'square', 0.14, 0, 0.08); },
    built() { tone(523, 0.12, 'triangle', 0.2); tone(784, 0.18, 'triangle', 0.18, 0, 0.1); },
    coin() { tone(988, 0.09, 'sine', 0.16); tone(1319, 0.16, 'sine', 0.14, 0, 0.08); },
    alert() { tone(220, 0.22, 'sawtooth', 0.16, 196); tone(233, 0.22, 'sawtooth', 0.14, 208, 0.02); },
    eat() { tone(300, 0.08, 'sine', 0.12, 420); },
    die() { tone(320, 0.5, 'sawtooth', 0.14, 60); },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.2, 0, i * 0.14));
    },
    lose() {
      [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.16, 0, i * 0.18));
    },
    error() { tone(160, 0.14, 'square', 0.14, 110); },
  };

  // A slow pentatonic walk over a low drone. The step table is
  // pentatonic so no note ever clashes; night adds a soft drum.
  const SCALE = [262, 294, 330, 392, 440, 523, 587];
  const MELODY = [0, 2, 4, 3, 5, 4, 2, 1, 0, 3, 5, 6, 5, 3, 2, 0];
  function scheduleMusic() {
    if (!ctx || muted) return;
    const stepDur = 0.42;
    const note = SCALE[MELODY[musicStep % MELODY.length]];
    const t0 = ctx.currentTime + 0.05;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = note;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + stepDur * 1.4);
    osc.connect(gain);
    gain.connect(musicBus);
    osc.start(t0);
    osc.stop(t0 + stepDur * 1.5);
    if (musicStep % 8 === 0) {
      const drone = ctx.createOscillator();
      const dGain = ctx.createGain();
      drone.type = 'triangle';
      drone.frequency.value = 131;
      dGain.gain.setValueAtTime(0.0001, t0);
      dGain.gain.exponentialRampToValueAtTime(0.07, t0 + 0.4);
      dGain.gain.exponentialRampToValueAtTime(0.0001, t0 + stepDur * 8);
      drone.connect(dGain);
      dGain.connect(musicBus);
      drone.start(t0);
      drone.stop(t0 + stepDur * 8);
    }
    if (musicIntensity > 0 && musicStep % 4 === 2) {
      const drum = ctx.createOscillator();
      const dGain = ctx.createGain();
      drum.type = 'sine';
      drum.frequency.setValueAtTime(90, t0);
      drum.frequency.exponentialRampToValueAtTime(45, t0 + 0.12);
      dGain.gain.setValueAtTime(0.2, t0);
      dGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      drum.connect(dGain);
      dGain.connect(musicBus);
      drum.start(t0);
      drum.stop(t0 + 0.2);
    }
    musicStep++;
  }

  return {
    unlock,
    sfx,
    startMusic() {
      if (!ensure() || musicTimer) return;
      musicTimer = window.setInterval(scheduleMusic, 420);
    },
    stopMusic() {
      if (musicTimer) { window.clearInterval(musicTimer); musicTimer = null; }
    },
    setIntensity(v) { musicIntensity = v; },
    setMuted(m) {
      muted = m;
      if (master) master.gain.value = m ? 0 : 0.5;
    },
    isMuted() { return muted; },
  };
}
