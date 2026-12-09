import { useEffect, useState } from 'react';

type Props = {
  petName: string;
  authorSignature: string;
  onActivated: () => void;
};

const ACTIVATION_STORAGE_KEY = 'squishpet_activated_key_v1';

export function ActivationGate({ petName, authorSignature, onActivated }: Props) {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const [deviceCode, setDeviceCode] = useState('获取中…');
  const [inputCode, setInputCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    (async () => {
      if (!isTauri) {
        // Browser dev preview fallback
        setDeviceCode('DEMO-2026');
        setChecking(false);
        return;
      }
      try {
        const { invoke } = await import('@tauri-apps/api/core');
        const devCode = await invoke<string>('get_device_code');
        setDeviceCode(devCode);

        const savedKey = localStorage.getItem(ACTIVATION_STORAGE_KEY);
        if (savedKey) {
          const ok = await invoke<boolean>('verify_activation', { code: savedKey });
          if (ok) {
            onActivated();
            return;
          }
        }
      } catch {
        setDeviceCode('ERR-INIT');
      } finally {
        setChecking(false);
      }
    })();
  }, [isTauri, onActivated]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(deviceCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleActivate = async () => {
    const trimmed = inputCode.trim().toUpperCase();
    if (!trimmed) {
      setError('请先粘贴激活码');
      return;
    }
    setError(null);

    if (!isTauri) {
      onActivated();
      return;
    }

    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const ok = await invoke<boolean>('verify_activation', { code: trimmed });
      if (ok) {
        try {
          localStorage.setItem(ACTIVATION_STORAGE_KEY, trimmed);
        } catch {
          // ignore
        }
        onActivated();
      } else {
        setError('激活码与当前设备不匹配，请核对后重试');
      }
    } catch {
      setError('校验失败，请稍后重试');
    }
  };

  if (checking) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-[360px] rounded-3xl border border-amber-300/30 bg-slate-950/96 p-6 text-slate-100 shadow-2xl">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/15 text-2xl">
            🔒
          </div>
          <h2 className="mt-3 text-base font-bold text-white">激活你的专属 {petName}</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            一机一码永久绑定当前电脑，将下方设备码发给作者获取激活码即可解锁
          </p>
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3">
          <div className="text-[11px] text-slate-400">本机专属设备码</div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="font-mono text-lg font-bold tracking-widest text-amber-300">
              {deviceCode}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
            >
              {copied ? '✓ 已复制' : '复制设备码'}
            </button>
          </div>
        </div>

        <div className="mt-3.5">
          <input
            type="text"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleActivate();
            }}
            placeholder="输入激活码（如 SP-XXXX-XXXX）"
            className="w-full rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5 text-center font-mono text-sm tracking-wider text-white placeholder-slate-500 outline-none focus:border-amber-400"
          />
          {error && <p className="mt-1.5 text-center text-xs text-rose-400">{error}</p>}
        </div>

        <button
          type="button"
          onClick={handleActivate}
          className="mt-4 w-full rounded-2xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-[0.99]"
        >
          立即激活解锁
        </button>

        {authorSignature && (
          <div className="mt-3 text-center text-[11px] text-slate-500">{authorSignature}</div>
        )}
      </div>
    </div>
  );
}
