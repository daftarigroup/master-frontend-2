import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBudget, formatINR, type BudgetExpenseSource } from '../../context/BudgetContext';

const SOURCE_LABELS: Record<BudgetExpenseSource, string> = {
  equipment_billing: 'Equipment Billing',
  subcontractor_billing: 'Sub-Contractor Billing',
  documentation_billing: 'Documentation Billing',
  budget_issue: 'Budget Issue',
};

export const BudgetTrackingView: React.FC = () => {
  const { projectBudget, expenses, totalExpenses, remainingBudget } = useBudget();
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((item) => {
      if (sourceFilter !== 'all' && item.source !== sourceFilter) return false;
      if (!q) return true;
      return (
        item.billNo.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.month.toLowerCase().includes(q) ||
        (item.workOrder && item.workOrder.toLowerCase().includes(q))
      );
    });
  }, [expenses, search, sourceFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight">Budget Tracking</h1>
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
              Demo Mode
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Line-by-line expense ledger for <span className="font-semibold text-foreground">{projectBudget.projectName} ({projectBudget.projectNo})</span>
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="bg-muted/60 px-3 py-1.5 rounded-md border">
            Deducted: <span className="font-bold text-rose-600">{formatINR(totalExpenses)}</span>
          </div>
          <div className="bg-muted/60 px-3 py-1.5 rounded-md border">
            Remaining: <span className="font-bold text-emerald-600">{formatINR(remainingBudget)}</span>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Expense Ledger ({filtered.length})</CardTitle>
          <CardDescription className="text-xs">
            Auto-calculated from Equipment Billing, Sub-Contractor Billing, Documentation Billing &amp; Budget Issues
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="size-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-8 h-9 text-xs"
                placeholder="Search by Bill No, Equipment, Contractor, Work Order, Month..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger className="w-full sm:w-[220px] h-9 text-xs">
                <SelectValue placeholder="Filter by Source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sources</SelectItem>
                <SelectItem value="equipment_billing">Equipment Billing</SelectItem>
                <SelectItem value="subcontractor_billing">Sub-Contractor Billing</SelectItem>
                <SelectItem value="documentation_billing">Documentation Billing</SelectItem>
                <SelectItem value="budget_issue">Budget Issue</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto border rounded-md">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 text-muted-foreground border-b">
                <tr>
                  <th className="text-left font-medium px-3 py-2.5">Bill No</th>
                  <th className="text-left font-medium px-3 py-2.5">Month</th>
                  <th className="text-left font-medium px-3 py-2.5">Source</th>
                  <th className="text-left font-medium px-3 py-2.5">Equipment / Party &amp; Details</th>
                  <th className="text-left font-medium px-3 py-2.5">Project</th>
                  <th className="text-right font-medium px-3 py-2.5">Deducted</th>
                  <th className="text-left font-medium px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/30">
                    <td className="px-3 py-2.5 font-semibold whitespace-nowrap">{item.billNo}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{item.month}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <Badge variant="outline" className="text-[10px]">
                        {SOURCE_LABELS[item.source]}
                      </Badge>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-foreground">{item.title}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {item.workOrder ? `${item.workOrder} • ` : ''}
                        {item.subtitle}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{item.projectName}</td>
                    <td className="px-3 py-2.5 text-right font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                      - {formatINR(item.amount)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <Badge variant="secondary" className="text-[10px]">
                        {item.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-muted-foreground">
                      No matching budget expenses found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default BudgetTrackingView;
