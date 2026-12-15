import { redirect } from 'next/navigation';
import { hasSession } from '@/lib/session';

/** Renders its children only for a signed-in session. Reads cookies, so it must sit inside <Suspense>. */
export async function SessionGate({ children }: { children: React.ReactNode }) {
  if (!(await hasSession())) redirect('/login');
  return <>{children}</>;
}
