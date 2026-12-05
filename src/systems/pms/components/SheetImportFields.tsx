// @ts-nocheck
import React from 'react';
import { summarizeProgress } from '@/systems/pms/utils/progressImport';

const inputClass = 'w-full border border-gray-300 rounded px-3 py-1.5 bg-white text-gray-800 text-[13px] h-[34px]';

/** Sheet picker (multi-sheet workbooks), Work Date and the summary of completed work found. */
export default function SheetImportFields({ sheets, sheet, onSheet, rows, workDate, onWorkDate }) {
  const p = summarizeProgress(rows);
  return (
    <>
      {sheets.length > 1 && (
        <div className="space-y-1">
          <label className="block text-[13px] text-gray-700 uppercase tracking-tight">Select Sheet *</label>
          <select value={sheet} onChange={(e) => onSheet(e.target.value)} className={inputClass}>
            <option value="">Select a sheet from this file</option>
            {sheets.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
      )}
      {p.hasColumns && (
        <div className="bg-emerald-50 border border-emerald-200 rounded p-2.5 text-xs text-emerald-800 space-y-1.5">
          <p className="font-semibold">Completed work found in sheet (will be imported on save)</p>
          <p>Excavation: {p.excavation} · Pipe Laying: {p.pipeLaying} · Back Filling: {p.backFilling} (of {p.total} rows)</p>
          <p>All three done: {p.complete} · Not fully done: {p.total - p.complete}</p>
          <label className="block uppercase tracking-tight">Work Date *</label>
          <input type="date" value={workDate} onChange={(e) => onWorkDate(e.target.value)} className={inputClass} />
        </div>
      )}
    </>
  );
}
