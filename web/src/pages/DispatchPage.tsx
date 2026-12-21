import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DispatchArrangement, TripWithMeta, Vehicle } from '../../../shared/types';
import { getTripsWithMeta, getVehicles, updateMetadata } from '../lib/api';
import { addDays, diffDays, dow, md, mondayOf, parseISO, todayISO } from '../lib/date';
import { PAGE_COLOR, TYPE_COLOR, vehicleLabel } from '../lib/labels';
import { IconBus, NavBus } from '../components/Icons';
import { useToast } from '../components/Toast';
import { OrdersSection } from '../components/OrdersPanel';
import { Empty, Modal, MonthNav, PageHeader, Tabs, TripLink, btnGhost, btnOutline, btnPrimary, inputCls, labelCls } from '../components/ui';
import { tr, td, hd } from '../lib/i18n';

/** 乗務員の名簿（デモ用） */
const DRIVERS = ['比嘉 健', '金城 誠', '大城 翔', '宮城 亮', '新垣 守', '玉那覇 勇', '上原 隆', '島袋 大'];
const GUIDES = ['王 麗（中国語）', '陳 美玲（中国語）', '林 志明（中国語）', '李 華（中国語）'];
const DAYS = 14;

const baseName = (d: string) => d.replace(/（.*?）/g, '').trim();

function onDay(t: TripWithMeta, d: string) {
  return t.start_date <= d && t.end_date >= d;
}

/** その日の問題（運転手が決まっていない・同じ人が2台に入っている） */
function issuesFor(t: TripWithMeta, dayTrips: TripWithMeta[]): { dup: boolean; text: string }[] {
  const out: { dup: boolean; text: string }[] = [];
  const drivers = t.metadata.dispatch?.drivers ?? [];
  if (drivers.length === 0) out.push({ dup: false, text: tr('運転手が未定') });
  for (const dr of drivers) {
    const other = dayTrips.find((o) => o.id !== t.id && (o.metadata.dispatch?.drivers ?? []).some((x) => baseName(x) === baseName(dr)));
    if (other) out.push({ dup: true, text: tr('{name} が「{title}」と重複', { name: td(baseName(dr)), title: td(other.title) }) });
  }
  return out;
}

