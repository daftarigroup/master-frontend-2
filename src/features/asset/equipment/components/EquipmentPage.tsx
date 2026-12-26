import { lazy, Suspense, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import ViewOnlyGuard from '@/app/guards/ViewOnlyGuard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { MachineDocumentsPanel } from '@/features/asset/documents/components/MachineDocumentsPanel';
import { OwnershipBadge } from '@/features/asset/fleet/components/OwnershipBadge';
import { useMachineDetails } from '@/features/maintenancepro/machines/server/tanstackQuery/useMachinesQueries';
import { api } from '@/lib/axios';
import { hasPageAccess } from '@/lib/permissions';
import type { UserPermissions } from '@/types/sheets';

const AssetDetail = lazy(() => import('@/features/asset/asset/components/AssetDetail'));
const CostTracking = lazy(() => import('@/features/asset/cost/components/CostTracking'));
const MachineLogbook = lazy(() => import('@/features/asset/fleet/components/MachineLogbook'));
const MachineDetails = lazy(() => import('@/features/maintenancepro/machines/components/MachineDetails'));
const MachineRecord = lazy(() => import('@/features/maintenancepro/records/components/MachineRecord'));

type Key = 'assetAll' | 'assetCost' | 'assetDocuments' | 'maintMachines' | 'maintRecords' | 'maintAssignments';

// Each tab opens for whoever could open the page it replaces
const TABS: { id: string; label: string; keys: Key[] }[] = [
  { id: 'overview', label: 'Overview', keys: ['maintMachines', 'assetAll'] },
  { id: 'work', label: 'Work & Diesel', keys: ['assetAll'] },
  { id: 'service', label: 'Service & Repairs', keys: ['maintRecords', 'maintMachines'] },
  { id: 'parts', label: 'Parts', keys: ['maintMachines'] },
  { id: 'documents', label: 'Documents', keys: ['assetDocuments'] },
  { id: 'cost', label: 'Cost', keys: ['assetCost'] },
  { id: 'assignments', label: 'Assignment History', keys: ['maintAssignments'] },
];

interface History {
  assignments: { id: string; project: string; site: string | null; from: string; to: string | null; endReason: string | null; responsible: string | null }[];
  operators: { id: string; name: string | null; shift: string | null; from: string | null; to: string | null; ended: boolean }[];
}

const date = (v: string | null) => (v ? new Date(v).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

function HistoryTable({ title, head, rows }: { title: string; head: string[]; rows: { id: string; cells: ReactNode[] }[] }) {
  return (
    <section className="rounded-xl border bg-card p-3">
      <h2 className="mb-2 text-sm font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Nothing recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs">
              <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t">{r.cells.map((c, i) => <td key={i} className="whitespace-nowrap px-3 py-2">{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function AssignmentHistory({ machineId }: { machineId: string }) {
  const q = useQuery({
    queryKey: ['fleet', 'assignments', 'history', machineId],
    queryFn: () => api.get(`/fleet/machines/${machineId}/assignment-history`).then((r) => r.data.data as History),
  });
  if (q.isError) return <div role="alert" className="flex items-center gap-2 rounded-xl border p-4 text-sm">Could not load the history.<Button size="sm" onClick={() => q.refetch()}>Retry</Button></div>;
  if (!q.data) return <Skeleton className="h-40 w-full rounded-xl" />;
  return (
    <div className="space-y-3">
      <HistoryTable
        title="Projects"
        head={['Project', 'Site', 'From', 'To', 'Responsible', 'Reason ended']}
        rows={q.data.assignments.map((a) => ({ id: a.id, cells: [a.project, a.site ?? '—', date(a.from), a.to ? date(a.to) : 'Current', a.responsible ?? '—', a.endReason ?? '—'] }))}
      />
      <HistoryTable
        title="Operators"
        head={['Operator', 'Shift', 'From', 'To']}
        rows={q.data.operators.map((o) => ({ id: o.id, cells: [o.name ?? '—', o.shift ?? '—', date(o.from), o.to ? date(o.to) : 'Current'] }))}
      />
    </div>
  );
}

/** One page per machine (/asset/equipment/:id). */
export default function EquipmentPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [search, setSearch] = useSearchParams();
  const { user } = useAuth();
  const q = useMachineDetails(id);
  const machine = q.data as (typeof q.data & { assetId?: string | null }) | undefined;

  const can = (key: Key, mode: 'VIEW' | 'EDIT' = 'VIEW') => hasPageAccess(user, undefined, mode, key as keyof UserPermissions);
  const tabs = TABS.filter((t) => t.keys.some((k) => can(k)));
  if (tabs.length === 0) return <Navigate to="/" replace />;
  const wanted = search.get('tab');
  const tab = tabs.find((t) => t.id === wanted)?.id ?? tabs[0].id;

  // each part keeps the View / Edit rule of the page it came from
  const part = (key: Key, children: ReactNode) => can(key) && <ViewOnlyGuard locked={!can(key, 'EDIT')}>{children}</ViewOnlyGuard>;

  const content: Record<string, () => ReactNode> = {
    overview: () => (
      <>
        {part('maintMachines', <MachineDetails id={id} sections={['overview', 'purchases', 'analytics']} />)}
        {machine?.assetId && part('assetAll', <AssetDetail assetId={machine.assetId} />)}
      </>
    ),
    work: () => part('assetAll', <MachineLogbook machineId={id} />),
    service: () => (
      <>
        {part('maintRecords', <MachineRecord machineId={id} />)}
        {part('maintMachines', <MachineDetails id={id} sections={['maintenance', 'repairs']} />)}
      </>
    ),
    parts: () => part('maintMachines', <MachineDetails id={id} sections={['parts']} />),
    documents: () => part('assetDocuments', <MachineDocumentsPanel machineId={id} autoUpload={search.get('upload') === '1'} presetType={search.get('type') ?? undefined} />),
    cost: () => part('assetCost', <CostTracking embedded />),
    assignments: () => part('maintAssignments', <AssignmentHistory machineId={id} />),
  };


  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="icon" aria-label="Back to equipment"><Link to="/asset/equipment"><ArrowLeft className="size-5" /></Link></Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold md:text-xl">{machine?.name ?? 'Equipment'}</h1>
          {machine && <p className="text-xs text-muted-foreground"><span className="font-mono font-bold text-primary">{machine.assetCode}</span> · {machine.status.replace(/_/g, ' ')}</p>}
        </div>
        {machine && <OwnershipBadge value={machine.ownershipType === 'RENTED' || machine.ownershipType === 'HIRED' ? 'RENTED' : 'OWNED'} />}
      </header>

      {q.isError && !machine ? (
        <div role="alert" className="flex items-center gap-2 rounded-xl border p-4 text-sm"><AlertCircle className="size-4 text-destructive" aria-hidden /><span className="flex-1">This equipment was not found, or you cannot see it.</span><Button size="sm" onClick={() => q.refetch()}>Retry</Button></div>
      ) : (
        <Tabs
          value={tab}
          // a tab's own query values (month, log...) do not carry over to the next one
          onValueChange={(v) => setSearch({ tab: v }, { replace: true })}
        >
          <div className="overflow-x-auto">
            <TabsList className="w-max">
              {tabs.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}
            </TabsList>
          </div>
          <TabsContent value={tab} className="mt-3 space-y-4">
            <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>{content[tab]()}</Suspense>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
