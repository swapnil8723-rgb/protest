// The Cloudflare Worker for protesttracker.online. Pages, maps and images are static
// assets (dist/) served by Cloudflare without running this code; only /api/*
// (run_worker_first) and URLs with no file behind them (missing.ts) get here. The hourly Cron Trigger runs the pipeline backup.
import { missing } from './missing.ts';
import * as inbox from './inbox.ts';
import * as promo from './promo.ts';
import * as report from './report.ts';
import { tick } from './tick.ts';
import type { Env, ExecutionContext } from './types.ts';

const methodNotAllowed = () =>
  new Response(JSON.stringify({ error: 'method not allowed' }), { status: 405, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/report') {
      if (request.method === 'POST') return report.POST(request, env);
      if (request.method === 'GET') return report.GET();
      return methodNotAllowed();
    }
    if (pathname === '/api/inbox') {
      if (request.method === 'GET') return inbox.GET(request, env);
      if (request.method === 'DELETE') return inbox.DELETE(request, env);
      return methodNotAllowed();
    }
    if (pathname === '/api/promo') {
      if (request.method === 'POST') return promo.POST(request, env);
      return methodNotAllowed();
    }
    // No file matched (or an unknown /api/ path): an old link to a removed page, or a 404.
    return missing(request, env);
  },

  async scheduled(_event: unknown, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(tick(env).then((r) => console.log('tick', JSON.stringify(r)), (e) => console.log('tick failed', (e as Error).message)));
  },
};
