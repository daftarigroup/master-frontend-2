import { apiClient } from '@/lib/apiClient';
import { CHECKLIST_TOKEN_KEY } from '@/lib/checklistApiClient';
import { allPermissionKeys, type UserPermissions } from '@/types/sheets';
import { GATEKEY_TO_PAGE_ID } from '@/lib/permissionMapping';

/**
 * User Service
 * Handles user management and administration via the dedicated /store/users backend routes.
 */

export interface UserRecord extends UserPermissions {
    id: number;
    timestamp: string;
    day_off?: string;
}

function normalizeFirmName(value: unknown) {
    return String(value || '').trim();
}

function normalizeFirmAccess(value: unknown) {
    return Array.isArray(value)
        ? value.map(normalizeFirmName).filter(Boolean)
        : [];
}

function applyDerivedUserAccess(user: any) {
    user.firmNameMatch = user.firm_access?.[0] || '';
    return user;
}

function mapUserRow(r: any): UserRecord {
    const role: 'SUPER_ADMIN' | 'ADMIN' | 'USER' | 'HO' =
        (r.role === 'SUPER_ADMIN' || r.role === 'ADMIN' || r.role === 'USER' || r.role === 'HO')
            ? r.role
            : (r.administrate ? 'SUPER_ADMIN' : 'USER');

    const pageAccess = r.page_access && typeof r.page_access === 'object' ? r.page_access : {};
    const isSuperAdmin = role === 'SUPER_ADMIN';

    const user: any = {
        id: r.id,
        timestamp: r.timestamp || '',
        username: r.user_name || '',
        password: r.password || '',
        name: r.name || '',
        day_off: r.day_off || '',
        modify_access: (String(r.modify_access || 'EDIT').toUpperCase() === 'VIEW' ? 'VIEW' : 'EDIT'),
        firmNameMatch: '',
        firm_access: normalizeFirmAccess(r.firm_access),
        system_access: Array.isArray(r.system_access) ? [...r.system_access] : [],
        page_access: pageAccess,
        rowIndex: r.id,
        role: role,
    };

    // page_access is the only source of page permissions; the old boolean columns are no longer read.
    allPermissionKeys.forEach((key) => {
        if (isSuperAdmin) {
            user[key] = true;
            return;
        }
        const pageId = GATEKEY_TO_PAGE_ID[key];
        const raw = pageId ? pageAccess[pageId] : undefined;
        const mode = typeof raw === 'object' && raw !== null ? raw.mode : raw;
        user[key] = mode === 'EDIT' || mode === true || (mode === 'VIEW' && !key.endsWith('Action'));
    });

    user.permissions = allPermissionKeys.filter((key) => user[key] === true);
    if (isSuperAdmin && !user.system_access.includes('ALL')) user.system_access.push('ALL');

    return applyDerivedUserAccess(user) as UserRecord;
}

/**
 * Fetch all users
 */
export async function fetchUsers(): Promise<UserRecord[]> {
    try {
        const res: any = await apiClient.get('/store/users');
        return (res.data || []).map(mapUserRow);
    } catch (error) {
        console.error('Error fetching users:', error);
        throw error;
    }
}

/**
 * Create a new user
 */
export async function createUser(userData: Partial<UserPermissions>) {
    try {
        const userRole = userData.role || (userData.administrate ? 'SUPER_ADMIN' : 'USER');
        const dbRow: any = {
            user_name: userData.username,
            name: userData.name,
            password: userData.password,
            role: userRole,
            modify_access: userData.modify_access === 'VIEW' ? 'VIEW' : 'EDIT',
            firm_access: normalizeFirmAccess(userData.firm_access),
            system_access: userData.system_access || [],
            page_access: userData.page_access || {},
            timestamp: new Date().toISOString(),
        };

        // Map camelCase permissions to snake_case for DB
        allPermissionKeys.forEach(key => {
            const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
            const value = userData[key as keyof UserPermissions];
            dbRow[dbKey] = value === true || value === 'true' || (value as any) === 'TRUE';
        });

        const res: any = await apiClient.post('/store/users', dbRow);
        return res.data;
    } catch (error) {
        console.error('Error creating user:', error);
        throw error;
    }
}

/**
 * Update an existing user
 */
export async function updateUser(id: number, userData: Partial<UserPermissions>) {
    try {
        const userRole = userData.role || (userData.administrate ? 'SUPER_ADMIN' : 'USER');
        const dbRow: any = {
            user_name: userData.username,
            name: userData.name,
            password: userData.password,
            role: userRole,
            modify_access: userData.modify_access === 'VIEW' ? 'VIEW' : 'EDIT',
            firm_access: normalizeFirmAccess(userData.firm_access),
            system_access: userData.system_access || [],
            page_access: userData.page_access || {},
        };

        // Map camelCase permissions to snake_case for DB
        allPermissionKeys.forEach(key => {
            const dbKey = key.replace(/([A-Z])/g, '_$1').toLowerCase();
            const value = userData[key as keyof UserPermissions];
            dbRow[dbKey] = value === true || value === 'true' || (value as any) === 'TRUE';
        });

        await apiClient.patch(`/store/users/${id}`, dbRow);
        return true;
    } catch (error) {
        console.error('Error updating user:', error);
        throw error;
    }
}

/**
 * Delete a user
 */
export async function deleteUser(id: number) {
    try {
        await apiClient.delete(`/store/users/${id}`);
        return true;
    } catch (error) {
        console.error('Error deleting user:', error);
        throw error;
    }
}

export async function authenticateUser(username: string, password: string): Promise<UserRecord | null> {
    try {
        const res: any = await apiClient.post('/store/users/authenticate', {
            username: (username || '').trim(),
            password: (password || '').trim(),
        });
        if (!res || !res.data) return null;

        // Backend also issues a short-lived JWT scoped to the new /checklist/*
        // routes alongside the legacy (unauthenticated) Store-module payload.
        if (res.checklistToken) {
            localStorage.setItem(CHECKLIST_TOKEN_KEY, res.checklistToken);
        } else {
            localStorage.removeItem(CHECKLIST_TOKEN_KEY);
        }

        return mapUserRow(res.data);
    } catch (error) {
        console.error('Error authenticating user:', error);
        throw error;
    }
}

/**
 * Fetch a user by username (for session restoration)
 */
export async function getUserByUsername(username: string): Promise<UserRecord | null> {
    try {
        const res: any = await apiClient.get(`/store/users/by-username/${encodeURIComponent(username)}`);
        if (!res.data) return null;

        if (res.checklistToken) {
            localStorage.setItem(CHECKLIST_TOKEN_KEY, res.checklistToken);
        } else {
            localStorage.removeItem(CHECKLIST_TOKEN_KEY);
        }

        return mapUserRow(res.data);
    } catch (error) {
        console.error('Error fetching user by username:', error);
        return null;
    }
}
