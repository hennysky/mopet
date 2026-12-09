/**
 * 2D Canvas overlay for juicy stress-relief weapon VFX:
 * - Punch impact fist + comic shockwave + flying stars
 * - Beer bottle smash + green glass shards with gravity
 * - Flamethrower firestream + rising smoke puffs
 * - Ice pack cooling snowflakes & heal sparkles
 */

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rot: number;
  vrot: number;
  kind: 'star' | 'shard' | 'flame' | 'smoke' | 'sparkle' | 'ring' | 'text' | 'emoji';
  color: string;
  text?: string;
  gravity: number;
};

type SplatDecal = {
  x: number;
  y: number;
  r: number;
  life: number;
  maxLife: number;
  drips: { dx: number; len: number; speed: number; w: number }[];
  blobs: { dx: number; dy: number; r: number }[];
};

export class VfxEngine {
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private splats: SplatDecal[] = [];
  private raf = 0;
  private last = 0;
  private w = 1;
  private h = 1;
  private dpr = 1;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2d context unavailable');
    this.ctx = ctx;
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  start() {
    if (this.raf) return;
    const tick = (t: number) => {
      this.raf = requestAnimationFrame(tick);
      const dt = Math.min((t - (this.last || t)) / 1000, 1 / 24);
      this.last = t;
      this.step(dt);
      this.draw();
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  spawnPunch(x: number, y: number) {
    // Expanding shockwave ring
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.28,
      size: 16,
      rot: 0,
      vrot: 0,
      kind: 'ring',
      color: '#fb923c',
      gravity: 0,
    });

    // Comic fist flash
    this.particles.push({
      x: x + 12,
      y: y + 8,
      vx: -35,
      vy: -20,
      life: 0,
      maxLife: 0.22,
      size: 46,
      rot: -0.35,
      vrot: 1.5,
      kind: 'emoji',
      color: '#fff',
      text: '🥊',
      gravity: 0,
    });

    // Comic hit label
    const words = ['POW!', '砰!', '暴击!', 'KO!'];
    this.particles.push({
      x: x + (Math.random() - 0.5) * 30,
      y: y - 24,
      vx: (Math.random() - 0.5) * 40,
      vy: -90,
      life: 0,
      maxLife: 0.65,
      size: 20,
      rot: (Math.random() - 0.5) * 0.3,
      vrot: 0,
      kind: 'text',
      color: '#fde047',
      text: words[Math.floor(Math.random() * words.length)],
      gravity: 40,
    });

    // Stars flying out
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + (Math.random() - 0.5) * 0.35;
      const spd = 120 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.25,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        kind: 'star',
        color: i % 2 === 0 ? '#facc15' : '#fb923c',
        gravity: 340,
      });
    }
  }

  spawnHammerBonk(x: number, y: number) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.34,
      size: 24,
      rot: 0,
      vrot: 0,
      kind: 'ring',
      color: '#facc15',
      gravity: 0,
    });

    // Giant swinging cartoon hammer
    this.particles.push({
      x: x + 22,
      y: y - 26,
      vx: -38,
      vy: 42,
      life: 0,
      maxLife: 0.28,
      size: 56,
      rot: -1.1,
      vrot: 7.5,
      kind: 'emoji',
      color: '#fff',
      text: '🔨',
      gravity: 0,
    });

    this.particles.push({
      x,
      y: y - 34,
      vx: 0,
      vy: -78,
      life: 0,
      maxLife: 0.78,
      size: 22,
      rot: -0.08,
      vrot: 0,
      kind: 'text',
      color: '#fde047',
      text: 'BONK! 咚叽!',
      gravity: 25,
    });

    // Dizzy stars bursting out in a crown ring
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14;
      const spd = 95 + Math.random() * 145;
      this.particles.push({
        x,
        y: y - 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.55 - 70,
        life: 0,
        maxLife: 0.6 + Math.random() * 0.3,
        size: 7 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 16,
        kind: 'star',
        color: i % 2 === 0 ? '#facc15' : '#fbbf24',
        gravity: 240,
      });
    }
  }

  spawnTomatoSplat(x: number, y: number) {
    // Persistent dripping tomato sauce decal!
    const blobs = Array.from({ length: 7 }, (_, i) => {
      const a = (Math.PI * 2 * i) / 7 + (Math.random() - 0.5) * 0.5;
      const d = 10 + Math.random() * 18;
      return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: 6 + Math.random() * 10 };
    });
    const drips = Array.from({ length: 4 }, () => ({
      dx: (Math.random() - 0.5) * 28,
      len: 8,
      speed: 18 + Math.random() * 18,
      w: 3 + Math.random() * 3.5,
    }));
    this.splats.push({ x, y, r: 22 + Math.random() * 6, life: 0, maxLife: 3.4, drips, blobs });
    if (this.splats.length > 5) this.splats.shift();

    this.particles.push({
      x,
      y: y - 16,
      vx: 0,
      vy: -60,
      life: 0,
      maxLife: 0.65,
      size: 20,
      rot: (Math.random() - 0.5) * 0.2,
      vrot: 0,
      kind: 'text',
      color: '#fca5a5',
      text: '噗叽!!',
      gravity: 20,
    });

    // Flying tomato juice droplets & seeds
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 55,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.3,
        size: 4 + Math.random() * 6,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 10,
        kind: 'shard',
        color: i % 5 === 0 ? '#fde047' : i % 2 === 0 ? '#ef4444' : '#dc2626',
        gravity: 460,
      });
    }
  }

  clearSplats() {
    this.splats = [];
  }

  spawnFire(x: number, y: number) {
    const flameColors = ['#fef08a', '#fb923c', '#f97316', '#ef4444'];
    for (let i = 0; i < 5; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 22,
        vx: (Math.random() - 0.5) * 65,
        vy: -75 - Math.random() * 110,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.24,
        size: 10 + Math.random() * 14,
        rot: 0,
        vrot: 0,
        kind: 'flame',
        color: flameColors[Math.floor(Math.random() * flameColors.length)],
        gravity: -40,
      });
    }
    if (Math.random() < 0.45) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y - 16,
        vx: (Math.random() - 0.5) * 35,
        vy: -55 - Math.random() * 55,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.35,
        size: 12 + Math.random() * 14,
        rot: 0,
        vrot: 0,
        kind: 'smoke',
        color: 'rgba(60, 56, 54, 0.55)',
        gravity: -18,
      });
    }
  }

  spawnHeal(x: number, y: number) {
    this.particles.push({
      x,
      y: y - 14,
      vx: 0,
      vy: -65,
      life: 0,
      maxLife: 0.85,
      size: 18,
      rot: 0,
      vrot: 0,
      kind: 'text',
      color: '#7dd3fc',
      text: '冰敷回血 +100',
      gravity: 0,
    });
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 110;
      this.particles.push({
        x: x + (Math.random() - 0.5) * 36,
        y: y + (Math.random() - 0.5) * 36,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 45,
        life: 0,
        maxLife: 0.6 + Math.random() * 0.4,
        size: 6 + Math.random() * 7,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 6,
        kind: 'sparkle',
        color: i % 2 === 0 ? '#bae6fd' : '#38bdf8',
        gravity: -20,
      });
    }
  }

  private step(dt: number) {
    for (let i = this.splats.length - 1; i >= 0; i--) {
      const s = this.splats[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        this.splats.splice(i, 1);
        continue;
      }
      for (const d of s.drips) {
        if (d.len < 68) d.len += d.speed * dt;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
    }
  }

  private draw() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);

    // Draw persistent dripping tomato splats first
    for (const s of this.splats) {
      const fade = s.life > s.maxLife - 2 ? (s.maxLife - s.life) / 2 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(0.86, fade * 0.86));
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      for (const b of s.blobs) {
        ctx.moveTo(s.x + b.dx + b.r, s.y + b.dy);
        ctx.arc(s.x + b.dx, s.y + b.dy, b.r, 0, Math.PI * 2);
      }
      ctx.fill();
      // Dripping sauce trails
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#dc2626';
      for (const d of s.drips) {
        ctx.lineWidth = d.w;
        ctx.beginPath();
        ctx.moveTo(s.x + d.dx, s.y + s.r * 0.45);
        ctx.lineTo(s.x + d.dx, s.y + s.r * 0.45 + d.len);
        ctx.stroke();
      }
      // Little yellow tomato seeds
      ctx.fillStyle = '#fde047';
      for (let i = 0; i < 4; i++) {
        const b = s.blobs[i];
        ctx.beginPath();
        ctx.ellipse(s.x + b.dx * 0.65, s.y + b.dy * 0.65, 2.2, 1.3, i, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      const alpha = 1 - t;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      if (p.kind === 'ring') {
        const radius = p.size + t * 56;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.5, 6 * (1 - t));
        ctx.beginPath();
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'star') {
        ctx.fillStyle = p.color;
        this.drawStar(ctx, 5, p.size, p.size * 0.45);
      } else if (p.kind === 'shard') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-p.size * 0.6, -p.size * 0.4);
        ctx.lineTo(p.size * 0.7, -p.size * 0.1);
        ctx.lineTo(0, p.size * 0.7);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === 'flame') {
        const r = p.size * (1 - t * 0.55);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        grad.addColorStop(0, '#fffbeb');
        grad.addColorStop(0.45, p.color);
        grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'smoke') {
        const r = p.size * (0.8 + t * 1.1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'sparkle') {
        ctx.fillStyle = p.color;
        this.drawStar(ctx, 4, p.size, p.size * 0.28);
      } else if (p.kind === 'text') {
        ctx.font = `900 ${p.size}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.strokeText(p.text ?? '', 0, 0);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text ?? '', 0, 0);
      } else if (p.kind === 'emoji') {
        const scale = 0.8 + Math.sin(t * Math.PI) * 0.45;
        ctx.scale(scale, scale);
        ctx.font = `${p.size}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.text ?? '', 0, 0);
      }
      ctx.restore();
    }
  }

  private drawStar(ctx: CanvasRenderingContext2D, points: number, outer: number, inner: number) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / points - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
}
