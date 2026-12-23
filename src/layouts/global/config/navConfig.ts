import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  Store,
  Wrench,
  ClipboardList,
  RotateCcw,
  ClipboardCheck,
  PlusCircle,
  CheckSquare,
  UserCog,
  Users,
  ShieldCheck,
  Clock,
  Camera,
  FilePlus,
  History,
  ArrowUpCircle,
  CheckCircle2,
  UserCheck,
  Truck,
  IndianRupee,
  CalendarClock,
  MapPinned,
  CreditCard,
  FileX,
  Send,
  BarChart,
  FileWarning,
  PackageCheck,
  FileSpreadsheet,
  KeyRound,
  FilePlus2,
  Building2,
  FileText,
  Wallet,
  Settings,
  Calendar,
  CalendarOff,
  Package,
  Briefcase,
  Box,
  Hammer,
  Fuel,
  Droplets,
} from 'lucide-react';

export interface NavItem {
  name: string;
  path: string;
  icon: LucideIcon;
  gateKey?: string;
  hidden?: boolean;
  /** Consecutive items with the same parent are shown under one sidebar dropdown */
  parent?: string;
}

export interface NavGroup {
  key: string;
  title: string;
  items: NavItem[];
}

export interface SystemNavConfig {
  id: string;
  name: string;
  icon: LucideIcon;
  accentClassName: string;
  dashboardPath: string;
  disabled?: boolean;
  groups: NavGroup[];
}

/**
 * Single source of truth for sidebar + system-switcher navigation.
 * Keyed by systemId so the sidebar can render any system's tree
 * (Hybrid architecture: primary system expanded, others collapsed).
 */
