// @ts-nocheck
import ViewOnlyGuard from '@/app/guards/ViewOnlyGuard';
import React, { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Building2, ChevronRight, FolderTree, ArrowLeft } from 'lucide-react';
import { PMSProvider, usePMS } from '../context/PMSContext';
import { BudgetProvider } from '../context/BudgetContext';
import { migrateLocalStorageToPMS } from '../utils/localStorageMigrator';
import '../utils/legacyData';
import { loadAll, hasLoaded, lastLoadedAt } from '../utils/pmsLoader';
import LegacyRecoveryBanner from '../components/LegacyRecoveryBanner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { hasPageAccess } from '@/lib/permissions';

// Page permission needed for each PMS URL (the same keys the sidebar and Manage Users use)
// A page may open for more than one tick. The projects list itself is the PMS landing page and stays open.
const PAGE_RULES: [RegExp, string | string[]][] = [
  [/^\/pms\/projects\/(new|edit)/, 'pmsProjects'],
  [/^\/pms\/(abstract|project-abstract|ra-planning|planned-vs-executed|ra2-planning-abstract|final-comparative|process-flow|material-requirement|schedule-report|product-imf)/, 'pmsExecution'],
  [/^\/pms\/(billing\/rm-bill|rm-bill)/, ['pmsBilling', 'pmsSubBilling']],
  [/^\/pms\/(indents\/create$)/, 'pmsCreateIndent'],
  [/^\/pms\/(indents\/approve)/, 'pmsIndentApproval'],
  [/^\/pms\/(indents\/vendor-rates)/, 'pmsVendorRate'],
  [/^\/pms\/(indents\/approval|indents\/technical-approval|indents\/management-approval)/, 'pmsRateApproval'],
  [/^\/pms\/(indents\/(purchase-orders|pending-po|create-po|po-history))/, 'pmsPo'],
  [/^\/pms\/(final-approval)/, 'pmsFinalApproval'],
  [/^\/pms\/(drawings)/, 'pmsDrawings'],
  [/^\/pms\/(execution|view-design|minors|project-minors|execution-details|actual-details|auto-comparison|excavation-murum|murum|valve-report|back-filling-report)/, 'pmsExecution'],
  [/^\/pms\/(billing\/department)/, 'pmsBilling'],
  [/^\/pms\/(billing\/subcontractor)/, 'pmsSubBilling'],
  [/^\/pms\/(billing\/equipment)/, ['pmsBilling', 'pmsSubBilling']],
  [/^\/pms\/budget/, ['pmsBilling', 'pmsSubBilling']],
  [/^\/pms\/(documentation)/, 'pmsDocuments'],
  [/^\/pms\/(share-logs)/, 'pmsShareLogs'],
];

const PMSHeader: React.FC = () => {
  const { selectedProject, clearProject } = usePMS();
  const location = useLocation();
  const navigate = useNavigate();

  const isProjectsIndex = location.pathname === '/pms/projects';

  return (
    <div className="bg-card border rounded-md p-3 px-4 flex items-center justify-between shadow-xs border-emerald-500/20 bg-emerald-500/5 mb-4">
      <div className="flex items-center gap-3">
        <div className="size-8 rounded-md bg-emerald-500/10 grid place-items-center text-emerald-600 dark:text-emerald-400">
          <Building2 className="size-4" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold leading-none">Project Management System (PMS)</h2>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded border border-emerald-500/30 text-emerald-700 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300">
              Execution &amp; DPR Platform
            </span>
          </div>
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground mt-0.5 font-medium">
            <span>PMS</span>
            <ChevronRight className="size-3 opacity-60" />
            <span
              className="cursor-pointer hover:underline text-foreground"
              onClick={() => navigate('/pms/projects')}
            >
              Projects
            </span>
            {selectedProject && (
              <>
                <ChevronRight className="size-3 opacity-60" />
                <span className="text-emerald-600 dark:text-emerald-400 font-semibold truncate max-w-[200px]">
                  {selectedProject.project_name} ({selectedProject.serial_no})
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {selectedProject && !isProjectsIndex && (
          <Button
            variant="outline"
            size="sm"
            className="text-xs h-7 gap-1 border-emerald-500/30"
            onClick={() => {
              navigate('/pms/projects');
            }}
          >
            <FolderTree className="size-3.5 text-emerald-600" />
            Switch Project
          </Button>
        )}
      </div>
    </div>
  );
};

export const PMSLayout: React.FC = () => {
  // The server is the source of truth: load it into memory before any page reads it. No offline mode, so a
  // failed load is shown as an error with a retry, never silently replaced by old data.
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>(hasLoaded() ? 'ready' : 'loading');
  const [loadError, setLoadError] = useState('');
  const load = () => {
    setPhase(hasLoaded() ? 'ready' : 'loading');
    migrateLocalStorageToPMS()
      .catch(() => {})
      .then(() => loadAll())
      .then(() => setPhase('ready'))
      .catch((e) => { setLoadError(e?.message || 'Network error'); setPhase('error'); });
  };
  const { pathname } = useLocation();
  // The dashboard reads its own small summary: it neither waits for nor starts the full project load
  const isDashboard = /^\/pms\/dashboard\/?$/.test(pathname);
  useEffect(() => {
    if (!isDashboard) load();
  }, [isDashboard]);
  useEffect(() => {
    // keep the in-memory copy fresh without disturbing the open page (pages pick it up when they next open)
    const refresh = () => { if (!window.location.pathname.startsWith('/pms/dashboard') && document.visibilityState === 'visible' && Date.now() - lastLoadedAt > 60_000) loadAll().catch(() => {}); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, []);

  const { user } = useAuth();
  const gateKey = PAGE_RULES.find(([re]) => re.test(pathname))?.[1];
  const gateKeys = gateKey ? ([] as string[]).concat(gateKey) : [];
  const may = (mode: 'VIEW' | 'EDIT') => gateKeys.some((k) => hasPageAccess(user, undefined, mode, k as any));
  if (gateKeys.length > 0 && !may('VIEW')) {
    return <Navigate to="/pms/projects" replace />;
  }

  return (
    <PMSProvider>
      <BudgetProvider>
        <div className="space-y-4 w-full">
          <PMSHeader />
          <ViewOnlyGuard locked={gateKeys.length > 0 && !may('EDIT')}>
            {isDashboard && <Outlet />}
            {!isDashboard && phase === 'ready' && (<><LegacyRecoveryBanner /><Outlet /></>)}
            {!isDashboard && phase === 'loading' && <div className="p-8 text-center text-sm text-muted-foreground">Loading project data…</div>}
            {!isDashboard && phase === 'error' && (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-red-600">Could not load project data from the server ({loadError}).</p>
                <Button variant="outline" size="sm" onClick={load}>Try again</Button>
              </div>
            )}
          </ViewOnlyGuard>
        </div>
      </BudgetProvider>
    </PMSProvider>
  );
};

export default PMSLayout;
