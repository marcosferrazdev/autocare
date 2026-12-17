import { NextResponse } from "next/server";
import { beginGoogle, origin } from "@/lib/google-oauth";
import { verifyLoginChallenge } from "@/lib/login-verification";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== origin) return new NextResponse(null, { status: 403 });
  const form = await request.formData().catch(() => null);
  if (!(await verifyLoginChallenge(form?.get("captchaToken")))) {
    return NextResponse.redirect(origin + "/login?google=verificacao", 303);
  }
  return beginGoogle(null);
}
