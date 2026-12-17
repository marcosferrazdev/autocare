export async function verifyLoginChallenge(token: unknown) {
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) return false;
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true && result.hostname === "rodanexo.frazlab.com.br" && result.action === "auth";
  } catch {
    return false;
  }
}
