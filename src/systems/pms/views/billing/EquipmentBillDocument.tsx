// The bill for one equipment hire bill, in the Purchase Order format: page 1 is the bill, the day-wise work log starts on page 2.
// Every amount shown is the one STORED on the bill when it was generated — nothing is recalculated here, so a bill that has
// been issued always reads the same. The work logs are read back live as the evidence for the hours; if they no longer agree
// with the bill (a log was approved, corrected or voided afterwards) a notice says so rather than quietly showing a
// different number.
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { pdf, PDFViewer } from '@react-pdf/renderer';
import { Receipt, Printer, Download, AlertTriangle, Loader2 } from 'lucide-react';
import { pmsApi } from '../../services/pmsApi';
import BillPdf, { amount, type BillPdfProps } from './BillPdf';
import { billDays } from './billDays';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';

const num = (v: any) => Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const day = (d: any) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

function toBillPdf(bill: any): BillPdfProps {
  const sheet = billDays(bill.period_from, bill.period_to, bill.logs || []);
  const t = sheet.total;
  return {
    title: 'EQUIPMENT HIRE SUMMARY',
    billNo: bill.bill_no,
    billDate: day(bill.created_at),
    refType: 'Work Order',
    refNo: bill.po_number || '',
    partyHeading: 'Hire Vendor Details',
    partyName: bill.vendor_name || '',
    party: [['W.O. No.', bill.po_number || '']],
    boxes: [
      ['Project Name', bill.project_name || ''],
      ['Equipment', bill.machine_name],
      ['Registration No', bill.registration_no || ''],
      ['Billing Period', `${day(bill.period_from)} to ${day(bill.period_to)}`],
    ],
    table: {
      heading: 'Bill Details:',
      columns: [
        { label: 'S/N', width: '6%' },
        { label: 'Particulars', width: '49%', align: 'left' },
        { label: 'Hours', width: '12%', align: 'right' },
        { label: 'Rate / Day (8 hrs)', width: '15%', align: 'right' },
        { label: 'Amount (Rs.)', width: '18%', align: 'right' },
      ],
      rows: [
        ['1', `Actual runtime hours (${bill.log_count} approved work logs)`, num(bill.actual_hours), '', ''],
        ['2', 'Minimum hours for the period (as per Work Order)', num(bill.min_hours), '', ''],
        [
          '3',
          (bill.extra_hours > 0
            ? `Billable hours (actual exceeds minimum by ${num(bill.extra_hours)} hrs)`
            : bill.shortfall_hours > 0
              ? `Billable hours (short of minimum by ${num(bill.shortfall_hours)} hrs, billed at minimum)`
              : 'Billable hours') + ` = ${num(bill.billable_hours / 8)} days`,
          num(bill.billable_hours),
          amount(bill.rate_per_hour * 8),
          amount(bill.base_amount),
        ],
      ],
    },
    totals: [['Total', amount(bill.base_amount)], [`GST @ ${num(bill.gst_percent)}%`, amount(bill.gst_amount)]],
    payable: ['Total Payable', Number(bill.total_amount)],
    remarks: bill.remarks || '',
    annexure: {
      heading: 'Work Log:',
      note: `Run: ${t.ranDays} days | Not run: ${t.idleDays} days`,
      columns: [
        { label: 'Date', width: '15%' },
        { label: 'Log No', width: '18%' },
        { label: 'Shift', width: '9%' },
        { label: 'Meter From', width: '13%', align: 'right' },
        { label: 'Meter To', width: '13%', align: 'right' },
        { label: 'Hours', width: '10%', align: 'right' },
        { label: 'Operator', width: '22%' },
      ],
      rows: sheet.rows.map(({ date, log: l }) => l
        ? [day(l.date), l.log_number || '-', l.shift || '-', num(l.meterFrom), num(l.meterTo), num(l.runtimeHours), l.operatorName || '-']
        : [day(date), '-', '-', '-', '-', '0', 'Not run']),
      foot: [
        'TOTAL', `${t.days} days`, '',
        t.meterFrom === null ? '-' : num(t.meterFrom), t.meterTo === null ? '-' : num(t.meterTo), num(t.hours), '',
      ],
    },
  };
}

export default function EquipmentBillDocument({ billId, onClose }: { billId: number | null; onClose: () => void }) {
  const [bill, setBill] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!billId) { setBill(null); return; }
    let live = true;
    setLoading(true);
    pmsApi
      .get(`/equipment-bills/${billId}`)
      .then((res: any) => {
        if (res?.success === false) throw new Error(res.error || 'Could not open the bill');
        if (live) setBill(res?.data ?? null);
      })
      .catch((e: any) => { if (live) { toast.error(e?.message || 'Could not open the bill'); onClose(); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [billId]);

  const doc = useMemo(() => (bill ? <BillPdf {...toBillPdf(bill)} /> : null), [bill]);

  const downloadPdf = async () => {
    try {
      const url = URL.createObjectURL(await pdf(doc!).toBlob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `${bill.bill_no.replace(/\//g, '-')}_${bill.machine_name.replace(/\s+/g, '_')}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('PDF downloaded');
    } catch (e: any) {
      toast.error(e?.message || 'Could not build the PDF');
    }
  };

  // Prints the PDF itself; window.print() would print the app screen around it
  const printBill = async () => {
    try {
      const url = URL.createObjectURL(await pdf(doc!).toBlob());
      document.getElementById('equipment-bill-frame')?.remove();
      const frame = document.createElement('iframe');
      frame.id = 'equipment-bill-frame';
      frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
      frame.onload = () => {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      };
      frame.src = url;
      document.body.appendChild(frame);
    } catch (e: any) {
      toast.error(e?.message || 'Could not print the bill');
    }
  };

  return (
    <Dialog open={Boolean(billId)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-full sm:max-w-4xl grid-cols-[minmax(0,1fr)] max-h-[95vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Receipt className="w-5 h-5 text-indigo-600" />
            Equipment Hire Summary — {bill?.bill_no ?? ''}
          </DialogTitle>
        </DialogHeader>

        {loading && (
          <div className="h-40 flex items-center justify-center text-sm text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        )}

        {bill && !loading && (
          <div className="space-y-3">
            {bill.logs_changed && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-[11px] text-amber-900">
                  <b>Work logs have changed since this bill was generated.</b> The bill was made with{' '}
                  {num(bill.actual_hours)} hrs across {bill.log_count} log(s); the approved logs for this period now add up to{' '}
                  {num(bill.current_actual_hours)} hrs across {bill.current_log_count}. The amounts are the ones the bill was
                  issued with and have not changed. Delete and regenerate the bill if it should follow the new logs.
                </div>
              </div>
            )}
            <PDFViewer width="100%" height={600} showToolbar={false}>{doc!}</PDFViewer>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button size="sm" variant="outline" disabled={!bill} onClick={downloadPdf} className="gap-1.5">
            <Download className="w-3.5 h-3.5" /> Download PDF
          </Button>
          <Button size="sm" variant="outline" disabled={!bill} onClick={printBill} className="gap-1.5">
            <Printer className="w-3.5 h-3.5" /> Print
          </Button>
          <Button size="sm" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
