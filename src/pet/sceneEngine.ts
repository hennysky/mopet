import type { SceneActivity } from './config';

/**
 * 60fps WebGL2 Multi-Bone Deformable Scene Animator + Synchronized Live VFX Engine.
 * Instead of wobbling a static image, each scene drives independent anatomical zones
 * (hands, controller thumbs, head tilt, feet, torso breathing) on a 96x96 GPU mesh,
 * paired with story-driven rhythm states (button-mashing combos, coding bugs,
 * pendulum physics when lifted, dream clouds when sleeping).
 */

const GRID = 96;
const BONES = 8;

const sceneVert = `#version 300 es
in vec2 aUv;
uniform vec2 uView;
uniform vec3 uStage;      // x, y, size
uniform float uAngle;     // whole-body pendulum / tilt angle around pivot
uniform vec2 uPivot;      // normalized pivot (e.g. collar when lifted, seat when seated)
uniform vec2 uOffset;     // global bounce/recoil offset in px
uniform vec2 uScale;      // squash & stretch scale
uniform vec4 uBonePos[${BONES}];  // xy = uv anchor, z = sigma, w = unused
uniform vec2 uBoneDisp[${BONES}]; // xy = displacement in px
out vec2 vUv;
void main() {
  vec2 uv = aUv;
  // Local anatomical bone deformations in UV -> px
  vec2 disp = vec2(0.0);
  for (int i = 0; i < ${BONES}; i++) {
    float sig = uBonePos[i].z;
    if (sig <= 0.0001) continue;
    vec2 d = uv - uBonePos[i].xy;
    float w = exp(-dot(d, d) / (2.0 * sig * sig));
    disp += uBoneDisp[i] * w;
  }

  // Apply squash/stretch & rotation around pivot
  vec2 rel = (uv - uPivot) * uStage.z;
  rel *= uScale;
  float ca = cos(uAngle);
  float sa = sin(uAngle);
  vec2 rot = vec2(rel.x * ca - rel.y * sa, rel.x * sa + rel.y * ca);
  vec2 p = uStage.xy + uPivot * uStage.z + rot + disp + uOffset;

  vUv = uv;
  vec2 clip = p / uView * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

const sceneFrag = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uGlow;       // screen/lamp rim tint intensity
uniform vec3 uGlowColor;   // tint color (cool blue for gaming, warm amber for coding)
uniform vec2 uGlowOrigin;  // uv origin of light source
uniform float uBustFade;   // 1.0 for bust sprites to softly feather shoulders & bottom
uniform float uFrames;     // number of horizontal frames in sprite strip
uniform float uFrameA;     // current frame index
uniform float uFrameB;     // next frame index for smooth crossfade
uniform float uFrameMix;   // 0..1 eased blend between frame A and frame B
uniform float uWaterDrain; // 0..1 how much water has been sipped from the real 3D blue cup
out vec4 outColor;
void main() {
  float invF = 1.0 / max(1.0, uFrames);
  vec2 uvA = vec2((uFrameA + vUv.x) * invF, vUv.y);
  vec2 uvB = vec2((uFrameB + vUv.x) * invF, vUv.y);
  vec4 c = mix(texture(uTex, uvA), texture(uTex, uvB), uFrameMix);
  if (c.a < 0.01) discard;
  if (uBustFade > 0.5) {
    float bottomFade = 1.0 - smoothstep(0.84, 0.985, vUv.y);
    float lowerZone = smoothstep(0.58, 0.74, vUv.y);
    float sideFade = 1.0 - smoothstep(0.28, 0.44, abs(vUv.x - 0.5));
    c *= bottomFade * mix(1.0, sideFade, lowerZone);
    if (c.a < 0.01) discard;
  }
  vec3 rgb = c.rgb / c.a;

  // Real 3D in-cup water draining effect (targets ONLY the cyan-blue liquid inside his real cup!)
  if (uWaterDrain > 0.005) {
    float inCupBox =
      smoothstep(0.24, 0.30, vUv.x) * (1.0 - smoothstep(0.54, 0.60, vUv.x)) *
      smoothstep(0.54, 0.59, vUv.y) * (1.0 - smoothstep(0.86, 0.92, vUv.y));
    float isBlueLiquid = smoothstep(0.06, 0.16, rgb.b - rgb.r) * smoothstep(0.02, 0.10, rgb.g - rgb.r * 0.85);
    float waterTop = mix(0.59, 0.84, uWaterDrain);
    // Above waterTop -> clear empty translucent cup glass; right at waterTop -> bright meniscus shimmer!
    float aboveLine = 1.0 - smoothstep(waterTop - 0.018, waterTop + 0.018, vUv.y);
    float meniscus = exp(-pow((vUv.y - waterTop) / 0.014, 2.0));
    float mask = inCupBox * isBlueLiquid;
    vec3 emptyGlass = mix(vec3(dot(rgb, vec3(0.35, 0.45, 0.20))), vec3(0.86, 0.90, 0.93), 0.55);
    rgb = mix(rgb, emptyGlass, mask * aboveLine * 0.88);
    rgb += vec3(0.35, 0.45, 0.55) * mask * meniscus * 0.55;
  }

  if (uGlow > 0.001) {
    float dist = length(vUv - uGlowOrigin);
    float falloff = exp(-dist * dist / 0.14);
    rgb += uGlowColor * (falloff * uGlow);
  }
  outColor = vec4(rgb * c.a, c.a);
}`;

