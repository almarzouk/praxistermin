'use client';

import { StartPage } from '@/components/start/start-page';
import { useMe } from '@/lib/session';

export default function DashboardPage() {
  const me = useMe();
  return me.data ? <StartPage me={me.data} /> : null;
}
