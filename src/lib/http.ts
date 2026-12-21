import "server-only";

/** Small helpers shared by the route handlers. */

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function errorJson(status: number, error: string, extra: Record<string, unknown> = {}): Response {
  return json({ ok: false, error, ...extra }, status);
}

const MAX_BODY_BYTES = 256 * 1024;

/** Reads a JSON body with a size cap. Returns null when the body is missing, too large, or not JSON. */
export async function readJson(request: Request): Promise<unknown | null> {
  try {
    const text = await request.text();
    if (!text || Buffer.byteLength(text) > MAX_BODY_BYTES) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Accepts `Authorization: Bearer <token>` or the `x-kc-webhook-secret` header. */
export function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (header?.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return request.headers.get("x-kc-webhook-secret");
}
