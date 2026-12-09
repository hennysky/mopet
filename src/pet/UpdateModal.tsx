import { useState } from 'react';
import { openExternalUrl } from './FeedbackAboutModal';
import { sfx } from './sound';
import type { UpdateInfo } from './updater';

type Props = {
  info: UpdateInfo | null;
  currentVersion: string;
  onClose: () => void;
};

function parseLines(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, '').replace(/^#+\s*/, '').trim())
    .filter((line) => line.length > 0);
}

function formatMB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateModal({ info, currentVersion, onClose }: Props) {
  const [status, setStatus] = useState<'idle' | 'downloading' | 'installing' | 'error'>('idle');
  const [downloaded, setDownloaded] = useState(0);
  const [total, setTotal] = useState(0);
  const [errMsg, setErrMsg] = useState('');

  if (!info) return null;

  const lines = parseLines(info.notes);
  const percent = total > 0 ? Math.min(100, Math.round((downloaded / total) * 100)) : 0;

  const handleInstallNow = async () => {
    if (!info.nativeUpdate) {
      sfx.playEquip();
      openExternalUrl(info.downloadUrl);
      return;
    }

    sfx.playEquip();
    setStatus('downloading');
    setDownloaded(0);
    setTotal(0);
    setErrMsg('');

    try {
      let acc = 0;
      await info.nativeUpdate.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          setTotal(event.data.contentLength ?? 0);
        } else if (event.event === 'Progress') {
          acc += event.data.chunkLength;
          setDownloaded(acc);
        } else if (event.event === 'Finished') {
          setStatus('installing');
        }
      });
      setStatus('installing');
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (e) {
      setStatus('error');
      setErrMsg(e instanceof Error ? e.message : '下载中断，可重试或打开国内下载页');
    }
  };

  return (
    <div
      onClick={status === 'idle' || status === 'error' ? onClose : undefined}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2.5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-[344px] flex-col rounded-3xl border border-amber-300/35 bg-[#0f1420]/98 p-4 text-slate-100 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
              ✨ 发现新版本 · 国内免翻墙
            </div>
            <h2 className="mt-1.5 text-base font-bold text-white">
              捏捏宠 MoPet v{info.latestVersion}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              当前 v{currentVersion} → 最新 v{info.latestVersion}
            </p>
          </div>
          {(status === 'idle' || status === 'error') && (
            <button
              type="button"
              onClick={onClose}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-slate-300 transition hover:bg-white/20 hover:text-white"
            >
              ✕
            </button>
          )}
        </div>

        <div className="mt-3 flex-1 overflow-y-auto rounded-2xl border border-white/10 bg-white/[0.04] p-3">
          <div className="mb-1.5 text-[11px] font-semibold text-amber-200">本次更新内容</div>
          {lines.length > 0 ? (
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-200">
              {lines.map((line, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs leading-relaxed text-slate-300">
              包含体验优化与问题修复，推荐更新到最新版本获得最佳桌面陪伴体验~
            </p>
          )}
        </div>

        {/* Live download progress bar */}
        {(status === 'downloading' || status === 'installing') && (
          <div className="mt-3 rounded-2xl border border-amber-300/30 bg-amber-400/10 p-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-amber-200">
              <span>
                {status === 'installing'
                  ? '⚙️ 安装完成，正在自动重启...'
                  : `⬇️ 正在下载更新 ${total > 0 ? `${percent}%` : ''}`}
              </span>
              {total > 0 && (
                <span className="font-mono text-[10px] text-slate-300">
                  {formatMB(downloaded)} / {formatMB(total)}
                </span>
              )}
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                style={{ width: `${status === 'installing' ? 100 : Math.max(6, percent)}%` }}
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-400 transition-all duration-150"
              />
            </div>
          </div>
        )}

        {status === 'error' && (
          <div className="mt-2.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-[11px] text-rose-200">
            ⚠️ {errMsg}
          </div>
        )}

        <div className="mt-3.5 flex items-center gap-2">
          <button
            type="button"
            disabled={status === 'downloading' || status === 'installing'}
            onClick={handleInstallNow}
            className="flex-1 rounded-2xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-[0.99] disabled:opacity-50"
          >
            {status === 'downloading'
              ? '正在下载中...'
              : status === 'installing'
                ? '正在重启升级...'
                : info.nativeUpdate
                  ? '🚀 立即更新并重启'
                  : '🚀 打开国内高速下载页'}
          </button>
          {(status === 'idle' || status === 'error') && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/15 hover:text-white"
            >
              稍后
            </button>
          )}
        </div>

        <div className="mt-2 text-center text-[10px] text-slate-400">
          <button
            type="button"
            onClick={() => openExternalUrl('https://yinqijun.com/mopet/')}
            className="underline decoration-slate-500/60 underline-offset-2 hover:text-amber-200"
          >
            或打开国内下载页 yinqijun.com/mopet ↗
          </button>
        </div>
      </div>
    </div>
  );
}
