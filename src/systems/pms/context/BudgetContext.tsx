import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type BudgetExpenseSource =
  | 'equipment_billing'
  | 'subcontractor_billing'
  | 'documentation_billing'
  | 'budget_issue';

export type BudgetCategory =
  | 'Equipment'
  | 'Sub-Contractor'
  | 'Documentation'
  | 'Material'
  | 'Miscellaneous';

export type BudgetExpenseStatus = 'Generated' | 'Approved' | 'Paid' | 'Pending';

export interface BudgetExpenseItem {
  id: string;
  projectNo: string;
  projectName: string;
  billNo: string;
  month: string;
  date: string;
  source: BudgetExpenseSource;
  category: BudgetCategory;
  title: string;
  subtitle: string;
  workOrder?: string;
  billableHours?: number;
  ratePerHr?: number;
  amount: number;
  status: BudgetExpenseStatus;
  issuedBy?: string;
}

export interface ProjectBudgetConfig {
  projectNo: string;
  projectName: string;
  initialBudget: number;
  categoryAllotments: Record<BudgetCategory, number>;
}

interface BudgetContextValue {
  projectBudget: ProjectBudgetConfig;
  expenses: BudgetExpenseItem[];
  totalExpenses: number;
  remainingBudget: number;
  utilizationPct: number;
  categoryTotals: Record<BudgetCategory, number>;
  sourceTotals: Record<BudgetExpenseSource, number>;
  updateInitialBudget: (newAmount: number) => void;
  addBudgetIssue: (issue: {
    category: BudgetCategory;
    title: string;
    subtitle: string;
    amount: number;
    month: string;
    issuedBy: string;
  }) => void;
  resetDemoData: () => void;
}

const STORAGE_KEY = 'pms_budget_demo_v1';

const DEFAULT_PROJECT_BUDGET: ProjectBudgetConfig = {
  projectNo: 'PRJ-862386',
  projectName: 'SUREWADA PDN',
  initialBudget: 5000000,
  categoryAllotments: {
    Equipment: 1500000,
    'Sub-Contractor': 2000000,
    Documentation: 500000,
    Material: 700000,
    Miscellaneous: 300000,
  },
};

const DEFAULT_EXPENSES: BudgetExpenseItem[] = [
  {
    id: 'eqb-26-27-001',
    projectNo: 'PRJ-862386',
    projectName: 'SUREWADA PDN',
    billNo: 'EQB/26-27/001',
    month: 'May 2026',
    date: '2026-05-31',
    source: 'equipment_billing',
    category: 'Equipment',
    title: 'JCB EXCAVATOR 205 (NO)',
    subtitle: '240 billable hrs @ ₹708.33/hr (Min 240 / Actual 0)',
    workOrder: 'WO/26-27/01',
    billableHours: 240,
    ratePerHr: 708.33,
    amount: 200599.06,
    status: 'Generated',
  },
  {
    id: 'scb-26-27-001',
    projectNo: 'PRJ-862386',
    projectName: 'SUREWADA PDN',
    billNo: 'SCB/26-27/001',
    month: 'May 2026',
    date: '2026-05-28',
    source: 'subcontractor_billing',
    category: 'Sub-Contractor',
    title: 'Shri Ganesh Earthworks',
    subtitle: 'RA Bill #01 — Canal Excavation & Embankment',
    workOrder: 'WO/26-27/04',
    amount: 485000.0,
    status: 'Approved',
  },
  {
    id: 'scb-26-27-002',
    projectNo: 'PRJ-862386',
    projectName: 'SUREWADA PDN',
    billNo: 'SCB/26-27/002',
    month: 'May 2026',
    date: '2026-05-30',
    source: 'subcontractor_billing',
    category: 'Sub-Contractor',
    title: 'Narmada Infra Contractors',
    subtitle: 'RA Bill #02 — Pipe Laying & Jointing',
    workOrder: 'WO/26-27/07',
    amount: 312500.0,
    status: 'Paid',
  },
  {
    id: 'doc-26-27-001',
    projectNo: 'PRJ-862386',
    projectName: 'SUREWADA PDN',
    billNo: 'DOC/26-27/001',
    month: 'May 2026',
    date: '2026-05-15',
    source: 'documentation_billing',
    category: 'Documentation',
    title: 'GeoTech Survey & Soil Testing',
    subtitle: 'DPR & Hydrological Survey Documentation',
    amount: 78500.0,
    status: 'Paid',
  },
  {
    id: 'doc-26-27-002',
    projectNo: 'PRJ-862386',
    projectName: 'SUREWADA PDN',
    billNo: 'DOC/26-27/002',
    month: 'May 2026',
    date: '2026-05-24',
    source: 'documentation_billing',
    category: 'Documentation',
    title: 'Environmental & Statutory Clearances',
    subtitle: 'Consultancy & Filing Charges',
    amount: 45000.0,
    status: 'Approved',
  },
];

