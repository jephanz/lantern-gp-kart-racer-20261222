// Procedural WebAudio: engine hum, drift squeal, item chimes, hits and the
// podium fanfare. No audio files ship with the game; every sound is a few
// oscillators and a noise buffer shaped on the fly.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.driftOsc = null;
    this.driftGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 900;
    this.engineOsc.connect(engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();

    this.driftOsc = this.ctx.createOscillator();
    this.driftOsc.type = "sine";
    this.driftOsc.frequency.value = 1150;
    this.driftGain = this.ctx.createGain();
    this.driftGain.gain.value = 0;
    this.driftOsc.connect(this.driftGain).connect(this.master);
    this.driftOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  engine(speedRatio, drifting, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const target = racing ? 0.05 + speedRatio * 0.05 : 0;
    this.engineGain.gain.setTargetAtTime(target, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165, t, 0.06);
    this.driftGain.gain.setTargetAtTime(drifting && racing ? 0.035 : 0, t, 0.05);
    if (drifting) this.driftOsc.frequency.setTargetAtTime(1000 + speedRatio * 500, t, 0.05);
  }

  tone(freq, dur, type = "square", vol = 0.16, delay = 0, slideTo = null) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol = 0.2, delay = 0, freq = 800) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  countBeep(final) {
    this.tone(final ? 880 : 440, final ? 0.5 : 0.18, "square", 0.18);
  }

  pickup() {
    this.tone(660, 0.09, "square", 0.12);
    this.tone(990, 0.12, "square", 0.12, 0.07);
  }

  coin() {
    this.tone(1320, 0.07, "sine", 0.1);
    this.tone(1760, 0.1, "sine", 0.08, 0.05);
  }

  boost() {
    this.noise(0.45, 0.14, 0, 2400);
    this.tone(220, 0.45, "sawtooth", 0.08, 0, 720);
  }

  hit() {
    this.noise(0.3, 0.25, 0, 500);
    this.tone(160, 0.3, "square", 0.14, 0, 60);
  }

  explosion() {
    this.noise(0.6, 0.3, 0, 350);
    this.tone(90, 0.55, "sine", 0.25, 0, 40);
  }

  horn() {
    this.tone(392, 0.35, "square", 0.16);
    this.tone(523, 0.35, "square", 0.14, 0.02);
  }

  swap() {
    this.tone(880, 0.3, "sine", 0.14, 0, 220);
    this.tone(220, 0.3, "sine", 0.12, 0.05, 880);
  }

  fanfare() {
    const notes = [523, 659, 784, 1047, 784, 1047];
    notes.forEach((n, i) => this.tone(n, 0.32, "triangle", 0.2, i * 0.17));
    this.noise(0.8, 0.05, 0.2, 6000);
  }
}
