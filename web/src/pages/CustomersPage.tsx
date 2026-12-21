import { useEffect, useMemo, useState } from 'react';
import type { TripWithMeta } from '../../../shared/types';
import { getTripsWithMeta } from '../lib/api';
import { md, todayISO, yen } from '../lib/date';
import { PAGE_COLOR, STATUS_LABEL, STATUS_STYLE } from '../lib/labels';
import { IconGlobe, IconSearch, IconUsers, NavUsers } from '../components/Icons';
import { Empty, PageHeader } from '../components/ui';
import { tr, td, hd } from '../lib/i18n';

interface Customer {
  name: string;
  trips: TripWithMeta[];
  pax: number;
  quoted: number;
  paid: number;
  unpaid: number; // 確定した案件の残金だけ（見積中・仮押さえは含めない）
  language: string | null;
  next: TripWithMeta | null;
  last: TripWithMeta | null;
}

const AVATAR = ['#E07A4F', '#3B82C4', '#2F9E6B', '#8A5CD1', '#D9902A', '#D1567E', '#2E9AA8'];
/** 名前から決まった色を選ぶ */
function avatarColor(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length];
}

/** 言語から地域の目安を出す（顧客の国・地域の項目ができたらそちらを使う） */
function region(lang: string | null): string {
  if (!lang) return '国内・その他';
  if (lang.includes('簡体字')) return '中国本土';
  if (lang.includes('繁体字')) return '台湾・香港';
  return lang;
}

export function CustomersPage() {
  const today = todayISO();
  const [trips, setTrips] = useState<TripWithMeta[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);

  useEffect(() => {
    void getTripsWithMeta('2000-01-01', '2099-12-31').then(setTrips);
  }, []);

  const customers = useMemo<Customer[]>(() => {
    const m = new Map<string, TripWithMeta[]>();
    for (const t of trips) m.set(t.customer_name, [...(m.get(t.customer_name) ?? []), t]);
    return [...m.entries()].map(([name, ts]) => {
      const sorted = [...ts].sort((a, b) => a.start_date.localeCompare(b.start_date));
      return {
        name,
        trips: sorted,
        pax: ts.reduce((a, t) => a + t.pax, 0),
        quoted: ts.reduce((a, t) => a + (t.metadata.payment?.quoted_amount ?? 0), 0),
        paid: ts.reduce((a, t) => a + (t.metadata.payment?.paid_amount ?? 0), 0),
        unpaid: ts
          .filter((t) => t.status === 'confirmed')
          .reduce((a, t) => a + (t.metadata.payment ? t.metadata.payment.quoted_amount - t.metadata.payment.paid_amount : 0), 0),
        language: sorted.find((t) => t.language)?.language ?? null,
        next: sorted.find((t) => t.end_date >= today) ?? null,
        last: [...sorted].reverse().find((t) => t.end_date < today) ?? null,
      };
    });
  }, [trips, today]);

  const shown = customers
    .filter((c) => !q.trim() || `${td(c.name)}${c.trips.map((t) => t.title).join('')}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  const current = customers.find((c) => c.name === sel) ?? null;

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <PageHeader title={hd('顧客一覧')} lead={tr('顧客名を選ぶと、案件の履歴が出ます。')} icon={<NavUsers size={22} />} color={PAGE_COLOR.customers} />
      <p className="mb-4 rounded-md border border-[#F3C9C4] bg-[#FDECEA] px-4 py-2.5 text-xs font-bold text-[#C62828]">{tr('顧客一覧は、将来的に追加が可能です')}</p>


      <div className="mb-3 flex flex-wrap items-center gap-2">

        <label className="ml-auto flex items-center gap-2 rounded-md border border-line bg-white px-3 py-1.5 text-sm">
          <IconSearch size={15} className="text-[#9AA69F]" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('顧客名・案件名で探す')} className="w-44 bg-transparent outline-none" />
        </label>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        {shown.length === 0 ? (
          <Empty>{tr('該当する顧客はいません')}</Empty>
        ) : (
          <ul className="overflow-hidden rounded-lg border border-line bg-white">
            {shown.map((c) => {
              const on = sel === c.name;
              return (
                <li key={c.name} className="border-b border-line/70 last:border-0">
                  <button
                    className={`flex w-full items-center gap-3 px-5 py-3 text-left font-bold ${on ? 'bg-brand-50 text-brand' : 'text-[#2B3A34] hover:bg-sand'}`}
                    onClick={() => setSel(on ? null : c.name)}
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm text-white" style={{ background: avatarColor(c.name) }}>
                      {td(c.name).slice(0, 1)}
                    </span>
                    {td(c.name)}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <aside className="h-fit rounded-lg border border-line bg-white p-5">
          {!current ? (
            <div className="py-8 text-center text-sm text-[#9AA69F]">
              <IconUsers size={32} className="mx-auto mb-2 text-[#C9CFCB]" />
              {tr('左の一覧から顧客を選ぶと、')}
              <br />
              {tr('案件の履歴が見られます')}
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-center gap-3">
                <span className="grid h-12 w-12 place-items-center rounded-full text-lg font-bold text-white" style={{ background: avatarColor(current.name) }}>
                  {td(current.name).slice(0, 1)}
                </span>
                <div>
                  <h2 className="text-lg font-bold text-brand">{td(current.name)}</h2>
                  <p className="flex items-center gap-1 text-xs text-[#6B7B74]">
                    <IconGlobe size={13} />
                    {tr(region(current.language))} ・ {td(current.language ?? '日本語')}
                  </p>
                </div>
              </div>
              <dl className="mb-4 grid grid-cols-3 gap-2 text-center">
                {[
                  [tr('案件'), tr('{n}件', { n: current.trips.length })],
                  [tr('延べ人数'), tr('{n}名', { n: current.pax })],
                  [tr('未入金'), current.unpaid ? yen(current.unpaid) : tr('なし')],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-md bg-sand py-2">
                    <dt className="text-[11px] text-[#6B7B74]">{k}</dt>
                    <dd className="font-bold text-brand">{v}</dd>
                  </div>
                ))}
              </dl>
              <h3 className="mb-2 text-sm font-bold text-[#44544D]">{hd('案件の履歴')}</h3>
              <ul className="space-y-2">
                {[...current.trips].reverse().map((t) => {
                  const p = t.metadata.payment;
                  return (
                    <li key={t.id}>
                      <a href={`#/trips/${t.id}`} className="block rounded-md border border-line px-3 py-2.5 hover:border-brand-2/50 hover:bg-sand">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_STYLE[t.status].dot}`} />
                          <span className="truncate text-sm font-bold text-[#2B3A34]">{td(t.title)}</span>
                        </div>
                        <div className="mt-1 flex justify-between text-xs text-[#6B7B74]">
                          <span>
                            {md(t.start_date)}〜{md(t.end_date)} ・ {tr('{n}名', { n: t.pax })} ・ {STATUS_LABEL[t.status]}
                          </span>
                          {p && <span>{yen(p.quoted_amount)}</span>}
                        </div>
                      </a>
                    </li>
                  );
                })}
              </ul>
              {current.last && <p className="mt-3 text-xs text-[#9AA69F]">{tr('前回の利用：{date}', { date: md(current.last.start_date) })}</p>}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