export function DispatchPage() {
  const toast = useToast();
  const today = todayISO();
  const [from, setFrom] = useState(() => addDays(mondayOf(today), -7));
  const [day, setDay] = useState(today);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [trips, setTrips] = useState<TripWithMeta[]>([]);
  const [edit, setEdit] = useState<TripWithMeta | null>(null);
  const [tab, setTab] = useState<'orders' | 'days'>('orders');
  const [month, setMonth] = useState(() => today.slice(0, 8) + '01');
  const to = addDays(from, DAYS - 1);

  const load = useCallback(async () => {
    const [v, t] = await Promise.all([getVehicles(), getTripsWithMeta(from, to)]);
    setVehicles(v);
    setTrips(t);
  }, [from, to]);
  useEffect(() => {
    void load();
  }, [load]);

  const dates = useMemo(() => Array.from({ length: DAYS }, (_, i) => addDays(from, i)), [from]);
  const dayTrips = trips.filter((t) => onDay(t, day));
  const issueCount = (d: string) => {
    const list = trips.filter((t) => onDay(t, d));
    return list.filter((t) => issuesFor(t, list).length > 0).length;
  };
  const busyDrivers = new Map<string, TripWithMeta>();
  for (const t of dayTrips) for (const d of t.metadata.dispatch?.drivers ?? []) busyDrivers.set(baseName(d), t);


  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <PageHeader
        title={hd('配車手配')}
        icon={<NavBus size={22} />}
        color={PAGE_COLOR.dispatch}
        lead={tr('バス会社への連絡と、日ごとの車両・運転手です。')}
        right={tab === 'orders' ? <MonthNav month={month} onChange={setMonth} /> : undefined}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        options={[
          { key: 'orders', label: 'バス会社への連絡' },
          { key: 'days', label: '日ごとの車両' },
        ]}
      />
      {tab === 'orders' ? (
        <div className="max-w-6xl">
          <OrdersSection
            month={month}
            field="bus_orders"
            companyLabel="バス会社名"
            addLabel="配車手配を追加"
            notePlaceholder="バス会社の連絡先など"
          />
        </div>
      ) : (
        <>

      {/* 日付の帯 */}
      <div className="mb-5 flex items-center gap-2">
        <button className="rounded-md border border-line bg-white px-3 py-2 text-sm hover:bg-sand" onClick={() => setFrom(addDays(from, -7))} aria-label={tr('前の週')}>
          ‹
        </button>
        <div className="flex flex-1 gap-1.5 overflow-x-auto pb-1">
          {dates.map((d) => {
            const n = trips.filter((t) => onDay(t, d)).length;
            const iss = issueCount(d);
            const w = dow(d);
            const on = d === day;
            return (
              <button
                key={d}
                onClick={() => setDay(d)}
                className={`relative flex min-w-[60px] flex-1 flex-col items-center rounded-lg border px-2 py-2 ${
                  on ? 'border-brand bg-brand text-white' : 'border-line bg-white hover:bg-sand'
                }`}
              >
                <span className={`text-[11px] ${on ? 'text-white/70' : parseISO(d).getDay() === 6 ? 'text-teal' : parseISO(d).getDay() === 0 ? 'text-terra' : 'text-[#9AA69F]'}`}>{w}</span>
                <span className="text-lg font-bold leading-tight">{parseISO(d).getDate()}</span>
                {d === today && <span className={`text-[10px] font-bold ${on ? 'text-gold' : 'text-brand-2'}`}>{tr('今日')}</span>}
                <span className={`text-[10px] ${on ? 'text-white/70' : 'text-[#9AA69F]'}`}>{tr('{n}台', { n })}</span>
                {iss > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-md bg-terra" title={tr('運転手が決まっていない車両があります')} />}
              </button>
            );
          })}
        </div>
        <button className="rounded-md border border-line bg-white px-3 py-2 text-sm hover:bg-sand" onClick={() => setFrom(addDays(from, 7))} aria-label={tr('次の週')}>
          ›
        </button>
      </div>

      {dayTrips.length === 0 ? (
        <Empty>{tr('{date} に動く車両はありません', { date: md(day) })}</Empty>
      ) : (
        <div className="max-w-5xl overflow-x-auto rounded-lg border border-line bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-sand text-left text-xs text-[#6B7B74]">
                <th className="px-4 py-2.5 font-medium">{tr('車両')}</th>
                <th className="px-3 py-2.5 font-medium">{tr('案件')}</th>
                <th className="px-3 py-2.5 font-medium">{tr('運転手')}</th>
                <th className="px-3 py-2.5 font-medium">{tr('ガイド')}</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {vehicles
                .map((v) => ({ v, t: dayTrips.find((x) => x.vehicle_id === v.id) }))
                .filter((x): x is { v: Vehicle; t: TripWithMeta } => !!x.t)
                .map(({ v, t }) => {
                  const dsp = t.metadata.dispatch;
                  const iss = issuesFor(t, dayTrips);
                  const dayNo = diffDays(t.start_date, day) + 1;
                  const total = diffDays(t.start_date, t.end_date) + 1;
                  return (
                    <tr key={v.id} className="border-b border-line/70 align-top last:border-0">
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex items-center gap-2 font-bold text-[#2B3A34]">
                          <span className="grid h-7 w-7 place-items-center rounded-lg text-white" style={{ background: TYPE_COLOR[v.vehicle_type] }}>
                            <IconBus size={16} />
                          </span>
                          {vehicleLabel(v, false)}
                        </div>
                        <div className="pl-9 text-xs text-[#8A9790]">
                          {tr('{n}名', { n: t.pax })} / {tr('{n}席', { n: v.capacity })}
                        </div>
                      </td>
                      <td className="max-w-[240px] px-3 py-3">
                        <TripLink id={t.id} title={t.title} sub={`${tr('{total}日間の{n}日目', { total, n: dayNo })}${dayNo === 1 && dsp ? ` ・ ${tr('{time}集合', { time: dsp.meeting_at.slice(11, 16) })}` : ''}`} />
                      </td>
                      <td className="px-3 py-3">
                        {(dsp?.drivers ?? []).length === 0 ? <span className="font-bold text-terra">{tr('未定')}</span> : dsp?.drivers.map(td).join(', ')}
                        {iss
                          .filter((m) => m.dup)
                          .map((m) => (
                            <div key={m.text} className="text-xs text-terra">
                              {m.text}
                            </div>
                          ))}
                      </td>
                      <td className="px-3 py-3">{dsp?.guide ? baseName(dsp.guide) : <span className="text-[#9AA69F]">{tr('なし')}</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button className={btnOutline} onClick={() => setEdit(t)}>
                          {tr('運転手を決める')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
          {vehicles.length > dayTrips.length && (
            <p className="border-t border-line px-4 py-2.5 text-xs text-[#8A9790]">
              {tr('空いている車両：')}
              {vehicles
                .filter((v) => !dayTrips.some((t) => t.vehicle_id === v.id))
                .map((v) => vehicleLabel(v, false))
                .join(', ')}
            </p>
          )}
        </div>
      )}

        </>
      )}

      {edit && (
        <CrewModal
          trip={edit}
          others={trips.filter((o) => o.id !== edit.id && o.end_date >= edit.start_date && o.start_date <= edit.end_date)}
          onClose={() => setEdit(null)}
          onSave={async (dsp) => {
            await updateMetadata(edit.id, { dispatch: dsp });
            setEdit(null);
            await load();
            toast.show(tr('「{title}」の運転手を保存しました', { title: td(edit.title) }), { tone: 'success' });
          }}
        />
      )}
    </div>
  );
}

function CrewModal({ trip, others, onClose, onSave }: { trip: TripWithMeta; others: TripWithMeta[]; onClose: () => void; onSave: (d: DispatchArrangement) => void }) {
  const [d, setD] = useState<DispatchArrangement>(
    trip.metadata.dispatch ?? { drivers: [], guide: null, meeting_point: '那覇空港 国際線ターミナル', meeting_at: `${trip.start_date}T09:00:00+09:00`, status: 'pending' },
  );
  const busy = (name: string) => others.find((o) => (o.metadata.dispatch?.drivers ?? []).some((x) => baseName(x) === name));
  const picked = d.drivers.map(baseName);
  const toggle = (name: string) => {
    setD((x) => {
      const has = x.drivers.some((y) => baseName(y) === name);
      const next = has ? x.drivers.filter((y) => baseName(y) !== name) : [...x.drivers, x.drivers.length ? `${name}（交代）` : name];
      return { ...x, drivers: next };
    });
  };
  const days = diffDays(trip.start_date, trip.end_date) + 1;

  return (
    <Modal
      title={tr('運転手を決める')}
      onClose={onClose}
      footer={
        <>
          <button className={btnGhost} onClick={onClose}>
            {tr('キャンセル')}
          </button>
          <button className={btnPrimary} onClick={() => onSave(d)}>
            {tr('保存する')}
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-[#6B7B74]">
        {td(trip.title)} ・ {md(trip.start_date)}〜{md(trip.end_date)}（{tr('{n}日間', { n: days })}）・ {tr('{n}名', { n: trip.pax })}
      </p>
      <label className={labelCls}>{tr('運転手（{hint}）', { hint: days >= 4 ? tr('4日以上なので2名がおすすめ') : tr('1名以上') })}</label>
      <div className="mb-4 grid grid-cols-2 gap-2">
        {DRIVERS.map((name) => {
          const b = busy(name);
          const on = picked.includes(name);
          return (
            <button
              key={name}
              onClick={() => toggle(name)}
              className={`rounded-md border px-3 py-2 text-left text-sm ${on ? 'border-brand bg-brand-50 font-bold text-brand' : 'border-line hover:bg-sand'}`}
            >
              {on ? '✓ ' : ''}
              {td(name)}
              {b && <span className="block truncate text-[11px] font-normal text-terra">{tr('同じ期間に「{title}」', { title: td(b.title) })}</span>}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className={labelCls}>{tr('ガイド')}</label>
          <select className={inputCls} value={d.guide ?? ''} onChange={(e) => setD({ ...d, guide: e.target.value || null })}>
            <option value="">{tr('なし')}</option>
            {GUIDES.map((g) => (
              <option key={g} value={g}>
                {td(g)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls}>{tr('集合時刻（{date}）', { date: md(trip.start_date) })}</label>
          <input
            type="time"
            className={inputCls}
            value={d.meeting_at.slice(11, 16)}
            onChange={(e) => setD({ ...d, meeting_at: `${trip.start_date}T${e.target.value}:00+09:00` })}
          />
        </div>
        <div>
          <label className={labelCls}>{tr('状態')}</label>
          <select className={inputCls} value={d.status} onChange={(e) => setD({ ...d, status: e.target.value === 'confirmed' ? 'confirmed' : 'pending' })}>
            <option value="pending">{tr('未確定')}</option>
            <option value="confirmed">{tr('確定')}</option>
          </select>
        </div>
        <div className="col-span-2">
          <label className={labelCls}>{tr('集合場所')}</label>
          <input className={inputCls} value={d.meeting_point} onChange={(e) => setD({ ...d, meeting_point: e.target.value })} />
        </div>
      </div>
    </Modal>
  );
}
