import { z } from 'zod';
import { createMatch } from '@/lib/arena';
import { ok, body, requireUser, isResponse, rateLimit, tooMany, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const schema = z.object({
  topic: z.enum(['chemistry', 'physics', 'quantum', 'mathematics', 'astronomy', 'curiosities']).optional(),
});

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    const limit = await rateLimit(`arena-create:${user.id}`, 10, 10 * 60_000);
    if (!limit.allowed) return tooMany(limit.retryAfterMs);
    const parsed = await body(req, schema);
    if (parsed instanceof Response) return parsed;
    return ok(await createMatch(user.id, parsed.topic));
  } catch (e) {
    return serverError(e);
  }
}
