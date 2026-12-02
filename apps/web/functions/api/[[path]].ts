/**
 * Pages Function: todo `/api/*` del front va a la API en Render (mismo origen, así la cookie de
 * sesión es de primera parte). Manda el secreto del proxy y la IP real del cliente (D44), y guarda
 * en la caché del borde las respuestas públicas (`Cache-Control: public`, por ejemplo la página
 * de un negocio) por lo que diga la API.
 */
interface Env {
  API_ORIGIN: string;
  PROXY_SECRET: string;
}

interface Context {
  request: Request;
  env: Env;
  waitUntil(promise: Promise<unknown>): void;
}

const hopHeaders = ['x-proxy-secret', 'x-client-ip', 'x-forwarded-for', 'host'];

export async function onRequest({ request, env, waitUntil }: Context): Promise<Response> {
  const url = new URL(request.url);
  const target = new URL(url.pathname + url.search, env.API_ORIGIN);
  const cacheable = request.method === 'GET';
  // La caché del borde de Cloudflare (`caches.default` no está en los tipos del DOM).
  const edgeCache = (caches as unknown as { default: Cache }).default;

  if (cacheable) {
    const hit = await edgeCache.match(request);
    if (hit) return hit;
  }

  const headers = new Headers(request.headers);
  for (const name of hopHeaders) headers.delete(name);
  headers.set('X-Proxy-Secret', env.PROXY_SECRET);
  const clientIp = request.headers.get('CF-Connecting-IP');
  if (clientIp) headers.set('X-Client-IP', clientIp);

  const response = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    redirect: 'manual',
  });

  const cacheControl = response.headers.get('Cache-Control') ?? '';
  if (
    cacheable &&
    response.ok &&
    /\bpublic\b/.test(cacheControl) &&
    !response.headers.has('Set-Cookie')
  ) {
    waitUntil(edgeCache.put(request, response.clone()));
  }
  return response;
}
