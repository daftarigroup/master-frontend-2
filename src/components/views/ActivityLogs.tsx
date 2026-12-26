import { useCallback, useEffect, useRef, useState } from 'react';
import { History } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import Heading from '../element/Heading';
import { Button } from '../ui/button';
import { apiClient } from '@/lib/apiClient';
import { useAuth } from '@/context/AuthContext';

interface LogRow {
    id: string;
    created_at: string;
    user_name: string;
    module: string;
    action: string;
    label: string;
    record_ref: string | null;
    page: string | null;
    details: any;
}

const MODULES = ['store', 'pms', 'hr', 'fleet', 'assets', 'maintenance', 'repair-system', 'petty-cash', 'checklist', 'document', 'queries'];
const REFRESH_MS = 20000;

const istDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD

const show = (v: unknown) => (v === null || v === undefined || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function Details({ details }: { details: any }) {
    if (details?.changes) {
        const changes = Object.entries<any>(details.changes);
        if (!changes.length) return <p className="text-muted-foreground">No value changed</p>;
        return (
            <ul className="space-y-1">
                {changes.map(([field, c]) => (
                    <li key={field} className="break-all">
                        <span className="font-medium">{field}</span>: <span className="text-red-600 line-through">{show(c.old)}</span> →{' '}
                        <span className="text-green-700">{show(c.new)}</span>
                    </li>
                ))}
            </ul>
        );
    }
    return <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(details?.sent ?? details, null, 2)}</pre>;
}

export default function ActivityLogs() {
    const { user } = useAuth();
    const [rows, setRows] = useState<LogRow[]>([]);
    const [users, setUsers] = useState<{ id: string; name: string }[]>([]);
    const [filters, setFilters] = useState({ from: '', to: '', userId: '', module: '' });
    const [openId, setOpenId] = useState('');
    const [hasMore, setHasMore] = useState(false);
    const [error, setError] = useState('');
    const [since, setSince] = useState(''); // day of the very first log
    const newestId = useRef('');
    // bumps when the filters change, so a slow reply for the old filters is dropped
    const version = useRef(0);

    const load = useCallback(
        async (cursor: { afterId?: string; beforeId?: string } = {}) => {
            const mine = version.current;
            const params = Object.fromEntries(Object.entries({ ...filters, ...cursor }).filter(([, v]) => v));
            try {
                const res: any = await apiClient.get('/activity-logs', { params });
                if (mine !== version.current) return;
                const data: LogRow[] = res?.data ?? [];
                setError('');
                if (res?.since) setSince(istDay(new Date(res.since)));
                if (cursor.beforeId) {
                    setRows((old) => [...old, ...data]);
                    setHasMore(data.length === 50);
                } else if (cursor.afterId) {
                    setRows((old) => [...data.filter((r) => !old.some((o) => o.id === r.id)), ...old]);
                } else {
                    setRows(data);
                    setHasMore(data.length === 50);
                }
                if (!cursor.beforeId && data.length) newestId.current = data[0].id;
            } catch (e: any) {
                if (mine === version.current) setError(e?.message || 'Could not load activity logs');
            }
        },
        [filters],
    );

    useEffect(() => {
        version.current += 1;
        newestId.current = '';
        setRows([]);
        load();
        // only asks for rows newer than the last one, and only while the tab is visible
        const timer = setInterval(() => {
            if (!document.hidden) load(newestId.current ? { afterId: newestId.current } : {});
        }, REFRESH_MS);
        return () => clearInterval(timer);
    }, [load]);

    useEffect(() => {
        apiClient
            .get('/user/list')
            .then((res: any) => setUsers(res?.data ?? []))
            .catch(() => setUsers([]));
    }, []);

    if (user && user.role !== 'SUPER_ADMIN') return <Navigate to="/dashboard" replace />;

    const set = (key: keyof typeof filters, value: string) => setFilters((f) => ({ ...f, [key]: value }));
    const today = istDay(new Date());
    const firstDay = since || today;
    // the calendar blocks other dates; this also corrects one typed by hand
    const keepInRange = (key: 'from' | 'to') => {
        const v = filters[key];
        if (v && v < firstDay) set(key, firstDay);
        else if (v > today) set(key, today);
    };
    const input = 'h-9 rounded-md border bg-background px-2 text-sm';

    return (
        <div>
            <Heading heading="Activity Logs" subtext="Who changed what, and when">
                <History size={50} className="text-primary" />
            </Heading>

            <div className="flex flex-wrap items-center gap-2 p-4">
                <input type="date" aria-label="From date" className={input} min={firstDay} max={today} onBlur={() => keepInRange('from')} value={filters.from} onChange={(e) => set('from', e.target.value)} />
                <input type="date" aria-label="To date" className={input} min={firstDay} max={today} onBlur={() => keepInRange('to')} value={filters.to} onChange={(e) => set('to', e.target.value)} />
                <select aria-label="Person" className={input} value={filters.userId} onChange={(e) => set('userId', e.target.value)}>
                    <option value="">All people</option>
                    {users.map((u) => (
                        <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                </select>
                <select aria-label="Module" className={input} value={filters.module} onChange={(e) => set('module', e.target.value)}>
                    <option value="">All modules</option>
                    {MODULES.map((m) => (
                        <option key={m} value={m}>{m}</option>
                    ))}
                </select>
                {since && (
                    <span className="text-xs text-muted-foreground">
                        Logs available from {new Date(`${since}T00:00:00+05:30`).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium' })}
                    </span>
                )}
            </div>

            {error && <p className="px-4 text-sm text-red-600">{error}</p>}

            <div className="overflow-x-auto px-4 pb-6">
                <table className="w-full text-sm">
                    <thead className="border-b text-left text-muted-foreground">
                        <tr>
                            {['Date & time', 'Person', 'Module', 'Page', 'What happened', 'Record'].map((h) => (
                                <th key={h} className="px-2 py-2 font-medium">{h}</th>
                            ))}
                        </tr>
                    </thead>
                    {rows.map((r) => (
                        <tbody key={r.id} className="border-b">
                            <tr className="cursor-pointer hover:bg-muted/50" onClick={() => setOpenId(openId === r.id ? '' : r.id)}>
                                <td className="whitespace-nowrap px-2 py-2">
                                    {new Date(r.created_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}
                                </td>
                                <td className="px-2 py-2">{r.user_name}</td>
                                <td className="px-2 py-2 uppercase">{r.module}</td>
                                <td className="px-2 py-2">{r.page || '—'}</td>
                                <td className="px-2 py-2">{r.label}</td>
                                <td className="px-2 py-2">{r.record_ref || '—'}</td>
                            </tr>
                            {openId === r.id && (
                                <tr>
                                    <td colSpan={6} className="bg-muted/30 px-4 py-3 text-xs">
                                        <Details details={r.details} />
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    ))}
                </table>
                {!rows.length && !error && <p className="py-6 text-center text-muted-foreground">No activity found</p>}
                {hasMore && rows.length > 0 && (
                    <div className="pt-4 text-center">
                        <Button variant="outline" onClick={() => load({ beforeId: rows[rows.length - 1].id })}>Load older</Button>
                    </div>
                )}
            </div>
        </div>
    );
}
