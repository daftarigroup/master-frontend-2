import type { UserPermissions } from '@/types/sheets';
import { hasPageAccess } from '@/lib/permissions';

/**
 * Independent 3-tier role for the Checklist & Delegation module.
 * Deliberately separate from the legacy `administrate` boolean, which
 * continues to gate the Store module only.
 */
export type ChecklistRole = 'SUPER_ADMIN' | 'ADMIN' | 'USER' | 'HO';

export const hasChecklistRole = (
  user: UserPermissions | null | undefined,
  ...allowed: ChecklistRole[]
) => !!user?.role && allowed.includes(user.role as ChecklistRole);

/** Runs the checklist: an admin, or anyone with EDIT ticked on Assign Task, Quick Task or Admin Approval. */
export const isChecklistAdmin = (user: UserPermissions | null | undefined) =>
  hasChecklistRole(user, 'SUPER_ADMIN', 'ADMIN') ||
  (['checklist_assign', 'checklist_quick', 'checklist_approval'] as const).some((page) => hasPageAccess(user, page, 'EDIT'));

export const isChecklistSuperAdmin = (user: UserPermissions | null | undefined) =>
  hasChecklistRole(user, 'SUPER_ADMIN');

/**
 * Role check for Stage Deletion & Reset:
 * - SUPER_ADMIN: Unrestricted access (always true)
 * - USER: Strictly denied (always false, even if modify_access is EDIT)
 * - ADMIN: Conditionally allowed if delete access is granted for the specific stage/page in page_access
 */
export const canDeletePage = (
  user: UserPermissions | null | undefined,
  pageId?: string
): boolean => {
  if (!user) return false;
  const role = user.role?.toUpperCase();

  // Super admin always has full delete access
  if (role === 'SUPER_ADMIN') return true;

  // Standard users are never allowed to delete, even if modify/edit is permitted
  if (role === 'USER') return false;

  // Admin: only where the delete tick was given for that page
  if (role === 'ADMIN') {
    if (!pageId) return false;
    const raw = user.page_access;
    const access: Record<string, any> =
      typeof raw === 'string'
        ? (() => { try { return JSON.parse(raw); } catch { return {}; } })()
        : (raw ?? {});
    return access[`${pageId}_delete`] === true || access[pageId]?.canDelete === true;
  }

  return false;
};

export const canDeleteStoreStage = (
  user: UserPermissions | null | undefined,
  pageId?: string
): boolean => {
  return canDeletePage(user, pageId);
};

