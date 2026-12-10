import { useEffect, useRef, useState } from 'react';
import {
  sceneMeta,
  toolMeta,
  type PetRoute,
  type SceneActivity,
  type ToolMode,
} from './config';
import {
  personaMeta,
  speechFreqMeta,
  type PersonaId,
  type SpeechFreqId,
} from './personas';
import { sfx } from './sound';

export type PomodoroState = {
  totalSec: number;
  leftSec: number;
  running: boolean;
  ringing: boolean;
};

type CompassLevel = 'root' | 'persona' | 'timer' | 'settings';
type SettingsSub = 'none' | 'freq' | 'size' | 'copy';

type CompassNode = {
  id: string;
  emoji: string;
  label: string;
  active?: boolean;
  onClick: () => void;
};

type Props = {
  open: boolean;
  petSize: number;
  minSize: number;
  maxSize: number;
  route: PetRoute;
  tool: ToolMode;
  scene: SceneActivity;
  persona: PersonaId;
  speechFreq: SpeechFreqId;
  userLines: string[];
  authorSignature: string;
  appVersion: string;
  pomodoro: PomodoroState;
  muted: boolean;
  hits: number;
  rankLabel: string;
  onSelectRoute: (r: PetRoute) => void;
  onSelectTool: (t: ToolMode) => void;
  onSelectScene: (s: SceneActivity) => void;
  onSelectPersona: (p: PersonaId) => void;
  onSelectSpeechFreq: (f: SpeechFreqId) => void;
  onAddUserLine: (line: string) => void;
  onPreviewLine: (line: string) => void;
  onRemoveUserLine: (idx: number) => void;
  onStartPomodoro: (mins: number) => void;
  onTogglePomodoro: () => void;
  onStopPomodoro: () => void;
  onToggleMute: () => void;
  onChangeSize: (px: number) => void;
  onOpenGuide: () => void;
  onOpenCopyLibrary: () => void;
  onOpenFeedback: (tab?: 'feedback' | 'about') => void;
  onOpenRedeem: () => void;
  onHideToTray: () => void;
  onCheckUpdate: () => void;
  onEnterMoveMode?: () => void;
  onClose: () => void;
  onPointerEnterCompass: () => void;
  onPointerLeaveCompass: () => void;
};

const LEVEL_TITLE: Record<CompassLevel, string> = {
  root: '',
  persona: '陪伴模式',
  timer: '定闹钟',
  settings: '设置',
};

