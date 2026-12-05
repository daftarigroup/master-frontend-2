// Bookkeeping for the browser <-> server sync. Keys: m: minor, d: design, e: execution, a: actual.
const SEEN = 'pcb_sync_seen_v1';     // confirmed on the server at least once
const DIRTY = 'pcb_sync_dirty_v1';   // local change the server has not accepted yet
const DELETED = 'pcb_sync_deleted_v1'; // minors deleted here but not yet on the server

const read = (k: string): Set<string> => {
  try { return new Set(JSON.parse(localStorage.getItem(k) || '[]')); } catch { return new Set(); }
};
const write = (k: string, s: Set<string>) => {
  try { localStorage.setItem(k, JSON.stringify([...s])); } catch (err) { console.error(err); }
};
const change = (k: string, key: string, on: boolean) => {
  const s = read(k);
  if (on) s.add(key); else s.delete(key);
  write(k, s);
};

export const getSeen = () => read(SEEN);
export const saveSeen = (s: Set<string>) => write(SEEN, s);
export const getDirty = () => read(DIRTY);
export const setDirty = (key: string, on = true) => change(DIRTY, key, on);
export const getDeleted = () => read(DELETED);
export const setDeleted = (id: string, on = true) => change(DELETED, id, on);
