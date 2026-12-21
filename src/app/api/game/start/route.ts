import { startGame } from '@/lib/game';
import { ok, body, startSchema, requireUser, isResponse, rateLimit, tooMany, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;

    const limit = await rateLimit(`start:${user.id}`, 30, 60_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);

    const parsed = await body(req, startSchema);
    if (parsed instanceof Response) return parsed;

    const result = await startGame(user.id, parsed.mode, parsed.topic);
    return ok(result);
  } catch (e) {
    return serverError(e);
  }
}
