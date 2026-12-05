// @ts-nocheck
// Turns the Excavation / Pipe Laying / Back Filling columns of an uploaded DPR sheet into execution entries.
import { computeBackFillingValue } from './backFillingCalc';
import { generateId } from './helpers';

const STAGES = ['excavation', 'pipeLaying', 'backFilling'];
const hasWork = (row) => STAGES.some(s => row.progress?.[s]);

// Row indexes needing an entry: in each alignment, everything up to its last worked row. Pending rows
// in between get an unchecked entry, otherwise their length would be counted into the next done row.
const rowsToImport = (rows) => {
  const lastWorked = new Map();
  rows.forEach((r, i) => { if (hasWork(r)) lastWorked.set(r.alignment, i); });
  return rows.map((_, i) => i).filter(i => i <= (lastWorked.get(rows[i].alignment) ?? -1));
};

export const summarizeProgress = (rows) => ({
  total: rows.length,
  hasColumns: rows.some(r => r.progress),
  excavation: rows.filter(r => r.progress?.excavation).length,
  pipeLaying: rows.filter(r => r.progress?.pipeLaying).length,
  backFilling: rows.filter(r => r.progress?.backFilling).length,
  complete: rows.filter(r => STAGES.every(s => r.progress?.[s])).length,
});

export const buildExecutionEntries = (rows, projectNo, projectName, workDate = '') => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const submitDate = workDate || `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const submitTime = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const timestamp = `${submitDate.split('-').reverse().join('/')} ${submitTime}`;
  const entries = [];

  rowsToImport(rows).forEach(i => {
    const { progress = {}, ...row } = rows[i];
    const { alignment, valve, ...measures } = row;
    const valveName = String(valve ?? '').trim();
    const entry = {
      id: `${generateId()}_${i}`,
      timestamp,
      submissionDateTime: timestamp,
      submitDate,
      submitTime,
      createdAt: now.toISOString(),
      projectNo,
      projectName,
      serialNo: i + 1,
      alignment,
      remarks: progress.remarks || '',
      isHardRock: false,
      hardRockValue: '',
      excavation: Boolean(progress.excavation),
      pipeLaying: Boolean(progress.pipeLaying),
      backFilling: Boolean(progress.backFilling),
      backFillingValue: '',
      valve: Boolean(valveName),
      valveName,
      isValve: Boolean(valveName),
      design: { ...measures, valve: valve ?? '' },
      execution: { ...measures, valve: valveName || false, valveName },
      source: 'sheet-import',
    };
    if (entry.backFilling) {
      const value = computeBackFillingValue(entries, entry);
      entry.backFillingValue = value === null ? '' : value.toFixed(3);
    }
    entries.push(entry);
  });

  return entries;
};

const placeOf = (e) => `${String(e.alignment || '').trim().toUpperCase()}|${parseFloat(e.design?.chainage ?? e.execution?.chainage)}`;

// For an owner that already has entries: rows without one are added, earlier sheet imports gain newly
// completed stages, and anything entered by hand is left alone.
export const planImport = (incoming, existing) => {
  const bySerial = new Map(existing.map(e => [Number(e.serialNo), e]));
  const byPlace = new Map(existing.map(e => [placeOf(e), e]));
  const add = [];
  const update = [];
  incoming.forEach(entry => {
    const old = byPlace.get(placeOf(entry)) || bySerial.get(entry.serialNo);
    if (!old) { add.push(entry); return; }
    if (old.source !== 'sheet-import') return;
    const gained = STAGES.filter(s => entry[s] && !old[s]);
    if (!gained.length) return;
    const changes = Object.fromEntries(gained.map(s => [s, true]));
    if (gained.includes('backFilling')) changes.backFillingValue = entry.backFillingValue;
    const { id, createdAt, ...stamp } = entry;
    update.push({ id: old.id, changes: { ...changes, submitDate: stamp.submitDate, timestamp: stamp.timestamp, submissionDateTime: stamp.timestamp } });
  });
  return { add, update };
};
