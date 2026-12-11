// 100% Procedural Web Audio API Maritime Sound Engine + Speech Synthesis / Voice Commands

class MaritimeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private seaNoiseGain: GainNode | null = null;
  private muted = false;
  private initialized = false;

  init() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      // Diesel engine low-frequency rumble
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.04;
      const engineFilter = this.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 140;

      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 38;

      this.engineSubOsc = this.ctx.createOscillator();
      this.engineSubOsc.type = 'triangle';
      this.engineSubOsc.frequency.value = 19;

      this.engineOsc.connect(engineFilter);
      this.engineSubOsc.connect(engineFilter);
      engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);

      this.engineOsc.start();
      this.engineSubOsc.start();

      // Filtered white noise for ocean wash & wind
      const bufferSize = this.ctx.sampleRate * 2;
      const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      const whiteNoise = this.ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      const seaFilter = this.ctx.createBiquadFilter();
      seaFilter.type = 'bandpass';
      seaFilter.frequency.value = 320;
      seaFilter.Q.value = 0.7;

      this.seaNoiseGain = this.ctx.createGain();
      this.seaNoiseGain.gain.value = 0.03;

      whiteNoise.connect(seaFilter);
      seaFilter.connect(this.seaNoiseGain);
      this.seaNoiseGain.connect(this.masterGain);
      whiteNoise.start();

      this.initialized = true;
    } catch {
      // AudioContext unavailable in restricted headless environments
    }
  }

  setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.45, this.ctx.currentTime, 0.08);
    }
  }

  isMuted() {
    return this.muted;
  }

  updateContinuous(rpm: number, maxRpm: number, windKnots: number, speedKnots: number) {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineGain || !this.seaNoiseGain) {
      return;
    }
    const rpmNorm = Math.min(1, Math.abs(rpm) / Math.max(1, maxRpm));
    const now = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(30 + rpmNorm * 42, now, 0.15);
    this.engineSubOsc.frequency.setTargetAtTime(15 + rpmNorm * 21, now, 0.15);
    this.engineGain.gain.setTargetAtTime(0.02 + rpmNorm * 0.12, now, 0.15);

    const seaLevel = Math.min(0.18, 0.015 + (windKnots / 45) * 0.08 + (Math.abs(speedKnots) / 20) * 0.06);
    this.seaNoiseGain.gain.setTargetAtTime(seaLevel, now, 0.2);
  }

  playTelegraphBell() {
    this.init();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc2.frequency.setValueAtTime(2360, now);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.6);
    osc2.stop(now + 0.6);
  }

  playButtonClick() {
    this.init();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  playShipWhistle(pattern: 'prolonged' | 'five_short' | 'one_short') {
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const blast = (offset: number, duration: number) => {
      if (!this.ctx || !this.masterGain) return;
      const start = this.ctx.currentTime + offset;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      osc1.frequency.setValueAtTime(112, start);
      osc2.frequency.setValueAtTime(140, start);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 460;

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.28, start + 0.08);
      gain.gain.setValueAtTime(0.26, start + duration - 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + duration + 0.05);
      osc2.stop(start + duration + 0.05);
    };

    if (pattern === 'prolonged') {
      blast(0, 2.2);
    } else if (pattern === 'one_short') {
      blast(0, 0.7);
    } else {
      for (let i = 0; i < 5; i++) {
        blast(i * 0.48, 0.28);
      }
    }
  }

  playAlarmChime() {
    this.init();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const start = now + i * 0.24;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(880, start);
      gain.gain.setValueAtTime(0.11, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.2);
    }
  }

  playCollisionAlarm(severity: 'warning' | 'imminent') {
    this.init();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const pulses = severity === 'imminent' ? 4 : 2;
    const step = severity === 'imminent' ? 0.2 : 0.28;

    for (let i = 0; i < pulses; i++) {
      const start = now + i * step;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = severity === 'imminent' ? 'sawtooth' : 'square';
      const freq = severity === 'imminent' ? (i % 2 === 0 ? 1040 : 780) : i % 2 === 0 ? 880 : 660;
      osc.frequency.setValueAtTime(freq, start);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2200;

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(severity === 'imminent' ? 0.19 : 0.11, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + step * 0.8);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + step * 0.85);
    }
  }

  speakCrew(text: string) {
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.02;
      utter.pitch = 0.94;
      utter.volume = 0.75;
      window.speechSynthesis.speak(utter);
    } catch {
      // SpeechSynthesis unsupported
    }
  }
}

export const maritimeAudio = new MaritimeAudioEngine();
