import { gameSummary } from '@/lib/game';
import { ok, fail, requireUser, isResponse, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    const gameId = new URL(req.url).searchParams.get('gameId');
    if (!gameId) return fail('gameId is required.', 400);
    return ok(await gameSummary(user.id, gameId));
  } catch (e) {
    return serverError(e);
  }
}
