import { useEffect, useState } from 'react';
import { Shell, type NavKey } from './components/Shell';
import { ToastProvider, useToast } from './components/Toast';
import { TripDetailPage } from './pages/TripDetailPage';
import { TripListPage } from './pages/TripListPage';
import { HotelsPage } from './pages/HotelsPage';
import { DispatchPage } from './pages/DispatchPage';
import { DocsPage } from './pages/DocsPage';
import { CustomersPage } from './pages/CustomersPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { AuthProvider, useAuth } from './components/Auth';

// ハッシュでページを切り替える（Cloudflare Pages で追加設定なしに動かすため）
function useHash(): string {
  const [h, setH] = useState(location.hash);
  useEffect(() => {
    const f = () => setH(location.hash);
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return h;
}

const SOON_TITLE: Record<string, string> = {
  dashboard: 'ダッシュボード',
};

function SoonPage({ name }: { name: string }) {
  const toast = useToast();
  return (
    <div className="grid h-full place-items-center p-10">
      <div className="max-w-md rounded-xl border border-line bg-white p-8 text-center">
        <h1 className="text-xl font-bold text-brand">{SOON_TITLE[name] ?? name}</h1>
        <p className="mt-2 text-sm text-[#6B7B74]">サンプルのため、この画面は準備中です。</p>
        <a href="#/" className="mt-5 inline-block rounded-md bg-brand px-5 py-2 text-sm font-bold text-white" onClick={() => toast.show('案件一覧に戻りました')}>
          案件一覧へ
        </a>
      </div>
    </div>
  );
}

function Router() {
  const hash = useHash();
  const { user, ready } = useAuth();
  const path = hash.replace(/^#/, '') || '/';
  const [p, qs] = path.split('?');
  const onAuthPage = p === '/login' || p === '/register';
  useEffect(() => {
    if (user && onAuthPage) location.hash = '#/';
  }, [user, onAuthPage]);

  // ログインしていないときは、ログイン画面か社員登録画面だけを出す
  if (!ready) return <div className="grid h-full place-items-center text-sm text-[#9AA69F]">読み込み中…</div>;
  if (!user) return p === '/register' ? <RegisterPage /> : <LoginPage />;
  if (onAuthPage) return null;
  const detail = p.match(/^\/trips\/([\w-]+)$/);
  const q = new URLSearchParams(qs ?? '').get('q') ?? '';

  let active: NavKey = 'trips';
  let page;
  if (detail) {
    page = <TripDetailPage id={detail[1]} />;
  } else if (p === '/' || p === '') {
    page = <TripListPage query={q} />;
  } else if (p === '/hotels') {
    active = 'hotels';
    page = <HotelsPage />;
  } else if (p === '/dispatch') {
    active = 'dispatch';
    page = <DispatchPage />;
  } else if (p === '/docs') {
    active = 'docs';
    page = <DocsPage />;
  } else if (p === '/customers') {
    active = 'customers';
    page = <CustomersPage />;
  } else {
    const key = p.slice(1);
    active = (key in SOON_TITLE ? key : 'trips') as NavKey;
    page = <SoonPage name={key} />;
  }
  return <Shell active={active}>{page}</Shell>;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Router />
      </AuthProvider>
    </ToastProvider>
  );
}
