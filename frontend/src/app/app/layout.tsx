import type { Metadata } from 'next';
import { StaffShell } from '@/components/staff-shell';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <StaffShell>{children}</StaffShell>;
}
