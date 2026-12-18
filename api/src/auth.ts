// 社員登録・ログイン（Workers の Web Crypto だけで動く。Node.js の機能は使わない）
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { sign, verify } from 'hono/jwt';
import { z } from 'zod';
import type { PublicUser, UserRecord } from '../../shared/types';

export type AuthBindings = {
  DB: D1Database;
  SESSION_SECRET: string; // `wrangler secret put SESSION_SECRET` で設定（32文字以上のランダムな文字列）
  ALLOWED_EMAIL_DOMAINS?: string; // 例: "japan-service.co.jp"（カンマ区切り）。設定すると、そのドメインのメールだけ登録できる
};
export type AuthVariables = { userId: string };

const COOKIE = 'tabi_session';
const ITER = 100_000; // Workers の PBKDF2 の上限
const DAY = 60 * 60 * 24;

/* ---------- パスワードのハッシュ化（PBKDF2-SHA256） ---------- */

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pbkdf2(password: string, salt: Uint8Array, iter: number): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64url(salt)}$${b64url(await pbkdf2(password, salt, ITER))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algo, iter, salt, hash] = stored.split('$');
  if (algo !== 'pbkdf2' || !iter || !salt || !hash) return false;
  const got = new Uint8Array(await pbkdf2(password, fromB64url(salt), Number(iter)));
  const want = fromB64url(hash);
  if (got.length !== want.length) return false;
  let diff = 0; // 比べる時間が答えによって変わらないようにする
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}

/* ---------- 入力チェック ---------- */

const kana = z
  .string()
  .trim()
  .min(1, 'カタカナで入力してください')
  .max(40)
  .regex(/^[ァ-ヶー\s]+$/, 'カタカナで入力してください');
const registerSchema = z.object({
  last_name: z.string().trim().min(1, '姓を入力してください').max(40),
  first_name: z.string().trim().min(1, '名を入力してください').max(40),
  last_name_kana: kana,
  first_name_kana: kana,
  email: z.string().trim().toLowerCase().email('メールアドレスの形が正しくありません').max(200),
  password: z.string().min(8, 'パスワードは8文字以上にしてください').max(200),
});
const loginSchema = z.object({
  login: z.string().trim().min(1).max(200),
  password: z.string().min(1).max(200),
  remember: z.boolean(),
});

const USER_COLUMNS =
  'id, name, role, email, employee_code, last_name, first_name, last_name_kana, first_name_kana, created_at';

/* ---------- ログイン状態（署名付きの Cookie） ---------- */

async function startSession<E extends { Bindings: AuthBindings }>(c: Context<E>, userId: string, remember: boolean) {
  const maxAge = remember ? 30 * DAY : DAY;
  const token = await sign({ sub: userId, exp: Math.floor(Date.now() / 1000) + maxAge }, c.env.SESSION_SECRET, 'HS256');
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'None', // 画面（Pages）と API（Workers）のドメインが違うため
    path: '/',
    ...(remember ? { maxAge } : {}),
  });
}

/** ログインしていない呼び出しを止める */
export const requireAuth: MiddlewareHandler<{ Bindings: AuthBindings; Variables: AuthVariables }> = async (c, next) => {
  const token = getCookie(c, COOKIE);
  if (!token) return c.json({ error: 'ログインしてください' }, 401);
  try {
    const payload = await verify(token, c.env.SESSION_SECRET, 'HS256');
    if (typeof payload.sub !== 'string') throw new Error('bad token');
    c.set('userId', payload.sub);
  } catch {
    return c.json({ error: 'ログインの期限が切れました。もう一度ログインしてください' }, 401);
  }
  await next();
};

export const auth = new Hono<{ Bindings: AuthBindings; Variables: AuthVariables }>();

auth.post('/register', async (c) => {
  const parsed = registerSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? '入力が正しくありません' }, 400);
  const r = parsed.data;
  const domains = (c.env.ALLOWED_EMAIL_DOMAINS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (domains.length && !domains.includes(r.email.split('@')[1] ?? '')) {
    return c.json({ error: '会社のメールアドレスで登録してください' }, 403);
  }
  const exists = await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?1').bind(r.email).first();
  if (exists) return c.json({ error: 'このメールアドレスはすでに登録されています' }, 409);

  // 社員ID は JSC-0001 から順に振る（索引を使って最大値だけを読む）
  const last = await c.env.DB.prepare("SELECT employee_code FROM users WHERE employee_code LIKE 'JSC-%' ORDER BY employee_code DESC LIMIT 1").first<{
    employee_code: string;
  }>();
  const code = `JSC-${String(Number(last?.employee_code.slice(4) ?? '0') + 1).padStart(4, '0')}`;
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO users (id, name, role, email, employee_code, last_name, first_name, last_name_kana, first_name_kana, password_hash)
     VALUES (?1, ?2, '社員', ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
  )
    .bind(id, `${r.last_name} ${r.first_name}`, r.email, code, r.last_name, r.first_name, r.last_name_kana, r.first_name_kana, await hashPassword(r.password))
    .run();
  await startSession(c, id, false);
  const user = await c.env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?1`).bind(id).first<PublicUser>();
  return c.json({ user }, 201);
});

auth.post('/login', async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: '社員ID（またはメール）とパスワードを入力してください' }, 400);
  const { login, password, remember } = parsed.data;
  const row = await c.env.DB.prepare(`SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = ?1 OR employee_code = ?2 LIMIT 1`)
    .bind(login.toLowerCase(), login.toUpperCase())
    .first<UserRecord>();
  // どちらが違うかは教えない（他人のIDを探られないため）
  if (!row?.password_hash || !(await verifyPassword(password, row.password_hash))) {
    return c.json({ error: '社員ID（またはメール）かパスワードが違います' }, 401);
  }
  await startSession(c, row.id, remember);
  const { password_hash: _p, ...user } = row;
  return c.json({ user });
});

auth.post('/logout', (c) => {
  deleteCookie(c, COOKIE, { path: '/', secure: true, sameSite: 'None' });
  return c.json({ ok: true });
});

auth.get('/me', requireAuth, async (c) => {
  const user = await c.env.DB.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?1`).bind(c.get('userId')).first<PublicUser>();
  if (!user) return c.json({ error: 'ログインしてください' }, 401);
  return c.json({ user });
});
