import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { X, Printer } from 'lucide-react';
import { pmsApi } from '@/systems/pms/services/pmsApi';
import { getTodayDate } from '@/systems/pms/utils/helpers';

export type BillType = 'SUBCON' | 'EQUIPMENT';

export const money = (v: number) => '₹ ' + Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const r2 = (v: number) => Math.round(v * 100) / 100;
const day = (d: string) => new Date(d).toLocaleDateString('en-GB');
const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** All payments of one bill type, and a lookup of what has been paid on a bill. */
export function useBillPayments(billType: BillType) {
  const [payments, setPayments] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  const reload = async () => {
    const res: any = await pmsApi.get(`/bill-payments?bill_type=${billType}`);
    if (res?.success === false) return toast.error('Could not load payments');
    setPayments(res?.data || []);
    setLoaded(true);
  };
  useEffect(() => { reload(); }, []);
  const paidOn = (billId: string | number) =>
    r2(payments
      .filter((p) => !p.cancelled_at && (p.bill_ref === String(billId) || p.bill_uid === String(billId)))
      .reduce((s, p) => s + p.amount, 0));
  return { paidOn, loaded, reload };
}

function printReceipt(title: string, party: string, data: any, p: any) {
  const upto = data.payments.filter((x: any) => !x.cancelled_at && x.id <= p.id).reduce((s: number, x: any) => s + x.amount, 0);
  const w = window.open('', '_blank');
  if (!w) return toast.error('Pop-up blocked. Please allow pop-ups to print.');
  const rows = [
    ['Bill', title], ['Paid to', party], ['Payment date', day(p.paid_on)], ['Mode', p.mode], ['Reference', p.reference],
    ['Bill amount', money(data.total)], [`This payment (${p.percent}%)`, money(p.amount)],
    ['Paid till this payment', money(upto)], ['Balance', money(r2(data.total - upto))], ['Remarks', p.remarks],
  ];
  w.document.write(`<title>Payment receipt</title><body style="font-family:sans-serif;padding:32px"><h2>Payment Receipt #${p.id}</h2>
<table style="border-collapse:collapse;width:100%">${rows.map(([k, v]) => `<tr><td style="border:1px solid #999;padding:8px;width:35%">${esc(k)}</td><td style="border:1px solid #999;padding:8px">${esc(v || '-')}</td></tr>`).join('')}</table>
<p style="margin-top:64px;display:flex;justify-content:space-between"><span>Receiver's signature</span><span>Authorised signatory</span></p></body>`);
  w.document.close();
  w.print();
}

interface Props {
  billType: BillType;
  billRef: string | number;
  title: string;
  party: string;
  onClose: () => void;
  onChanged: () => void;
}

