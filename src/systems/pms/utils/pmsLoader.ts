// @ts-nocheck
// Loads everything from the server into the in-memory store. The server is the only source of truth:
// nothing here reads or writes localStorage. Pages keep calling the same sync getters (getMinors(), ...).
import { pmsApi, fetchProjects } from '../services/pmsApiClient';
import { STORAGE_KEYS, getFromStorage, saveToStorage, syncBackendPOsToLocal } from './storageManager';
import { toMinor } from '../data/mappers';
import { unwrapBill } from './rmBillMap';
import { whenIdle, writeEpoch, resolveFileRefs } from './pmsSync';

const body = (res: any) => (res && res.success !== undefined && 'data' in res ? res.data : (res?.data ?? res));
const d10 = (v: any) => (v ? String(v).split('T')[0] : '');

// ---- server row -> the record shape the screens already use -------------------------------------------
export const mapEntry = (row: any) => ({ ...(row.data || {}), id: row.data?.id || row.entry_id || String(row.id), projectNo: row.project_no });
export const mapStage = (row: any) => ({
  ...(row.data || {}), id: row.id,
  projectNo: row.data?.projectNo ?? row.project_no,
  stageNumber: row.data?.stageNumber ?? row.stage_number,
  stepIndex: row.data?.stepIndex ?? row.step_index,
});
export const mapDesign = (row: any) => ({ projectNo: row.project_no, rows: row.rows || [], updatedAt: row.updated_at, serverUpdatedAt: row.updated_at });
export const mapSchedule = (row: any) => ({
  minorId: row.minor_id, fileId: row.file_id || '', fileUrl: row.file_url || '', fileName: row.file_name || '',
  rows: row.rows || [], headers: row.headers || [], updatedAt: row.updated_at,
});
export const mapFinalize = (row: any) => ({ id: row.project_no, projectNo: row.project_no, consultants: row.consultants || [], updatedAt: row.updated_at });
export const mapDrawingUpload = (row: any) => ({
  ...(row.data || {}), id: row.project_no, projectNo: row.project_no,
  drawingDate: row.data?.drawingDate || d10(row.drawing_date),
  drawingFile: row.data?.drawingFile || row.drawing_file || '',
  drawingFileName: row.data?.drawingFileName || row.drawing_file_name || '',
  updatedAt: row.updated_at,
});
export const mapFinalApproval = (row: any) => ({
  id: row.project_no, projectNo: row.project_no, subDivision: !!row.sub_division, division: !!row.division,
  circleOffice: !!row.circle_office, ceoOffice: !!row.ceo_office, approvalDate: d10(row.approval_date),
  remarks: row.remarks || '', updatedAt: row.updated_at,
});
export const mapDrawings = (row: any) => ({ id: row.project_no, projectNo: row.project_no, minors: row.minors || [], updatedAt: row.updated_at });
export const mapMaterial = (row: any) => ({ ...(row.data || {}), id: row.data?.id || String(row.id), projectNo: row.data?.projectNo || row.project_no });
export const mapBill = (row: any) => unwrapBill(row) || ({
  id: String(row.id), projectNo: row.project_no, rmNo: row.rm_no || '', billNo: row.bill_no || '', billType: row.bill_type,
  billDate: d10(row.bill_date), totalAmount: row.total_amount != null ? Number(row.total_amount) : '', status: row.status,
  remarks: row.remarks || '', entries: row.entries || [], calculations: row.calculations || null, createdAt: row.created_at,
});
export const mapDocument = (r: any) => ({
  id: r.document_uid, fileName: r.file_name, title: r.title, docType: r.doc_type, projectNo: r.project_no || '',
  projectName: r.project_name || '', agreementNo: r.agreement_no || '', recipient: r.recipient || '', refNo: r.ref_no || '',
  date: d10(r.date), fileSize: r.file_size || '', fileType: r.file_type || '', fileData: '', fileUrl: r.file_url || '',
  remarks: r.remarks || '', uploadedBy: r.uploaded_by || '', uploadedAt: r.created_at,
});
export const mapEmailLog = (r: any) => ({
  id: r.log_uid, projectNo: r.project_no || '', projectName: r.project_name || '', agreementNo: r.agreement_no || '',
  to: r.to || '', cc: r.cc || '', subject: r.subject || '', body: r.body || '',
  attachedDocs: Array.isArray(r.attached_docs) ? r.attached_docs : [], sentAt: r.sent_at, status: r.status, sender: r.sender || '',
});

const mapLimit = async <T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> => {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const n = i++; out[n] = await fn(items[n]); }
  }));
  return out;
};

const emptyBuckets = () => ({
  minors: [], designs: [], executions: [], actuals: [], stages: [], materials: [], bills: [], schedules: [],
  finalize: [], drawingUpload: [], finalApproval: [], drawings: [],
});

let loading: Promise<void> | null = null;
export let lastLoadedAt = 0;
export const hasLoaded = () => lastLoadedAt > 0;

