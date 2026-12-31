// @ts-nocheck
// Hired equipment billing: pay max(actual runtime hours, minimum monthly hours) / 8 x rate per day (8 hours = 1 day), for a From–To date range
// (the monthly minimum is prorated by days).
// Actual hours come from the machine's APPROVED work logs (Assets > Work Logs) in those dates. Logs that are pending,
// rejected or still open are left out and reported as warnings rather than quietly dropped.
import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { RefreshCw, Calculator, FileText, Trash2, AlertTriangle, Eye } from 'lucide-react';
import { pmsApi } from '../../services/pmsApi';
import EquipmentBillDocument from './EquipmentBillDocument';
import { billDays } from './billDays';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const inr = (v: any) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const unwrap = (res: any) => (Array.isArray(res) ? res : res?.data ?? []);
const day = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
// first and last day of the current month, in local time
const thisMonth = () => {
  const now = new Date();
  const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { from: ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to: ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
};
import { BillPaymentDialog, useBillPayments, money } from './BillPaymentDialog';

export default function EquipmentBillingView() {
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [contracts, setContracts] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [sel, setSel] = useState<any | null>(null);
  const [fromDate, setFromDate] = useState(() => thisMonth().from);
  const [toDate, setToDate] = useState(() => thisMonth().to);
  const [minHours, setMinHours] = useState('');
  const [rate, setRate] = useState('');
  const [gst, setGst] = useState('18');
  const [remarks, setRemarks] = useState('');
  const [preview, setPreview] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [openBillId, setOpenBillId] = useState<number | null>(null);
  const [payBill, setPayBill] = useState<any>(null);
  const { paidOn, loaded: paymentsLoaded, reload: reloadPayments } = useBillPayments('EQUIPMENT');

  const load = async () => {
    setLoading(true);
    try {
      const [c, b] = await Promise.all([pmsApi.get('/equipment-billing/contracts'), pmsApi.get('/equipment-bills')]);
      setContracts(unwrap(c));
      setBills(unwrap(b));
    } catch (e: any) {
      toast.error(e?.message || 'Failed to load equipment billing');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const pick = (c: any) => {
    setSel(c);
    setPreview(null);
    setMinHours(c.min_monthly_hours ? String(c.min_monthly_hours) : '');
    setRate(c.rate_per_day ? String(c.rate_per_day) : '');
    setGst(String(c.gst_percent ?? 18));
    setRemarks('');
  };

  const params = () => ({ machine_id: sel.machine_id, from_date: fromDate, to_date: toDate, min_hours: minHours, rate_per_day: rate, gst_percent: gst });

  const calculate = async () => {
    if (!sel) return;
    setBusy(true);
    try {
      const q = new URLSearchParams(Object.entries(params()).map(([k, v]) => [k, String(v)])).toString();
      const res = await pmsApi.get(`/equipment-billing/preview?${q}`);
      if (res?.success === false) throw new Error(res.error || 'Could not calculate');
      setPreview(res?.data ?? null);
    } catch (e: any) {
      setPreview(null);
      toast.error(e?.message || 'Could not calculate');
    } finally {
      setBusy(false);
    }
  };

  const sheet = preview ? billDays(preview.from_date, preview.to_date, preview.logs) : null;

  const generate = async () => {
    setBusy(true);
    try {
      const res = await pmsApi.post('/equipment-bills', { ...params(), po_number: sel.po_number, remarks });
      if (res?.success === false) throw new Error(res.error || 'Could not generate the bill');
      toast.success(`Bill ${res?.data?.bill_no || ''} generated`);
      setPreview(null);
      setSel(null);
      await load();
      setTab('history');
      if (res?.data?.id) setOpenBillId(res.data.id);
    } catch (e: any) {
      toast.error(e?.message || 'Could not generate the bill');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (b: any) => {
    if (!window.confirm(`Delete bill ${b.bill_no}?`)) return;
    try {
      const res = await pmsApi.delete(`/equipment-bills/${b.id}`);
      if (res?.success === false) throw new Error(res.error || 'Could not delete');
      toast.success('Bill deleted');
      load();
    } catch (e: any) {
      toast.error(e?.message || 'Could not delete');
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Equipment Billing</h1>
          <p className="text-xs text-slate-500">Hired equipment is paid for the higher of actual runtime hours (approved work logs) and the minimum hours for the selected dates.</p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading} className="h-9 text-xs gap-1.5">
          <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} /> Refresh
        </Button>
      </div>

      <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
        {(['new', 'history'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn('px-4 py-1.5 rounded-lg', tab === t ? 'bg-white shadow-sm text-slate-900' : 'text-slate-500')}>
            {t === 'new' ? 'Generate Bill' : `Bill History (${bills.length})`}
          </button>
        ))}
      </div>

      {tab === 'new' && (
        <>
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <div className="px-4 py-3 bg-slate-50 border-b text-xs font-bold text-slate-700">Select equipment (with a Work Order)</div>
            <Table>
              <TableHeader>
                <TableRow>
                  {['Equipment', 'Reg. No', 'Meter', 'Work Order', 'Project', 'Vendor', 'Min Hrs/Month', 'Rate / Day (8 hrs)', ''].map((h) => (
                    <TableHead key={h} className="text-xs font-bold">{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {contracts.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="h-24 text-center text-xs text-slate-500">No equipment with a Work Order yet. Raise a Work Order for an asset first.</TableCell></TableRow>
                ) : contracts.map((c) => (
                  <TableRow key={c.indent_item_id} className={cn('text-xs', sel?.indent_item_id === c.indent_item_id && 'bg-amber-50')}>
                    <TableCell className="font-semibold">
                      {c.machine_name}
                      {c.ownership_type && c.ownership_type !== 'RENTED' && (
                        <span className="ml-1 text-[10px] font-semibold text-amber-700">({c.ownership_type})</span>
                      )}
                    </TableCell>
                    <TableCell>{c.registration_no || '-'}</TableCell>
                    <TableCell className={cn(c.reading_unit !== 'HOURS' && 'text-amber-700 font-semibold')}>{c.reading_unit || '-'}</TableCell>
                    <TableCell className="text-blue-700 font-semibold">{c.po_number}</TableCell>
                    <TableCell>{c.project_name}</TableCell>
                    <TableCell>{c.vendor_name}</TableCell>
                    <TableCell>{c.min_monthly_hours || <span className="text-amber-700 font-semibold">not set</span>}</TableCell>
                    <TableCell>{c.rate_per_day ? inr(c.rate_per_day) : <span className="text-amber-700 font-semibold">not set</span>}</TableCell>
                    <TableCell>
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => pick(c)}>Select</Button>
                      {c.ready === false && <div className="text-[10px] text-amber-700 mt-0.5 max-w-[12rem]">{c.blocked_reason} — enter both below.</div>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <Dialog open={!!sel} onOpenChange={(o) => { if (!o) { setSel(null); setPreview(null); } }}>
            <DialogContent className="sm:max-w-5xl max-h-[90vh] overflow-y-auto" onInteractOutside={(e) => e.preventDefault()}>
              {sel && (
            <div className="min-w-0 space-y-4">
              <DialogHeader>
                <DialogTitle className="text-sm">Generate bill: {sel.machine_name} ({sel.po_number})</DialogTitle>
                <DialogDescription className="text-xs">{sel.vendor_name} · {sel.project_name}</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="space-y-1"><Label className="text-xs">From date</Label><Input type="date" value={fromDate} max={toDate} onChange={(e) => { setFromDate(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">To date</Label><Input type="date" value={toDate} min={fromDate} onChange={(e) => { setToDate(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Min hours / month</Label><Input type="number" min="1" step="any" value={minHours} onChange={(e) => { setMinHours(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Rate per day, 8 hrs (₹)</Label><Input type="number" min="0" step="any" value={rate} onChange={(e) => { setRate(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">GST %</Label><Input type="number" min="0" step="any" value={gst} onChange={(e) => { setGst(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="flex items-end"><Button onClick={calculate} disabled={busy} className="h-9 text-xs gap-1.5 w-full"><Calculator className="w-3.5 h-3.5" /> Calculate</Button></div>
              </div>

              {preview && (
                <div className="space-y-4">
                  {preview.warnings?.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 uppercase tracking-wide">
                        <AlertTriangle className="w-3.5 h-3.5" /> Check before generating
                      </div>
                      <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-amber-900">
                        {preview.warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}
                      </ul>
                    </div>
                  )}

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <Stat
                      label="Actual hours (approved logs)"
                      value={preview.actual_hours}
                      sub={`${preview.log_count} approved log entr${preview.log_count === 1 ? 'y' : 'ies'}${
                        preview.excluded_logs && (preview.excluded_logs.pending || preview.excluded_logs.rejected || preview.excluded_logs.open)
                          ? ` · excluded: ${[
                              preview.excluded_logs.pending ? `${preview.excluded_logs.pending} pending` : null,
                              preview.excluded_logs.rejected ? `${preview.excluded_logs.rejected} rejected` : null,
                              preview.excluded_logs.open ? `${preview.excluded_logs.open} open` : null,
                            ].filter(Boolean).join(', ')}`
                          : ''
                      }`}
                    />
                    <Stat
                      label="Minimum hours"
                      value={preview.min_hours}
                      sub={`${preview.days} day${preview.days === 1 ? '' : 's'} at ${preview.monthly_min_hours} hrs / month`}
                    />
                    <Stat label="Billable hours" value={preview.billable_hours} sub={preview.shortfall_hours > 0 ? `Short by ${preview.shortfall_hours} hrs: billed at minimum` : preview.extra_hours > 0 ? `${preview.extra_hours} hrs above minimum` : 'Exactly minimum'} accent />
                    <Stat label="Total (incl. GST)" value={inr(preview.total_amount)} sub={`${inr(preview.base_amount)} + GST ${inr(preview.gst_amount)}`} accent />
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader><TableRow>{['Date', 'Log No', 'Shift', 'Meter From → To', 'Runtime Hours', 'Operator', 'Remarks'].map((h) => <TableHead key={h} className="text-xs font-bold">{h}</TableHead>)}</TableRow></TableHeader>
                      <TableBody>
                        {sheet.rows.map(({ key, date, log: l }) => !l ? (
                          <TableRow key={key} className="text-xs bg-slate-50 text-slate-400">
                            <TableCell>{new Date(date).toLocaleDateString('en-IN')}</TableCell>
                            <TableCell>-</TableCell>
                            <TableCell>-</TableCell>
                            <TableCell>-</TableCell>
                            <TableCell>0</TableCell>
                            <TableCell>-</TableCell>
                            <TableCell>Not run (no approved log)</TableCell>
                          </TableRow>
                        ) : (
                          <TableRow key={key} className={cn('text-xs', l.flagged && 'bg-amber-50')}>
                            <TableCell>{new Date(l.date).toLocaleDateString('en-IN')}</TableCell>
                            <TableCell className="text-slate-500">{l.log_number || '-'}</TableCell>
                            <TableCell>{l.shift || '-'}</TableCell>
                            <TableCell className="text-slate-500">{l.meterFrom} → {l.meterTo}</TableCell>
                            <TableCell className="font-semibold">{l.runtimeHours}</TableCell>
                            <TableCell>{l.operatorName || '-'}</TableCell>
                            <TableCell>{l.flagged ? `⚠ ${(l.flagReasons || []).join(', ') || 'flagged'}` : l.remarks || '-'}</TableCell>
                          </TableRow>
                        ))}
                        <TableRow className="text-xs font-bold bg-amber-50 border-t-2 border-amber-300">
                          <TableCell>TOTAL</TableCell>
                          <TableCell colSpan={2}>{sheet.total.days} days</TableCell>
                          <TableCell>{sheet.total.meterFrom === null ? '-' : `${sheet.total.meterFrom} → ${sheet.total.meterTo}`}</TableCell>
                          <TableCell>{sheet.total.hours}</TableCell>
                          <TableCell colSpan={2}>Run: {sheet.total.ranDays} days · Not run: {sheet.total.idleDays} days</TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </div>

                  {preview.already_billed ? (
                    <p className="text-xs font-semibold text-red-600">Some of these dates are already billed ({preview.already_billed}).</p>
                  ) : (
                    <div className="flex items-end gap-3">
                      <div className="flex-1 space-y-1"><Label className="text-xs">Remarks</Label><Input value={remarks} onChange={(e) => setRemarks(e.target.value)} className="h-9 text-xs" /></div>
                      <Button onClick={generate} disabled={busy} className="h-9 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700"><FileText className="w-3.5 h-3.5" /> Generate Bill</Button>
                    </div>
                  )}
                </div>
              )}
            </div>
              )}
            </DialogContent>
          </Dialog>
        </>
      )}

      {tab === 'history' && (
        <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                {['Bill No', 'Period', 'Vendor Name', 'Equipment', 'Work Order', 'Project', 'Actual', 'Min', 'Billable', 'Rate/Day', 'Total', 'Paid', 'Balance', 'Status', 'Payment', ''].map((h) => <TableHead key={h} className="text-xs font-bold">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {bills.length === 0 ? (
                <TableRow><TableCell colSpan={16} className="h-24 text-center text-xs text-slate-500">No equipment bills yet.</TableCell></TableRow>
              ) : bills.map((b) => (
                <TableRow key={b.id} className="text-xs">
                  <TableCell>
                    <button
                      onClick={() => setOpenBillId(b.id)}
                      className="font-semibold text-blue-700 hover:text-blue-900 hover:underline"
                      title="Open the bill"
                    >
                      {b.bill_no}
                    </button>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{day(b.period_from)} – {day(b.period_to)}</TableCell>
                  <TableCell className="font-semibold">{b.vendor_name || '-'}</TableCell>
                  <TableCell>{b.machine_name}{b.registration_no ? ` (${b.registration_no})` : ''}</TableCell>
                  <TableCell>{b.po_number}</TableCell>
                  <TableCell>{b.project_name}</TableCell>
                  <TableCell>{b.actual_hours}</TableCell>
                  <TableCell>{b.min_hours}</TableCell>
                  <TableCell className="font-bold">{b.billable_hours}</TableCell>
                  <TableCell>{inr(b.rate_per_hour * 8)}</TableCell>
                  <TableCell className="font-bold text-emerald-700">{inr(b.total_amount)}</TableCell>
                  <TableCell>{paymentsLoaded ? money(paidOn(b.id)) : '-'}</TableCell>
                  <TableCell className="font-semibold text-rose-700">{paymentsLoaded ? money(Math.max(0, b.total_amount - paidOn(b.id))) : '-'}</TableCell>
                  <TableCell>{b.status}</TableCell>
                  <TableCell>
                    <button onClick={() => setPayBill(b)} className="px-2.5 py-1 rounded-md bg-purple-600 hover:bg-purple-700 text-white font-bold whitespace-nowrap">
                      {paidOn(b.id) >= b.total_amount ? 'Paid' : paidOn(b.id) > 0 ? `Pay (${Math.floor((paidOn(b.id) * 100) / b.total_amount)}% done)` : 'Pay'}
                    </button>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setOpenBillId(b.id)} className="text-slate-500 hover:text-blue-700" title="View / download PDF">
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {b.status !== 'Applied' && paymentsLoaded && paidOn(b.id) === 0 && (
                        <button onClick={() => remove(b)} className="text-red-500" title="Delete bill"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {payBill && (
        <BillPaymentDialog billType="EQUIPMENT" billRef={payBill.id} title={payBill.bill_no} party={payBill.vendor_name}
          onClose={() => setPayBill(null)} onChanged={reloadPayments} />
      )}
      <EquipmentBillDocument billId={openBillId} onClose={() => setOpenBillId(null)} />
    </div>
  );
}

function Stat({ label, value, sub, accent }: any) {
  return (
    <div className={cn('rounded-xl border p-3', accent ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-slate-50')}>
      <div className="text-[11px] text-slate-500 font-medium">{label}</div>
      <div className="text-lg font-bold text-slate-900">{value}</div>
      {sub && <div className="text-[10px] text-slate-500">{sub}</div>}
    </div>
  );
}
