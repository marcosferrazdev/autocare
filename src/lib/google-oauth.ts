import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const origin = 'https://rodanexo.frazlab.com.br';
export const redirectUri = origin + '/api/auth/google/callback';
export const errorPath = origin + '/login/google-error';
const cookieName = '__Host-rodanexo-google';

type OAuthFlow = { state: string; verifier: string; userId: string | null; googleEmail: string | null };

export async function beginGoogle(userId: string | null, googleEmail: string | null = null) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) return NextResponse.redirect(errorPath, 303);
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const store = await cookies();
  store.set(cookieName, JSON.stringify({ state, verifier, userId, googleEmail }), {
    httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600,
  });
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code',
    scope: 'openid email profile', state, code_challenge: challenge, code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return NextResponse.redirect(url, 303);
}

export async function takeGoogleFlow(state: string): Promise<OAuthFlow | null> {
  const store = await cookies();
  const value = store.get(cookieName)?.value;
  if (!value) return null;
  const flow: OAuthFlow = JSON.parse(value);
  if (flow.state !== state) return null;
  store.set(cookieName, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return flow;
}

export async function googleIdentity(code: string, verifier: string) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const exchange = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({
      code, client_id: clientId, client_secret: clientSecret, code_verifier: verifier,
      redirect_uri: redirectUri, grant_type: 'authorization_code',
    }),
  });
  if (!exchange.ok) return null;
  const { access_token } = await exchange.json();
  if (typeof access_token !== 'string' || !access_token) return null;
  const profile = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: 'Bearer ' + access_token }, redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!profile.ok) return null;
  const { sub, email, email_verified, picture } = await profile.json();
  if (typeof sub !== 'string' || !sub || typeof email !== 'string' || email_verified !== true) return null;
  return { sub, email: email.toLowerCase(), avatarUrl: googleAvatarUrl(picture) };
}

function googleAvatarUrl(picture: unknown) {
  if (typeof picture !== 'string' || picture.length > 2048) return null;
  try {
    const url = new URL(picture);
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        !url.hostname.endsWith('.googleusercontent.com')) return null;
    return url.href;
  } catch {
    return null;
  }
}
