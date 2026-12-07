'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import type { Insurance } from './types';

export interface PublicInfo {
  practice: { slug: string; name: string; specialty: string; street: string; zip: string; city: string; phone: string | null; email: string | null; website: string | null };
  locations: { id: string; name: string; street: string; zip: string; city: string; phone: string | null }[];
  appointmentTypes: {
    id: string;
    name: string;
    nameEn: string;
    description: string;
    category: string;
    durationMinutes: number;
    insuranceTypes: Insurance[];
    allowNewPatients: boolean;
    allowExistingPatients: boolean;
    minLeadMinutes: number;
    maxDaysAhead: number;
    cancelDeadlineHours: number;
    practitionerIds: string[];
  }[];
  practitioners: { id: string; title: string; firstName: string; lastName: string; specialty: string; color: string; locationId: string }[];
  consentTexts: { id: string; purpose: 'reminder' | 'recall' | 'privacy_notice'; channel: 'email' | 'sms' | null; version: number; body: string; bodyEn: string }[];
}

export function usePublicPractice(slug: string) {
  return useQuery({ queryKey: ['public', slug], queryFn: () => api<PublicInfo>(`/public/practices/${slug}`), staleTime: 5 * 60_000 });
}

export const doctorName = (d: { title: string; firstName: string; lastName: string }) => `${d.title} ${d.firstName} ${d.lastName}`.trim();
