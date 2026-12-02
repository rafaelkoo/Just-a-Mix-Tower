class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastShoot = 0;
  private lastHit = 0;
  private lastKill = 0;

  setMuted(m: boolean): void {
    this.muted = m;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(freqStart: number, freqEnd: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  playShoot(kind: 'arc' | 'arrow' | 'fireball' | 'shadow'): void {
    const now = performance.now();
    if (now - this.lastShoot < 55) return;
    this.lastShoot = now;
    if (kind === 'arc') this.tone(320, 140, 0.08, 'sawtooth', 0.04);
    else if (kind === 'arrow') this.tone(760, 420, 0.055, 'triangle', 0.035);
    else if (kind === 'fireball') this.tone(240, 110, 0.1, 'sine', 0.05);
    else this.tone(420, 210, 0.075, 'triangle', 0.04);
  }

  playHit(crit: boolean): void {
    const now = performance.now();
    if (now - this.lastHit < 45) return;
    this.lastHit = now;
    if (crit) this.tone(920, 1280, 0.07, 'triangle', 0.055);
    else this.tone(260, 170, 0.04, 'sine', 0.03);
  }

  playKill(): void {
    const now = performance.now();
    if (now - this.lastKill < 60) return;
    this.lastKill = now;
    this.tone(580, 960, 0.08, 'sine', 0.045);
  }

  playSignature(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    [523.25, 659.25, 783.99].forEach((f, idx) => {
      setTimeout(() => this.tone(f, f * 1.04, 0.12, 'triangle', 0.06), idx * 55);
    });
  }

  playWaveClear(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    [440, 554.37, 659.25].forEach((f, idx) => {
      setTimeout(() => this.tone(f, f, 0.11, 'sine', 0.045), idx * 65);
    });
  }

  playCrash(): void {
    this.tone(150, 38, 0.35, 'sawtooth', 0.1);
  }

  playClick(): void {
    this.tone(520, 680, 0.035, 'sine', 0.04);
  }
}

export const sfx = new SoundEngine();
