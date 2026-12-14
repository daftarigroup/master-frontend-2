// API (snake_case) -> the shapes the PMS screens already use. Pure functions, unit-testable.
import { normalizeProject } from '../services/pmsApiClient';

export const unwrap = (res: any) => (res && typeof res === 'object' && 'data' in res && 'success' in res ? res.data : (res?.data ?? res));

export const toMinor = (m: any) => {
  const mapped = {
    id: m.id, projectNo: m.project_no, minorName: m.minor_name, contractorName: m.contractor_name,
    poNumber: m.po_number, scheduleFile: m.schedule_file, scheduleFileId: m.schedule_file_id,
    scheduleFileName: m.schedule_file_name, scheduleRows: m.schedule_rows,
    scheduleHeaders: m.schedule_headers, createdAt: m.created_at,
  };
  return Object.fromEntries(Object.entries(mapped).filter(([, v]) => v !== null && v !== undefined));
};

export const toProject = (raw: any) => normalizeProject(raw);

/** Same result the old getProjectOrMinor() gave, built from fresh server data instead of the browser cache. */
export const mergeMinorIntoProject = (parent: any, minor: any) => ({
  ...parent,
  serialNo: minor.id,
  projectName: `${parent.projectName} (${minor.minorName})`,
  originalProjectName: parent.projectName,
  minorName: minor.minorName,
  contractorName: minor.contractorName || parent.contractorName,
  isMinor: true,
  parentProjectNo: parent.serialNo,
  poNumber: minor.poNumber || parent.poNumber || '',
  scheduleFile: minor.scheduleFile || '',
  scheduleFileId: minor.scheduleFileId || '',
  scheduleFileName: minor.scheduleFileName || '',
  rows: minor.scheduleRows || [],
  headers: minor.scheduleHeaders || [],
});