type FxItem = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  text?: string;
  color: string;
  bg?: string;
  kind: 'pill' | 'text' | 'sweat' | 'confetti' | 'line' | 'dream' | 'spark';
  rot: number;
  vrot: number;
};

type BoneDef = { u: number; v: number; sig: number; dx: number; dy: number };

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

export class SceneAnimator {
  private gl: WebGL2RenderingContext;
  private fxCtx: CanvasRenderingContext2D;
  private prog: WebGLProgram;
  private vao: WebGLVertexArrayObject;
  private indexCount: number;
  private u: Record<string, WebGLUniformLocation | null>;
  private textures = new Map<SceneActivity, WebGLTexture>();
  private images = new Map<SceneActivity, HTMLImageElement>();
  private sheetMeta = new Map<SceneActivity, { frames: number; fps: number }>();

  private activity: SceneActivity = 'coding';
  private stage = { x: 0, y: 0, size: 240 };
  private view = { w: 480, h: 480, dpr: 1 };
  private raf = 0;
  private last = 0;
  private elapsed = 0;
  private disposed = false;

  // Physics state for pendulum swing (lifted), tap recoil, and Dodge Step!
  private swingAngle = 0;
  private swingVel = 0;
  private bounceY = 0;
  private bounceVel = 0;
  private disturbTimer = 0;
  private dodgeOffsetX = 0;
  private dodgeVelX = 0;
  private dodgeTargetX = 0;
  private dodgePose: 'center' | 'left' | 'right' | 'taunt' = 'center';
  private dodgeReturnAt = 0;
  private dodgeStreak = 0;

  // Story rhythm states
  private gamePhase: 'play' | 'clutch' | 'win' = 'play';
  private gamePhaseTimer = 0;
  private comboCount = 0;
  private codePhase: 'type' | 'think' | 'bug' | 'pass' = 'type';
  private codePhaseTimer = 0;
  private fxAccum = 0;
  private fxItems: FxItem[] = [];

