// Procedural Web Audio API Earcandy + Real-Time AudioLDM FFT Analyzer
import transportClickUrl from "./transport-click.wav?inline";

const ZONE_FREQS = [
  110.0,  // 0: A2 (Plex abyss)
  146.83, // 1: D3
  164.81, // 2: E3
  196.0,  // 3: G3 (Warp)
  220.0,  // 4: A3
  246.94, // 5: B3
  293.66, // 6: D4 (Warp)
  329.63, // 7: E4
  392.0,  // 8: G4
  440.0,  // 9: A4 (Plex crown)
];

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.analyser = null;
    this.mediaSource = null;
    this.audioEl = null;
    // A 62 ms strike cut from the ward's own Zero-Gate Click & Archive Breath.
    this.transportClick = new Audio(transportClickUrl);
    this.transportClick.preload = "auto";
    this.transportClick.volume = 0.33;
    this.muted = false;
    this.isPlaying = false;
    this.freqData = new Uint8Array(128);
    this.timeData = new Uint8Array(256);
    this.lastHoverAt = 0;
    this.onPlayStateChange = null;
    this.listeners = new AbortController();
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.hum = this.ctx.createGain();
      this.hum.gain.value = this.muted ? 0 : .017;
      this.hum.connect(this.ctx.destination);
      for(const hz of [47,94.3,119.7]){
        const osc=this.ctx.createOscillator();
        osc.frequency.value=hz;osc.connect(this.hum);osc.start();
      }
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.fftSize);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  attachAudioElement(el) {
    if (!el || this.audioEl === el) return;
    this.audioEl = el;
    const update = () => {
      this.isPlaying = !el.paused && !el.ended;
      this.onPlayStateChange?.(this.isPlaying);
    };
    for (const event of ["play", "pause", "ended", "error"]) {
      el.addEventListener(event, update, { signal: this.listeners.signal });
    }
  }

  dispose() {
    this.listeners.abort();
    this.stopClip();
    this.transportClick.pause();
    this.mediaSource?.disconnect();
    if (this.ctx && this.ctx.state !== "closed") this.ctx.close().catch(() => {});
  }

  connectMediaGraph() {
    const ctx = this.ensureContext();
    if (!ctx || !this.audioEl || this.mediaSource) return;
    try {
      this.mediaSource = ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.analyser);
      this.analyser.connect(ctx.destination);
    } catch (_) {}
  }

  playTransportClick() {
    if (this.muted) return;
    this.transportClick.currentTime = 0;
    this.transportClick.play().catch(() => {});
  }

  async playClip(src) {
    this.ensureContext();
    this.connectMediaGraph();
    if (!this.audioEl) return;
    this.playTransportClick();
    if (this.audioEl.getAttribute("data-src") !== src) {
      this.audioEl.src = src;
      this.audioEl.setAttribute("data-src", src);
    }
    this.audioEl.currentTime = 0;
    this.audioEl.muted = this.muted;
    try {
      await this.audioEl.play();
    } catch (_) {}
  }

  stopClip() {
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
  }

  toggleClip(src) {
    if (this.isPlaying && this.audioEl?.getAttribute("data-src") === src) {
      this.playTransportClick();
      this.stopClip();
    } else {
      this.playClip(src);
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    this.transportClick.muted = this.muted;
    if(this.hum)this.hum.gain.setTargetAtTime(flag?0:.017,this.ctx.currentTime,.025);
    if (this.audioEl) this.audioEl.muted = this.muted;
  }

  // Soft crystalline watchmaker click on hover (throttled cleanly)
  playHover(zone = 1, force = false) {
    if (this.muted) return;
    const nowMs = performance.now();
    if (!force && nowMs - this.lastHoverAt < 75) return;
    this.lastHoverAt = nowMs;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    const base = ZONE_FREQS[zone % 10] * 2.0;
    osc.type = "sine";
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 0.96, t + 0.09);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1800, t);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.032, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  // Mechanical relay tick scaled by character AQ value (10..35)
  playKeyTick(aqVal = 18) {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const freq = 320 + aqVal * 18;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.035);

    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.024, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.045);
  }

  // Subtle dark air whoosh on camera flight
  playGlide() {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const dur = 0.28;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.5;

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    const t = ctx.currentTime;
    filter.type = "bandpass";
    filter.Q.setValueAtTime(2.6, t);
    filter.frequency.setValueAtTime(220, t);
    filter.frequency.exponentialRampToValueAtTime(640, t + 0.11);
    filter.frequency.exponentialRampToValueAtTime(160, t + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  // Deep obsidian sub-gong + fifth shimmer on summon / Easter egg
  playSummon(mode = "default") {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    const root = mode === "beast666" ? 55.0 : mode === "axsys" ? 73.42 : 65.41;
    const partials = mode === "beast666" ? [1, 1.498, 2.0, 2.996] : [1, 1.5, 2.02];

    partials.forEach((mult, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = idx === 0 ? "sine" : mode === "axsys" ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(root * mult, t);
      osc.frequency.exponentialRampToValueAtTime(root * mult * (mode === "axsys" ? 0.91 : 0.985), t + 1.15);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(mode === "beast666" ? 1400 : 900, t);
      filter.frequency.exponentialRampToValueAtTime(180, t + 1.2);

      const amp = (idx === 0 ? 0.095 : 0.032 / idx);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.3);
    });
  }

  // Live FFT bands for 60fps Three.js GLSL shader uniforms + React oscilloscope
  getAudioBands() {
    if (!this.analyser || !this.isPlaying) {
      return { bass: 0, mid: 0, high: 0, peak: 0, waveform: null };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    this.analyser.getByteTimeDomainData(this.timeData);

    let bass = 0, mid = 0, high = 0;
    for (let i = 0; i < 12; i++) bass += this.freqData[i];
    for (let i = 12; i < 48; i++) mid += this.freqData[i];
    for (let i = 48; i < 110; i++) high += this.freqData[i];

    bass /= 12 * 255;
    mid /= 36 * 255;
    high /= 62 * 255;
    const peak = Math.min(1, bass * 0.65 + mid * 0.45 + high * 0.25);
    return { bass, mid, high, peak, waveform: this.timeData };
  }
}
