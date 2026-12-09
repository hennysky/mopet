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
