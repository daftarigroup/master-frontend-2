// @ts-nocheck
import { buildChainageDiffMap } from './helpers';

const num = (v) => {
  const n = parseFloat(v);
  return Number.isNaN(n) ? 0 : n;
};
const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

const MURUM_THICKNESS = 0.3;

// Back Filling Value = (Soft Strata Qty + Hard Strata Qty) - Murum Bedding Qty - Pipe Area x Length.
// Uses the same per-row rules as the Excavation & Murum page: every quantity depends on the row
// above (by Serial No), so the new entry is slotted among the project's saved entries first.
// Returns the value for every entry, keyed by the entry object. A row only depends on rows of its own
// alignment, so a row whose predecessor is not saved yet never picks up another alignment's chainage.
const computeValues = (entries) => {
  const groups = new Map();
  [...entries].sort((a, b) => (a.serialNo ?? 0) - (b.serialNo ?? 0)).forEach(entry => {
    const key = `${entry.projectNo ?? ''}|${String(entry.alignment ?? '').trim().toUpperCase()}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  });

  const values = new Map();
  groups.forEach(list => {
    const diffMap = buildChainageDiffMap(list, e => e.execution?.chainage, e => e);
    let prev = null;
    let prevEntry = null;
    list.forEach(entry => {
      // If the row(s) just above this one are not saved yet (serial gap), the chainage difference would span
      // all the missing rows and blow the quantity up. Treat the length as 0 until they are saved; the value
      // then corrects itself because it is recomputed from the current rows.
      const hasGap = prevEntry && Number(entry.serialNo) - Number(prevEntry.serialNo) > 1;
      const length = hasGap ? 0 : (diffMap.get(entry) ?? 0);
      prevEntry = entry;
      const pipeDia = num(entry.execution?.pipeDia);
      const depthOfEx = num(entry.execution?.elevation) - num(entry.design?.cuttingLevel);
      const hardRock = entry.isHardRock ? num(entry.hardRockValue) : 0;
      const softRock = depthOfEx - hardRock;
      const width = round2(1.5 * (pipeDia / 1000) + 0.3);
      const area = round2(softRock * width);
      const area2 = round2(hardRock * width);
      const murumArea = width * MURUM_THICKNESS * 1.1;

      const meanArea = (area + (prev ? prev.area : 0)) / 2;
      const meanArea2 = (area2 + (prev ? prev.area2 : 0)) / 2;
      const softQty = round2(meanArea * length);
      const hardQty = round2(meanArea2 * length);
      const murumQty = length * ((murumArea + (prev ? prev.murumArea : 0)) / 2);
      const pipeAreaQty = (Math.PI / 4) * Math.pow(pipeDia / 1000, 2) * length;

      values.set(entry, softQty + hardQty - murumQty - pipeAreaQty);
      prev = { area, area2, murumArea };
    });
  });
  return values;
};

// Value for the entry being filled in: `entries` are the project's saved executions, `current` is the
// new one, slotted among them by Serial No.
export const computeBackFillingValue = (entries, current) => {
  const others = entries.filter(e => e.serialNo !== current.serialNo && (!current.id || e.id !== current.id));
  const row = { ...current, projectNo: current.projectNo ?? others[0]?.projectNo };
  return computeValues([...others, row]).get(row) ?? null;
};

// The saved value goes stale when a row above is saved, edited or deleted later, so it is recomputed
// from the current rows on every read.
export const withBackFillingValues = (entries) => {
  const values = computeValues(entries);
  return entries.map(e => (e.backFilling ? { ...e, backFillingValue: values.get(e).toFixed(3) } : e));
};
