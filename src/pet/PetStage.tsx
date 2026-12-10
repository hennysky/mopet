import { useEffect, useRef, useState } from 'react';
import {
  animatedSceneSprites,
  defaultFaces,
  defaultSceneSprites,
  equipLines,
  faceSpeechLines,
  pickRandom,
  releaseFaces,
  rig,
  sceneMeta,
  speechLines,
  toolMeta,
  type BigHeadIdleAction,
  type FaceKey,
  type PetRoute,
  type SceneActivity,
  type ToolMode,
} from './config';
import type { CategorizedLine } from './CopyLibraryModal';
import { FaceEngine } from './engine';
import { getTimeAwareLine, personaMeta, type PersonaId } from './personas';
import type { PomodoroState } from './RadialCompass';
import { SceneAnimator } from './sceneEngine';
import { sfx } from './sound';
import { VfxEngine } from './vfx';

type Props = {
  route: PetRoute;
  tool: ToolMode;
  toolSeq: number;
  scene: SceneActivity;
  petSize: number;
  persona: PersonaId;
  speechFreqMs: number;
  suppressSpeech?: boolean;
  customLines: string[];
  categorizedLines?: CategorizedLine[];
  instantSpeech?: { text: string; seq: number } | null;
  welcomeMessage?: string;
  assetOverrides?: Record<string, string>;
  pomodoro: PomodoroState;
  compassOpen: boolean;
  moveMode?: boolean;
  isDraggingMove?: boolean;
  onStartMoveDrag?: (pointerId: number, screenX: number, screenY: number) => void;
  onSceneChange: (next: SceneActivity) => void;
  onRouteChange: (next: PetRoute) => void;
  onHitCount: () => void;
  onMoveWindowDelta?: (dx: number, dy: number) => void;
  onStationaryHover?: () => void;
  onCancelHoverOpen?: () => void;
  onPointerLeavePet?: () => void;
  onRequestCompass?: () => void;
  onTogglePomodoro?: () => void;
  onDismissAlarm?: () => void;
  onDropTool?: () => void;
  children?: React.ReactNode;
};

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function grabFace(u: number, v: number): FaceKey {
  const side = Math.abs(u - 0.5);
  if (v < rig.hairLine || (side > rig.sides && v < 0.6)) return 'g_ouch';
  if (side > 0.07 && v > 0.44 && v < 0.66) return 'g_squish';
  return 'g_grimace';
}

