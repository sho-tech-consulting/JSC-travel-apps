import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  IconBell,
  IconChevronDown,
  IconClose,
  IconDashboard,
  IconFolder,
  IconLogout,
  IconMenu,
  IconSearch,
  IconToggle,
  IconUser,
  NavBed,
  NavBus,
  NavDoc,
  NavPlane,
  NavUsers,
} from './Icons';
import { useToast } from './Toast';
import { DEMO_MODE, resetDemo } from '../lib/api';
import { useAuth } from './Auth';
import { tr, td, LangSwitch } from '../lib/i18n';

export type NavKey = 'trips' | 'hotels' | 'dispatch' | 'docs' | 'customers';

const NAV: { key: NavKey; label: string; group: string; icon: (p: { size?: number }) => ReactNode }[] = [
  { key: 'trips', label: '案件一覧', group: '手配', icon: NavPlane },
  { key: 'hotels', label: '宿泊手配', group: '手配', icon: NavBed },
  { key: 'dispatch', label: '配車手配', group: '手配', icon: NavBus },
  { key: 'docs', label: '書類', group: '管理', icon: NavDoc },
  { key: 'customers', label: '顧客一覧', group: '管理', icon: NavUsers },
];

/** 外側クリックで閉じるための小さなフック */
function useOutside<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', h);
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('pointerdown', h);
      document.removeEventListener('keydown', k);
    };
  }, [open, onClose]);
  return ref;
}

const NOTICES = [
  { t: '12/17', msg: '高雄 港都旅行社 団体：本日出発（仮予約のまま）', tone: 'warn' },
  { t: '12/16', msg: '北京 華彩旅行社 研修団：ホテルの予約がすべて済みました', tone: 'ok' },
  { t: '12/15', msg: '上海晴空旅行社：残金のお支払い期限は 12/25 です', tone: 'info' },
];

