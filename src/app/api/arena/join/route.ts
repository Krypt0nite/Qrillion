import { z } from 'zod';
import { joinMatch } from '@/lib/arena';
import { ok, body, requireUser, isResponse, rateLimit, tooMany, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Six characters from a 31-letter alphabet. The pattern is enforced here so a
// brute-force sweep of codes is rate limited rather than merely slow.
const schema = z.object({ code: z.string().trim().min(4).max(12) });

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    const limit = await rateLimit(`arena-join:${user.id}`, 30, 5 * 60_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);
    const parsed = await body(req, schema);
    if (parsed instanceof Response) return parsed;
    return ok(await joinMatch(user.id, parsed.code));
  } catch (e) {
    return serverError(e);
  }
}
