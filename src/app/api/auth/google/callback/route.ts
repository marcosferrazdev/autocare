import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, setAuthCookie, signToken } from '@/lib/auth';
import { errorPath, googleIdentity, origin, takeGoogleFlow } from '@/lib/google-oauth';
import prisma from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  const state = request.nextUrl.searchParams.get('state');
  if (!code || !state) return NextResponse.redirect(errorPath);
  try {
    const flow = await takeGoogleFlow(state);
    if (!flow) return NextResponse.redirect(errorPath);
    const identity = await googleIdentity(code, flow.verifier);
    if (!identity) return NextResponse.redirect(errorPath);

    if (flow.userId) {
      const account = await getAuthenticatedUser();
      if (account?.id !== flow.userId || flow.googleEmail !== identity.email) {
        return NextResponse.redirect(errorPath);
      }
      // A sessão atual comprova a conta local. O sub do Google identifica a conta vinculada.
      const result = await prisma.user.updateMany({
        where: { id: account.id, email: account.email, OR: [{ googleSubject: null }, { googleSubject: identity.sub }] },
        data: { googleSubject: identity.sub, ...(identity.avatarUrl && { googleAvatarUrl: identity.avatarUrl }) },
      });
      if (result.count !== 1) return NextResponse.redirect(errorPath);
    } else {
      const account = await prisma.user.findUnique({
        where: { googleSubject: identity.sub }, select: { id: true, email: true, googleAvatarUrl: true },
      });
      if (!account) return NextResponse.redirect(errorPath);
      if (identity.avatarUrl && identity.avatarUrl !== account.googleAvatarUrl) {
        await prisma.user.update({ where: { id: account.id }, data: { googleAvatarUrl: identity.avatarUrl } });
      }
      await setAuthCookie(signToken({ userId: account.id, email: account.email }));
    }
    return NextResponse.redirect(origin + '/dashboard');
  } catch {
    return NextResponse.redirect(errorPath);
  }
}