  constructor(
    private glCanvas: HTMLCanvasElement,
    private fxCanvas: HTMLCanvasElement,
  ) {
    const gl = glCanvas.getContext('webgl2', { premultipliedAlpha: true, antialias: true, alpha: true });
    if (!gl) throw new Error('webgl2 unavailable');
    const fxCtx = fxCanvas.getContext('2d');
    if (!fxCtx) throw new Error('2d context unavailable');
    this.gl = gl;
    this.fxCtx = fxCtx;

    this.prog = compile(gl, sceneVert, sceneFrag);
    const names = [
      'uView',
      'uStage',
      'uAngle',
      'uPivot',
      'uOffset',
      'uScale',
      'uBonePos',
      'uBoneDisp',
      'uTex',
      'uGlow',
      'uGlowColor',
      'uGlowOrigin',
      'uBustFade',
      'uFrames',
      'uFrameA',
      'uFrameB',
      'uFrameMix',
      'uWaterDrain',
    ];
    this.u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(this.prog, n)]));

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

    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(this.prog, 'aUv');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.vao = vao;

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  setImage(act: SceneActivity, img: HTMLImageElement, frames = 1, fps = 0) {
    this.images.set(act, img);
    const autoFrames =
      frames > 1
        ? frames
        : img.naturalHeight > 0 && Math.round(img.naturalWidth / img.naturalHeight) >= 2
          ? Math.round(img.naturalWidth / img.naturalHeight)
          : 1;
    // Automatically pick natural tempo: 9-frame sheet runs briskly (~4.5 fps), 4-frame runs gentler (~2.0 fps)
    const autoFps = fps > 0 ? fps : autoFrames >= 8 ? 4.4 : autoFrames >= 6 ? 3.2 : 2.1;
    this.sheetMeta.set(act, { frames: autoFrames, fps: autoFps });
    const old = this.textures.get(act);
    if (old) this.gl.deleteTexture(old);
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textures.set(act, tex);
  }

  setActivity(act: SceneActivity) {
    if (this.activity === act) return;
    this.activity = act;
    this.fxItems = [];
    this.gamePhase = 'play';
    this.gamePhaseTimer = 0;
    this.comboCount = 0;
    this.codePhase = 'type';
    this.codePhaseTimer = 0;
    this.dodgeOffsetX = 0;
    this.dodgeVelX = 0;
    this.dodgeTargetX = 0;
    this.dodgePose = 'center';
    this.dodgeReturnAt = 0;
    this.dodgeStreak = 0;
    this.bounceVel = -140;
  }

  resize(w: number, h: number, dpr: number, stage: { x: number; y: number; size: number }) {
    this.view = { w, h, dpr };
    this.stage = stage;
    this.glCanvas.width = Math.round(w * dpr);
    this.glCanvas.height = Math.round(h * dpr);
    this.fxCanvas.width = Math.round(w * dpr);
    this.fxCanvas.height = Math.round(h * dpr);
  }

  /** Feed mouse drag velocity when lifted so character swings with real inertia! */
  applyDragImpulse(dx: number) {
    this.swingVel += Math.max(-2.6, Math.min(2.6, -dx * 0.085));
  }

  /** Trigger a snappy Anhui Huagudeng "溜得快、刹得住" sidestep dodge! */
  triggerDodge(dir: 'left' | 'right', pokePx: { x: number; y: number }): number {
    const dist = this.stage.size * 0.44;
    this.dodgeTargetX = dir === 'left' ? -dist : dist;
    // Explosive initial burst + high damping so he snaps sideways fast and BRAKES dead-sharp!
    this.dodgeVelX = dir === 'left' ? -this.stage.size * 3.4 : this.stage.size * 3.4;
    this.dodgePose = dir;
    this.dodgeReturnAt = this.elapsed + 0.62;
    this.dodgeStreak += 1;
    this.bounceVel = -95;

    const label = this.dodgeStreak >= 3 ? `闪身 x${this.dodgeStreak}!` : '刹住!';
    this.spawnText(pokePx.x, pokePx.y - 16, label, '#38bdf8', this.dodgeStreak >= 5 ? 17 : 15);
    this.spawnPill(
      pokePx.x,
      pokePx.y + 8,
      dir === 'left' ? '← 溜!' : '溜! →',
      '#fde047',
      'rgba(15, 23, 42, 0.88)',
    );
    return this.dodgeStreak;
  }

  /** Explicit Reset ("还原") back to center ready stance. */
  resetDodge() {
    this.dodgeTargetX = 0;
    this.dodgePose = 'center';
    this.dodgeReturnAt = 0;
    this.dodgeStreak = 0;
    this.bounceVel = -150;
    const c = this.uvToPx(0.5, 0.25);
    this.spawnPill(c.x, c.y, '↺ 已还原归位', '#e2e8f0', 'rgba(15, 23, 42, 0.86)');
  }

  /** Called when user clicks/pokes the character in Scene mode. */
  triggerPokeReaction() {
    this.bounceVel = -220;
    this.disturbTimer = 0.85;
    const cx = this.stage.x + this.stage.size * 0.5;
    const cy = this.stage.y + this.stage.size * 0.35;
    if (this.activity === 'gaming') {
      this.spawnText(cx, cy - 10, 'MISS!!', '#f87171', 16);
      this.spawnSweat(cx + 38, cy);
    } else if (this.activity === 'coding') {
      this.spawnPill(cx - 25, cy, '⚠️ 思路断了!', '#fbbf24', 'rgba(15,23,42,0.88)');
    }
  }

  start() {
    if (this.raf) return;
    const tick = (t: number) => {
      this.raf = requestAnimationFrame(tick);
      if (document.hidden) {
        this.last = t;
        return;
      }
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

  destroy() {
    this.disposed = true;
    this.stop();
    for (const tex of this.textures.values()) {
      this.gl.deleteTexture(tex);
    }
    this.textures.clear();
  }

  private uvToPx(u: number, v: number) {
    return {
      x: this.stage.x + u * this.stage.size,
      y: this.stage.y + v * this.stage.size,
    };
  }

  private spawnPill(x: number, y: number, text: string, color: string, bg: string) {
    this.fxItems.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 32,
      vy: -44 - Math.random() * 24,
      life: 0,
      maxLife: 1.05,
      size: 11,
      text,
      color,
      bg,
      kind: 'pill',
      rot: (Math.random() - 0.5) * 0.14,
      vrot: 0,
    });
  }

  private spawnText(x: number, y: number, text: string, color: string, size = 15) {
    this.fxItems.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 36,
      vy: -56 - Math.random() * 28,
      life: 0,
      maxLife: 0.95,
      size,
      text,
      color,
      kind: 'text',
      rot: (Math.random() - 0.5) * 0.2,
      vrot: 0,
    });
  }

  private spawnSweat(x: number, y: number) {
    this.fxItems.push({
      x,
      y,
      vx: 26 + Math.random() * 24,
      vy: -22 - Math.random() * 18,
      life: 0,
      maxLife: 0.62,
      size: 13,
      text: '💦',
      color: '#38bdf8',
      kind: 'sweat',
      rot: 0.3,
      vrot: 1.2,
    });
  }

  private spawnConfettiBurst(x: number, y: number) {
    const colors = ['#facc15', '#38bdf8', '#f472b6', '#4ade80', '#fb923c'];
    for (let i = 0; i < 18; i++) {
      const a = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
      const spd = 80 + Math.random() * 140;
      this.fxItems.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0,
        maxLife: 1.0 + Math.random() * 0.4,
        size: 5 + Math.random() * 4,
        color: colors[i % colors.length],
        kind: 'confetti',
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private step(dt: number) {
    this.elapsed += dt;
    if (this.disturbTimer > 0) this.disturbTimer = Math.max(0, this.disturbTimer - dt);

    // Damped spring pendulum for lifted swing
    const kSwing = 42;
    const dSwing = 5.2;
    this.swingVel += (-kSwing * this.swingAngle - dSwing * this.swingVel) * dt;
    this.swingAngle += this.swingVel * dt;
    this.swingAngle = Math.max(-0.48, Math.min(0.48, this.swingAngle));

    // Vertical bounce spring
    this.bounceVel += (-180 * this.bounceY - 14 * this.bounceVel) * dt;
    this.bounceY += this.bounceVel * dt;

    // Dodge Step horizontal spring + automatic return to center!
    if (this.activity === 'dodge') {
      if (this.dodgePose !== 'center' && this.dodgeReturnAt > 0 && this.elapsed >= this.dodgeReturnAt) {
        this.dodgeTargetX = 0;
        if (this.dodgePose === 'left' || this.dodgePose === 'right') {
          this.dodgePose = this.dodgeStreak >= 5 ? 'taunt' : 'center';
          if (this.dodgePose === 'taunt') {
            this.dodgeReturnAt = this.elapsed + 0.9;
          } else {
            this.dodgeReturnAt = 0;
          }
        } else if (this.dodgePose === 'taunt') {
          this.dodgePose = 'center';
          this.dodgeReturnAt = 0;
        }
      }
      // High stiffness + critical damping = explosive snap & instant crisp brake ("溜得快，刹得住")
      this.dodgeVelX += (420 * (this.dodgeTargetX - this.dodgeOffsetX) - 38 * this.dodgeVelX) * dt;
      this.dodgeOffsetX += this.dodgeVelX * dt;
    }

    // Story-driven rhythm emitters per activity
    this.fxAccum += dt;
    const s = this.stage.size;

    if (this.activity === 'gaming') {
      this.gamePhaseTimer += dt;
      if (this.gamePhase === 'play' && this.gamePhaseTimer > 4.2) {
        this.gamePhase = 'clutch';
        this.gamePhaseTimer = 0;
        this.comboCount = 1;
      } else if (this.gamePhase === 'clutch' && this.gamePhaseTimer > 3.2) {
        this.gamePhase = 'win';
        this.gamePhaseTimer = 0;
        this.bounceVel = -260;
        const p = this.uvToPx(0.5, 0.2);
        this.spawnText(p.x, p.y, 'WIN! 🏆', '#facc15', 18);
        this.spawnConfettiBurst(p.x, p.y + 12);
      } else if (this.gamePhase === 'win' && this.gamePhaseTimer > 2.2) {
        this.gamePhase = 'play';
        this.gamePhaseTimer = 0;
      }

      const emitRate = this.gamePhase === 'clutch' ? 0.16 : this.gamePhase === 'play' ? 0.34 : 0.6;
      if (this.fxAccum >= emitRate) {
        this.fxAccum = 0;
        if (this.gamePhase === 'play' || this.gamePhase === 'clutch') {
          const btnPos = this.uvToPx(0.36 + Math.random() * 0.24, 0.54);
          const btns = ['A', 'B', 'X', 'Y', '↑', '→', '⚡'];
          const pick = btns[Math.floor(Math.random() * btns.length)];
          const col = pick === 'A' ? '#4ade80' : pick === 'B' ? '#f87171' : pick === 'X' ? '#60a5fa' : '#facc15';
          this.spawnPill(btnPos.x, btnPos.y, pick, col, 'rgba(15, 23, 42, 0.86)');

          if (this.gamePhase === 'clutch') {
            this.comboCount += 1;
            if (this.comboCount % 3 === 0) {
              const hp = this.uvToPx(0.72, 0.28);
              this.spawnText(hp.x, hp.y, `COMBO x${this.comboCount}!`, '#38bdf8', 14);
            }
            if (Math.random() < 0.45) {
              const sp = this.uvToPx(0.66, 0.24);
              this.spawnSweat(sp.x, sp.y);
            }
          }
        }
      }
    } else if (this.activity === 'coding') {
      this.codePhaseTimer += dt;
      if (this.codePhase === 'type' && this.codePhaseTimer > 4.0) {
        this.codePhase = 'bug';
        this.codePhaseTimer = 0;
        const p = this.uvToPx(0.36, 0.36);
        this.spawnPill(p.x, p.y, '🐛 BUG!', '#fca5a5', 'rgba(127, 29, 29, 0.9)');
      } else if (this.codePhase === 'bug' && this.codePhaseTimer > 2.8) {
        this.codePhase = 'pass';
        this.codePhaseTimer = 0;
        this.bounceVel = -150;
        const p = this.uvToPx(0.38, 0.34);
        this.spawnPill(p.x, p.y, '✅ PASS!', '#86efac', 'rgba(20, 83, 45, 0.9)');
      } else if (this.codePhase === 'pass' && this.codePhaseTimer > 1.8) {
        this.codePhase = 'think';
        this.codePhaseTimer = 0;
      } else if (this.codePhase === 'think' && this.codePhaseTimer > 1.6) {
        this.codePhase = 'type';
        this.codePhaseTimer = 0;
      }

      const emitRate = this.codePhase === 'bug' ? 0.16 : this.codePhase === 'type' ? 0.34 : 99;
      if (this.fxAccum >= emitRate) {
        this.fxAccum = 0;
        const kp = this.uvToPx(0.42 + (Math.random() - 0.5) * 0.1, 0.50);
        const tokens = ['{}', '</>', '⌘S', '01', '=>', 'fn()'];
        const tok = tokens[Math.floor(Math.random() * tokens.length)];
        this.spawnPill(kp.x, kp.y, tok, '#e2e8f0', 'rgba(15, 23, 42, 0.78)');
        if (this.codePhase === 'bug' && Math.random() < 0.4) {
          const sp = this.uvToPx(0.72, 0.24);
          this.spawnSweat(sp.x, sp.y);
        }
      }
    } else if (this.activity === 'lifted') {
      if (this.fxAccum >= 0.36) {
        this.fxAccum = 0;
        const sp = this.uvToPx(0.68, 0.22);
        this.spawnSweat(sp.x, sp.y);
        if (Math.random() < 0.5) {
          const ep = this.uvToPx(0.32, 0.20);
          this.spawnText(ep.x, ep.y, '!!', '#fbbf24', 15);
        }
      }
    } else if (this.activity === 'sleeping') {
      if (this.fxAccum >= 2.2) {
        this.fxAccum = 0;
        const dp = this.uvToPx(0.74, 0.18);
        const dreams = ['🎮', '🍗', '🏖️', '💰', '☕'];
        this.fxItems.push({
          x: dp.x,
          y: dp.y,
          vx: 8,
          vy: -16,
          life: 0,
          maxLife: 2.3,
          size: 16,
          text: dreams[Math.floor(Math.random() * dreams.length)],
          color: '#fff',
          kind: 'dream',
          rot: 0,
          vrot: 0,
        });
      }
    } else if (this.activity === 'hydrate') {
      // Emit subtle "咕咚~" / "啊~ 爽!" synchronized with the 4.6s 3-beat drinking skit
      const cyc = this.elapsed % 4.6;
      if (this.fxAccum >= 0.85) {
        this.fxAccum = 0;
        if (cyc < 2.5) {
          const gp = this.uvToPx(0.72, 0.42);
          this.spawnPill(gp.x, gp.y, '咕咚~', '#bae6fd', 'rgba(15, 23, 42, 0.82)');
        } else if (cyc >= 2.6 && cyc < 3.5) {
          const sp = this.uvToPx(0.72, 0.26);
          this.spawnText(sp.x, sp.y, '啊~ 爽! ✨', '#fde047', 14);
        }
      }
    }

    // Update FX particles
    for (let i = this.fxItems.length - 1; i >= 0; i--) {
      const f = this.fxItems[i];
      f.life += dt;
      if (f.life >= f.maxLife) {
        this.fxItems.splice(i, 1);
        continue;
      }
      if (f.kind === 'confetti') f.vy += 260 * dt;
      if (f.kind === 'sweat') f.vy += 120 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.rot += f.vrot * dt;
    }

    // Suppress unused warning
    void s;
  }

  private computePose(): {
    angle: number;
    pivot: [number, number];
    offset: [number, number];
    scale: [number, number];
    bones: BoneDef[];
    glow: number;
    glowColor: [number, number, number];
    glowOrigin: [number, number];
  } {
    const t = this.elapsed;
    const sz = this.stage.size;
    const bones: BoneDef[] = [];
    let angle = 0;
    let pivot: [number, number] = [0.5, 0.72];
    let offset: [number, number] = [0, this.bounceY];
    let scale: [number, number] = [1, 1];
    let glow = 0;
    let glowColor: [number, number, number] = [0.25, 0.65, 1.0];
    let glowOrigin: [number, number] = [0.45, 0.45];

    if (this.activity === 'gaming') {
      // Crisp, distortion-free gamer lean + victory jump (no weird face/limb mesh warping!)
      const fast = this.gamePhase === 'clutch' ? 1.85 : 1.0;
      const winBoost = this.gamePhase === 'win' ? 1 : 0;

      const lean = Math.sin(t * 2.4 * fast) * 0.055 + Math.sin(t * 5.2 * fast) * 0.015;
      angle = lean + (this.disturbTimer > 0 ? Math.sin(t * 32) * 0.05 : 0);
      pivot = [0.5, 0.72];

      const bounce = Math.sin(t * 5.0 * fast) * 1.8;
      if (winBoost) {
        offset = [0, this.bounceY - Math.abs(Math.sin(t * 10)) * sz * 0.048];
      } else {
        offset = [0, this.bounceY + bounce];
      }

      // Dynamic flickering game screen reflection on glasses/front
      glow = 0.11 + 0.08 * Math.sin(t * 12 * fast) + (this.gamePhase === 'clutch' ? 0.07 : 0);
      glowColor = this.gamePhase === 'clutch' ? [0.45, 0.55, 1.0] : [0.22, 0.68, 1.0];
      glowOrigin = [0.46, 0.38];
    } else if (this.activity === 'coding') {
      // Crisp, distortion-free desk typing rhythm + warm lamp glow
      const typingSpeed = this.codePhase === 'bug' ? 2.0 : this.codePhase === 'think' ? 0.25 : 1.0;
      pivot = [0.58, 0.75];
      const isTyping = this.codePhase === 'type' || this.codePhase === 'bug';
      angle =
        this.codePhase === 'think'
          ? Math.sin(t * 1.3) * 0.025
          : Math.sin(t * 3.6 * typingSpeed) * 0.014;
      offset = [0, this.bounceY + (isTyping ? Math.abs(Math.sin(t * 11 * typingSpeed)) * -2.2 : Math.sin(t * 1.8) * 1.2)];

      glow = 0.11 + 0.05 * Math.sin(t * 4.2);
      glowColor = this.codePhase === 'bug' ? [1.0, 0.35, 0.3] : [1.0, 0.78, 0.42];
      glowOrigin = [0.28, 0.38];
    } else if (this.activity === 'lifted') {
      // Pure physics pendulum swing when dragged — crisp figure, zero rubbery limb distortion!
      pivot = [0.5, 0.14];
      angle = this.swingAngle + Math.sin(t * 4.8) * 0.068;
      offset = [0, this.bounceY + Math.sin(t * 9.6) * 2.2];
    } else if (this.activity === 'sleeping') {
      // Calm, cozy sleeping rhythm — zero face distortion!
      pivot = [0.5, 0.85];
      const breathe = Math.sin(t * 1.8);
      angle = Math.sin(t * 0.9) * 0.018;
      offset = [0, this.bounceY + breathe * 2.4];
    } else if (this.activity === 'dodge') {
      pivot = [0.5, 0.88];
      const tilt =
        this.dodgePose === 'left'
          ? -0.09
          : this.dodgePose === 'right'
            ? 0.09
            : Math.sin(t * 3.2) * 0.018;
      angle = tilt;
      offset = [this.dodgeOffsetX, this.bounceY + (this.dodgePose === 'center' ? Math.sin(t * 4.5) * 1.8 : -4)];
    } else if (this.activity === 'hydrate') {
      // Clean 3-beat WeChat-sticker choreography — ZERO face squishing or distortion!
      const cyc = t % 4.6;
      pivot = [0.5, 0.85];

      if (cyc < 2.6) {
        // Subtle natural drinking nod synced with the 3 gulps & real 3D in-cup water drain
        const sipPhase = (cyc / 2.6) * Math.PI * 6;
        angle = -0.015 + Math.sin(sipPhase) * 0.012;
        offset = [0, this.bounceY + Math.sin(sipPhase) * 1.5];
      } else if (cyc < 3.6) {
        // Crisp happy bounce on Frame 7 (crescent smile)
        const p = cyc - 2.6;
        const pop = Math.exp(-p * 5.5) * Math.sin(p * 14.0);
        offset = [0, this.bounceY - Math.max(0, pop) * sz * 0.025];
        angle = Math.sin(t * 3.5) * 0.015;
      } else {
        angle = Math.sin(t * 2.0) * 0.012;
      }
    }

    return { angle, pivot, offset, scale, bones, glow, glowColor, glowOrigin };
  }

  private draw() {
    const gl = this.gl;
    const tex = this.textures.get(this.activity);
    gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (tex) {
      const pose = this.computePose();
      gl.useProgram(this.prog);
      gl.uniform2f(this.u.uView, this.view.w, this.view.h);
      gl.uniform3f(this.u.uStage, this.stage.x, this.stage.y, this.stage.size);
      gl.uniform1f(this.u.uAngle, pose.angle);
      gl.uniform2f(this.u.uPivot, pose.pivot[0], pose.pivot[1]);
      gl.uniform2f(this.u.uOffset, pose.offset[0], pose.offset[1]);
      gl.uniform2f(this.u.uScale, pose.scale[0], pose.scale[1]);
      gl.uniform1f(this.u.uGlow, pose.glow);
      gl.uniform3f(this.u.uGlowColor, ...pose.glowColor);
      gl.uniform2f(this.u.uGlowOrigin, pose.glowOrigin[0], pose.glowOrigin[1]);
      const meta = this.sheetMeta.get(this.activity) ?? { frames: 1, fps: 2.1 };
      const isBust = this.activity === 'sleeping' || this.activity === 'hydrate';
      gl.uniform1f(this.u.uBustFade, isBust ? 1.0 : 0.0);
      gl.uniform1f(this.u.uFrames, meta.frames);
      if (this.activity === 'hydrate' && meta.frames >= 8) {
        // 3-beat crisp WeChat-sticker keyframe choreography (zero ghosting!) + real 3D in-cup water drain!
        const cyc = this.elapsed % 4.6;
        if (cyc < 2.6) {
          // Hold crisp Frame 4 (index 3: cup at lips sipping) while cheeks suck & real 3D water drains!
          gl.uniform1f(this.u.uFrameA, 3);
          gl.uniform1f(this.u.uFrameB, 3);
          gl.uniform1f(this.u.uFrameMix, 0);
          // Smoothly drain water in 3 rhythmic gulps from 0.05 -> 0.92
          const baseDrain = (cyc / 2.6) * 0.88;
          const gulpWave = Math.max(0, Math.sin((cyc / 2.6) * Math.PI * 6)) * 0.05;
          gl.uniform1f(this.u.uWaterDrain, Math.min(0.95, 0.04 + baseDrain + gulpWave));
        } else if (cyc < 3.6) {
          // Crisp snap to Frame 7 (index 6: crescent-eye satisfied smile)
          gl.uniform1f(this.u.uFrameA, 6);
          gl.uniform1f(this.u.uFrameB, 6);
          gl.uniform1f(this.u.uFrameMix, 0);
          gl.uniform1f(this.u.uWaterDrain, 0.0);
        } else {
          // Crisp snap to Frame 8 (index 7: energized big grin)
          gl.uniform1f(this.u.uFrameA, 7);
          gl.uniform1f(this.u.uFrameB, 7);
          gl.uniform1f(this.u.uFrameMix, 0);
          gl.uniform1f(this.u.uWaterDrain, 0.0);
        }
      } else if (this.activity === 'sleeping' && meta.frames === 4) {
        // Cozy 4-beat sleeping skit: drowsy -> peaceful sleep -> sweet dream smile -> snooze "o"
        const cyc = this.elapsed % 7.2;
        const idx = cyc < 1.2 ? 0 : cyc < 3.4 ? 1 : cyc < 5.4 ? 2 : 3;
        gl.uniform1f(this.u.uFrameA, idx);
        gl.uniform1f(this.u.uFrameB, idx);
        gl.uniform1f(this.u.uFrameMix, 0);
        gl.uniform1f(this.u.uWaterDrain, 0.0);
      } else if (this.activity === 'gaming' && meta.frames === 4) {
        // Story-synced 4-frame gaming: left/right alternating play -> clutch furrowed focus -> victory cheer!
        const idx =
          this.gamePhase === 'win'
            ? 3
            : this.gamePhase === 'clutch'
              ? 2
              : Math.floor(this.elapsed * 2.4) % 2;
        gl.uniform1f(this.u.uFrameA, idx);
        gl.uniform1f(this.u.uFrameB, idx);
        gl.uniform1f(this.u.uFrameMix, 0);
        gl.uniform1f(this.u.uWaterDrain, 0.0);
      } else if (this.activity === 'coding' && meta.frames === 4) {
        // Story-synced 4-frame coding: alternating typing hands -> intense debug lean -> fist-pump PASS!
        const idx =
          this.codePhase === 'pass'
            ? 3
            : this.codePhase === 'bug'
              ? Math.floor(this.elapsed * 5.0) % 2 === 0
                ? 2
                : 1
              : this.codePhase === 'think'
                ? 0
                : Math.floor(this.elapsed * 3.4) % 2;
        gl.uniform1f(this.u.uFrameA, idx);
        gl.uniform1f(this.u.uFrameB, idx);
        gl.uniform1f(this.u.uFrameMix, 0);
        gl.uniform1f(this.u.uWaterDrain, 0.0);
      } else if (this.activity === 'dodge' && meta.frames === 4) {
        const idx =
          this.dodgePose === 'left'
            ? 1
            : this.dodgePose === 'right'
              ? 2
              : this.dodgePose === 'taunt'
                ? 3
                : 0;
        gl.uniform1f(this.u.uFrameA, idx);
        gl.uniform1f(this.u.uFrameB, idx);
        gl.uniform1f(this.u.uFrameMix, 0);
        gl.uniform1f(this.u.uWaterDrain, 0.0);
      } else if (meta.frames > 1) {
        const phase = this.elapsed * meta.fps;
        const idxA = Math.floor(phase) % meta.frames;
        const idxB = (idxA + 1) % meta.frames;
        const frac = phase - Math.floor(phase);
        const tGlide = Math.max(0, Math.min(1, (frac - 0.45) / 0.55));
        const smoothMix = tGlide * tGlide * (3 - 2 * tGlide);
        gl.uniform1f(this.u.uFrameA, idxA);
        gl.uniform1f(this.u.uFrameB, idxB);
        gl.uniform1f(this.u.uFrameMix, smoothMix);
        gl.uniform1f(this.u.uWaterDrain, 0.0);
      } else {
        gl.uniform1f(this.u.uFrameA, 0);
        gl.uniform1f(this.u.uFrameB, 0);
        gl.uniform1f(this.u.uFrameMix, 0);
        gl.uniform1f(this.u.uWaterDrain, 0.0);
      }

      const bp = new Float32Array(BONES * 4);
      const bd = new Float32Array(BONES * 2);
      pose.bones.slice(0, BONES).forEach((b, i) => {
        bp.set([b.u, b.v, b.sig, 0], i * 4);
        bd.set([b.dx, b.dy], i * 2);
      });
      gl.uniform4fv(this.u.uBonePos, bp);
      gl.uniform2fv(this.u.uBoneDisp, bd);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(this.u.uTex, 0);
      gl.bindVertexArray(this.vao);
      gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_SHORT, 0);
    }

    // Draw synchronized 2D live scene FX overlay
    const ctx = this.fxCtx;
    ctx.setTransform(this.view.dpr, 0, 0, this.view.dpr, 0, 0);
    ctx.clearRect(0, 0, this.view.w, this.view.h);

    for (const f of this.fxItems) {
      const p = f.life / f.maxLife;
      const alpha = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(f.x, f.y);
      ctx.rotate(f.rot);

      if (f.kind === 'pill') {
        ctx.font = `800 ${f.size}px -apple-system, "PingFang SC", monospace`;
        const w = ctx.measureText(f.text ?? '').width + 12;
        const h = f.size + 8;
        ctx.fillStyle = f.bg ?? 'rgba(15, 23, 42, 0.86)';
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, 8);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = f.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.text ?? '', 0, 0.5);
      } else if (f.kind === 'text') {
        ctx.font = `900 ${f.size}px -apple-system, "PingFang SC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(15,23,42,0.85)';
        ctx.strokeText(f.text ?? '', 0, 0);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text ?? '', 0, 0);
      } else if (f.kind === 'dream') {
        // Cute floating dream cloud bubble
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(0, 0, 16, 0, Math.PI * 2);
        ctx.arc(-11, 3, 10, 0, Math.PI * 2);
        ctx.arc(11, 3, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `${f.size}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.text ?? '', 0, 1);
      } else if (f.kind === 'confetti') {
        ctx.fillStyle = f.color;
        ctx.fillRect(-f.size / 2, -f.size * 0.3, f.size, f.size * 0.6);
      } else {
        ctx.font = `${f.size}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(f.text ?? '', 0, 0);
      }
      ctx.restore();
    }

    // Draw rich pure-code live interactive props per scene (QQ-Pet style!)
    this.drawLiveSceneProps(ctx);
  }

  private drawLiveSceneProps(ctx: CanvasRenderingContext2D) {
    const t = this.elapsed;
    const sz = this.stage.size;

    if (this.activity === 'gaming') {
      // Mini floating Arcade HP Bar HUD above the character
      const hpPos = this.uvToPx(0.5, 0.08);
      const barW = Math.min(116, sz * 0.44);
      const barH = 12;
      const hpRatio =
        this.gamePhase === 'win'
          ? 1
          : this.gamePhase === 'clutch'
            ? 0.22 + 0.12 * Math.sin(t * 10)
            : 0.68 + 0.16 * Math.sin(t * 2.2);

      ctx.save();
      ctx.translate(hpPos.x, hpPos.y);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = this.gamePhase === 'clutch' ? 'rgba(248, 113, 113, 0.85)' : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-barW / 2, -barH / 2, barW, barH, 6);
      ctx.fill();
      ctx.stroke();

      const innerW = (barW - 28) * Math.max(0.08, Math.min(1, hpRatio));
      ctx.fillStyle =
        this.gamePhase === 'win' ? '#facc15' : this.gamePhase === 'clutch' ? '#ef4444' : '#22c55e';
      ctx.beginPath();
      ctx.roundRect(-barW / 2 + 24, -barH / 2 + 2.5, innerW, barH - 5, 3);
      ctx.fill();

      ctx.font = '800 8px monospace';
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('HP', -barW / 2 + 6, 0.5);
      ctx.restore();
    }
  }
}
