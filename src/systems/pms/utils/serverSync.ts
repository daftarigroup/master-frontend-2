// @ts-nocheck
// Loads minors, designs, executions and actuals from the server into the browser cache, and uploads
// whatever so far exists only in this browser.
import { pmsApi } from '../services/pmsApiClient';
import { STORAGE_KEYS, getFromStorage, saveToStorage } from './storageManager';
import { getSeen, saveSeen, getDirty, setDirty, getDeleted, setDeleted } from './syncState';

const stable = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x))
  ? Object.keys(x).sort().reduce((o, k) => ({ ...o, [k]: x[k] }), {}) : x);
const untouched = (row) => Math.abs(new Date(row.updated_at) - new Date(row.created_at)) < 1000;
const list = (key) => getFromStorage(key) || [];

const toLocalMinor = (m) => {
  const mapped = {
    id: m.id, projectNo: m.project_no, minorName: m.minor_name, contractorName: m.contractor_name,
    poNumber: m.po_number, scheduleFile: m.schedule_file, scheduleFileId: m.schedule_file_id,
    scheduleFileName: m.schedule_file_name, scheduleRows: m.schedule_rows,
    scheduleHeaders: m.schedule_headers, createdAt: m.created_at,
  };
  return Object.fromEntries(Object.entries(mapped).filter(([, v]) => v !== null && v !== undefined));
};

// Merges one entry list (executions or actuals) for the given owners; returns the uploads still to do
const mergeEntries = ({ storageKey, prefix, rows, owners, gone, seen, dirty, create, update }) => {
  const uploads = [];
  const remote = new Map(rows.map(r => [String(r.entry_id || r.id), r]));
  const merged = [];

  list(storageKey).forEach(local => {
    if (gone.has(local.projectNo)) return;
    if (!owners.has(local.projectNo)) { merged.push(local); return; }
    const key = `${prefix}:${local.id}`;
    const row = remote.get(String(local.id));
    if (!row) {
      if (seen.has(key)) return; // deleted on the server
      merged.push(local);
      uploads.push(() => create(local.projectNo, local));
      return;
    }
    remote.delete(String(local.id));
    const server = { ...row.data, id: local.id, projectNo: row.project_no };
    const keepLocal = stable(server) !== stable(local) && (dirty.has(key) || (!seen.has(key) && untouched(row)));
    merged.push(keepLocal ? local : server);
    seen.add(key);
    if (keepLocal) uploads.push(() => update(local.id, local).then(() => setDirty(key, false)));
  });

  remote.forEach((row, id) => {
    merged.push({ ...row.data, id: row.data?.id || id, projectNo: row.project_no });
    seen.add(`${prefix}:${row.data?.id || id}`);
  });

  saveToStorage(storageKey, merged);
  return uploads;
};

export const syncProjectData = async (serialNo) => {
  const res: any = await pmsApi.getFieldData(serialNo);
  const data = res?.data?.minors ? res.data : res;
  const seen = getSeen();
  const dirty = getDirty();
  const deleted = getDeleted();
  const uploads = [];

  // Minors
  const remoteMinors = new Map(data.minors.map(m => [m.id, m]));
  const gone = new Set();
  const minors = [];
  list(STORAGE_KEYS.MINORS).forEach(local => {
    if (local.projectNo !== serialNo) { minors.push(local); return; }
    const row = remoteMinors.get(local.id);
    if (row) {
      remoteMinors.delete(local.id);
      seen.add(`m:${local.id}`);
      minors.push({ ...local, ...toLocalMinor(row) });
    } else if (seen.has(`m:${local.id}`)) {
      gone.add(local.id);
    } else {
      minors.push(local);
      uploads.push(() => pmsApi.createMinor(serialNo, local));
    }
  });
  remoteMinors.forEach((row, id) => {
    if (deleted.has(id)) {
      gone.add(id);
      uploads.push(() => pmsApi.deleteMinor(id).then(() => setDeleted(id, false)));
      return;
    }
    seen.add(`m:${id}`);
    minors.push(toLocalMinor(row));
  });
  saveToStorage(STORAGE_KEYS.MINORS, minors);

  const owners = new Set([serialNo, ...minors.filter(m => m.projectNo === serialNo).map(m => m.id)]);
  const mine = (row) => owners.has(row.project_no);

  // Designs
  const remoteDesigns = new Map(data.designs.filter(mine).map(d => [d.project_no, d]));
  const designs = [];
  list(STORAGE_KEYS.DESIGNS).forEach(local => {
    if (gone.has(local.projectNo)) return;
    if (!owners.has(local.projectNo)) { designs.push(local); return; }
    const key = `d:${local.projectNo}`;
    const row = remoteDesigns.get(local.projectNo);
    const push = () => pmsApi.upsertDesign(local.projectNo, local.rows).then(() => setDirty(key, false));
    if (!row) {
      designs.push(local);
      if (!seen.has(key) || dirty.has(key)) uploads.push(push);
      return;
    }
    remoteDesigns.delete(local.projectNo);
    const keepLocal = stable(row.rows) !== stable(local.rows) && (dirty.has(key) || (!seen.has(key) && untouched(row)));
    designs.push(keepLocal ? local : { projectNo: row.project_no, rows: row.rows, updatedAt: row.updated_at });
    seen.add(key);
    if (keepLocal) uploads.push(push);
  });
  remoteDesigns.forEach(row => {
    designs.push({ projectNo: row.project_no, rows: row.rows, updatedAt: row.updated_at });
    seen.add(`d:${row.project_no}`);
  });
  saveToStorage(STORAGE_KEYS.DESIGNS, designs);

  uploads.push(...mergeEntries({
    storageKey: STORAGE_KEYS.EXECUTIONS, prefix: 'e', rows: data.executions.filter(mine), owners, gone, seen, dirty,
    create: (no, e) => pmsApi.createExecution(no, e),
    update: (id, e) => pmsApi.updateExecution(id, { data: e }),
  }));
  uploads.push(...mergeEntries({
    storageKey: STORAGE_KEYS.ACTUALS, prefix: 'a', rows: data.actuals.filter(mine), owners, gone, seen, dirty,
    create: (no, a) => pmsApi.createActual(no, a),
    update: (id, a) => pmsApi.updateActual(id, { data: a }),
  }));
  saveSeen(seen);

  return uploads;
};

// One at a time and in order (a minor must exist before its design and entries)
const runUploads = async (uploads) => {
  for (const upload of uploads) {
    try { await upload(); } catch (err) { console.warn('PMS sync: upload failed, will retry next time', err); }
  }
};

let running = null;
export const syncAllProjectData = () => {
  if (running) return running;
  running = (async () => {
    const res: any = await pmsApi.listProjects();
    const projects = res?.data || res || [];
    const uploads = [];
    for (const p of projects) {
      if (!p.serial_no) continue;
      try { uploads.push(...await syncProjectData(p.serial_no)); }
      catch (err) { console.warn(`PMS sync: could not load ${p.serial_no}`, err); }
    }
    runUploads(uploads).finally(() => { running = null; });
  })().catch(err => { running = null; console.warn('PMS sync failed', err); });
  return running;
};