export const NAV_CONFIG: SystemNavConfig[] = [
  {
    id: 'global',
    name: 'Global Dashboard',
    icon: LayoutDashboard,
    accentClassName: 'indigo',
    dashboardPath: '/dashboard',
    groups: [],
  },
  {
    id: 'store',
    name: 'Store & Inventory',
    icon: Store,
    accentClassName: 'blue',
    dashboardPath: '/store/dashboard',
    groups: [
      {
        key: 'store_overview',
        title: 'Store Overview',
        items: [
          { name: 'Store Dashboard', path: '/store/dashboard', icon: LayoutDashboard },
        ],
      },
      {
        key: 'store_enquiry',
        title: 'Enquiry',
        items: [
          { name: 'Enquiry / Quotation', path: '/store/procurement/enquiry', icon: FilePlus2, gateKey: 'createEnquiry' },
        ],
      },
      {
        key: 'store_inv',
        title: 'Inventory Management',
        items: [
          { name: 'Inventory', path: '/store/inventory/stock', icon: Store, gateKey: 'inventory' },
          { name: 'Store Issue', path: '/store/inventory/issue', icon: ClipboardList, gateKey: 'storeIssue' },
          { name: 'Store Issue Return', path: '/store/inventory/issue-return', icon: RotateCcw, gateKey: 'storeIssueReturn' },
          { name: 'Store Data', path: '/store/inventory/issue-data', icon: ClipboardCheck, gateKey: 'issueData' },
        ],
      },
      {
        key: 'store_req',
        title: 'Requisitions & Indents',
        items: [
          { name: 'Create Indent', path: '/store/indents/create', icon: PlusCircle, gateKey: 'createIndent' },
          { name: 'Indent Approval', path: '/store/indents/approve', icon: CheckSquare, gateKey: 'indentApprovalView' },
          { name: 'Vendor Rate Update', path: '/store/indents/vendor-rates', icon: UserCog, gateKey: 'updateVendorView' },
          { name: 'Technical Approval', path: '/store/indents/technical-approval', icon: Users, gateKey: 'threePartyApprovalView' },
          { name: 'Management Approval', path: '/store/indents/management-approval', icon: ShieldCheck, gateKey: 'managementApprovalView' },
        ],
      },
      {
        key: 'store_proc',
        title: 'Procurement & PO',
        items: [
          { name: 'Pending PO to Make', path: '/store/procurement/pending-po', icon: Clock, gateKey: 'pendingPo' },
          { name: 'Create PO', path: '/store/procurement/create-po', icon: FilePlus, gateKey: 'createPo' },
          { name: 'PO History', path: '/store/procurement/po-history', icon: History, gateKey: 'poHistory' },
          { name: 'Lifting', path: '/store/procurement/lifting', icon: ArrowUpCircle, gateKey: 'ordersView' },
        ],
      },
      {
        key: 'store_rec',
        title: 'Store Receipts (GRN)',
        items: [
          { name: 'Store Check', path: '/store/receipts/store-in', icon: CheckCircle2, gateKey: 'storeIn' },
          { name: 'HOD Check', path: '/store/receipts/hod-check', icon: UserCheck, gateKey: 'hodStoreApproval' },
          { name: 'Transport Log Book', path: '/store/procurement/transport-log-book', icon: Truck, gateKey: 'transportLogBook', hidden: true },
          { name: 'Reject For GRN', path: '/store/receipts/grn-rejection', icon: FileX, gateKey: 'insteadOfQualityCheckInReceivedItem' },
          { name: 'Bill Not Received', path: '/store/receipts/bill-pending', icon: FileWarning, gateKey: 'billNotReceived' },
        ],
      },
      {
        key: 'store_fin',
        title: 'Finance & Payments',
        items: [
          { name: 'Make Payment', path: '/store/finance/make-payment', icon: CreditCard, gateKey: 'makePayment' },
          { name: 'Freight Payment', path: '/store/finance/freight-payment', icon: Truck, gateKey: 'fullkiting' },
          { name: 'Send Debit Note', path: '/store/finance/debit-note', icon: Send, gateKey: 'sendDebitNote' },
        ],
      },
      {
        key: 'store_audit',
        title: 'Auditing & Tally',
        items: [
          { name: 'Audit Data', path: '/store/auditing/audit-data', icon: BarChart, gateKey: 'auditData' },
          { name: 'Take Entry By Tally', path: '/store/auditing/tally-entry', icon: ClipboardList, gateKey: 'takeEntryByTelly' },
          { name: 'DB For PC', path: '/store/auditing/pc-report', icon: PackageCheck, gateKey: 'dbForPc' },
        ],
      },
    ],
  },
  {
    id: 'checklist',
    name: 'Checklist & Delegation',
    icon: CheckSquare,
    accentClassName: 'purple',
    dashboardPath: '/checklist/dashboard',
    groups: [
      {
        key: 'checklist_ops',
        title: 'Task Operations',
        items: [
          { name: 'Dashboard', path: '/checklist/dashboard', icon: LayoutDashboard, gateKey: 'checklistDash' },
          { name: 'Quick Task', path: '/checklist/quick-task', icon: PlusCircle, gateKey: 'checklistQuickTask' },
          { name: 'Assign Task', path: '/checklist/assign', icon: ClipboardList, gateKey: 'checklistAssign' },
          { name: 'Checklist Submission', path: '/checklist/submit/checklist', icon: CheckSquare, gateKey: 'checklistSubmitChecklist' },
          { name: 'Delegation Submission', path: '/checklist/submit/delegation', icon: ClipboardCheck, gateKey: 'checklistSubmitDelegation' },
          { name: 'Admin Approval', path: '/checklist/approval', icon: ShieldCheck, gateKey: 'checklistApproval' },
        ],
      },
    ],
  },
  {
    id: 'master_settings',
    name: 'Master Settings',
    icon: Settings,
    accentClassName: 'indigo',
    dashboardPath: '/store/admin/master-registry',
    groups: [
      {
        key: 'global_master_registry',
        title: 'Master Management',
        items: [
          { name: 'Master Registry', path: '/store/admin/master-registry', icon: FileSpreadsheet, gateKey: 'masterRegistry' },
        ],
      },
      {
        key: 'global_user_management',
        title: 'User Management',
        items: [
          { name: 'Manage Users', path: '/store/admin/manage-users', icon: Users, gateKey: 'manageUsers' },
        ],
      },
      {
        key: 'global_calendar',
        title: 'Calendar & Holidays',
        items: [
          { name: 'Working Calendar', path: '/store/admin/working-calendar', icon: Clock, gateKey: 'workingCalendar' },
          { name: 'Holidays', path: '/store/admin/holidays', icon: CalendarOff, gateKey: 'holidays' },
        ],
      },
    ],
  },
  {
    id: 'query',
    name: 'Query System',
    icon: FileWarning,
    accentClassName: 'purple',
    dashboardPath: '/query/raise',
    groups: [
      {
        key: 'query_main',
        title: 'Queries',
        items: [
          { name: 'Raise Query', path: '/query/raise', icon: PlusCircle },
          { name: 'Query Tracker', path: '/query/tracker', icon: ClipboardList },
        ],
      },
    ],
  },
/*
  {
    id: 'maintenance',
    name: 'Maintenance',
    icon: Wrench,
    accentClassName: 'orange',
    dashboardPath: '/maintenance/dashboard',
    groups: [
      {
        key: 'maint_ops',
        title: 'Maintenance Operations',
        items: [
          { name: 'Maintenance Overview', path: '/maintenance/dashboard', icon: Wrench },
          { name: 'Machine Registry', path: '/maintenance/machines', icon: Building2 },
        ],
      },
    ],
  },
*/
  {
    id: 'document',
    name: 'Document & Subscription',
    icon: FileText,
    accentClassName: 'emerald',
    dashboardPath: '/document/dashboard',
    groups: [
      {
        key: 'document_overview',
        title: 'Document Overview',
        items: [
          { name: 'Dashboard', path: '/document/dashboard', icon: LayoutDashboard, gateKey: 'docDash' },
          { name: 'Resource Manager', path: '/document/resources', icon: Users, gateKey: 'docResourceManager' },
        ],
      },
      {
        key: 'document_vault',
        title: 'Document Vault',
        items: [
          { name: 'All Documents', path: '/document/all', icon: FileText, gateKey: 'docAllDocuments' },
          { name: 'Document Renewal', path: '/document/renewal', icon: RotateCcw, gateKey: 'docRenewal' },
          { name: 'Shared Documents', path: '/document/shared', icon: Send, gateKey: 'docShared' },
        ],
      },
      {
        key: 'document_subscriptions',
        title: 'Subscriptions',
        items: [
          { name: 'All Subscriptions', path: '/document/subscription/all', icon: CreditCard, gateKey: 'docAllSubscriptions' },
          { name: 'Subscription Approval', path: '/document/subscription/approval', icon: ShieldCheck, gateKey: 'docSubApproval' },
          { name: 'Subscription Payment', path: '/document/subscription/payment', icon: CreditCard, gateKey: 'docSubPayment' },
          { name: 'Subscription Renewal', path: '/document/subscription/renewal', icon: RotateCcw, gateKey: 'docSubRenewal' },
        ],
      },
      {
        key: 'document_loans',
        title: 'Loans & NOC',
        items: [
          { name: 'All Loans', path: '/document/loan/all', icon: Building2, gateKey: 'docAllLoans' },
          { name: 'Foreclosure Request', path: '/document/loan/foreclosure', icon: Clock, gateKey: 'docLoanForeclosure' },
          { name: 'Collect NOC', path: '/document/loan/noc', icon: CheckCircle2, gateKey: 'docLoanNoc' },
        ],
      },
    ],
  },
  {
    id: 'petty_cash',
    name: 'Petty Cash',
    icon: Wallet,
    accentClassName: 'amber',
    dashboardPath: '/petty-cash/dashboard',
    groups: [
      {
        key: 'petty_cash_ops',
        title: 'Cash Operations',
        items: [
          { name: 'Dashboard', path: '/petty-cash/dashboard', icon: LayoutDashboard, gateKey: 'pettyCashDash' },
          { name: 'Cash Entries (Add Case)', path: '/petty-cash/entries', icon: PlusCircle, gateKey: 'pettyCashEntries' },
          { name: 'Ledger', path: '/petty-cash/ledger', icon: ClipboardList, gateKey: 'pettyCashLedger' },
          { name: 'Spend Reports', path: '/petty-cash/reports', icon: BarChart, gateKey: 'pettyCashReports' },
          { name: 'Settings', path: '/petty-cash/settings', icon: Settings, gateKey: 'pettyCashSettings' },
        ],
      },
    ],
  },
  {
    id: 'hr',
    name: 'HR & Facilities',
    icon: Users,
    accentClassName: 'teal',
    dashboardPath: '/hr/dashboard',
    groups: [
      {
        key: 'hr_head_office',
        title: 'Head Office',
        items: [
          { name: 'Head Office', path: '/hr/head-office', icon: Building2, gateKey: 'headOffice' },
        ],
      },
      {
        key: 'hr_overview',
        title: 'Overview',
        items: [
          { name: 'HR Dashboard', path: '/hr/dashboard', icon: LayoutDashboard, gateKey: 'hrDash' },
        ],
      },
      {
        key: 'hr_recruitment',
        title: 'Recruitment & Hiring',
        items: [
          { name: 'Job Requisitions', path: '/hr/indent', icon: FilePlus, gateKey: 'hrIndent' },
          { name: 'Candidate Pipeline', path: '/hr/find-enquiry', icon: Users, gateKey: 'hrCandidate' },
          { name: 'Social Postings', path: '/hr/social-site', icon: Send, gateKey: 'hrSocialSite' },
        ],
      },
      {
        key: 'hr_employees',
        title: 'Employees & Operations',
        items: [
          { name: 'Employee Directory', path: '/hr/employee', icon: UserCheck, gateKey: 'hrEmployee' },
          { name: 'Manpower Deployment', path: '/hr/deployment', icon: Briefcase, gateKey: 'hrDeployment' },
          { name: 'After-Joining Work', path: '/hr/after-joining', icon: CheckCircle2, gateKey: 'hrAfterJoining' },
          { name: 'After-Leaving Work', path: '/hr/after-leaving', icon: RotateCcw, gateKey: 'hrAfterLeaving' },
          { name: 'Gate Pass', path: '/hr/gate-pass', icon: KeyRound, gateKey: 'hrGatePass' },
        ],
      },
      {
        key: 'hr_attendance',
        title: 'Attendance & Leaves',
        items: [
          { name: 'Mark Attendance', path: '/hr/mark-attendance', icon: Camera, gateKey: 'hrMarkAttendance' },
          { name: 'Daily Attendance', path: '/hr/attendance', icon: Clock, gateKey: 'hrAttendance' },
          { name: 'Apply Leave', path: '/hr/apply-leave', icon: CalendarOff, gateKey: 'hrApplyLeave' },
          { name: 'Leave Approval', path: '/hr/leave', icon: CalendarOff, gateKey: 'hrLeave' },
          { name: 'Company Calendar', path: '/hr/calendar', icon: ClipboardCheck, gateKey: 'hrCalendar' },
        ],
      },
      {
        key: 'hr_finance',
        title: 'Payroll & Advances',
        items: [
          { name: 'Salary Management', path: '/hr/salary-management', icon: Wallet, gateKey: 'hrSalary' },
          { name: 'Advance Approval', path: '/hr/advance', icon: CreditCard, gateKey: 'hrAdvance' },
          // { name: 'MIS Reports', path: '/hr/reports', icon: BarChart, gateKey: 'hrReports' },
        ],
      },
      {
        key: 'hr_letters',
        title: 'Documentation',
        items: [
          { name: 'Letter Formatter', path: '/hr/letter-formatter', icon: FileText, gateKey: 'hrLetter' },
        ],
      },
    ],
  },
  {
    id: 'asset',
    name: 'Asset Management',
    icon: Box,
    accentClassName: 'blue',
    dashboardPath: '/asset/dashboard',
    groups: [
      {
        key: 'asset_overview',
        title: 'Overview',
        items: [
          { name: 'Dashboard', path: '/asset/dashboard', icon: LayoutDashboard, gateKey: 'assetDash' },
          { name: 'All Assets', path: '/asset/assets', icon: Package, gateKey: 'assetAll' },
          { name: 'Onboarding', path: '/asset/onboarding', icon: PackageCheck, gateKey: 'assetOnboarding' },
          { name: 'Equipment Master', path: '/asset/equipment', icon: Truck, gateKey: 'assetEquipment' },
          { name: 'Equipment Cost', path: '/asset/costs', icon: IndianRupee, gateKey: 'assetCost' },
          { name: 'Work Logs', path: '/asset/work-logs', icon: Fuel, gateKey: 'assetWorkLogs' },
          { name: 'Diesel Logs', path: '/asset/diesel-ledger', icon: Droplets, gateKey: 'assetDieselLedger' },
          { name: 'Documents', path: '/asset/documents', icon: FileText, gateKey: 'assetDocuments' },
        ],
      },
    ],
  },
  {
    id: 'maintenance',
    name: 'Maintenance & Repair',
    icon: Wrench,
    accentClassName: 'emerald',
    dashboardPath: '/maintenance/dashboard',
    groups: [
      {
        key: 'maint_overview',
        title: 'Overview',
        items: [
          { name: 'Dashboard', path: '/maintenance/dashboard', icon: LayoutDashboard, gateKey: 'maintDash' },
          { name: 'All Machine', path: '/maintenance/machines', icon: Settings, gateKey: 'maintMachines' },
          { name: 'Add Equipment', path: '/maintenance/machines/new', icon: PlusCircle, gateKey: 'maintAddMachine' },
          { name: 'Assignment', path: '/maintenance/assignments', icon: MapPinned, gateKey: 'maintAssignments' },
          { name: 'Work Orders', path: '/maintenance/work-orders', icon: ClipboardCheck, gateKey: 'maintWorkOrders' },
          { name: 'Approvals', path: '/maintenance/approvals', icon: ShieldCheck, gateKey: 'maintPending' },
          { name: 'Maintenance Records', path: '/maintenance/records', icon: CalendarClock, gateKey: 'maintRecords' },
          { name: 'Reports', path: '/maintenance/reports', icon: BarChart, gateKey: 'maintReports' },
        ],
      },
    ],
  },
  {
    id: 'pms',
    name: 'Project Management (PMS)',
    icon: Building2,
    accentClassName: 'emerald',
    dashboardPath: '/pms/projects',
    groups: [
      {
        key: 'pms_all',
        title: '',
        items: [
          { name: 'All Projects', path: '/pms/projects', icon: Building2 },
          { name: 'Dashboard', path: '/pms/budget/dashboard', icon: LayoutDashboard, gateKey: 'pmsBilling', parent: 'Budget' },
          { name: 'Budget Issue', path: '/pms/budget/issue', icon: PlusCircle, gateKey: 'pmsBilling', parent: 'Budget' },
          { name: 'Budget Tracking', path: '/pms/budget/tracking', icon: BarChart, gateKey: 'pmsBilling', parent: 'Budget' },
          { name: 'Create Indent', path: '/pms/indents/create', icon: PlusCircle, gateKey: 'pmsCreateIndent', parent: 'Contracts' },
          { name: 'Indent Approval', path: '/pms/indents/approve', icon: CheckSquare, gateKey: 'pmsIndentApproval', parent: 'Contracts' },
          { name: 'Vendor Rate Update', path: '/pms/indents/vendor-rates', icon: UserCog, gateKey: 'pmsVendorRate', parent: 'Contracts' },
          { name: 'Technical & Mgmt Approval', path: '/pms/indents/approval', icon: ShieldCheck, gateKey: 'pmsRateApproval', parent: 'Contracts' },
          { name: 'PO', path: '/pms/indents/purchase-orders', icon: FilePlus, gateKey: 'pmsPo', parent: 'Contracts' },
          { name: 'Final Approval', path: '/pms/final-approval', icon: ShieldCheck, gateKey: 'pmsFinalApproval' },
          { name: 'Drawing & Design Upload', path: '/pms/drawings', icon: FileSpreadsheet, gateKey: 'pmsDrawings' },
          { name: 'Execution & Actual Report', path: '/pms/execution', icon: FileSpreadsheet, gateKey: 'pmsExecution' },
          { name: 'Department Billing', path: '/pms/billing/department', icon: CreditCard, gateKey: 'pmsBilling' },
          { name: 'Sub Contractor Billings', path: '/pms/billing/subcontractor', icon: History, gateKey: 'pmsSubBilling' },
          { name: 'Equipment Billing', path: '/pms/billing/equipment', icon: CreditCard, gateKey: 'pmsBilling' },
          { name: 'Documentation', path: '/pms/documentation', icon: FileText, gateKey: 'pmsDocuments' },
          { name: 'Share Logs', path: '/pms/share-logs', icon: Send, gateKey: 'pmsShareLogs' },
        ],
      },
    ],
  },
];

