/**
 * Zero-dependency Web Audio synthesizer for tactile stress-relief SFX.
 */
class SoundFX {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastFireAt = 0;

  setMuted(m: boolean) {
    this.muted = m;
  }

  isMuted() {
    return this.muted;
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Soft rubbery stretch grab sound. */
  playSquish() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /** Springy release boing/pop sound. */
  playBoing(stretch = 0.3) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const base = 240 + Math.min(stretch, 1) * 160;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.9, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.72, now + 0.22);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  /** Meaty comic punch thud + crisp slap. */
  playPunch() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Low bass thud
    const osc = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    g1.gain.setValueAtTime(0.32, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g1).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);

    // Crisp noise slap
    const len = Math.floor(ctx.sampleRate * 0.07);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.24, now);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    noise.connect(filter).connect(g2).connect(ctx.destination);
    noise.start(now);
  }

  /** Comic squeaky toy hammer bonk! */
  playHammerBonk() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Hollow bonk
    const bonk = ctx.createOscillator();
    const gb = ctx.createGain();
    bonk.type = 'sine';
    bonk.frequency.setValueAtTime(280, now);
    bonk.frequency.exponentialRampToValueAtTime(95, now + 0.13);
    gb.gain.setValueAtTime(0.28, now);
    gb.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    bonk.connect(gb).connect(ctx.destination);
    bonk.start(now);
    bonk.stop(now + 0.16);

    // Classic inflatable squeak chirp
    const squeak = ctx.createOscillator();
    const gs = ctx.createGain();
    squeak.type = 'triangle';
    squeak.frequency.setValueAtTime(920, now + 0.02);
    squeak.frequency.exponentialRampToValueAtTime(1680, now + 0.09);
    squeak.frequency.exponentialRampToValueAtTime(1150, now + 0.16);
    gs.gain.setValueAtTime(0.14, now + 0.02);
    gs.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    squeak.connect(gs).connect(ctx.destination);
    squeak.start(now + 0.02);
    squeak.stop(now + 0.18);
  }

  /** Juicy tomato splat sound! */
  playTomatoSplat() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    const len = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / (len * 0.28));
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(240, now + 0.14);
    lp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(lp).connect(g).connect(ctx.destination);
    noise.start(now);

    const wet = ctx.createOscillator();
    const gw = ctx.createGain();
    wet.type = 'sine';
    wet.frequency.setValueAtTime(340, now);
    wet.frequency.exponentialRampToValueAtTime(110, now + 0.1);
    gw.gain.setValueAtTime(0.18, now);
    gw.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    wet.connect(gw).connect(ctx.destination);
    wet.start(now);
    wet.stop(now + 0.12);
  }

  /** Crackling flamethrower pulse (rate-limited). */
  playFireTick() {
    const nowMs = performance.now();
    if (nowMs - this.lastFireAt < 95) return;
    this.lastFireAt = nowMs;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.11);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420 + Math.random() * 300;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    noise.connect(bp).connect(g).connect(ctx.destination);
    noise.start(now);
  }

  /** Sparkling cooling / heal chime. */
  playHeal() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.055;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.25);
    });
  }

  /** Startled wake-up chirp. */
  playWake() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(320, now);
    o.frequency.exponentialRampToValueAtTime(760, now + 0.11);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    o.connect(g).connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.16);
  }

  /** Crisp tactical tool-equip pop! */
  playEquip() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [390, 585].forEach((freq, i) => {
      const t = now + i * 0.045;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.12, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.1);
    });
  }

  /** Subtle mechanical detent tick for radial compass hover/click. */
  playTick() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(680, now);
    o.frequency.exponentialRampToValueAtTime(420, now + 0.025);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    o.connect(g).connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.032);
  }

  /** Crisp folk-drum rhythm pop ("咚哒!") for Huagudeng Dodge Step! */
  playDodgeWhoosh() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp woodblock/drum beat 1
    const o1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(220, now);
    o1.frequency.exponentialRampToValueAtTime(110, now + 0.055);
    g1.gain.setValueAtTime(0.18, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    o1.connect(g1).connect(ctx.destination);
    o1.start(now);
    o1.stop(now + 0.065);

    // Snappy rim-click brake beat 2
    const o2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(760, now + 0.045);
    o2.frequency.exponentialRampToValueAtTime(480, now + 0.085);
    g2.gain.setValueAtTime(0.11, now + 0.045);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    o2.connect(g2).connect(ctx.destination);
    o2.start(now + 0.045);
    o2.stop(now + 0.095);
  }

  /** Joyful Pomodoro alarm ring! */
  playAlarmRing() {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1174.66, 880, 1174.66, 1318.5].forEach((freq, i) => {
      const t = now + i * 0.11;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.19);
    });
  }
}

export const sfx = new SoundFX();
