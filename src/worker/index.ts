// Worker entry. Static assets (the SPA) are served by the assets binding; only /api/* reaches
// this code (see run_worker_first in wrangler.jsonc). Every API request is forwarded to the
// single Durable Object instance that owns all data.
import { Hono } from 'hono';
import type { Env } from './http';

export { UniGoDO } from './do';

const app = new Hono<{ Bindings: Env }>();

app.all('/api/*', (c) => {
  const stub = c.env.UNIGO_DO.get(c.env.UNIGO_DO.idFromName('main'));
  return stub.fetch(c.req.raw);
});

// Anything else that slips through goes to the static assets / SPA fallback.
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
