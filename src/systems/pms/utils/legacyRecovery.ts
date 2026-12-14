// @ts-nocheck
// Phase 4 recovery: the old design kept work in this browser (localStorage + IndexedDB) and sometimes never sent it
// to the server. This finds records the server does not have and uploads them. It never deletes anything by itself.
import { pmsApi } from '../services/pmsApiClient';
import { STORAGE_KEYS, getFromStorage } from './storageManager';
import { externalize } from './pmsSync';
import { getFileFromIndexedDB } from './fileStorage';
import { loadAll } from './pmsLoader';
import { auditLegacyData } from './legacyData';

const DONE_FLAG = 'pms_legacy_recovered_v1';
const legacy = (key: string): any[] => {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return Array.isArray(v) ? v : []; } catch { return []; }
};
const legacyObj = (key: string): Record<string, any> => {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
};
const ids = (rows: any[], f = (r: any) => r.id) => new Set(rows.map(r => String(f(r))));

// idb:<id> markers point at files that only exist in this browser: pull the bytes back in so they can be uploaded
async function inlineIdb(v: any): Promise<any> {
  if (typeof v === 'string') {
    if (v.startsWith('idb:')) {
      try {
        const url = await getFileFromIndexedDB(v.slice(4));
        if (url?.startsWith('blob:')) { const blob = await (await fetch(url)).blob(); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); }); }
        return url || v;
      } catch { return v; }
    }
    return v;
  }
  if (Array.isArray(v)) return Promise.all(v.map(inlineIdb));
  if (v && typeof v === 'object') { const o: any = {}; for (const [k, x] of Object.entries(v)) o[k] = await inlineIdb(x); return o; }
  return v;
}
const prep = async (rec: any, project: string, kind: string) => externalize(await inlineIdb(rec), { project, kind });

export interface RecoveryPlan { label: string; missing: number; run: () => Promise<number> }

