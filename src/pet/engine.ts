import { rig } from './config';

/**
 * Desktop-pet upgraded WebGL2 128x128 deformable face engine.
 * Supports:
 * - Taffy-pull stretching with Gaussian falloff + damped spring rebound
 * - Punch / bottle-smash directional velocity impulse
 * - Cheek/face blush (uFlush) + flamethrower roast/scorch shader (uBurn)
 * - Optional pure floating cutout mode (no background disc) or badge disc
 * - Runtime hot-swap of single-photo or multi-expression custom skins
 */

const GRID = 128;
const SLOTS = 4;
const SIGMA = 0.072;
const SPRING = 260;
const DAMPING = 11;
const FADE = 0.09;

const faceVert = `#version 300 es
in vec2 aUv;
uniform vec2 uView;
uniform vec3 uStage;
uniform vec4 uGrab[${SLOTS}];
uniform vec2 uGaze;
uniform vec4 uEyes;
out vec2 vUv;
out float vStretch;
void main() {
  vec2 p = uStage.xy + aUv * uStage.z;
  // 360-degree smooth eye-pupil & subtle 3D face parallax tracking
  vec2 dL = aUv - uEyes.xy;
  vec2 dR = aUv - uEyes.zw;
  float wEye = exp(-dot(dL, dL) / (2.0 * 0.042 * 0.042))
             + exp(-dot(dR, dR) / (2.0 * 0.042 * 0.042));
  vec2 dFace = aUv - vec2(0.5, 0.48);
  float wFace = exp(-dot(dFace, dFace) / (2.0 * 0.22 * 0.22));
  p += uGaze * uStage.z * (0.022 * wEye + 0.015 * wFace);

  float s = 0.0;
  for (int i = 0; i < ${SLOTS}; i++) {
    vec2 d = aUv - uGrab[i].xy;
    float len = length(uGrab[i].zw) / uStage.z;
    float sig = ${SIGMA} * (1.0 + 0.35 * len);
    float w = exp(-dot(d, d) / (2.0 * sig * sig));
    p += uGrab[i].zw * w;
    s += w * len;
  }
  vUv = aUv;
  vStretch = s;
  vec2 c = p / uView * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;

const faceFrag = `#version 300 es
precision highp float;
in vec2 vUv;
in float vStretch;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uMix;
uniform vec4 uDisc;
uniform float uClipDisc;
uniform float uFlush;
uniform float uBurn;
uniform vec4 uCheeks;
uniform vec4 uFace;
uniform vec3 uNose;
out vec4 outColor;

float blob(vec2 p, vec2 c, float r) {
  vec2 d = p - c;
  return exp(-dot(d, d) / (2.0 * r * r));
}

