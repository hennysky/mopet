import { useState } from 'react';
import { defaultFaces, faceSpeechLines, sceneMeta, type FaceKey, type SceneActivity } from './config';
import { personaMeta, type PersonaId } from './personas';

export type CopyCategory = 'general' | SceneActivity;

export type CategorizedLine = {
  id: string;
  category: CopyCategory;
  text: string;
};

export const copyCategoryMeta: Record<CopyCategory, { emoji: string; label: string }> = {
  general: { emoji: '✨', label: '通用日常' },
  coding: { emoji: '💻', label: '敲代码' },
  gaming: { emoji: '🎮', label: '打游戏' },
  sleeping: { emoji: '😴', label: '睡着了' },
  hydrate: { emoji: '🚰', label: '喝水提醒' },
  dodge: { emoji: '⚡', label: '闪身步' },
  lifted: { emoji: '✋', label: '被提溜' },
};

const ALL_CATEGORIES: CopyCategory[] = [
  'general',
  'coding',
  'gaming',
  'sleeping',
  'hydrate',
  'dodge',
  'lifted',
];

type Props = {
  open: boolean;
  persona: PersonaId;
  authorLines: string[];
  userLines: CategorizedLine[];
  onAddLine: (text: string, category: CopyCategory) => void;
  onUpdateLine: (id: string, nextText: string, nextCategory: CopyCategory) => void;
  onRemoveLine: (id: string) => void;
  onPreviewLine: (text: string) => void;
  onClose: () => void;
};

