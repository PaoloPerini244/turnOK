/**
 * El sitio vive en `turnok.paoloperini.dev` (D56). Lo que llega a `turnok.pages.dev` (enlaces de
 * mails viejos, el README de antes) se redirige con la misma ruta: la API solo acepta pedidos del
 * origen de `APP_URL`. Las vistas previas (`<hash>.turnok.pages.dev`) quedan como están. 308 para
 * que un POST siga siendo POST.
 */
const oldHost = 'turnok.pages.dev';
const newHost = 'turnok.paoloperini.dev';

interface Context {
  request: Request;
  next(): Promise<Response>;
}

export function onRequest({ request, next }: Context): Promise<Response> | Response {
  const url = new URL(request.url);
  if (url.hostname !== oldHost) return next();
  url.hostname = newHost;
  return Response.redirect(url.toString(), 308);
}
