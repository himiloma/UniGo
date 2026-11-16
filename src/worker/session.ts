// Session cookie -> user. The cookie is httpOnly and lasts 30 days.
import type { MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { SESSION_DAYS } from '../shared/constants';
import type { Role, User } from '../shared/types';
import type { Db } from './db';
import { iso, type AppEnv, type Ctx } from './http';

const COOKIE = 'unigo_session';
const SESSION_MS = SESSION_DAYS * 86_400_000;

export interface UserRow {
  id: string;
  email: string;
  role: Role;
  display_name: string | null;
  starting_point_id: string;
  created_at: number;
}

export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    displayName: row.display_name,
    startingPointId: row.starting_point_id,
    createdAt: iso(row.created_at),
  };
}

export function findUser(db: Db, id: string): User | null {
  const row = db.get<UserRow>('SELECT * FROM users WHERE id = ?', id);
  return row ? toUser(row) : null;
}

/** Sets c.var.user (or null). Never rejects: guards live in requireUser / requireHku. */
export const sessionMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, COOKIE);
  const row = token
    ? c.get('db').get<UserRow>(
        'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ?',
        token, c.get('now'),
      )
    : undefined;
  c.set('user', row ? toUser(row) : null);
  await next();
};

export function startSession(c: Ctx, userId: string): void {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  const now = c.get('now');
  c.get('db').run('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', token, userId, now, now + SESSION_MS);
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_MS / 1000,
  });
}

export function endSession(c: Ctx): void {
  const token = getCookie(c, COOKIE);
  if (token) c.get('db').run('DELETE FROM sessions WHERE token = ?', token);
  deleteCookie(c, COOKIE, { path: '/' });
}
