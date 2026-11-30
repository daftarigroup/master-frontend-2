import { useAuth } from '@/context/AuthContext';
import { hasPageAccess } from '@/lib/permissions';

/** EDIT ticked on this page in Manage Users (super admin always). That tick is what lets someone run the page. */
export function usePageEdit(pageId: string): boolean {
    const { user } = useAuth();
    return hasPageAccess(user, pageId, 'EDIT');
}
