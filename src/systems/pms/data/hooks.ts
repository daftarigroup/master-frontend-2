// React Query hooks: the server is the source of truth. No localStorage, no manual sync.
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pmsApi } from '../services/pmsApiClient';
import { pmsKeys } from './keys';
import { mergeMinorIntoProject, toMinor, toProject, unwrap } from './mappers';

const is404 = (e: any) => e?.status === 404;
const STALE = 30_000;

export function useProjects() {
  return useQuery({
    queryKey: pmsKeys.projects(),
    queryFn: async () => (unwrap(await pmsApi.listProjects()) || []).map(toProject),
    staleTime: STALE,
  });
}

/** One project by serial number or id. data === null means it really does not exist (404). */
export function useProject(idOrSerial?: string) {
  return useQuery({
    queryKey: pmsKeys.project(idOrSerial || ''),
    enabled: !!idOrSerial,
    staleTime: STALE,
    retry: (n, e) => !is404(e) && n < 2,
    queryFn: async () => {
      try {
        const raw = unwrap(await pmsApi.getProject(idOrSerial!));
        return raw ? { ...toProject(raw), isMinor: false } : null;
      } catch (e) {
        if (is404(e)) return null;
        throw e;
      }
    },
  });
}

export function useMinors(projectNo?: string) {
  return useQuery({
    queryKey: pmsKeys.minors(projectNo || ''),
    enabled: !!projectNo,
    staleTime: STALE,
    queryFn: async () => (unwrap(await pmsApi.listMinors(projectNo!)) || []).map(toMinor),
  });
}

export function useMinor(id?: string, enabled = true) {
  return useQuery({
    queryKey: pmsKeys.minor(id || ''),
    enabled: !!id && enabled,
    staleTime: STALE,
    retry: (n, e) => !is404(e) && n < 2,
    queryFn: async () => {
      try { return toMinor(unwrap(await pmsApi.getMinor(id!))); } catch (e) { if (is404(e)) return null; throw e; }
    },
  });
}

/**
 * Replacement for the old getProjectOrMinor(id): resolves a project serial OR a minor id.
 * state: loading | ready | notFound | error  (notFound only when the server said 404, never because a cache was empty)
 */
export function useProjectOrMinor(id?: string) {
  const project = useProject(id);
  const minor = useMinor(id, project.isSuccess && project.data === null);
  const parent = useProject(minor.data?.projectNo as string | undefined);

  return useMemo(() => {
    if (!id) return { state: 'notFound' as const, data: null };
    if (project.isError) return { state: 'error' as const, data: null, error: project.error, retry: project.refetch };
    if (project.isLoading) return { state: 'loading' as const, data: null };
    if (project.data) return { state: 'ready' as const, data: project.data };
    if (minor.isError) return { state: 'error' as const, data: null, error: minor.error, retry: minor.refetch };
    if (minor.isLoading || (minor.data && parent.isLoading)) return { state: 'loading' as const, data: null };
    if (minor.data && parent.data) return { state: 'ready' as const, data: mergeMinorIntoProject(parent.data, minor.data) };
    if (parent.isError) return { state: 'error' as const, data: null, error: parent.error, retry: parent.refetch };
    return { state: 'notFound' as const, data: null };
  }, [id, project.data, project.isLoading, project.isError, minor.data, minor.isLoading, minor.isError, parent.data, parent.isLoading, parent.isError]);
}

export function useProjectDashboard(serial: string) {
  return useQuery({
    queryKey: pmsKeys.dashboard(serial),
    queryFn: async () => unwrap(await pmsApi.getDashboard(serial)) as any,
    staleTime: 60_000,
  });
}

/** Skips the server's 60 s cache and puts the result under the same key. */
export function useRefreshDashboard(serial: string) {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      qc.setQueryData(pmsKeys.dashboard(serial), unwrap(await pmsApi.getDashboard(serial, true)));
    } catch {
      await qc.refetchQueries({ queryKey: pmsKeys.dashboard(serial) });
    } finally {
      setRefreshing(false);
    }
  };
  return { refresh, refreshing };
}

export function useSetBudget(serial: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (amount: number | null) => unwrap(await pmsApi.setBudget(serial, amount)),
    onSuccess: () => qc.invalidateQueries({ queryKey: pmsKeys.dashboard(serial) }),
  });
}

/** Design rows plus the version stamp needed for conflict-safe saving. */
export function useDesign(ownerNo?: string) {
  return useQuery({
    queryKey: pmsKeys.design(ownerNo || ''),
    enabled: !!ownerNo,
    staleTime: STALE,
    queryFn: async () => unwrap(await pmsApi.getDesignMeta(ownerNo!)) as { rows: any[]; updated_at: string | null },
  });
}

export function useSaveDesign(ownerNo: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ rows, expectedUpdatedAt }: { rows: any[]; expectedUpdatedAt?: string | null }) =>
      unwrap(await pmsApi.upsertDesign(ownerNo, rows, expectedUpdatedAt)),
    onSuccess: () => qc.invalidateQueries({ queryKey: pmsKeys.design(ownerNo) }),
  });
}

/** True when a save failed because someone else saved first (HTTP 409). */
export const isConflict = (e: any) => e?.status === 409;
