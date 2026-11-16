// The single Durable Object: owns the SQLite database and serves the whole HTTP API.
import { DurableObject } from 'cloudflare:workers';
import { Hono } from 'hono';
import { Db, migrate, seedIfEmpty } from './db';
import { ApiError, type AppEnv, type Env } from './http';
import { sessionMiddleware } from './session';
import { auth } from './routes/auth';
import { campus } from './routes/campus';
import { reports } from './routes/reports';
import { rewards } from './routes/rewards';
import { wallet } from './routes/wallet';
import { beyond } from './routes/beyond';
import { staff } from './routes/staff';
import { demo } from './routes/demo';
import { pair } from './routes/pair';

/** Local tests can move the clock of one request (ms since the epoch); see TEST_CLOCK in http.ts. */
const TEST_NOW_HEADER = 'X-UniGo-Test-Now';

function requestTime(testNow: string | undefined): number {
  const ms = Number(testNow);
  return testNow && Number.isFinite(ms) ? ms : Date.now();
}

function buildApp(db: Db) {
  const app = new Hono<AppEnv>().basePath('/api');

  app.use('*', async (c, next) => {
    c.set('db', db);
    c.set('now', requestTime(c.env.TEST_CLOCK === '1' ? c.req.header(TEST_NOW_HEADER) : undefined));
    await next();
    c.header('Cache-Control', 'no-store');
  });
  app.use('*', sessionMiddleware);

  for (const routes of [auth, campus, reports, rewards, wallet, beyond, staff, demo, pair]) app.route('/', routes);

  app.notFound((c) => c.json(new ApiError('NOT_FOUND', `No such endpoint: ${c.req.method} ${c.req.path}`).toBody(), 404));
  app.onError((err, c) => {
    if (err instanceof ApiError) return c.json(err.toBody(), err.status);
    console.error(err);
    return c.json(new ApiError('INTERNAL', 'Something went wrong on our side').toBody(), 500);
  });
  return app;
}

export class UniGoDO extends DurableObject<Env> {
  private readonly app: ReturnType<typeof buildApp>;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const db = new Db(ctx.storage);
    migrate(db);
    seedIfEmpty(db, Date.now());
    this.app = buildApp(db);
  }

  fetch(request: Request): Response | Promise<Response> {
    return this.app.fetch(request, this.env);
  }
}
