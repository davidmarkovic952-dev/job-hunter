/** Tanak omotač oko REST API-ja lokalnog servera. */
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const init: RequestInit = { method: opts.method };
  if (opts.body instanceof FormData) init.body = opts.body;
  else if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers = { 'content-type': 'application/json' }; }
  const res = await fetch(path, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Greška ${res.status}`);
  return data as T;
}

export interface Source { id: string; name: string; region: string }
export interface Job {
  id: string; title: string; company?: string; location?: string; url: string; remote?: boolean; salary?: string;
  source: string; datePosted?: string; status: string; score?: number; snippet?: string; description?: string;
  ai?: { score: number; reason?: string; level?: string; flags?: string[] }; appliedAt?: string; note?: string;
}
export interface CvEntry {
  id: string; file: string; lang: string; provider?: string; matchScore?: number; accent?: string; createdAt?: string; v?: number;
  job: { title?: string; company?: string; url?: string };
  covered?: string[]; gaps?: string[]; tips?: string[];
  cv: Record<string, any> & { title?: string; summary?: string };
}
export interface AppState {
  profile: Record<string, any> | null; settings: any; sources: Source[]; aiReady: string[]; counts: Record<string, number>;
}

export const fmtDate = (d?: string) => d ? new Date(d).toLocaleDateString('sr-RS', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
export const scoreClass = (s: number) => (s >= 70 ? 's-good' : s >= 50 ? 's-mid' : 's-bad');
export const csv = (v: string) => v.split(',').map(x => x.trim()).filter(Boolean);
