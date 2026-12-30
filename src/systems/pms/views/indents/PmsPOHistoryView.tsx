// @ts-nocheck
import React, { useState, useEffect, useMemo } from 'react';
import { PDFViewer, pdf } from '@react-pdf/renderer';
import { format } from 'date-fns';
import { toast } from 'sonner';
import POPdf, { type POPdfProps } from '@/components/element/POPdf';
import { PO_COMPANY } from '../../utils/poCompany';
import { pmsApi } from '../../services/pmsApi';
import {
  FileText,
  Clock,
  Search,
  Building2,
  RefreshCw,
  Eye,
  Printer,
  CheckCircle2,
  FileCheck2,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn, formatDate } from '@/lib/utils';

const pdfDate = (d: any) => (d ? format(new Date(d), 'dd/MM/yyyy') : '-');

// Saved PO -> the props the create page passes to POPdf
function toPdfProps(po: any): POPdfProps {
  return {
    ...PO_COMPANY,
    poNumber: po.po_number,
    poDate: pdfDate(po.po_date),
    deliveryDate: pdfDate(po.delivery_date),
    supplierName: po.vendor_name || '',
    supplierAddress: po.vendor_address || '',
    supplierGstin: po.vendor_gstin || '',
    supplierContactPerson: '',
    supplierPhone: '',
    supplierEmail: po.vendor_email || '',
    projectName: po.project_name || '',
    deliveryAddress: po.destination_address || 'Site Office',
    deliveryContactPerson: po.site_engineer_name || '',
    deliveryPhone: po.site_engineer_phone || '',
    deliveryEmail: po.site_engineer_email || '',
    siteEngineerName: po.site_engineer_name || '',
    siteEngineerEmail: po.site_engineer_email || '',
    siteEngineerPhoneNo: po.site_engineer_phone || '',
    items: (po.line_items || []).map((it: any, i: number) => ({
      internalCode: it.indent_number || `ITEM-${i + 1}`,
      quotationNo: it.quotation_number || '',
      product: it.product_name,
      paymentTerm: it.payment_terms || '',
      qty: Number(it.quantity) || 0,
      unit: it.uom || 'Nos',
      rate: Number(it.rate) || 0,
      gst: Number(it.gst_percent) || 0,
      discount: Number(it.discount_percent) || 0,
      amount: Number(it.amount) || 0,
    })),
    freightCharges: Number(po.freight_charges) || 0,
    totalAmount: Number(po.grand_total) || 0,
    subtotal: Number(po.sub_total) || 0,
    totalGst: Number(po.gst_amount) || 0,
    terms: (Array.isArray(po.terms) ? po.terms : []).map((t: any, i: number) => ({ num: String(i + 1), text: typeof t === 'string' ? t : t?.text || '' })),
  };
}

