import { useState } from 'react';
import { sfx } from './sound';

export type FeedbackTab = 'feedback' | 'about';

type FeedbackCategory = '问题 Bug' | '功能建议' | '动作/文案许愿' | '其他';

const CATEGORIES: { id: FeedbackCategory; emoji: string }[] = [
  { id: '问题 Bug', emoji: '🐛' },
  { id: '功能建议', emoji: '💡' },
  { id: '动作/文案许愿', emoji: '✨' },
  { id: '其他', emoji: '💬' },
];

type Props = {
  open: boolean;
  initialTab?: FeedbackTab;
  appVersion: string;
  authorName: string;
  authorHomepage: string;
  authorBio: string;
  feedbackFormUrl: string;
  onClose: () => void;
  onSubmittedSpeech?: (text: string) => void;
};

function detectPlatformLabel(): string {
  if (typeof navigator === 'undefined') return 'Desktop';
  const ua = navigator.userAgent.toLowerCase();
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const runtime = isTauri ? '桌面端' : '浏览器预览';
  if (ua.includes('mac')) return `macOS (${runtime})`;
  if (ua.includes('win')) return `Windows (${runtime})`;
  if (ua.includes('linux')) return `Linux (${runtime})`;
  return runtime;
}

export async function openExternalUrl(url: string) {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  if (isTauri) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('open_external_url', { url });
      return;
    } catch {
      // Fallback to window.open if command unavailable
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function FeedbackAboutModal({
  open,
  initialTab = 'feedback',
  appVersion,
  authorName,
  authorHomepage,
  authorBio,
  feedbackFormUrl,
  onClose,
  onSubmittedSpeech,
}: Props) {
  const [tab, setTab] = useState<FeedbackTab>(initialTab);
  const [category, setCategory] = useState<FeedbackCategory>('功能建议');
  const [content, setContent] = useState('');
  const [contact, setContact] = useState('');
  const [copied, setCopied] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState(false);

  if (!open) return null;

  const platform = detectPlatformLabel();

  const buildPrefilledFormUrl = () => {
    const base = feedbackFormUrl.trim();
    if (!base) return '';
    try {
      const u = new URL(base);
      if (content.trim()) u.searchParams.set('prefill_反馈内容', content.trim());
      u.searchParams.set('prefill_反馈类型', category);
      if (contact.trim()) u.searchParams.set('prefill_联系方式（选填）', contact.trim());
      u.searchParams.set('prefill_应用版本', `v${appVersion}`);
      u.searchParams.set('prefill_设备系统', platform);
      return u.toString();
    } catch {
      return base;
    }
  };

  const handleOpenFeedbackForm = async () => {
    const url = buildPrefilledFormUrl();
    if (!url) return;
    sfx.playEquip();
    await openExternalUrl(url);
    setSubmittedNotice(true);
    onSubmittedSpeech?.('已为你打开飞书反馈表，在页面点提交就直达 Ethan 啦！');
  };

  const handleCopyDraft = async () => {
    const summary = [
      `【反馈类型】${category}`,
      `【反馈内容】${content.trim() || '（待补充）'}`,
      `【联系方式】${contact.trim() || '未填写'}`,
      `【版本/系统】v${appVersion} · ${platform}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      sfx.playTick();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const displayHost = authorHomepage.replace(/^https?:\/\//, '').replace(/\/$/, '');

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2.5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-[344px] flex-col rounded-3xl border border-amber-200/25 bg-slate-950/95 p-4 text-slate-100 shadow-2xl backdrop-blur-xl"
      >
        {/* Header + Tabs */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('feedback');
                sfx.playTick();
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                tab === 'feedback'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              💌 向作者反馈
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('about');
                sfx.playTick();
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                tab === 'about'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              👋 关于 {authorName}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-xs text-slate-300 transition hover:bg-white/20 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Tab 1: Feedback Form -> Feishu Base */}
        {tab === 'feedback' ? (
          <div className="mt-3.5 space-y-3 overflow-y-auto pr-0.5">
            <p className="text-xs leading-relaxed text-slate-300">
              遇到 Bug、想优化交互，或者想许愿新动作 / 新台词？直接告诉我，反馈会直达飞书多维表格，每一条我都会亲自看~
            </p>

            {/* Category pills */}
            <div>
              <div className="mb-1.5 text-[11px] font-semibold text-slate-400">反馈类型</div>
              <div className="grid grid-cols-2 gap-1.5">
                {CATEGORIES.map((c) => {
                  const active = category === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCategory(c.id);
                        sfx.playTick();
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                        active
                          ? 'border-amber-300/70 bg-amber-400/20 text-amber-100'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span>{c.emoji}</span>
                      <span>{c.id}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Content textarea */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-300">
                  遇到什么问题 / 想怎么优化？<span className="text-rose-400"> *</span>
                </span>
                <span className="text-slate-500">{content.length}/400</span>
              </div>
              <textarea
                value={content}
                onChange={(e) => {
                  setContent(e.target.value.slice(0, 400));
                  setSubmittedNotice(false);
                }}
                rows={4}
                placeholder="例如：希望大头模式增加一个比心动作 / 某处交互感觉卡顿..."
                className="w-full resize-none rounded-2xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs leading-relaxed text-white placeholder-slate-500 outline-none transition focus:border-amber-300/70"
              />
            </div>

            {/* Optional contact */}
            <div>
              <div className="mb-1 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-300">怎么联系你？</span>
                <span className="text-slate-500">选填 · 可留空</span>
              </div>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value.slice(0, 80))}
                placeholder="微信 / 小红书号 / 邮箱（不填也可以直接提交）"
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none transition focus:border-amber-300/70"
              />
            </div>

            {/* Auto-attached env badge */}
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[10px] text-slate-400">
              <span>自动附带诊断信息</span>
              <span className="font-mono text-slate-300">
                v{appVersion} · {platform}
              </span>
            </div>

            {submittedNotice && (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-[11px] leading-relaxed text-emerald-200">
                ✅ 已在浏览器打开飞书反馈表单并自动预填好内容，在网页里点一下「提交」即可入库！
              </div>
            )}

            {/* Primary CTA */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={!content.trim()}
                onClick={handleOpenFeedbackForm}
                className="flex-1 rounded-2xl bg-amber-400 py-2.5 text-xs font-bold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                🚀 提交到飞书反馈表
              </button>
              <button
                type="button"
                onClick={handleCopyDraft}
                title="复制反馈文案"
                className="rounded-2xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
              >
                {copied ? '已复制 ✓' : '📋 复制'}
              </button>
            </div>

            <div className="flex items-center justify-between pt-0.5 text-[11px] text-slate-400">
              <span>不想先打字？</span>
              <button
                type="button"
                onClick={() => openExternalUrl(feedbackFormUrl)}
                className="font-medium text-amber-300 underline decoration-amber-300/40 underline-offset-2 hover:text-amber-200"
              >
                直接打开飞书表单 ↗
              </button>
            </div>
          </div>
        ) : (
          /* Tab 2: About Author Ethan (影视飓风式亲和力 + 个人主页宣传) */
          <div className="mt-4 space-y-3.5 overflow-y-auto pr-0.5">
            <div className="flex items-center gap-3.5 rounded-2xl border border-amber-300/25 bg-gradient-to-br from-amber-400/15 via-slate-900/80 to-indigo-500/15 p-3.5">
              <img
                src="/faces/base.webp"
                alt={authorName}
                className="h-14 w-14 shrink-0 rounded-2xl border border-white/20 bg-slate-900 object-cover shadow-lg"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">哈喽，我叫 {authorName}</span>
                  <span className="rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                    v{appVersion}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">
                  捏捏宠 MoPet 创作者 · AI 应用探索者
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 text-xs leading-6 text-slate-200">
              {authorBio.split('\n').map((para, idx) => (
                <p key={idx} className={idx > 0 ? 'mt-2' : ''}>
                  {para}
                </p>
              ))}
            </div>

            {/* Personal Homepage CTA Card */}
            <button
              type="button"
              onClick={() => {
                sfx.playEquip();
                openExternalUrl(authorHomepage);
              }}
              className="group flex w-full items-center justify-between rounded-2xl border border-amber-300/45 bg-amber-400/15 px-4 py-3 text-left transition hover:border-amber-300/80 hover:bg-amber-400/25 active:scale-[0.99]"
            >
              <div>
                <div className="text-xs font-bold text-amber-200">
                  🌐 访问 {authorName} 的个人主页
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-300 group-hover:text-white">
                  {displayHost}
                </div>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-400 text-sm font-bold text-slate-950 transition group-hover:translate-x-0.5">
                ↗
              </span>
            </button>

            <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[11px] text-slate-300">
              <span>有新点子想和我一起共创？</span>
              <button
                type="button"
                onClick={() => setTab('feedback')}
                className="font-semibold text-amber-300 hover:text-amber-200"
              >
                去提建议 →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
