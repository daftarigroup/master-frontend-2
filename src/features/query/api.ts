import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/axios';

export const STATUSES = ['Pending', 'In Progress', 'Resolved'] as const;

export interface Ticket {
  id: string;
  ticketNo: string;
  reportedByName: string;
  assignedToId: string;
  assignedToName: string | null;
  systemName: string;
  stage: string;
  problem: string;
  expectedSolution: string;
  expectedDate: string;
  status: (typeof STATUSES)[number];
  resolvedAt: string | null;
  createdAt: string;
}

export interface NewTicket {
  reportedById?: string;
  systemName: string;
  stage: string;
  problem: string;
  expectedSolution: string;
  expectedDate: string;
}

export const createTicket = (data: NewTicket) => api.post('/queries', data);

export const updateTicket = (id: string, data: { status?: string; assignedToId?: string }) =>
  api.patch(`/queries/${id}`, data);

export const useTickets = (scope: 'mine' | 'all') => {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['support-queries', user?.id, scope],
    queryFn: async () => (await api.get('/queries', { params: { scope } })).data.data as Ticket[],
  });
};

export const useAssignableUsers = () =>
  useQuery({
    queryKey: ['support-queries', 'users'],
    queryFn: async () => (await api.get('/user/list')).data.data as { id: string; name: string }[],
    staleTime: 5 * 60 * 1000,
  });

export const useIsQueryAdmin = () => {
  const { user } = useAuth();
  return user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
};
