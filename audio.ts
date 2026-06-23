/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Custom Synthesizer using high-quality browser Web Audio API
class ChessSynth {
  private ctx: AudioContext | null = null;
  private soundEnabled: boolean = true;
  private volume: number = 0.8; // Custom volume, default 0.8
  private soundStyle: 'viking' | 'synth' | 'heavy_metal' = 'viking'; // Customizable sound style!

  constructor() {
    // Audio Context is initialized lazily upon first interaction to satisfy browser policies
  }

  toggleSound(enabled: boolean) {
    this.soundEnabled = enabled;
  }

  isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  setVolume(vol: number) {
    this.volume = vol;
  }

  getVolume(): number {
    return this.volume;
  }

  setSoundStyle(style: 'viking' | 'synth' | 'heavy_metal') {
    this.soundStyle = style;
  }

  getSoundStyle(): 'viking' | 'synth' | 'heavy_metal' {
    return this.soundStyle;
  }

  private initCtx() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  unlock() {
    try {
      const ctx = this.initCtx();
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
    } catch (e) {
      console.warn("Could not unlock AudioContext:", e);
    }
  }

  private getDestination(ctx: AudioContext): AudioNode {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(this.volume, ctx.currentTime);
    masterGain.connect(ctx.destination);
    return masterGain;
  }

  playSwordSlash() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Noise source for the swish
      const bufferSize = ctx.sampleRate * 0.15; // 150ms swish
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noiseNode = ctx.createBufferSource();
      noiseNode.buffer = buffer;

      // Filter to shape raw noise into metal slash
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      if (this.soundStyle === 'synth') {
        filter.frequency.setValueAtTime(2000, now);
        filter.frequency.exponentialRampToValueAtTime(6000, now + 0.1);
      } else if (this.soundStyle === 'heavy_metal') {
        filter.frequency.setValueAtTime(800, now);
        filter.frequency.exponentialRampToValueAtTime(2500, now + 0.08);
      } else {
        filter.frequency.setValueAtTime(1000, now);
        filter.frequency.exponentialRampToValueAtTime(4000, now + 0.08);
      }
      filter.frequency.linearRampToValueAtTime(500, now + 0.15);
      filter.Q.setValueAtTime(1.5, now);

      // Gain setup
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.85, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      noiseNode.connect(filter);
      filter.connect(gain);
      gain.connect(this.getDestination(ctx));

      // Pitch sweep for ringing blade
      const osc = ctx.createOscillator();
      if (this.soundStyle === 'synth') {
        osc.type = 'sine';
      } else if (this.soundStyle === 'heavy_metal') {
        osc.type = 'sawtooth';
      } else {
        osc.type = 'triangle';
      }
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(1500, now + 0.04);
      osc.frequency.linearRampToValueAtTime(300, now + 0.15);

      const oscGain = ctx.createGain();
      oscGain.gain.setValueAtTime(0.001, now);
      oscGain.gain.linearRampToValueAtTime(0.55, now + 0.03);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      osc.connect(oscGain);
      oscGain.connect(this.getDestination(ctx));

