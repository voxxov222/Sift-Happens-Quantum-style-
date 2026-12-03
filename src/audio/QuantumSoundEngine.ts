export interface AcousticStateParams {
  theta: number;
  phi: number;
  purity: number;
  freqMhz: number;
  resonanceZone: number;
  waveEnergy: number;
}

export interface AcousticMetrics {
  audibleHz: number;
  harmonicHz: number;
  compressionPeak: number;
}

export class QuantumSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private oscFundamental: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;

  private enabled = false;
  private volume = 0.25;
  private lastAudibleHz = 220;
  private lastHarmonicHz = 330;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.22, this.ctx.currentTime, 0.05);
    }
  }

  public async setEnabled(enable: boolean): Promise<void> {
    this.enabled = enable;
    if (!enable) {
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
      return;
    }

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.enabled = false;
        return;
      }
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 1200;
      this.filter.Q.value = 2.5;

      this.oscFundamental = this.ctx.createOscillator();
      this.oscFundamental.type = 'sine';
      this.oscFundamental.frequency.value = 220;

      this.oscHarmonic = this.ctx.createOscillator();
      this.oscHarmonic.type = 'triangle';
      this.oscHarmonic.frequency.value = 330;

      this.oscSub = this.ctx.createOscillator();
      this.oscSub.type = 'sine';
      this.oscSub.frequency.value = 110;

      const harmonicGain = this.ctx.createGain();
      harmonicGain.gain.value = 0.28;
      const subGain = this.ctx.createGain();
      subGain.gain.value = 0.35;

      this.oscFundamental.connect(this.filter);
      this.oscHarmonic.connect(harmonicGain);
      harmonicGain.connect(this.filter);
      this.oscSub.connect(subGain);
      subGain.connect(this.filter);

      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.oscFundamental.start();
      this.oscHarmonic.start();
      this.oscSub.start();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.22, this.ctx.currentTime, 0.06);
    }
  }

  public computeAcousticMetrics(elapsed: number, params: AcousticStateParams): AcousticMetrics {
    const clampedMhz = Math.max(0.1, Math.min(1200, params.freqMhz));
    const normLog = Math.log10(clampedMhz / 0.1) / Math.log10(1200 / 0.1);
    // Map MHz + Bloch elevation theta into a clean musical/acoustic pitch band (110Hz - 740Hz)
    const thetaShift = 0.5 + 0.5 * Math.cos(params.theta);
    const audibleHz = 110 * Math.pow(2, normLog * 2.1 + thetaShift * 0.65);
    const phiRatio = 1.25 + 0.5 * (0.5 + 0.5 * Math.sin(params.phi));
    const harmonicHz = audibleHz * phiRatio;

    // Acoustic cavitation compression peak (periodic sharp sonoluminescence pulse)
    const beatHz = 1.4 + normLog * 3.8 + params.resonanceZone * 1.2;
    const rawWave = 0.5 + 0.5 * Math.sin(elapsed * beatHz * Math.PI * 2);
    const compressionPeak = Math.pow(rawWave, 4);

    this.lastAudibleHz = audibleHz;
    this.lastHarmonicHz = harmonicHz;
    return { audibleHz, harmonicHz, compressionPeak };
  }

  public update(elapsed: number, params: AcousticStateParams): AcousticMetrics {
    const metrics = this.computeAcousticMetrics(elapsed, params);
    if (!this.enabled || !this.ctx || !this.oscFundamental || !this.oscHarmonic || !this.oscSub || !this.filter) {
      return metrics;
    }

    const now = this.ctx.currentTime;
    this.oscFundamental.frequency.setTargetAtTime(metrics.audibleHz, now, 0.06);
    this.oscHarmonic.frequency.setTargetAtTime(metrics.harmonicHz, now, 0.06);
    this.oscSub.frequency.setTargetAtTime(metrics.audibleHz * 0.5, now, 0.06);

    const cutoff = 420 + params.purity * 950 + params.waveEnergy * 550;
    this.filter.frequency.setTargetAtTime(Math.min(4800, cutoff), now, 0.08);
    this.filter.Q.setTargetAtTime(1.5 + params.resonanceZone * 7.5, now, 0.08);

    return metrics;
  }

  public playPulse(freqHz = this.lastHarmonicHz, durationSec = 0.24): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(120, Math.min(1800, freqHz)), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(90, freqHz * 0.72), now + durationSec);

    gain.gain.setValueAtTime(this.volume * 0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public dispose(): void {
    try {
      this.oscFundamental?.stop();
      this.oscHarmonic?.stop();
      this.oscSub?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore audio teardown errors
    }
    this.ctx = null;
    this.masterGain = null;
    this.filter = null;
    this.oscFundamental = null;
    this.oscHarmonic = null;
    this.oscSub = null;
  }
}
