import { useState } from 'react';
import {
  clearCharacterPack,
  redeemCharacterPack,
  type AssetOverrides,
} from './packStore';
import type { AuthorPetConfig } from './personas';

type Props = {
  open: boolean;
  currentConfig: AuthorPetConfig;
  bundledConfig: AuthorPetConfig;
  onRedeemed: (next: {
    config: AuthorPetConfig;
    assetOverrides: AssetOverrides;
    clientName: string;
    usedDevices: number;
    maxDevices: number;
  }) => void;
  onClose: () => void;
};

export function RedeemCodeModal({
  open,
  currentConfig,
  bundledConfig,
  onRedeemed,
  onClose,
}: Props) {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const isCustomActive = Boolean(currentConfig.packId && currentConfig.packId !== 'default');

  const handleSubmit = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    const res = await redeemCharacterPack(code, bundledConfig);
    setLoading(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setCode('');
    onRedeemed({
      config: res.config,
      assetOverrides: res.assetOverrides,
      clientName: res.clientName,
      usedDevices: res.usedDevices,
      maxDevices: res.maxDevices,
    });
    onClose();
  };

  const handleResetDefault = async () => {
    await clearCharacterPack();
    window.location.reload();
  };

  return (
    <div
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[312px] rounded-3xl border border-amber-300/35 bg-[#0f1420]/98 p-4 text-slate-100 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-white">🎁 兑换专属形象</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              输入定制兑换码，3 秒切换专属 3D 形象
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-xs text-slate-300 hover:bg-white/20 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSubmit();
            }}
            placeholder="例如：MOPET-XIAOLI-XXXXX"
            disabled={loading}
            className="w-full rounded-xl border border-white/15 bg-white/8 px-3 py-2 font-mono text-xs tracking-wider text-amber-200 placeholder-slate-500 outline-none focus:border-amber-400"
          />

          {error && (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/12 px-2.5 py-1.5 text-[11px] leading-relaxed text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            disabled={loading || !code.trim()}
            onClick={handleSubmit}
            className="w-full rounded-xl bg-amber-400 py-2 text-xs font-bold text-slate-950 shadow transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? '正在下载并装扮形象…' : '✨ 立即兑换并切换'}
          </button>
        </div>

        {isCustomActive && (
          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px]">
            <span className="text-slate-300">
              当前形象：<strong className="text-amber-200">{currentConfig.ownerName || currentConfig.packId}</strong>
            </span>
            <button
              type="button"
              onClick={handleResetDefault}
              className="rounded-lg bg-white/10 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-white/20 hover:text-white"
            >
              恢复默认
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
