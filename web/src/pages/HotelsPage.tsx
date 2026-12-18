import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AccommodationArrangement, TripWithMeta } from '../../../shared/types';
import { getTripsWithMeta, updateMetadata } from '../lib/api';
import { addDays, diffDays, md, todayISO } from '../lib/date';
import { useToast } from '../components/Toast';
import { IconBed } from '../components/Icons';
import { PAGE_COLOR } from '../lib/labels';
import { OrdersSection } from '../components/OrdersPanel';
import { Chip, Empty, Modal, MonthNav, PageHeader, Segments, Tabs, TripLink, btnGhost, btnOutline, btnPrimary, inputCls, labelCls, monthRange } from '../components/ui';

type RowStatus = 'missing' | 'pending' | 'arranged' | 'cancelled';
interface Row {
  trip: TripWithMeta;
  night: number;
  date: string;
  acc: AccommodationArrangement | null;
  status: RowStatus;
}

const HOTELS = [
  { name: 'ホテル那覇シティ', area: '那覇市' },
  { name: '那覇ポートホテル', area: '那覇市' },
  { name: 'リゾートホテル海風', area: '恩納村' },
  { name: '美ら海ビューホテル', area: '本部町' },
  { name: '名護ベイリゾート', area: '名護市' },
  { name: '北谷サンセットホテル', area: '北谷町' },
];

const ROW_LABEL: Record<RowStatus, { label: string; tone: 'terra' | 'gold' | 'green' | 'gray' }> = {
  missing: { label: '未予約', tone: 'terra' },
  pending: { label: '予約中', tone: 'gold' },
  arranged: { label: '予約済み', tone: 'green' },
  cancelled: { label: '取消', tone: 'gray' },
};

/** 人数から部屋数の目安（ツイン中心、奇数ならシングル1室） */
export function roomsFor(pax: number): string {
  const tw = Math.floor(pax / 2);
  return pax % 2 === 0 ? `ツイン ${tw}室` : `ツイン ${tw}室・シングル 1室`;
}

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
    const list = [...(row.trip.metadata.accommodations ?? []).filter((a) => a.night !== row.night), next].sort((a, b) => a.night - b.night);
    await updateMetadata(row.trip.id, { accommodations: list });
    await load();
  };

  const markArranged = async (row: Row) => {
    if (!row.acc) return;
    await save(row, { ...row.acc, status: 'arranged' });
    toast.show(`${row.acc.hotel_name}（${md(row.date)}）を予約済みにしました`, { tone: 'success' });
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <PageHeader title="宿泊手配" lead="ホテルへの連絡と、泊ごとの予約状況です。" icon={<IconBed size={24} />} color={PAGE_COLOR.hotels} right={<MonthNav month={month} onChange={setMonth} />} />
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
            <Empty>該当する宿泊はありません</Empty>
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
                        <TripLink id={r.trip.id} title={r.trip.title} sub={`${r.night}泊目 ・ ${r.trip.pax}名`} />
                        <div className="order-3 col-span-2 min-w-0 text-sm md:order-none md:col-span-1">
                          {r.acc ? <span className="block truncate text-[#2B3A34]">{r.acc.hotel_name}</span> : <span className="text-[#9AA69F]">—</span>}
                        </div>
                        <div className="order-2 md:order-none">
                          <Chip tone={ROW_LABEL[r.status].tone}>{ROW_LABEL[r.status].label}</Chip>
                        </div>
                        <div className="order-4 col-span-2 md:order-none md:col-span-1 md:text-right">
                          {r.status === 'missing' ? (
                            <button className={btnOutline} onClick={() => setEdit(r)}>
                              ホテルを決める
                            </button>
                          ) : r.status === 'pending' ? (
                            <button className={btnOutline} onClick={() => markArranged(r)}>
                              予約できた
                            </button>
                          ) : (
                            <button className="text-xs text-[#6B7B74] hover:text-brand hover:underline" onClick={() => setEdit(r)}>
                              変更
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
        <HotelModal
          row={edit}
          onClose={() => setEdit(null)}
          onSave={async (acc) => {
            await save(edit, acc);
            setEdit(null);
            toast.show(`${md(edit.date)} の宿泊を保存しました`, { tone: 'success' });
          }}
        />
      )}
    </div>
  );
}

function HotelModal({ row, onClose, onSave }: { row: Row; onClose: () => void; onSave: (a: AccommodationArrangement) => void }) {
  const [a, setA] = useState<AccommodationArrangement>(
    row.acc ?? { night: row.night, hotel_name: HOTELS[0].name, area: HOTELS[0].area, rooms: roomsFor(row.trip.pax), meals: '2食付（朝・夕）', status: 'pending' },
  );
  const set = <K extends keyof AccommodationArrangement>(k: K, v: AccommodationArrangement[K]) => setA((x) => ({ ...x, [k]: v }));
  return (
    <Modal
      title={`${md(row.date)} の宿泊（${row.night}泊目）`}
      onClose={onClose}
      footer={
        <>
          <button className={btnGhost} onClick={onClose}>
            キャンセル
          </button>
          <button className={btnPrimary} disabled={!a.hotel_name.trim()} onClick={() => onSave({ ...a, hotel_name: a.hotel_name.trim() })}>
            保存する
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-[#6B7B74]">
        {row.trip.title} ・ {row.trip.pax}名
      </p>
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className={labelCls}>ホテル</label>
          <input
            className={inputCls}
            value={a.hotel_name}
            onChange={(e) => {
              const h = HOTELS.find((x) => x.name === e.target.value);
              setA((x) => ({ ...x, hotel_name: e.target.value, area: h ? h.area : x.area }));
            }}
          />
        </div>
        <div>
          <label className={labelCls}>エリア</label>
          <input className={inputCls} value={a.area} onChange={(e) => set('area', e.target.value)} />
        </div>
        <div>
          <label className={labelCls}>食事</label>
          <select className={inputCls} value={a.meals} onChange={(e) => set('meals', e.target.value)}>
            {['2食付（朝・夕）', '朝食付', '素泊まり'].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className={labelCls}>部屋（目安：{roomsFor(row.trip.pax)}）</label>
          <input className={inputCls} value={a.rooms} onChange={(e) => set('rooms', e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>状態</label>
          <div className="flex gap-1 rounded-md border border-line p-1">
            {(['pending', 'arranged', 'cancelled'] as const).map((s) => (
              <button key={s} className={`flex-1 rounded-lg py-1.5 text-xs ${a.status === s ? 'bg-brand font-bold text-white' : 'text-[#44544D] hover:bg-sand'}`} onClick={() => set('status', s)}>
                {ROW_LABEL[s].label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