function Header({ onMenu }: { onMenu: () => void }) {
  const toast = useToast();
  const [openUser, setOpenUser] = useState(false);
  const { user, signOut } = useAuth();
  const [openBell, setOpenBell] = useState(false);
  const userRef = useOutside<HTMLDivElement>(openUser, () => setOpenUser(false));
  const bellRef = useOutside<HTMLDivElement>(openBell, () => setOpenBell(false));

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-white px-4 md:px-6">
      <button className="rounded-lg p-2 text-brand hover:bg-brand-50 md:hidden" onClick={onMenu} aria-label={tr('メニュー')}>
        <IconMenu />
      </button>
      <a href="#/" className="flex items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-brand text-gold">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
            <path d="M3 17c4-1 6-6 9-6s5 5 9 6" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" />
            <circle cx="12" cy="7" r="2.6" fill="currentColor" />
          </svg>
        </span>
        <span className="leading-tight">
          <span className="block whitespace-nowrap text-sm font-bold tracking-wide text-brand sm:text-[15px]">Japan Service Company</span>
          <span className="block whitespace-nowrap text-[11px] text-[#7A8A82]">{tr('旅程管理システム')}</span>
        </span>
      </a>

      <div className="ml-6 hidden max-w-md flex-1 items-center gap-2 rounded-md border border-line bg-sand px-3 py-1.5 text-sm text-[#7A8A82] lg:flex">
        <IconSearch size={16} />
        <input
          className="w-full bg-transparent text-[#2B3A34] outline-none placeholder:text-[#9AA69F]"
          placeholder={tr('案件名・顧客名で検索')}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const q = (e.target as HTMLInputElement).value.trim();
              location.hash = q ? `#/?q=${encodeURIComponent(q)}` : '#/';
            }
          }}
        />
      </div>

      <div className="ml-auto flex items-center gap-1.5 md:gap-2">
        {DEMO_MODE && (
          <span className="hidden text-xs text-[#9AA69F] sm:inline">{tr('デモ版')}</span>
        )}
        <LangSwitch />

        <div ref={bellRef} className="relative">
          <button
            className={`relative rounded-full p-2 hover:bg-sand ${openBell ? 'bg-sand text-brand' : 'text-[#5F6F68]'}`}
            onClick={() => setOpenBell((v) => !v)}
            aria-label={tr('お知らせ')}
          >
            <IconBell />
            <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-md bg-terra px-1 text-[10px] font-bold text-white">
              3
            </span>
          </button>
          {openBell && (
            <div className="animate-fade-in absolute right-0 top-12 w-80 overflow-hidden rounded-lg border border-line bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <span className="font-bold text-brand">{tr('お知らせ')}</span>
                <button className="text-xs text-brand-2 hover:underline" onClick={toast.soon}>
                  {tr('すべて既読')}
                </button>
              </div>
              {NOTICES.map((n) => (
                <button key={n.msg} className="flex w-full gap-3 px-4 py-3 text-left text-sm hover:bg-sand" onClick={toast.soon}>
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      n.tone === 'warn' ? 'bg-terra' : n.tone === 'ok' ? 'bg-brand-2' : 'bg-gold'
                    }`}
                  />
                  <span>
                    <span className="block text-[#2B3A34]">{tr(n.msg)}</span>
                    <span className="text-xs text-[#9AA69F]">{n.t}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div ref={userRef} className="relative">
          <button
            className={`flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-sand ${openUser ? 'bg-sand' : ''}`}
            onClick={() => setOpenUser((v) => !v)}
          >
            <span className="grid h-8 w-8 place-items-center rounded-md bg-brand-100 text-sm font-bold text-brand">{td(user?.last_name)?.slice(0, 1) || '・'}</span>
            <span className="hidden text-left leading-tight sm:block">
              <span className="block text-sm font-medium text-[#2B3A34]">{td(user?.name)}</span>
              <span className="block text-[11px] text-[#9AA69F]">
                {user?.employee_code} ・ {td(user?.role)}
              </span>
            </span>
            <IconChevronDown size={14} className="text-[#9AA69F]" />
          </button>
          {openUser && (
            <div className="animate-fade-in absolute right-0 top-12 w-60 rounded-lg bg-brand p-2 text-sm text-white shadow-xl">
              {[
                { icon: IconUser, label: 'プロフィール' },
                { icon: IconFolder, label: 'マイ案件' },
                { icon: IconToggle, label: '表示設定' },
              ].map(({ icon: I, label }) => (
                <button key={label} className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 hover:bg-white/10" onClick={toast.soon}>
                  <I size={18} />
                  {tr(label)}
                </button>
              ))}
              {DEMO_MODE && (
                <button
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-gold hover:bg-white/10"
                  onClick={resetDemo}
                >
                  <IconDashboard size={18} />
                  {tr('デモデータを初期状態に戻す')}
                </button>
              )}
              <div className="my-1 h-px bg-white/15" />
              <button
                className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 hover:bg-white/10"
                onClick={() => {
                  setOpenUser(false);
                  void signOut().then(() => toast.show(tr('ログアウトしました')));
                }}
              >
                <IconLogout size={18} />
                {tr('ログアウト')}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function Sidebar({ active, open, onClose }: { active: NavKey; open: boolean; onClose: () => void }) {
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-black/30 md:hidden" onClick={onClose} />}
      <nav
        className={`fixed inset-y-0 left-0 z-40 flex w-52 flex-col bg-brand pt-4 transition-transform md:static md:z-auto md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <button className="absolute right-3 top-3 p-1 text-white/70 md:hidden" onClick={onClose} aria-label={tr('閉じる')}>
          <IconClose size={18} />
        </button>
        <ul className="flex flex-col pl-2.5">
          {NAV.map(({ key, label, group, icon: I }, i) => {
            const on = key === active;
            const firstOfGroup = i === 0 || NAV[i - 1].group !== group;
            return (
              <Fragment key={key}>
                {/* 見出しはタブとは別の行にする（タブの角の丸い飾りが見出しの上に出ないように） */}
                {firstOfGroup && (
                  <li aria-hidden className={`px-3 pb-1.5 text-[10.5px] font-semibold tracking-[0.18em] text-white/40 ${i === 0 ? 'pt-1' : 'pt-5'}`}>
                    {tr(group)}
                  </li>
                )}
                <li className={`relative ${on ? 'tab-notch-top tab-notch-bottom' : ''}`}>
                  <a
                    href={key === 'trips' ? '#/' : `#/${key}`}
                    onClick={onClose}
                    aria-current={on ? 'page' : undefined}
                    className={`group flex h-10 items-center gap-3 rounded-l-lg px-3 text-[14px] transition-colors ${
                      on ? 'bg-ivory font-bold text-brand' : 'text-white/75 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    <span className={`grid h-5 w-5 shrink-0 place-items-center ${on ? 'text-brand' : 'text-white/60 group-hover:text-white'}`}>
                      <I size={19} />
                    </span>
                    {tr(label)}
                  </a>
                </li>
              </Fragment>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

export function Shell({ active, children }: { active: NavKey; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex h-full flex-col">
      <Header onMenu={() => setOpen(true)} />
      <div className="flex min-h-0 flex-1">
        <Sidebar active={active} open={open} onClose={() => setOpen(false)} />
        <main className="min-w-0 flex-1 overflow-y-auto bg-ivory">{children}</main>
      </div>
    </div>
  );
}
