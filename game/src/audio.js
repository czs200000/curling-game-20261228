// Rink sounds, all synthesized: granite clack, sliding rumble, broom
// swish and a soft chime when an end is scored. No audio files.

export class RinkAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.stopSlide();
    return this.muted;
  }

  noiseBuffer(seconds) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  clack(power) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1900 + power * 900, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.07);
    gain.gain.setValueAtTime(0.05 + power * 0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  release() {
    if (this.muted || !this.ensure()) return;
    this.stopSlide();
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(2);
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    this.slideGain = this.ctx.createGain();
    this.slideGain.gain.value = 0.0;
    src.connect(filter).connect(this.slideGain).connect(this.ctx.destination);
    src.start();
    this.slideSource = src;
  }

  setSlideLevel(speed, sweeping) {
    if (!this.slideGain || this.muted) return;
    const level = Math.min(0.09, speed / 5200) + (sweeping ? 0.035 : 0);
    this.slideGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.08);
  }

  stopSlide() {
    if (this.slideSource) {
      try { this.slideSource.stop(); } catch (e) { /* already stopped */ }
      this.slideSource = null;
      this.slideGain = null;
    }
  }

  sweepSwish() {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.18);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400, t);
    filter.frequency.linearRampToValueAtTime(2400, t + 0.16);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(t);
  }

  scoreChime(points) {
    if (this.muted || !this.ensure()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const count = Math.min(notes.length, 1 + points);
    for (let i = 0; i < count; i++) {
      const t = this.ctx.currentTime + i * 0.13;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = notes[i];
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.6);
    }
  }
}