export function CopyLibraryModal({
  open,
  persona,
  authorLines,
  userLines,
  onAddLine,
  onUpdateLine,
  onRemoveLine,
  onPreviewLine,
  onClose,
}: Props) {
  const [draft, setDraft] = useState('');
  const [draftCat, setDraftCat] = useState<CopyCategory>('general');
  const [filterCat, setFilterCat] = useState<'all' | CopyCategory>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [editingCat, setEditingCat] = useState<CopyCategory>('general');
  const [tab, setTab] = useState<'mine' | 'builtin' | 'actions'>('mine');

  if (!open) return null;

  const pm = personaMeta[persona];

  const handleAdd = () => {
    const t = draft.trim();
    if (!t) return;
    onAddLine(t, draftCat);
    setDraft('');
  };

  const commitEdit = () => {
    if (!editingId) return;
    const t = editingText.trim();
    if (t) {
      onUpdateLine(editingId, t, editingCat);
    }
    setEditingId(null);
    setEditingText('');
  };

  const visibleUserLines =
    filterCat === 'all' ? userLines : userLines.filter((item) => item.category === filterCat);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2.5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-[344px] flex-col rounded-3xl border border-amber-200/25 bg-slate-950/95 p-4 text-slate-100 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">📚 专属台词词库</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              可按动作分类添加台词，切到对应动作时就会优先说出你的专属词
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-xs text-slate-300 transition hover:bg-white/20 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Add new categorized line */}
        <div className="mt-3.5 flex items-center gap-1.5">
          <select
            value={draftCat}
            onChange={(e) => setDraftCat(e.target.value as CopyCategory)}
            className="shrink-0 rounded-xl border border-white/15 bg-slate-900 px-2 py-2 text-[11px] font-medium text-amber-200 outline-none focus:border-amber-400"
          >
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {copyCategoryMeta[c].emoji} {copyCategoryMeta[c].label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleAdd();
            }}
            placeholder="输入专属台词，回车添加…"
            className="min-w-0 flex-1 rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-400"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="shrink-0 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
          >
            + 添加
          </button>
        </div>

        {/* Tabs */}
        <div className="mt-3 flex items-center gap-1 rounded-xl bg-white/5 p-1 text-[11px]">
          <button
            type="button"
            onClick={() => setTab('mine')}
            className={`flex-1 rounded-lg py-1.5 font-semibold transition ${
              tab === 'mine' ? 'bg-white text-slate-950 shadow' : 'text-slate-300 hover:text-white'
            }`}
          >
            ✍️ 我的 ({userLines.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('builtin')}
            className={`flex-1 rounded-lg py-1.5 font-semibold transition ${
              tab === 'builtin' ? 'bg-white text-slate-950 shadow' : 'text-slate-300 hover:text-white'
            }`}
          >
            {pm.emoji} {pm.label}
          </button>
          <button
            type="button"
            onClick={() => setTab('actions')}
            className={`flex-1 rounded-lg py-1.5 font-semibold transition ${
              tab === 'actions' ? 'bg-white text-slate-950 shadow' : 'text-slate-300 hover:text-white'
            }`}
          >
            🎬 动作/表情
          </button>
        </div>

        {/* Category filter pills for "我的" tab */}
        {tab === 'mine' && userLines.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setFilterCat('all')}
              className={`rounded-lg px-2 py-0.5 text-[10px] transition ${
                filterCat === 'all'
                  ? 'bg-amber-400 font-semibold text-slate-950'
                  : 'bg-white/10 text-slate-300 hover:bg-white/20'
              }`}
            >
              全部
            </button>
            {ALL_CATEGORIES.map((c) => {
              const cnt = userLines.filter((l) => l.category === c).length;
              if (cnt === 0) return null;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFilterCat(c)}
                  className={`rounded-lg px-2 py-0.5 text-[10px] transition ${
                    filterCat === c
                      ? 'bg-amber-400 font-semibold text-slate-950'
                      : 'bg-white/10 text-slate-300 hover:bg-white/20'
                  }`}
                >
                  {copyCategoryMeta[c].emoji} {copyCategoryMeta[c].label} ({cnt})
                </button>
              );
            })}
          </div>
        )}

        {/* Scrollable list */}
        <div className="mt-3 flex-1 space-y-2 overflow-y-auto pr-1">
          {tab === 'mine' ? (
            visibleUserLines.length > 0 ? (
              visibleUserLines.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
                >
                  {editingId === item.id ? (
                    <>
                      <select
                        value={editingCat}
                        onChange={(e) => setEditingCat(e.target.value as CopyCategory)}
                        className="rounded-lg border border-amber-400/50 bg-slate-900 px-1.5 py-1 text-[10px] text-amber-200 outline-none"
                      >
                        {ALL_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {copyCategoryMeta[c].emoji} {copyCategoryMeta[c].label}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        autoFocus
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitEdit();
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="min-w-0 flex-1 rounded-lg border border-amber-400 bg-slate-900 px-2 py-1 text-xs text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={commitEdit}
                        className="rounded-lg bg-amber-400 px-2 py-1 text-[11px] font-bold text-slate-950"
                      >
                        保存
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="shrink-0 rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] text-amber-200">
                        {copyCategoryMeta[item.category].emoji} {copyCategoryMeta[item.category].label}
                      </span>
                      <span className="min-w-0 flex-1 leading-relaxed text-slate-100">{item.text}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onPreviewLine(item.text);
                          onClose();
                        }}
                        className="shrink-0 rounded-lg bg-amber-400/15 px-2 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-400/30"
                      >
                        念一遍
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(item.id);
                          setEditingText(item.text);
                          setEditingCat(item.category);
                        }}
                        className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/20 hover:text-white"
                      >
                        编辑
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveLine(item.id)}
                        className="shrink-0 rounded-lg bg-rose-500/15 px-2 py-1 text-[10px] text-rose-300 hover:bg-rose-500/30"
                      >
                        删除
                      </button>
                    </>
                  )}
                </div>
              ))
            ) : (
              <div className="rounded-2xl border border-dashed border-white/15 py-8 text-center text-xs text-slate-400">
                当前分类还没有台词，在上方选好分类输入一句试试吧~
              </div>
            )
          ) : tab === 'builtin' ? (
            [...authorLines, ...pm.lines].map((line, idx) => (
              <div
                key={`builtin-${idx}`}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
              >
                <span className="flex-1 leading-relaxed text-slate-200">{line}</span>
                <button
                  type="button"
                  onClick={() => {
                    onPreviewLine(line);
                    onClose();
                  }}
                  className="shrink-0 rounded-lg bg-white/10 px-2 py-1 text-[10px] text-slate-200 hover:bg-white/20"
                >
                  念一遍
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(line);
                    setDraftCat('general');
                    setTab('mine');
                  }}
                  className="shrink-0 rounded-lg bg-amber-400/15 px-2 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-400/30"
                >
                  改写
                </button>
              </div>
            ))
          ) : (
            <div className="space-y-3">
              {(['coding', 'gaming', 'sleeping', 'hydrate', 'dodge', 'lifted'] as SceneActivity[]).map((act) => (
                <div key={act} className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-amber-200/90">
                    <span>
                      {sceneMeta[act].emoji} 动作 · {sceneMeta[act].label}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftCat(act);
                        setTab('mine');
                      }}
                      className="rounded-md bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-400/30"
                    >
                      + 给此动作加台词
                    </button>
                  </div>
                  {sceneMeta[act].lines.map((line, idx) => (
                    <div
                      key={`${act}-${idx}`}
                      className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs"
                    >
                      <span className="flex-1 leading-relaxed text-slate-200">{line}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onPreviewLine(line);
                          onClose();
                        }}
                        className="shrink-0 rounded-lg bg-white/10 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-white/20"
                      >
                        念一遍
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(line);
                          setDraftCat(act);
                          setTab('mine');
                        }}
                        className="shrink-0 rounded-lg bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-400/30"
                      >
                        改写
                      </button>
                    </div>
                  ))}
                </div>
              ))}
              {(['x_sleepy', 'x_whistle', 'x_smug', 'x_tongue', 'x_cross', 'g_squish', 'g_ouch'] as FaceKey[]).map((fk) => (
                <div key={fk} className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-sky-200/90">
                    🎭 表情 · {defaultFaces[fk].mood}
                  </div>
                  {faceSpeechLines[fk].map((line, idx) => (
                    <div
                      key={`${fk}-${idx}`}
                      className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs"
                    >
                      <span className="flex-1 leading-relaxed text-slate-200">{line}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onPreviewLine(line);
                          onClose();
                        }}
                        className="shrink-0 rounded-lg bg-white/10 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-white/20"
                      >
                        念一遍
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(line);
                          setDraftCat('general');
                          setTab('mine');
                        }}
                        className="shrink-0 rounded-lg bg-amber-400/15 px-2 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-400/30"
                      >
                        改写
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
