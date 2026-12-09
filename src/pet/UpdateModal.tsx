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

export function UpdateModal({ info, currentVersion, onClose }: Props) {
  if (!info) return null;

  const lines = parseLines(info.notes);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2.5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-[344px] flex-col rounded-3xl border border-amber-300/35 bg-slate-950/96 p-4 text-slate-100 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/40 bg-amber-400/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
              ✨ 发现新版本
            </div>
            <h2 className="mt-1.5 text-base font-bold text-white">
              捏捏宠 MoPet v{info.latestVersion}
            </h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              当前版本 v{currentVersion} → 最新版 v{info.latestVersion}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs text-slate-300 transition hover:bg-white/20 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 flex-1 overflow-y-auto rounded-2xl border border-white/10 bg-white/[0.04] p-3">
          <div className="mb-1.5 text-[11px] font-semibold text-amber-200">本次更新内容</div>
          {lines.length > 0 ? (
            <ul className="space-y-1.5 text-xs leading-relaxed text-slate-200">
              {lines.map((line, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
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

        <div className="mt-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              sfx.playEquip();
              openExternalUrl(info.downloadUrl);
            }}
            className="flex-1 rounded-2xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-[0.99]"
          >
            🚀 前往下载新版
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            稍后再说
          </button>
        </div>
      </div>
    </div>
  );
}