function formatMMSS(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function PetStage({
  route,
  tool,
  toolSeq,
  scene,
  petSize,
  persona,
  speechFreqMs,
  suppressSpeech,
  customLines,
  categorizedLines = [],
  instantSpeech,
  welcomeMessage,
  assetOverrides,
  pomodoro,
  compassOpen,
  moveMode = false,
  isDraggingMove = false,
  onStartMoveDrag,
  onSceneChange,
  onRouteChange,
  onHitCount,
  onMoveWindowDelta,
  onStationaryHover,
  onCancelHoverOpen,
  onPointerLeavePet,
  onRequestCompass,
  onTogglePomodoro,
  onDismissAlarm,
  onDropTool,
  children,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const vfxCanvasRef = useRef<HTMLCanvasElement>(null);
  const sceneGlRef = useRef<HTMLCanvasElement>(null);
  const sceneFxRef = useRef<HTMLCanvasElement>(null);

  const engineRef = useRef<FaceEngine | null>(null);
  const vfxRef = useRef<VfxEngine | null>(null);
  const sceneEngineRef = useRef<SceneAnimator | null>(null);
  const defaultImagesRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const availableRef = useRef<Set<FaceKey>>(new Set(['base']));

  const routeRef = useRef(route);
  routeRef.current = route;
  const toolRef = useRef(tool);
  toolRef.current = tool;
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const pomodoroRef = useRef(pomodoro);
  pomodoroRef.current = pomodoro;
  const personaRef = useRef(persona);
  personaRef.current = persona;
  const customLinesRef = useRef(customLines);
  customLinesRef.current = customLines;
  const categorizedLinesRef = useRef(categorizedLines);
  categorizedLinesRef.current = categorizedLines;
  const isLiftedRef = useRef(false);
  const prevPersonaRef = useRef<PersonaId>(persona);
  const prevSceneForSpeechRef = useRef<SceneActivity>(scene);

  const [speech, setSpeech] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [bigIdle, setBigIdle] = useState<BigHeadIdleAction>('watch');
  const [isLifted, setIsLifted] = useState(false);
  const [burnLevel, setBurnLevel] = useState(0);
  const [dodgeCount, setDodgeCount] = useState(0);
  const [timerFocus, setTimerFocus] = useState(false);
  const [equipBanner, setEquipBanner] = useState<{ emoji: string; label: string; key: number } | null>(null);
  const [toolCursor, setToolCursor] = useState<{ x: number; y: number; visible: boolean; striking: boolean }>({
    x: 0,
    y: 0,
    visible: false,
    striking: false,
  });

  const speechTimerRef = useRef<number | null>(null);
  const cursorIdleTimerRef = useRef<number | null>(null);
  const lastActivityRef = useRef<number>(performance.now());
  const currentFaceRef = useRef<FaceKey>('base');
  const lastLineByFaceRef = useRef<Partial<Record<FaceKey, string>>>({});
  const lastLiftedLineRef = useRef<string | null>(null);
  const lastLookSpeechAtRef = useRef<number>(0);
  const fireIntervalRef = useRef<number | null>(null);
  const firePosRef = useRef<{ x: number; y: number } | null>(null);
  const prevSceneBeforeLiftRef = useRef<SceneActivity>('coding');
  const lastDodgeAtRef = useRef<number>(0);
  const lastDodgeZoneRef = useRef<'none' | 'left' | 'right'>('none');

  const say = (text: string, duration = 3600) => {
    setSpeech(text);
    if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
    speechTimerRef.current = window.setTimeout(() => setSpeech(null), duration);
  };

  /** Unified Big-Head face switcher: guarantees EVERY face change shows a matched random line! */
  const setFaceWithSpeech = (
    nextFace: FaceKey,
    opts?: { silent?: boolean; throttleLook?: boolean; duration?: number },
  ) => {
    const engine = engineRef.current;
    if (!engine) return;
    const changed = currentFaceRef.current !== nextFace;
    currentFaceRef.current = nextFace;
    engine.setFace(nextFace);
    if (opts?.silent || !changed) return;

    const now = performance.now();
    const isLookFace = nextFace === 'l_left' || nextFace === 'l_right' || nextFace === 'base';
    if (opts?.throttleLook && isLookFace && now - lastLookSpeechAtRef.current < 2600) {
      return;
    }
    if (isLookFace) lastLookSpeechAtRef.current = now;

    const pool = faceSpeechLines[nextFace];
    if (!pool?.length) return;
    const prev = lastLineByFaceRef.current[nextFace] ?? null;
    const line = pickRandom(pool, prev);
    lastLineByFaceRef.current[nextFace] = line;
    say(line, opts?.duration ?? 3600);
  };

  const triggerShake = () => {
    setShaking(false);
    requestAnimationFrame(() => setShaking(true));
    window.setTimeout(() => setShaking(false), 260);
  };

  // Compact transparent padding around pet so it fits cleanly inside 340x336 & sits close to screen top
  const canvasBox = Math.min(330, Math.round(petSize * 1.52));
  const stageOffset = Math.round((canvasBox - petSize) / 2);

  // Initialize Big-Head WebGL2 engine + Weapon VFX + 60fps Multi-Bone Scene Engine
  useEffect(() => {
    const glCanvas = glCanvasRef.current!;
    const vfxCanvas = vfxCanvasRef.current!;
    const sceneGl = sceneGlRef.current!;
    const sceneFx = sceneFxRef.current!;
    let disposed = false;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const vfx = new VfxEngine(vfxCanvas);
    vfxRef.current = vfx;
    vfx.resize(canvasBox, canvasBox, dpr);
    vfx.start();

    const sceneEngine = new SceneAnimator(sceneGl, sceneFx);
    sceneEngineRef.current = sceneEngine;
    sceneEngine.resize(canvasBox, canvasBox, dpr, {
      x: stageOffset - 12,
      y: stageOffset - 12,
      size: petSize + 24,
    });
    sceneEngine.setActivity(sceneRef.current);
    sceneEngine.start();

    (Object.keys(defaultSceneSprites) as SceneActivity[]).forEach((act) => {
      loadImg(defaultSceneSprites[act]).then((img) => {
        if (!disposed && img) sceneEngine.setImage(act, img);
      });
    });

    (async () => {
      const base = await loadImg(defaultFaces.base.src);
      if (disposed || !base) return;
      const images = new Map<string, HTMLImageElement>([['base', base]]);
      defaultImagesRef.current = new Map(images);
      availableRef.current = new Set(['base']);

      const engine = new FaceEngine(glCanvas, images, 'base', '#2f4bf0', false);
      engineRef.current = engine;
      engine.resize(canvasBox, canvasBox, dpr);
      engine.setStage({ x: stageOffset, y: stageOffset, size: petSize });
      engine.start();

      (Object.keys(defaultFaces) as FaceKey[]).forEach((k) => {
        if (k === 'base') return;
        loadImg(defaultFaces[k].src).then((img) => {
          if (disposed || !img) return;
          defaultImagesRef.current.set(k, img);
          availableRef.current.add(k);
          engine.registerImage(k, img);
        });
      });
    })();

    return () => {
      disposed = true;
      vfx.stop();
      sceneEngine.destroy();
      sceneEngineRef.current = null;
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  // Apply persistent client character pack overrides (survives shared engine updates!)
  useEffect(() => {
    if (!assetOverrides || Object.keys(assetOverrides).length === 0) return;
    let cancelled = false;
    (Object.keys(defaultSceneSprites) as SceneActivity[]).forEach((act) => {
      const override = assetOverrides[defaultSceneSprites[act]];
      if (!override) return;
      loadImg(override).then((img) => {
        if (!cancelled && img) sceneEngineRef.current?.setImage(act, img);
      });
    });
    (Object.keys(defaultFaces) as FaceKey[]).forEach((k) => {
      const override = assetOverrides[defaultFaces[k].src];
      if (!override) return;
      loadImg(override).then((img) => {
        if (cancelled || !img) return;
        defaultImagesRef.current.set(k, img);
        availableRef.current.add(k);
        engineRef.current?.registerImage(k, img);
        if (k === 'base' || k === currentFaceRef.current) {
          engineRef.current?.setFace(currentFaceRef.current);
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [assetOverrides]);

  // Sync canvas dimensions on size change
  useEffect(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    engineRef.current?.resize(canvasBox, canvasBox, dpr);
    engineRef.current?.setStage({ x: stageOffset, y: stageOffset, size: petSize });
    vfxRef.current?.resize(canvasBox, canvasBox, dpr);
    sceneEngineRef.current?.resize(canvasBox, canvasBox, dpr, {
      x: stageOffset - 12,
      y: stageOffset - 12,
      size: petSize + 24,
    });
  }, [canvasBox, stageOffset, petSize]);

  const pickSceneLine = (act: SceneActivity, exclude?: string | null) => {
    const userForAct = categorizedLinesRef.current
      .filter((l) => l.category === act)
      .map((l) => l.text);
    if (userForAct.length > 0 && Math.random() < 0.55) {
      return pickRandom(userForAct, exclude);
    }
    return pickRandom(sceneMeta[act].lines, exclude);
  };

  // Sync active scene to 60fps SceneAnimator + speak matching scene line on user switch!
  useEffect(() => {
    sceneEngineRef.current?.setActivity(scene);
    if (scene !== 'dodge') setDodgeCount(0);
    if (prevSceneForSpeechRef.current !== scene) {
      prevSceneForSpeechRef.current = scene;
      if (routeRef.current === 'scene' && scene !== 'lifted') {
        say(`${sceneMeta[scene].emoji} ${pickSceneLine(scene)}`, 3600);
      }
    }
  }, [scene]);

  // Tool Equip Entrance Animation + Character Panic Reaction!
  useEffect(() => {
    if (toolSeq === 0) return;
    const meta = toolMeta[tool];
    setEquipBanner({ emoji: meta.emoji, label: `${meta.label}已装备`, key: toolSeq });
    sfx.playEquip();
    say(equipLines[tool], 2400);
    setTimerFocus(false);
    lastActivityRef.current = performance.now();

    const engine = engineRef.current;
    if (engine) {
      if (tool === 'punch' || tool === 'hammer' || tool === 'fire' || tool === 'tomato') {
        engine.setFace(tool === 'fire' ? 'g_grimace' : 'x_shock');
        engine.poke(0.5, 0.45);
      } else if (tool === 'heal') {
        engine.setFace('base');
      }
    }

    const t = window.setTimeout(() => {
      setEquipBanner((curr) => (curr?.key === toolSeq ? null : curr));
    }, 950);
    return () => window.clearTimeout(t);
  }, [tool, toolSeq]);

  // Immediate joyful preview whenever user adds or clicks a custom line!
  useEffect(() => {
    if (!instantSpeech?.text) return;
    say(instantSpeech.text, 4200);
    sfx.playBoing(0.22);
    if (routeRef.current === 'bighead') {
      engineRef.current?.poke(0.5, 0.5);
      engineRef.current?.setFace('base');
    } else {
      sceneEngineRef.current?.triggerPokeReaction();
    }
  }, [instantSpeech]);

  // Initial welcome greeting from author pet.json!
  useEffect(() => {
    if (!welcomeMessage) return;
    const t = window.setTimeout(() => say(welcomeMessage, 3800), 650);
    return () => window.clearTimeout(t);
  }, [welcomeMessage]);

  // Speak persona greeting ONLY when user actively switches persona (never on drag/lift!)
  useEffect(() => {
    if (prevPersonaRef.current === persona) return;
    prevPersonaRef.current = persona;
    const meta = personaMeta[persona];
    if (meta.lines.length > 0 && !isLiftedRef.current) {
      say(`${meta.emoji} ${pickRandom(meta.lines)}`, 3200);
    }
  }, [persona]);

  // Action-aware periodic speech driven by user's chosen frequency (1m / 5m / 15m / 60m / manual-only)!
  useEffect(() => {
    const meta = personaMeta[persona];
    if (meta.intervalMs <= 0 || speechFreqMs <= 0) return;

    const timer = window.setInterval(() => {
      if (engineRef.current?.held || isLiftedRef.current) return;
      if (routeRef.current === 'scene') {
        const curScene = sceneRef.current;
        if (curScene === 'lifted' || curScene === 'dodge') return;
        if (curScene === 'sleeping') {
          say(pickSceneLine('sleeping'), 3600);
          return;
        }
        if (Math.random() < 0.6) {
          say(pickSceneLine(curScene), 3600);
          return;
        }
      }

      const customPool = customLinesRef.current;
      const useCustom = customPool.length > 0 && Math.random() < 0.5;
      const timeLine =
        !useCustom && (persona === 'chatter' || persona === 'work') && Math.random() < 0.25
          ? getTimeAwareLine()
          : null;
      const line = useCustom
        ? pickRandom(customPool)
        : (timeLine ?? (meta.lines.length ? pickRandom(meta.lines) : null));
      if (!line) return;
      say(line, 3800);

      const engine = engineRef.current;
      if (engine && routeRef.current === 'bighead') {
        if (persona === 'lover') {
          engine.flush = Math.max(engine.flush, 0.42);
          engine.setFace(Math.random() < 0.5 ? 'x_smug' : 'base');
        } else if (persona === 'toxic' || persona === 'study') {
          engine.setFace(Math.random() < 0.5 ? 'x_cross' : 'l_right');
          engine.poke(0.5, 0.48);
        } else if (persona === 'hype') {
          engine.setFace(Math.random() < 0.5 ? 'x_tongue' : 'x_smug');
          engine.poke(0.5, 0.52);
        }
      }
    }, speechFreqMs);

    return () => window.clearInterval(timer);
  }, [persona, speechFreqMs]);

  // Autonomous idle state machine + Pomodoro Auto-Return to Ticking Focus!
  useEffect(() => {
    let lastBigCycle = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const idleMs = now - lastActivityRef.current;
      const engine = engineRef.current;

      if (engine) {
        setBurnLevel(engine.burn);
      }

      // If Pomodoro is running and user hasn't interacted for 6s -> auto-return to Ticking Countdown Focus!
      const pomo = pomodoroRef.current;
      if (pomo.running && !pomo.ringing && idleMs > 6000 && !(engine && engine.held)) {
        setTimerFocus(true);
      } else if (!pomo.running && !pomo.ringing) {
        setTimerFocus(false);
      }

      if (routeRef.current === 'bighead') {
        if (engine && !engine.held && idleMs > 5500 && now - lastBigCycle > 6500) {
          lastBigCycle = now;
          if (pomo.running) {
            setBigIdle('watch');
            setFaceWithSpeech('base', { silent: true });
          } else {
            const pool: BigHeadIdleAction[] = ['hum', 'whistle', 'smug', 'watch', 'sleepy'];
            const next = pickRandom(pool);
            setBigIdle(next);
            if (next === 'hum' || next === 'whistle') {
              setFaceWithSpeech('x_whistle');
            } else if (next === 'smug') {
              setFaceWithSpeech('x_smug');
            } else if (next === 'sleepy') {
              setFaceWithSpeech('x_sleepy');
            } else {
              setFaceWithSpeech('base');
            }
          }
        }
      } else {
        if (!isLifted && !pomo.running) {
          if (idleMs > 65000 && sceneRef.current !== 'sleeping') {
            onSceneChange('sleeping');
            say(pickRandom(sceneMeta.sleeping.lines), 3200);
          } else if (idleMs > 30000 && idleMs <= 65000 && sceneRef.current === 'coding') {
            onSceneChange('gaming');
            say(pickRandom(sceneMeta.gaming.lines), 3000);
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isLifted, onSceneChange]);

  // Eye tracking in Big-Head mode
  useEffect(() => {
    const onWindowMove = (ev: PointerEvent) => {
      if (routeRef.current !== 'bighead') return;
      const engine = engineRef.current;
      const canvas = glCanvasRef.current;
      if (!engine || !canvas || engine.held) return;
      if (performance.now() - lastActivityRef.current > 6000) return;

      const rect = canvas.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      const py = ev.clientY - rect.top;
      const hit = engine.pick(px, py);
      if (hit && Math.hypot(hit.u - rig.nose.x, hit.v - rig.nose.y) < rig.nose.r * 1.45) {
        engine.setGaze(0, 0);
        setFaceWithSpeech('x_cross');
        return;
      }
      const dx = (px - (stageOffset + petSize / 2)) / (petSize * 0.55);
      const dy = (py - (stageOffset + petSize * 0.44)) / (petSize * 0.55);
      engine.setGaze(dx, dy);
      if (dx < -0.75) setFaceWithSpeech('l_left', { throttleLook: true });
      else if (dx > 0.75) setFaceWithSpeech('l_right', { throttleLook: true });
      else setFaceWithSpeech('base', { throttleLook: true });
    };
    window.addEventListener('pointermove', onWindowMove);
    return () => window.removeEventListener('pointermove', onWindowMove);
  }, [petSize, stageOffset]);

  // Desktop ambient sensors: 360° global desktop eye-tracking, typing burst cheer, and Now-Playing song change!
  useEffect(() => {
    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
    if (!isTauri) return;

    const typingLines = [
      '键指如飞呀！这手速妥妥的效率天花板！',
      '键盘都要敲冒烟啦，灵感大爆发中~',
      '噼里啪啦一顿输出，这波进度稳了！',
      '手速拉满！写完这段记得喝口水歇一歇~',
      '专心致志的样子太帅啦，加油冲冲冲！',
    ];
    let lastTypingIdx = -1;
    const unlisteners: (() => void)[] = [];

    import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        unlisteners.push(
          await listen<{ gx: number; gy: number }>('pet-global-gaze', (ev) => {
            const engine = engineRef.current;
            if (!engine || engine.held || routeRef.current !== 'bighead') return;
            const { gx, gy } = ev.payload;
            engine.setGaze(gx, gy);
            if (gx < -0.78) setFaceWithSpeech('l_left', { silent: true });
            else if (gx > 0.78) setFaceWithSpeech('l_right', { silent: true });
            else if (currentFaceRef.current === 'l_left' || currentFaceRef.current === 'l_right') {
              setFaceWithSpeech('base', { silent: true });
            }
          }),
        );

        unlisteners.push(
          await listen<{ keys: number }>('pet-typing-burst', () => {
            let idx = Math.floor(Math.random() * typingLines.length);
            if (idx === lastTypingIdx) idx = (idx + 1) % typingLines.length;
            lastTypingIdx = idx;
            say(`⌨️ ${typingLines[idx]}`, 4200);
            if (routeRef.current === 'bighead' && !engineRef.current?.held) {
              setFaceWithSpeech('x_smug', { silent: true });
            }
          }),
        );

        unlisteners.push(
          await listen<{ title: string; artist: string; app: string; isChange: boolean }>(
            'pet-now-playing',
            (ev) => {
              const { title, artist, isChange } = ev.payload;
              if (!title) return;
              const who = artist ? `${artist} 的 ` : '';
              const msg = isChange
                ? `🎶 切歌啦！正在播放 ${who}《${title}》`
                : `🎵 正在听 ${who}《${title}》，一起摇摆~`;
              say(msg, 5200);
              if (routeRef.current === 'bighead' && !engineRef.current?.held) {
                setBigIdle('hum');
                setFaceWithSpeech('x_whistle', { silent: true });
              }
            },
          ),
        );
      })
      .catch(() => {});

    return () => {
      unlisteners.forEach((fn) => fn());
    };
  }, []);

  const downsRef = useRef<Map<number, { t: number; x: number; y: number; moved: number; u: number; v: number }>>(
    new Map(),
  );
  const liftDragRef = useRef<{ pointerId: number; lastX: number; lastY: number; moved: number } | null>(null);

  const stopFire = () => {
    if (fireIntervalRef.current) {
      window.clearInterval(fireIntervalRef.current);
      fireIntervalRef.current = null;
    }
    firePosRef.current = null;
  };

  const getLocal = (ev: React.PointerEvent) => {
    const rect = glCanvasRef.current!.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  };

  const handlePointerDown = (ev: React.PointerEvent) => {
    lastActivityRef.current = performance.now();
    setTimerFocus(false);
    setBigIdle('watch');
    onCancelHoverOpen?.();

    // Right-click is handled cleanly by onContextMenu to avoid double-toggling the compass
    if (ev.button === 2) {
      ev.preventDefault();
      return;
    }

    // Dedicated Move Mode: left-press anywhere on the pet starts continuous lifted drag!
    if (moveMode && onStartMoveDrag) {
      ev.preventDefault();
      onStartMoveDrag(ev.pointerId, ev.screenX, ev.screenY);
      return;
    }

    // Alt/Option + drag moves window in any mode
    if (ev.altKey) {
      ev.preventDefault();
      (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
      liftDragRef.current = { pointerId: ev.pointerId, lastX: ev.screenX, lastY: ev.screenY, moved: 0 };
      return;
    }

    if (routeRef.current === 'scene') {
      ev.preventDefault();
      // In Dodge Step mode: dodge is triggered purely by mouse hover (no click trigger)
      if (sceneRef.current === 'dodge' && !ev.altKey) {
        return;
      }
      (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
      liftDragRef.current = { pointerId: ev.pointerId, lastX: ev.screenX, lastY: ev.screenY, moved: 0 };
      return;
    }

    const engine = engineRef.current;
    const vfx = vfxRef.current;
    if (!engine || !vfx) return;
    const p = getLocal(ev);
    const hit = engine.pick(p.x, p.y);
    if (!hit) return;

    ev.preventDefault();
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);

    const activeTool = toolRef.current;
    if (activeTool !== 'squish') {
      setToolCursor((c) => ({ ...c, striking: true }));
      window.setTimeout(() => setToolCursor((c) => ({ ...c, striking: false })), 140);
    }
    if (activeTool === 'squish') {
      engine.grab(ev.pointerId, hit.u, hit.v, p.x, p.y);
      downsRef.current.set(ev.pointerId, {
        t: performance.now(),
        x: p.x,
        y: p.y,
        moved: 0,
        u: hit.u,
        v: hit.v,
      });
      setFaceWithSpeech(grabFace(hit.u, hit.v));
      sfx.playSquish();
    } else if (activeTool === 'punch') {
      engine.punch(hit.u, hit.v, 1.05);
      engine.setFace(Math.random() < 0.55 ? 'g_ouch' : 'x_dizzy');
      vfx.spawnPunch(p.x, p.y);
      sfx.playPunch();
      triggerShake();
      onHitCount();
      say(pickRandom(speechLines.punch), 1800);
    } else if (activeTool === 'hammer') {
      engine.squashHead();
      engine.setFace('x_dizzy');
      vfx.spawnHammerBonk(p.x, p.y);
      sfx.playHammerBonk();
      triggerShake();
      onHitCount();
      say(pickRandom(speechLines.hammer), 2200);
    } else if (activeTool === 'tomato') {
      engine.punch(hit.u, hit.v, 0.75);
      engine.setFace(Math.random() < 0.5 ? 'g_grimace' : 'x_shock');
      vfx.spawnTomatoSplat(p.x, p.y);
      sfx.playTomatoSplat();
      triggerShake();
      onHitCount();
      say(pickRandom(speechLines.tomato), 2200);
    } else if (activeTool === 'fire') {
      firePosRef.current = p;
      engine.setFace(Math.random() < 0.5 ? 'g_grimace' : 'x_shock');
      const tickFire = () => {
        if (!firePosRef.current || !engineRef.current || !vfxRef.current) return;
        const fp = firePosRef.current;
        vfxRef.current.spawnFire(fp.x, fp.y);
        const h = engineRef.current.pick(fp.x, fp.y);
        engineRef.current.roast(h?.u ?? 0.5, h?.v ?? 0.5, 0.045);
        sfx.playFireTick();
      };
      tickFire();
      stopFire();
      firePosRef.current = p;
      fireIntervalRef.current = window.setInterval(tickFire, 55);
      onHitCount();
      say(pickRandom(speechLines.fire), 2000);
    } else if (activeTool === 'heal') {
      engine.heal();
      engine.setFace('base');
      vfx.clearSplats();
      vfx.spawnHeal(p.x, p.y);
      sfx.playHeal();
      say(pickRandom(speechLines.heal), 2000);
    }
  };

  const handlePointerMove = (ev: React.PointerEvent) => {
    const p = getLocal(ev);
    const centerDist = Math.hypot(p.x - canvasBox / 2, p.y - canvasBox / 2);
    const overCorePet = centerDist < petSize * 0.56;

    // Hover-triggered Dodge Step: moving mouse over left/right half makes the pet instantly dodge away!
    if (routeRef.current === 'scene' && sceneRef.current === 'dodge' && !compassOpen && !moveMode) {
      if (overCorePet) {
        const zone: 'left' | 'right' = p.x >= canvasBox / 2 ? 'right' : 'left';
        const now = performance.now();
        const zoneChanged = lastDodgeZoneRef.current !== zone;
        if ((zoneChanged && now - lastDodgeAtRef.current > 180) || now - lastDodgeAtRef.current > 420) {
          lastDodgeAtRef.current = now;
          lastDodgeZoneRef.current = zone;
          const dir: 'left' | 'right' = zone === 'right' ? 'left' : 'right';
          const streak = sceneEngineRef.current?.triggerDodge(dir, p) ?? 1;
          setDodgeCount(streak);
          sfx.playDodgeWhoosh();
          onHitCount();
          say(pickSceneLine('dodge'), 2200);
        }
      } else {
        lastDodgeZoneRef.current = 'none';
      }
    }

    // Track floating weapon cursor in Big-Head mode OR poke finger cursor in Dodge Step mode!
    if (routeRef.current === 'bighead' && toolRef.current !== 'squish' && !compassOpen) {
      const over = !!engineRef.current?.pick(p.x, p.y);
      setToolCursor((prev) => ({ ...prev, x: p.x, y: p.y, visible: over }));
      if (cursorIdleTimerRef.current) window.clearTimeout(cursorIdleTimerRef.current);
      if (over) {
        cursorIdleTimerRef.current = window.setTimeout(() => {
          setToolCursor((c) => ({ ...c, visible: false }));
        }, 2200);
      }
    } else if (routeRef.current === 'scene' && sceneRef.current === 'dodge' && !compassOpen) {
      setToolCursor((prev) => ({ ...prev, x: p.x, y: p.y, visible: overCorePet }));
    } else if (toolCursor.visible) {
      setToolCursor((c) => ({ ...c, visible: false }));
    }

    if (liftDragRef.current && liftDragRef.current.pointerId === ev.pointerId) {
      const dx = ev.screenX - liftDragRef.current.lastX;
      const dy = ev.screenY - liftDragRef.current.lastY;
      liftDragRef.current.lastX = ev.screenX;
      liftDragRef.current.lastY = ev.screenY;
      liftDragRef.current.moved += Math.hypot(dx, dy);

      if (liftDragRef.current.moved > 8) {
        if (!isLiftedRef.current) {
          isLiftedRef.current = true;
          setIsLifted(true);
          const liftedLine = pickSceneLine('lifted', lastLiftedLineRef.current);
          lastLiftedLineRef.current = liftedLine;
          say(liftedLine, 3800);
          sfx.playWake();
          if (routeRef.current === 'scene') {
            if (sceneRef.current !== 'lifted') prevSceneBeforeLiftRef.current = sceneRef.current;
            onSceneChange('lifted');
          } else {
            engineRef.current?.setFace('x_shock');
          }
        }
        sceneEngineRef.current?.applyDragImpulse(dx);
        onMoveWindowDelta?.(dx, dy);
      }
      return;
    }

    if (routeRef.current !== 'bighead') return;
    if (toolRef.current === 'fire' && fireIntervalRef.current) {
      firePosRef.current = p;
      return;
    }
    const d = downsRef.current.get(ev.pointerId);
    if (d && engineRef.current) {
      lastActivityRef.current = performance.now();
      d.moved = Math.max(d.moved, Math.hypot(p.x - d.x, p.y - d.y));
      engineRef.current.drag(ev.pointerId, p.x, p.y);
    }
  };

  const handlePointerUp = (ev: React.PointerEvent) => {
    stopFire();

    if (liftDragRef.current && liftDragRef.current.pointerId === ev.pointerId) {
      const wasTap = liftDragRef.current.moved <= 8;
      liftDragRef.current = null;
      if (isLiftedRef.current) {
        isLiftedRef.current = false;
        setIsLifted(false);
        if (routeRef.current === 'scene') {
          const backScene = prevSceneBeforeLiftRef.current === 'lifted' ? 'coding' : prevSceneBeforeLiftRef.current;
          prevSceneForSpeechRef.current = backScene;
          onSceneChange(backScene);
        } else {
          engineRef.current?.setFace('base');
        }
        sfx.playBoing(0.45);
        say('呼… 放稳啦！我继续在这儿乖乖陪着你~', 2800);
        return;
      }
      if (wasTap && routeRef.current === 'scene') {
        sceneEngineRef.current?.triggerPokeReaction();
        if (sceneRef.current === 'sleeping') {
          sfx.playWake();
          say(pickRandom(speechLines.wakeFromSleep), 2400);
          onSceneChange('coding');
        } else {
          sfx.playBoing(0.25);
          say(pickRandom(sceneMeta[sceneRef.current].lines), 2400);
        }
      }
      return;
    }

    const d = downsRef.current.get(ev.pointerId);
    if (!d || !engineRef.current) return;
    downsRef.current.delete(ev.pointerId);
    const stretch = engineRef.current.stretch;
    engineRef.current.release(ev.pointerId);
    lastActivityRef.current = performance.now();

    const tap = performance.now() - d.t < 230 && d.moved < 8;
    if (tap) {
      engineRef.current.poke(d.u, d.v);
      setFaceWithSpeech('x_shock');
      sfx.playBoing(0.2);
    } else {
      sfx.playBoing(stretch);
      onHitCount();
      if (engineRef.current.flush > 0.78) {
        setFaceWithSpeech('x_dizzy');
      } else {
        const next = pickRandom(releaseFaces, currentFaceRef.current);
        setFaceWithSpeech(next);
      }
    }
  };

  const cursorClass = moveMode
    ? isDraggingMove
      ? 'cursor-grabbing'
      : 'cursor-grab'
    : route === 'scene'
      ? scene === 'dodge'
        ? 'cursor-pointer'
        : isLifted
          ? 'cursor-grabbing'
          : 'cursor-grab'
      : tool === 'squish'
        ? 'cursor-grab active:cursor-grabbing'
        : 'cursor-none';

  const bigHeadAnimClass =
    bigIdle === 'hum' || bigIdle === 'whistle' ? 'anim-hum' : 'anim-breathe';

  // Pomodoro circular progress ring math
  const ringRadius = petSize * 0.56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const pomoProgress = pomodoro.totalSec > 0 ? pomodoro.leftSec / pomodoro.totalSec : 0;
  const dashOffset = ringCircumference * (1 - pomoProgress);
  const headAngle = -Math.PI / 2 + pomoProgress * Math.PI * 2;
  const headX = canvasBox / 2 + Math.cos(headAngle) * ringRadius;
  const headY = canvasBox / 2 + Math.sin(headAngle) * ringRadius;

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => {
        e.preventDefault();
        onCancelHoverOpen?.();
        onRequestCompass?.();
      }}
      onPointerLeave={() => {
        onPointerLeavePet?.();
        lastDodgeZoneRef.current = 'none';
        setToolCursor((c) => ({ ...c, visible: false }));
      }}
      style={{ width: canvasBox, height: canvasBox }}
      className={`relative select-none ${shaking ? 'anim-shake' : ''}`}
    >
      {/* Pomodoro Chronograph Focus Ring (subtle 60-tick bezel + glowing orbiting head dot) */}
      {(timerFocus || pomodoro.ringing) && (
        <svg
          width={canvasBox}
          height={canvasBox}
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-500"
        >
          {/* Subtle 60-second watch ticks */}
          {Array.from({ length: 60 }, (_, i) => {
            const a = (Math.PI * 2 * i) / 60 - Math.PI / 2;
            const major = i % 5 === 0;
            const r1 = ringRadius - (major ? 7 : 4);
            const r2 = ringRadius - 1.5;
            return (
              <line
                key={i}
                x1={canvasBox / 2 + Math.cos(a) * r1}
                y1={canvasBox / 2 + Math.sin(a) * r1}
                x2={canvasBox / 2 + Math.cos(a) * r2}
                y2={canvasBox / 2 + Math.sin(a) * r2}
                stroke={major ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)'}
                strokeWidth={major ? 1.4 : 1}
              />
            );
          })}
          <circle
            cx={canvasBox / 2}
            cy={canvasBox / 2}
            r={ringRadius}
            fill="none"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth={3.5}
          />
          <circle
            cx={canvasBox / 2}
            cy={canvasBox / 2}
            r={ringRadius}
            fill="none"
            stroke={pomodoro.ringing ? '#f43f5e' : '#fbbf24'}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${canvasBox / 2} ${canvasBox / 2})`}
            className="transition-[stroke-dashoffset] duration-700 ease-linear"
          />
          {!pomodoro.ringing && pomoProgress > 0 && (
            <circle
              cx={headX}
              cy={headY}
              r={4.5}
              fill="#fef08a"
              className="drop-shadow-[0_0_6px_rgba(251,191,36,0.95)]"
            />
          )}
        </svg>
      )}

      {/* Compact Live Countdown Pill (click to pause/resume directly!) */}
      {(pomodoro.totalSec > 0 || pomodoro.ringing) && (
        <div
          style={{ bottom: Math.max(14, stageOffset - 36) }}
          className="absolute left-1/2 z-40 -translate-x-1/2"
        >
          {pomodoro.ringing ? (
            <button
              onClick={onDismissAlarm}
              className="flex items-center gap-2 whitespace-nowrap rounded-full border border-rose-300/60 bg-slate-950/92 px-4 py-1.5 text-xs font-semibold text-white shadow-[0_0_24px_rgba(244,63,94,0.55)] backdrop-blur-none transition hover:scale-105 hover:border-rose-300"
            >
              <span className="anim-alarm-ring inline-block text-sm">⏰</span>
              <span>时间到，起来喝口水吧</span>
              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                知道了
              </span>
            </button>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                onTogglePomodoro?.();
              }}
              title="点击暂停或继续倒计时"
              className="flex items-center gap-1.5 rounded-full border border-amber-300/35 bg-slate-950/78 px-3 py-1 font-mono text-xs font-semibold text-amber-200 shadow-lg backdrop-blur-md transition hover:border-amber-300/70 hover:bg-slate-900"
            >
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  pomodoro.running ? 'animate-pulse bg-amber-400' : 'bg-slate-400'
                }`}
              />
              <span>{pomodoro.running ? (timerFocus ? '专注倒计时' : '🍅') : '已暂停'}</span>
              <span className="tracking-wider text-white">{formatMMSS(pomodoro.leftSec)}</span>
            </button>
          )}
        </div>
      )}

      {/* Speech Bubble — hidden while onboarding bubble or compass is open so two bubbles NEVER overlap! */}
      {speech && !compassOpen && !suppressSpeech && (
        <div
          style={{ top: Math.max(4, stageOffset - 56) }}
          className="anim-bubble pointer-events-none absolute left-1/2 z-40 min-w-[140px] max-w-[300px] whitespace-normal rounded-2xl border border-amber-200/30 bg-slate-950/92 px-4 py-2 text-center text-[14px] font-medium leading-[1.55] tracking-[0.01em] text-slate-50 shadow-[0_10px_30px_rgba(0,0,0,0.55)] backdrop-blur-none"
        >
          {speech}
          <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b border-amber-200/30 bg-slate-950/92" />
        </div>
      )}

      {/* Tool Equip Entrance Animation Banner */}
      {equipBanner && (
        <div
          key={equipBanner.key}
          className="anim-equip pointer-events-none absolute left-1/2 top-1/2 z-50 flex items-center gap-2 rounded-2xl border border-amber-300/50 bg-slate-950/88 px-4 py-2 text-sm font-bold text-amber-200 shadow-2xl backdrop-blur-md"
        >
          <span className="text-2xl">{equipBanner.emoji}</span>
          <span>{equipBanner.label}</span>
        </div>
      )}

      {/* ROUTE 1: BIG-HEAD DEFORMABLE WEBGL2 CANVAS */}
      <div
        style={{ transform: 'translateZ(0)', willChange: 'transform' }}
        className={`absolute inset-0 transition-opacity duration-200 ${
          route === 'bighead' ? 'opacity-100' : 'pointer-events-none opacity-0'
        } ${bigHeadAnimClass}`}
      >
        <canvas
          ref={glCanvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ width: canvasBox, height: canvasBox }}
          className={`absolute inset-0 touch-none ${cursorClass}`}
        />

        {route === 'bighead' && (bigIdle === 'hum' || bigIdle === 'whistle') && !timerFocus && (
          <div
            style={{ left: stageOffset + petSize * 0.72, top: stageOffset + petSize * 0.14 }}
            className="pointer-events-none absolute z-30 text-amber-300 drop-shadow"
          >
            <span className="anim-note-1 absolute text-lg font-bold">♪</span>
            <span className="anim-note-2 absolute left-3 text-base font-bold text-sky-300">♫</span>
            <span className="anim-note-3 absolute -left-2 text-sm font-bold text-pink-300">♬</span>
          </div>
        )}

        {/* Persona ambient aura (hearts for Lover, sparkles for Hype/Work, bolt for Toxic) */}
        {persona === 'lover' && !compassOpen && (
          <div
            style={{ left: stageOffset + petSize * 0.16, top: stageOffset + petSize * 0.22 }}
            className="pointer-events-none absolute z-30 drop-shadow"
          >
            <span className="anim-note-1 absolute text-base">💖</span>
            <span className="anim-note-2 absolute left-4 top-2 text-sm">💗</span>
            <span className="anim-note-3 absolute -left-2 top-3 text-xs">✨</span>
          </div>
        )}
        {persona === 'hype' && !compassOpen && (
          <div
            style={{ left: stageOffset + petSize * 0.14, top: stageOffset + petSize * 0.20 }}
            className="pointer-events-none absolute z-30 text-amber-300 drop-shadow"
          >
            <span className="anim-note-1 absolute text-base">✨</span>
            <span className="anim-note-2 absolute left-5 top-1 text-sm">🌟</span>
          </div>
        )}

        {route === 'bighead' && burnLevel > 0.35 && (
          <div
            style={{ left: stageOffset + petSize * 0.45, top: stageOffset + petSize * 0.08 }}
            className="pointer-events-none absolute z-30 text-lg opacity-80"
          >
            <span className="anim-zzz-1 absolute">💨</span>
            <span className="anim-zzz-2 absolute left-4">💨</span>
          </div>
        )}
      </div>

      {/* ROUTE 2: 60FPS MULTI-BONE WEBGL2 LIVING SCENE */}
      <div
        onPointerDown={route === 'scene' ? handlePointerDown : undefined}
        onPointerMove={route === 'scene' ? handlePointerMove : undefined}
        onPointerUp={route === 'scene' ? handlePointerUp : undefined}
        onPointerCancel={route === 'scene' ? handlePointerUp : undefined}
        onDoubleClick={
          route === 'scene'
            ? () => {
                onRouteChange('bighead');
                say('切换大头模式！来捏我吧~', 2000);
              }
            : undefined
        }
        className={`absolute inset-0 transition-opacity duration-200 ${
          route === 'scene' ? 'z-20 opacity-100' : 'pointer-events-none opacity-0'
        } ${cursorClass}`}
      >
        <canvas
          ref={sceneGlRef}
          style={{ width: canvasBox, height: canvasBox }}
          className={`absolute inset-0 drop-shadow-[0_14px_22px_rgba(0,0,0,0.45)] ${
            animatedSceneSprites[scene] ? 'opacity-0' : 'opacity-100'
          }`}
        />
        {animatedSceneSprites[scene] && (
          <img
            src={animatedSceneSprites[scene]}
            alt={sceneMeta[scene].label}
            draggable={false}
            style={{
              left: stageOffset - 12,
              top: stageOffset - 12,
              width: petSize + 24,
              height: petSize + 24,
            }}
            className="absolute object-contain drop-shadow-[0_14px_22px_rgba(0,0,0,0.45)]"
          />
        )}
        <canvas
          ref={sceneFxRef}
          style={{ width: canvasBox, height: canvasBox }}
          className="pointer-events-none absolute inset-0 z-10"
        />

        {route === 'scene' && scene === 'sleeping' && (
          <>
            <div
              style={{ left: stageOffset + petSize * 0.72, top: stageOffset + petSize * 0.12 }}
              className="pointer-events-none absolute z-30 font-black text-sky-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]"
            >
              <span className="anim-zzz-1 absolute text-base">Z</span>
              <span className="anim-zzz-2 absolute left-3 -top-2 text-lg">Z</span>
              <span className="anim-zzz-3 absolute left-6 -top-4 text-xl">z</span>
            </div>
            <div
              style={{ left: stageOffset + petSize * 0.52, top: stageOffset + petSize * 0.53 }}
              className="anim-snot pointer-events-none absolute z-30 h-5 w-5 rounded-full border border-white/75 bg-sky-200/45 shadow-inner backdrop-blur-[1px]"
            />
          </>
        )}

        {route === 'scene' && scene === 'hydrate' && (
          <div
            style={{ left: stageOffset + petSize * 0.72, top: stageOffset + petSize * 0.1 }}
            className="pointer-events-none absolute z-30 rounded-full border border-sky-300/40 bg-sky-500/90 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-lg"
          >
            💧 该喝水啦!
          </div>
        )}
      </div>

      {/* 2D Particle & Weapon VFX Canvas (Big-Head mode) */}
      <canvas
        ref={vfxCanvasRef}
        style={{ width: canvasBox, height: canvasBox }}
        className={`pointer-events-none absolute inset-0 z-30 transition-opacity duration-150 ${
          route === 'bighead' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Floating Weapon Cursor when a stress-relief tool is equipped (hidden during compass or timerFocus) */}
      {route === 'bighead' && tool !== 'squish' && toolCursor.visible && !compassOpen && !timerFocus && (
        <div
          style={{
            left: toolCursor.x,
            top: toolCursor.y,
            transform: `translate(-50%, -50%) rotate(${toolCursor.striking ? '-38deg' : '0deg'}) scale(${
              toolCursor.striking ? 1.28 : 1
            })`,
          }}
          className="pointer-events-none absolute z-50 text-3xl drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] transition-transform duration-100"
        >
          {toolMeta[tool].emoji}
        </div>
      )}

      {/* Floating Poke Finger cursor in Dodge Step mode */}
      {route === 'scene' && scene === 'dodge' && toolCursor.visible && !compassOpen && (
        <div
          style={{
            left: toolCursor.x,
            top: toolCursor.y,
            transform: `translate(-50%, -50%) scaleX(${toolCursor.x >= canvasBox / 2 ? -1 : 1})`,
          }}
          className="pointer-events-none absolute z-50 text-3xl drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
        >
          👉
        </div>
      )}

      {/* Explicit "还原" Reset pill in Dodge Step mode */}
      {route === 'scene' && scene === 'dodge' && !compassOpen && !pomodoro.ringing && (
        <div
          style={{ bottom: pomodoro.totalSec > 0 ? Math.max(46, stageOffset - 4) : Math.max(14, stageOffset - 36) }}
          className="absolute left-1/2 z-40 -translate-x-1/2"
        >
          <div className="flex items-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-slate-950/88 py-1 pl-3 pr-1.5 text-xs text-slate-100 shadow-xl backdrop-blur-none">
            <span>⚡ 闪身步</span>
            {dodgeCount > 0 && (
              <span className="font-mono text-[11px] text-sky-300">连闪 {dodgeCount} 次</span>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                sceneEngineRef.current?.resetDodge();
                setDodgeCount(0);
                sfx.playTick();
              }}
              className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 transition hover:bg-white/25 hover:text-white"
            >
              还原
            </button>
          </div>
        </div>
      )}

      {/* Explicit "Put Down Tool" pill whenever a weapon is equipped (hidden while compass is open) */}
      {route === 'bighead' && tool !== 'squish' && !compassOpen && !pomodoro.ringing && (
        <div
          style={{ bottom: pomodoro.totalSec > 0 ? Math.max(46, stageOffset - 4) : Math.max(14, stageOffset - 36) }}
          className="absolute left-1/2 z-40 -translate-x-1/2"
        >
          <div className="flex items-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-slate-950/86 py-1 pl-3 pr-1.5 text-xs text-slate-100 shadow-xl backdrop-blur-none">
            <span>{toolMeta[tool].emoji}</span>
            <span className="font-medium">{toolMeta[tool].label}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDropTool?.();
              }}
              className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 transition hover:bg-white/25 hover:text-white"
            >
              放下
            </button>
          </div>
        </div>
      )}

      {/* Radial Compass Overlay slot */}
      {children}
    </div>
  );
}
