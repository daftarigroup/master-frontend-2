// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { pmsApi } from '../../services/pmsApi';
import { uploadFile } from '@/lib/fetchers';
import { apiClient } from '@/lib/apiClient';
import { toast } from 'sonner';
import {
  DollarSign,
  Plus,
  Trash2,
  Clock,
  Search,
  CheckCircle2,
  Building2,
  FileCheck2,
  RefreshCw,
  Upload,
  Layers,
} from 'lucide-react';

import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

interface VendorQuote {
  vendor_name: string;
  rate: number | string;
  gst_percent: number | string;
  payment_terms: string;
  delivery_days: number | string;
  quotation_file?: File | null;
  quotation_filename?: string;
  enquiry_no: string;
  enquiry_date: string;
  rate_unit: string;
  whatsapp: string;
  email: string;
  make: string;
}

const GST_OPTIONS = ['0', '5', '12', '18', '28'];
const PAYMENT_TERMS = ['Advance', '100% on Delivery', '7 Days Net', '15 Days Net', '30 Days Net', '45 Days Net', '60 Days Net'];
const UNIT_OPTIONS = ['Nos', 'Kg', 'MT', 'Bags', 'Mtr', 'Rmt', 'Sqm', 'Cum', 'Ltr', 'Set', 'Box', 'Day'];

// Milestone payment terms: stored as one readable text so the PO and the rest of the pipeline need no change
const MS_PREFIX = 'Milestone: ';
const MS_COND_SEP = ' || Conditions: ';
const DEFAULT_MILESTONES = [
  { percent: '90', text: 'on completion of work (excavation, laying and jointing of pipes, backfilling, disposal of surplus material)' },
  { percent: '5', text: 'on successful hydro testing as per Irrigation Department (WRD Maharashtra) satisfaction' },
  { percent: '5', text: 'on successful commissioning of completed work with satisfaction of WRD' },
];
const MS_CONDITIONS = [
  'Retention money (security deposit) will be forfeited if the work is abandoned midway for any reason',
  'Bill payments will be released after reconciliation of materials, with applicable deductions',
  'GST extra at prevailing rates at the time of bills; sub-contractor must have a valid GST number and furnish a copy',
  'Income Tax TDS will be deducted as per prevailing rates of Govt. of India at the time of actual payments',
  'Advance payment for diesel shall be given by Pooja Construction',
  'Monthly RA bill shall be submitted by contractor',
];
const clean = (t: string) => String(t || '').replace(/;/g, ',').replace(/\|\|/g, '|');
const isMilestone = (t: string) => String(t || '').startsWith(MS_PREFIX);
const composeMilestone = (ms: { percent: string; text: string }[], conds: string[]) =>
  MS_PREFIX +
  ms.map((m) => `${Number(m.percent) || 0}% ${clean(m.text)}`).join('; ') +
  (conds.length ? MS_COND_SEP + conds.map(clean).join('; ') : '');
const parseMilestone = (t: string) => {
  const body = String(t || '').slice(MS_PREFIX.length);
  const [a, b] = body.split(MS_COND_SEP);
  const ms = (a || '')
    .split('; ')
    .filter(Boolean)
    .map((x) => {
      const m = x.match(/^(\d+(?:\.\d+)?)%\s*(.*)$/);
      return { percent: m ? m[1] : '', text: m ? m[2] : x };
    });
  return { ms, conds: b ? b.split('; ').filter(Boolean) : [] };
};
const milestoneTotal = (t: string) => parseMilestone(t).ms.reduce((a, m) => a + (Number(m.percent) || 0), 0);

const blankVendor = (unit = ''): VendorQuote => ({
  vendor_name: '',
  rate: '',
  gst_percent: '18',
  payment_terms: '',
  delivery_days: '',
  enquiry_no: '',
  enquiry_date: '',
  rate_unit: unit,
  whatsapp: '',
  email: '',
  make: '',
});

// Equipment is split into one line per unit: lines of the same equipment and area are one row in the quantity picker
const equipmentKey = (r: any) => `${r.product_name}|${r.area_of_use || ''}`;
const isOwnFleet = (it: any) => !!it.machine_id && it.approved_vendor_name === 'Own Fleet';

// Indent qty (fixed), who already has how much, and what is still open, per equipment
function equipmentSummary(rows: any[]) {
  const all = (rows[0]?.items || []).filter(
    (it: any) => it.indent_type === 'Equipment' && it.indent_status === 'Approved' && !isOwnFleet(it)
  );
  const map = new Map<string, any>();
  rows.forEach((r) => {
    const key = equipmentKey(r);
    if (!map.has(key)) map.set(key, { key, product_name: r.product_name, area_of_use: r.area_of_use, uom: r.uom, lines: [], total: 0, taken: {} });
    map.get(key).lines.push(r);
  });
  const open = new Set(rows.map((r) => r.item_id));
  all.forEach((it: any) => {
    const t = map.get(equipmentKey(it));
    if (!t) return;
    const qty = Number(it.quantity) || 0;
    t.total += qty;
    if (open.has(it.id)) return;
    const who =
      it.approval_status === 'Rejected'
        ? 'Rejected'
        : it.approval_status === 'Approved'
          ? it.approved_vendor_name
          : `${(it.vendors || []).map((v: any) => v.vendor_name).join(' / ')} (approval pending)`;
    t.taken[who] = (t.taken[who] || 0) + qty;
  });
  return Array.from(map.values());
}