/** Compares this browser's saved records with the server's and lists what the server is missing. Call after loadAll(). */
export function planRecovery(): RecoveryPlan[] {
  const serverProjects = ids(getFromStorage(STORAGE_KEYS.PROJECTS) || [], p => p.serialNo);
  const known = (no: string) => serverProjects.has(String(no));
  const minors = getFromStorage(STORAGE_KEYS.MINORS) || [];
  const owners = new Set([...serverProjects, ...minors.map(m => String(m.id))]);
  const plans: RecoveryPlan[] = [];
  const add = (label: string, rows: any[], send: (r: any) => Promise<any>) => {
    if (rows.length) plans.push({ label, missing: rows.length, run: async () => { let n = 0; for (const r of rows) { try { await send(r); n++; } catch (e) { console.warn(`PMS recovery: ${label} failed`, e); } } return n; } });
  };

  const lm = legacy(STORAGE_KEYS.MINORS).filter(m => known(m.projectNo) && !ids(minors).has(String(m.id)));
  add('Minors', lm, async m => pmsApi.createMinor(m.projectNo, await prep(m, m.projectNo, 'minor')));
  // later items may belong to a minor recovered just above
  const ownerOk = (no: string) => owners.has(String(no)) || lm.some(m => String(m.id) === String(no));

  const serverDesigns = ids(getFromStorage(STORAGE_KEYS.DESIGNS) || [], d => d.projectNo);
  add('Designs', legacy(STORAGE_KEYS.DESIGNS).filter(d => ownerOk(d.projectNo) && !serverDesigns.has(String(d.projectNo)) && (d.rows || []).length),
    async d => pmsApi.upsertDesign(d.projectNo, await prep(d.rows, d.projectNo, 'design')));

  const entries = (key: string, label: string, create: (no: string, r: any) => Promise<any>) => {
    const have = ids(getFromStorage(key) || []);
    add(label, legacy(key).filter(r => ownerOk(r.projectNo) && !have.has(String(r.id))), async r => create(r.projectNo, await prep(r, r.projectNo, label.toLowerCase())));
  };
  entries(STORAGE_KEYS.EXECUTIONS, 'Execution entries', (no, r) => pmsApi.createExecution(no, r));
  entries(STORAGE_KEYS.ACTUALS, 'Actual measurements', (no, r) => pmsApi.createActual(no, r));
  entries(STORAGE_KEYS.MATERIAL_REQUIREMENTS, 'Material requirements', (no, r) => pmsApi.createMaterialRequirement(no, r));
  entries(STORAGE_KEYS.RM_BILLS, 'Bills', (no, r) => pmsApi.createRMBill(no, r));
  const haveStage = ids(getFromStorage(STORAGE_KEYS.STAGE_ENTRIES) || []);
  add('Stage entries', legacy(STORAGE_KEYS.STAGE_ENTRIES).filter(r => ownerOk(r.projectNo) && !haveStage.has(String(r.id))),
    async r => pmsApi.upsertStageEntry(r.id, await prep(r, r.projectNo, 'stage')));

  const perProject = (key: string, label: string, send: (r: any) => Promise<any>) => {
    const have = ids(getFromStorage(key) || [], r => r.projectNo);
    add(label, legacy(key).filter(r => known(r.projectNo) && !have.has(String(r.projectNo))), send);
  };
  perProject(STORAGE_KEYS.FINALIZE_CONSULTANT, 'Consultants', async r => pmsApi.upsertFinalizeConsultant(r.projectNo, await prep(r, r.projectNo, 'consultant')));
  perProject(STORAGE_KEYS.DRAWING_UPLOAD, 'Drawing uploads', async r => pmsApi.upsertDrawingUpload(r.projectNo, await prep(r, r.projectNo, 'drawing')));
  perProject(STORAGE_KEYS.FINAL_APPROVAL, 'Final approvals', async r => pmsApi.upsertFinalApproval(r.projectNo, r));
  perProject(STORAGE_KEYS.DRAWINGS, 'Drawings', async r => pmsApi.upsertDrawings(r.projectNo, await prep(r, r.projectNo, 'drawing')));

  const haveDocs = ids(getFromStorage(STORAGE_KEYS.DOCUMENTATION) || []);
  add('Documents', legacy(STORAGE_KEYS.DOCUMENTATION).filter(d => d.id && !haveDocs.has(String(d.id))), async d => {
    const r = await prep(d, d.projectName || 'general', 'document');
    const ref = String(r.fileData || '').startsWith('pms-file:') ? r.fileData : r.fileUrl;
    return pmsApi.createDocument({ ...r, fileData: '', fileUrl: ref || '' });
  });
  const haveLogs = ids(getFromStorage(STORAGE_KEYS.EMAIL_LOGS) || []);
  add('Email logs', legacy(STORAGE_KEYS.EMAIL_LOGS).filter(l => l.id && !haveLogs.has(String(l.id))), r => pmsApi.createEmailLog(r));

  const serverImf = getFromStorage(STORAGE_KEYS.PRODUCT_IMF) || {};
  const imfRows = Object.entries(legacyObj(STORAGE_KEYS.PRODUCT_IMF)).filter(([po, items]) => Array.isArray(items) && items.length && !(serverImf[po] || []).length);
  add('Product IMF', imfRows, ([po, items]) => pmsApi.upsertProductIMF(po, items));
  return plans;
}

export const hasLegacyData = (): boolean => !localStorage.getItem(DONE_FLAG) && auditLegacyData().rows.some(r => r.records > 0 && r.name !== 'USERS');

export async function runRecovery(plans: RecoveryPlan[], onProgress?: (label: string, done: number, total: number) => void) {
  const result: { label: string; uploaded: number; total: number }[] = [];
  for (const p of plans) {
    onProgress?.(p.label, 0, p.missing);
    const uploaded = await p.run();
    result.push({ label: p.label, uploaded, total: p.missing });
    onProgress?.(p.label, uploaded, p.missing);
  }
  await loadAll();
  const complete = result.every(r => r.uploaded === r.total);
  if (complete) { try { localStorage.setItem(DONE_FLAG, new Date().toISOString()); } catch { /* storage full: banner may show once more */ } }
  return { result, complete };
}

/** Only after a backup was downloaded and recovery finished: removes the old browser copies. */
export const clearLegacyData = () => {
  const drop: string[] = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith('pcb_')) drop.push(k); }
  drop.forEach(k => localStorage.removeItem(k));
  try { indexedDB.deleteDatabase('pcb_files_store_v1'); } catch { /* ignore */ }
};
