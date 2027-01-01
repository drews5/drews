// Cloudflare Pages worker, routed only at /api/logo (see _routes.json in scripts/cinema-cloudflare.mjs).
// Relays one title logo by IMDb id with a valid permission header so Cinema can tell whether it is dark.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/logo') return env.ASSETS.fetch(request);
    const id = url.searchParams.get('id') || '';
    if (!/^tt\d{5,10}$/.test(id)) return new Response('Bad id', {status: 400});
    const logo = await fetch(`https://images.metahub.space/logo/medium/${id}/img`, {cf: {cacheEverything: true, cacheTtl: 604800}});
    const type = logo.headers.get('content-type') || '';
    if (!logo.ok || !type.startsWith('image/')) return new Response('Not found', {status: 404});
    return new Response(logo.body, {headers: {'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=604800'}});
  }
};