void main() {
  vec4 c = mix(texture(uA, vUv), texture(uB, vUv), uMix);

  if (uClipDisc > 0.5) {
    float inDisc = 1.0 - smoothstep(uDisc.z - uDisc.w, uDisc.z + uDisc.w, length(vUv - uDisc.xy));
    c *= max(step(vUv.y, uDisc.y), inDisc);
  } else {
    // Smooth organic feathering on bottom AND left/right shoulder edges below chin
    float bottomFade = 1.0 - smoothstep(0.79, 0.965, vUv.y);
    float lowerZone = smoothstep(0.56, 0.72, vUv.y);
    float sideDist = abs(vUv.x - 0.5);
    float sideFade = 1.0 - smoothstep(0.24, 0.42, sideDist);
    float edgeMask = bottomFade * mix(1.0, sideFade, lowerZone);
    c *= edgeMask;
  }

  vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.0);

  // Blush on cheeks & nose, then whole face
  float skin = smoothstep(0.04, 0.16, rgb.r - rgb.b);
  float blush = blob(vUv, uCheeks.xy, 0.055) + blob(vUv, uCheeks.zw, 0.055) + 0.8 * blob(vUv, uNose.xy, uNose.z);
  vec2 e = (vUv - uFace.xy) / uFace.zw;
  float face = 1.0 - smoothstep(0.55, 1.05, length(e));
  float m = blush * smoothstep(0.0, 0.5, uFlush) + face * smoothstep(0.4, 1.0, uFlush) * 0.9;
  m += clamp(vStretch * 0.7, 0.0, 0.45);
  m = clamp(m, 0.0, 1.0) * skin;
  rgb *= mix(vec3(1.0), vec3(1.08, 0.56, 0.54), m);

  // Flamethrower roast & soot tint
  if (uBurn > 0.005) {
    float heatZone = 1.0 - smoothstep(0.12, 0.62, length(vUv - vec2(0.5, 0.52)));
    float roast = clamp(uBurn * (0.55 + 0.65 * heatZone), 0.0, 1.0);
    // Warm ember glow first, then comic toasted soot at high burn
    vec3 ember = rgb * vec3(1.22, 0.68, 0.44);
    vec3 soot = rgb * vec3(0.42, 0.34, 0.30);
    rgb = mix(rgb, ember, clamp(roast * 1.4, 0.0, 0.8));
    rgb = mix(rgb, soot, smoothstep(0.45, 1.0, roast) * 0.72);
  }

  outColor = vec4(rgb * c.a, c.a);
}`;

const discVert = `#version 300 es
in vec2 aUv;
uniform vec2 uView;
uniform vec3 uStage;
uniform vec3 uDisc;
out vec2 vP;
void main() {
  vP = (aUv * 2.0 - 1.0) * (uDisc.z + 0.01);
  vec2 p = uStage.xy + (uDisc.xy + vP) * uStage.z;
  vec2 c = p / uView * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}`;

const discFrag = `#version 300 es
precision highp float;
in vec2 vP;
uniform vec3 uDisc;
uniform float uAa;
uniform vec3 uColor;
out vec4 outColor;
void main() {
  float a = 1.0 - smoothstep(uDisc.z - uAa, uDisc.z + uAa, length(vP));
  outColor = vec4(uColor * a, a);
}`;

type Slot = {
  pointer: number | null;
  ax: number;
  ay: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  live: boolean;
};

export type Stage = { x: number; y: number; size: number };

function compile(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const prog = gl.createProgram()!;
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
    gl.attachShader(prog, sh);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
  return prog;
}

function uniforms(gl: WebGL2RenderingContext, prog: WebGLProgram, names: string[]) {
  return Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)])) as Record<
    string,
    WebGLUniformLocation | null
  >;
}

export class FaceEngine {
  flush = 0;
  burn = 0;
  showDisc = false;
  private gl: WebGL2RenderingContext;
  private face: WebGLProgram;
  private disc: WebGLProgram;
  private fu: Record<string, WebGLUniformLocation | null>;
  private du: Record<string, WebGLUniformLocation | null>;
  private faceVao: WebGLVertexArrayObject;
  private discVao: WebGLVertexArrayObject;
  private indexCount: number;
  private textures = new Map<string, WebGLTexture>();
  private images: Map<string, HTMLImageElement>;
  private alpha: Uint8ClampedArray;
  private alphaSize = 256;
  private slots: Slot[] = Array.from({ length: SLOTS }, () => ({
    pointer: null,
    ax: 0,
    ay: 0,
    ox: 0,
    oy: 0,
    vx: 0,
    vy: 0,
    tx: 0,
    ty: 0,
    live: false,
  }));
  private stage: Stage = { x: 0, y: 0, size: 1 };
  private view = { w: 1, h: 1, dpr: 1 };
  private baseKey: string;
  private texA: string;
  private texB: string;
  private mix = 1;
  private lastHeld = 0;
  private lastBurned = 0;
  private raf = 0;
  private last = 0;
  private disposed = false;
  private discColor: [number, number, number];
  private targetDiscColor: [number, number, number];
  private gazeX = 0;
  private gazeY = 0;
  private targetGazeX = 0;
  private targetGazeY = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    images: Map<string, HTMLImageElement>,
    base: string,
    discColor = '#2f4bf0',
    showDisc = false,
  ) {
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: true, alpha: true });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.images = images;
    this.baseKey = this.texA = this.texB = base;
    this.showDisc = showDisc;
    this.discColor = [1, 3, 5].map((i) => parseInt(discColor.slice(i, i + 2), 16) / 255) as [number, number, number];
    this.targetDiscColor = [...this.discColor];

    this.face = compile(gl, faceVert, faceFrag);
    this.disc = compile(gl, discVert, discFrag);
    this.fu = uniforms(gl, this.face, [
      'uView',
      'uStage',
      'uGrab',
      'uGaze',
      'uEyes',
      'uA',
      'uB',
      'uMix',
      'uDisc',
      'uClipDisc',
      'uFlush',
      'uBurn',
      'uCheeks',
      'uFace',
      'uNose',
    ]);
    this.du = uniforms(gl, this.disc, ['uView', 'uStage', 'uDisc', 'uAa', 'uColor']);

    const n = GRID + 1;
    const uv = new Float32Array(n * n * 2);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        uv[(y * n + x) * 2] = x / GRID;
        uv[(y * n + x) * 2 + 1] = y / GRID;
      }
    }
    const idx = new Uint16Array(GRID * GRID * 6);
    let k = 0;
    for (let y = 0; y < GRID; y++) {
      for (let x = 0; x < GRID; x++) {
        const a = y * n + x;
        idx.set([a, a + 1, a + n, a + 1, a + n + 1, a + n], k);
        k += 6;
      }
    }
    this.indexCount = idx.length;
    this.faceVao = this.vao(this.face, uv, idx);
    this.discVao = this.vao(this.disc, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), null);

    this.alpha = this.buildAlphaMask(images.get(base)!);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.texture(base);
  }

  private buildAlphaMask(img: HTMLImageElement) {
    const c = document.createElement('canvas');
    c.width = c.height = this.alphaSize;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.clearRect(0, 0, this.alphaSize, this.alphaSize);
    ctx.drawImage(img, 0, 0, this.alphaSize, this.alphaSize);
    return ctx.getImageData(0, 0, this.alphaSize, this.alphaSize).data;
  }

  private vao(prog: WebGLProgram, data: Float32Array, idx: Uint16Array | null) {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aUv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    if (idx) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return vao;
  }

  private texture(key: string) {
    let tex = this.textures.get(key);
    if (tex) return tex;
    const img = this.images.get(key);
    if (!img) return this.textures.get(this.baseKey)!;
    const gl = this.gl;
    tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textures.set(key, tex);
    return tex;
  }

  registerImage(key: string, img: HTMLImageElement) {
    this.images.set(key, img);
    const old = this.textures.get(key);
    if (old) {
      this.gl.deleteTexture(old);
      this.textures.delete(key);
    }
    setTimeout(() => {
      if (!this.disposed) this.texture(key);
    }, 16);
  }

  /** Replace entire skin at runtime (single photo OR folder of expression sprites). */
  replaceSkin(newImages: Map<string, HTMLImageElement>) {
    for (const tex of this.textures.values()) {
      this.gl.deleteTexture(tex);
    }
    this.textures.clear();
    this.images = new Map(newImages);
    const baseImg = this.images.get(this.baseKey);
    if (baseImg) {
      this.alpha = this.buildAlphaMask(baseImg);
      this.texture(this.baseKey);
    }
    this.texA = this.baseKey;
    this.texB = this.baseKey;
    this.mix = 1;
    this.burn = 0;
    this.flush = 0;
  }

  resize(w: number, h: number, dpr: number) {
    this.view = { w, h, dpr };
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
  }

  setStage(stage: Stage) {
    this.stage = stage;
  }

  setFace(key: string) {
    if (!this.images.has(key)) key = this.baseKey;
    if (key === this.texB) return;
    if (this.mix >= 0.5) this.texA = this.texB;
    this.texB = key;
    this.mix = 0;
  }

  setDiscColor(hex: string) {
    this.targetDiscColor = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  }

  private displace(u: number, v: number) {
    let dx = 0;
    let dy = 0;
    for (const s of this.slots) {
      if (!s.live) continue;
      const len = Math.hypot(s.ox, s.oy) / this.stage.size;
      const sig = SIGMA * (1 + 0.35 * len);
      const w = Math.exp(-((u - s.ax) ** 2 + (v - s.ay) ** 2) / (2 * sig * sig));
      dx += s.ox * w;
      dy += s.oy * w;
    }
    return [dx, dy];
  }

  pick(px: number, py: number) {
    const { x, y, size } = this.stage;
    let u = (px - x) / size;
    let v = (py - y) / size;
    for (let i = 0; i < 5; i++) {
      const [dx, dy] = this.displace(u, v);
      u = (px - dx - x) / size;
      v = (py - dy - y) / size;
    }
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
    if (this.showDisc) {
      const { disc } = rig;
      if (v > disc.y && Math.hypot(u - disc.x, v - disc.y) > disc.r) return null;
    }
    const a = this.alpha[(Math.floor(v * this.alphaSize) * this.alphaSize + Math.floor(u * this.alphaSize)) * 4 + 3];
    return a > 90 ? { u, v } : null;
  }

  grab(pointer: number, u: number, v: number, px: number, py: number) {
    const free =
      this.slots.find((s) => !s.live) ??
      this.slots.filter((s) => s.pointer === null).sort((a, b) => Math.hypot(a.ox, a.oy) - Math.hypot(b.ox, b.oy))[0];
    if (!free) return;
    Object.assign(free, { pointer, ax: u, ay: v, ox: 0, oy: 0, vx: 0, vy: 0, live: true });
    this.drag(pointer, px, py);
  }

  drag(pointer: number, px: number, py: number) {
    const s = this.slots.find((s) => s.pointer === pointer);
    if (!s) return;
    const { x, y, size } = this.stage;
    const cx = Math.min(Math.max(px, 4), this.view.w - 4);
    const cy = Math.min(Math.max(py, 4), this.view.h - 4);
    const tx = cx - (x + s.ax * size);
    const ty = cy - (y + s.ay * size);
    const len = Math.hypot(tx, ty);
    const max = size * 1.15;
    const k = len > 0 ? (max * Math.tanh(len / max)) / len : 0;
    s.tx = tx * k;
    s.ty = ty * k;
  }

  release(pointer: number) {
    const s = this.slots.find((s) => s.pointer === pointer);
    if (s) s.pointer = null;
  }

  /** Gentle tap jiggle. */
  poke(u: number, v: number) {
    const s = this.slots.find((s) => !s.live) ?? this.slots[0];
    const size = this.stage.size;
    Object.assign(s, {
      pointer: null,
      ax: u,
      ay: v,
      ox: 0,
      oy: 0,
      vx: (0.5 - u) * size * 2.4,
      vy: size * 0.95,
      live: true,
    });
  }

  /** Heavy comic impact for Punch / Beer Bottle Smash! */
  punch(u: number, v: number, power = 1) {
    const s =
      this.slots.find((slot) => !slot.live) ??
      this.slots.find((slot) => slot.pointer === null) ??
      this.slots[0];
    const size = this.stage.size;
    const dirX = (u < 0.5 ? 1 : -1) * (0.7 + Math.random() * 0.6);
    const dirY = (v < 0.45 ? 1 : -0.7) * (0.6 + Math.random() * 0.5);
    Object.assign(s, {
      pointer: null,
      ax: u,
      ay: v,
      ox: dirX * size * 0.14 * power,
      oy: dirY * size * 0.14 * power,
      vx: dirX * size * 5.2 * power,
      vy: dirY * size * 4.4 * power,
      live: true,
    });
    this.flush = Math.min(1, this.flush + 0.28 * power);
    this.lastHeld = performance.now();
  }

  /** Cartoon inflatable hammer bonk: flattens top of head vertically and pops cheeks outward! */
  squashHead() {
    const size = this.stage.size;
    // Slot 0: push crown downward hard
    Object.assign(this.slots[0], {
      pointer: null,
      ax: 0.5,
      ay: 0.2,
      ox: 0,
      oy: size * 0.24,
      vx: 0,
      vy: size * 4.5,
      live: true,
    });
    // Slot 1 & 2: bulge left & right cheeks outward simultaneously!
    Object.assign(this.slots[1], {
      pointer: null,
      ax: 0.3,
      ay: 0.5,
      ox: -size * 0.11,
      oy: size * 0.04,
      vx: -size * 2.8,
      vy: 0,
      live: true,
    });
    Object.assign(this.slots[2], {
      pointer: null,
      ax: 0.7,
      ay: 0.5,
      ox: size * 0.11,
      oy: size * 0.04,
      vx: size * 2.8,
      vy: 0,
      live: true,
    });
    this.flush = Math.min(1, this.flush + 0.35);
    this.lastHeld = performance.now();
  }

  /** Apply flamethrower heat + gentle jitter. */
  roast(u: number, v: number, amount = 0.045) {
    this.burn = Math.min(1, this.burn + amount);
    this.flush = Math.min(1, this.flush + amount * 0.7);
    this.lastBurned = performance.now();
    this.lastHeld = performance.now();
    if (Math.random() < 0.25) {
      this.poke(u, v);
    }
  }

  /** Instant cooling & recovery with Ice Pack. */
  heal() {
    this.burn = 0;
    this.flush = 0;
    this.poke(0.5, 0.5);
  }

  /** Set normalized 360-degree gaze direction in [-1, 1] x [-1, 1] */
  setGaze(gx: number, gy: number) {
    const len = Math.hypot(gx, gy);
    if (len > 1) {
      this.targetGazeX = gx / len;
      this.targetGazeY = gy / len;
    } else {
      this.targetGazeX = gx;
      this.targetGazeY = gy;
    }
  }

  get held() {
    return this.slots.some((s) => s.pointer !== null);
  }

  get stretch() {
    return Math.max(0, ...this.slots.map((s) => (s.live ? Math.hypot(s.ox, s.oy) / this.stage.size : 0)));
  }

  start() {
    if (this.raf) return;
    const tick = (t: number) => {
      this.raf = requestAnimationFrame(tick);
      if (document.hidden) {
        this.last = t;
        return;
      }
      const dt = Math.min((t - (this.last || t)) / 1000, 1 / 30);
      this.last = t;
      this.step(dt, t);
      this.draw();
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.last = 0;
  }

  private step(dt: number, now: number) {
    for (const s of this.slots) {
      if (!s.live) continue;
      if (s.pointer !== null) {
        const nx = s.ox + (s.tx - s.ox) * Math.min(1, dt * 38);
        const ny = s.oy + (s.ty - s.oy) * Math.min(1, dt * 38);
        s.vx = dt > 0 ? (nx - s.ox) / dt : 0;
        s.vy = dt > 0 ? (ny - s.oy) / dt : 0;
        s.ox = nx;
        s.oy = ny;
        continue;
      }
      const h = dt / 3;
      for (let i = 0; i < 3; i++) {
        s.vx += (-SPRING * s.ox - DAMPING * s.vx) * h;
        s.vy += (-SPRING * s.oy - DAMPING * s.vy) * h;
        s.ox += s.vx * h;
        s.oy += s.vy * h;
      }
      if (Math.hypot(s.ox, s.oy) < 0.25 && Math.hypot(s.vx, s.vy) < 6) s.live = false;
    }

    if (this.held) {
      this.lastHeld = now;
      this.flush = Math.min(1, this.flush + dt * 0.3 * Math.min(1, this.stretch / 0.4 + 0.15));
    } else if (now - this.lastHeld > 2200) {
      this.flush = Math.max(0, this.flush - dt * 0.065);
    }

    if (now - this.lastBurned > 2600 && this.burn > 0) {
      this.burn = Math.max(0, this.burn - dt * 0.08);
    }

    if (this.mix < 1) {
      this.mix = Math.min(1, this.mix + dt / FADE);
      if (this.mix >= 1) this.texA = this.texB;
    }

    const colorStep = Math.min(1, dt * 8);
    for (let i = 0; i < 3; i++) {
      this.discColor[i] += (this.targetDiscColor[i] - this.discColor[i]) * colorStep;
    }

    const gazeStep = Math.min(1, dt * 11);
    this.gazeX += (this.targetGazeX - this.gazeX) * gazeStep;
    this.gazeY += (this.targetGazeY - this.gazeY) * gazeStep;
  }

  private draw() {
    const gl = this.gl;
    const { w, h, dpr } = this.view;
    const { x, y, size } = this.stage;
    const { disc, cheeks, face, nose } = rig;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (this.showDisc) {
      gl.useProgram(this.disc);
      gl.uniform2f(this.du.uView, w, h);
      gl.uniform3f(this.du.uStage, x, y, size);
      gl.uniform3f(this.du.uDisc, disc.x, disc.y, disc.r);
      gl.uniform1f(this.du.uAa, 1 / (size * dpr));
      gl.uniform3f(this.du.uColor, ...this.discColor);
      gl.bindVertexArray(this.discVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.useProgram(this.face);
    gl.uniform2f(this.fu.uView, w, h);
    gl.uniform3f(this.fu.uStage, x, y, size);
    const g = new Float32Array(SLOTS * 4);
    this.slots.forEach((s, i) => s.live && g.set([s.ax, s.ay, s.ox, s.oy], i * 4));
    gl.uniform4fv(this.fu.uGrab, g);
    gl.uniform2f(this.fu.uGaze, this.gazeX, this.gazeY);
    gl.uniform4f(this.fu.uEyes, rig.eyes[0].x, rig.eyes[0].y, rig.eyes[1].x, rig.eyes[1].y);
    gl.uniform4f(this.fu.uDisc, disc.x, disc.y, disc.r, 1 / (size * dpr));
    gl.uniform1f(this.fu.uClipDisc, this.showDisc ? 1.0 : 0.0);
    gl.uniform1f(this.fu.uFlush, this.flush);
    gl.uniform1f(this.fu.uBurn, this.burn);
    gl.uniform4f(this.fu.uCheeks, cheeks[0].x, cheeks[0].y, cheeks[1].x, cheeks[1].y);
    gl.uniform4f(this.fu.uFace, face.x, face.y, face.rx, face.ry);
    gl.uniform3f(this.fu.uNose, nose.x, nose.y, nose.r);
    gl.uniform1f(this.fu.uMix, this.mix);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture(this.texA));
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texture(this.texB));
    gl.uniform1i(this.fu.uA, 0);
    gl.uniform1i(this.fu.uB, 1);
    gl.bindVertexArray(this.faceVao);
    gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  destroy() {
    this.disposed = true;
    this.stop();
    for (const tex of this.textures.values()) {
      this.gl.deleteTexture(tex);
    }
    this.textures.clear();
  }
}
