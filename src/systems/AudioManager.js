// Procedural Web Audio ambience and effects. No external audio files are required.
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

export class AudioManager {
  volume = 0.7;
  ambienceVolume = 0.75;
  indoorMix = 0;
  active = false;

  unlock() {
    if (this.ctx) {
      this.ctx.resume?.();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();

    this.master = this.ctx.createGain();
    this.master.gain.value = this.volume;
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -20;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 3;
    this.compressor.attack.value = 0.012;
    this.compressor.release.value = 0.22;
    this.master.connect(this.compressor).connect(this.ctx.destination);

    this.ambienceBus = this.ctx.createGain();
    this.ambienceBus.gain.value = this.active ? this.ambienceVolume : 0;
    this.ambienceBus.connect(this.master);

    this.reverb = this.ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(1.35, 2.8);
    this.reverbReturn = this.ctx.createGain();
    this.reverbReturn.gain.value = 0.13;
    this.reverb.connect(this.reverbReturn).connect(this.master);

    const length = this.ctx.sampleRate * 2;
    this.noise = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;

    this.layers = {
      wind: this.createNoiseLayer({ highpass: 35, lowpass: 520, gain: 0.052, rate: 0.075 }),
      rain: this.createNoiseLayer({ highpass: 720, lowpass: 7200, gain: 0.043, rate: 0.19 }),
      room: this.createNoiseLayer({ highpass: 90, lowpass: 680, gain: 0.002, rate: 0.035 }),
    };
    this.layers.room.amp.connect(this.reverb);
    this.nextRoomEvent = 13 + Math.random() * 9;
    this.nextOutdoorEvent = 18 + Math.random() * 16;
    this.nextWindEvent = 9 + Math.random() * 13;
    this.nextWoodEvent = 24 + Math.random() * 22;
    this.ctx.resume?.();
  }

  makeImpulse(seconds, decay) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const impulse = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        const fade = Math.pow(1 - i / length, decay);
        samples[i] = (Math.random() * 2 - 1) * fade;
      }
    }
    return impulse;
  }

  createNoiseLayer({ highpass = 0, lowpass = 12000, gain = 0.02, rate = 0.1 }) {
    const src = this.ctx.createBufferSource();
    const high = this.ctx.createBiquadFilter();
    const low = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();
    const lfo = this.ctx.createOscillator();
    const depth = this.ctx.createGain();
    src.buffer = this.noise;
    src.loop = true;
    high.type = 'highpass';
    high.frequency.value = Math.max(10, highpass);
    high.Q.value = 0.35;
    low.type = 'lowpass';
    low.frequency.value = lowpass;
    low.Q.value = 0.3;
    amp.gain.value = gain;
    lfo.frequency.value = rate;
    depth.gain.value = gain * 0.14;
    lfo.connect(depth).connect(amp.gain);
    src.connect(high).connect(low).connect(amp).connect(this.ambienceBus);
    src.start();
    lfo.start();
    return { src, high, low, amp, lfo, depth, baseGain: gain };
  }

  smooth(param, value, seconds = 0.7) {
    if (!param || !this.ctx) return;
    const t = this.ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setTargetAtTime(Math.max(0.0001, value), t, seconds);
  }

  setVolume(v) {
    this.volume = clamp(Number(v) || 0, 0, 1);
    if (this.master) this.smooth(this.master.gain, this.volume, 0.08);
  }

  setAmbienceVolume(v) {
    this.ambienceVolume = clamp(Number(v) || 0, 0, 1);
    if (this.ambienceBus) this.smooth(this.ambienceBus.gain, this.active ? this.ambienceVolume : 0, 0.08);
  }

  setActive(active) {
    this.active = !!active;
    if (this.ambienceBus) this.smooth(this.ambienceBus.gain, this.active ? this.ambienceVolume : 0, 0.28);
  }

  /**
   * Cross-fade the mix as the player moves under a roof or through a doorway.
   * `rain` and `wind` are normalized weather intensities from 0 to 1.
   */
  setEnvironment({ indoors = 0, rain = 1, wind = 0.72 } = {}) {
    if (!this.ctx || !this.layers) return;
    this.indoorMix = clamp(indoors, 0, 1);
    const outside = 1 - this.indoorMix;
    const rainLevel = clamp(rain, 0, 1);
    const windLevel = clamp(wind, 0, 1);
    const { wind: windLayer, rain: rainLayer, room } = this.layers;
    const targets = { indoors: this.indoorMix, rain: rainLevel, wind: windLevel };
    const previous = this.lastEnvironment;
    if (previous && Object.keys(targets).every((key) => Math.abs(targets[key] - previous[key]) < 0.015)) return;
    this.lastEnvironment = targets;

    this.smooth(windLayer.amp.gain, (0.008 + outside * 0.048) * windLevel);
    this.smooth(windLayer.low.frequency, 210 + outside * 390);
    this.smooth(rainLayer.amp.gain, (0.005 + outside * 0.041) * rainLevel);
    this.smooth(rainLayer.high.frequency, 460 + outside * 430);
    this.smooth(rainLayer.low.frequency, 1450 + outside * 5750);
    this.smooth(room.amp.gain, 0.0015 + this.indoorMix * 0.013);
    this.smooth(this.reverbReturn.gain, 0.08 + this.indoorMix * 0.12);
  }

  /** Route an effect to the master and send a little energy into room reverb. */
  out(node, pan = 0, reverbSend = 0.12) {
    let routed = node;
    if (pan && this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      routed = node.connect(panner);
    }
    routed.connect(this.master);
    if (this.reverb && reverbSend > 0) {
      const send = this.ctx.createGain();
      send.gain.value = reverbSend * this.indoorMix;
      routed.connect(send).connect(this.reverb);
    }
    return routed;
  }

  source(type, freq, gain, pan = 0) {
    const src = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();
    src.buffer = this.noise;
    filter.type = type;
    filter.frequency.value = freq;
    amp.gain.value = gain;
    this.out(src.connect(filter).connect(amp), pan, 0.08);
    return { src, amp };
  }

  burst(type, freq, gain, seconds, pan = 0) {
    if (!this.ctx) return;
    const { src, amp } = this.source(type, freq, gain, pan);
    const t = this.ctx.currentTime;
    amp.gain.setValueAtTime(Math.max(0.0001, gain), t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    src.start(t, Math.random());
    src.stop(t + seconds);
  }

  tone(freq, gain, seconds, type = 'sine', endFreq = freq, pan = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.linearRampToValueAtTime(endFreq, t + seconds);
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    this.out(osc.connect(amp), pan, 0.1);
    osc.start(t);
    osc.stop(t + seconds);
  }

  step(run, level = 1, pan = 0, surface = 'earth') {
    if (!this.ctx) return;
    const strength = (run ? 0.35 : 0.22) * level;
    const base = surface === 'wood' ? 470 : surface === 'grass' ? 360 : 620;
    this.burst('lowpass', base, strength, surface === 'wood' ? 0.17 : 0.12, pan);
    if (surface === 'wood') {
      this.tone(run ? 92 : 76, 0.045 * level, 0.11, 'triangle', 54, pan);
    } else if (surface === 'grass') {
      this.burst('highpass', 2300, 0.055 * level, 0.1, pan);
    } else {
      this.burst('bandpass', 1150, 0.045 * level, 0.07, pan);
    }
  }

  land() {
    this.burst('lowpass', 420, 0.6, 0.22);
  }

  click(pan = 0) {
    this.burst('bandpass', 2200, 0.5, 0.05, pan);
  }

  creak(level = 1, pan = 0) {
    this.tone(95, 0.08 * level, 1.4, 'sawtooth', 62, pan);
    this.burst('bandpass', 500, 0.3 * level, 1.2, pan);
  }

  rustle(level = 1, pan = 0) {
    this.burst('highpass', 2600, 0.14 * level, 0.25, pan);
  }

  drip(level = 0.22, pan = 0) {
    this.tone(920, 0.035 * level, 0.16, 'sine', 510, pan);
    this.burst('highpass', 3100, 0.045 * level, 0.035, pan);
  }

  distantCreak(level = 0.12, pan = 0) {
    this.tone(155, 0.045 * level, 1.8, 'triangle', 92, pan);
    this.burst('bandpass', 680, 0.06 * level, 0.7, pan);
  }

  /** A soft, distant gust with a slowly shifting pitch; ambience only. */
  windHowl(level = 0.12, pan = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const amp = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, t);
    osc.frequency.linearRampToValueAtTime(76, t + 2.8);
    filter.type = 'bandpass';
    filter.frequency.value = 430;
    filter.Q.value = 0.55;
    amp.gain.setValueAtTime(0.001, t);
    amp.gain.linearRampToValueAtTime(0.028 * level, t + 0.9);
    amp.gain.exponentialRampToValueAtTime(0.001, t + 3.2);
    this.out(osc.connect(filter).connect(amp), pan, 0.28);
    osc.start(t);
    osc.stop(t + 3.25);
  }

  /** Sparse timber movement, kept quiet so it reads as environmental detail. */
  woodKnock(level = 0.12, pan = 0) {
    this.tone(104, 0.045 * level, 0.16, 'triangle', 68, pan);
    this.burst('bandpass', 760, 0.055 * level, 0.09, pan);
  }

  /** Call once per frame while the level is active. Ambient events never alert the AI. */
  updateEnvironment(dt, { indoors = 0, rain = 1, wind = 0.72, playerX = 0, playerZ = 0, yaw = 0, playing = false } = {}) {
    this.setEnvironment({ indoors, rain, wind });
    if (!this.ctx || !playing) return;
    if (indoors > 0.6) {
      this.nextRoomEvent -= dt;
      this.nextWoodEvent -= dt;
      if (this.nextRoomEvent <= 0) {
        const pan = (Math.random() - 0.5) * 1.1;
        this.drip(0.7 + Math.random() * 0.35, pan);
        this.nextRoomEvent = 11 + Math.random() * 17;
      }
      if (this.nextWoodEvent <= 0) {
        this.woodKnock(0.75 + Math.random() * 0.35, (Math.random() - 0.5) * 1.1);
        this.nextWoodEvent = 29 + Math.random() * 31;
      }
    } else {
      this.nextOutdoorEvent -= dt;
      this.nextWindEvent -= dt;
      this.nextWoodEvent -= dt;
      if (this.nextOutdoorEvent <= 0) {
        const pan = (Math.random() - 0.5) * 1.45;
        this.distantCreak(0.8 + Math.random() * 0.4, pan);
        this.nextOutdoorEvent = 20 + Math.random() * 25;
      }
      if (this.nextWindEvent <= 0) {
        this.windHowl(0.7 + Math.random() * 0.4, (Math.random() - 0.5) * 1.5);
        this.nextWindEvent = 22 + Math.random() * 29;
      }
      if (this.nextWoodEvent <= 0) {
        this.woodKnock(0.65 + Math.random() * 0.3, (Math.random() - 0.5) * 1.6);
        this.nextWoodEvent = 34 + Math.random() * 42;
      }
    }
  }

  // Creature sounds: volume and pan tell the player where it is.
  clicks(level, pan) {
    for (let i = 0; i < 5; i++) {
      setTimeout(() => this.burst('bandpass', 1500 + Math.random() * 600, 0.9 * level, 0.035, pan), i * 75);
    }
  }

  creatureStep(level, pan) {
    this.burst('lowpass', 260, 0.9 * level, 0.18, pan);
  }

  growl(level, pan) {
    this.tone(72, 0.35 * level, 1.3, 'sawtooth', 48, pan);
    this.tone(77, 0.25 * level, 1.3, 'square', 51, pan);
  }

  thud(level, pan) {
    this.burst('lowpass', 180, 1.2 * level, 0.3, pan);
  }

  scream() {
    this.tone(620, 0.3, 1.4, 'sawtooth', 140);
    this.tone(880, 0.2, 1.1, 'square', 220);
    this.burst('bandpass', 1800, 0.7, 1.2);
  }

  heartbeat(level) {
    this.tone(55, 0.5 * level, 0.14);
    setTimeout(() => this.tone(48, 0.35 * level, 0.14), 180);
  }

  tape() {
    this.click();
    this.burst('bandpass', 1400, 0.09, 9);
  }

  bell(pan = 0, level = 1) {
    for (const [ratio, gain] of [[0.5, 0.25], [1, 0.3], [1.19, 0.18], [1.5, 0.12], [2, 0.14], [2.74, 0.07]]) {
      this.tone(196 * ratio, gain * clamp(level, 0.08, 1), 7 / Math.sqrt(ratio), 'sine', 196 * ratio, pan);
    }
  }
}
