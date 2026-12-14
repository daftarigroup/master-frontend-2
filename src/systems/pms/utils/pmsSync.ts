// @ts-nocheck
// Write-side plumbing for the server-backed PMS store:
//  - track():      counts requests still on their way to the server, so a reload never overwrites them
//  - syncFail():   tells the user a save failed and reloads the server's copy (the rollback)
//  - externalize(): moves any big embedded file (data: URL) to S3 and returns the record with a file reference
import { toast } from 'sonner';
import { pmsApi } from '../services/pmsApiClient';

export const FILE_MARK = 'pms-file:';
const MIN_FILE_CHARS = 1024; // anything shorter is not a real file

/** signed URL -> S3 key, so a record that still holds a signed link is saved back as a stable reference */
export const urlToKey = new Map<string, string>();

let inflight = 0;
export let writeEpoch = 0;
let waiters: Array<() => void> = [];

export function track<T>(p: Promise<T>): Promise<T> {
  inflight++;
  writeEpoch++;
  return p.finally(() => {
    inflight--;
    if (inflight === 0) { const w = waiters; waiters = []; w.forEach(f => f()); }
  });
}
export const whenIdle = (): Promise<void> => (inflight === 0 ? Promise.resolve() : new Promise<void>(r => waiters.push(r)));

let reloadTimer: any;
export function syncFail(what: string, err: any) {
  console.error(`PMS: saving ${what} failed`, err);
  const stale = err?.status === 409;
  toast.error(stale
    ? `${what}: someone else changed this at the same time. The latest version has been loaded; please redo your change.`
    : `Could not save ${what} to the server${err?.message ? ` (${err.message})` : ''}. The latest saved data is being reloaded.`);
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => { import('./pmsLoader').then(m => m.loadAll()).catch(() => {}); }, 800);
}

const extFor = (mime: string) => ({ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as any)[mime] || 'bin';

/**
 * Deep-copies `value`, uploading every embedded data: URL to S3 (the server compresses it) and replacing it with
 * a `pms-file:<key>` reference. `swap(from, to)` lets the caller replace the data URL in memory with a signed link.
 */
export async function externalize<T>(value: T, scope: { project?: string; kind?: string }, swap?: (from: string, to: string) => void): Promise<T> {
  const done = new Map<string, string>();
  const walk = async (v: any): Promise<any> => {
    if (typeof v === 'string') {
      if (v.startsWith('data:') && v.length > MIN_FILE_CHARS) {
        if (done.has(v)) return done.get(v);
        const blob = await (await fetch(v)).blob();
        const res: any = await pmsApi.uploadAttachment(blob, scope, `file.${extFor(blob.type)}`);
        const key = (res?.data?.data ?? res?.data)?.key;
        if (!key) throw new Error('Upload did not return a file key');
        const mark = FILE_MARK + key;
        done.set(v, mark);
        if (swap) {
          try {
            const urls: any = await pmsApi.getAttachmentUrls([key]);
            const url = (urls?.data?.data ?? urls?.data)?.[key];
            if (url) { urlToKey.set(url, key); swap(v, url); }
          } catch { /* the saved reference still works after the next reload */ }
        }
        return mark;
      }
      const k = urlToKey.get(v);
      return k ? FILE_MARK + k : v;
    }
    if (Array.isArray(v)) return Promise.all(v.map(walk));
    if (v && typeof v === 'object') {
      const out: any = {};
      for (const [k, x] of Object.entries(v)) out[k] = await walk(x);
      return out;
    }
    return v;
  };
  return walk(value);
}

/** Replaces every `pms-file:<key>` inside `roots` (arrays/objects, in place) with a signed link. */
export async function resolveFileRefs(roots: any[]): Promise<void> {
  const keys = new Set<string>();
  const collect = (v: any) => {
    if (typeof v === 'string') { if (v.startsWith(FILE_MARK)) keys.add(v.slice(FILE_MARK.length)); }
    else if (Array.isArray(v)) v.forEach(collect);
    else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  roots.forEach(collect);
  if (keys.size === 0) return;

  const map: Record<string, string> = {};
  const list = [...keys];
  for (let i = 0; i < list.length; i += 400) {
    try {
      const res: any = await pmsApi.getAttachmentUrls(list.slice(i, i + 400));
      Object.assign(map, res?.data?.data ?? res?.data ?? {});
    } catch (e) { console.warn('PMS: could not sign file links', e); }
  }
  Object.entries(map).forEach(([k, url]) => urlToKey.set(url, k));
  const replace = (v: any): any => {
    if (typeof v === 'string') { return v.startsWith(FILE_MARK) ? (map[v.slice(FILE_MARK.length)] ?? v) : v; }
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = replace(v[i]); return v; }
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) v[k] = replace(v[k]); return v; }
    return v;
  };
  roots.forEach(replace);
}
