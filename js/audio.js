(function () {
  window.Arcade = window.Arcade || {};

  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let snareBuffer = null;
  let hatBuffer = null;
  let muted = false;
  let masterVolume = 0.26;
  const lastPlayed = Object.create(null);

  function buildNoiseBuffer(ac, seconds) {
    const count = Math.max(1, Math.floor(ac.sampleRate * seconds));
    const buf = ac.createBuffer(1, count, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < count; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / count);
    }
    return buf;
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      // Dynamics compressor prevents distortion when many arcade SFX fire together
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.004, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);

      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      // Pre-bake reusable drum noise buffers once (zero per-hit heap allocations!)
      snareBuffer = buildNoiseBuffer(ctx, 0.11);
      hatBuffer = buildNoiseBuffer(ctx, 0.045);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    return ctx;
  }

  function throttled(tag, minGapMs) {
    const now = performance.now ? performance.now() : Date.now();
    const prev = lastPlayed[tag] || 0;
    if (now - prev < minGapMs) return true;
    lastPlayed[tag] = now;
    return false;
  }

  function playTone(freq, duration, type, volume, startOffset, slideTo) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime + (startOffset || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    const peak = Math.max(0.001, volume != null ? volume : 0.8);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(compressor);
    osc.start(now);
    osc.stop(now + duration + 0.018);
  }

  function playNoteAt(freq, duration, type, volume, when) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;

    const t = Math.max(ac.currentTime, when);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);

    const peak = Math.max(0.001, volume != null ? volume : 0.55);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.009);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);

    osc.connect(gain);
    gain.connect(compressor);
    osc.start(t);
    osc.stop(t + duration + 0.018);
  }

  function playDrumAt(kind, when, volume) {
    if (muted) return;
    const ac = ensureContext();
    if (!ac) return;
    const t = Math.max(ac.currentTime, when);
    const vol = volume != null ? volume : 0.7;

    if (kind === 'kick') {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.13);
      gain.gain.setValueAtTime(vol * 1.1, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      osc.connect(gain);
      gain.connect(compressor);
      osc.start(t);
      osc.stop(t + 0.16);
    } else if (kind === 'snare' || kind === 'hat') {
      const src = ac.createBufferSource();
      src.buffer = kind === 'snare' ? snareBuffer : hatBuffer;

      const filter = ac.createBiquadFilter();
      filter.type = kind === 'snare' ? 'bandpass' : 'highpass';
      filter.frequency.setValueAtTime(kind === 'snare' ? 1600 : 6500, t);

      const gain = ac.createGain();
      const len = kind === 'snare' ? 0.11 : 0.045;
      gain.gain.setValueAtTime(vol * (kind === 'snare' ? 0.65 : 0.32), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + len);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(compressor);
      src.start(t);
      src.stop(t + len + 0.01);
    }
  }

  window.Arcade.Audio = {
    unlock: function () { return ensureContext(); },
    getContext: function () { return ensureContext(); },
    isMuted: function () { return muted; },
    setMuted: function (val) {
      muted = Boolean(val);
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : masterVolume, ctx.currentTime, 0.015);
      }
    },
    setVolume: function (v) {
      masterVolume = Math.max(0, Math.min(1, v));
      if (masterGain && ctx && !muted) {
        masterGain.gain.setTargetAtTime(masterVolume, ctx.currentTime, 0.015);
      }
    },
    playNoteAt: playNoteAt,
    playDrumAt: playDrumAt,

    playClick: function () {
      if (throttled('click', 24)) return;
      playTone(620, 0.042, 'triangle', 0.42, 0, 780);
    },
    playStart: function () {
      playTone(392, 0.085, 'triangle', 0.55, 0);
      playTone(523.25, 0.085, 'triangle', 0.55, 0.065);
      playTone(659.25, 0.13, 'triangle', 0.6, 0.13);
    },
    playEat: function (combo) {
      if (throttled('eat', 32)) return;
      const pitch = 440 * Math.pow(1.06, Math.min(combo || 0, 14));
      playTone(pitch, 0.085, 'triangle', 0.6, 0, pitch * 1.25);
    },
    playBonus: function () {
      playTone(659.25, 0.08, 'sine', 0.58, 0);
      playTone(880, 0.08, 'sine', 0.58, 0.055);
      playTone(1174.66, 0.15, 'triangle', 0.62, 0.11);
    },
    playBounce: function (mult) {
      if (throttled('bounce', 28)) return;
      const f = 320 * (mult || 1);
      playTone(f, 0.055, 'square', 0.3, 0, f * 1.15);
    },
    playBrick: function (hpLeft, combo) {
      if (throttled('brick', 26)) return;
      const base = hpLeft > 0 ? 280 : 480 + Math.min(combo || 0, 12) * 35;
      playTone(base, 0.075, hpLeft > 0 ? 'sawtooth' : 'triangle', 0.46, 0, base * 1.28);
    },
    playPowerup: function () {
      playTone(440, 0.095, 'sine', 0.55, 0, 660);
      playTone(660, 0.13, 'triangle', 0.58, 0.085, 990);
    },
    playSlide: function () {
      if (throttled('slide', 30)) return;
      playTone(210, 0.038, 'sine', 0.24, 0, 260);
    },
    playMerge: function (value) {
      const pow = Math.max(1, Math.round(Math.log2(value || 4)));
      const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
      const freq = pentatonic[Math.min(pow - 1, pentatonic.length - 1)];
      playTone(freq, 0.11, 'triangle', 0.56, 0, freq * 1.04);
    },
    playHit: function (judgement, lane) {
      const laneFreqs = [523.25, 587.33, 659.25, 783.99];
      const f = laneFreqs[lane % 4] || 587.33;
      if (judgement === 'PERFECT') {
        playTone(f, 0.085, 'triangle', 0.52, 0, f * 1.02);
        playTone(f * 2, 0.055, 'sine', 0.22, 0);
      } else if (judgement === 'GREAT') {
        playTone(f, 0.075, 'triangle', 0.4, 0);
      } else if (judgement === 'GOOD') {
        playTone(f * 0.9, 0.065, 'sine', 0.28, 0);
      } else {
        playTone(130, 0.1, 'sawtooth', 0.3, 0, 88);
      }
    },
    playNova: function () {
      playTone(160, 0.26, 'sawtooth', 0.56, 0, 52);
      playTone(520, 0.24, 'triangle', 0.52, 0.04, 1240);
    },
    playDamage: function () {
      if (throttled('dmg', 60)) return;
      playTone(190, 0.15, 'sawtooth', 0.5, 0, 75);
    },
    playWin: function () {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach(function (n, i) {
        playTone(n, 0.15, 'triangle', 0.58, i * 0.085);
      });
    },
    playGameOver: function () {
      playTone(360, 0.14, 'sawtooth', 0.42, 0, 260);
      playTone(250, 0.15, 'sawtooth', 0.42, 0.13, 180);
      playTone(170, 0.26, 'triangle', 0.48, 0.26, 95);
    }
  };
})();
