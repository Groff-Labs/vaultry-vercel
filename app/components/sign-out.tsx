import { withBase } from '@/lib/base-path';
import { hasSession } from '@/lib/session';

/**
 * "Sign out", only for a signed-in session. It reads the session cookie, so
 * it renders inside <Suspense> and the rest of the header stays in the
 * prerendered shell. A plain form POST to /api/logout: it works without
 * JavaScript, and the route clears the cookie, logs snap.logout and sends
 * the person to /login.
 */
export async function SignOut() {
  if (!(await hasSession())) return null;
  return (
    <form action={withBase('/api/logout')} method="post">
      <button
        type="submit"
        className="whitespace-nowrap rounded-lg px-1.5 py-1.5 text-sm font-medium text-text-primary transition-colors hover:bg-bg-tertiary sm:px-2.5"
      >
        Sign out
      </button>
    </form>
  );
}