const BudgetContext = createContext<BudgetContextValue | null>(null);

export const formatINR = (value: number): string =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);

export const BudgetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [projectBudget, setProjectBudget] = useState<ProjectBudgetConfig>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.projectBudget) return parsed.projectBudget;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PROJECT_BUDGET;
  });

  const [expenses, setExpenses] = useState<BudgetExpenseItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.expenses)) return parsed.expenses;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_EXPENSES;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ projectBudget, expenses }));
    } catch {
      // ignore storage errors
    }
  }, [projectBudget, expenses]);

  const totalExpenses = useMemo(
    () => expenses.reduce((sum, item) => sum + item.amount, 0),
    [expenses]
  );

  const remainingBudget = useMemo(
    () => projectBudget.initialBudget - totalExpenses,
    [projectBudget.initialBudget, totalExpenses]
  );

  const utilizationPct = useMemo(() => {
    if (projectBudget.initialBudget <= 0) return 0;
    return Math.min(100, (totalExpenses / projectBudget.initialBudget) * 100);
  }, [projectBudget.initialBudget, totalExpenses]);

  const categoryTotals = useMemo(() => {
    const totals: Record<BudgetCategory, number> = {
      Equipment: 0,
      'Sub-Contractor': 0,
      Documentation: 0,
      Material: 0,
      Miscellaneous: 0,
    };
    for (const item of expenses) {
      totals[item.category] = (totals[item.category] || 0) + item.amount;
    }
    return totals;
  }, [expenses]);

  const sourceTotals = useMemo(() => {
    const totals: Record<BudgetExpenseSource, number> = {
      equipment_billing: 0,
      subcontractor_billing: 0,
      documentation_billing: 0,
      budget_issue: 0,
    };
    for (const item of expenses) {
      totals[item.source] = (totals[item.source] || 0) + item.amount;
    }
    return totals;
  }, [expenses]);

  const updateInitialBudget = (newAmount: number) => {
    if (Number.isNaN(newAmount) || newAmount < 0) return;
    setProjectBudget((prev) => ({ ...prev, initialBudget: newAmount }));
  };

  const addBudgetIssue: BudgetContextValue['addBudgetIssue'] = (issue) => {
    const nextNum = expenses.filter((e) => e.source === 'budget_issue').length + 1;
    const newItem: BudgetExpenseItem = {
      id: `iss-${Date.now()}`,
      projectNo: projectBudget.projectNo,
      projectName: projectBudget.projectName,
      billNo: `ISS/26-27/${String(nextNum).padStart(3, '0')}`,
      month: issue.month,
      date: new Date().toISOString().slice(0, 10),
      source: 'budget_issue',
      category: issue.category,
      title: issue.title,
      subtitle: issue.subtitle,
      amount: issue.amount,
      status: 'Approved',
      issuedBy: issue.issuedBy,
    };
    setExpenses((prev) => [newItem, ...prev]);
  };

  const resetDemoData = () => {
    setProjectBudget(DEFAULT_PROJECT_BUDGET);
    setExpenses(DEFAULT_EXPENSES);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return (
    <BudgetContext.Provider
      value={{
        projectBudget,
        expenses,
        totalExpenses,
        remainingBudget,
        utilizationPct,
        categoryTotals,
        sourceTotals,
        updateInitialBudget,
        addBudgetIssue,
        resetDemoData,
      }}
    >
      {children}
    </BudgetContext.Provider>
  );
};

export const useBudget = (): BudgetContextValue => {
  const ctx = useContext(BudgetContext);
  if (!ctx) {
    throw new Error('useBudget must be used within a BudgetProvider');
  }
  return ctx;
};
