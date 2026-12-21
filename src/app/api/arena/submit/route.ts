import { z } from 'zod';
import { submitArenaAnswer } from '@/lib/arena';
import { ok, body, requireUser, isResponse, rateLimit, tooMany, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  matchId: z.string().min(1).max(64),
  answer: z.string().max(200),
  confirmedSuggestion: z.string().max(200).optional(),
  // Which round the player thinks they are answering. The server discards a
  // late answer rather than applying it to the question that replaced it.
  round: z.number().int().min(0).max(49).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    const limit = await rateLimit(`arena-submit:${user.id}`, 40, 20_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);
    const parsed = await body(req, schema);
    if (parsed instanceof Response) return parsed;
    return ok(await submitArenaAnswer(
      user.id, parsed.matchId, parsed.answer, parsed.confirmedSuggestion, parsed.round,
    ));
  } catch (e) {
    return serverError(e);
  }
}
