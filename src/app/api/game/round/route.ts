import { serveRound } from '@/lib/game';
import { ok, body, roundSchema, requireUser, isResponse, rateLimit, tooMany, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST, not GET, because serving a round has a side effect: it starts the
 * server-side clock. A GET would be cacheable and retried by intermediaries.
 */
export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;

    const limit = await rateLimit(`round:${user.id}`, 120, 60_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);

    const parsed = await body(req, roundSchema);
    if (parsed instanceof Response) return parsed;

    return ok(await serveRound(user.id, parsed.gameId, parsed.index));
  } catch (e) {
    return serverError(e);
  }
}
