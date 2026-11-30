import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { getOrderedNavConfig } from '@/layouts/global/config/navConfig';
import { hasPageAccess, isSystemPermitted } from '@/lib/permissions';
import type { UserPermissions } from '@/types/sheets';
import { createTicket, useAssignableUsers, useIsQueryAdmin } from './api';

const control =
  'w-full rounded-lg border border-border bg-background px-3 py-2 text-[13px] outline-none focus:border-primary';

const Field = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <label className="block space-y-1.5">
    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
      {label} <span className="text-destructive">*</span>
    </span>
    {children}
    {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
  </label>
);

const blank = { reportedById: '', systemName: '', stage: '', expectedDate: '', problem: '', expectedSolution: '' };

const RaiseQuery = () => {
  const { user } = useAuth();
  const isAdmin = useIsQueryAdmin();
  const { data: users = [] } = useAssignableUsers();
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof blank, value: string) => setForm((f) => ({ ...f, [key]: value }));

  // Only the systems and pages this user can actually open
  const systems = getOrderedNavConfig().filter(
    (s) => s.id !== 'global' && !s.disabled && isSystemPermitted(user, s)
  );
  const pages =
    systems
      .find((s) => s.name === form.systemName)
      ?.groups.flatMap((g) => g.items)
      .filter(
        (i) =>
          !i.hidden &&
          (!i.gateKey || hasPageAccess(user, undefined, 'VIEW', i.gateKey as keyof UserPermissions))
      ) ?? [];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.problem.trim() || !form.expectedSolution.trim()) {
      toast.error('Describe the problem and the expected solution');
      return;
    }
    setSaving(true);
    try {
      await createTicket({ ...form, reportedById: form.reportedById || undefined });
      toast.success('Query ticket submitted');
      setForm(blank);
    } catch {
      toast.error('Could not submit the query. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold">Raise a System Query</h1>
          <p className="text-[13px] text-muted-foreground">Report a problem or request an improvement.</p>
        </div>
        <Button asChild variant="outline">
          <Link to="/query/tracker">View Query Tracker</Link>
        </Button>
      </div>

      <form onSubmit={submit} className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-xs">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Reported by" hint="The person who reported this issue.">
            <select
              className={control}
              disabled={!isAdmin}
              value={form.reportedById}
              onChange={(e) => set('reportedById', e.target.value)}
            >
              <option value="">{user?.name || user?.username} (me)</option>
              {isAdmin &&
                users
                  .filter((u) => u.id !== String(user?.id))
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
            </select>
          </Field>
          <Field label="System name" hint="Only systems you have access to.">
            <select
              required
              className={control}
              value={form.systemName}
              onChange={(e) => setForm((f) => ({ ...f, systemName: e.target.value, stage: '' }))}
            >
              <option value="">Select system…</option>
              {systems.map((s) => (
                <option key={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Stage / page" hint="The screen where the issue occurs.">
            <select
              required
              className={control}
              disabled={!form.systemName}
              value={form.stage}
              onChange={(e) => set('stage', e.target.value)}
            >
              <option value="">Select page…</option>
              {pages.map((p) => (
                <option key={p.path}>{p.name}</option>
              ))}
              <option>Other</option>
            </select>
          </Field>
          <Field label="Expected completion date" hint="When you expect this to be resolved.">
            <input
              required
              type="date"
              className={control}
              min={new Date().toLocaleDateString('en-CA')}
              value={form.expectedDate}
              onChange={(e) => set('expectedDate', e.target.value)}
            />
          </Field>
        </div>
        <Field label="Problem description" hint={`${form.problem.length} characters`}>
          <textarea
            required
            rows={5}
            maxLength={5000}
            className={control}
            value={form.problem}
            onChange={(e) => set('problem', e.target.value)}
            placeholder="Describe the problem or error you see…"
          />
        </Field>
        <Field label="Expected solution" hint={`${form.expectedSolution.length} characters`}>
          <textarea
            required
            rows={4}
            maxLength={5000}
            className={control}
            value={form.expectedSolution}
            onChange={(e) => set('expectedSolution', e.target.value)}
            placeholder="What should happen instead?"
          />
        </Field>
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={() => setForm(blank)}>
            Clear Form
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Submitting…' : 'Submit Query Ticket'}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default RaiseQuery;
