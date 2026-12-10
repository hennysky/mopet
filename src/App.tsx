import { useEffect, useRef, useState } from 'react';
import { ActivationGate } from './pet/ActivationGate';
import {
  pickRandom,
  sceneMeta,
  type PetRoute,
  type SceneActivity,
  type ToolMode,
} from './pet/config';
import {
  CopyLibraryModal,
  type CategorizedLine,
  type CopyCategory,
} from './pet/CopyLibraryModal';
import {
  FeedbackAboutModal,
  openExternalUrl,
  type FeedbackTab,
} from './pet/FeedbackAboutModal';
import { GuideModal } from './pet/GuideModal';
import { resolveCharacterPack, type AssetOverrides } from './pet/packStore';
import {
  defaultAuthorConfig,
  loadAuthorPetConfig,
  speechFreqMeta,
  type AuthorPetConfig,
  type PersonaId,
  type SpeechFreqId,
} from './pet/personas';
import { PetStage } from './pet/PetStage';
import { RadialCompass, type PomodoroState } from './pet/RadialCompass';
import { RedeemCodeModal } from './pet/RedeemCodeModal';
import { sfx } from './pet/sound';
import { UpdateModal } from './pet/UpdateModal';
import { checkForUpdate, type UpdateInfo } from './pet/updater';

const MIN_PET_SIZE = 140;
const MAX_PET_SIZE = 260;
const DEFAULT_PET_SIZE = 210;

const STORAGE_KEY = 'squishpet_prefs_v3';
const ONBOARDED_KEY = 'squishpet_onboarded_v1';

type SavedPrefs = {
  petSize?: number;
  muted?: boolean;
  hits?: number;
  persona?: PersonaId;
  speechFreq?: SpeechFreqId;
  userLines?: (string | CategorizedLine)[];
};

function normalizeUserLines(raw?: (string | CategorizedLine)[]): CategorizedLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, i) =>
      typeof item === 'string'
        ? { id: `legacy-${i}-${item.slice(0, 8)}`, category: 'general' as CopyCategory, text: item }
        : item,
    )
    .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0);
}

function readPrefs(): SavedPrefs {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as SavedPrefs;
  } catch {
    return {};
  }
}

function getRankLabel(hits: number) {
  if (hits >= 150) return '暴走打工魂';
  if (hits >= 80) return '桌宠克星';
  if (hits >= 30) return '解压大师';
  if (hits >= 10) return '捏脸熟手';
  return '摸鱼萌新';
}

