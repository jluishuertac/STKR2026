// supabase/functions/_shared/cors.ts
// CORS estricto — solo dominios permitidos

const ALLOWED_ORIGINS = new Set([
  'https://sktr26.pages.dev',
  'https://stkr26.com',
]);

export function getAllowedOrigin(req: Request): string {
  const origin = req.headers.get('Origin') || '';
  if (ALLOWED_ORIGINS.has(origin)) return origin;
  if (/^https:\/\/[a-z0-9-]+\.sktr26\.pages\.dev$/.test(origin)) return origin;
  return 'https://sktr26.pages.dev';
}

export function buildCorsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': getAllowedOrigin(req),
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-turnstile-token, x-idempotency-key',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Access-Control-Allow-Credentials': 'true',
    Vary: 'Origin',
  };
}

export function handleCors(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: buildCorsHeaders(req) });
  }
  return null;
}

export function jsonResponse(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...buildCorsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

export function okResponse(req: Request, data: Record<string, unknown> = {}): Response {
  return jsonResponse(req, { success: true, ...data }, 200);
}

export function errorResponse(
  req: Request,
  message: string,
  status = 400,
  extra: Record<string, unknown> = {}
): Response {
  return jsonResponse(req, { success: false, error: message, ...extra }, status);
}

export async function withCors(
  req: Request,
  handler: () => Promise<Response>
): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;
  try {
    return await handler();
  } catch (e) {
    console.error('[unhandled]', e);
    return errorResponse(req, (e as Error).message || 'Error interno', 500);
  }
}
