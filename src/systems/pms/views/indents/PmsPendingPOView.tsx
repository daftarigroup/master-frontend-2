// @ts-nocheck
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { pmsApi } from '../../services/pmsApi';
import { toast } from 'sonner';
import {
  FileText,
  Clock,
  Search,
  Building2,
  RefreshCw,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn, formatDate } from '@/lib/utils';

export default function PmsPendingPOView({ onSelect, docType = 'PO' }: { onSelect?: (sel: { indentId: any; itemId: any; itemIds?: any[] }) => void; docType?: 'PO' | 'WO' } = {}) {
  const isWO = docType === 'WO';
  const navigate = useNavigate();
  const [dataList, setDataList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [assets, setAssets] = useState<any[]>([]);
  const [checked, setChecked] = useState<any[]>([]);

  const loadAssets = () =>
    pmsApi
      .get('/equipment-assets')
      .then((res: any) => setAssets(Array.isArray(res) ? res : res?.data || []))
      .catch(() => {});

  // Equipment line: pick an existing fleet asset (or clear it) before the Work Order is raised
  const changeAsset = async (row: any, machineId: string) => {
    try {
      const res = await pmsApi.patch(`/indents/items/${row.item_id}/asset`, { machine_id: machineId || null });
      if (res?.success === false) throw new Error(res.error || 'Could not link the asset');
      setDataList((prev) => prev.map((r) => (r.item_id === row.item_id ? { ...r, machine_id: machineId || null } : r)));
      loadAssets();
    } catch (e: any) {
      toast.error(e?.message || 'Could not link the asset');
    }
  };

  const loadData = async () => {
    setLoading(true);
    setChecked([]);
    try {
      const res = await pmsApi.get(isWO ? '/indents' : '/indents?po_required=true');
      const list = Array.isArray(res) ? res : res?.data || [];
      const flattened: any[] = [];
      list.forEach((ind: any) => {
        if (Array.isArray(ind.items) && ind.items.length > 0) {
          ind.items.forEach((it: any, idx: number) => {
            if (it.indent_status !== 'Approved') return; // only items approved at Indent Approval move ahead
            if (isWO !== (it.indent_type === 'Equipment')) return; // equipment gets a Work Order, everything else a PO
            if (it.po_number && String(it.po_number).trim() !== '') return;
            if (it.approval_status && it.approval_status !== 'Approved') return; // rejected items never get a PO
            if (!isWO && !it.approval_status && ind.stage !== 'ManagementApproved') return; // still waiting for approval
            if (isWO && !it.approval_status && ind.vendors?.length && ind.stage !== 'ManagementApproved') return; // quoting has started: only approved lines
            const vendor = it.vendors?.find((v: any) => v.vendor_name === it.approved_vendor_name) || ind.selected_vendor || {};
            flattened.push({
              ...ind,
              item_id: it.id || idx,
              indent_type: it.indent_type,
              machine_id: it.machine_id,
              min_monthly_hours: it.min_monthly_hours,
              equipment_type: it.equipment_type,
              product_name: it.product_name,
              quantity: it.quantity,
              uom: it.uom,
              expected_date: it.expected_date,
              vendor_name: it.approved_vendor_name || vendor.vendor_name || ind.approved_vendor_name || '-',
              approved_rate: it.approved_rate || ind.approved_rate || vendor.rate || 0,
              payment_terms: vendor.payment_terms || it.payment_terms || ind.payment_terms || '30 Days Net',
              delivery_days: vendor.delivery_days || it.delivery_days || ind.delivery_days || 7,
            });
          });
        } else {
          const vendor = ind.selected_vendor || {};
          flattened.push({
            ...ind,
            vendor_name: vendor.vendor_name || ind.approved_vendor_name || '-',
            approved_rate: ind.approved_rate || vendor.rate || 0,
            payment_terms: vendor.payment_terms || ind.payment_terms || '30 Days Net',
            delivery_days: vendor.delivery_days || ind.delivery_days || 7,
          });
        }
      });
      setDataList(flattened);
    } catch (err) {
      console.error('Failed to load pending POs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isWO) loadAssets();
    loadData();
  }, []);

  const filteredData = dataList.filter((row) => {
    const q = searchQuery.toLowerCase();
    const indNo = String(row.indent_number || row.indentNo || '').toLowerCase();
    const proj = String(row.project_name || row.projectName || '').toLowerCase();
    const prod = String(row.product_name || row.product || '').toLowerCase();
    const vendor = String(row.vendor_name || '').toLowerCase();
    return indNo.includes(q) || proj.includes(q) || prod.includes(q) || vendor.includes(q);
  });

  // Products of one indent and one vendor go on a single PO, so they share one row (work orders stay one row per machine)
  const displayRows = (() => {
    if (isWO) return filteredData.map((r) => ({ ...r, rows: [r] }));
    const map = new Map<string, any>();
    filteredData.forEach((r, i) => {
      const k = r.vendor_name === '-' ? `${r.id}|nov|${r.item_id ?? i}` : `${r.id}|${r.vendor_name}`;
      if (!map.has(k)) map.set(k, { ...r, rows: [] });
      map.get(k).rows.push(r);
    });
    return Array.from(map.values());
  })();

  const groupKey = (r: any) => `${r.vendor_name}|${r.project_id}`;
  const checkedRows = dataList.filter((r) => checked.includes(r.item_id));
  const toggle = (row: any) =>
    setChecked((prev) => {
      const ids = row.rows.map((r: any) => r.item_id);
      return ids.every((i: any) => prev.includes(i)) ? prev.filter((i) => !ids.includes(i)) : [...new Set([...prev, ...ids])];
    });
  const createCombined = () => {
    const sel = { indentId: checkedRows[0].id, itemId: checkedRows[0].item_id, itemIds: checkedRows.map((r) => r.item_id) };
    onSelect ? onSelect(sel) : navigate('/pms/indents/create-po', { state: sel });
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Main Table Card */}
      <Card className="border-slate-200 shadow-sm rounded-xl">
        <CardHeader className="bg-slate-50/70 border-b border-slate-100 py-4 px-6 rounded-t-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold text-slate-800">
              {isWO ? 'Work Order Backlog Queue' : 'Purchase Order Backlog Queue'}
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              {isWO ? 'Equipment awaiting a Work Order. Pick the existing asset if the machine is already in the fleet.' : 'View-only pipeline of items awaiting official PO contract creation'}
            </CardDescription>
          </div>

          <div className="flex items-center gap-3">
            {checkedRows.length > 0 && (
              <Button size="sm" onClick={createCombined} className="h-9 px-3 text-xs">
                Create one {docType} ({checkedRows.length} items)
              </Button>
            )}
            <div className="relative w-64">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <Input
                placeholder="Search indent, project, vendor..."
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
                  <TableHead className="w-10" />
                  <TableHead className="text-xs font-bold text-slate-700">Indent No.</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Date</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Project</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Product / Item</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Qty</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">UOM</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Vendor Name</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700 text-right">Approved Rate</TableHead>
                  {isWO && <TableHead className="text-xs font-bold text-slate-700 text-right">Min Hrs/Month</TableHead>}
                  {isWO && <TableHead className="text-xs font-bold text-slate-700 text-right">Cost / Hour</TableHead>}
                  {isWO && <TableHead className="text-xs font-bold text-slate-700">Asset</TableHead>}
                  <TableHead className="text-xs font-bold text-slate-700">Payment Terms</TableHead>
                  <TableHead className="text-xs font-bold text-slate-700">Expected Delivery</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={14} className="h-36 text-center text-xs text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="w-5 h-5 animate-spin text-blue-600" />
                        Loading pending PO queue...
                      </div>
                    </TableCell>
                  </TableRow>
                ) : displayRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={14} className="h-36 text-center text-xs text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-1">
                        <AlertCircle className="w-6 h-6 text-slate-400" />
                        <span className="font-semibold text-slate-700">{isWO ? 'No pending Work Orders to create' : 'No pending POs to create'}</span>
                        <span className="text-slate-400 text-xs">
                          When indents receive management rate sanction, they will appear here ready for PO generation.
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  displayRows.map((row, idx) => {
                    const indentNo = row.indent_number || row.indentNo || `PI-${String(row.id || idx).padStart(4, '0')}`;
                    const appRate = row.approved_rate ? `₹${Number(row.approved_rate).toLocaleString('en-IN')}` : '-';

                    return (
                      <TableRow
                        key={`${row.id}-${row.rows.map((r: any) => r.item_id).join('-') || idx}`}
                        onClick={() => {
                          const sel =
                            row.rows.length > 1
                              ? { indentId: row.id, itemId: row.item_id, itemIds: row.rows.map((r: any) => r.item_id) }
                              : { indentId: row.id, itemId: row.item_id };
                          onSelect ? onSelect(sel) : navigate('/pms/indents/create-po', { state: sel });
                        }}
                        className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                      >
                        <TableCell onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label="Select item"
                            title="Tick items of the same supplier and project to order them together"
                            checked={row.rows.every((r: any) => checked.includes(r.item_id))}
                            disabled={row.vendor_name === '-' || (checkedRows.length > 0 && groupKey(checkedRows[0]) !== groupKey(row))}
                            onChange={() => toggle(row)}
                          />
                        </TableCell>
                        <TableCell className="font-semibold text-xs text-blue-700 whitespace-nowrap">
                          {indentNo}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                          {formatDate(row.indent_date || row.date || row.created_at)}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-slate-800 whitespace-nowrap">
                          {row.project_name || row.projectName || '-'}
                        </TableCell>
                        <TableCell className="text-xs font-medium text-slate-900 max-w-[240px]">
                          {row.rows.map((r: any) => (
                            <div key={r.item_id} className="truncate py-0.5" title={r.product_name}>{r.product_name || '-'}</div>
                          ))}
                        </TableCell>
                        <TableCell className="text-xs text-right font-bold text-slate-900">
                          {row.rows.map((r: any) => <div key={r.item_id} className="py-0.5">{r.quantity ?? '-'}</div>)}
                        </TableCell>
                        <TableCell className="text-xs text-slate-600">
                          {row.rows.map((r: any) => <div key={r.item_id} className="py-0.5">{r.uom || '-'}</div>)}
                        </TableCell>
                        <TableCell className="text-xs font-semibold text-slate-800">{row.vendor_name || '-'}</TableCell>
                        <TableCell className="text-xs text-right font-bold text-emerald-700 whitespace-nowrap">
                          {row.rows.map((r: any) => (
                            <div key={r.item_id} className="py-0.5">{r.approved_rate ? `₹${Number(r.approved_rate).toLocaleString('en-IN')}` : '-'}</div>
                          ))}
                        </TableCell>
                        {isWO && (
                          <TableCell className="text-xs text-right text-slate-800">{row.min_monthly_hours || '-'}</TableCell>
                        )}
                        {isWO && (
                          <TableCell className="text-xs text-right font-bold text-amber-700 whitespace-nowrap">
                            {Number(row.approved_rate) > 0 && Number(row.min_monthly_hours) > 0
                              ? `₹${(Number(row.approved_rate) / Number(row.min_monthly_hours)).toLocaleString('en-IN', { maximumFractionDigits: 2 })}/hr`
                              : '-'}
                          </TableCell>
                        )}
                        {isWO && (
                          <TableCell className="text-xs" onClick={(e) => e.stopPropagation()}>
                            <select
                              value={row.machine_id || ''}
                              onChange={(e) => changeAsset(row, e.target.value)}
                              className="h-8 w-48 rounded-md border border-slate-200 bg-white px-1.5 text-xs"
                            >
                              <option value="">New / not in assets</option>
                              {assets
                                .filter((m) => !m.linked_indent || m.id === row.machine_id)
                                .map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.name}{m.registrationNo ? ` — ${m.registrationNo}` : ''}
                                  </option>
                                ))}
                            </select>
                          </TableCell>
                        )}
                        <TableCell className="text-xs text-slate-600 whitespace-nowrap">{row.payment_terms || '-'}</TableCell>
                        <TableCell className="text-xs text-slate-600 whitespace-nowrap">
                          {formatDate(row.expected_date)}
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
    </div>
  );
}
