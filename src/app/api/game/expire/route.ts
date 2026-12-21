import { expireRound } from '@/lib/game';
import { ok, body, roundSchema, requireUser, isResponse, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    const parsed = await body(req, roundSchema);
    if (parsed instanceof Response) return parsed;
    return ok(await expireRound(user.id, parsed.gameId, parsed.index));
  } catch (e) {
    return serverError(e);
  }
}
