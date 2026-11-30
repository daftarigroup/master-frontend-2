import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  useAssignmentEvents,
  useProjectAssignments,
} from '../../deployment/server/tanstackQuery/useDeploymentQueries';
import { useEmployees } from '../../employee/server/tanstackQuery/useEmployeeQueries';
import type { Employee } from '../../employee/types/types';

const BENCH = 'Bench';
const isLeft = (s: string) => ['left', 'completed', 'terminated', 'resigned'].includes(s);

const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const control = 'h-10 rounded-lg border border-border bg-muted px-3 text-[13px] outline-none focus:border-primary';
const card = 'rounded-xl border border-border bg-card shadow-xs';

const MainHeadOffice = () => {
  const employeesQuery = useEmployees();
  const assignmentsQuery = useProjectAssignments();
  const { data: events = [] } = useAssignmentEvents();
  const employees = employeesQuery.data ?? [];
  const assignments = assignmentsQuery.data ?? [];

  const [search, setSearch] = useState('');
  const [project, setProject] = useState('');
  const [department, setDepartment] = useState('');
  const [selected, setSelected] = useState<Employee | null>(null);

  const projectByEmployee = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of assignmentsQuery.data ?? []) {
      if (a.status === 'active' || a.status === 'on_leave') map.set(a.employeeId, a.projectName);
    }
    return map;
  }, [assignmentsQuery.data]);

  const projectOf = (e: Employee) =>
    projectByEmployee.get(e.employeeId) ?? projectByEmployee.get(e.id) ?? BENCH;

  const current = employees.filter((e) => !isLeft(e.status));
  const deployed = current.filter((e) => projectOf(e) !== BENCH).length;
  const stats = [
    ['Total', employees.length],
    ['Current', current.length],
    ['Deployed', deployed],
    ['On Bench', current.length - deployed],
    ['On Notice', employees.filter((e) => e.status === 'on_notice').length],
    ['Left', employees.length - current.length],
  ] as const;

  const headcount = new Map<string, number>();
  for (const e of current) headcount.set(projectOf(e), (headcount.get(projectOf(e)) ?? 0) + 1);
  const projectRows = [...headcount].sort((a, b) => b[1] - a[1]);

  const departments = [...new Set(employees.flatMap((e) => (e.department?.name ? [e.department.name] : [])))].sort();

  const term = search.trim().toLowerCase();
  const rows = employees.filter(
    (e) =>
      (!term ||
        [e.name, e.empCode, e.phone, e.email, e.designation].some((v) => v?.toLowerCase().includes(term))) &&
      (!project || projectOf(e) === project) &&
      (!department || e.department?.name === department)
  );

  if (employeesQuery.isLoading || assignmentsQuery.isLoading) {
    return <p className="p-8 text-center text-[13px] text-muted-foreground">Loading…</p>;
  }
  if (employeesQuery.isError || assignmentsQuery.isError) {
    return <p className="p-8 text-center text-[13px] text-destructive">Couldn't load Head Office data.</p>;
  }

  const history = selected
    ? events.filter((ev) => ev.employeeId === selected.employeeId || ev.employeeId === selected.id)
    : [];
  const currentAssignment = selected
    ? assignments.find(
        (a) =>
          (a.employeeId === selected.employeeId || a.employeeId === selected.id) &&
          (a.status === 'active' || a.status === 'on_leave')
      )
    : undefined;

  return (
    <div className="mx-auto w-full max-w-350 grow space-y-5 px-4 pt-6 pb-10 text-foreground sm:px-6 lg:px-8">
      <h1 className="text-[22px] font-bold">Head Office</h1>

      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map(([label, value]) => (
          <div key={label} className={`${card} p-4`}>
            <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
            <p className="mt-1 text-[28px] font-bold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <div className={`${card} p-4`}>
        <h2 className="mb-3 text-[14px] font-semibold">Headcount by project</h2>
        <div className="flex flex-wrap gap-2">
          {projectRows.map(([name, count]) => (
            <button
              key={name}
              type="button"
              aria-pressed={project === name}
              onClick={() => setProject(project === name ? '' : name)}
              className={`rounded-lg border px-3 py-1.5 text-[12px] ${project === name ? 'border-primary bg-primary/10' : 'border-border'}`}
            >
              {name} <span className="font-bold tabular-nums">{count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2.5 md:flex-row">
        <input
          className={`${control} flex-1`}
          placeholder="Search name, ID, phone, email or designation…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className={control} value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">All Projects</option>
          {[...new Set([BENCH, ...projectByEmployee.values()])].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <select className={control} value={department} onChange={(e) => setDepartment(e.target.value)}>
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
      </div>

      <div className={`${card} overflow-x-auto`}>
        <table className="w-full min-w-200 text-left text-[12px]">
          <thead className="bg-muted/40 text-[10px] uppercase text-muted-foreground">
            <tr>
              {['Employee', 'ID', 'Department', 'Designation', 'Project', 'Joined', 'Status'].map((h) => (
                <th key={h} className="px-4 py-3">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((e) => (
              <tr key={e.id} className="hover:bg-muted/40">
                <td className="px-4 py-3">
                  <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setSelected(e)}>
                    {e.name}
                  </button>
                </td>
                <td className="px-4 py-3 font-mono">{e.empCode ?? e.employeeId}</td>
                <td className="px-4 py-3">{e.department?.name ?? '—'}</td>
                <td className="px-4 py-3">{e.designation ?? '—'}</td>
                <td className="px-4 py-3">{projectOf(e)}</td>
                <td className="px-4 py-3">{fmtDate(e.joiningDate)}</td>
                <td className="px-4 py-3 capitalize">{e.status.replace('_', ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-6 text-center text-[12px] text-muted-foreground">No employees found.</p>}
      </div>

      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription>{selected.designation ?? 'Employee'}</DialogDescription>
              </DialogHeader>
              <dl className="grid grid-cols-2 gap-3 text-[13px]">
                {[
                  ['Employee ID', selected.empCode ?? selected.employeeId],
                  ['Phone', selected.phone],
                  ['Email', selected.email],
                  ['Department', selected.department?.name],
                  ['Joined', fmtDate(selected.joiningDate)],
                  ['Work Location', selected.workLocation],
                  ['Manager', selected.managerName],
                  ['Blood Group', selected.bloodGroup],
                  ['Current Project', currentAssignment?.projectName ?? BENCH],
                  ['Last Working Day', fmtDate(selected.lastWorkingDay)],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-[10px] uppercase text-muted-foreground">{label}</dt>
                    <dd className="break-words font-medium">{value || '—'}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="text-[13px] font-semibold">Assignment history</h3>
              {history.length === 0 && <p className="text-[12px] text-muted-foreground">No history recorded.</p>}
              <ul className="space-y-2 text-[12px]">
                {history.map((ev) => (
                  <li key={ev.id} className="flex justify-between gap-3 rounded-lg border border-border p-2.5">
                    <span>
                      <span className="font-semibold uppercase">{ev.eventType}</span>{' '}
                      {ev.toProjectName || ev.fromProjectName}
                    </span>
                    <span className="text-muted-foreground">{fmtDate(ev.timestamp)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MainHeadOffice;
