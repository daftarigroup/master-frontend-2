import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { STATUSES, type Ticket, updateTicket, useAssignableUsers, useIsQueryAdmin, useTickets } from './api';

const control = 'h-9 rounded-lg border border-border bg-background px-2.5 text-[12px] outline-none focus:border-primary';
const card = 'rounded-xl border border-border bg-card shadow-xs';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

/** Whole days past the expected date, measured to resolution (or today while still open). */
const delayDays = (t: Ticket) => {
  const end = (t.resolvedAt ? new Date(t.resolvedAt) : new Date()).toLocaleDateString('en-CA');
  return Math.max(0, Math.round((Date.parse(end) - Date.parse(t.expectedDate)) / 86_400_000));
};

const Delay = ({ ticket }: { ticket: Ticket }) => {
  const days = delayDays(ticket);
  const label = days
    ? `${days} day${days > 1 ? 's' : ''} delay`
    : ticket.status === 'Resolved'
      ? 'Resolved on time'
      : 'On track';
  return (
    <span
      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ${days ? 'bg-destructive/10 text-destructive' : 'bg-success/10 text-success'}`}
    >
      {label}
    </span>
  );
};

const QueryTracker = () => {
  const { user } = useAuth();
  const isAdmin = useIsQueryAdmin();
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [system, setSystem] = useState('');
  const [viewing, setViewing] = useState<Ticket | null>(null);
  const { data: tickets = [], isLoading, isError, refetch, isFetching } = useTickets(scope);
  const { data: users = [] } = useAssignableUsers();

  const change = async (id: string, data: { status?: string; assignedToId?: string }) => {
    try {
      await updateTicket(id, data);
      await refetch();
      toast.success('Ticket updated');
    } catch {
      toast.error('Could not update the ticket');
    }
  };

  const term = search.trim().toLowerCase();
  const rows = tickets.filter(
    (t) =>
      (!status || t.status === status) &&
      (!system || t.systemName === system) &&
      (!term || [t.ticketNo, t.systemName, t.stage, t.problem].some((v) => v.toLowerCase().includes(term)))
  );
  const count = (s: string) => tickets.filter((t) => t.status === s).length;

  return (
    <div className="mx-auto w-full max-w-350 space-y-5 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold">Query & Ticket Tracker</h1>
          <p className="text-[13px] text-muted-foreground">Track raised queries and their resolution status.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => refetch()} disabled={isFetching}>
            Refresh
          </Button>
          <Button asChild>
            <Link to="/query/raise">Raise New Query</Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Total Queries', tickets.length], ...STATUSES.map((s) => [s, count(s)])].map(
          ([label, value]) => (
            <div key={label} className={`${card} p-4`}>
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">{label}</p>
              <p className="mt-1 text-[26px] font-bold tabular-nums">{value}</p>
            </div>
          )
        )}
      </div>

      <div className={card}>
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <input
            className={`${control} min-w-56 flex-1`}
            placeholder="Search by ticket no, system, page or problem…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {isAdmin &&
            (['mine', 'all'] as const).map((s) => (
              <Button key={s} size="sm" variant={scope === s ? 'default' : 'outline'} onClick={() => setScope(s)}>
                {s === 'mine' ? 'My Tickets' : 'All Tickets'}
              </Button>
            ))}
          <select className={control} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Status: All</option>
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select className={control} value={system} onChange={(e) => setSystem(e.target.value)}>
            <option value="">System: All</option>
            {[...new Set(tickets.map((t) => t.systemName))].sort().map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-300 text-left text-[12px]">
            <thead className="bg-muted/40 text-[10px] uppercase text-muted-foreground">
              <tr>
                {['Ticket No', 'Reported Date', 'Reported For', 'Assigned To', 'System', 'Stage / Page', 'Problem', 'Expected Solution', 'Expected Date', 'Delay', 'Status', 'View'].map((h) => (
                  <th key={h} className="px-3 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((t) => (
                <tr key={t.id} className="align-top">
                  <td className="whitespace-nowrap px-3 py-3 font-mono font-bold text-primary">{t.ticketNo}</td>
                  <td className="whitespace-nowrap px-3 py-3">{fmtDate(t.createdAt)}</td>
                  <td className="px-3 py-3">{t.reportedByName}</td>
                  <td className="px-3 py-3">
                    {isAdmin ? (
                      <select
                        aria-label={`Assignee for ${t.ticketNo}`}
                        className={control}
                        value={t.assignedToId}
                        onChange={(e) => change(t.id, { assignedToId: e.target.value })}
                      >
                        <option value="">Unassigned</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>{u.name}</option>
                        ))}
                      </select>
                    ) : (
                      t.assignedToName ?? 'Unassigned'
                    )}
                  </td>
                  <td className="px-3 py-3">{t.systemName}</td>
                  <td className="px-3 py-3">{t.stage}</td>
                  <td className="max-w-60 px-3 py-3"><p className="line-clamp-3 break-words">{t.problem}</p></td>
                  <td className="max-w-60 px-3 py-3"><p className="line-clamp-3 break-words">{t.expectedSolution}</p></td>
                  <td className="whitespace-nowrap px-3 py-3">{fmtDate(t.expectedDate)}</td>
                  <td className="px-3 py-3"><Delay ticket={t} /></td>
                  <td className="px-3 py-3">
                    {isAdmin || t.assignedToId === String(user?.id) ? (
                      <select
                        aria-label={`Status of ${t.ticketNo}`}
                        className={control}
                        value={t.status}
                        onChange={(e) => change(t.id, { status: e.target.value })}
                      >
                        {STATUSES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    ) : (
                      t.status
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <Button size="sm" variant="ghost" onClick={() => setViewing(t)}>View</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && (
          <p className="p-6 text-center text-[12px] text-muted-foreground">
            {isLoading ? 'Loading…' : isError ? "Couldn't load queries." : 'No queries found.'}
          </p>
        )}
      </div>

      <Dialog open={!!viewing} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          {viewing && (
            <>
              <DialogHeader>
                <DialogTitle>{viewing.ticketNo}</DialogTitle>
                <DialogDescription>{viewing.systemName} · {viewing.stage}</DialogDescription>
              </DialogHeader>
              <dl className="space-y-3 text-[13px]">
                {[
                  ['Reported for', viewing.reportedByName],
                  ['Assigned to', viewing.assignedToName ?? 'Unassigned'],
                  ['Status', viewing.status],
                  ['Expected date', fmtDate(viewing.expectedDate)],
                  ['Problem', viewing.problem],
                  ['Expected solution', viewing.expectedSolution],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-[10px] uppercase text-muted-foreground">{label}</dt>
                    <dd className="whitespace-pre-wrap break-words">{value}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default QueryTracker;
