// Phase 0 safety net: look at (and back up) everything the old browser-cache design left on this device.
// Browsers may hold work that never reached the server. Nothing here deletes or changes data.
import { STORAGE_KEYS } from './storageManager';

const SYNC_KEYS = { seen: 'pcb_sync_seen_v1', dirty: 'pcb_sync_dirty_v1', deleted: 'pcb_sync_deleted_v1' };

const readJson = (k: string): any => {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; }
};

export interface LegacyAuditRow { key: string; name: string; records: number; kb: number }
export interface LegacyAudit {
  rows: LegacyAuditRow[];
  unsynced: string[];          // entries marked "dirty": changed here, server never accepted
  pendingDeletes: string[];    // minors deleted here but not on the server
  totalKb: number;
}

export const auditLegacyData = (): LegacyAudit => {
  const rows: LegacyAuditRow[] = Object.entries(STORAGE_KEYS).map(([name, key]) => {
    const raw = localStorage.getItem(key as string) || '';
    const val = readJson(key as string);
    return { key: key as string, name, records: Array.isArray(val) ? val.length : (val ? 1 : 0), kb: Math.round(raw.length / 1024) };
  });
  return {
    rows,
    unsynced: readJson(SYNC_KEYS.dirty) || [],
    pendingDeletes: readJson(SYNC_KEYS.deleted) || [],
    totalKb: rows.reduce((s, r) => s + r.kb, 0),
  };
};

/** Downloads every pcb_* key (+ sync bookkeeping) as one JSON file. Safe to run any time. */
export const downloadLegacyBackup = (): void => {
  const dump: Record<string, any> = { exportedAt: new Date().toISOString(), data: {} };
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)!;
    if (k.startsWith('pcb_') || k.startsWith('pms_')) dump.data[k] = localStorage.getItem(k);
  }
  const blob = new Blob([JSON.stringify(dump)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `pms-local-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};

// Console helpers: window.__pmsAudit() / window.__pmsBackup()
if (typeof window !== 'undefined') {
  (window as any).__pmsAudit = () => { const a = auditLegacyData(); console.table(a.rows); console.log('unsynced:', a.unsynced, 'pendingDeletes:', a.pendingDeletes); return a; };
  (window as any).__pmsBackup = downloadLegacyBackup;
}
