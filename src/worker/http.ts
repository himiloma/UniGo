// Shared HTTP plumbing for route modules: env types, the error shape, auth guards, body parsing.
import type { Context, Hono } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { ApiErrorBody, ErrorCode, User } from '../shared/types';
import { LOCKED_MESSAGE } from '../shared/constants';
import type { Db } from './db';

export interface Env {
  ASSETS: Fetcher;
  UNIGO_DO: DurableObjectNamespace;
  /** "1" only in local dev (`npm run dev:api`): lets tests set the request clock with a header. Never set in production. */
  TEST_CLOCK?: string;
}

/** Hono environment inside the Durable Object. */
export interface AppEnv {
  Bindings: Env;
  Variables: {
    db: Db;
    /** Request time in ms; use this instead of Date.now() so one request has one clock. */
    now: number;
    /** Signed-in user from the session cookie, or null. */
    user: User | null;
  };
}
export type App = Hono<AppEnv>;
export type Ctx = Context<AppEnv>;

const STATUS: Record<ErrorCode, ContentfulStatusCode> = {
  BAD_REQUEST: 400,
  INVALID_CODE: 400,
  CODE_EXPIRED: 400,
  UNAUTHENTICATED: 401,
  INVALID_PIN: 401,
  HKU_ONLY: 403,
  NOT_FOUND: 404,
  REPORT_TOO_SOON: 409,
  INSUFFICIENT_POINTS: 409,
  REWARD_LIMIT: 409,
  ALREADY_CLAIMED: 409,
  OFFER_ENDED: 409,
  ITEM_EXPIRED: 409,
  TOO_MANY_ATTEMPTS: 429,
  PAIR_CODE_IN_USE: 409,
  PAIR_GONE: 410,
  INTERNAL: 500,
  NOT_IMPLEMENTED: 501,
};

type Details = NonNullable<ApiErrorBody['error']['details']>;

/** Throw this from any handler; the app turns it into `{ error: { code, message } }`. */
export class ApiError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly details?: Details) {
    super(message);
  }
  get status(): ContentfulStatusCode {
    return STATUS[this.code];
  }
  toBody(): ApiErrorBody {
    return { error: { code: this.code, message: this.message, ...(this.details ? { details: this.details } : {}) } };
  }
}

export const badRequest = (message: string) => new ApiError('BAD_REQUEST', message);
export const notFound = (what: string) => new ApiError('NOT_FOUND', `${what} not found`);
export const notImplemented = () => new ApiError('NOT_IMPLEMENTED', 'This endpoint is not implemented yet');

/** Any signed-in user (HKU or guest). */
export function requireUser(c: Ctx): User {
  const user = c.get('user');
  if (!user) throw new ApiError('UNAUTHENTICATED', 'Sign in to continue');
  return user;
}

/** HKU members only. */
export function requireHku(c: Ctx): User {
  const user = requireUser(c);
  if (user.role !== 'hku') throw new ApiError('HKU_ONLY', LOCKED_MESSAGE);
  return user;
}

/** Parse a JSON object body; an empty body yields {}. Throws BAD_REQUEST on anything else. */
export async function readJson<T extends object>(c: Ctx): Promise<Partial<T>> {
  const text = await c.req.text();
  if (!text.trim()) return {};
  try {
    const body: unknown = JSON.parse(text);
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Partial<T>;
  } catch {
    /* fall through */
  }
  throw badRequest('Request body must be a JSON object');
}

export const iso = (ms: number) => new Date(ms).toISOString();
