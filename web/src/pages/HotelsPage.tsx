import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AccommodationArrangement, TripWithMeta } from '../../../shared/types';
import { getTripsWithMeta, updateMetadata } from '../lib/api';
import { addDays, diffDays, md, todayISO } from '../lib/date';
import { useToast } from '../components/Toast';
import { NavBed } from '../components/Icons';
import { PAGE_COLOR } from '../lib/labels';
import { OrdersSection } from '../components/OrdersPanel';
import { AccommodationModal } from '../components/AccommodationModal';
import { saveNightPatch } from '../lib/hotelSync';
import { Chip, Empty, MonthNav, PageHeader, Segments, Tabs, TripLink, btnOutline, monthRange } from '../components/ui';
import { tr, td, hd } from '../lib/i18n';

type RowStatus = 'missing' | 'pending' | 'arranged' | 'cancelled';
interface Row {
  trip: TripWithMeta;
  night: number;
  date: string;
  acc: AccommodationArrangement | null;
  status: RowStatus;
}



const ROW_LABEL: Record<RowStatus, { label: string; tone: 'terra' | 'gold' | 'green' | 'gray' }> = {
  missing: { label: '未予約', tone: 'terra' },
  pending: { label: '予約中', tone: 'gold' },
  arranged: { label: '予約済み', tone: 'green' },
  cancelled: { label: '取消', tone: 'gray' },
};

export { roomsFor } from '../lib/hotelSync';

export function HotelsPage() {
  const toast = useToast();
  const [month, setMonth] = useState(() => todayISO().slice(0, 8) + '01');
  const [trips, setTrips] = useState<TripWithMeta[]>([]);
  const [filter, setFilter] = useState<'all' | RowStatus>('all');
  const [edit, setEdit] = useState<Row | null>(null);
  const [tab, setTab] = useState<'orders' | 'nights'>('orders');
  const [from, to] = monthRange(month);

  const load = useCallback(async () => setTrips(await getTripsWithMeta(from, to)), [from, to]);
  useEffect(() => {
    void load();
  }, [load]);

  // 案件×泊ごとの行にする（宿泊がある案件だけ）
  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    for (const t of trips) {
      const nights = diffDays(t.start_date, t.end_date);
      for (let n = 1; n <= nights; n++) {
        const date = addDays(t.start_date, n - 1);
        if (date < from || date > to) continue;
        const acc = t.metadata.accommodations?.find((a) => a.night === n) ?? null;
        out.push({ trip: t, night: n, date, acc, status: acc ? acc.status : 'missing' });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.trip.title.localeCompare(b.trip.title));
  }, [trips, from, to]);

  const count = (s: RowStatus) => rows.filter((r) => r.status === s).length;
  const shown = rows.filter((r) => filter === 'all' || r.status === filter);
  const byDate = [...new Set(shown.map((r) => r.date))];


  const save = async (row: Row, next: AccommodationArrangement) => {
    // 宿泊と一緒に、ホテルへの連絡（未連絡の行）も自動でそろえる
    await updateMetadata(row.trip.id, saveNightPatch(row.trip.metadata, next));
    await load();
  };

  const markArranged = async (row: Row) => {
    if (!row.acc) return;
    await save(row, { ...row.acc, status: 'arranged' });
    toast.show(tr('{hotel}（{date}）を予約済みにしました', { hotel: td(row.acc.hotel_name), date: md(row.date) }), { tone: 'success' });
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <PageHeader title={hd('宿泊手配')} lead={tr('ホテルへの連絡と、泊ごとの予約状況です。')} icon={<NavBed size={22} />} color={PAGE_COLOR.hotels} right={<MonthNav month={month} onChange={setMonth} />} />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { key: 'orders', label: 'ホテルへの連絡' },
          { key: 'nights', label: '泊ごとの状況' },
        ]}
      />
      {tab === 'orders' ? (
        <div className="max-w-6xl">
          <OrdersSection
            month={month}
            onlyOvernight
            field="hotel_orders"
            companyLabel="ホテル名"
            addLabel="宿泊手配を追加"
            notePlaceholder="ホテルの連絡先など"
          />
        </div>
      ) : (


      <div className="max-w-5xl">
        <div>
          <div className="mb-3">
            <Segments
              value={filter}
              onChange={setFilter}
              options={[
                { key: 'all', label: 'すべて', count: rows.length },
                { key: 'missing', label: '未予約', count: count('missing') },
                { key: 'pending', label: '予約中', count: count('pending') },
              ]}
            />
          </div>

          {byDate.length === 0 ? (
            <Empty>{tr('該当する宿泊はありません')}</Empty>
          ) : (
            <div className="overflow-hidden rounded-lg border border-line bg-white">
              {byDate.map((d) => {
                const list = shown.filter((r) => r.date === d);
                return (
                  <section key={d}>
                    <div className="flex items-center gap-3 border-b border-line bg-sand px-4 py-2 text-sm">
                      <b className="text-brand">{md(d)}</b>
                    </div>
                    {list.map((r) => (
                      <div key={`${r.trip.id}-${r.night}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-b border-line/70 px-4 py-3 last:border-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_90px_110px]">
                        <TripLink id={r.trip.id} title={r.trip.title} sub={`${tr('{n}泊目', { n: r.night })} ・ ${tr('{n}名', { n: r.trip.pax })}`} />
                        <div className="order-3 col-span-2 min-w-0 text-sm md:order-none md:col-span-1">
                          {r.acc ? <span className="block truncate text-[#2B3A34]">{td(r.acc.hotel_name)}</span> : <span className="text-[#9AA69F]">—</span>}
                        </div>
                        <div className="order-2 md:order-none">
                          <Chip tone={ROW_LABEL[r.status].tone}>{tr(ROW_LABEL[r.status].label)}</Chip>
                        </div>
                        <div className="order-4 col-span-2 md:order-none md:col-span-1 md:text-right">
                          {r.status === 'missing' ? (
                            <button className={btnOutline} onClick={() => setEdit(r)}>
                              {tr('ホテルを決める')}
                            </button>
                          ) : r.status === 'pending' ? (
                            <button className={btnOutline} onClick={() => markArranged(r)}>
                              {tr('予約できた')}
                            </button>
                          ) : (
                            <button className="text-xs text-[#6B7B74] hover:text-brand hover:underline" onClick={() => setEdit(r)}>
                              {tr('変更')}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          )}
        </div>

      </div>

      )}

      {edit && (
        <AccommodationModal
          tripTitle={td(edit.trip.title)}
          pax={edit.trip.pax}
          date={edit.date}
          night={edit.night}
          acc={edit.acc}
          onClose={() => setEdit(null)}
          onSave={async (acc) => {
            await save(edit, acc);
            setEdit(null);
            toast.show(tr('{date} の宿泊を保存しました', { date: md(edit.date) }), { tone: 'success' });
          }}
        />
      )}
    </div>
  );
}