/**
 * Returns NAV_CONFIG dynamically ordered so all active operational systems come first,
 * followed by Master Settings placed below all active systems, followed by Coming Soon systems.
 */
export const getOrderedNavConfig = (config: SystemNavConfig[] = NAV_CONFIG): SystemNavConfig[] => {
  const globalSystem = config.filter((s) => s.id === 'global');
  const activeSystems = config.filter((s) => !s.disabled && s.id !== 'master_settings' && s.id !== 'query' && s.id !== 'global');
  const masterSettings = config.filter((s) => s.id === 'master_settings');
  const querySystem = config.filter((s) => s.id === 'query');
  const disabledSystems = config.filter((s) => s.disabled);

  return [...globalSystem, ...activeSystems, ...masterSettings, ...querySystem, ...disabledSystems];
};

export const getSystemConfig = (systemId: string): SystemNavConfig | undefined =>
  NAV_CONFIG.find((sys) => sys.id === systemId);

/**
 * Resolves the system ID from a URL pathname
 */
export const getSystemIdFromPath = (pathname: string): string => {
  if (pathname === '/dashboard' || pathname === '/' || pathname === '/license') return 'global';

  if (
    pathname.startsWith('/store/admin/manage-users') ||
    pathname.startsWith('/store/admin/working-calendar') ||
    pathname.startsWith('/store/admin/holidays') ||
    pathname.startsWith('/store/admin/master-registry') ||
    pathname.startsWith('/master')
  ) {
    return 'master_settings';
  }

  if (pathname.startsWith('/store')) return 'store';
  if (pathname.startsWith('/checklist')) return 'checklist';
  if (pathname.startsWith('/document') || pathname.startsWith('/loan')) return 'document';
  if (pathname.startsWith('/petty-cash')) return 'petty_cash';
  if (pathname.startsWith('/hr')) return 'hr';
  if (pathname.startsWith('/asset')) return 'asset';
  if (pathname.startsWith('/maintenance') || pathname.startsWith('/maintenancepro') || pathname.startsWith('/repair')) return 'maintenance';
  if (pathname.startsWith('/pms')) return 'pms';
  if (pathname.startsWith('/query')) return 'query';

  for (const system of NAV_CONFIG) {
    if (system.id === 'global') continue;
    for (const group of system.groups) {
      for (const item of group.items) {
        if (item.path === pathname || pathname.startsWith(item.path)) {
          return system.id;
        }
      }
    }
  }

  return 'global';
};
