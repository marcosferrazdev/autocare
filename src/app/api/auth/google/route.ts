import { NextRequest, NextResponse } from 'next/server';
import { comparePassword, getAuthenticatedUser } from '@/lib/auth';
import { beginGoogle, errorPath, origin } from '@/lib/google-oauth';
import prisma from '@/lib/prisma';

const retryAfter = new Map<string, number>();
const passwordCheckInterval = 3_000;

export async function GET() {
  return NextResponse.redirect(origin + '/login', 303);
}

export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== origin) return new NextResponse(null, { status: 403 });
  const user = await getAuthenticatedUser();
  if (!user) return NextResponse.redirect(origin + '/login', 303);
  const account = await prisma.user.findUnique({
    where: { id: user.id }, select: { passwordHash: true },
  });
  if (!account) return NextResponse.redirect(origin + '/login', 303);

  const now = Date.now();
  for (const [id, until] of retryAfter) {
    if (until <= now) retryAfter.delete(id);
  }
  if (retryAfter.has(user.id)) return NextResponse.redirect(errorPath, 303);
  retryAfter.set(user.id, now + passwordCheckInterval);

  const form = await request.formData();
  const password = form.get('password');
  const email = form.get('googleEmail');
  if (typeof password !== 'string' || !password || password.length > 200 ||
      typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email.trim()) ||
      !(await comparePassword(password, account.passwordHash))) {
    return NextResponse.redirect(errorPath, 303);
  }
  return beginGoogle(user.id, email.trim().toLowerCase());
}
