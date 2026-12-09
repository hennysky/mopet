import type { Update } from '@tauri-apps/plugin-updater';

export type UpdateInfo = {
  latestVersion: string;
  downloadUrl: string;
  notes?: string;
  /** Present in Tauri desktop app when native signed in-app update is available */
  nativeUpdate?: Update;
};

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Checks for updates:
 * 1. In Tauri desktop runtime: uses native `tauri-plugin-updater` against domestic `yinqijun.com/mopet/latest.json`
 *    so users get true 1-click in-app download + install + auto-restart without VPN or GitHub!
 * 2. Falls back to JSON check (`latest.json` or GitHub Releases API) in web preview or if signature is absent.
 */
export async function checkForUpdate(
  currentVersion: string,
  checkUrl: string,
): Promise<UpdateInfo | null> {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

  if (isTauri) {
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const update = await check();
      if (update && compareSemver(update.version, currentVersion) > 0) {
        return {
          latestVersion: update.version.replace(/^v/i, ''),
          downloadUrl: 'https://yinqijun.com/mopet/',
          notes: (update.body || '').trim().slice(0, 2000),
          nativeUpdate: update,
        };
      }
      return null;
    } catch {
      // Fall through to JSON fallback check if endpoint isn't ready yet
    }
  }

  if (!checkUrl) return null;
  try {
    const res = await fetch(checkUrl, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      tag_name?: string;
      version?: string;
      html_url?: string;
      url?: string;
      body?: string;
      notes?: string;
    };
    const latest = (data.tag_name || data.version || '').replace(/^v/i, '').trim();
    const downloadUrl = data.html_url || data.url || 'https://yinqijun.com/mopet/';
    if (!latest) return null;
    if (compareSemver(latest, currentVersion) > 0) {
      return {
        latestVersion: latest,
        downloadUrl,
        notes: (data.body || data.notes || '').trim().slice(0, 2000),
      };
    }
    return null;
  } catch {
    return null;
  }
}
