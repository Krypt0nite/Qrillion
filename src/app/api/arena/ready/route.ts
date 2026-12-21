import { z } from 'zod';
import { setReady } from '@/lib/arena';
import { ok, body, requireUser, isResponse, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({ matchId: z.string().min(1).max(64), ready: z.boolean() });

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    const parsed = await body(req, schema);
    if (parsed instanceof Response) return parsed;
    await setReady(user.id, parsed.matchId, parsed.ready);
    return ok({ ready: parsed.ready });
  } catch (e) {
    return serverError(e);
  }
}
