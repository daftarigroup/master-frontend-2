import { hasNoFirmAccess, normalizeFirmAccess } from '@/lib/firmAccess';
import type { PageRequest } from '@/hooks/useServerTable';

/**
 * Lets an existing "fetch all" service function return a single server page:
 * it merges `params` into its query and writes the row count into `total`.
 */
export interface Paging {
    params: Record<string, any>;
    total?: number;
}

/** API params that limit a query to the permitted firms. */
function firmParams(permittedFirms?: (string | number)[]): Record<string, string> {
    const firms = (normalizeFirmAccess(permittedFirms) || []).map(String);
    const ids = firms.filter((f) => /^\d+$/.test(f));
    if (ids.length > 0) return { in__firm_id: ids.join(',') };
    return firms.length > 0 ? { in__firm_name: firms.join(',') } : {};
}

export async function fetchPaged<T>(
    permittedFirms: (string | number)[] | undefined,
    filters: Record<string, string>,
    request: PageRequest | { page: number; limit: 'all' },
    run: (paging: Paging) => Promise<T[]>,
): Promise<{ rows: T[]; total: number }> {
    if (hasNoFirmAccess(permittedFirms)) return { rows: [], total: 0 };
    const paging: Paging = {
        params: { with_count: 'true', ...firmParams(permittedFirms), ...filters, ...request },
    };
    const rows = await run(paging);
    return { rows, total: paging.total ?? rows.length };
}
