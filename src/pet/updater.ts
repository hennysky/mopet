export type UpdateInfo = {
  latestVersion: string;
  downloadUrl: string;
  notes?: string;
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
 * Checks a GitHub Releases API endpoint OR a static JSON file ({ version, url, notes })
 * and returns UpdateInfo if a newer version is available.
 */
export async function checkForUpdate(
  currentVersion: string,
  checkUrl: string,
): Promise<UpdateInfo | null> {
  if (!checkUrl) return null;
  try {
    const res = await fetch(checkUrl, {
      headers: { Accept: 'application/vnd.github+json' },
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
    const downloadUrl = data.html_url || data.url || '';
    if (!latest || !downloadUrl) return null;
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
