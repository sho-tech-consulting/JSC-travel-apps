// ログイン画面・社員登録画面（Figma の L0〜L1 / R0〜R3 をもとに作成）
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, DEMO_MODE } from '../lib/api';
import { login, register } from '../lib/auth';
import { useAuth } from '../components/Auth';
import { useToast } from '../components/Toast';
import { tr, td, getLang, LangSwitch } from '../lib/i18n';

/* ---------- 共通の部品 ---------- */

/** 背景：世界地図（日本と那覇から各都市への航路を描いたもの。public/world-map.svg） */
function AuthBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-brand">
      <img src="/world-map.svg" alt="" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(19,42,34,0)_40%,rgba(19,42,34,0.55)_100%)]" />
    </div>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-[34px] w-[34px] place-items-center rounded-md bg-brand text-gold">
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
          <path d="M3 17c4-1 6-6 9-6s5 5 9 6" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <circle cx="12" cy="7" r="2.8" fill="currentColor" />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-[17px] font-bold tracking-wide text-brand">Japan Service Company</span>
        <span className="block text-[10px] text-[#7A8A82]">{tr('旅程管理システム')}</span>
      </span>
    </div>
  );
}

function Card({ width, children }: { width: number; children: ReactNode }) {
  return (
    <div className="relative grid min-h-full place-items-center px-4 py-10">
      <AuthBackground />
      {/* 言語の切り替え（ログイン前でも選べる） */}
      <div className="absolute right-4 top-4 z-10">
        <LangSwitch dark />
      </div>
      <div className="animate-fade-in relative w-full rounded-xl bg-white p-[41px] shadow-[0_24px_60px_-20px_rgba(15,40,30,0.45)]" style={{ maxWidth: width }}>
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-xs font-bold text-[#44544D]">{label}</span>
      {children}
      {error && <span className="mt-1 block text-[11px] text-[#C0392B]">{error}</span>}
    </label>
  );
}

const inputCls = (bad?: boolean) =>
  `h-11 w-full rounded-md border bg-white px-3.5 text-[15px] text-[#2B3A34] outline-none transition placeholder:text-[#A9B3AE] focus:ring-2 ${
    bad ? 'border-[#C0392B] focus:ring-[#C0392B]/15' : 'border-line focus:border-brand-2 focus:ring-brand-100'
  }`;

function PasswordInput({ value, onChange, placeholder, bad, autoComplete }: { value: string; onChange: (v: string) => void; placeholder: string; bad?: boolean; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      <input
        type={show ? 'text' : 'password'}
        className={`${inputCls(bad)} pr-11`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
      />
      <button
        type="button"
        className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded text-[#8A9790] hover:text-brand"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? tr('パスワードを隠す') : tr('パスワードを表示')}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.8" />
          {show && <path d="M4 4l16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
        </svg>
      </button>
    </span>
  );
}

function Heading({ title, sub, className = '' }: { title: string; sub: string; className?: string }) {
  return (
    <div className={className}>
      <h1 className="text-[32px] font-bold leading-[41px] text-[#1F2A25]">{title}</h1>
      <p className="mt-1.5 text-[13px] text-[#6B7B74]">{sub}</p>
    </div>
  );
}

function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-brand text-[15px] font-bold text-white transition hover:bg-brand-2 disabled:opacity-60"
    >
      {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
      {children}
    </button>
  );
}

function ErrorBox({ msg }: { msg: string }) {
  return msg ? <p className="mb-4 rounded-md bg-[#FBEDEA] px-3 py-2 text-[13px] text-[#9B3B2E]">{msg}</p> : null;
}

/* ---------- ログイン ---------- */

export function LoginPage() {
  const { signedIn } = useAuth();
  const toast = useToast();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!loginId.trim() || !password) {
      setErr(tr('社員ID（またはメール）とパスワードを入力してください'));
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const u = await login({ login: loginId, password, remember });
      signedIn(u);
      toast.show(tr('{name} さん、おかえりなさい', { name: td(u.name) }), { tone: 'success' });
      location.hash = '#/';
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : tr('ログインできませんでした'));
      setBusy(false);
    }
  };

  return (
    <Card width={440}>
      <Brand />
      <Heading title={tr('ログイン')} sub={tr('社員IDとパスワードを入力してください')} className="anim-rise mb-[18px] mt-[18px]" />
      <form onSubmit={submit} noValidate>
        <ErrorBox msg={err} />
        <div className="space-y-[18px]">
          <Field label={tr('社員ID または メールアドレス')}>
            <input className={inputCls(!!err)} value={loginId} onChange={(e) => setLoginId(e.target.value)} placeholder={tr('例）tanaka@japan-service.co.jp')} autoComplete="username" autoFocus />
          </Field>
          <Field label={tr('パスワード')}>
            <PasswordInput value={password} onChange={setPassword} placeholder={tr('8文字以上')} bad={!!err} autoComplete="current-password" />
          </Field>
        </div>
        <div className="mb-[18px] mt-[18px] flex items-center justify-between gap-3 text-[13px]">
          <label className="flex cursor-pointer items-center gap-2 text-[#44544D]">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 cursor-pointer accent-brand" />
            {tr('ログイン状態を保持する')}
          </label>
          <button type="button" className="text-brand-2 hover:underline" onClick={() => toast.show(tr('パスワードを忘れたときは、管理者に連絡してください'))}>
            {tr('パスワードをお忘れですか？')}
          </button>
        </div>
        <SubmitButton busy={busy}>{tr('ログイン')}</SubmitButton>
      </form>
      <p className="mt-[18px] text-center text-[13px] text-[#6B7B74]">
        {tr('アカウントをお持ちでない方は')}
        <a href="#/register" className="ml-1.5 font-bold text-brand-2 hover:underline">
          {tr('社員登録')}
        </a>
      </p>
      {DEMO_MODE && (
        <div className="mt-5 rounded-md border border-dashed border-gold/70 bg-gold-50 px-3 py-2.5 text-xs text-[#7A5D10]">
          <b>{tr('デモ用アカウント')}</b>：JSC-0001（{tr('または')} tamaki@example.com）／ demo1234
          <button
            type="button"
            className="ml-2 rounded border border-gold/60 bg-white px-2 py-0.5 font-bold hover:bg-gold-50"
            onClick={() => {
              setLoginId('JSC-0001');
              setPassword('demo1234');
              setErr('');
            }}
          >
            {tr('入れる')}
          </button>
        </div>
      )}
    </Card>
  );
}

