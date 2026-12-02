// @ts-nocheck
// Hired equipment billing: pay max(actual runtime hours, minimum monthly hours) x rate per hour, per calendar month.
// Actual hours come from the machine's daily logs in the Assets module.
import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { RefreshCw, Calculator, FileText, Trash2 } from 'lucide-react';
import { pmsApi } from '../../services/pmsApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

const inr = (v: any) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const unwrap = (res: any) => (Array.isArray(res) ? res : res?.data ?? []);
const monthName = (y: number, m: number) => new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'short', year: 'numeric' });
const thisMonth = () => new Date().toISOString().slice(0, 7);

export default function EquipmentBillingView() {
  const [tab, setTab] = useState<'new' | 'history'>('new');
  const [contracts, setContracts] = useState<any[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const [sel, setSel] = useState<any | null>(null);
  const [month, setMonth] = useState(thisMonth());
  const [minHours, setMinHours] = useState('');
  const [rate, setRate] = useState('');
  const [gst, setGst] = useState('18');
  const [remarks, setRemarks] = useState('');
  const [preview, setPreview] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);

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
    setRate(c.rate_per_hour ? String(c.rate_per_hour) : '');
    setGst(String(c.gst_percent ?? 18));
    setRemarks('');
  };

  const params = () => {
    const [y, m] = month.split('-').map(Number);
    return { machine_id: sel.machine_id, year: y, month: m, min_hours: minHours, rate_per_hour: rate, gst_percent: gst };
  };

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
          <p className="text-xs text-slate-500">Hired equipment is paid for the higher of actual runtime hours (machine logs) and the minimum monthly hours.</p>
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
            <div className="px-4 py-3 bg-slate-50 border-b text-xs font-bold text-slate-700">1. Select equipment (with a Work Order)</div>
            <Table>
              <TableHeader>
                <TableRow>
                  {['Equipment', 'Reg. No', 'Work Order', 'Project', 'Vendor', 'Min Hrs/Month', 'Rate / Hour', ''].map((h) => (
                    <TableHead key={h} className="text-xs font-bold">{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {contracts.length === 0 ? (
                  <TableRow><TableCell colSpan={8} className="h-24 text-center text-xs text-slate-500">No equipment with a Work Order yet. Raise a Work Order for an asset first.</TableCell></TableRow>
                ) : contracts.map((c) => (
                  <TableRow key={c.indent_item_id} className={cn('text-xs', sel?.indent_item_id === c.indent_item_id && 'bg-amber-50')}>
                    <TableCell className="font-semibold">{c.machine_name}</TableCell>
                    <TableCell>{c.registration_no || '-'}</TableCell>
                    <TableCell className="text-blue-700 font-semibold">{c.po_number}</TableCell>
                    <TableCell>{c.project_name}</TableCell>
                    <TableCell>{c.vendor_name}</TableCell>
                    <TableCell>{c.min_monthly_hours || '-'}</TableCell>
                    <TableCell>{c.rate_per_hour ? inr(c.rate_per_hour) : '-'}</TableCell>
                    <TableCell><Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => pick(c)}>Select</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {sel && (
            <div className="border border-slate-200 rounded-xl bg-white p-4 space-y-4">
              <div className="text-xs font-bold text-slate-700">2. Month and rates for {sel.machine_name} ({sel.po_number})</div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div className="space-y-1"><Label className="text-xs">Month</Label><Input type="month" value={month} onChange={(e) => { setMonth(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Min hours / month</Label><Input type="number" min="1" step="any" value={minHours} onChange={(e) => { setMinHours(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">Rate per hour (₹)</Label><Input type="number" min="0" step="any" value={rate} onChange={(e) => { setRate(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="space-y-1"><Label className="text-xs">GST %</Label><Input type="number" min="0" step="any" value={gst} onChange={(e) => { setGst(e.target.value); setPreview(null); }} className="h-9 text-xs" /></div>
                <div className="flex items-end"><Button onClick={calculate} disabled={busy} className="h-9 text-xs gap-1.5 w-full"><Calculator className="w-3.5 h-3.5" /> Calculate</Button></div>
              </div>

              {preview && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                    <Stat label="Actual hours (logs)" value={preview.actual_hours} sub={`${preview.log_count} log entries`} />
                    <Stat label="Minimum hours" value={preview.min_hours} />
                    <Stat label="Billable hours" value={preview.billable_hours} sub={preview.shortfall_hours > 0 ? `Short by ${preview.shortfall_hours} hrs: billed at minimum` : preview.extra_hours > 0 ? `${preview.extra_hours} hrs above minimum` : 'Exactly minimum'} accent />
                    <Stat label="Total (incl. GST)" value={inr(preview.total_amount)} sub={`${inr(preview.base_amount)} + GST ${inr(preview.gst_amount)}`} accent />
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <Table>
                      <TableHeader><TableRow>{['Date', 'Shift', 'Runtime Hours', 'Operator', 'Remarks'].map((h) => <TableHead key={h} className="text-xs font-bold">{h}</TableHead>)}</TableRow></TableHeader>
                      <TableBody>
                        {preview.logs.length === 0 ? (
                          <TableRow><TableCell colSpan={5} className="h-16 text-center text-xs text-slate-500">No logs in {monthName(preview.year, preview.month)}. The minimum hours will be billed.</TableCell></TableRow>
                        ) : preview.logs.map((l) => (
                          <TableRow key={l.id} className="text-xs">
                            <TableCell>{new Date(l.date).toLocaleDateString('en-IN')}</TableCell>
                            <TableCell>{l.shift || '-'}</TableCell>
                            <TableCell className="font-semibold">{l.runtimeHours}</TableCell>
                            <TableCell>{l.operatorName || '-'}</TableCell>
                            <TableCell>{l.remarks || '-'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>

                  {preview.already_billed ? (
                    <p className="text-xs font-semibold text-red-600">Already billed for this month ({preview.already_billed}).</p>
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
        </>
      )}

      {tab === 'history' && (
        <div className="border border-slate-200 rounded-xl overflow-x-auto bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                {['Bill No', 'Month', 'Equipment', 'Work Order', 'Project', 'Actual', 'Min', 'Billable', 'Rate/Hr', 'Total', 'Status', ''].map((h) => <TableHead key={h} className="text-xs font-bold">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {bills.length === 0 ? (
                <TableRow><TableCell colSpan={12} className="h-24 text-center text-xs text-slate-500">No equipment bills yet.</TableCell></TableRow>
              ) : bills.map((b) => (
                <TableRow key={b.id} className="text-xs">
                  <TableCell className="font-semibold text-blue-700">{b.bill_no}</TableCell>
                  <TableCell>{monthName(b.period_year, b.period_month)}</TableCell>
                  <TableCell>{b.machine_name}{b.registration_no ? ` (${b.registration_no})` : ''}</TableCell>
                  <TableCell>{b.po_number}</TableCell>
                  <TableCell>{b.project_name}</TableCell>
                  <TableCell>{b.actual_hours}</TableCell>
                  <TableCell>{b.min_hours}</TableCell>
                  <TableCell className="font-bold">{b.billable_hours}</TableCell>
                  <TableCell>{inr(b.rate_per_hour)}</TableCell>
                  <TableCell className="font-bold text-emerald-700">{inr(b.total_amount)}</TableCell>
                  <TableCell>{b.status}</TableCell>
                  <TableCell>{b.status !== 'Applied' && <button onClick={() => remove(b)} className="text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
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
