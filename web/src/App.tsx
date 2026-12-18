import { useEffect, useState } from 'react';
import { Shell, type NavKey } from './components/Shell';
import { ToastProvider } from './components/Toast';
import { TripDetailPage } from './pages/TripDetailPage';
import { TripListPage } from './pages/TripListPage';
import { HotelsPage } from './pages/HotelsPage';
import { DispatchPage } from './pages/DispatchPage';
import { DocsPage } from './pages/DocsPage';
import { CustomersPage } from './pages/CustomersPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { AuthProvider, useAuth } from './components/Auth';
import { LangProvider, tr } from './lib/i18n';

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
  if (!ready) return <div className="grid h-full place-items-center text-sm text-[#9AA69F]">{tr('読み込み中…')}</div>;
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
    // ない画面（前のダッシュボードなど）は案件一覧を出す
    page = <TripListPage query={q} />;
  }
  return <Shell active={active}>{page}</Shell>;
}

export default function App() {
  return (
    <LangProvider>
      {(lang) => (
        <ToastProvider>
          <AuthProvider>
            {/* 言語を切り替えたら画面全体を描き直す */}
            <Router key={lang} />
          </AuthProvider>
        </ToastProvider>
      )}
    </LangProvider>
  );
}
