import { openLobbies } from '@/lib/arena';
import { ok, requireUser, isResponse, serverError } from '@/lib/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireUser();
    if (isResponse(user)) return user;
    return ok({ lobbies: await openLobbies() });
  } catch (e) {
    return serverError(e);
  }
}