export function RadialCompass({
  open,
  petSize,
  minSize,
  maxSize,
  route,
  tool,
  scene,
  persona,
  speechFreq,
  userLines,
  authorSignature,
  appVersion,
  pomodoro,
  muted,
  hits,
  rankLabel,
  onSelectRoute,
  onSelectTool,
  onSelectScene,
  onSelectPersona,
  onSelectSpeechFreq,
  onAddUserLine,
  onPreviewLine,
  onRemoveUserLine,
  onStartPomodoro,
  onTogglePomodoro,
  onStopPomodoro,
  onToggleMute,
  onChangeSize,
  onOpenGuide,
  onOpenCopyLibrary,
  onOpenFeedback,
  onOpenRedeem,
  onHideToTray,
  onCheckUpdate,
  onEnterMoveMode,
  onClose,
  onPointerEnterCompass,
  onPointerLeaveCompass,
}: Props) {
  const [level, setLevel] = useState<CompassLevel>('root');
  const [settingsSub, setSettingsSub] = useState<SettingsSub>('none');
  const [draftLine, setDraftLine] = useState('');
  const [customMins, setCustomMins] = useState('15');
  const guardUntilRef = useRef<number>(0);

  useEffect(() => {
    if (!open) {
      const t = window.setTimeout(() => {
        setLevel('root');
        setSettingsSub('none');
      }, 210);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const switchLevel = (next: CompassLevel) => {
    sfx.playTick();
    guardUntilRef.current = performance.now() + 180;
    setSettingsSub('none');
    setLevel(next);
  };

  const runGuarded = (fn: () => void) => {
    if (performance.now() < guardUntilRef.current) return;
    sfx.playTick();
    fn();
  };

  const radius = Math.min(112, Math.max(90, Math.round(petSize * 0.53)));
  const hitDiameter = radius * 2 + 72;
  const sizePercent = Math.round((petSize / 210) * 100);

  let nodes: CompassNode[] = [];

  if (level === 'root') {
    // Level 1: Direct 1-click access to all Big-Head tools OR Living Scene actions + Switch + Move + Settings!
    if (route === 'bighead') {
      nodes = [
        {
          id: 't-punch',
          emoji: toolMeta.punch.emoji,
          label: toolMeta.punch.label,
          active: tool === 'punch',
          onClick: () => {
            onSelectTool(tool === 'punch' ? 'squish' : 'punch');
            onClose();
          },
        },
        {
          id: 't-hammer',
          emoji: toolMeta.hammer.emoji,
          label: toolMeta.hammer.label,
          active: tool === 'hammer',
          onClick: () => {
            onSelectTool(tool === 'hammer' ? 'squish' : 'hammer');
            onClose();
          },
        },
        {
          id: 't-tomato',
          emoji: toolMeta.tomato.emoji,
          label: toolMeta.tomato.label,
          active: tool === 'tomato',
          onClick: () => {
            onSelectTool(tool === 'tomato' ? 'squish' : 'tomato');
            onClose();
          },
        },
        {
          id: 't-fire',
          emoji: toolMeta.fire.emoji,
          label: toolMeta.fire.label,
          active: tool === 'fire',
          onClick: () => {
            onSelectTool(tool === 'fire' ? 'squish' : 'fire');
            onClose();
          },
        },
        {
          id: 't-heal',
          emoji: toolMeta.heal.emoji,
          label: toolMeta.heal.label,
          active: tool === 'heal',
          onClick: () => {
            onSelectTool(tool === 'heal' ? 'squish' : 'heal');
            onClose();
          },
        },
        {
          id: 'root-switch',
          emoji: '🪑',
          label: '切场景',
          onClick: () => {
            onSelectRoute('scene');
            onClose();
          },
        },
        {
          id: 'root-move',
          emoji: '✥',
          label: '挪位置',
          onClick: () => {
            onClose();
            onEnterMoveMode?.();
          },
        },
        {
          id: 'root-settings',
          emoji: '⚙️',
          label: '设置',
          onClick: () => switchLevel('settings'),
        },
      ];
    } else {
      const sceneList: SceneActivity[] = ['coding', 'gaming', 'sleeping', 'hydrate', 'dodge'];
      nodes = [
        ...sceneList.map((s) => ({
          id: `s-${s}`,
          emoji: sceneMeta[s].emoji,
          label: sceneMeta[s].label,
          active: scene === s,
          onClick: () => {
            onSelectScene(s);
            onClose();
          },
        })),
        {
          id: 'root-switch',
          emoji: '🎭',
          label: '切大头',
          onClick: () => {
            onSelectRoute('bighead');
            onClose();
          },
        },
        {
          id: 'root-move',
          emoji: '✥',
          label: '挪位置',
          onClick: () => {
            onClose();
            onEnterMoveMode?.();
          },
        },
        {
          id: 'root-settings',
          emoji: '⚙️',
          label: '设置',
          onClick: () => switchLevel('settings'),
        },
      ];
    }
  } else if (level === 'persona') {
    nodes = (Object.keys(personaMeta) as PersonaId[]).map((pid) => ({
      id: `p-${pid}`,
      emoji: personaMeta[pid].emoji,
      label: personaMeta[pid].label,
      active: persona === pid,
      onClick: () => {
        onSelectPersona(pid);
        onClose();
      },
    }));
  } else if (level === 'timer') {
    nodes = [
      {
        id: 't-1',
        emoji: '⚡',
        label: '1分钟',
        onClick: () => {
          onStartPomodoro(1);
          onClose();
        },
      },
      {
        id: 't-5',
        emoji: '☕',
        label: '5分钟',
        onClick: () => {
          onStartPomodoro(5);
          onClose();
        },
      },
      {
        id: 't-25',
        emoji: '🍅',
        label: '25分钟',
        onClick: () => {
          onStartPomodoro(25);
          onClose();
        },
      },
      {
        id: 't-45',
        emoji: '🔥',
        label: '45分钟',
        onClick: () => {
          onStartPomodoro(45);
          onClose();
        },
      },
    ];
    if (pomodoro.totalSec > 0) {
      nodes.push(
        {
          id: 't-toggle',
          emoji: pomodoro.running ? '⏸️' : '▶️',
          label: pomodoro.running ? '暂停' : '继续',
          active: !pomodoro.running,
          onClick: () => onTogglePomodoro(),
        },
        {
          id: 't-stop',
          emoji: '⏹️',
          label: '关闭',
          onClick: () => {
            onStopPomodoro();
            switchLevel('root');
          },
        },
      );
    }
  } else if (level === 'settings') {
    nodes = [
      {
        id: 's-persona',
        emoji: personaMeta[persona].emoji,
        label: personaMeta[persona].label,
        active: true,
        onClick: () => switchLevel('persona'),
      },
      {
        id: 's-timer',
        emoji: pomodoro.running ? '⏱️' : '🍅',
        label: pomodoro.running ? '闹钟中' : '定闹钟',
        active: pomodoro.running || pomodoro.ringing,
        onClick: () => switchLevel('timer'),
      },
      {
        id: 's-freq',
        emoji: '💬',
        label: speechFreqMeta[speechFreq].short,
        active: settingsSub === 'freq',
        onClick: () => setSettingsSub((cur) => (cur === 'freq' ? 'none' : 'freq')),
      },
      {
        id: 's-copy',
        emoji: '✍️',
        label: '台词',
        active: settingsSub === 'copy',
        onClick: () => setSettingsSub((cur) => (cur === 'copy' ? 'none' : 'copy')),
      },
      {
        id: 's-size',
        emoji: '📏',
        label: '大小',
        active: settingsSub === 'size',
        onClick: () => setSettingsSub((cur) => (cur === 'size' ? 'none' : 'size')),
      },
      {
        id: 's-mute',
        emoji: muted ? '🔇' : '🔊',
        label: muted ? '静音' : '音效',
        active: !muted,
        onClick: () => onToggleMute(),
      },
      {
        id: 's-feedback',
        emoji: '💌',
        label: '反馈/作者',
        onClick: () => {
          onOpenFeedback('feedback');
          onClose();
        },
      },
      {
        id: 's-hide',
        emoji: '🙈',
        label: '隐藏托盘',
        onClick: () => {
          onClose();
          onHideToTray();
        },
      },
    ];
  }

  const handleSubmitLine = () => {
    const trimmed = draftLine.trim();
    if (!trimmed) return;
    onAddUserLine(trimmed);
    setDraftLine('');
    onClose();
  };

  // Compact top-right corner close badge tucked cleanly between 12 and 1:30 o'clock (never overlaps 8-node ring!)
  const closeAngle = -Math.PI / 7.5;
  const closeDist = radius + 34;
  const closeX = Math.cos(closeAngle) * closeDist;
  const closeY = Math.sin(closeAngle) * closeDist;

  const hasSubPanel =
    level === 'timer' || (level === 'settings' && settingsSub !== 'none');

  return (
    <div
      onPointerDown={(e) => {
        if (open) e.stopPropagation();
      }}
      className="pointer-events-none absolute inset-0 z-40"
    >
      <div
        onPointerEnter={open ? onPointerEnterCompass : undefined}
        onPointerLeave={open ? onPointerLeaveCompass : undefined}
        onPointerDown={(e) => {
          if (open) e.stopPropagation();
        }}
        style={{
          width: hitDiameter,
          height: hitDiameter,
        }}
        className={`${
          open ? 'pointer-events-auto' : 'pointer-events-none'
        } absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full`}
      >
        {/* Flower Halo Ring — blooms smoothly out from center and folds back in (zero backdrop-blur for WKWebView) */}
        <div
          style={{
            width: radius * 2,
            height: radius * 2,
            transform: open
              ? 'translate3d(-50%, -50%, 0) scale(1) rotate(0deg)'
              : 'translate3d(-50%, -50%, 0) scale(0.24) rotate(-24deg)',
            opacity: open ? 1 : 0,
            transition: open
              ? 'transform 340ms cubic-bezier(0.34, 1.32, 0.64, 1), opacity 220ms ease-out'
              : 'transform 190ms cubic-bezier(0.4, 0, 0.2, 1), opacity 160ms ease-in',
          }}
          className={`pointer-events-none absolute left-1/2 top-1/2 rounded-full border ${
            level === 'root'
              ? 'border-white/25 bg-[#0d111a]/22 shadow-[0_0_28px_rgba(15,23,42,0.32)]'
              : 'border-amber-300/45 bg-[#0d111a]/42 shadow-[0_0_36px_rgba(15,23,42,0.48)]'
          }`}
        />

        {/* Compact corner Close button — blooms out from center */}
        <button
          type="button"
          title="关闭罗盘"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          style={{
            left: '50%',
            top: '50%',
            transform: open
              ? `translate3d(calc(-50% + ${closeX.toFixed(1)}px), calc(-50% + ${closeY.toFixed(1)}px), 0) scale(1)`
              : 'translate3d(-50%, -50%, 0) scale(0.2)',
            opacity: open ? 1 : 0,
            transition: open
              ? 'transform 320ms cubic-bezier(0.34, 1.38, 0.64, 1) 120ms, opacity 200ms ease-out 100ms'
              : 'transform 160ms cubic-bezier(0.4, 0, 0.2, 1), opacity 140ms ease-in',
          }}
          className={`${
            open ? 'pointer-events-auto' : 'pointer-events-none'
          } absolute z-50 flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-[#0f1420]/94 text-xs font-bold text-slate-300 shadow-lg hover:border-rose-300/70 hover:text-white active:scale-95`}
        >
          ✕
        </button>

        {/* Center Back Button ONLY on Level 2 */}
        {level !== 'root' && (
          <button
            key={`back-${level}`}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              runGuarded(() => switchLevel('root'));
            }}
            style={{
              left: '50%',
              top: '50%',
              transform: open
                ? 'translate3d(-50%, -50%, 0) scale(1)'
                : 'translate3d(-50%, -50%, 0) scale(0.25)',
              opacity: open ? 1 : 0,
              transition: open
                ? 'transform 260ms cubic-bezier(0.34, 1.4, 0.64, 1), opacity 180ms ease-out'
                : 'transform 160ms ease-in, opacity 140ms ease-in',
            }}
            className={`${
              open ? 'pointer-events-auto' : 'pointer-events-none'
            } absolute z-50 flex h-[54px] w-[54px] flex-col items-center justify-center rounded-full border border-white/35 bg-[#0f1420]/95 text-white shadow-2xl hover:border-amber-300/75`}
          >
            <span className="text-base leading-none">↩️</span>
            <span className="mt-0.5 text-[10px] font-bold leading-none text-amber-200">返回</span>
            <span className="mt-0.5 text-[7px] leading-none text-slate-400">
              {LEVEL_TITLE[level]}
            </span>
          </button>
        )}

        {/* Radial Flower-Bloom Petal Nodes */}
        {nodes.map((node, i) => {
          const angle = (Math.PI * 2 * i) / nodes.length - Math.PI / 2;
          const x = Math.cos(angle) * radius;
          const y = Math.sin(angle) * radius;
          const petalStyle = {
            left: '50%',
            top: '50%',
            transform: open
              ? `translate3d(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px), 0) scale(1) rotate(0deg)`
              : 'translate3d(-50%, -50%, 0) scale(0.2) rotate(-22deg)',
            opacity: open ? 1 : 0,
            transition: open
              ? `transform 340ms cubic-bezier(0.34, 1.42, 0.64, 1) ${i * 26}ms, opacity 200ms ease-out ${i * 22}ms, background-color 150ms, border-color 150ms`
              : 'transform 180ms cubic-bezier(0.4, 0, 0.2, 1), opacity 140ms ease-in',
          };

          return (
            <button
              key={`${level}-${node.id}`}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                runGuarded(node.onClick);
              }}
              style={petalStyle}
              className={`${
                open ? 'pointer-events-auto' : 'pointer-events-none'
              } absolute flex h-[52px] w-[52px] flex-col items-center justify-center rounded-full border text-center shadow-xl ${
                node.active
                  ? 'border-amber-300/85 bg-white text-slate-950 shadow-amber-400/30'
                  : 'border-white/25 bg-[#0f1420]/94 text-white hover:border-white/55 hover:bg-slate-900'
              }`}
            >
              <span className="text-base leading-none">{node.emoji}</span>
              <span className="mt-1 text-[9px] font-semibold leading-none tracking-tight opacity-95">
                {node.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Bottom Floating Sub-Panel pinned cleanly inside compact 360x410 window */}
      {open && (hasSubPanel || level === 'settings') && (
        <div
          onPointerEnter={onPointerEnterCompass}
          onPointerLeave={onPointerLeaveCompass}
          onPointerDown={(e) => e.stopPropagation()}
          className="pointer-events-auto fixed bottom-2 left-1/2 z-50 flex max-w-[344px] -translate-x-1/2 flex-col items-center gap-1"
        >
          {level === 'timer' && (
            <div className="flex items-center gap-1.5 whitespace-nowrap rounded-2xl border border-white/20 bg-slate-950/94 px-3 py-2 text-xs text-white shadow-2xl bg-[#0f1420]/95">
              <span className="text-[11px] text-slate-300">自定义</span>
              <input
                type="number"
                min={1}
                max={180}
                value={customMins}
                onChange={(e) => setCustomMins(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const val = Math.max(1, Math.min(180, Math.round(Number(customMins) || 0)));
                    if (val > 0) {
                      onStartPomodoro(val);
                      onClose();
                    }
                  }
                }}
                className="w-14 rounded-xl border border-white/15 bg-white/10 px-2 py-1 text-center font-mono text-xs text-amber-200 outline-none focus:border-amber-400"
              />
              <span className="text-[11px] text-slate-300">分钟</span>
              <button
                type="button"
                onClick={() => {
                  const val = Math.max(1, Math.min(180, Math.round(Number(customMins) || 0)));
                  if (val > 0) {
                    onStartPomodoro(val);
                    onClose();
                  }
                }}
                className="rounded-xl bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:bg-amber-300"
              >
                开始
              </button>
            </div>
          )}

          {level === 'settings' && settingsSub === 'freq' && (
            <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/20 bg-slate-950/94 px-3.5 py-2.5 text-xs text-white shadow-2xl bg-[#0f1420]/95">
              <div className="text-[11px] text-slate-300">
                主动冒泡频率：<span className="font-semibold text-amber-200">{speechFreqMeta[speechFreq].label}</span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5 whitespace-nowrap">
                {(Object.keys(speechFreqMeta) as SpeechFreqId[]).map((fid) => {
                  const active = speechFreq === fid;
                  return (
                    <button
                      key={fid}
                      type="button"
                      onClick={() => {
                        sfx.playTick();
                        onSelectSpeechFreq(fid);
                      }}
                      className={`rounded-xl px-2.5 py-1 text-[11px] font-medium transition ${
                        active
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20'
                      }`}
                    >
                      {speechFreqMeta[fid].short}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {level === 'settings' && settingsSub === 'copy' && (
            <div className="flex w-[310px] flex-col gap-2 rounded-2xl border border-white/20 bg-slate-950/94 p-3 text-xs text-white shadow-2xl bg-[#0f1420]/95">
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={draftLine}
                  onChange={(e) => setDraftLine(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSubmitLine();
                  }}
                  placeholder="输入专属台词，回车添加…"
                  className="flex-1 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-white placeholder-slate-400 outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleSubmitLine}
                  className="rounded-xl bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-amber-300"
                >
                  添加
                </button>
              </div>
              <div className="flex items-center justify-between pt-0.5 text-[10px] text-slate-400">
                <span>{userLines.length > 0 ? `已有 ${userLines.length} 条专属台词` : '添加后立刻念给你听'}</span>
                <button
                  type="button"
                  onClick={() => {
                    onOpenCopyLibrary();
                    onClose();
                  }}
                  className="rounded-lg bg-white/10 px-2 py-0.5 font-medium text-amber-200 transition hover:bg-white/20"
                >
                  📚 查看/编辑词库
                </button>
              </div>
              {userLines.length > 0 ? (
                <div className="flex max-h-20 flex-wrap gap-1 overflow-y-auto">
                  {userLines.map((line, idx) => (
                    <span
                      key={`${line}-${idx}`}
                      className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-0.5 text-[10px] text-amber-100"
                    >
                      <button
                      type="button"
                      title="点我立刻让小人说一遍"
                      onClick={() => {
                        onPreviewLine(line);
                        onClose();
                      }}
                      className="max-w-[180px] truncate text-left hover:text-amber-300"
                    >
                      {line}
                    </button>
                      <button
                        type="button"
                        onClick={() => onRemoveUserLine(idx)}
                        className="text-slate-400 hover:text-rose-300"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-center text-[10px] text-slate-400">
                  添加后会穿插在日常气泡里说出（已自动保存）
                </div>
              )}
            </div>
          )}

          {level === 'settings' && settingsSub === 'size' && (
            <div className="flex items-center gap-2.5 whitespace-nowrap rounded-2xl border border-white/20 bg-slate-950/94 px-3.5 py-2 text-xs text-white shadow-2xl bg-[#0f1420]/95">
              <span className="text-[11px] text-slate-300">小</span>
              <input
                type="range"
                min={minSize}
                max={maxSize}
                step={2}
                value={petSize}
                onChange={(e) => onChangeSize(Number(e.target.value))}
                className="h-1.5 w-32 cursor-pointer accent-amber-400"
              />
              <span className="text-[11px] text-slate-300">大</span>
              <span className="w-10 text-right font-mono text-[11px] text-amber-300">
                {sizePercent}%
              </span>
              <button
                type="button"
                onClick={() => onChangeSize(210)}
                className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-white/20"
              >
                重置
              </button>
            </div>
          )}

          {level === 'settings' && (
            <div className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 bg-[#0f1420]/95 px-2.5 py-1 text-[10px] text-slate-300 shadow-lg">
              <span className="font-mono text-slate-400">v{appVersion}</span>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                onClick={() => {
                  onOpenRedeem();
                  onClose();
                }}
                className="font-semibold text-amber-200 transition hover:text-amber-100"
              >
                🎁 换装
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                onClick={() => {
                  onOpenGuide();
                  onClose();
                }}
                className="font-medium text-slate-200 transition hover:text-amber-200"
              >
                📖 说明
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                onClick={() => {
                  onCheckUpdate();
                  onClose();
                }}
                className="font-medium text-slate-200 transition hover:text-amber-200"
              >
                🔄 更新
              </button>
              <span className="text-slate-600">·</span>
              <button
                type="button"
                onClick={() => {
                  onOpenFeedback('about');
                  onClose();
                }}
                className="font-semibold text-amber-300 transition hover:text-amber-200"
              >
                👋 作者
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
