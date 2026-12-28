import type { UserPermissions } from '@/types/sheets';
import { GATEKEY_TO_PAGE_ID, PAGE_ID_TO_GATEKEY } from '@/lib/permissionMapping';

export { GATEKEY_TO_PAGE_ID, PAGE_ID_TO_GATEKEY };

export const SYSTEM_PREFIXES: Record<string, string[]> = {
    hr: ['hr_'],
    // Assets, Maintenance and Repair are one system
    asset: ['asset_', 'maint_', 'repair_'],
    document: ['doc_'],
    petty_cash: ['petty_cash_'],
    checklist: ['checklist_'],
    store: [
        'store_',
        'indent_',
        'po_',
        'grn_',
        'create_indent',
        'inventory',
        'create_po',
        'orders_view',
        'vendor_rates',
        'technical_approval',
        'management_approval',
        'bill_not_received',
        'make_payment',
        'freight_payment',
        'debit_note',
        'audit_data',
        'tally_entry',
        'pc_report',
        'create_enquiry',
        'hod_',
        'transport_',
        'tally_',
    ],
    master_settings: ['master_registry', 'manage_users', 'working_calendar', 'holidays'],
    pms: ['pms_'],
};

/**
 * Helper function to check if a user has access to a specific system module
 */
export function hasSystemAccess(
    user: UserPermissions | null | undefined,
    systemId: string
): boolean {
    if (!user) return false;
    if (user.role === 'SUPER_ADMIN') return true;

    const prefixes = SYSTEM_PREFIXES[systemId] || [systemId + '_'];
    return Object.entries(readPageAccess(user)).some(
        ([pageId, raw]) => !!toMode(raw) && !pageId.endsWith('_delete') && prefixes.some((pfx) => pageId.startsWith(pfx))
    );
}

/** page_access as an object, whether the API sent JSON or a string. */
function readPageAccess(user: UserPermissions): Record<string, unknown> {
    let raw: unknown = user.page_access;
    if (typeof raw === 'string') {
        try {
            raw = JSON.parse(raw);
        } catch {
            return {};
        }
    }
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
}

function toMode(raw: unknown): 'VIEW' | 'EDIT' | null {
    const value = typeof raw === 'object' && raw !== null ? (raw as { mode?: unknown }).mode : raw;
    if (value === true) return 'EDIT';
    const mode = String(value ?? '').toUpperCase();
    return mode === 'EDIT' || mode === 'VIEW' ? mode : null;
}

/**
 * Helper to check if a SystemNavConfig should be visible to a user.
 * A system is visible if user is Super Admin, has explicit system_access,
 * or has permission for at least one page inside that system.
 */
export function isSystemPermitted(
    user: UserPermissions | null | undefined,
    system: { id: string; disabled?: boolean; groups?: { items: { gateKey?: string }[] }[] }
): boolean {
    if (!user) return false;

    // Anyone who can log in may raise and follow queries
    if (system.id === 'query') return true;

    if (user.role === 'SUPER_ADMIN') return true;

    if (system.disabled) return false;

    if (hasSystemAccess(user, system.id)) return true;

    if (system.groups && Array.isArray(system.groups)) {
        for (const group of system.groups) {
            if (group.items && Array.isArray(group.items)) {
                for (const item of group.items) {
                    if (item.gateKey && hasPageAccess(user, undefined, 'VIEW', item.gateKey as keyof UserPermissions)) {
                        return true;
                    }
                }
            }
        }
    }

    return false;
}

/**
 * The one page check. SUPER_ADMIN has everything; everyone else (ADMIN included) has exactly the pages ticked in
 * Manage Users, one tick per page. VIEW opens the page, EDIT is needed to change anything on it.
 */
export function hasPageAccess(
    user: UserPermissions | null | undefined,
    pageId?: string,
    requiredMode: 'VIEW' | 'EDIT' = 'VIEW',
    legacyIdentifier?: keyof UserPermissions
): boolean {
    if (!user) return false;

    // The Head Office section is decided by role alone, not by assignable page permissions
    if (legacyIdentifier === ('headOffice' as keyof UserPermissions)) {
        return user.role === 'HO' || user.role === 'SUPER_ADMIN';
    }
    if (user.role === 'SUPER_ADMIN') return true;

    const id = (legacyIdentifier && GATEKEY_TO_PAGE_ID[legacyIdentifier]) || pageId || legacyIdentifier;
    if (!id) return false;
    const access = readPageAccess(user);
    // "Store Issue: Asset / Maintenance" are variants of the one Store Issue screen, so either of them opens it
    const ids = id === 'store_issue' ? ['store_issue', 'store_issue_asset', 'store_issue_maintenance']
        // whoever holds Leave Approval can also apply leave
        : id === 'hr_apply_leave' ? ['hr_apply_leave', 'hr_leave']
        // one Equipment list: either of the two old list pages opens it
        : id === 'asset_equipment' ? ['asset_equipment', 'maint_machines']
        // the Equipment screen also holds onboarding and the Add button
        // one Dashboard; its sections follow the two old dashboard permissions
        : id === 'dashboardHub' ? ['asset_dashboard', 'maint_dash']
        : id === 'equipmentHub' ? ['asset_equipment', 'maint_machines', 'maint_add_machine', 'asset_onboarding']
        : [id];
    return ids.some((pid) => {
        const mode = toMode(access[pid]);
        return mode === 'EDIT' || (mode === 'VIEW' && requiredMode === 'VIEW');
    });
}
