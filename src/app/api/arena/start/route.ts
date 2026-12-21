import { z } from 'zod';
import { startMatch } from '@/lib/arena';
import { ok, body, requireUser, isResponse, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ matchId: z.string().min(1).max(64) });

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    const parsed = await body(req, schema);
    if (parsed instanceof Response) return parsed;
    await startMatch(user.id, parsed.matchId);
    return ok({ started: true });
  } catch (e) {
    return serverError(e);
  }
}
