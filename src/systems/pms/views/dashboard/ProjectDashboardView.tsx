import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useActiveProject } from '../../utils/activeProject';
import { useProjectDashboard, useRefreshDashboard, useSetBudget } from '../../data/hooks';
import { CountBars, DailyChart, PairBars, ProgressBars } from './DashboardCharts';

const inr = (v: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(v);
const num = (v: number) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(v);
const km = (m: number) => `${(m / 1000).toFixed(1)} km`;
const date = (d: string | null) =>
  d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
const pct = (done: number, total: number) => (total > 0 ? Math.min(100, (done / total) * 100) : null);
const stageName = (s: string) => (s === 'POCreated' ? 'PO made' : s.replace(/([a-z])([A-Z])/g, '$1 $2'));

function Bar({ done, total }: { done: number; total: number }) {
  const p = pct(done, total);
  if (p === null) return <span className="text-xs text-muted-foreground">{num(done)} m · No design</span>;
  return (
    <div className="min-w-28" title={`${num(done)} of ${num(total)} m`}>
      <div className="flex justify-between text-xs tabular-nums">
        <span>{num(done)} m</span>
        <span className="font-medium">{p.toFixed(0)}%</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

function Stat({ label, value, note, tone }: { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: string }) {
  return (
    <Card className="gap-0 py-0">
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className={`mt-1 text-xl font-bold tabular-nums ${tone ?? ''}`}>{value}</div>
        {note && <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>}
      </CardContent>
    </Card>
  );
}

function Section({ title, children, className = '' }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <Card className={`min-w-0 gap-0 py-0 ${className}`}>
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-sm font-semibold">{title}</CardTitle>
      </CardHeader>
      <CardContent className="p-4 pt-0">{children}</CardContent>
    </Card>
  );
}

function Table({ head, children, empty }: { head: string[]; children: React.ReactNode; empty?: string | false }) {
  if (empty) return <p className="py-4 text-center text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead className="border-b text-left text-xs text-muted-foreground">
          <tr>{head.map((h) => <th key={h} className="whitespace-nowrap px-2 py-2 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const Td = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => (
  <td className={`whitespace-nowrap px-2 py-2 ${className}`}>{children}</td>
);

function BudgetCard({ serial, budget, used, canEdit }: { serial: string; budget: number | null; used: number; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const save = useSetBudget(serial);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(value === '' ? null : Number(value), {
      onSuccess: () => setEditing(false),
      onError: (err: any) => toast.error(err?.message || 'Could not save the budget'),
    });
  };

  if (editing) {
    return (
      <Stat
        label="Budget (Rs)"
        value={
          <form onSubmit={submit} className="flex flex-wrap items-center gap-1">
            <Input type="number" min="0" step="0.01" autoFocus aria-label="Budget amount" className="h-8 w-full text-sm font-normal" value={value} onChange={(e) => setValue(e.target.value)} />
            <Button type="submit" size="sm" className="h-7 text-xs" disabled={save.isPending}>Save</Button>
            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(false)}>Cancel</Button>
          </form>
        }
      />
    );
  }

  const open = () => {
    setValue(budget === null ? '' : String(budget));
    setEditing(true);
  };
  const usedPct = budget ? (used / budget) * 100 : null;
  const tone = usedPct === null ? '' : usedPct > 100 ? 'text-red-600' : usedPct >= 80 ? 'text-amber-600' : '';
  return (
    <Stat
      label="Budget"
      tone={tone}
      value={budget === null ? 'Not set' : inr(budget)}
      note={
        <>
          {budget !== null && (
            <span className="block">
              {usedPct !== null && `${usedPct.toFixed(1)}% used · `}
              {used > budget ? `${inr(used - budget)} over` : `${inr(budget - used)} left`}
            </span>
          )}
          {canEdit && (
            <button type="button" className="font-medium text-emerald-700 underline" onClick={open}>
              {budget === null ? 'Set budget' : 'Change'}
            </button>
          )}
        </>
      }
    />
  );
}

function Dashboard({ serial }: { serial: string }) {
  const { data, isLoading, error } = useProjectDashboard(serial);
  const { refresh, refreshing } = useRefreshDashboard(serial);
  const [showHidden, setShowHidden] = useState(false);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-3 p-8 text-center">
        <p className="text-sm text-red-600">Could not load the dashboard ({(error as any)?.message || 'network error'}).</p>
        <Button variant="outline" size="sm" onClick={refresh}>Try again</Button>
      </div>
    );
  }

  const { minors, money, equipment, pipeline } = data;
  const hidden = minors.filter((m: any) => m.hidden).length;
  const visible = minors.filter((m: any) => !m.hidden);
  const rows = showHidden ? minors : visible;
  const sum = (k: string) => visible.reduce((s: number, m: any) => s + m[k], 0);
  const design = sum('design_m');
  // only minors that have a design count towards the project percentage
  const laid = visible.filter((m: any) => m.design_m > 0).reduce((s: number, m: any) => s + m.pl_m, 0);
  const overall = pct(laid, design);

  const billed = money ? money.subcon.billed + money.equipment.billed : 0;
  const paid = money ? money.subcon.paid + money.equipment.paid : 0;
  const balance = money ? money.subcon.balance + money.equipment.balance : 0;

  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const attention = [
    { n: pipeline.find((p: any) => p.stage === 'Pending')?.count ?? 0, one: 'indent to approve', many: 'indents to approve', to: '/pms/indents/approve' },
    { n: money?.subcon.to_calculate ?? 0, one: 'RA bill to calculate', many: 'RA bills to calculate', to: '/pms/billing/subcontractor' },
    { n: money?.subcon.unpaid ?? 0, one: 'sub contractor bill unpaid', many: 'sub contractor bills unpaid', to: '/pms/billing/subcontractor' },
    { n: money?.equipment.unpaid ?? 0, one: 'equipment bill unpaid', many: 'equipment bills unpaid', to: '/pms/billing/equipment' },
    { n: visible.filter((m: any) => m.gaps > 0).length, one: 'minor with missing rows', many: 'minors with missing rows', to: `/pms/minors/${encodeURIComponent(serial)}` },
  ].filter((a) => a.n > 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Project Dashboard</h1>
          <p className="text-xs text-muted-foreground">
            {data.project.name} ({data.project.serial_no}) · Updated {new Date(data.generated_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
          </p>
        </div>
        <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={refresh} disabled={refreshing}>
          <RefreshCw className={`size-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
        </Button>
      </div>

      <div className={`grid grid-cols-2 gap-3 ${money ? 'lg:grid-cols-5' : ''}`}>
        <Stat label="Pipe laid" value={overall === null ? '—' : `${overall.toFixed(1)}%`} note={`${km(laid)} of ${km(design)}`} />
        {money && (
          <>
            <Stat label="Billed" value={inr(billed)} note={count(money.subcon.bills + money.equipment.bills, 'bill', 'bills')} />
            <Stat label="Paid" value={inr(paid)} />
            <Stat label="To pay" value={inr(balance)} tone={balance > 0 ? 'text-amber-600' : ''} note={count(money.subcon.unpaid + money.equipment.unpaid, 'bill', 'bills')} />
            <BudgetCard serial={serial} budget={money.budget} used={billed} canEdit={data.can_edit_budget} />
          </>
        )}
      </div>

      {attention.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
          <AlertTriangle className="size-4 text-amber-600" />
          <span className="font-medium">Needs attention:</span>
          {attention.map((a) => (
            <Link key={a.one} to={a.to} className="rounded border border-amber-500/30 bg-background px-2 py-0.5 text-xs hover:underline">
              {count(a.n, a.one, a.many)}
            </Link>
          ))}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Section title="Daily pipe laying (30 days up to the last entry)">
          <DailyChart daily={data.daily} />
        </Section>
        <Section title="Design length and pipe laid, by minor">
          <ProgressBars rows={visible.filter((m: any) => m.design_m > 0 || m.pl_m > 0).map((m: any) => ({ name: m.name, done: m.pl_m, total: m.design_m }))} />
        </Section>
        <Section title="Excavation and backfilling (m³), by minor">
          <PairBars
            labels={['Excavation', 'Backfilling']}
            format={num}
            rows={visible.filter((m: any) => m.entries > 0).map((m: any) => ({ name: m.name, a: m.exc_m3, b: m.bf_m3 }))}
          />
        </Section>
        {money && (
          <Section title="Billed and paid">
            <PairBars
              labels={['Billed', 'Paid']}
              format={inr}
              rows={[
                { name: 'Sub contractor', a: money.subcon.billed, b: money.subcon.paid },
                { name: 'Equipment', a: money.equipment.billed, b: money.equipment.paid },
              ]}
            />
          </Section>
        )}
        <Section title="Indents by stage">
          <CountBars rows={pipeline.map((p: any) => ({ name: stageName(p.stage), count: p.count }))} />
          <Link to="/pms/indents/create" className="mt-3 inline-block text-xs text-muted-foreground underline">Open indents</Link>
        </Section>
      </div>

      <Section title="Minor-wise progress">
        <Table head={['Minor', 'Design', 'Excavation', 'Pipe laying', 'Backfilling', 'Exc. m³', 'Backfill m³', 'Last entry']} empty={!rows.length && 'No minors added yet'}>
          {rows.map((m: any) => (
            <tr key={m.id} className={`border-b ${m.hidden ? 'opacity-50' : ''}`}>
              <Td>
                <Link to={`/pms/execution-details/${encodeURIComponent(m.id)}`} className="font-medium text-emerald-700 hover:underline">{m.name}</Link>
                {m.gaps > 0 && <span className="ml-1.5 text-xs text-amber-600" title="Some serial numbers have no entry">missing rows</span>}
              </Td>
              <Td>{m.design_m ? `${num(m.design_m)} m` : '—'}</Td>
              <Td><Bar done={m.exc_m} total={m.design_m} /></Td>
              <Td><Bar done={m.pl_m} total={m.design_m} /></Td>
              <Td><Bar done={m.bf_m} total={m.design_m} /></Td>
              <Td>{num(m.exc_m3)}</Td>
              <Td>{num(m.bf_m3)}</Td>
              <Td>{date(m.last_entry)}</Td>
            </tr>
          ))}
          <tr className="font-semibold">
            <Td>Total</Td>
            <Td>{num(design)} m</Td>
            <Td>{num(sum('exc_m'))} m</Td>
            <Td>{num(sum('pl_m'))} m</Td>
            <Td>{num(sum('bf_m'))} m</Td>
            <Td>{num(sum('exc_m3'))}</Td>
            <Td>{num(sum('bf_m3'))}</Td>
            <Td>{null}</Td>
          </tr>
        </Table>
        {hidden > 0 && (
          <button type="button" className="mt-2 text-xs text-muted-foreground underline" onClick={() => setShowHidden((v) => !v)}>
            {showHidden ? 'Hide' : 'Show'} {count(hidden, 'duplicate minor', 'duplicate minors')} without entries
          </button>
        )}
      </Section>

      <div className="grid gap-4 xl:grid-cols-2">
        {money && (
          <Section title="Money">
            <Table head={['Type', 'Billed', 'Paid', 'Balance']}>
              {[['Sub contractor', money.subcon, '/pms/billing/subcontractor'], ['Equipment', money.equipment, '/pms/billing/equipment']].map(([label, m, to]: any) => (
                <tr key={label} className="border-b">
                  <Td><Link to={to} className="text-emerald-700 hover:underline">{label}</Link></Td>
                  <Td>{inr(m.billed)}</Td>
                  <Td>{inr(m.paid)}</Td>
                  <Td>{inr(m.balance)}</Td>
                </tr>
              ))}
            </Table>
            <p className="mt-2 text-xs text-muted-foreground">
              <Link to="/pms/indents/purchase-orders" className="underline">Orders placed (PO + WO)</Link>: {money.orders.count}, worth {inr(money.orders.value)}
              {money.department.bills > 0 && ` · Department bills (money coming in): ${inr(money.department.amount)}`}
            </p>
          </Section>
        )}

        <Section title="Equipment" className="xl:order-last xl:col-span-2">
          <p className="mb-2 text-sm">
            {num(equipment.requested)} requested · {equipment.wo_issued} lines with a work order · {equipment.linked} lines linked to a machine
          </p>
          <Table head={['Machine', 'Vendor', 'Work order', 'Used this month', 'Last log', ...(money ? ['Billed'] : [])]} empty={!equipment.machines.length && 'No machine linked yet'}>
            {equipment.machines.map((m: any) => (
              <tr key={m.id} className="border-b">
                <Td>{m.name}{m.reg_no ? ` (${m.reg_no})` : ''}</Td>
                <Td>{m.vendor || '—'}</Td>
                <Td>{m.wo || '—'}</Td>
                <Td>{num(m.usage_month)} {m.unit === 'KM' ? 'km' : 'hrs'}</Td>
                <Td>{date(m.last_log)}</Td>
                {money && <Td>{inr(money.machine_billed[m.id] ?? 0)}</Td>}
              </tr>
            ))}
          </Table>
        </Section>

        {money && (
          <>
            <Section title="Paid to whom">
              <Table head={['Vendor', 'Billed', 'Paid', 'Balance']} empty={!money.vendors.length && 'No bills yet'}>
                {money.vendors.map((v: any) => (
                  <tr key={v.name} className="border-b">
                    <Td className="max-w-56 truncate">{v.name}</Td>
                    <Td>{inr(v.billed)}</Td>
                    <Td>{inr(v.paid)}</Td>
                    <Td>{inr(v.balance)}</Td>
                  </tr>
                ))}
              </Table>
            </Section>
            <Section title="Recent payments">
              <Table head={['Date', 'Paid to', 'For', 'Mode', 'Amount']} empty={!money.recent_payments.length && 'No payments yet'}>
                {money.recent_payments.map((p: any, i: number) => (
                  <tr key={i} className="border-b">
                    <Td>{date(p.paid_on)}</Td>
                    <Td className="max-w-48 truncate">{p.name}</Td>
                    <Td>{p.type === 'SUBCON' ? 'Sub contractor' : 'Equipment'}</Td>
                    <Td>{p.mode || '—'}</Td>
                    <Td>{inr(p.amount)}</Td>
                  </tr>
                ))}
              </Table>
            </Section>
          </>
        )}
      </div>
    </div>
  );
}

export default function ProjectDashboardView() {
  const active = useActiveProject();
  const serial = active?.serialNo || active?.serial_no;
  if (!serial) return <Navigate to="/pms/projects" replace />;
  return <Dashboard key={serial} serial={serial} />;
}
