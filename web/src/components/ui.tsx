// 画面で共通に使う小さな部品
import { useEffect, type ReactNode } from 'react';
import { IconCalendar, IconClose } from './Icons';
import { monthLabel, parseISO, toISO } from '../lib/date';
import { tr, td, hd } from '../lib/i18n';

export function PageHeader({ title, lead, right, icon, color }: { title: string; lead: string; right?: ReactNode; icon?: ReactNode; color?: { bg: string; fg: string } }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="flex items-center gap-3">
        {/* アイコンは左メニューと同じ単色の線画（国をまたいで分かる形・色に頼らない） */}
        {icon && (
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-brand-100 bg-brand-50 text-brand" data-color={color ? 'legacy' : undefined}>
            {icon}
          </span>
        )}
        <div>
          <h1 className="text-xl font-bold leading-tight tracking-tight text-brand">{title}</h1>
          <p className="mt-0.5 text-[13px] text-[#6B7B74]">{lead}</p>
        </div>
      </div>
      {right}
    </div>
  );
}

export function Kpis({ items }: { items: { label: string; value: number | string; unit?: string; sub?: string; dot?: string; tone?: 'warn' }[] }) {
  return (
    <div className={`mb-5 grid grid-cols-2 gap-3 ${items.length >= 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
      {items.map((k) => (
        <div key={k.label} className={`rounded-lg border bg-white px-4 py-3 ${k.tone === 'warn' ? 'border-terra/50' : 'border-line'}`}>
          <div className="flex items-center gap-2 text-xs text-[#6B7B74]">
            {k.dot && <span className={`h-2 w-2 rounded-full ${k.dot}`} />}
            {k.label}
          </div>
          <div className={`mt-1 text-2xl font-bold ${k.tone === 'warn' ? 'text-terra' : 'text-brand'}`}>
            {k.value}
            {k.unit && <span className="ml-0.5 text-sm font-medium text-[#6B7B74]">{k.unit}</span>}
          </div>
          {k.sub && <div className="text-[11px] text-[#9AA69F]">{k.sub}</div>}
        </div>
      ))}
    </div>
  );
}

/** 月の切り替え（from は月初の 'YYYY-MM-DD'） */
export function MonthNav({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  const d = parseISO(month);
  const shift = (n: number) => onChange(toISO(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded-md border border-line bg-white p-0.5">
        <button className="rounded px-3 py-1 text-sm hover:bg-sand" onClick={() => shift(-1)} aria-label={tr('前の月')}>
          ‹
        </button>
        <button className="rounded px-3 py-1 text-sm hover:bg-sand" onClick={() => shift(1)} aria-label={tr('次の月')}>
          ›
        </button>
      </div>
      <span className="flex items-center gap-1.5 font-bold text-brand">
        <IconCalendar size={18} className="text-gold" />
        {monthLabel(month)}
      </span>
    </div>
  );
}

export function monthRange(month: string): [string, string] {
  const d = parseISO(month);
  return [month, toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0))];
}

export function Segments<T extends string>({ value, options, onChange }: { value: T; options: { key: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex w-fit flex-wrap rounded-md border border-line bg-white p-0.5">
      {options.map((o) => (
        <button
          key={o.key}
          className={`rounded px-3 py-1 text-[13px] ${value === o.key ? 'bg-brand font-bold text-white' : 'text-[#44544D] hover:bg-sand'}`}
          onClick={() => onChange(o.key)}
        >
          {tr(o.label)}
          {o.count !== undefined && <span className={`ml-1 text-xs ${value === o.key ? 'text-white/70' : 'text-[#8A9790]'}`}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Chip({ tone, children }: { tone: 'green' | 'gold' | 'terra' | 'gray' | 'blue'; children: ReactNode }) {
  const cls = {
    green: 'bg-[#E2F0E8] text-[#1F6B4A]',
    gold: 'bg-[#FBF0D3] text-[#8A6410]',
    terra: 'bg-[#FCE6DC] text-[#B4532A]',
    gray: 'bg-[#EEEBE3] text-[#7A8A82]',
    blue: 'bg-[#E3EEFA] text-[#1E5A96]',
  }[tone];
  const dot = { green: 'bg-[#2F9E6B]', gold: 'bg-[#D9A21E]', terra: 'bg-[#E07A4F]', gray: 'bg-[#B9C2BD]', blue: 'bg-[#3B82C4]' }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-bold ${cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {children}
    </span>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`animate-fade-in flex max-h-[90vh] w-full flex-col rounded-xl bg-white shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-bold text-brand">{title}</h2>
          <button className="rounded-full p-1.5 text-[#6B7B74] hover:bg-sand" onClick={onClose} aria-label={tr('閉じる')}>
            <IconClose size={18} />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export const inputCls =
  'w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand-2 focus:ring-2 focus:ring-brand-100';
export const labelCls = 'mb-1 block text-xs font-bold text-[#6B7B74]';
export const btnPrimary = 'rounded-md bg-brand px-5 py-2 text-sm font-bold text-white hover:bg-brand-2 disabled:opacity-40';
export const btnGhost = 'rounded-md px-5 py-2 text-sm text-[#44544D] hover:bg-sand';
export const btnOutline = 'rounded-md border border-brand-2 px-3 py-1 text-xs font-bold text-brand-2 hover:bg-brand-50 disabled:opacity-40 disabled:hover:bg-transparent';

/** 案件名のリンク（詳細へ） */
export function TripLink({ id, title, sub }: { id: string; title: string; sub?: string }) {
  return (
    <a href={`#/trips/${id}`} className="group block min-w-0">
      <span className="block truncate font-bold text-[#2B3A34] group-hover:text-brand-2 group-hover:underline">{td(title)}</span>
      {sub && <span className="block truncate text-xs text-[#8A9790]">{sub}</span>}
    </a>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-dashed border-line bg-white p-10 text-center text-sm text-[#9AA69F]">{children}</div>;
}

export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { key: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="mb-4 flex gap-1 border-b border-line">
      {options.map((o) => (
        <button
          key={o.key}
          className={`-mb-px border-b-2 px-4 py-2 text-sm ${value === o.key ? 'border-brand font-bold text-brand' : 'border-transparent text-[#6B7B74] hover:text-brand'}`}
          onClick={() => onChange(o.key)}
        >
          {hd(o.label)}
        </button>
      ))}
    </div>
  );
}
