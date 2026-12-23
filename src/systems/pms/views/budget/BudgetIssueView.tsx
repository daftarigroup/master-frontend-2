import React, { useState } from 'react';
import { Wallet, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import PermissionGuard from '@/components/element/PermissionGuard';
import { useBudget, formatINR } from '../../context/BudgetContext';

export const BudgetIssueView: React.FC = () => {
  const { projectBudget, remainingBudget, expenses, updateInitialBudget } = useBudget();

  const [newBudgetInput, setNewBudgetInput] = useState<string>(String(projectBudget.initialBudget));
  const [budgetSaved, setBudgetSaved] = useState(false);

  const issuedItems = expenses.filter((e) => e.source === 'budget_issue');

  const handleSaveInitialBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(newBudgetInput);
    if (Number.isNaN(parsed) || parsed < 0) return;
    updateInitialBudget(parsed);
    setBudgetSaved(true);
    setTimeout(() => setBudgetSaved(false), 2500);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight">Budget Issue</h1>
            <Badge variant="outline" className="border-emerald-500/40 text-emerald-700 dark:text-emerald-300">
              Demo Mode
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Set or revise the Initial Allotted Budget for <span className="font-semibold text-foreground">{projectBudget.projectName} ({projectBudget.projectNo})</span>
          </p>
        </div>
        <div className="text-xs bg-muted/60 px-3 py-1.5 rounded-md border">
          Remaining Balance:{' '}
          <span className="font-bold text-emerald-600 dark:text-emerald-400">{formatINR(remainingBudget)}</span>
        </div>
      </div>

      <PermissionGuard
        page="pmsBilling"
        requiredMode="EDIT"
        fallback={
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="pt-6 flex items-center gap-3 text-sm text-amber-700 dark:text-amber-300">
              <ShieldAlert className="size-5 shrink-0" />
              <div>
                <p className="font-semibold">View-Only Access (RBAC)</p>
                <p className="text-xs opacity-90">
                  Your role has VIEW permission for Billing/Budget. Contact an Administrator with EDIT access to modify the initial budget or issue new expenses.
                </p>
              </div>
            </CardContent>
          </Card>
        }
      >
        <div className="max-w-xl">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Wallet className="size-4 text-emerald-600" />
                Initial Project Budget ({projectBudget.projectName})
              </CardTitle>
              <CardDescription className="text-xs">
                Set or revise the total allotted budget from which all bills are deducted
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveInitialBudget} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="initialBudget" className="text-xs">
                    Allotted Budget (INR)
                  </Label>
                  <Input
                    id="initialBudget"
                    type="number"
                    min={0}
                    step="0.01"
                    value={newBudgetInput}
                    onChange={(e) => setNewBudgetInput(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-3">
                  <Button type="submit" size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white">
                    Update Initial Budget
                  </Button>
                  {budgetSaved && (
                    <span className="text-xs text-emerald-600 flex items-center gap-1 font-medium">
                      <CheckCircle2 className="size-3.5" /> Updated
                    </span>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      </PermissionGuard>
    </div>
  );
};

export default BudgetIssueView;
