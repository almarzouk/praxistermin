'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useProblemMessage, useToast } from '@/components/ui';
import { api } from './api';
import type { AppointmentType, Location, Practitioner, Room } from './types';

const long = { staleTime: 5 * 60_000 };
export const usePractitioners = () => useQuery({ queryKey: ['practitioners'], queryFn: () => api<Practitioner[]>('/practitioners'), ...long });
export const useTypes = () => useQuery({ queryKey: ['appointment-types'], queryFn: () => api<AppointmentType[]>('/appointment-types'), ...long });
export const useRooms = () => useQuery({ queryKey: ['rooms'], queryFn: () => api<Room[]>('/rooms'), ...long });
export const useLocations = () => useQuery({ queryKey: ['locations'], queryFn: () => api<Location[]>('/locations'), ...long });

export const drName = (d?: { title: string; firstName: string; lastName: string }) => (d ? `${d.title} ${d.firstName} ${d.lastName}`.trim() : '');

/** "Dr. Lindner" for lanes and charts, the full name for people without a title. */
export const drShort = (d: { title: string; firstName: string; lastName: string }) => (d.title ? `${d.title.replace(' med.', '')} ${d.lastName}` : `${d.firstName} ${d.lastName}`);

/** Mutation with the usual toast on success and a translated problem on error. */
export function useAction<TVars = void, TRes = unknown>(fn: (v: TVars) => Promise<TRes>, opts: { success?: string; invalidate?: unknown[][]; onSuccess?: (r: TRes, v: TVars) => void } = {}) {
  const qc = useQueryClient();
  const toast = useToast();
  const msg = useProblemMessage();
  const t = useTranslations('common');
  return useMutation({
    mutationFn: fn,
    // Returning the refetch keeps the mutation pending until fresh data is in,
    // so optimistic UI that reads `variables` never flickers back.
    onSuccess: async (r, v) => {
      toast(opts.success ?? t('saved'));
      opts.onSuccess?.(r, v);
      await Promise.all((opts.invalidate ?? []).map((k) => qc.invalidateQueries({ queryKey: k })));
    },
    onError: (e) => toast(msg(e), 'error'),
  });
}