async function loadOnce(): Promise<void> {
  const projects = await fetchProjects();
  const failed = new Set<string>(); // projects whose data could not be fetched keep what is already in memory
  const b = emptyBuckets();

  await mapLimit(projects, 5, async (p) => {
    try {
      const data = body(await pmsApi.getFieldData(p.serialNo));
      b.minors.push(...(data.minors || []).map(toMinor));
      b.designs.push(...(data.designs || []).map(mapDesign));
      b.executions.push(...(data.executions || []).map(mapEntry));
      b.actuals.push(...(data.actuals || []).map(mapEntry));
      b.stages.push(...(data.stage_entries || []).map(mapStage));
      b.materials.push(...(data.material_requirements || []).map(mapMaterial));
      b.bills.push(...(data.rm_bills || []).map(mapBill));
      b.schedules.push(...(data.schedules || []).map(mapSchedule));
      if (data.finalize_consultant) b.finalize.push(mapFinalize(data.finalize_consultant));
      if (data.drawing_upload) b.drawingUpload.push(mapDrawingUpload(data.drawing_upload));
      if (data.final_approval) b.finalApproval.push(mapFinalApproval(data.final_approval));
      if (data.drawings) b.drawings.push(mapDrawings(data.drawings));
    } catch (e) {
      failed.add(p.serialNo);
      console.warn(`PMS: could not load ${p.serialNo}`, e);
    }
  });

  // anything for a project that failed to load stays as it was
  if (failed.size) {
    const oldMinors = (getFromStorage(STORAGE_KEYS.MINORS) || []).filter(m => failed.has(m.projectNo));
    const owners = new Set([...failed, ...oldMinors.map(m => m.id)]);
    const keep = (key: string, ownerOf: (r: any) => string, into: any[]) =>
      into.push(...(getFromStorage(key) || []).filter(r => owners.has(ownerOf(r))));
    b.minors.push(...oldMinors);
    keep(STORAGE_KEYS.DESIGNS, r => r.projectNo, b.designs);
    keep(STORAGE_KEYS.EXECUTIONS, r => r.projectNo, b.executions);
    keep(STORAGE_KEYS.ACTUALS, r => r.projectNo, b.actuals);
    keep(STORAGE_KEYS.STAGE_ENTRIES, r => r.projectNo, b.stages);
    keep(STORAGE_KEYS.MATERIAL_REQUIREMENTS, r => r.projectNo, b.materials);
    keep(STORAGE_KEYS.RM_BILLS, r => r.projectNo, b.bills);
    keep(STORAGE_KEYS.SCHEDULES, r => r.minorId, b.schedules);
    keep(STORAGE_KEYS.FINALIZE_CONSULTANT, r => r.projectNo, b.finalize);
    keep(STORAGE_KEYS.DRAWING_UPLOAD, r => r.projectNo, b.drawingUpload);
    keep(STORAGE_KEYS.FINAL_APPROVAL, r => r.projectNo, b.finalApproval);
    keep(STORAGE_KEYS.DRAWINGS, r => r.projectNo, b.drawings);
  }

  let documents = [], emailLogs = [], imf = {};
  const safe = async (fn, fallback, key) => {
    try { return await fn(); } catch (e) { console.warn(`PMS: could not load ${key}`, e); return fallback === undefined ? getFromStorage(key) : fallback; }
  };
  documents = (await safe(async () => (body(await pmsApi.listDocuments()) || []).map(mapDocument), undefined, STORAGE_KEYS.DOCUMENTATION)) || [];
  emailLogs = (await safe(async () => (body(await pmsApi.listEmailLogs()) || []).map(mapEmailLog), undefined, STORAGE_KEYS.EMAIL_LOGS)) || [];
  imf = (await safe(async () => body(await pmsApi.listProductIMF()) || {}, undefined, STORAGE_KEYS.PRODUCT_IMF)) || {};

  await resolveFileRefs([projects, b.drawingUpload, b.drawings, b.finalize, b.materials, b.schedules, b.minors, b.stages, b.executions, b.actuals, documents]);
  // documents keep their file in fileUrl (the server column); the viewers read either field
  documents.forEach(d => { if (!d.fileUrl && d.fileData) d.fileUrl = d.fileData; });

  // one swap at the end so a page never sees half-loaded data
  saveToStorage(STORAGE_KEYS.PROJECTS, projects);
  saveToStorage(STORAGE_KEYS.MINORS, b.minors);
  saveToStorage(STORAGE_KEYS.DESIGNS, b.designs);
  saveToStorage(STORAGE_KEYS.EXECUTIONS, b.executions);
  saveToStorage(STORAGE_KEYS.ACTUALS, b.actuals);
  saveToStorage(STORAGE_KEYS.STAGE_ENTRIES, b.stages);
  saveToStorage(STORAGE_KEYS.MATERIAL_REQUIREMENTS, b.materials);
  saveToStorage(STORAGE_KEYS.RM_BILLS, b.bills);
  saveToStorage(STORAGE_KEYS.SCHEDULES, b.schedules);
  saveToStorage(STORAGE_KEYS.FINALIZE_CONSULTANT, b.finalize);
  saveToStorage(STORAGE_KEYS.DRAWING_UPLOAD, b.drawingUpload);
  saveToStorage(STORAGE_KEYS.FINAL_APPROVAL, b.finalApproval);
  saveToStorage(STORAGE_KEYS.DRAWINGS, b.drawings);
  saveToStorage(STORAGE_KEYS.DOCUMENTATION, documents);
  saveToStorage(STORAGE_KEYS.EMAIL_LOGS, emailLogs);
  saveToStorage(STORAGE_KEYS.PRODUCT_IMF, imf);
  lastLoadedAt = Date.now();
}

/** Loads (or refreshes) everything. Safe to call often: concurrent calls share one run, and unsent saves are never overwritten. */
export function loadAll(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      await whenIdle();
      const epoch = writeEpoch;
      await loadOnce();
      if (epoch === writeEpoch) break; // no save started while we were fetching
    }
    try { await syncBackendPOsToLocal(); } catch { /* PO master is optional */ }
  })().finally(() => { loading = null; });
  return loading;
}
