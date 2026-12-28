import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { filterByFirmAccess } from '@/lib/firmAccess';
import { checklistApiClient } from '@/lib/checklistApiClient';
import { documentApiClient } from '@/lib/documentApiClient';
import { ALL_STANDARD_ITEMS } from '@/features/hr/afterJoiningWork/checklistItems';
import { dashboardApi as pettyCashDashboardApi, expensesApi } from '@/systems/petty-cash/services/pettyCash.api';
import { api } from '@/lib/axios';
import { useMaintenanceProSidebarCountsQuery } from '@/features/maintenancepro/shared/server/tanstackQuery/useMaintenanceProSidebarCountsQuery';
import { useOpsBadgeCounts } from './useOpsBadgeCounts';

interface UseSidebarBadgeCountsProps {
    user: any;
    indentSheet?: any[];
    storeInSheet?: any[];
    issueSheet?: any[];
    paymentsSheet?: any[];
}

export function useSidebarBadgeCounts({
    user,
    indentSheet = [],
    storeInSheet = [],
    issueSheet = [],
    paymentsSheet = [],
}: UseSidebarBadgeCountsProps): Record<string, number> {
    const isUserLoggedIn = Boolean(user);

    // Permitted firm filter for Store & Checklist modules
    const permittedFirms =
        user?.administrate || !user?.firm_access || user?.firm_access.length === 0
            ? undefined
            : user.firm_access;

    // ── 1. Checklist System ──────────────────────────────────────────────
    // Counted by the server, grouped by project; no task rows are downloaded.
    const { data: checklistCounts } = useQuery({
        queryKey: ['sidebar-badges', 'checklist-counts'],
        queryFn: () => {
            const todayEnd = new Date();
            todayEnd.setHours(23, 59, 59, 999);
            return checklistApiClient
                .get('/badge-counts', { params: { dueBefore: todayEnd.toISOString() } })
                .then((res: any) => res.data)
                .catch(() => null);
        },
        staleTime: 45_000,
        enabled: isUserLoggedIn,
    });

    // ── 2. Petty Cash System ─────────────────────────────────────────────
    const { data: pettyCashSummary } = useQuery({
        queryKey: ['sidebar-badges', 'petty-cash-summary'],
        queryFn: async () => {
            try {
                const res: any = await pettyCashDashboardApi.getSummary();
                return res?.data ?? res;
            } catch {
                try {
                    const expRes: any = await expensesApi.list({ status: 'PENDING' });
                    const list = Array.isArray(expRes) ? expRes : expRes?.data || [];
                    return { pendingExpensesCount: list.length };
                } catch {
                    return null;
                }
            }
        },
        staleTime: 45_000,
        enabled: isUserLoggedIn,
    });

    // ── 3. Document & Subscription System ────────────────────────────────
    const { data: documentCounts } = useQuery({
        queryKey: ['sidebar-badges', 'document-counts'],
        queryFn: () =>
            documentApiClient
                .get('/badge-counts')
                .then((res: any) => res.data)
                .catch(() => null),
        staleTime: 60_000,
        enabled: isUserLoggedIn,
    });

    // ── 4. HR System ─────────────────────────────────────────────────────
    // One small count request each, so every number keeps the page permission of its own list.
    const { data: hrCounts } = useQuery({
        queryKey: ['sidebar-badges', 'hr-pending'],
        queryFn: async () => {
            const count = (url: string) =>
                api
                    .get(url)
                    .then((res: any) => Number(res.data?.data?.count ?? 0))
                    .catch(() => 0);
            const keys = ALL_STANDARD_ITEMS.map((item) => item.key).join(',');
            const [indent, candidate, afterJoining, leave, advance, gatePass] = await Promise.all([
                count('/hrfms/indent/badge-count'),
                count('/hrfms/candidate/badge-count'),
                count(`/hrfms/employee/onboarding/badge-count?keys=${keys}`),
                count('/hrfms/leave/badge-count'),
                count('/hrfms/advance-request/badge-count'),
                count('/hrfms/gate-pass/badge-count'),
            ]);
            return { indent, candidate, afterJoining, leave, advance, gatePass };
        },
        staleTime: 60_000,
        enabled: isUserLoggedIn,
    });

    // ── 5. Maintenance System ────────────────────────────────────────────
    const { data: maintCounts } = useMaintenanceProSidebarCountsQuery();
    const opsCounts = useOpsBadgeCounts(isUserLoggedIn);

    // ── Aggregate and memoize counts for instant lookups during render ────
    return useMemo(() => {
        try {
            const counts: Record<string, number> = {};

            // 1. Store System
            const issueRows = filterByFirmAccess(issueSheet || [], permittedFirms);
            const indentRows = filterByFirmAccess(indentSheet || [], permittedFirms);
            const storeInRows = filterByFirmAccess(storeInSheet || [], permittedFirms);
            const paymentsRows = filterByFirmAccess(paymentsSheet || [], permittedFirms);

            counts['/store/inventory/issue-data'] = issueRows.filter(
                (s: any) =>
                    s.planned1 &&
                    s.planned1.toString().trim() !== '' &&
                    (!s.actual1 || s.actual1.toString().trim() === '')
            ).length;

            counts['/store/indents/approve'] = indentRows.filter(
                (s: any) => !s.actual1 || s.actual1.toString().trim() === ''
            ).length;

            counts['/store/indents/vendor-rates'] = indentRows.filter(
                (s: any) =>
                    s.planned2 &&
                    s.planned2.toString().trim() !== '' &&
                    (!s.actual2 || s.actual2.toString().trim() === '')
            ).length;

            counts['/store/indents/technical-approval'] = indentRows.filter(
                (s: any) =>
                    s.planned3 &&
                    s.planned3.toString().trim() !== '' &&
                    (!s.actual3 || s.actual3.toString().trim() === '') &&
                    !s.vendor1Rank &&
                    !s.vendor1_rank
            ).length;

            counts['/store/indents/management-approval'] = indentRows.filter(
                (s: any) =>
                    s.planned4 &&
                    s.planned4.toString().trim() !== '' &&
                    (!s.actual4 || s.actual4.toString().trim() === '') &&
                    (!s.approvedVendorName || s.approvedVendorName.toString().trim() === '') &&
                    (!s.approved_vendor_name || s.approved_vendor_name.toString().trim() === '')
            ).length;

            counts['/store/procurement/pending-po'] = indentRows.filter(
                (s: any) =>
                    (s.poRequred === 'Yes' ||
                        s.po_requred === 'Yes' ||
                        s.actual4 ||
                        s.approvedVendorName ||
                        s.approved_vendor_name) &&
                    (!s.poNumber || s.poNumber.toString().trim() === '') &&
                    (!s.po_number || s.po_number.toString().trim() === '')
            ).length;

            counts['/store/procurement/lifting'] = indentRows.filter((s: any) => {
                const poNum = String(s.poNumber || s.po_number || '').trim();
                const isPoCreated = Boolean(poNum !== '' && poNum !== '-');
                const appQty = Number(
                    s.approvedQuantity || s.approved_quantity || s.quantity || 0
                );
                const pendingQty = s.pendingPoQty != null ? Number(s.pendingPoQty) : appQty;
                return isPoCreated && pendingQty > 0;
            }).length;

            counts['/store/receipts/store-in'] = storeInRows.filter(
                (i: any) => i.planned6 && i.planned6 !== '' && !i.actual6
            ).length;

            counts['/store/receipts/hod-check'] = storeInRows.filter(
                (s: any) =>
                    s.hod_status === 'Pending' ||
                    s.hodStatus === 'Pending' ||
                    (s.plannedHod && (!s.actualHod || s.actualHod === ''))
            ).length;

            counts['/store/finance/make-payment'] = paymentsRows.filter(
                (p: any) => !p.actual && p.status1 !== 'hod_approval_pending'
            ).length;

            // 2. Checklist & Delegation System
            const sumPermitted = (groups: any[] = []) =>
                filterByFirmAccess(groups, permittedFirms, {
                    id: (g: any) => g.firm_id ?? undefined,
                    name: (g: any) => g.firm_name ?? undefined,
                }).reduce((total: number, g: any) => total + g.count, 0);

            // Waiting for the doer to submit
            counts['/checklist/submit/checklist'] = sumPermitted(checklistCounts?.checklistOpen);
            counts['/checklist/submit/delegation'] = sumPermitted(checklistCounts?.delegationOpen);
            // Completed tasks awaiting verification
            counts['/checklist/approval'] = sumPermitted(checklistCounts?.approval);

            // 3. Petty Cash System
            counts['/petty-cash/entries'] = Number(pettyCashSummary?.pendingExpensesCount || 0);

            // 4. Document & Subscription System
            counts['/document/renewal'] = documentCounts?.renewal ?? 0;
            counts['/document/subscription/approval'] = documentCounts?.subscriptionApproval ?? 0;
            counts['/document/subscription/payment'] = documentCounts?.subscriptionPayment ?? 0;
            counts['/document/subscription/renewal'] = documentCounts?.subscriptionRenewal ?? 0;
            counts['/document/loan/foreclosure'] = documentCounts?.loanForeclosure ?? 0;
            counts['/document/loan/noc'] = documentCounts?.loanNoc ?? 0;

            // 5. HR System
            if (hrCounts) {
                counts['/hr/indent'] = hrCounts.indent;
                counts['/hr/find-enquiry'] = hrCounts.candidate;
                counts['/hr/after-joining'] = hrCounts.afterJoining;
                counts['/hr/gate-pass'] = hrCounts.gatePass;
                counts['/hr/leave'] = hrCounts.leave;
                counts['/hr/advance'] = hrCounts.advance;
            }

            // 6. Maintenance Management System
            // Merged Maintenance & Repair: the new routes carry the counts the old pages had
            if (maintCounts) {
                // tasks waiting for me (the old combined count was every open order in the firm)
                counts['/maintenance/work-orders'] = opsCounts['/maintenance/work-orders'];
                counts['/maintenance/approvals'] = Number(maintCounts.adminApproval || 0);
            }

            counts['/asset/work-logs'] = opsCounts['/asset/work-logs'];
            counts['/maintenance/records'] = opsCounts['/maintenance/records'];
            counts['/maintenance/assignments'] = opsCounts['/maintenance/assignments'];

            return counts;
        } catch (e) {
            console.error('Error computing sidebar badge counts:', e);
            return {};
        }
    }, [
        user,
        indentSheet,
        storeInSheet,
        issueSheet,
        paymentsSheet,
        checklistCounts,
        pettyCashSummary,
        documentCounts,
        hrCounts,
        maintCounts,
        opsCounts,
    ]);
}