      noiseNode.start(now);
      osc.start(now);
      noiseNode.stop(now + 0.15);
      osc.stop(now + 0.15);
    } catch (e) {
      console.warn("Audio Context play blocked or failed", e);
    }
  }

  playArrowShot() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Sound of a releasing bow string and flying arrow
      const osc = ctx.createOscillator();
      if (this.soundStyle === 'synth') {
        osc.type = 'sine';
      } else if (this.soundStyle === 'heavy_metal') {
        osc.type = 'sawtooth';
      } else {
        osc.type = 'sawtooth';
      }
      osc.frequency.setValueAtTime(100, now);
      osc.frequency.exponentialRampToValueAtTime(1200, now + 0.05);
      osc.frequency.linearRampToValueAtTime(800, now + 0.25);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2000, now);
      filter.frequency.exponentialRampToValueAtTime(1000, now + 0.25);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.65, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.getDestination(ctx));

      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {
      console.warn(e);
    }
  }

  playHammerSlam() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Deep earth thud
      const osc = ctx.createOscillator();
      osc.type = this.soundStyle === 'heavy_metal' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.linearRampToValueAtTime(45, now + 0.35);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.95, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      // Distortion/noise burst for the hammer hit crackle
      const bufferSize = ctx.sampleRate * 0.1;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.4;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(300, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.85, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      osc.connect(gain);
      gain.connect(this.getDestination(ctx));

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.getDestination(ctx));

      osc.start(now);
      noise.start(now);
      osc.stop(now + 0.4);
      noise.stop(now + 0.4);
    } catch (e) {
      console.warn(e);
    }
  }

  playSpearThrow() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Air rush whoosh
      const osc = ctx.createOscillator();
      osc.type = this.soundStyle === 'synth' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(500, now + 0.12);
      osc.frequency.linearRampToValueAtTime(200, now + 0.25);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.75, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(this.getDestination(ctx));

      osc.start(now);
      osc.stop(now + 0.25);
    } catch (e) {
      console.warn(e);
    }
  }

  playTeleport() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Sci-fi magical chime sweep
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(1400, now + 0.2);

      const osc2 = ctx.createOscillator();
      osc2.type = this.soundStyle === 'heavy_metal' ? 'sawtooth' : 'triangle';
      osc2.frequency.setValueAtTime(450, now);
      osc2.frequency.exponentialRampToValueAtTime(1800, now + 0.2);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.48, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.getDestination(ctx));

      osc.start(now);
      osc2.start(now);
      osc.stop(now + 0.22);
      osc2.stop(now + 0.22);
    } catch (e) {
      console.warn(e);
    }
  }

  playSkaldMelody() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Quick pleasant harp arpeggio (C4 -> E4 -> G4 -> C5)
      const notes = [261.63, 329.63, 392.00, 523.25];
      const duration = 0.082; // 82ms per note

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = this.soundStyle === 'heavy_metal' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * duration);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + idx * duration);
        gain.gain.linearRampToValueAtTime(0.45, now + idx * duration + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * duration + 0.15);

        osc.connect(gain);
        gain.connect(this.getDestination(ctx));

        osc.start(now + idx * duration);
        osc.stop(now + idx * duration + 0.16);
      });
    } catch (e) {
      console.warn(e);
    }
  }

  playWalkStep() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Heavy footstep thump
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.linearRampToValueAtTime(20, now + 0.08);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(this.getDestination(ctx));

      osc.start(now);
      osc.stop(now + 0.09);
    } catch (e) {
      console.warn(e);
    }
  }

  playSelect() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Quiet wooden click
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(400, now);
      osc.frequency.linearRampToValueAtTime(100, now + 0.03);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      osc.connect(gain);
      gain.connect(this.getDestination(ctx));

      osc.start(now);
      osc.stop(now + 0.03);
    } catch (e) {
      console.warn(e);
    }
  }

  playPlace() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Solid stone/wood chess piece drop
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.linearRampToValueAtTime(60, now + 0.1);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(500, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.50, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.getDestination(ctx));

      osc.start(now);
      osc.stop(now + 0.1);
    } catch (e) {
      console.warn(e);
    }
  }

  playWin() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Triumphant RPG style fan fare
      const chords = [
        [261.63, 329.63, 392.00], // C major
        [311.13, 392.00, 466.16], // Eb major
        [349.23, 440.00, 523.25], // F major
        [523.25, 659.25, 783.99]  // High C major
      ];

      chords.forEach((frequencies, chordIdx) => {
        frequencies.forEach((freq) => {
          const osc = ctx.createOscillator();
          osc.type = this.soundStyle === 'heavy_metal' ? 'sawtooth' : 'sine';
          osc.frequency.setValueAtTime(freq, now + chordIdx * 0.22);

          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0.001, now + chordIdx * 0.22);
          gain.gain.linearRampToValueAtTime(0.38, now + chordIdx * 0.22 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, now + chordIdx * 0.22 + 0.35);

          osc.connect(gain);
          gain.connect(this.getDestination(ctx));

          osc.start(now + chordIdx * 0.22);
          osc.stop(now + chordIdx * 0.22 + 0.38);
        });
      });
    } catch (e) {
      console.warn(e);
    }
  }

  playLose() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Sad descending horn
      const notes = [311.13, 293.66, 277.18, 220.00];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + idx * 0.25);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(600, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + idx * 0.25);
        gain.gain.linearRampToValueAtTime(0.36, now + idx * 0.25 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.25 + 0.3);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.getDestination(ctx));

        osc.start(now + idx * 0.25);
        osc.stop(now + idx * 0.25 + 0.32);
      });
    } catch (e) {
      console.warn(e);
    }
  }

  playScream() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Vocal scream sound: rapid high pitch descent with gritty filter modulation
      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(950, now);
      osc1.frequency.exponentialRampToValueAtTime(120, now + 0.65);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1300, now);
      filter.frequency.exponentialRampToValueAtTime(350, now + 0.65);
      filter.Q.setValueAtTime(3.0, now);

      // CRITICAL: make the death scream AUDIBLY and SATISFYINGLY LOUDER based on user's request
      const gain1 = ctx.createGain();
      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.linearRampToValueAtTime(2.2, now + 0.08); // Multiplied loudness!
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

      // Distorted noise burst for raw throat screech
      const bufferSize = ctx.sampleRate * 0.65;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.5; // Louder noise buffer!
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(1200, now);
      noiseFilter.frequency.linearRampToValueAtTime(450, now + 0.65);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.85, now); // Supercharged noise gain!
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

      osc1.connect(filter);
      filter.connect(gain1);
      gain1.connect(this.getDestination(ctx));

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.getDestination(ctx));

      osc1.start(now);
      noise.start(now);
      osc1.stop(now + 0.65);
      noise.stop(now + 0.65);
    } catch (e) {
      console.warn("Scream audio play blocked", e);
    }
  }

  playCastlingSound() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Royal celestial chime fanfare
      const frequencies = [392.00, 523.25, 659.25, 783.99]; // G5 -> C6 -> E6 -> G6 high resonant notes
      frequencies.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now + idx * 0.08);
        gain.gain.linearRampToValueAtTime(0.50, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.22);

        osc.connect(gain);
        gain.connect(this.getDestination(ctx));

        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.24);
      });

      // Supportive portal deep swoop
      const swoosh = ctx.createOscillator();
      swoosh.type = 'triangle';
      swoosh.frequency.setValueAtTime(140, now);
      swoosh.frequency.exponentialRampToValueAtTime(70, now + 0.4);

      const swooshGain = ctx.createGain();
      swooshGain.gain.setValueAtTime(0.70, now);
      swooshGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      swoosh.connect(swooshGain);
      swooshGain.connect(this.getDestination(ctx));

      swoosh.start(now);
      swoosh.stop(now + 0.4);
    } catch (e) {
      console.warn("Castling audio play blocked", e);
    }
  }

  playShieldBearer() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;

      // Deep, loud, wooden/iron resonant shield crash
      const osc = ctx.createOscillator();
      osc.type = this.soundStyle === 'heavy_metal' ? 'sawtooth' : 'sawtooth';
      osc.frequency.setValueAtTime(200, now);
      osc.frequency.linearRampToValueAtTime(65, now + 0.16);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.95, now); // Audibly louder!
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      // High clang sound
      const clang = ctx.createOscillator();
      clang.type = 'triangle';
      clang.frequency.setValueAtTime(600, now);
      clang.frequency.linearRampToValueAtTime(350, now + 0.15);

      const clangGain = ctx.createGain();
      clangGain.gain.setValueAtTime(0.60, now); // Enhanced loudness
      clangGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.getDestination(ctx));

      clang.connect(clangGain);
      clangGain.connect(this.getDestination(ctx));

      osc.start(now);
      osc.stop(now + 0.22);
      clang.start(now);
      clang.stop(now + 0.22);
    } catch (e) {
      console.warn("Shield bearer audio play blocked", e);
    }
  }

  // --- EXTRA STYLISH CUSTOMIZABLE SOUND EFFECTS ---
  playDrums() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;
      const beats = [0, 0.15, 0.3, 0.45];
      beats.forEach((time) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(80, now + time);
        osc.frequency.exponentialRampToValueAtTime(25, now + time + 0.12);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.90, now + time);
        gain.gain.exponentialRampToValueAtTime(0.001, now + time + 0.12);
        osc.connect(gain);
        gain.connect(this.getDestination(ctx));
        osc.start(now + time);
        osc.stop(now + time + 0.13);
      });
    } catch (e) {
      console.warn(e);
    }
  }

  playLightning() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(55, now);
      osc.frequency.linearRampToValueAtTime(280, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(15, now + 0.3);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.95, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.getDestination(ctx));

      osc.start(now);
      osc.stop(now + 0.35);
    } catch (e) {
      console.warn(e);
    }
  }

  playSynthChime() {
    if (!this.soundEnabled) return;
    try {
      const ctx = this.initCtx();
      const now = ctx.currentTime;
      const env = [440, 554.37, 659.25, 880];
      env.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + i * 0.06);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.35, now + i * 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.15);
        osc.connect(gain);
        gain.connect(this.getDestination(ctx));
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.16);
      });
    } catch (e) {
      console.warn(e);
    }
  }
}

export const sysAudio = new ChessSynth();
