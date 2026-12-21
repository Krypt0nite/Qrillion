import { destroySession } from '@/lib/auth';
import { ok, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    await destroySession();
    return ok({ signedOut: true });
  } catch (e) {
    return serverError(e);
  }
}
