import type { AudioPrefs, SoundscapeId } from '../types/domain';

export const SOUNDSCAPE_OPTIONS: { id: SoundscapeId; label: string; detail: string }[] = [
  { id: 'silence', label: 'Silence', detail: 'Voice & chimes only' },
  { id: 'warm_linen', label: 'Warm Linen Drone', detail: 'Soft resonant fifth pad' },
  { id: 'soft_rain', label: 'Soft Window Rain', detail: 'Filtered gentle rain wash' },
  { id: 'singing_bowl', label: 'Singing Bowl', detail: 'Airy harmonic overtones' },
  { id: 'evening_wind', label: 'Evening Breeze', detail: 'Slow low-pass wind swell' },
];

/**
 * 100% offline audio engine combining Web Speech API narration,
 * procedural Web Audio API ambient soundscapes, and stereo-panned
 * left/right spatial chimes for eyes-free supine coaching.
 */
export class StillformAudioEngine {
  private ctx: AudioContext | null = null;
  private musicGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSoundscape: SoundscapeId = 'silence';
  private bowlTimer: number | null = null;
  private prefs: AudioPrefs = {
    voiceEnabled: true,
    voiceVolume: 0.9,
    voiceRate: 0.92,
    voiceName: '',
    musicEnabled: true,
    musicVolume: 0.35,
    soundscape: 'warm_linen',
    spatialChimes: true,
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0;
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public setPrefs(next: AudioPrefs, isPlaying = false): void {
    const soundChanged = next.soundscape !== this.prefs.soundscape;
    this.prefs = { ...next };

    if (this.musicGain && this.ctx) {
      const target = isPlaying && next.musicEnabled && next.soundscape !== 'silence' ? next.musicVolume * 0.28 : 0;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }

    if (isPlaying && next.musicEnabled) {
      if (soundChanged || this.activeSoundscape !== next.soundscape) {
        this.startAmbient(next.soundscape);
      }
    } else if (!next.musicEnabled) {
      this.stopAmbient();
    }

    if (!next.voiceEnabled) {
      this.stopSpeech();
    }
  }

  public startAmbient(id: SoundscapeId = this.prefs.soundscape): void {
    this.stopAmbient();
    if (!this.prefs.musicEnabled || id === 'silence') {
      this.activeSoundscape = 'silence';
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain) return;
    this.activeSoundscape = id;

    const now = ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
    this.musicGain.gain.setTargetAtTime(this.prefs.musicVolume * 0.28, now, 0.6);

    if (id === 'warm_linen' || id === 'singing_bowl') {
      const freqs = id === 'warm_linen' ? [146.83, 220.0, 293.66, 329.63] : [174.61, 261.63, 392.0];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = id === 'warm_linen' ? 520 : 680;
      filter.connect(this.musicGain);
      this.activeNodes.push(filter);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = idx === 0 ? 0.35 : 0.14;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.08 + idx * 0.03;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.04;
        lfo.connect(lfoGain).connect(g.gain);
        osc.connect(g).connect(filter);
        osc.start();
        lfo.start();
        this.activeNodes.push(osc, g, lfo, lfoGain);
      });

      if (id === 'singing_bowl' && typeof window !== 'undefined') {
        this.bowlTimer = window.setInterval(() => {
          this.playBowlPing();
        }, 7500);
      }
    } else if (id === 'soft_rain' || id === 'evening_wind') {
      const bufferSize = ctx.sampleRate * 3;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.025 * white) / 1.025;
        lastOut = data[i];
        data[i] *= 2.8;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = id === 'soft_rain' ? 'bandpass' : 'lowpass';
      filter.frequency.value = id === 'soft_rain' ? 920 : 340;
      filter.Q.value = id === 'soft_rain' ? 0.55 : 0.9;

      if (id === 'evening_wind') {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.11;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 140;
        lfo.connect(lfoGain).connect(filter.frequency);
        lfo.start();
        this.activeNodes.push(lfo, lfoGain);
      }

      const g = ctx.createGain();
      g.gain.value = id === 'soft_rain' ? 0.65 : 0.85;
      noise.connect(filter).connect(g).connect(this.musicGain);
      noise.start();
      this.activeNodes.push(noise, filter, g);
    }
  }

  private playBowlPing(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || !this.prefs.musicEnabled) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 523.25;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 4.8);
    osc.connect(g).connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 4.9);
  }

  public stopAmbient(): void {
    if (this.bowlTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.bowlTimer);
      this.bowlTimer = null;
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    }
    const nodes = this.activeNodes;
    this.activeNodes = [];
    this.activeSoundscape = 'silence';
    setTimeout(() => {
      for (const n of nodes) {
        try {
          if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
            (n as OscillatorNode).stop();
          }
          n.disconnect();
        } catch {
          // Ignore already stopped
        }
      }
    }, 220);
  }

  public playSpatialChime(side: 'left' | 'right' | 'center' = 'center', kind: 'start' | 'rest' | 'complete' = 'start'): void {
    if (!this.prefs.spatialChimes) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs =
      kind === 'complete'
        ? [392.0, 493.88, 587.33]
        : kind === 'rest'
          ? [329.63]
          : side === 'left'
            ? [392.0, 523.25]
            : side === 'right'
              ? [440.0, 587.33]
              : [432.0, 544.0];

    const panValue = side === 'left' ? -0.68 : side === 'right' ? 0.68 : 0;

    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      const start = now + i * 0.14;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.11 * Math.max(0.25, this.prefs.voiceVolume), start + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 1.25);

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.value = panValue;
        osc.connect(g).connect(panner).connect(ctx.destination);
      } else {
        osc.connect(g).connect(ctx.destination);
      }
      osc.start(start);
      osc.stop(start + 1.3);
    });
  }

  public listVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    try {
      return window.speechSynthesis.getVoices();
    } catch {
      return [];
    }
  }

  public speak(text: string): void {
    if (!this.prefs.voiceEnabled || !text.trim()) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.volume = Math.max(0, Math.min(1, this.prefs.voiceVolume));
      utter.rate = Math.max(0.7, Math.min(1.25, this.prefs.voiceRate));
      utter.pitch = 0.98;
      const voices = this.listVoices();
      const chosen =
        voices.find((v) => v.name === this.prefs.voiceName) ??
        voices.find((v) => /^en/i.test(v.lang) && /natural|samantha|karen|serena|aria|google us english/i.test(v.name)) ??
        voices.find((v) => /^en/i.test(v.lang));
      if (chosen) utter.voice = chosen;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore synthesis errors in restricted environments
    }
  }

  public stopSpeech(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }

  public stopAll(): void {
    this.stopSpeech();
    this.stopAmbient();
  }
}

export const audioEngine = new StillformAudioEngine();
