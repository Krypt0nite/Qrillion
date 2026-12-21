import { submitAnswer } from '@/lib/game';
import { ok, body, submitSchema, requireUser, isResponse, rateLimit, tooMany, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;

    // Attempts are unlimited by design, but not unlimited per second: without
    // this a script could walk the whole answer pool inside one round.
    const limit = await rateLimit(`submit:${user.id}`, 40, 20_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);

    const parsed = await body(req, submitSchema);
    if (parsed instanceof Response) return parsed;

    const result = await submitAnswer(
      user.id, parsed.gameId, parsed.index, parsed.answer, parsed.confirmedSuggestion,
    );
    return ok(result);
  } catch (e) {
    return serverError(e);
  }
}
