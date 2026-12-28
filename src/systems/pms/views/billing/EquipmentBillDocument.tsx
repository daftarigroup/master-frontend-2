// @ts-nocheck
// The bill document for one equipment hire bill: a read-only voucher that can be printed or saved as a PDF.
// Every amount shown is the one STORED on the bill when it was generated — nothing is recalculated here, so a bill that has
// been issued always reads the same. The work logs underneath are read back live as the evidence for the hours; if they no
// longer agree with the bill (a log was approved, corrected or voided afterwards) a notice says so rather than quietly
// showing a different number.
import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Receipt, Printer, Download, AlertTriangle, Loader2 } from 'lucide-react';
import { pmsApi } from '../../services/pmsApi';
import { amountInWords } from '../../utils/pmsHelpers';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

const inr = (v: any) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (v: any) => Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const monthName = (y: number, m: number) => new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });
const day = (d: any) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');

export default function EquipmentBillDocument({ billId, onClose }: { billId: number | null; onClose: () => void }) {
  const [bill, setBill] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!billId) { setBill(null); return; }
    let live = true;
    setLoading(true);
    pmsApi
      .get(`/equipment-bills/${billId}`)
      .then((res) => {
        if (!live) return;
        if (res?.success === false) throw new Error(res.error || 'Could not open the bill');
        setBill(res?.data ?? null);
      })
      .catch((e: any) => { if (live) { toast.error(e?.message || 'Could not open the bill'); onClose(); } })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [billId]);

  // One PDF for both Download and Print. Printing the dialog itself only ever put its visible slice on paper.
  const buildPdf = () => {
      const rs = (v: any) => inr(v).replace('₹', 'Rs. ');
      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      const W = doc.internal.pageSize.getWidth();
      const M = 40;
      const period = monthName(bill.period_year, bill.period_month);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text('EQUIPMENT HIRE BILL', M, 48);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`${bill.project_name || '-'}  |  Period: ${period}`, M, 64);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(30, 41, 59);
      doc.text(bill.bill_no, W - M, 48, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`Generated: ${day(bill.created_at)}`, W - M, 64, { align: 'right' });
      doc.text(`Status: ${bill.status}`, W - M, 77, { align: 'right' });

      doc.setDrawColor(226, 232, 240);
      doc.line(M, 88, W - M, 88);

      autoTable(doc, {
        startY: 100,
        head: [['Hire Vendor', 'Equipment', 'Work Order']],
        body: [[
          bill.vendor_name || '-',
          `${bill.machine_name}${bill.registration_no ? `\nReg: ${bill.registration_no}` : ''}${bill.machine?.readingUnit ? `\nMeter: ${bill.machine.readingUnit}` : ''}`,
          `${bill.po_number || '-'}\nProject: ${bill.project_name || '-'}`,
        ]],
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 6, valign: 'top', textColor: [30, 41, 59] },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
        margin: { left: M, right: M },
      });

      autoTable(doc, {
        startY: (doc as any).lastAutoTable.finalY + 16,
        head: [['Particulars', 'Hours', 'Rate / Hour', 'Amount']],
        body: [
          ['Actual runtime hours (approved work logs)', num(bill.actual_hours), '', ''],
          ['Minimum monthly hours (as per Work Order)', num(bill.min_hours), '', ''],
          [
            bill.extra_hours > 0
              ? `Billable hours  (actual exceeds minimum by ${num(bill.extra_hours)} hrs)`
              : `Billable hours  (short of minimum by ${num(bill.shortfall_hours)} hrs, billed at minimum)`,
            num(bill.billable_hours),
            rs(bill.rate_per_hour),
            rs(bill.base_amount),
          ],
          [`GST @ ${num(bill.gst_percent)}%`, '', '', rs(bill.gst_amount)],
        ],
        foot: [['TOTAL PAYABLE', '', '', rs(bill.total_amount)]],
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 6, textColor: [30, 41, 59] },
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
        footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 10 },
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
        margin: { left: M, right: M },
      });

      let y = (doc as any).lastAutoTable.finalY + 16;
      const words = amountInWords(bill.total_amount);
      if (words) {
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(doc.splitTextToSize(`Amount in words: ${words}`, W - M * 2), M, y);
        y += 20;
      }

      if (bill.remarks) {
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(doc.splitTextToSize(`Remarks: ${bill.remarks}`, W - M * 2), M, y);
        y += 20;
      }

      if (bill.logs?.length) {
        autoTable(doc, {
          startY: y,
          head: [
            [{ content: 'Work logs supporting the hours billed above', colSpan: 7 }],
            ['Date', 'Log No', 'Shift', 'Meter From', 'Meter To', 'Hours', 'Operator'],
          ],
          body: bill.logs.map((l: any) => [
            day(l.date), l.log_number || '-', l.shift || '-', num(l.meterFrom), num(l.meterTo), num(l.runtimeHours), l.operatorName || '-',
          ]),
          foot: [['', '', '', '', 'Total', num(bill.current_actual_hours), '']],
          theme: 'striped',
          styles: { fontSize: 8, cellPadding: 4, textColor: [51, 65, 85] },
          headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
          footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
          columnStyles: { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } },
          margin: { left: M, right: M },
        });
      }

      const pages = doc.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(148, 163, 184);
        doc.text(`${bill.bill_no} · ${bill.machine_name} · ${period}`, M, doc.internal.pageSize.getHeight() - 20);
        doc.text(`Page ${i} of ${pages}`, W - M, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
      }

      return doc;
  };

  const downloadPdf = () => {
    if (!bill) return;
    try {
      buildPdf().save(`${bill.bill_no.replace(/\//g, '-')}_${bill.machine_name.replace(/\s+/g, '_')}.pdf`);
      toast.success('PDF downloaded');
    } catch (e: any) {
      toast.error(e?.message || 'Could not build the PDF');
    }
  };

  const printBill = () => {
    if (!bill) return;
    try {
      const url = URL.createObjectURL(buildPdf().output('blob'));
      document.getElementById('equipment-bill-frame')?.remove();
      const frame = document.createElement('iframe');
      frame.id = 'equipment-bill-frame';
      frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
      frame.onload = () => {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        URL.revokeObjectURL(url);
      };
      frame.src = url;
      document.body.appendChild(frame);
    } catch (e: any) {
      toast.error(e?.message || 'Could not print the bill');
    }
  };

  return (
    <Dialog open={Boolean(billId)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="w-full sm:max-w-4xl grid-cols-[minmax(0,1fr)] max-h-[92vh] overflow-y-auto overflow-x-hidden">
        <DialogHeader className="border-b border-slate-100 pb-4">
          <div className="flex flex-wrap justify-between items-center gap-2 pr-8">
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="w-5 h-5 text-indigo-600" />
              Equipment Hire Bill — {bill?.bill_no ?? ''}
            </DialogTitle>
            {bill && (
              <Badge className={cn('text-xs', bill.status === 'Applied' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200')}>
                {bill.status}
              </Badge>
            )}
          </div>
          <DialogDescription className="text-xs text-slate-500">
            {bill ? `${bill.machine_name} · ${monthName(bill.period_year, bill.period_month)} · generated ${day(bill.created_at)}` : 'Loading the bill…'}
          </DialogDescription>
        </DialogHeader>

        {loading && (
          <div className="h-40 flex items-center justify-center text-sm text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        )}

        {bill && !loading && (
          <div className="space-y-5 text-xs">
            {bill.logs_changed && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-[11px] text-amber-900">
                  <b>Work logs have changed since this bill was generated.</b> The bill was made with{' '}
                  {num(bill.actual_hours)} hrs across {bill.log_count} log(s); the approved logs for this month now add up to{' '}
                  {num(bill.current_actual_hours)} hrs across {bill.current_log_count}. The amounts above are the ones the bill
                  was issued with and have not changed. Delete and regenerate the bill if it should follow the new logs.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <Field label="Hire Vendor" value={bill.vendor_name || '-'} />
              <Field label="Work Order" value={bill.po_number || '-'} accent />
              <Field label="Project" value={bill.project_name || '-'} />
              <Field label="Equipment" value={bill.machine_name} />
              <Field label="Registration No" value={bill.registration_no || '-'} />
              <Field label="Meter" value={bill.machine?.readingUnit || '-'} />
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                Billing for {monthName(bill.period_year, bill.period_month)}
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs font-bold">Particulars</TableHead>
                    <TableHead className="text-xs font-bold text-right">Hours</TableHead>
                    <TableHead className="text-xs font-bold text-right">Rate / Hour</TableHead>
                    <TableHead className="text-xs font-bold text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="text-xs">
                    <TableCell>Actual runtime hours <span className="text-slate-400">({bill.log_count} approved work logs)</span></TableCell>
                    <TableCell className="text-right">{num(bill.actual_hours)}</TableCell>
                    <TableCell /><TableCell />
                  </TableRow>
                  <TableRow className="text-xs">
                    <TableCell>Minimum monthly hours <span className="text-slate-400">(as per Work Order)</span></TableCell>
                    <TableCell className="text-right">{num(bill.min_hours)}</TableCell>
                    <TableCell /><TableCell />
                  </TableRow>
                  <TableRow className="text-xs bg-amber-50/60">
                    <TableCell className="font-semibold">
                      Billable hours
                      <span className="block text-[10px] font-normal text-slate-500">
                        {bill.extra_hours > 0
                          ? `Actual exceeds the minimum by ${num(bill.extra_hours)} hrs`
                          : bill.shortfall_hours > 0
                            ? `Short of the minimum by ${num(bill.shortfall_hours)} hrs — billed at the minimum`
                            : 'Exactly the minimum'}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-bold">{num(bill.billable_hours)}</TableCell>
                    <TableCell className="text-right">{inr(bill.rate_per_hour)}</TableCell>
                    <TableCell className="text-right font-semibold">{inr(bill.base_amount)}</TableCell>
                  </TableRow>
                  <TableRow className="text-xs">
                    <TableCell>GST @ {num(bill.gst_percent)}%</TableCell>
                    <TableCell /><TableCell />
                    <TableCell className="text-right">{inr(bill.gst_amount)}</TableCell>
                  </TableRow>
                  <TableRow className="text-sm bg-slate-50">
                    <TableCell className="font-bold text-slate-900">TOTAL PAYABLE</TableCell>
                    <TableCell /><TableCell />
                    <TableCell className="text-right font-bold text-emerald-700">{inr(bill.total_amount)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
              {amountInWords(bill.total_amount) && (
                <div className="px-4 py-2.5 border-t bg-white text-[11px] text-slate-600 italic">
                  {amountInWords(bill.total_amount)}
                </div>
              )}
            </div>

            {bill.remarks && (
              <div className="space-y-1">
                <span className="text-slate-500 font-semibold block text-[11px] uppercase tracking-wide">Remarks</span>
                <p className="text-slate-700 italic bg-slate-50 p-2.5 rounded-lg border border-slate-200">{bill.remarks}</p>
              </div>
            )}

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b text-[11px] font-bold text-slate-700 uppercase tracking-wide">
                Work logs behind these hours ({bill.logs.length})
              </div>
              <Table>
                <TableHeader>
                  <TableRow>
                    {['Date', 'Log No', 'Shift', 'Meter From', 'Meter To', 'Hours', 'Operator', 'Remarks'].map((h) => (
                      <TableHead key={h} className="text-xs font-bold">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {bill.logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="h-16 text-center text-xs text-slate-500">
                        No approved work logs in this month — the minimum hours were billed.
                      </TableCell>
                    </TableRow>
                  ) : (
                    bill.logs.map((l: any) => (
                      <TableRow key={l.id} className={cn('text-xs', l.flagged && 'bg-amber-50')}>
                        <TableCell>{day(l.date)}</TableCell>
                        <TableCell className="text-slate-500">{l.log_number || '-'}</TableCell>
                        <TableCell>{l.shift || '-'}</TableCell>
                        <TableCell className="text-right text-slate-500">{num(l.meterFrom)}</TableCell>
                        <TableCell className="text-right text-slate-500">{num(l.meterTo)}</TableCell>
                        <TableCell className="text-right font-semibold">{num(l.runtimeHours)}</TableCell>
                        <TableCell className="whitespace-normal">{l.operatorName || '-'}</TableCell>
                        <TableCell className="whitespace-normal">{l.flagged ? `⚠ ${(l.flagReasons || []).join(', ') || 'flagged'}` : l.remarks || '-'}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        <DialogFooter className="pt-3 border-t border-slate-100 flex justify-between gap-2">
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={downloadPdf} disabled={!bill} className="gap-1.5">
              <Download className="w-3.5 h-3.5" /> Download PDF
            </Button>
            <Button variant="outline" size="sm" onClick={printBill} disabled={!bill} className="gap-1.5">
              <Printer className="w-3.5 h-3.5" /> Print
            </Button>
          </div>
          <Button size="sm" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, value, accent }: any) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <div className="text-[10px] text-slate-500 font-semibold uppercase tracking-wide">{label}</div>
      <div className={cn('text-xs font-semibold mt-0.5', accent ? 'text-blue-700' : 'text-slate-900')}>{value}</div>
    </div>
  );
}