function RateForm({ row, draft, onChange, vendorMaster, items }: { row: any; draft: any; onChange: (d: any) => void; vendorMaster: any[]; items?: any[] }) {
  const isEquipment = row.indent_type === 'Equipment';
  // Equipment and sub contractor work are quoted by contractors (contractor master), not material vendors
  const isContractorQuote = isEquipment || row.indent_type === 'SubContractor';
  const defaultUnit = isEquipment ? '' : row.uom || '';
  const unitOptions = [...new Set([row.uom, ...UNIT_OPTIONS].filter(Boolean))] as string[];
  const blank = (): any => ({
    ...blankVendor(defaultUnit),
    ...(items ? { rates: Object.fromEntries(items.map((it) => [it.item_id, { rate: '', rate_unit: it.uom || '' }])) } : {}),
  });
  const setItemRate = (vIdx: number, itemId: any, patch: any) =>
    setVendors((prev) => {
      const updated = [...prev] as any[];
      const rates = { ...(updated[vIdx].rates || {}) };
      rates[itemId] = { ...(rates[itemId] || {}), ...patch };
      updated[vIdx] = { ...updated[vIdx], rates };
      return updated;
    });
  const set = (p: any) => onChange({ ...draft, ...p });
  const setVendors = (fn: (prev: VendorQuote[]) => VendorQuote[]) => set({ vendors: fn(draft.vendors) });

  const handleAddVendor = () => {
    if (draft.vendors.length >= 3) {
      toast.warning('Maximum 3 vendors allowed for rate comparison');
      return;
    }
    setVendors((prev) => [...prev, blank()]);
  };

  const handleVendorTypeChange = (type: 'Regular' | 'Multiple') => {
    const next = type === 'Regular' ? draft.vendors.slice(0, 1) : [...draft.vendors];
    while (type === 'Multiple' && next.length < 2) next.push(blank());
    set({ vendorType: type, vendors: next });
  };

  // Picking a vendor from the master fills their contact details and default payment term
  const handleVendorNameChange = (index: number, name: string) => {
    const match = vendorMaster.find((m) => (m.vendor_name || '').toLowerCase() === name.trim().toLowerCase());
    setVendors((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        vendor_name: name,
        ...(match
          ? {
              email: updated[index].email || match.email || '',
              whatsapp: updated[index].whatsapp || String(match.phone || '').replace(/\D/g, '').slice(-10),
              payment_terms: updated[index].payment_terms || match.payment_term || '',
            }
          : {}),
      };
      return updated;
    });
  };

  const handleRemoveVendor = (index: number) => {
    if (draft.vendors.length <= 1) {
      toast.warning('At least one vendor rate is required');
      return;
    }
    setVendors((prev) => prev.filter((_, i) => i !== index));
  };

  const handleVendorChange = (index: number, field: keyof VendorQuote, value: any) => {
    setVendors((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  // The file is uploaded on submit; only its URL is saved with the vendor quote
  const handleFileUpload = (index: number, file: File | null) => {
    if (!file) return;
    setVendors((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], quotation_file: file, quotation_filename: file.name };
      return updated;
    });
    toast.success(`Attached "${file.name}" for Vendor #${index + 1}`);
  };

  return (
    <div className="space-y-5">
      {isEquipment && (
        <div className="space-y-1 max-w-xs">
          <Label className="text-xs font-medium text-slate-600">Minimum Monthly Hours (30 days) *</Label>
          <input
            type="number"
            min="1"
            step="any"
            value={draft.minMonthlyHours}
            onChange={(e) => set({ minMonthlyHours: e.target.value })}
            placeholder="e.g. 200"
            className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
          />
        </div>
      )}

      {/* Vendor type, product code, comparison sheet */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="space-y-1">
          <Label className="text-xs font-medium text-slate-600">Vendor Type</Label>
          <select
            value={draft.vendorType}
            onChange={(e) => handleVendorTypeChange(e.target.value as any)}
            className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
          >
            <option value="Regular">Regular Vendor</option>
            <option value="Multiple">Multiple Vendor</option>
          </select>
        </div>
        {!items && (
        <div className="space-y-1">
          <Label className="text-xs font-medium text-slate-600">Product Code (Optional)</Label>
          <Input
            value={draft.productCode}
            onChange={(e) => set({ productCode: e.target.value })}
            placeholder="Enter product code"
            className="bg-white text-xs h-9"
          />
        </div>
        )}
        {draft.vendorType === 'Multiple' && (
          <div className="space-y-1">
            <Label className="text-xs font-medium text-slate-600">Comparison Sheet (Optional)</Label>
            <Input
              type="file"
              onChange={(e) => set({ comparisonFile: e.target.files?.[0] || null })}
              className="bg-white text-xs h-9 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:bg-sky-50 file:text-sky-700"
            />
          </div>
        )}
      </div>

      {/* Repeating Vendor Entry Rows */}
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
            Supplier Quotes ({draft.vendors.length}/3)
          </Label>
          {draft.vendorType === 'Multiple' && draft.vendors.length < 3 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddVendor}
              className="text-xs font-semibold border-sky-300 text-sky-700 hover:bg-sky-50 h-8 gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Another Vendor Quote
            </Button>
          )}
        </div>

        {draft.vendors.map((vendor, idx) => (
          <div
            key={idx}
            className="p-4 border border-slate-200 rounded-xl bg-gradient-to-b from-white to-slate-50/50 space-y-3 relative shadow-sm"
          >
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2">
                <Badge className="bg-sky-900 text-white font-bold text-xs px-2.5 py-0.5">
                  Vendor Quote #{idx + 1}
                </Badge>
                {vendor.vendor_name && (
                  <span className="text-xs font-semibold text-slate-700">{vendor.vendor_name}</span>
                )}
              </div>
              {draft.vendorType === 'Multiple' && draft.vendors.length > 2 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemoveVendor(idx)}
                  className="text-red-500 hover:text-red-700 hover:bg-red-50 h-7 px-2 text-xs gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Vendor Name (from vendor master, free text allowed) */}
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-medium text-slate-600">
                  {isContractorQuote ? 'Contractor Name' : 'Vendor Name'} <span className="text-red-500">*</span>
                </Label>
                <Input
                  list={isContractorQuote ? 'pms-contractor-master' : 'pms-vendor-master'}
                  value={vendor.vendor_name}
                  onChange={(e) => handleVendorNameChange(idx, e.target.value)}
                  placeholder={isContractorQuote ? 'Select or type contractor' : 'Select or type vendor'}
                  className="bg-white text-xs h-9"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">
                  Enquiry No
                </Label>
                <Input
                  value={vendor.enquiry_no}
                  readOnly
                  placeholder="Auto-generated on save"
                  className="bg-slate-100 text-slate-500 text-xs h-9 cursor-not-allowed"
                />
              </div>

              {items ? (
                <div className="md:col-span-3 space-y-2">
                  <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Item-wise Rates <span className="text-red-500">*</span>
                  </Label>
                  <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                    <div className="grid grid-cols-12 gap-2 bg-slate-100 px-3 py-2 text-[11px] font-bold text-slate-700">
                      <div className="col-span-4">Item</div>
                      <div className="col-span-2">Qty</div>
                      <div className="col-span-2">Rate (₹)</div>
                      <div className="col-span-2">Unit</div>
                      <div className="col-span-2 text-right">Amount (₹)</div>
                    </div>
                    {items.map((it) => {
                      const rr = (vendor as any).rates?.[it.item_id] || { rate: '', rate_unit: it.uom || '' };
                      return (
                        <div key={it.item_id} className="grid grid-cols-12 gap-2 items-center px-3 py-2 border-t border-slate-100">
                          <div className="col-span-4 text-xs font-semibold text-slate-900">{it.product_name || 'Item'}</div>
                          <div className="col-span-2 text-xs font-semibold text-blue-700">{it.quantity} {it.uom || ''}</div>
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            value={rr.rate}
                            onChange={(e) => setItemRate(idx, it.item_id, { rate: e.target.value })}
                            placeholder="Rate"
                            className="col-span-2 bg-white text-xs h-9"
                          />
                          {isEquipment ? (
                            <div className="col-span-2 text-xs text-slate-600">{it.uom || 'Nos'}</div>
                          ) : (
                          <select
                            value={rr.rate_unit}
                            onChange={(e) => setItemRate(idx, it.item_id, { rate_unit: e.target.value })}
                            className="col-span-2 h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
                          >
                            {[...new Set([it.uom, ...UNIT_OPTIONS].filter(Boolean))].map((u: any) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                          )}
                          <div className="col-span-2 text-right text-xs font-semibold text-slate-700">
                            {((Number(it.quantity) || 0) * (Number(rr.rate) || 0)).toLocaleString('en-IN')}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <>
              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-medium text-slate-600">
                  {isEquipment ? 'Rate (₹)' : `Rate per ${vendor.rate_unit || row.uom || 'Unit'} (₹)`} <span className="text-red-500">*</span>
                </Label>
                <Input
                  type="number"
                  min="0"
                  step="any"
                  value={vendor.rate}
                  onChange={(e) => handleVendorChange(idx, 'rate', e.target.value)}
                  placeholder="Enter rate"
                  className="bg-white text-xs h-9"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">Amount (₹, excl. GST)</Label>
                <Input
                  value={((Number(row.quantity) || 0) * (Number(vendor.rate) || 0)).toLocaleString('en-IN')}
                  readOnly
                  className="bg-slate-100 text-slate-500 text-xs h-9"
                />
              </div>

                </>
              )}

              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">Enquiry Date</Label>
                <Input
                  type="date"
                  value={vendor.enquiry_date}
                  onChange={(e) => handleVendorChange(idx, 'enquiry_date', e.target.value)}
                  className="bg-white text-xs h-9"
                />
              </div>

{!isEquipment && !items && (
              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">Unit</Label>
                <select
                  value={vendor.rate_unit}
                  onChange={(e) => handleVendorChange(idx, 'rate_unit', e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
                >
                  <option value="">Select Unit</option>
                  {unitOptions.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
)}

              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">GST %</Label>
                <select
                  value={String(vendor.gst_percent)}
                  onChange={(e) => handleVendorChange(idx, 'gst_percent', e.target.value)}
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
                >
                  {GST_OPTIONS.map((g) => (
                    <option key={g} value={g}>{g}%</option>
                  ))}
                </select>
              </div>

              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-medium text-slate-600">
                  Payment Term <span className="text-red-500">*</span>
                </Label>
                <select
                  value={isMilestone(vendor.payment_terms) ? 'MILESTONE' : vendor.payment_terms}
                  onChange={(e) =>
                    handleVendorChange(
                      idx,
                      'payment_terms',
                      e.target.value === 'MILESTONE' ? composeMilestone(DEFAULT_MILESTONES, MS_CONDITIONS) : e.target.value
                    )
                  }
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
                >
                  <option value="">Select payment term</option>
                  <option value="MILESTONE">Milestone Payment</option>
                  {[...new Set([...PAYMENT_TERMS, vendor.payment_terms].filter((t) => t && !isMilestone(t)))].map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>

              {isMilestone(vendor.payment_terms) &&
                (() => {
                  const { ms, conds } = parseMilestone(vendor.payment_terms);
                  const total = ms.reduce((a, m) => a + (Number(m.percent) || 0), 0);
                  const apply = (nm: typeof ms, nc: string[]) => handleVendorChange(idx, 'payment_terms', composeMilestone(nm, nc));
                  const allConds = [...new Set([...MS_CONDITIONS.map(clean), ...conds])];
                  return (
                    <div className="md:col-span-3 border border-slate-200 rounded-lg bg-white p-3 space-y-3">
                      <div className="flex items-center justify-between">
                        <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Milestone Payments</Label>
                        <span className={cn('text-xs font-bold', total === 100 ? 'text-emerald-600' : 'text-red-600')}>
                          Total: {total}% {total === 100 ? '✓' : '(must be 100%)'}
                        </span>
                      </div>
                      {ms.map((m, mi) => (
                        <div key={mi} className="grid grid-cols-12 gap-2 items-center">
                          <div className="col-span-2 flex items-center gap-1">
                            <Input
                              type="number"
                              min="0"
                              max="100"
                              step="any"
                              value={m.percent}
                              onChange={(e) => apply(ms.map((x, k) => (k === mi ? { ...x, percent: e.target.value } : x)), conds)}
                              className="bg-white text-xs h-9"
                            />
                            <span className="text-xs text-slate-500">%</span>
                          </div>
                          <Input
                            value={m.text}
                            onChange={(e) => apply(ms.map((x, k) => (k === mi ? { ...x, text: e.target.value } : x)), conds)}
                            placeholder="Payable when (e.g. on completion of work)"
                            className="col-span-9 bg-white text-xs h-9"
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={ms.length <= 1}
                            onClick={() => apply(ms.filter((_, k) => k !== mi), conds)}
                            className="col-span-1 text-red-500 hover:bg-red-50 h-8 px-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ))}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => apply([...ms, { percent: '', text: '' }], conds)}
                        className="text-xs h-8 gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Milestone
                      </Button>
                      <div className="space-y-1.5 pt-1 border-t border-slate-100">
                        <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Conditions</Label>
                        {allConds.map((c) => (
                          <label key={c} className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={conds.map(clean).includes(c)}
                              onChange={(e) => apply(ms, e.target.checked ? [...conds, c] : conds.filter((x) => clean(x) !== c))}
                              className="mt-0.5"
                            />
                            <span>{c}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })()}

              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">WhatsApp</Label>
                <Input
                  value={vendor.whatsapp}
                  maxLength={10}
                  onChange={(e) => handleVendorChange(idx, 'whatsapp', e.target.value.replace(/\D/g, ''))}
                  placeholder="WhatsApp no."
                  className="bg-white text-xs h-9"
                />
              </div>

              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-medium text-slate-600">Email ID</Label>
                <Input
                  type="email"
                  value={vendor.email}
                  onChange={(e) => handleVendorChange(idx, 'email', e.target.value)}
                  placeholder="Email"
                  className="bg-white text-xs h-9"
                />
              </div>

              <div className="space-y-1">
                <Label className="text-xs font-medium text-slate-600">Delivery Time (Days)</Label>
                <Input
                  type="number"
                  value={vendor.delivery_days}
                  onChange={(e) => handleVendorChange(idx, 'delivery_days', e.target.value)}
                  placeholder="Days"
                  className="bg-white text-xs h-9"
                />
              </div>

              <div className="space-y-1 md:col-span-2">
                <Label className="text-xs font-medium text-slate-600">Make</Label>
                <Input
                  value={vendor.make}
                  onChange={(e) => handleVendorChange(idx, 'make', e.target.value)}
                  placeholder="Make"
                  className="bg-white text-xs h-9"
                />
              </div>

              {/* File Attachment */}
              <div className="space-y-1 md:col-span-3">
                <Label className="text-xs font-medium text-slate-600">Quotation Document (PDF / Scan)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    onChange={(e) => handleFileUpload(idx, e.target.files?.[0] || null)}
                    className="bg-white text-xs h-9 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:bg-sky-50 file:text-sky-700"
                  />
                  {vendor.quotation_filename && (
                    <Badge variant="secondary" className="text-[11px] truncate max-w-[200px]">
                      {vendor.quotation_filename}
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function PmsVendorRateView() {
  const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending');

  const [pendingList, setPendingList] = useState<any[]>([]);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [loadingPending, setLoadingPending] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [searchPending, setSearchPending] = useState('');
  const [searchHistory, setSearchHistory] = useState('');

  // Selected Indent for Rates Dialog
  const [selectedIndent, setSelectedIndent] = useState<any | null>(null);
  // All line items of the indent (same indent no. + same type) opened together
  const [selectedGroup, setSelectedGroup] = useState<any[]>([]);
  // Per-item rate drafts, keyed by item_id
  const [drafts, setDrafts] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState(false);
  // Equipment only: how many units of each equipment this vendor will supply
  const [take, setTake] = useState<Record<string, number>>({});

  // Up to 3 vendor quotes
  const [vendorMaster, setVendorMaster] = useState<any[]>([]);
  const [contractorMaster, setContractorMaster] = useState<any[]>([]);

  useEffect(() => {
    apiClient
      .get('/store/entity/contractor_details', { params: { order: 'contractor_name.asc', limit: 'all' } })
      .then((res: any) => {
        const all: any[] = Array.isArray(res) ? res : res?.data || [];
        const seen = new Set<string>();
        const list: any[] = [];
        all.forEach((c) => {
          const k = String(c.contractor_name || '').trim().toLowerCase();
          if (!k || seen.has(k)) return;
          seen.add(k);
          list.push({ id: c.id, vendor_name: c.contractor_name, email: c.contractor_email, phone: c.phone });
        });
        setContractorMaster(list);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    apiClient
      .get('/store/entity/vendors', { params: { order: 'vendor_name.asc', limit: 'all' } })
      .then((res: any) => {
        const all: any[] = Array.isArray(res) ? res : res?.data || [];
        const seen = new Set<string>();
        setVendorMaster(
          all.filter((v) => {
            const k = String(v.vendor_name || '').trim().toLowerCase();
            if (!k || seen.has(k)) return false;
            seen.add(k);
            return true;
          })
        );
      })
      .catch(() => {});
  }, []);

  // Load Pending Indents (Approved by engineer, awaiting vendor quotes)
  const loadPending = async () => {
    setLoadingPending(true);
    try {
      const res = await pmsApi.get('/indents?stage=IndentApproved,VendorRated');
      const list = Array.isArray(res) ? res : res?.data || [];
      const flattened: any[] = [];
      list.forEach((ind: any) => {
        if (Array.isArray(ind.items) && ind.items.length > 0) {
          ind.items.forEach((it: any, idx: number) => {
            if (it.indent_status !== 'Approved') return; // only items approved at Indent Approval move ahead
            if (it.machine_id && it.indent_type === 'Equipment' && it.approval_status === 'Approved' && it.approved_vendor_name === 'Own Fleet') return; // own-fleet asset: no vendor stages
            if (it.approval_status || it.vendors?.length) return; // already quoted or decided
            flattened.push({
              ...ind,
              vendors: [],
              item_id: it.id || idx,
              group_head: it.group_head,
              area_of_use: it.area_of_use,
              product_name: it.product_name,
              quantity: it.quantity,
              uom: it.uom,
              expected_date: it.expected_date,
              specifications: it.specifications,
              indent_type: it.indent_type,
              min_monthly_hours: it.min_monthly_hours,
            });
          });
        } else {
          flattened.push(ind);
        }
      });
      setPendingList(flattened);
    } catch (err) {
      console.error('Failed to load approved indents', err);
    } finally {
      setLoadingPending(false);
    }
  };

  // Load History (VendorRated)
  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await pmsApi.get('/indents?reviewed=vendor');
      const list = Array.isArray(res) ? res : res?.data || [];
      const flattened: any[] = [];
      list.forEach((ind: any) => {
        if (Array.isArray(ind.items) && ind.items.length > 0) {
          ind.items.forEach((it: any, idx: number) => {
            if (it.indent_status !== 'Approved') return; // only items approved at Indent Approval move ahead
            if (it.machine_id && it.indent_type === 'Equipment' && it.approval_status === 'Approved' && it.approved_vendor_name === 'Own Fleet') return; // own-fleet asset: no vendor stages
            if (!it.vendors?.length) return;
            flattened.push({
              ...ind,
              item_id: it.id || idx,
              group_head: it.group_head,
              area_of_use: it.area_of_use,
              product_name: it.product_name,
              quantity: it.quantity,
              uom: it.uom,
              expected_date: it.expected_date,
              specifications: it.specifications,
              indent_type: it.indent_type,
              vendors: it.vendors || ind.vendors || [],
            });
          });
        } else {
          flattened.push(ind);
        }
      });
      setHistoryList(flattened);
    } catch (err) {
      console.error('Failed to load vendor rate history', err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadPending();
  }, []);

  useEffect(() => {
    if (activeTab === 'history') {
      loadHistory();
    } else {
      loadPending();
    }
  }, [activeTab]);

  // Group line items: one row per indent, Product and Equipment kept separate
  const groupRows = (rows: any[]) => {
    const map = new Map<string, any>();
    rows.forEach((r, i) => {
      const type = r.indent_type === 'Equipment' ? 'Equipment' : r.indent_type === 'SubContractor' ? 'SubContractor' : 'Product';
      const key = `${r.id ?? r.indent_id ?? i}|${type}`;
      if (!map.has(key)) map.set(key, { ...r, group_key: key, group_type: type, rows: [] });
      map.get(key).rows.push(r);
    });
    return Array.from(map.values());
  };

  const draftFromRow = (row: any) => {
    const existing = row.vendors && row.vendors.length > 0 ? row.vendors : null;
    return {
      vendors: existing
        ? existing.map((v: any) => ({
            ...blankVendor(),
            ...v,
            rate_unit: v.rate_unit || (row.indent_type === 'Equipment' ? '' : row.uom || ''),
            rate: Number(v.rate) > 0 ? v.rate : '',
            gst_percent: String(v.gst_percent ?? '18'),
            delivery_days: v.delivery_days ?? '',
            enquiry_date: v.enquiry_date ? String(v.enquiry_date).slice(0, 10) : '',
          }))
        : [blankVendor(row.indent_type === 'Equipment' ? '' : row.uom || '')],
      vendorType: (row.vendor_type as any) || (existing && existing.length > 1 ? 'Multiple' : 'Regular'),
      productCode: row.product_code || '',
      minMonthlyHours: row.min_monthly_hours ? String(row.min_monthly_hours) : '',
      comparisonFile: null as File | null,
    };
  };

  // Several product items share one set of vendor details; only rate and unit differ per item
  const isGroupMode = (rows: any[]) => rows.length > 1 && rows[0]?.indent_type !== 'Equipment';

  const draftFromGroup = (rows: any[]) => {
    const per = rows.map((r) => draftFromRow(r));
    const count = Math.max(...per.map((d) => d.vendors.length), 1);
    const vendors = Array.from({ length: count }, (_, i) => {
      const base = per.find((d) => d.vendors[i])?.vendors[i] || blankVendor();
      const rates: Record<string, any> = {};
      rows.forEach((r, k) => {
        const v = per[k].vendors[i];
        rates[r.item_id] = { rate: v?.rate ?? '', rate_unit: v?.rate_unit || r.uom || '' };
      });
      return { ...base, rates };
    });
    const codes: Record<string, string> = {};
    rows.forEach((r, k) => (codes[r.item_id] = per[k].productCode));
    return { ...per[0], vendors, codes };
  };

  // Turns the shared draft back into one draft per item (what the API expects)
  const itemDraftsFromGroup = (rows: any[], g: any) => {
    const out: Record<string, any> = {};
    rows.forEach((r) => {
      out[r.item_id] = {
        ...g,
        productCode: g.codes?.[r.item_id] || '',
        vendors: g.vendors.map((v: any) => {
          const { rates, ...rest } = v;
          const own = rates?.[r.rate_key ?? r.item_id];
          return { ...rest, rate: own?.rate ?? '', rate_unit: own?.rate_unit || r.uom || '' };
        }),
      };
    });
    return out;
  };

  const handleOpenRateModal = (group: any) => {
    const init: Record<string, any> = {};
    if (group.group_type === 'Equipment') init.__group = { ...draftFromRow(group.rows[0]), vendors: [blankVendor()] };
    else if (isGroupMode(group.rows)) init.__group = draftFromGroup(group.rows);
    else
      group.rows.forEach((r: any) => {
        init[r.item_id] = draftFromRow(r);
      });
    setSelectedGroup(group.rows);
    setDrafts(init);
    setTake({});
    setSelectedIndent(group.rows[0]);
  };

  const handleCloseModal = () => {
    setSelectedIndent(null);
    setSelectedGroup([]);
    setDrafts({});
    setTake({});
  };

  const validateDraft = (d: any, row: any): string | null => {
    for (let i = 0; i < d.vendors.length; i++) {
      const v = d.vendors[i];
      if (!v.vendor_name.trim()) return `Vendor #${i + 1}: Name is required`;
      if (!(Number(v.rate) > 0)) return `Vendor #${i + 1}: Rate is required`;
      if (!v.payment_terms) return `Vendor #${i + 1}: Payment term is required`;
      if (isMilestone(v.payment_terms) && Math.round(milestoneTotal(v.payment_terms) * 100) !== 10000)
        return `Vendor #${i + 1}: Milestone payments must total 100%`;
      if (v.whatsapp && v.whatsapp.length !== 10) return `Vendor #${i + 1}: WhatsApp number must be 10 digits`;
    }
    if (d.vendorType === 'Multiple' && d.vendors.length < 2) return 'Multiple vendor type needs at least 2 vendors';
    if (row.indent_type === 'Equipment' && !(Number(d.minMonthlyHours) > 0))
      return 'Minimum monthly hours (30 days) is required for equipment';
    return null;
  };

  const handleSubmitRates = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIndent) return;

    const isEquipmentIndent = selectedIndent.indent_type === 'Equipment';
    // Equipment: only the units this vendor supplies are saved, the rest stay pending for the next vendor
    const rows = isEquipmentIndent
      ? equipmentSummary(selectedGroup).flatMap((t) => t.lines.slice(0, take[t.key] || 0).map((l: any) => ({ ...l, rate_key: t.key })))
      : selectedGroup;
    if (rows.length === 0) {
      toast.error('Enter the quantity this vendor will supply');
      return;
    }
    const all = isEquipmentIndent || isGroupMode(rows) ? itemDraftsFromGroup(rows, drafts.__group) : drafts;

    // Every item being saved must have its rate
    for (const row of rows) {
      const d = all[row.item_id] || draftFromRow(row);
      const err = validateDraft(d, row);
      if (err) {
        toast.error(`${row.product_name || 'Item'}: ${err}`);
        setSelectedIndent(row);
        return;
      }
    }

    setSubmitting(true);
    const id = selectedIndent.id || selectedIndent.indent_id;
    // One enquiry number per vendor, even when several equipment lines are saved
    const enquiryNos: Record<string, string> = {};
    try {
      for (const row of rows) {
        const d = all[row.item_id] || draftFromRow(row);
        const isEquipment = row.indent_type === 'Equipment';

        const quotationUrls = await Promise.all(
          d.vendors.map((v: any) =>
            v.quotation_file
              ? uploadFile({ file: v.quotation_file, folderId: 'pms/indents', subFolder: 'vendor-quotations' })
              : Promise.resolve(null)
          )
        );

        const comparisonUrl = d.comparisonFile
          ? await uploadFile({ file: d.comparisonFile, folderId: 'pms/indents', subFolder: 'comparison-sheets' })
          : row.comparison_sheet_url || null;

        const res = await pmsApi.patch(`/indents/${id}/vendor-rates`, {
          status: 'VendorRated',
          item_id: row.item_id,
          vendor_type: d.vendorType,
          product_code: d.productCode,
          ...(isEquipment ? { min_monthly_hours: Number(d.minMonthlyHours) } : {}),
          comparison_sheet_url: comparisonUrl,
          comparison_sheet_filename: d.comparisonFile?.name || row.comparison_sheet_filename || null,
          vendors: d.vendors.map((v: any, i: number) => ({
            vendor_name: v.vendor_name,
            rate: Number(v.rate),
            gst_percent: Number(v.gst_percent) || 0,
            payment_terms: v.payment_terms,
            delivery_days: Number(v.delivery_days) || 0,
            quotation_url: quotationUrls[i],
            quotation_filename: v.quotation_filename,
            enquiry_no: v.enquiry_no || enquiryNos[v.vendor_name.trim()],
            enquiry_date: v.enquiry_date || null,
            rate_unit: isEquipment ? '' : v.rate_unit,
            whatsapp: v.whatsapp,
            email: v.email,
            make: v.make,
          })),
        });

        if (res?.error && !res.success) {
          toast.error(`${row.product_name || 'Item'}: ${res.error || 'Failed to save vendor rates'}`);
          if (isEquipmentIndent) handleCloseModal();
          loadPending();
          return;
        }
        if (isEquipmentIndent) {
          const saved = res?.data?.items || res?.items || [];
          saved.find((it: any) => it.id === row.item_id)?.vendors?.forEach((v: any) => (enquiryNos[v.vendor_name] = v.enquiry_no));
        }
      }

      toast.success(`Vendor rates submitted for Indent ${selectedIndent.indent_number || 'PI'}`);
      handleCloseModal();
      loadPending();
    } catch (err: any) {
      toast.error(err?.message || 'Error updating vendor rates');
      // some lines may already be saved: reload so the remaining quantity is correct
      if (isEquipmentIndent) {
        handleCloseModal();
        loadPending();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filteredPending = pendingList.filter((row) => {
    const q = searchPending.toLowerCase();
    const indNo = String(row.indent_number || row.indentNo || '').toLowerCase();
    const proj = String(row.project_name || row.projectName || '').toLowerCase();
    const prod = String(row.product_name || row.product || '').toLowerCase();
    return indNo.includes(q) || proj.includes(q) || prod.includes(q);
  });

  const groupedPending = groupRows(filteredPending);

  const filteredHistory = historyList.filter((row) => {
    const q = searchHistory.toLowerCase();
    const indNo = String(row.indent_number || row.indentNo || '').toLowerCase();
    const proj = String(row.project_name || row.projectName || '').toLowerCase();
    const prod = String(row.product_name || row.product || '').toLowerCase();
    return indNo.includes(q) || proj.includes(q) || prod.includes(q);
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(val: any) => setActiveTab(val)} className="w-full">
        <TabsList className="grid w-full grid-cols-2 max-w-md bg-slate-100 p-1 rounded-xl">
          <TabsTrigger value="pending" className="font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <Clock className="w-4 h-4 mr-2 text-sky-600" />
            Pending Rate Entry ({groupRows(pendingList).length})
          </TabsTrigger>
          <TabsTrigger value="history" className="font-semibold rounded-lg data-[state=active]:bg-white data-[state=active]:shadow-sm">
            <FileCheck2 className="w-4 h-4 mr-2 text-cyan-600" />
            Rates Updated History
          </TabsTrigger>
        </TabsList>

        {/* PENDING TAB */}
        <TabsContent value="pending" className="space-y-4 mt-6">
          <Card className="border-slate-200 shadow-sm rounded-xl">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-4 px-6 rounded-t-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-semibold text-slate-800">
                  Approved Indents Awaiting Quotations
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Select an approved line item to log vendor quotes and commercial terms
                </CardDescription>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative w-64">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <Input
                    placeholder="Search by indent, project, product..."
                    value={searchPending}
                    onChange={(e) => setSearchPending(e.target.value)}
                    className="pl-9 h-9 text-xs bg-white"
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadPending}
                  disabled={loadingPending}
                  className="h-9 px-3 text-xs bg-white gap-1.5"
                >
                  <RefreshCw className={cn('w-3.5 h-3.5', loadingPending && 'animate-spin')} />
                  Refresh
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-xs font-bold text-slate-700">Indent No.</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Date</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Project</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Indenter</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Priority</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Type</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Items</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Expected Date</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingPending ? (
                      <TableRow>
                        <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <RefreshCw className="w-5 h-5 animate-spin text-sky-600" />
                            Loading indents awaiting vendor rates...
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : groupedPending.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="h-32 text-center text-xs text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-1">
                            <CheckCircle2 className="w-5 h-5 text-sky-500" />
                            No pending indents awaiting vendor rates.
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      groupedPending.map((group, idx) => {
                        const row = group.rows[0];
                        const indentNo = row.indent_number || row.indentNo || `PI-${String(row.id || idx).padStart(4, '0')}`;
                        const isCritical = row.priority === 'Critical';
                        const isEq = group.group_type === 'Equipment';

                        return (
                          <TableRow
                            key={group.group_key}
                            onClick={() => handleOpenRateModal(group)}
                            className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                          >
                            <TableCell className="font-semibold text-xs text-sky-700 whitespace-nowrap">{indentNo}</TableCell>
                            <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                              {formatDate(row.indent_date || row.date || row.created_at)}
                            </TableCell>
                            <TableCell className="text-xs font-medium text-slate-800 whitespace-nowrap">
                              {row.project_name || row.projectName || '-'}
                            </TableCell>
                            <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                              {row.indenter_name || row.indenter || '-'}
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              {isCritical ? (
                                <Badge className="bg-red-50 text-red-700 border-red-200 text-[11px] font-semibold">Critical</Badge>
                              ) : (
                                <Badge variant="outline" className="text-slate-600 bg-slate-50 text-[11px]">Non-Critical</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              <Badge variant="outline" className={cn('text-[11px]', isEq ? 'border-orange-300 text-orange-700 bg-orange-50' : 'border-sky-300 text-sky-700 bg-sky-50')}>
                                {isEq ? 'Equipment' : group.group_type === 'SubContractor' ? 'Item' : 'Product'}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs font-medium text-slate-900 max-w-[260px] truncate" title={group.rows.map((r: any) => r.product_name).join(', ')}>
                              {isEq
                                ? equipmentSummary(group.rows).map((t) => `${t.product_name}: ${t.lines.length} of ${t.total} left`).join(', ')
                                : `${group.rows.length} item${group.rows.length > 1 ? 's' : ''}: ${group.rows.map((r: any) => r.product_name).join(', ')}`}
                            </TableCell>
                            <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                              {formatDate(row.expected_date)}
                            </TableCell>
                            <TableCell className="text-xs text-right whitespace-nowrap">
                              <Button
                                size="sm"
                                onClick={(e) => { e.stopPropagation(); handleOpenRateModal(group); }}
                                className="bg-sky-600 hover:bg-sky-700 text-white font-medium text-xs h-8 px-3 shadow-sm gap-1"
                              >
                                <DollarSign className="w-3.5 h-3.5" /> Update Rates
                              </Button>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* HISTORY TAB */}
        <TabsContent value="history" className="space-y-4 mt-6">
          <Card className="border-slate-200 shadow-sm rounded-xl">
            <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-4 px-6 rounded-t-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-base font-semibold text-slate-800">
                  Vendor Rated Indents
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Indents with quotations logged, ready for technical and management sign-off
                </CardDescription>
              </div>

              <div className="flex items-center gap-3">
                <div className="relative w-64">
                  <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                  <Input
                    placeholder="Search history..."
                    value={searchHistory}
                    onChange={(e) => setSearchHistory(e.target.value)}
                    className="pl-9 h-9 text-xs bg-white"
                  />
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadHistory}
                  disabled={loadingHistory}
                  className="h-9 px-3 text-xs bg-white gap-1.5"
                >
                  <RefreshCw className={cn('w-3.5 h-3.5', loadingHistory && 'animate-spin')} />
                  Refresh
                </Button>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="text-xs font-bold text-slate-700">Indent No.</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Date</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Project</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Product</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 text-right">Qty</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">UOM</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 text-center">Quotes Count</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loadingHistory ? (
                      <TableRow>
                        <TableCell colSpan={8} className="h-32 text-center text-xs text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <RefreshCw className="w-5 h-5 animate-spin text-sky-600" />
                            Loading vendor rated records...
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : filteredHistory.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="h-32 text-center text-xs text-slate-500">
                          No indents with vendor rates recorded yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      groupRows(filteredHistory).map((group, idx) => {
                        const row = group.rows[0];
                        const indentNo = row.indent_number || row.indentNo || `PI-${String(row.id || idx).padStart(4, '0')}`;
                        const quotesCount = new Set(
                          group.rows.flatMap((r: any) => (r.vendors || []).map((v: any) => String(v.vendor_name || '').trim().toLowerCase()))
                        ).size;

                        return (
                          <TableRow key={group.group_key} className="hover:bg-slate-50/70 transition-colors">
                            <TableCell className="font-semibold text-xs text-sky-700 whitespace-nowrap">
                              {indentNo}
                            </TableCell>
                            <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                              {formatDate(row.indent_date || row.date || row.created_at)}
                            </TableCell>
                            <TableCell className="text-xs font-medium text-slate-800">
                              {row.project_name || row.projectName || '-'}
                            </TableCell>
                            <TableCell className="text-xs font-medium text-slate-900">
                              {group.rows.map((r: any) => (
                                <div key={r.item_id} className="py-0.5 whitespace-nowrap">{r.product_name || '-'}</div>
                              ))}
                            </TableCell>
                            <TableCell className="text-xs text-right font-bold text-slate-900">
                              {group.rows.map((r: any) => (
                                <div key={r.item_id} className="py-0.5 whitespace-nowrap">{r.quantity ?? '-'}</div>
                              ))}
                            </TableCell>
                            <TableCell className="text-xs text-slate-600">
                              {group.rows.map((r: any) => (
                                <div key={r.item_id} className="py-0.5 whitespace-nowrap">{r.uom || '-'}</div>
                              ))}
                            </TableCell>
                            <TableCell className="text-xs text-center font-bold text-slate-700">
                              <Badge variant="outline" className="text-xs">
                                {quotesCount} Quotes
                              </Badge>
                            </TableCell>
                                                        <TableCell className="text-xs">
                              <Badge className="bg-sky-50 text-sky-700 border-sky-200 text-[11px] font-semibold">
                                VendorRated
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* UPDATE RATES DIALOG */}
      <Dialog open={!!selectedIndent} onOpenChange={(open) => !open && handleCloseModal()}>
        <DialogContent className="w-[95vw] max-w-3xl sm:max-w-5xl bg-white rounded-2xl p-6 shadow-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader className="border-b border-slate-100 pb-4">
            <DialogTitle className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-sky-600" />
              Enter Vendor Quotations (Up to 3 Vendors)
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Log commercial rates, GST, payment terms, and delivery schedules from competing suppliers
            </DialogDescription>
          </DialogHeader>

          {selectedIndent && (
            <form onSubmit={handleSubmitRates} className="space-y-5 pt-2">
              {/* Product Header Card */}
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-3 text-xs">
                <div>
                  <span className="text-slate-500 font-medium">Indent No:</span>{' '}
                  <span className="font-bold text-slate-900">{selectedIndent.indent_number || `PI-${selectedIndent.id}`}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">Project:</span>{' '}
                  <span className="font-semibold text-slate-800">{selectedIndent.project_name || '-'}</span>
                </div>
                {!isGroupMode(selectedGroup) && selectedIndent.indent_type !== 'Equipment' && (
                <>
                <div>
                  <span className="text-slate-500 font-medium">Product / Item:</span>{' '}
                  <span className="font-bold text-slate-900">{selectedIndent.product_name || '-'}</span>
                </div>
                <div>
                  <span className="text-slate-500 font-medium">Required Qty:</span>{' '}
                  <span className="font-bold text-blue-700">
                    {selectedIndent.quantity} {selectedIndent.uom || ''}
                  </span>
                </div>
                </>
                )}
              </div>

              {selectedIndent.indent_type === 'Equipment' && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    How many will this vendor supply?
                  </Label>
                  <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
                    <div className="grid grid-cols-12 gap-2 bg-slate-100 px-3 py-2 text-[11px] font-bold text-slate-700">
                      <div className="col-span-3">Equipment</div>
                      <div className="col-span-1">Indent</div>
                      <div className="col-span-4">Already given</div>
                      <div className="col-span-2">Remaining</div>
                      <div className="col-span-2">This vendor</div>
                    </div>
                    {equipmentSummary(selectedGroup).map((t) => (
                      <div key={t.key} className="grid grid-cols-12 gap-2 items-center px-3 py-2 border-t border-slate-100 text-xs">
                        <div className="col-span-3 font-semibold text-slate-900">
                          {t.product_name}
                          {t.area_of_use && <div className="font-normal text-slate-500">{t.area_of_use}</div>}
                        </div>
                        <div className="col-span-1 font-semibold text-slate-700">{t.total}</div>
                        <div className="col-span-4 text-slate-600">
                          {Object.entries(t.taken).map(([who, qty]: any) => <div key={who}>{who}: {qty}</div>)}
                          {Object.keys(t.taken).length === 0 && '-'}
                        </div>
                        <div className="col-span-2 font-bold text-blue-700">{t.lines.length}</div>
                        <Input
                          type="number"
                          min="0"
                          max={t.lines.length}
                          step="1"
                          value={take[t.key] || ''}
                          onChange={(e) => {
                            const n = Math.min(Math.max(Math.floor(Number(e.target.value)) || 0, 0), t.lines.length);
                            setTake((p) => ({ ...p, [t.key]: n }));
                          }}
                          placeholder="0"
                          className="col-span-2 bg-white text-xs h-9"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <datalist id="pms-contractor-master">
                {contractorMaster.map((m) => (
                  <option key={m.id} value={m.vendor_name} />
                ))}
              </datalist>

              <datalist id="pms-vendor-master">
                {vendorMaster.map((m) => (
                  <option key={m.id} value={m.vendor_name} />
                ))}
              </datalist>

              {selectedIndent.indent_type === 'Equipment' ? (
                drafts.__group && equipmentSummary(selectedGroup).some((t) => take[t.key] > 0) && (
                  <RateForm
                    row={selectedGroup[0]}
                    items={equipmentSummary(selectedGroup)
                      .filter((t) => take[t.key] > 0)
                      .map((t) => ({ item_id: t.key, product_name: t.product_name, quantity: take[t.key], uom: t.uom }))}
                    draft={drafts.__group}
                    onChange={(d) => setDrafts({ __group: d })}
                    vendorMaster={contractorMaster}
                  />
                )
              ) : isGroupMode(selectedGroup) ? (
                drafts.__group && (
                  <div className="space-y-3">
                    <Label className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                      Items in this indent ({selectedGroup.length}) – enter rate for each item
                    </Label>
                    <RateForm
                      row={selectedGroup[0]}
                      items={selectedGroup}
                      draft={drafts.__group}
                      onChange={(d) => setDrafts({ __group: d })}
                      vendorMaster={selectedIndent.indent_type === 'Equipment' || selectedIndent.indent_type === 'SubContractor' ? contractorMaster : vendorMaster}
                    />
                  </div>
                )
              ) : (
                drafts[selectedIndent.item_id] && (
                  <RateForm
                    row={selectedIndent}
                    draft={drafts[selectedIndent.item_id]}
                    onChange={(d) => setDrafts((p) => ({ ...p, [selectedIndent.item_id]: d }))}
                    vendorMaster={selectedIndent.indent_type === 'Equipment' || selectedIndent.indent_type === 'SubContractor' ? contractorMaster : vendorMaster}
                  />
                )
              )}

              <DialogFooter className="pt-3 border-t border-slate-100">
                <Button type="button" variant="outline" onClick={handleCloseModal} disabled={submitting}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="bg-sky-600 hover:bg-sky-700 text-white font-semibold text-xs px-6 shadow-sm"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1.5" /> Submitting...
                    </>
                  ) : (
                    'Save Vendor Rates'
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
