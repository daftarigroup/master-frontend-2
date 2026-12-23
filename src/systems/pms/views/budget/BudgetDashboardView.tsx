import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Wallet,
  TrendingDown,
  PiggyBank,
  Percent,
  Wrench,
  Users,
  FileText,
  PlusCircle,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import PermissionGuard from '@/components/element/PermissionGuard';
import { useBudget, formatINR, type BudgetExpenseSource } from '../../context/BudgetContext';

const SOURCE_META: Record<
  BudgetExpenseSource,
  { label: string; icon: React.ComponentType<{ className?: string }>; badgeClass: string }
> = {
  equipment_billing: {
    label: 'Equipment Billing',
    icon: Wrench,
    badgeClass: 'bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-300',
  },
  subcontractor_billing: {
    label: 'Sub-Contractor Billing',
    icon: Users,
    badgeClass: 'bg-blue-500/10 text-blue-700 border-blue-500/30 dark:text-blue-300',
  },
  documentation_billing: {
    label: 'Documentation Billing',
    icon: FileText,
    badgeClass: 'bg-purple-500/10 text-purple-700 border-purple-500/30 dark:text-purple-300',
  },
  budget_issue: {
    label: 'Budget Issue',
    icon: PlusCircle,
    badgeClass: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/30 dark:text-emerald-300',
  },
};

export const BudgetDashboardView: React.FC = () => {
  const navigate = useNavigate();
  const {
    projectBudget,
    expenses,
    totalExpenses,
    remainingBudget,
    utilizationPct,
    sourceTotals,
    resetDemoData,
  } = useBudget();

  const recentExpenses = expenses.slice(0, 5);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight">Budget Dashboard</h1>
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
              Demo Mode
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Project: <span className="font-semibold text-foreground">{projectBudget.projectName}</span> ({projectBudget.projectNo}) — Auto-deducting Equipment, Sub-Contractor &amp; Documentation Billing
          </p>
        </div>

        <div className="flex items-center gap-2">
          <PermissionGuard page="pmsBilling" requiredMode="EDIT">
            <Button variant="outline" size="sm" className="h-8 text-xs gap-1.5" onClick={resetDemoData}>
              <RotateCcw className="size-3.5" />
              Reset Demo
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => navigate('/pms/budget/issue')}
            >
              <PlusCircle className="size-3.5" />
              Issue Budget / Expense
            </Button>
          </PermissionGuard>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Initial Allotted Budget</CardTitle>
            <Wallet className="size-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatINR(projectBudget.initialBudget)}</div>
            <p className="text-[11px] text-muted-foreground mt-1">{projectBudget.projectName}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Total Deducted (Expenses)</CardTitle>
            <TrendingDown className="size-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">
              {formatINR(totalExpenses)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              Across {expenses.length} auto-calculated &amp; issued entries
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Remaining Balance</CardTitle>
            <PiggyBank className="size-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${
                remainingBudget < 0 ? 'text-rose-600' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {formatINR(remainingBudget)}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">Available for upcoming bills</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">Budget Utilization</CardTitle>
            <Percent className="size-4 text-amber-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{utilizationPct.toFixed(1)}%</div>
            <Progress value={utilizationPct} className="h-1.5 mt-2" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-semibold">Auto-Calculated Deductions by Source</CardTitle>
            <CardDescription className="text-xs">
              Live totals pulled from Equipment, Sub-Contractor &amp; Documentation Billing
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {(Object.keys(SOURCE_META) as BudgetExpenseSource[]).map((sourceKey) => {
              const meta = SOURCE_META[sourceKey];
              const Icon = meta.icon;
              const amount = sourceTotals[sourceKey] || 0;
              const pct = totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0;

              return (
                <div key={sourceKey} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 font-medium">
                      <Icon className="size-3.5 text-muted-foreground" />
                      <span>{meta.label}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{formatINR(amount)}</span>
                      <span className="text-muted-foreground w-10 text-right">{pct.toFixed(0)}%</span>
                    </div>
                  </div>
                  <Progress value={pct} className="h-1.5" />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">Recent Budget Deductions</CardTitle>
              <CardDescription className="text-xs">Latest bills deducted from {projectBudget.projectName}</CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs h-7 gap-1"
              onClick={() => navigate('/pms/budget/tracking')}
            >
              View All <ArrowRight className="size-3" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentExpenses.map((item) => {
              const meta = SOURCE_META[item.source];
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between border-b last:border-0 pb-2.5 last:pb-0 gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold truncate">{item.billNo}</span>
                      <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${meta.badgeClass}`}>
                        {meta.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-foreground truncate mt-0.5">{item.title}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {item.month} • {item.subtitle}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                      - {formatINR(item.amount)}
                    </div>
                    <span className="text-[10px] text-muted-foreground">{item.status}</span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default BudgetDashboardView;
