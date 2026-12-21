import { currentUser } from '@/lib/auth';
import { levelProgress } from '@/lib/progression';
import { ok, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return ok({ user: null });
    return ok({ user: { ...user, progress: levelProgress(user.xp) } });
  } catch (e) {
    return serverError(e);
  }
}
