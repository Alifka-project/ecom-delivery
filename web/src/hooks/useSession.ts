import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Session } from '@/lib/types';
import { useAuth } from '@/store/auth';

/** Refreshes the signed-in user's session (profile, store, rider profile) and keeps the auth store in sync. */
export function useSessionRefresh() {
  const token = useAuth((s) => s.token);
  const q = useQuery({ queryKey: ['me', token], queryFn: () => api.get<Session>('/auth/me'), enabled: !!token, staleTime: 60_000 });
  useEffect(() => {
    if (q.data) useAuth.getState().setSession(q.data);
  }, [q.data]);
  return q;
}

export async function reloadSession() {
  const s = await api.get<Session>('/auth/me');
  useAuth.getState().setSession(s);
  return s;
}