export function App() {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const saved = useRef(readPrefs()).current;

  const [authorConfig, setAuthorConfig] = useState<AuthorPetConfig>(defaultAuthorConfig);
  const [bundledConfig, setBundledConfig] = useState<AuthorPetConfig>(defaultAuthorConfig);
  const [assetOverrides, setAssetOverrides] = useState<AssetOverrides>({});
  const [redeemModalOpen, setRedeemModalOpen] = useState(false);
  const [activated, setActivated] = useState(true);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const [updateBubbleDismissed, setUpdateBubbleDismissed] = useState(false);
  const [route, setRoute] = useState<PetRoute>('bighead');
  const [tool, setTool] = useState<ToolMode>('squish');
  const [toolSeq, setToolSeq] = useState(0);
  const [scene, setScene] = useState<SceneActivity>('coding');
  const [persona, setPersona] = useState<PersonaId>(saved.persona ?? 'work');
  const [speechFreq, setSpeechFreq] = useState<SpeechFreqId>(saved.speechFreq ?? '5m');
  const [userLines, setUserLines] = useState<CategorizedLine[]>(() => normalizeUserLines(saved.userLines));
  const [instantSpeech, setInstantSpeech] = useState<{ text: string; seq: number } | null>(null);
  const [petSize, setPetSize] = useState<number>(
    Math.min(MAX_PET_SIZE, Math.max(MIN_PET_SIZE, saved.petSize ?? DEFAULT_PET_SIZE)),
  );
  const [muted, setMuted] = useState<boolean>(saved.muted ?? false);
  const [hits, setHits] = useState<number>(saved.hits ?? 0);
  const [showOnboardingBubble, setShowOnboardingBubble] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ONBOARDED_KEY) !== '1';
    } catch {
      return true;
    }
  });
  const [guideOpen, setGuideOpen] = useState(false);
  const [copyLibraryOpen, setCopyLibraryOpen] = useState(false);
  const [feedbackModal, setFeedbackModal] = useState<{ open: boolean; tab: FeedbackTab }>({
    open: false,
    tab: 'feedback',
  });

  const [compassOpen, setCompassOpen] = useState(false);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);

  const [pomodoro, setPomodoro] = useState<PomodoroState>({
    totalSec: 0,
    leftSec: 0,
    running: false,
    ringing: false,
  });

  const [previewPos, setPreviewPos] = useState({ x: 0, y: 0 });
  const [moveMode, setMoveMode] = useState(false);
  const [isDraggingMove, setIsDraggingMove] = useState(false);
  const preMoveStateRef = useRef<{ route: PetRoute; scene: SceneActivity } | null>(null);

  const handleEnterMoveMode = () => {
    clearCompassTimers();
    setCompassOpen(false);
    setMoveMode(true);
    sfx.playTick();
  };

  const handleExitMoveMode = () => {
    setMoveMode(false);
    setIsDraggingMove(false);
    handleEndMovePet();
    sfx.playBoing(0.3);
    setInstantSpeech((prev) => ({ text: '呼… 放稳啦！我就乖乖待在这儿陪着你~', seq: (prev?.seq ?? 0) + 1 }));
  };

  const handleStartMovePet = (pointerId: number, startScreenX: number, startScreenY: number) => {
    if (!preMoveStateRef.current) {
      preMoveStateRef.current = { route, scene };
    }
    clearCompassTimers();
    setCompassOpen(false);
    setIsDraggingMove(true);
    setRoute('scene');
    setScene('lifted');
    sfx.playWake();
    const liftedLine = pickRandom(sceneMeta.lifted.lines);
    setInstantSpeech((prev) => ({ text: liftedLine, seq: (prev?.seq ?? 0) + 1 }));

    // Continuous window-level drag tracking using screenX/screenY so the lifted
    // dangling animation stays alive for the ENTIRE drag until mouse release!
    let lastX = startScreenX;
    let lastY = startScreenY;
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const dx = ev.screenX - lastX;
      const dy = ev.screenY - lastY;
      lastX = ev.screenX;
      lastY = ev.screenY;
      if (dx !== 0 || dy !== 0) {
        handleMoveWindowDelta(dx, dy);
      }
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setIsDraggingMove(false);
      handleEndMovePet();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleEndMovePet = () => {
    const prev = preMoveStateRef.current;
    preMoveStateRef.current = null;
    if (prev) {
      setRoute(prev.route);
      setScene(prev.scene === 'lifted' ? 'coding' : prev.scene);
    }
  };

  // Load author commercial pet.json config, resolve persistent client character pack, & silently check updates
  useEffect(() => {
    loadAuthorPetConfig()
      .then((bCfg) => {
        setBundledConfig(bCfg);
        return resolveCharacterPack(bCfg);
      })
      .then(({ config: cfg, assetOverrides: overrides }) => {
        setAuthorConfig(cfg);
        if (Object.keys(overrides).length > 0) {
          setAssetOverrides(overrides);
        }
        if (cfg.requireActivation) {
          setActivated(false);
        }
        if (!saved.persona && cfg.defaultPersona) {
          setPersona(cfg.defaultPersona);
        }
        if (cfg.updateCheckUrl) {
          checkForUpdate(cfg.version, cfg.updateCheckUrl).then((info) => {
            if (info) {
              setUpdateInfo(info);
              setUpdateBubbleDismissed(false);
            }
          });
        }
      });
  }, [saved.persona]);

  // Periodic silent update check every 15 minutes — pops a cute speech bubble above the pet!
  useEffect(() => {
    if (!authorConfig.updateCheckUrl) return;
    const interval = window.setInterval(() => {
      checkForUpdate(authorConfig.version, authorConfig.updateCheckUrl).then((info) => {
        if (info) {
          setUpdateInfo((prev) => {
            if (!prev || prev.latestVersion !== info.latestVersion) {
              setUpdateBubbleDismissed(false);
            }
            return info;
          });
        }
      });
    }, 15 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [authorConfig.version, authorConfig.updateCheckUrl]);

  useEffect(() => {
    sfx.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ petSize, muted, hits, persona, speechFreq, userLines }),
      );
    } catch {
      // ignore
    }
  }, [petSize, muted, hits, persona, speechFreq, userLines]);

  useEffect(() => {
    if (!pomodoro.running) return;
    const t = window.setInterval(() => {
      setPomodoro((prev) => {
        if (!prev.running) return prev;
        if (prev.leftSec <= 1) {
          sfx.playAlarmRing();
          return { ...prev, leftSec: 0, running: false, ringing: true };
        }
        return { ...prev, leftSec: prev.leftSec - 1 };
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [pomodoro.running]);

  useEffect(() => {
    if (!isTauri) return;
    let unlisten: (() => void) | null = null;
    import('@tauri-apps/api/event')
      .then(async ({ listen }) => {
        unlisten = await listen<string>('tray-route', (ev) => {
          if (ev.payload === 'bighead' || ev.payload === 'scene') {
            setRoute(ev.payload);
          }
        });
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, [isTauri]);

  useEffect(() => {
    if (!isTauri) {
      document.body.classList.add('preview-backdrop');
    }
    return () => document.body.classList.remove('preview-backdrop');
  }, [isTauri]);

  const clearCompassTimers = () => {
    if (hoverOpenTimerRef.current) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  const handleStationaryHover = () => {
    // Hover-to-open disabled: compass opens strictly on right-click
  };

  const handleCancelHoverOpen = () => {
    if (hoverOpenTimerRef.current) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
  };

  const handlePointerLeavePet = () => {
    clearCompassTimers();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setCompassOpen(false);
    }, 480);
  };

  const handleSelectTool = (nextTool: ToolMode) => {
    setTool(nextTool);
    setToolSeq((s) => s + 1);
  };

  const handleStartPomodoro = (mins: number) => {
    const total = mins * 60;
    setPomodoro({ totalSec: total, leftSec: total, running: true, ringing: false });
    sfx.playEquip();
  };

  const handleTogglePomodoro = () => {
    setPomodoro((p) => ({ ...p, running: !p.running, ringing: false }));
  };

  const handleStopPomodoro = () => {
    setPomodoro({ totalSec: 0, leftSec: 0, running: false, ringing: false });
  };

  const handleHideToTray = () => {
    if (isTauri) {
      import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('hide_to_tray'))
        .catch(() => {});
    } else {
      setInstantSpeech((prev) => ({
        text: '桌面端点击这里会立刻隐藏到顶部菜单栏/托盘，点托盘图标就能唤出我哦~',
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
  };

  const handleManualCheckUpdate = async () => {
    const info = await checkForUpdate(authorConfig.version, authorConfig.updateCheckUrl);
    if (info) {
      setUpdateInfo(info);
      setUpdateModalOpen(true);
    } else {
      setInstantSpeech((prev) => ({
        text: `当前已经是最新版本 v${authorConfig.version} 啦！`,
        seq: (prev?.seq ?? 0) + 1,
      }));
    }
  };

  const handleMoveWindowDelta = (dx: number, dy: number) => {
    if (isTauri) {
      import('@tauri-apps/api/core')
        .then(({ invoke }) => invoke('move_window_by', { dx, dy }))
        .catch(() => {});
    } else {
      setPreviewPos((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
    }
  };

  const dismissOnboarding = () => {
    setShowOnboardingBubble(false);
    try {
      localStorage.setItem(ONBOARDED_KEY, '1');
    } catch {
      // ignore
    }
  };

  const generalUserLines = userLines.filter((l) => l.category === 'general').map((l) => l.text);
  const combinedCustomLines = [...authorConfig.customLines, ...generalUserLines];

  if (!activated) {
    return (
      <ActivationGate
        petName={authorConfig.petName}
        authorSignature={authorConfig.authorSignature}
        onActivated={() => setActivated(true)}
      />
    );
  }

  const showUpdateBubble = Boolean(
    updateInfo && !updateModalOpen && !updateBubbleDismissed && !compassOpen && !moveMode && !showOnboardingBubble,
  );

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden">
      <div
        style={{
          transform: isTauri ? undefined : `translate3d(${previewPos.x}px, ${previewPos.y}px, 0)`,
        }}
        className="relative flex items-center justify-center"
      >
        <PetStage
          route={route}
          tool={tool}
          toolSeq={toolSeq}
          scene={scene}
          petSize={petSize}
          persona={persona}
          speechFreqMs={speechFreqMeta[speechFreq].ms}
          suppressSpeech={showOnboardingBubble || (moveMode && !isDraggingMove) || showUpdateBubble}
          customLines={combinedCustomLines}
          categorizedLines={userLines}
          instantSpeech={instantSpeech}
          welcomeMessage={showOnboardingBubble ? undefined : authorConfig.welcomeMessage}
          assetOverrides={assetOverrides}
          pomodoro={pomodoro}
          compassOpen={compassOpen}
          moveMode={moveMode}
          isDraggingMove={isDraggingMove}
          onStartMoveDrag={handleStartMovePet}
          onSceneChange={setScene}
          onRouteChange={setRoute}
          onHitCount={() => setHits((c) => c + 1)}
          onMoveWindowDelta={handleMoveWindowDelta}
          onStationaryHover={handleStationaryHover}
          onCancelHoverOpen={handleCancelHoverOpen}
          onPointerLeavePet={handlePointerLeavePet}
          onRequestCompass={() => {
            clearCompassTimers();
            if (moveMode) setMoveMode(false);
            setCompassOpen((o) => !o);
          }}
          onTogglePomodoro={handleTogglePomodoro}
          onDismissAlarm={() => setPomodoro({ totalSec: 0, leftSec: 0, running: false, ringing: false })}
          onDropTool={() => setTool('squish')}
        >
          <RadialCompass
            open={compassOpen}
            petSize={petSize}
            minSize={MIN_PET_SIZE}
            maxSize={MAX_PET_SIZE}
            route={route}
            tool={tool}
            scene={scene}
            persona={persona}
            speechFreq={speechFreq}
            userLines={userLines.map((l) => l.text)}
            authorSignature={authorConfig.authorSignature}
            appVersion={authorConfig.version}
            pomodoro={pomodoro}
            muted={muted}
            hits={hits}
            rankLabel={getRankLabel(hits)}
            onSelectRoute={setRoute}
            onSelectTool={handleSelectTool}
            onSelectScene={setScene}
            onSelectPersona={setPersona}
            onSelectSpeechFreq={setSpeechFreq}
            onAddUserLine={(line) => {
              setUserLines((prev) => [
                ...prev,
                { id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, category: 'general', text: line },
              ]);
              setInstantSpeech((prev) => ({ text: line, seq: (prev?.seq ?? 0) + 1 }));
            }}
            onPreviewLine={(line) => {
              setInstantSpeech((prev) => ({ text: line, seq: (prev?.seq ?? 0) + 1 }));
            }}
            onRemoveUserLine={(idx) => setUserLines((prev) => prev.filter((_, i) => i !== idx))}
            onStartPomodoro={handleStartPomodoro}
            onTogglePomodoro={handleTogglePomodoro}
            onStopPomodoro={handleStopPomodoro}
            onToggleMute={() => setMuted((m) => !m)}
            onChangeSize={setPetSize}
            onOpenGuide={() => setGuideOpen(true)}
            onOpenCopyLibrary={() => setCopyLibraryOpen(true)}
            onOpenFeedback={(tab = 'feedback') => setFeedbackModal({ open: true, tab })}
            onOpenRedeem={() => setRedeemModalOpen(true)}
            onHideToTray={handleHideToTray}
            onCheckUpdate={handleManualCheckUpdate}
            onEnterMoveMode={handleEnterMoveMode}
            onClose={() => setCompassOpen(false)}
            onPointerEnterCompass={clearCompassTimers}
            onPointerLeaveCompass={handlePointerLeavePet}
          />

          {/* Move Mode Persistent Top Pill (always above head so NEVER clipped even at screen bottom!) */}
          {moveMode && !compassOpen && !isDraggingMove && (
            <div className="anim-bubble absolute left-1/2 top-1.5 z-50 flex items-center gap-2 whitespace-nowrap rounded-2xl border border-amber-300/65 bg-[#0f1420]/96 py-2 pl-3.5 pr-2 shadow-2xl">
              <div className="flex flex-col text-left">
                <span className="text-[13px] font-bold leading-tight text-amber-200">
                  ✋ 长按我进行挪动
                </span>
                <span className="mt-0.5 text-[10px] leading-tight text-slate-300">
                  可紧贴屏幕四边和角落
                </span>
              </div>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleExitMoveMode();
                }}
                className="flex items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/75 bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-[0_4px_16px_rgba(251,191,36,0.45)] transition hover:bg-amber-300 active:scale-95"
              >
                <span>✅</span>
                <span>放好了</span>
              </button>
              <span className="pointer-events-none absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b border-amber-300/65 bg-[#0f1420]/96" />
            </div>
          )}

          {/* Automatic New-Version Speech Bubble (appears automatically when a new release is live!) */}
          {showUpdateBubble && updateInfo && (
            <div className="anim-bubble absolute left-1/2 top-1.5 z-50 flex items-center gap-2 whitespace-nowrap rounded-2xl border border-amber-300/65 bg-[#0f1420]/96 py-2 pl-3.5 pr-2 shadow-2xl">
              <div className="flex flex-col text-left">
                <span className="text-[13px] font-bold leading-tight text-amber-200">
                  ✨ 有新版本 v{updateInfo.latestVersion} 啦！
                </span>
                <span className="mt-0.5 text-[10px] leading-tight text-slate-300">
                  点击右侧按钮即可一键自动升级
                </span>
              </div>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setUpdateModalOpen(true);
                }}
                className="flex items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300/75 bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-[0_4px_16px_rgba(251,191,36,0.45)] transition hover:bg-amber-300 active:scale-95"
              >
                <span>⚡</span>
                <span>去更新</span>
              </button>
              <button
                type="button"
                title="稍后再说"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setUpdateBubbleDismissed(true);
                }}
                className="flex h-6 w-6 items-center justify-center rounded-full text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
              <span className="pointer-events-none absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b border-amber-300/65 bg-[#0f1420]/96" />
            </div>
          )}

          {showOnboardingBubble && !compassOpen && (
            <div className="anim-bubble absolute left-1/2 top-2 z-50 flex w-[296px] flex-col items-center gap-2 rounded-2xl border border-amber-300/50 bg-[#0f1420]/96 px-3.5 py-2.5 text-center text-[13px] leading-relaxed text-slate-50 shadow-2xl">
              <p>哈喽哈喽，今天又是充满希望的一天~ 第一次见面，看看怎么玩吧！</p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissOnboarding();
                    setRedeemModalOpen(true);
                  }}
                  className="rounded-full bg-amber-400 px-3 py-1 text-xs font-bold text-slate-950 shadow transition hover:bg-amber-300"
                >
                  🎁 输入兑换码
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissOnboarding();
                    setGuideOpen(true);
                  }}
                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  📖 使用说明
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    dismissOnboarding();
                  }}
                  className="rounded-full bg-white/10 px-2.5 py-1 text-xs text-slate-300 transition hover:bg-white/20 hover:text-white"
                >
                  ✕
                </button>
              </div>
              <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 border-r border-b border-amber-300/50 bg-[#0f1420]/96" />
            </div>
          )}
        </PetStage>
      </div>

      <GuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
      <RedeemCodeModal
        open={redeemModalOpen}
        currentConfig={authorConfig}
        bundledConfig={bundledConfig}
        onRedeemed={(res) => {
          setAuthorConfig(res.config);
          setAssetOverrides(res.assetOverrides);
          sfx.playEquip();
          setInstantSpeech((prev) => ({
            text: `🎉 换装成功！已切换为「${res.clientName}」专属形象（已绑定 ${res.usedDevices}/${res.maxDevices} 台设备）`,
            seq: (prev?.seq ?? 0) + 1,
          }));
        }}
        onClose={() => setRedeemModalOpen(false)}
      />
      <UpdateModal
        info={updateModalOpen ? updateInfo : null}
        currentVersion={authorConfig.version}
        onClose={() => setUpdateModalOpen(false)}
      />
      <FeedbackAboutModal
        key={feedbackModal.tab}
        open={feedbackModal.open}
        initialTab={feedbackModal.tab}
        appVersion={authorConfig.version}
        authorName={authorConfig.authorName}
        authorHomepage={authorConfig.authorHomepage}
        authorBio={authorConfig.authorBio}
        feedbackFormUrl={authorConfig.feedbackFormUrl}
        onClose={() => setFeedbackModal((prev) => ({ ...prev, open: false }))}
        onSubmittedSpeech={(text) =>
          setInstantSpeech((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 }))
        }
      />
      <CopyLibraryModal
        open={copyLibraryOpen}
        persona={persona}
        authorLines={authorConfig.customLines}
        userLines={userLines}
        onAddLine={(text, category) => {
          setUserLines((prev) => [
            ...prev,
            { id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, category, text },
          ]);
          setInstantSpeech((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 }));
        }}
        onUpdateLine={(id, nextText, nextCategory) => {
          setUserLines((prev) =>
            prev.map((item) => (item.id === id ? { ...item, text: nextText, category: nextCategory } : item)),
          );
        }}
        onRemoveLine={(id) => {
          setUserLines((prev) => prev.filter((item) => item.id !== id));
        }}
        onPreviewLine={(line) => {
          setInstantSpeech((prev) => ({ text: line, seq: (prev?.seq ?? 0) + 1 }));
        }}
        onClose={() => setCopyLibraryOpen(false)}
      />

      {!isTauri && (
        <div className="pointer-events-none fixed bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] text-slate-400/70">
          右键呼出操作罗盘 · v{authorConfig.version}
        </div>
      )}
    </div>
  );
}

export default App;
