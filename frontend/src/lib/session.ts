'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback } from 'react';
import { api } from './api';
import type { Me, Role } from './types';

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api<Me>('/me'), staleTime: 5 * 60_000 });
}

export function useLogout() {
  const qc = useQueryClient();
  const router = useRouter();
  return useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }, [qc, router]);
}

/** UI hint only: the API enforces every permission itself. */
export const can = {
  manageSettings: (r?: Role) => r === 'admin',
  book: (r?: Role) => r === 'admin' || r === 'mfa',
  reports: (r?: Role) => r === 'admin',
  privacy: (r?: Role) => r === 'admin',
  recall: (r?: Role) => r === 'admin',
  communication: (r?: Role) => r === 'admin' || r === 'mfa',
};
