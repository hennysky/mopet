import { defaultFaces, defaultSceneSprites } from './config';
import type { AuthorPetConfig } from './personas';

export type AssetOverrides = Record<string, string>;

type PersistentPackPayload = {
  pack_id: string;
  pet_json: string;
  assets: Record<string, string>;
};

async function fetchAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Resolves the active character pack so customized client builds (e.g. packId="xiaoli")
 * automatically persist their faces/scenes/copy into `app_data_dir()/character_pack/`
 * on first run, and KEEP their custom character intact across all future shared in-app
 * engine updates (`0.1.5` -> `0.1.6` -> ...)!
 */
export async function resolveCharacterPack(bundledConfig: AuthorPetConfig): Promise<{
  config: AuthorPetConfig;
  assetOverrides: AssetOverrides;
}> {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  if (!isTauri) {
    return { config: bundledConfig, assetOverrides: {} };
  }

  try {
    const { invoke } = await import('@tauri-apps/api/core');
    const saved = await invoke<PersistentPackPayload | null>('read_persistent_pack');
    const bundledPackId = (bundledConfig.packId || 'default').trim();

    // Case 1: This installer IS a custom client build (e.g. "xiaoli")
    if (bundledPackId !== 'default') {
      if (!saved || saved.pack_id !== bundledPackId) {
        // Persist all bundled faces + scenes into app_data_dir so future engine updates preserve them
        const paths = new Set<string>([
          ...Object.values(defaultFaces).map((f) => f.src),
          ...Object.values(defaultSceneSprites),
        ]);
        const assets: Record<string, string> = {};
        await Promise.all(
          Array.from(paths).map(async (p) => {
            const dataUrl = await fetchAsDataUrl(p);
            if (dataUrl) assets[p] = dataUrl;
          }),
        );
        await invoke('save_persistent_pack', {
          packId: bundledPackId,
          petJson: JSON.stringify(bundledConfig),
          assets,
        });
      }
      return { config: bundledConfig, assetOverrides: {} };
    }

    // Case 2: This binary is the shared default engine (e.g. after in-app update to v0.1.6),
    // and the user previously installed a custom client pack -> restore their custom character!
    if (saved && saved.pack_id && saved.pack_id !== 'default') {
      let savedCfg: Partial<AuthorPetConfig> = {};
      try {
        savedCfg = JSON.parse(saved.pet_json) as Partial<AuthorPetConfig>;
      } catch {
        savedCfg = {};
      }
      const merged: AuthorPetConfig = {
        ...bundledConfig,
        packId: saved.pack_id,
        petName: savedCfg.petName || bundledConfig.petName,
        ownerName: savedCfg.ownerName || bundledConfig.ownerName,
        defaultPersona: savedCfg.defaultPersona || bundledConfig.defaultPersona,
        welcomeMessage: savedCfg.welcomeMessage || bundledConfig.welcomeMessage,
        customLines:
          Array.isArray(savedCfg.customLines) && savedCfg.customLines.length > 0
            ? savedCfg.customLines
            : bundledConfig.customLines,
        // Always keep the newly updated engine's version, updateCheckUrl, and author info!
        version: bundledConfig.version,
        updateCheckUrl: bundledConfig.updateCheckUrl,
      };
      return {
        config: merged,
        assetOverrides: saved.assets || {},
      };
    }
  } catch {
    // Graceful fallback to bundled default assets
  }

  return { config: bundledConfig, assetOverrides: {} };
}

const REDEEM_API_URL = 'https://yinqijun.com/mopet/api/redeem';

export type RedeemResult = {
  ok: true;
  config: AuthorPetConfig;
  assetOverrides: AssetOverrides;
  clientName: string;
  usedDevices: number;
  maxDevices: number;
} | {
  ok: false;
  error: string;
};

async function getStableDeviceId(): Promise<string> {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  if (isTauri) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const code = await invoke<string>('get_device_code');
      if (code && code.trim().length >= 8) return code.trim();
    } catch {
      // fall through to localStorage fallback
    }
  }
  const key = 'mopet_device_id_v1';
  let id = localStorage.getItem(key);
  if (!id) {
    id = `WEB-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`.toUpperCase();
    localStorage.setItem(key, id);
  }
  return id;
}

export async function redeemCharacterPack(
  rawCode: string,
  bundledConfig: AuthorPetConfig,
): Promise<RedeemResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) {
    return { ok: false, error: '请输入兑换码' };
  }

  try {
    const deviceId = await getStableDeviceId();
    const deviceName = navigator.platform || 'Desktop';
    const res = await fetch(REDEEM_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, deviceId, deviceName }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok || !data?.pack) {
      return { ok: false, error: data?.error || '兑换失败，请检查兑换码是否正确' };
    }

    const packId: string = data.packId || data.pack.packId || 'custom';
    const remoteCfg = (data.pack.config || {}) as Partial<AuthorPetConfig>;
    const assets = (data.pack.assets || {}) as Record<string, string>;

    const merged: AuthorPetConfig = {
      ...bundledConfig,
      packId,
      petName: remoteCfg.petName || bundledConfig.petName,
      ownerName: remoteCfg.ownerName || data.clientName || bundledConfig.ownerName,
      defaultPersona: remoteCfg.defaultPersona || bundledConfig.defaultPersona,
      welcomeMessage: remoteCfg.welcomeMessage || bundledConfig.welcomeMessage,
      customLines:
        Array.isArray(remoteCfg.customLines) && remoteCfg.customLines.length > 0
          ? remoteCfg.customLines
          : bundledConfig.customLines,
      version: bundledConfig.version,
      updateCheckUrl: bundledConfig.updateCheckUrl,
    };

    const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
    if (isTauri) {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('save_persistent_pack', {
        packId,
        petJson: JSON.stringify(merged),
        assets,
      });
    }

    return {
      ok: true,
      config: merged,
      assetOverrides: assets,
      clientName: data.clientName || packId,
      usedDevices: Number(data.usedDevices || 1),
      maxDevices: Number(data.maxDevices || 2),
    };
  } catch {
    return { ok: false, error: '网络连接失败，请稍后重试' };
  }
}

export async function clearCharacterPack(): Promise<void> {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  if (isTauri) {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      await invoke('clear_persistent_pack');
    } catch {
      // ignore
    }
  }
}
