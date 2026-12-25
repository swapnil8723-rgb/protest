// A URL with no file behind it (wrangler.jsonc: not_found_handling "none", so only misses run
// code; pages that exist are still free static requests). Keeps every old link alive:
//   /<lang>/p/<slug>        translation never made or taken down (pipeline/trim.ts) → /p/<slug>
//   /cards/<slug>-story.png story image dropped once an event is quiet → its share image
// Anything else gets the site's own 404 page.
import type { Env } from './types.ts';

const TRANSLATED = /^\/(?:es|fr|de|it|pt|nl)(\/p\/[a-z0-9-]+)\/?$/;
const STORY_IMAGE = /^(\/cards\/[a-z0-9-]+)-story\.png$/;

export async function missing(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const asset = (path: string, method = 'GET') => env.ASSETS.fetch(new Request(new URL(path, url), { method, redirect: 'manual' }));
  const page = TRANSLATED.exec(url.pathname)?.[1];
  const card = STORY_IMAGE.exec(url.pathname)?.[1];
  const to = page ?? (card && `${card}-og.png`);
  if (to) {
    const found = await asset(to, 'HEAD');
    // 200: the page is there. 3xx: it moved on (merged into another event); follow that in one hop.
    const next = found.status === 200 ? to : found.status >= 300 && found.status < 400 ? found.headers.get('location') : null;
    if (next) return new Response(null, { status: 308, headers: { location: new URL(next, url).pathname + url.search, 'cache-control': 'public, max-age=3600' } });
  }
  const body = await asset('/404');
  return new Response(request.method === 'HEAD' ? null : body.body, { status: 404, headers: body.headers });
}
