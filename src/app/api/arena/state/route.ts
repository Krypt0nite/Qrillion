import { matchState } from '@/lib/arena';
import { ok, fail, requireUser, isResponse, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * The poll endpoint. Deliberately cheap and deliberately the only way the
 * match advances: reading the state is what moves a finished round on.
 */
export async function GET(req: Request) {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    const matchId = new URL(req.url).searchParams.get('matchId');
    if (!matchId) return fail('matchId is required.', 400);
    return ok(await matchState(user.id, matchId));
  } catch (e) {
    return serverError(e);
  }
}