/* ---------- 社員登録 ---------- */

type Form = { last_name: string; first_name: string; last_name_kana: string; first_name_kana: string; email: string; password: string; password2: string };
const EMPTY: Form = { last_name: '', first_name: '', last_name_kana: '', first_name_kana: '', email: '', password: '', password2: '' };

function validate(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (!f.last_name.trim()) e.last_name = tr('姓を入力してください');
  if (!f.first_name.trim()) e.first_name = tr('名を入力してください');
  // 日本語以外の画面では、ローマ字でも登録できるようにする
    const kana = getLang() === 'ja' ? /^[ァ-ヶー\s]+$/ : /^[ァ-ヶーA-Za-z\s'-]+$/;
  if (!kana.test(f.last_name_kana.trim())) e.last_name_kana = tr('カタカナで入力してください');
  if (!kana.test(f.first_name_kana.trim())) e.first_name_kana = tr('カタカナで入力してください');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = tr('メールアドレスの形が正しくありません');
  if (f.password.length < 8) e.password = tr('8文字以上にしてください');
  if (f.password2 !== f.password) e.password2 = tr('パスワードが一致しません');
  return e;
}

export function RegisterPage() {
  const { signedIn } = useAuth();
  const toast = useToast();
  const [f, setF] = useState<Form>(EMPTY);
  const [errs, setErrs] = useState<Partial<Record<keyof Form, string>>>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  // 見出し：「ようこそ」を見せてから「社員登録」に切り替える（Figma の R0→R1→R2→R3）
  const [phase, setPhase] = useState<'welcome' | 'leaving' | 'register'>('welcome');

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setPhase('register');
      return;
    }
    const t1 = setTimeout(() => setPhase('leaving'), 1300);
    const t2 = setTimeout(() => setPhase('register'), 1650);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const set = (k: keyof Form) => (v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    if (errs[k]) setErrs((x) => ({ ...x, [k]: undefined }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate(f);
    setErrs(v);
    if (Object.values(v).some(Boolean)) return;
    setBusy(true);
    setErr('');
    try {
      const { password2: _p2, ...req } = f;
      const u = await register(req);
      signedIn(u);
      toast.show(tr('登録しました。あなたの社員IDは {code} です', { code: u.employee_code ?? '' }), { tone: 'success', ms: 6000 });
      location.hash = '#/';
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : tr('登録できませんでした'));
      setBusy(false);
    }
  };

  const input = (k: keyof Form, placeholder: string, extra?: { type?: string; autoComplete?: string }) => (
    <input
      className={inputCls(!!errs[k])}
      value={f[k]}
      onChange={(e) => set(k)(e.target.value)}
      placeholder={placeholder}
      type={extra?.type ?? 'text'}
      autoComplete={extra?.autoComplete}
    />
  );

  return (
    <Card width={560}>
      <Brand />
      <div className="relative mb-[18px] mt-[18px] h-[66px]">
        {phase !== 'register' && (
          <Heading title={tr('ようこそ')} sub={tr('旅程管理システムへ')} className={`absolute inset-x-0 top-0 ${phase === 'welcome' ? 'anim-rise' : 'anim-fade-out'}`} />
        )}
        {phase === 'register' && <Heading title={tr('社員登録')} sub={tr('必要事項を入力して、アカウントを作成します')} className="anim-rise absolute inset-x-0 top-0" />}
      </div>
      <form onSubmit={submit} noValidate>
        <ErrorBox msg={err} />
        <div className="space-y-[18px]">
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr('姓')} error={errs.last_name}>
              {input('last_name', tr('例）王'), { autoComplete: 'family-name' })}
            </Field>
            <Field label={tr('名')} error={errs.first_name}>
              {input('first_name', tr('例）偉'), { autoComplete: 'given-name' })}
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr('セイ')} error={errs.last_name_kana}>
              {input('last_name_kana', tr('例）ワン'))}
            </Field>
            <Field label={tr('メイ')} error={errs.first_name_kana}>
              {input('first_name_kana', tr('例）ウェイ'))}
            </Field>
          </div>
          <Field label={tr('メールアドレス')} error={errs.email}>
            {input('email', tr('例）tanaka@japan-service.co.jp'), { type: 'email', autoComplete: 'email' })}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={tr('パスワード')} error={errs.password}>
              <PasswordInput value={f.password} onChange={set('password')} placeholder={tr('8文字以上')} bad={!!errs.password} autoComplete="new-password" />
            </Field>
            <Field label={tr('パスワード（確認）')} error={errs.password2}>
              <PasswordInput value={f.password2} onChange={set('password2')} placeholder={tr('もう一度入力')} bad={!!errs.password2} autoComplete="new-password" />
            </Field>
          </div>
        </div>
        <div className="mt-[18px]">
          <SubmitButton busy={busy}>{tr('登録する')}</SubmitButton>
        </div>
      </form>
      <p className="mt-[18px] text-center text-[13px] text-[#6B7B74]">
        {tr('すでにアカウントをお持ちの方は')}
        <a href="#/login" className="ml-1.5 font-bold text-brand-2 hover:underline">
          {tr('ログイン')}
        </a>
      </p>
    </Card>
  );
}
