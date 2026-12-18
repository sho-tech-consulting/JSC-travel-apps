// 社員登録・ログイン
// API があるときは Workers（Cookie でログイン状態を持つ）、デモ版ではこのブラウザの中だけで動かす
import type { LoginRequest, PublicUser, RegisterRequest } from '../../../shared/types';
import { ApiError, DEMO_MODE } from './api';

const API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';

async function http<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const b = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(b.error ?? `エラー（${res.status}）`, res.status);
  }
  return (await res.json()) as T;
}

/* ---------- デモ版：このブラウザの中だけに保存 ---------- */

interface DemoUser extends PublicUser {
  password_hash: string;
}
const USERS_KEY = 'tabi-demo-users-v1';
const SESSION_KEY = 'tabi-demo-session-v1';

/** デモ用の社員（パスワードは demo1234。API の 0004_seed_auth.sql と同じ） */
const DEMO_USERS: DemoUser[] = [
  {
    id: '8468f049-10cb-52a8-a298-d8c132902495',
    name: '玉城 太郎',
    role: '営業部',
    email: 'tamaki@example.com',
    employee_code: 'JSC-0001',
    last_name: '玉城',
    first_name: '太郎',
    last_name_kana: 'タマキ',
    first_name_kana: 'タロウ',
    created_at: '2026-12-01T09:00:00Z',
    password_hash: 'pbkdf2$100000$ZGVtby1zYWx0LXRhbWFraQ$m54S1VBuc0TWK9WTrGCIR83pcc7YK8y0irIGgkBUK7E',
  },
  {
    id: '1af18cfe-6eb3-5fc1-908a-6cf218e221ac',
    name: '張 偉',
    role: '営業担当',
    email: 'chou@example.com',
    employee_code: 'JSC-0002',
    last_name: '張',
    first_name: '偉',
    last_name_kana: 'チョウ',
    first_name_kana: 'イ',
    created_at: '2026-12-01T09:00:00Z',
    password_hash: 'pbkdf2$100000$ZGVtby1zYWx0LWNob3UwMQ$7Ts2cXg4h4pYdc_-RDGJvLya7YbxXKzPlbu3UThL5zQ',
  },
];

function store(kind: 'local' | 'session'): Storage | null {
  try {
    return kind === 'local' ? localStorage : sessionStorage;
  } catch {
    return null;
  }
}
function loadUsers(): DemoUser[] {
  try {
    const raw = store('local')?.getItem(USERS_KEY);
    if (raw) return JSON.parse(raw) as DemoUser[];
  } catch {
    // 読めなければ最初の状態から
  }
  return [...DEMO_USERS];
}
function saveUsers(list: DemoUser[]) {
  try {
    store('local')?.setItem(USERS_KEY, JSON.stringify(list));
  } catch {
    // 保存できなくても続ける
  }
}
const pub = ({ password_hash: _p, ...u }: DemoUser): PublicUser => u;

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const fromB64url = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function pbkdf2(pw: string, salt: Uint8Array<ArrayBuffer>, iter: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
}
async function hashPassword(pw: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$100000$${b64url(salt)}$${b64url(await pbkdf2(pw, salt, 100000))}`;
}
async function verifyPassword(pw: string, stored: string) {
  const [, iter, salt, hash] = stored.split('$');
  return b64url(await pbkdf2(pw, fromB64url(salt), Number(iter))) === hash;
}

/* ---------- 公開する関数 ---------- */

export async function me(): Promise<PublicUser | null> {
  if (!DEMO_MODE) {
    try {
      return (await http<{ user: PublicUser }>('/api/auth/me')).user;
    } catch {
      return null;
    }
  }
  const id = store('session')?.getItem(SESSION_KEY) ?? store('local')?.getItem(SESSION_KEY);
  const u = loadUsers().find((x) => x.id === id);
  return u ? pub(u) : null;
}

export async function login(req: LoginRequest): Promise<PublicUser> {
  if (!DEMO_MODE) return (await http<{ user: PublicUser }>('/api/auth/login', req)).user;
  const key = req.login.trim();
  const u = loadUsers().find((x) => x.email === key.toLowerCase() || x.employee_code === key.toUpperCase());
  if (!u || !(await verifyPassword(req.password, u.password_hash))) {
    throw new ApiError('社員ID（またはメール）かパスワードが違います', 401);
  }
  store(req.remember ? 'local' : 'session')?.setItem(SESSION_KEY, u.id);
  return pub(u);
}

export async function register(req: RegisterRequest): Promise<PublicUser> {
  if (!DEMO_MODE) return (await http<{ user: PublicUser }>('/api/auth/register', req)).user;
  const users = loadUsers();
  const email = req.email.trim().toLowerCase();
  if (users.some((x) => x.email === email)) throw new ApiError('このメールアドレスはすでに登録されています', 409);
  const lastNo = Math.max(0, ...users.map((x) => Number(x.employee_code?.slice(4) ?? 0)));
  const u: DemoUser = {
    id: crypto.randomUUID(),
    name: `${req.last_name.trim()} ${req.first_name.trim()}`,
    role: '社員',
    email,
    employee_code: `JSC-${String(lastNo + 1).padStart(4, '0')}`,
    last_name: req.last_name.trim(),
    first_name: req.first_name.trim(),
    last_name_kana: req.last_name_kana.trim(),
    first_name_kana: req.first_name_kana.trim(),
    created_at: new Date().toISOString(),
    password_hash: await hashPassword(req.password),
  };
  saveUsers([...users, u]);
  store('session')?.setItem(SESSION_KEY, u.id);
  return pub(u);
}

export async function logout(): Promise<void> {
  if (!DEMO_MODE) {
    await http('/api/auth/logout', {});
    return;
  }
  store('session')?.removeItem(SESSION_KEY);
  store('local')?.removeItem(SESSION_KEY);
}
