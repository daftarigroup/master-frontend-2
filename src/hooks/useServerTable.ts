import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ServerPaging } from '@/components/element/DataTable';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

export interface PageRequest {
    page: number; // 1-based, as the API expects
    limit: number;
    anyq?: string;
}

/**
 * Server-side paging + search for a DataTable: only the visible page is fetched.
 *
 *   const history = useServerTable((req) => fetchSomethingPage(firms, req), [firms]);
 *   <DataTable data={history.rows} dataLoading={history.loading} server={history.server} />
 */
export function useServerTable<T>(
    fetchPage: (request: PageRequest) => Promise<{ rows: T[]; total: number }>,
    deps: unknown[],
) {
    const [page, setPage] = useState(0);
    const [pageSize, setPageSize] = useState(50);
    const [search, setSearch] = useState('');
    const [rows, setRows] = useState<T[]>([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [version, setVersion] = useState(0);
    const debouncedSearch = useDebouncedValue(search.trim(), 350);
    const latest = useRef(0);

    // A different filter (e.g. project switch) starts again from page 1.
    useEffect(() => setPage(0), deps);

    useEffect(() => {
        // Only the newest request may update the table.
        const requestId = ++latest.current;
        setLoading(true);
        fetchPage({ page: page + 1, limit: pageSize, anyq: debouncedSearch || undefined })
            .then((res) => {
                if (requestId !== latest.current) return;
                setRows(res.rows);
                setTotal(res.total);
                setLoading(false);
            })
            .catch((error) => {
                if (requestId !== latest.current) return;
                console.error('Failed to fetch page:', error);
                toast.error('Failed to load data');
                setLoading(false);
            });
    }, [page, pageSize, debouncedSearch, version, ...deps]);

    const reload = useCallback(() => setVersion((v) => v + 1), []);

    const server: ServerPaging = {
        page,
        pageSize,
        total,
        search,
        onPageChange: setPage,
        onPageSizeChange: (size) => {
            setPageSize(size);
            setPage(0);
        },
        onSearchChange: (value) => {
            setSearch(value);
            setPage(0);
        },
    };

    return { rows, total, loading, server, reload };
}