export function BillPaymentDialog({ billType, billRef, title, party, onClose, onChanged }: Props) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [percent, setPercent] = useState('');
  const [full, setFull] = useState(false);
  const [paidOn, setPaidOn] = useState(getTodayDate());
  const [mode, setMode] = useState('Bank Transfer');
  const [reference, setReference] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res: any = await pmsApi.get(`/bill-payments/summary?bill_type=${billType}&bill_ref=${encodeURIComponent(String(billRef))}`);
    if (res?.success === false) return setError(res.error || 'Could not load this bill');
    setData(res.data);
  };
  useEffect(() => { load(); }, []);

  const raw = full ? data?.balance || 0 : r2(((data?.total || 0) * (Number(percent) || 0)) / 100);
  const amount = data && raw > 0 && Math.abs(data.balance - raw) < 1 ? data.balance : raw;
  const tooMuch = !!data && amount > data.balance;

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm(`Record payment of ${money(amount)} to ${party}?`)) return;
    setBusy(true);
    const res: any = await pmsApi.post('/bill-payments', {
      bill_type: billType, bill_ref: String(billRef), percent: Number(percent) || 0, full, paid_on: paidOn, mode, reference, remarks,
    });
    setBusy(false);
    if (res?.success === false) return toast.error(res.error || 'Payment was not saved');
    toast.success(`Payment of ${money(amount)} recorded`);
    setPercent(''); setFull(false); setReference(''); setRemarks('');
    load(); onChanged();
  };

  const cancel = async (p: any) => {
    if (!window.confirm(`Cancel the payment of ${money(p.amount)} dated ${day(p.paid_on)}?`)) return;
    const res: any = await pmsApi.post(`/bill-payments/${p.id}/cancel`, {});
    if (res?.success === false) return toast.error(res.error || 'Could not cancel');
    toast.success('Payment cancelled');
    load(); onChanged();
  };

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-xs bg-white text-gray-900';
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-3">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-4 text-xs">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-900">Payment: {title}</h2>
            <p className="text-gray-500">{party}</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded hover:bg-gray-100 cursor-pointer" title="Close"><X size={18} /></button>
        </div>

        {error && <p className="text-red-600 font-semibold">{error}</p>}
        {!error && !data && <p className="text-gray-500">Loading…</p>}
        {data && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[['Total bill', data.total], ['Paid', data.paid], ['Balance', data.balance]].map(([k, v]) => (
                <div key={k as string} className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <div className="text-[10px] uppercase font-bold text-gray-500">{k}</div>
                  <div className="text-sm font-black text-gray-900">{money(v as number)}</div>
                </div>
              ))}
            </div>

            {data.balance > 0 ? (
              <form onSubmit={pay} className="space-y-3">
                <div>
                  <label className="block font-bold mb-1">How much to pay? (% of total bill)</label>
                  <div className="flex flex-wrap items-center gap-2">
                    {[25, 50, 75].map((v) => (
                      <button key={v} type="button" onClick={() => { setPercent(String(v)); setFull(false); }}
                        className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${!full && percent === String(v) ? 'bg-purple-600 text-white border-purple-600' : 'border-gray-300'}`}>{v}%</button>
                    ))}
                    <button type="button" onClick={() => { setFull(true); setPercent(''); }}
                      className={`px-3 py-1.5 rounded-lg border font-bold cursor-pointer ${full ? 'bg-purple-600 text-white border-purple-600' : 'border-gray-300'}`}>Full balance</button>
                    <input type="number" min="0.01" max="100" step="0.01" value={percent} placeholder="Custom %"
                      onChange={(e) => { setPercent(e.target.value); setFull(false); }} className={`${input} !w-28`} />
                  </div>
                  <p className={`mt-2 font-bold ${tooMuch ? 'text-red-600' : 'text-purple-800'}`}>
                    {tooMuch ? `${money(amount)} is more than the balance ${money(data.balance)}` : `Paying now: ${money(amount)} · Left after this: ${money(r2(data.balance - amount))}`}
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input type="date" required value={paidOn} onChange={(e) => setPaidOn(e.target.value)} className={input} />
                  <select value={mode} onChange={(e) => setMode(e.target.value)} className={input}>
                    {['Bank Transfer', 'Cheque', 'UPI', 'Cash'].map((m) => <option key={m}>{m}</option>)}
                  </select>
                  <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / Cheque no." className={input} />
                </div>
                <input value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Remarks" className={input} />
                <button type="submit" disabled={busy || amount <= 0 || tooMuch}
                  className="w-full py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-bold cursor-pointer">
                  {busy ? 'Saving…' : 'Record Payment'}
                </button>
              </form>
            ) : (
              <p className="font-bold text-emerald-700">This bill is fully paid.</p>
            )}

            {data.payments.length > 0 && (
              <table className="w-full text-left border-t border-gray-200">
                <thead className="text-[10px] uppercase text-gray-500"><tr><th className="py-2">Date</th><th>%</th><th>Amount</th><th>Mode / Ref</th><th /></tr></thead>
                <tbody>
                  {data.payments.map((p: any) => (
                    <tr key={p.id} className={`border-t border-gray-100 ${p.cancelled_at ? 'line-through text-gray-400' : ''}`}>
                      <td className="py-1.5">{day(p.paid_on)}</td>
                      <td>{p.percent}%</td>
                      <td className="font-bold">{money(p.amount)}</td>
                      <td>{[p.mode, p.reference].filter(Boolean).join(' · ') || '-'}</td>
                      <td className="text-right">
                        {!p.cancelled_at && (
                          <span className="inline-flex gap-2">
                            <button type="button" onClick={() => printReceipt(title, party, data, p)} title="Print receipt" className="cursor-pointer text-gray-600"><Printer size={13} /></button>
                            <button type="button" onClick={() => cancel(p)} className="cursor-pointer text-rose-600 font-bold">Cancel</button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </div>
    </div>
  );
}
