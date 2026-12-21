export async function onRequest({ request, env }) {
  if (!env.API_ORIGIN) {
    return Response.json({ message: "API_ORIGIN is not configured for this Cloudflare Pages deployment." }, { status: 503 });
  }

  const requestUrl = new URL(request.url);
  const apiUrl = new URL(`${requestUrl.pathname}${requestUrl.search}`, env.API_ORIGIN);
  return fetch(new Request(apiUrl, request));
}