export default function PmsPOHistoryView() {
  const [dataList, setDataList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Selected PO for View Dialog
  const [selectedPO, setSelectedPO] = useState<any | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await pmsApi.get('/pos');
      const list = Array.isArray(res) ? res : res?.data || [];
      const flattened: any[] = [];

      list.forEach((po: any, poIdx: number) => {
        const poNo = po.po_number || po.poNumber || `PO-PMS-${String(po.id || poIdx).padStart(4, '0')}`;
        const poDate = po.po_date || po.timestamp || po.created_at;
        const vendor = po.vendor_name || po.partyName || '-';
        const project = po.project_name || po.projectName || '-';
        const totalAmount = Number(po.grand_total || po.totalPoAmount || po.amount || 0);

        const items = Array.isArray(po.line_items) && po.line_items.length > 0
          ? po.line_items
          : [{ ...po, product_name: po.product || po.product_name, uom: po.unit || po.uom, amount: po.amount }];
        const same = (values: any[]) => (new Set(values).size === 1 ? values[0] : null);
        const names = items.map((it: any) => it.product_name || '-');
        const qtys = items.map((it: any) => Number(it.quantity) || 1);
        const uom = same(items.map((it: any) => it.uom || 'Nos'));
        const baseAmt = items.reduce(
          (sum: number, it: any, i: number) => sum + (qtys[i] * (Number(it.rate) || 0) || Number(it.amount) || 0),
          0
        );
        const descriptions = [...new Set(items.map((it: any) => it.description || it.specifications).filter(Boolean))];

        flattened.push({
          ...po,
          unique_id: String(po.id || poIdx),
          po_number: poNo,
          po_date: poDate,
          vendor_name: vendor,
          project_name: project,
          product_name: names[0],
          product_names: names,
          description: descriptions.join(', ') || po.description || '-',
          // Quantities in different units cannot be added up
          quantity: uom ? Math.round(qtys.reduce((x: number, y: number) => x + y, 0) * 1000) / 1000 : null,
          uom: uom ?? 'Mixed',
          rate: same(items.map((it: any) => Number(it.rate) || 0)),
          gst_percent: same(items.map((it: any) => Number(it.gst_percent || it.gstPercent) || 0)),
          amount: baseAmt,
          total_po_amount: totalAmount || baseAmt,
          status: po.status || 'Issued',
          raw_po: po,
        });
      });

      setDataList(flattened);
    } catch (err) {
      console.error('Failed to load PO master history', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenDetailModal = (row: any) => {
    setSelectedPO(row.raw_po || row);
  };

  const handleCloseModal = () => {
    setSelectedPO(null);
  };

  const pdfProps = useMemo(() => (selectedPO ? toPdfProps(selectedPO) : null), [selectedPO]);

  // Prints the PDF itself; window.print() would print the app screen around it
  const handlePrint = async () => {
    try {
      const url = URL.createObjectURL(await pdf(<POPdf {...pdfProps} />).toBlob());
      document.getElementById('po-print-frame')?.remove();
      const frame = document.createElement('iframe');
      frame.id = 'po-print-frame';
      frame.style.cssText = 'position:fixed;width:0;height:0;border:0;';
      frame.onload = () => {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
      };
      frame.src = url;
      document.body.appendChild(frame);
    } catch (e: any) {
      toast.error(e?.message || 'Could not print');
    }
  };

  const filteredData = dataList.filter((row) => {
    const q = searchQuery.toLowerCase();
    const poNo = String(row.po_number || '').toLowerCase();
    const vendor = String(row.vendor_name || '').toLowerCase();
    const proj = String(row.project_name || '').toLowerCase();
    const prod = (row.product_names || []).join(' ').toLowerCase();
    const desc = String(row.description || '').toLowerCase();
    const status = String(row.status || '').toLowerCase();

    return (
      poNo.includes(q) ||
      vendor.includes(q) ||
      proj.includes(q) ||
      prod.includes(q) ||
      desc.includes(q) ||
      status.includes(q)
    );
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Main Table Card */}
      <Card className="border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-4 px-6 rounded-t-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold text-slate-800">
              PO Master Audit Trail
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Search across all PO numbers, vendors, projects, products, and commercial terms
            </CardDescription>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-72">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <Input
                placeholder="Search across all fields..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs bg-white"
              />
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              disabled={loading}
              className="h-9 px-3 text-xs bg-white gap-1.5"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead className="text-xs font-bold text-slate-700">PO No.</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Date</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Vendor / Party</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Project</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Product</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Description</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Qty</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">UOM</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Rate (₹)</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">GST %</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Base Amt (₹)</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Total PO Amt (₹)</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Status</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={14} className="h-36 text-center text-xs text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-indigo-600" />
                        Loading purchase order registry...
                      </div>
                    </TableCell>
                  </TableRow>
                ) : filteredData.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={14} className="h-36 text-center text-xs text-slate-500">
                      No purchase orders found matching search criteria.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredData.map((row) => (
                    <TableRow key={row.unique_id} className="hover:bg-slate-50/70 transition-colors">
                      <TableCell className="font-semibold text-xs text-indigo-700 whitespace-nowrap">
                        {row.po_number}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                        {formatDate(row.po_date)}
                      </TableCell>
                      <TableCell className="text-xs font-medium text-slate-900 max-w-[160px] truncate" title={row.vendor_name}>
                        {row.vendor_name}
                      </TableCell>
                      <TableCell className="text-xs text-slate-700 max-w-[150px] truncate" title={row.project_name}>
                        {row.project_name}
                      </TableCell>
                      <TableCell className="text-xs font-semibold text-slate-900 max-w-[160px] truncate" title={row.product_names.join('\n')}>
                        {row.product_name}
                        {row.product_names.length > 1 && (
                          <span className="block text-[11px] font-medium text-indigo-600">
                            +{row.product_names.length - 1} more items
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500 max-w-[140px] truncate" title={row.description}>
                        {row.description}
                      </TableCell>
                      <TableCell className="text-xs text-right font-bold text-slate-900">{row.quantity ?? '-'}</TableCell>
                      <TableCell className="text-xs text-slate-600">{row.uom}</TableCell>
                      <TableCell className="text-xs text-right text-slate-800 whitespace-nowrap">
                        {row.rate === null ? 'Multiple' : `₹${Number(row.rate).toLocaleString('en-IN')}`}
                      </TableCell>
                      <TableCell className="text-xs text-right text-slate-600">{row.gst_percent === null ? 'Mixed' : `${row.gst_percent}%`}</TableCell>
                      <TableCell className="text-xs text-right text-slate-700 whitespace-nowrap">
                        ₹{Number(row.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-xs text-right font-bold text-emerald-700 whitespace-nowrap">
                        ₹{Number(row.total_po_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell className="text-xs">
                        <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[11px] font-semibold">
                          {row.status || 'Issued'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenDetailModal(row)}
                          className="h-8 px-2.5 text-xs text-indigo-700 hover:bg-indigo-50 border-indigo-200 gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* PO / WO DOCUMENT: the same letterhead PDF as the preview on the create page */}
      <Dialog open={!!selectedPO} onOpenChange={(open) => !open && handleCloseModal()}>
        <DialogContent className="max-w-5xl w-[95vw] sm:max-w-5xl h-[95vh] p-0 gap-0 overflow-hidden bg-white flex flex-col">
          <DialogHeader className="px-4 py-3 border-b border-slate-200">
            <DialogTitle className="text-base font-semibold text-slate-800">
              {selectedPO?.doc_type === 'WO' ? 'Work Order' : 'Purchase Order'} — {selectedPO?.po_number}
            </DialogTitle>
            <DialogDescription className="sr-only">Document preview</DialogDescription>
          </DialogHeader>
          <div className="flex-1 min-h-0">
            {pdfProps && (
              <PDFViewer width="100%" height="100%" showToolbar={true} style={{ border: 'none' }}>
                <POPdf {...pdfProps} />
              </PDFViewer>
            )}
          </div>
          <DialogFooter className="px-4 py-3 border-t border-slate-200">
            <Button variant="outline" size="sm" onClick={handlePrint} className="gap-1.5">
              <Printer className="w-3.5 h-3.5" /> Print
            </Button>
            <Button size="sm" onClick={handleCloseModal}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
