'use client';

const MUTE_STORAGE_KEY = 'examforge_muted';

class ArenaSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private mutedInitialized = false;

  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private brownNoiseActive = false;
  private brownNoiseVolume = 0.22;

  private ensureMutedLoaded(): void {
    if (this.mutedInitialized || typeof window === 'undefined') return;
    this.mutedInitialized = true;
    try {
      this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    this.ensureMutedLoaded();
    return this.muted;
  }

  public setMuted(nextMuted: boolean): boolean {
    this.muted = nextMuted;
    this.mutedInitialized = true;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(MUTE_STORAGE_KEY, String(nextMuted));
      } catch {
        // Ignore storage quota issues
      }
    }
    if (this.noiseGain && this.ctx) {
      const target = nextMuted ? 0 : this.brownNoiseVolume;
      this.noiseGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.isMuted());
  }

  public isBrownNoisePlaying(): boolean {
    return this.brownNoiseActive;
  }

  public setBrownNoiseVolume(volume: number): void {
    this.brownNoiseVolume = Math.max(0.02, Math.min(0.6, volume));
    if (this.noiseGain && this.ctx && this.brownNoiseActive && !this.isMuted()) {
      this.noiseGain.gain.setTargetAtTime(
        this.brownNoiseVolume,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public toggleBrownNoise(): boolean {
    if (this.brownNoiseActive) {
      this.stopBrownNoise();
      return false;
    }
    return this.startBrownNoise();
  }

  public startBrownNoise(): boolean {
    const ctx = this.getAudioContext();
    if (!ctx) return false;

    if (this.brownNoiseActive && this.noiseSource) {
      return true;
    }

    const durationSec = 4;
    const sampleCount = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Tạo Brown Noise mượt qua tích phân ngẫu nhiên có suy giảm rò rỉ
    let lastOut = 0;
    for (let i = 0; i < sampleCount; i += 1) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.2;
    }

    // Crossfade đầu/cuối 120ms để vòng lặp không bị tiếng click
    const fadeSamples = Math.floor(ctx.sampleRate * 0.12);
    for (let i = 0; i < fadeSamples; i += 1) {
      const t = i / fadeSamples;
      const tailIdx = sampleCount - fadeSamples + i;
      const blended = data[i] * t + data[tailIdx] * (1 - t);
      data[i] = blended;
      data[tailIdx] = blended;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 360;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    const targetGain = this.isMuted() ? 0 : this.brownNoiseVolume;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 0.35);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.noiseSource = source;
    this.noiseFilter = filter;
    this.noiseGain = gain;
    this.brownNoiseActive = true;
    return true;
  }

  public stopBrownNoise(): void {
    if (!this.brownNoiseActive) return;
    const ctx = this.ctx;
    const source = this.noiseSource;
    const gain = this.noiseGain;
    const filter = this.noiseFilter;

    this.brownNoiseActive = false;
    this.noiseSource = null;
    this.noiseGain = null;
    this.noiseFilter = null;

    if (ctx && gain && source) {
      try {
        gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
        window.setTimeout(() => {
          try {
            source.stop();
            source.disconnect();
            filter?.disconnect();
            gain.disconnect();
          } catch {
            // Already stopped
          }
        }, 220);
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    peakGain = 0.14,
    delaySec = 0
  ): void {
    if (this.isMuted()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const startTime = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        startTime + durationSec
      );
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }

  public playClick(): void {
    this.playTone(540, 420, 0.055, 'triangle', 0.07);
  }

  public playCorrect(combo = 1): void {
    // Ngũ cung leo thang theo Combo 1 → 6+: C5 → D5 → E5 → G5 → A5 → C6
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const root = scale[Math.min(Math.max(1, combo) - 1, scale.length - 1)];
    this.playTone(root, root, 0.11, 'sine', 0.13, 0);
    this.playTone(root * 1.5, root * 1.5, 0.16, 'triangle', 0.1, 0.06);
  }

  public playWrong(): void {
    this.playTone(220, 155, 0.18, 'triangle', 0.09, 0);
  }

  public playOnFire(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz, idx) => {
      this.playTone(hz, hz, 0.12, 'triangle', 0.13, idx * 0.055);
    });
  }

  public playNewRecord(): void {
    const notes = [523.25, 659.25, 783.99, 880.0, 1046.5];
    notes.forEach((hz, idx) => {
      this.playTone(
        hz,
        hz,
        idx === notes.length - 1 ? 0.28 : 0.12,
        'sine',
        0.14,
        idx * 0.07
      );
    });
  }

  public playPowerUp(): void {
    this.playTone(440, 880, 0.16, 'sine', 0.12, 0);
    this.playTone(660, 1320, 0.2, 'triangle', 0.1, 0.08);
  }

  public playBossHit(isCrit = false): void {
    this.playTone(isCrit ? 190 : 140, 52, 0.24, 'square', isCrit ? 0.16 : 0.11, 0);
    if (isCrit) {
      this.playTone(880, 1174.66, 0.16, 'triangle', 0.13, 0.06);
    }
  }

  public playPomodoroDone(): void {
    this.playTone(587.33, 587.33, 0.22, 'sine', 0.14, 0);
    this.playTone(739.99, 739.99, 0.22, 'sine', 0.14, 0.18);
    this.playTone(880, 880, 0.36, 'sine', 0.15, 0.36);
  }

  public playPetPat(): void {
    this.playTone(783.99, 783.99, 0.1, 'sine', 0.11, 0);
    this.playTone(1046.5, 1174.66, 0.14, 'triangle', 0.09, 0.07);
  }
}

export const soundEngine = new ArenaSoundEngine();

/**
 * Rung xúc giác nhẹ trên thiết bị hỗ trợ, an toàn tuyệt đối trên iOS Safari.
 */
export function triggerHaptic(pattern: number | number[] = 15): void {
  if (typeof navigator === 'undefined') return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Ignore devices without vibration support
  }
}
