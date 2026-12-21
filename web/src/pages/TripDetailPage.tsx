import { useEffect, useState } from 'react';
import type { AccommodationArrangement, ItineraryItem, ItineraryItemInput, TripDetail } from '../../../shared/types';
import { createItem, deleteItem, getTrip, reorderItem, updateItem, updateMetadata } from '../lib/api';
import { saveNightPatch } from '../lib/hotelSync';
import { AccommodationModal, ACC_STATUS_LABEL } from '../components/AccommodationModal';
import { addDays, diffDays, duration, km, longDate, md, yen } from '../lib/date';
import { DAY_COLOR, STATUS_LABEL, STATUS_STYLE, TYPE_COLOR, vehicleLabel } from '../lib/labels';
import { AiPanel } from '../components/AiPanel';
import { DayAccordion } from '../components/DayAccordion';
import { IconBed, IconBus, IconDoc, IconMap } from '../components/Icons';
import { AiMark } from '../components/AiPanel';
import { RouteMap, type MapKey } from '../components/RouteMap';
import { useToast } from '../components/Toast';
import sample from '../../../shared/sample-data.json';
import { tr, td, hd } from '../lib/i18n';

// 地図画像があるのはサンプルの代表案件だけ
const MAP_TRIP_ID = (sample as { trips: { id: string }[] }).trips[0].id;

type Tab = 'itinerary' | 'arrange';

export function TripDetailPage({ id }: { id: string }) {
  const toast = useToast();
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('itinerary');
  const [openDay, setOpenDay] = useState<number | null>(0);
  const [mapKey, setMapKey] = useState<MapKey>('d1');
  const [hoverPin, setHoverPin] = useState<string | null>(null);
  const [ai, setAi] = useState(false);
  const [nightEdit, setNightEdit] = useState<number | null>(null);

  useEffect(() => {
    setTrip(null);
    getTrip(id)
      .then(setTrip)
      .catch(() => setErr(tr('案件が見つかりませんでした')));
  }, [id]);

  if (err) {
    return (
      <div className="p-10 text-center">
        <p className="text-[#6B7B74]">{err}</p>
        <a href="#/" className="mt-4 inline-block text-brand-2 underline">
          {tr('案件一覧へ戻る')}
        </a>
      </div>
    );
  }
  if (!trip) return <div className="p-10 text-center text-sm text-[#9AA69F]">{tr('読み込み中…')}</div>;

  const nights = diffDays(trip.start_date, trip.end_date);
  const routes = trip.metadata.routes ?? [];
  const hasMap = trip.id === MAP_TRIP_ID;
  const pay = trip.metadata.payment;
  const disp = trip.metadata.dispatch;
  const acc = trip.metadata.accommodations ?? [];
  const st = STATUS_STYLE[trip.status];

  const toggleDay = (d: number) => {
    const next = openDay === d ? null : d;
    setOpenDay(next);
    if (hasMap) setMapKey(next === null ? 'all' : (`d${next + 1}` as MapKey));
  };

  const onReorder = async (day: number, ordered: ItineraryItem[], movedId: string) => {
    // 動かした1件だけ、前後の間の番号にする（1行だけ更新すれば済む）
    const idx = ordered.findIndex((i) => i.id === movedId);
    const prev = ordered[idx - 1]?.sort_order ?? 0;
    const next = ordered[idx + 1]?.sort_order ?? prev + 200;
    const sort_order = Math.floor((prev + next) / 2);
    const prevItems = trip.items;
    setTrip({
      ...trip,
      items: trip.items
        .map((i) => (i.id === movedId ? { ...i, sort_order } : i))
        .sort((a, b) => a.day_index - b.day_index || a.sort_order - b.sort_order),
    });
    try {
      await reorderItem(movedId, day, sort_order);
      toast.show(tr('順番を入れ替えました（時刻は必要に応じて直してください）'), { tone: 'success', ms: 3000 });
    } catch {
      setTrip({ ...trip, items: prevItems });
      toast.show(tr('保存できませんでした'), { tone: 'error' });
    }
  };

  const sortItems = (xs: ItineraryItem[]) => [...xs].sort((a, b) => a.day_index - b.day_index || a.sort_order - b.sort_order);
  const fail = (e: unknown) => toast.show(e instanceof Error ? e.message : tr('保存できませんでした'), { tone: 'error' });

  /** 予定の追加：API はその日の最後に入れるので、時刻が前なら時刻順の位置へ1行だけ動かす */
  const onAdd = async (v: ItineraryItemInput) => {
    const created = await createItem(trip.id, v);
    const day = trip.items.filter((i) => i.day_index === v.day_index);
    const at = day.findIndex((i) => i.time > v.time);
    let item = created;
    if (at >= 0) {
      const prev = day[at - 1]?.sort_order ?? 0;
      const sort_order = Math.floor((prev + day[at].sort_order) / 2);
      if (sort_order > prev) {
        await reorderItem(created.id, v.day_index, sort_order).catch(() => undefined);
        item = { ...created, sort_order };
      }
    }
    setTrip((t) => (t ? { ...t, items: sortItems([...t.items, item]) } : t));
    toast.show(tr('Day{n} に「{title}」を追加しました', { n: v.day_index + 1, title: td(v.title) }), { tone: 'success' });
  };

  /** 予定の変更：日を移したら、移した先の最後に入れる */
  const onUpdate = async (item: ItineraryItem, v: ItineraryItemInput) => {
    const moved = item.day_index !== v.day_index;
    const sort_order = moved ? Math.max(0, ...trip.items.filter((i) => i.day_index === v.day_index).map((i) => i.sort_order)) + 100 : undefined;
    const saved = await updateItem(item.id, { ...v, sort_order });
    setTrip((t) => (t ? { ...t, items: sortItems(t.items.map((i) => (i.id === item.id ? saved : i))) } : t));
    toast.show(moved ? tr('Day{n} に移しました', { n: v.day_index + 1 }) : tr('予定を変更しました'), { tone: 'success' });
  };

  /** 予定の削除：すぐ消して、6秒間は「元に戻す」で戻せる */
  const onDelete = async (item: ItineraryItem) => {
    setTrip((t) => (t ? { ...t, items: t.items.filter((i) => i.id !== item.id) } : t));
    try {
      await deleteItem(item.id);
    } catch (e) {
      setTrip((t) => (t ? { ...t, items: sortItems([...t.items, item]) } : t));
      return fail(e);
    }
    toast.show(tr('「{title}」を削除しました', { title: td(item.title) }), {
      action: {
        label: tr('元に戻す'),
        onClick: async () => {
          try {
            const back = await createItem(trip.id, { day_index: item.day_index, time: item.time, title: item.title, note: item.note, pin_label: item.pin_label });
            await reorderItem(back.id, item.day_index, item.sort_order);
            setTrip((t) => (t ? { ...t, items: sortItems([...t.items, { ...back, sort_order: item.sort_order }]) } : t));
          } catch (e) {
            fail(e);
          }
        },
      },
    });
  };

  /** 1泊分の宿泊を保存（ホテルへの連絡も自動でそろえる） */
  const onSaveNight = async (a: AccommodationArrangement) => {
    const patch = saveNightPatch(trip.metadata, a);
    try {
      await updateMetadata(trip.id, patch);
    } catch (e) {
      return fail(e);
    }
    setTrip((t) => (t ? { ...t, metadata: { ...t.metadata, ...patch } } : t));
    setNightEdit(null);
    const added = !!patch.hotel_orders && patch.hotel_orders.length > (trip.metadata.hotel_orders ?? []).length;
    toast.show(added ? tr('{n}泊目を保存し、「{hotel}」をホテルへの連絡（未連絡）に追加しました', { n: a.night, hotel: td(a.hotel_name) }) : tr('{n}泊目を保存しました', { n: a.night }), { tone: 'success', ms: 3200 });
  };

  const arrangedNights = acc.filter((a) => a.night <= nights && a.status === 'arranged').length;
  const missingNights = Array.from({ length: nights }, (_, n) => n + 1).filter((n) => !acc.some((a) => a.night === n && a.status !== 'cancelled')).length;
  const outsideNights = acc.filter((a) => a.night > nights && a.status !== 'cancelled');

  const dayKeys: { key: MapKey; label: string }[] = [
    { key: 'all', label: tr('全行程') },
    ...routes.map((r) => ({ key: `d${r.day_index + 1}` as MapKey, label: `Day${r.day_index + 1}` })),
  ];
  const currentRoute =
    mapKey === 'all'
      ? routes.reduce((a, r) => ({ distance_m: a.distance_m + r.distance_m, duration_s: a.duration_s + r.duration_s }), { distance_m: 0, duration_s: 0 })
      : routes.find((r) => r.day_index === Number(mapKey.slice(1)) - 1);

  return (
    <div className="mx-auto max-w-[1600px] p-4 md:p-6">
      <nav className="mb-3 text-sm text-[#6B7B74]">
        <a href="#/" className="hover:text-brand hover:underline">
          {hd('案件一覧')}
        </a>
        <span className="mx-2">›</span>
        <span className="text-[#2B3A34]">{td(trip.title)}</span>
      </nav>
      {/* 見出し */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-brand">{td(trip.title)}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#44544D]">
            <span className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${st.dot}`} />
              {STATUS_LABEL[trip.status]}
            </span>
            <span>
              {md(trip.start_date)}〜{md(trip.end_date)}（{nights > 0 ? tr('{n}泊{d}日', { n: nights, d: nights + 1 }) : tr('日帰り')}）
            </span>
            <span>{tr('{n}名', { n: trip.pax })}</span>
            <span>{trip.vehicle ? vehicleLabel(trip.vehicle) : tr('車両 未定')}</span>
            {trip.language && <span>{td(trip.language)}</span>}
          </p>
        </div>
        <button
          className="group flex items-center gap-2.5 rounded-full bg-[#0F0F10] py-1.5 pl-1.5 pr-4 text-sm font-bold text-white shadow-md transition hover:bg-[#26272B]"
          onClick={() => setAi(true)}
        >
          <AiMark />
          <span className="flex flex-col items-start leading-tight">
            <span>{tr('AI に相談')}</span>
            <span className="text-[10px] font-medium text-white/55">DeepSeek</span>
          </span>
        </button>
      </div>
      {/* タブ */}
      <div className="mb-4 flex gap-1 border-b border-line">
        {(
          [
            { key: 'itinerary', label: '旅程' },
            { key: 'arrange', label: '宿泊・車両・見積' },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            className={`-mb-px border-b-[3px] px-5 py-2.5 text-sm ${tab === t.key ? 'border-gold font-bold text-brand' : 'border-transparent text-[#6B7B74] hover:text-brand'}`}
            onClick={() => setTab(t.key)}
          >
            {hd(t.label)}
          </button>
        ))}
      </div>
      {tab === 'itinerary' ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(360px,1fr)]">
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              {hasMap &&
                dayKeys.map((d) => (
                  <button
                    key={d.key}
                    className={`rounded-md border px-3 py-1 text-xs font-bold ${mapKey === d.key ? 'text-white' : 'bg-white hover:brightness-95'}`}
                    style={(() => {
                      const c = d.key === 'all' ? '#1F4237' : DAY_COLOR[(Number(d.key.slice(1)) - 1) % DAY_COLOR.length];
                      return mapKey === d.key ? { background: c, borderColor: c } : { color: c, borderColor: `${c}55` };
                    })()}
                    onClick={() => {
                      setMapKey(d.key);
                      setOpenDay(d.key === 'all' ? null : Number(d.key.slice(1)) - 1);
                    }}
                  >
                    {tr(d.label)}
                  </button>
                ))}
              {hasMap && currentRoute && (
                <span className="ml-auto text-sm text-[#44544D]">
                  <b className="text-brand">{km(currentRoute.distance_m)}</b> ・ {duration(currentRoute.duration_s)}
                </span>
              )}
            </div>
            <div className="h-[460px] md:h-[560px]">
              {hasMap ? (
                <RouteMap mapKey={mapKey} highlight={mapKey === 'all' ? null : hoverPin} />
              ) : (
                <div className="grid h-full place-items-center bg-[#EAF4FB] p-8 text-center">
                  <div>
                    <IconMap size={40} className="mx-auto text-[#8FB8D8]" />
                    <p className="mt-3 font-bold text-[#3D6E94]">{tr('ルート地図はここに表示されます')}</p>
                    <p className="mt-1 text-sm text-[#6B8BA6]">
                      {tr('デモ版では「上海晴空旅行社 沖縄周遊」だけ地図を用意しています。')}
                      <br />
                      {tr('本番では ESRI社の ArcGIS につなぎます。')}
                    </p>
                    <a href={`#/trips/${MAP_TRIP_ID}`} className="mt-4 inline-block rounded-md bg-white px-4 py-2 text-sm text-brand-2  hover:underline">
                      {tr('地図のある案件を見る')}
                    </a>
                  </div>
                </div>
              )}
            </div>
            <p className="border-t border-[#F3C9C4] bg-[#FDECEA] px-4 py-2.5 text-xs font-bold leading-relaxed text-[#C62828]">
              {tr('注釈：ルート地図は［ESRI社のArcGIS］を用いて、MCPとの接続を前提としたAIエージェントに組み込む予定です')}
            </p>
          </div>
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-bold text-brand">{hd('日ごとの旅程')}</h2>
              {nights > 0 && (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${missingNights > 0 ? 'bg-[#FBEDE6] text-terra' : 'bg-brand-50 text-brand'}`}>
                  {tr('宿泊 {a}/{n}泊 予約済み', { a: arrangedNights, n: nights })}{missingNights > 0 ? tr('・未手配 {n}泊', { n: missingNights }) : ''}
                </span>
              )}
            </div>
            <DayAccordion
              startDate={trip.start_date}
              nights={nights}
              items={trip.items}
              routes={routes}
              accommodations={acc}
              onAdd={onAdd}
              onUpdate={onUpdate}
              onDelete={onDelete}
              onEditNight={setNightEdit}
              openDay={openDay}
              onToggle={toggleDay}
              hoverPin={hoverPin}
              onHoverPin={setHoverPin}
              onReorder={onReorder}
            />
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          <section className="rounded-xl border border-line bg-white p-5 lg:col-span-2">
            <h2 className="mb-3 flex items-center gap-2 font-bold text-brand">
              <IconBed size={20} className="text-gold" />
              {hd('宿泊')}
            </h2>
            {nights === 0 ? (
              <p className="text-sm text-[#9AA69F]">{tr('日帰りのため宿泊はありません')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs text-[#6B7B74]">
                      <th className="py-2 pr-3 font-medium">{tr('泊')}</th>
                      <th className="py-2 pr-3 font-medium">{tr('ホテル')}</th>
                      <th className="py-2 pr-3 font-medium">{tr('部屋')}</th>
                      <th className="py-2 pr-3 font-medium">{tr('食事')}</th>
                      <th className="py-2 pr-3 font-medium">{tr('状態')}</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {Array.from({ length: nights }, (_, n) => n + 1).map((night) => {
                      const a = acc.find((x) => x.night === night);
                      return (
                        <tr key={night} className="border-b border-line/60 last:border-0">
                          <td className="py-3 pr-3 text-[#6B7B74]">
                            {tr('{n}泊目', { n: night })}
                            <div className="text-xs text-[#9AA69F]">{md(addDays(trip.start_date, night - 1))}</div>
                          </td>
                          {a ? (
                            <>
                              <td className="py-3 pr-3">
                                <div className="font-bold text-[#2B3A34]">{td(a.hotel_name)}</div>
                                <div className="text-xs text-[#9AA69F]">{td(a.area)}</div>
                              </td>
                              <td className="py-3 pr-3">{td(a.rooms)}</td>
                              <td className="py-3 pr-3">{td(a.meals)}</td>
                              <td className="py-3 pr-3">
                                <span
                                  className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${
                                    a.status === 'arranged' ? 'bg-brand-100 text-brand' : a.status === 'cancelled' ? 'bg-sand text-[#8A9790]' : 'bg-gold-50 text-[#7A5D10]'
                                  }`}
                                >
                                  {ACC_STATUS_LABEL[a.status]}
                                </span>
                              </td>
                            </>
                          ) : (
                            <td colSpan={4} className="py-3 pr-3">
                              <span className="rounded-md bg-[#FBEDE6] px-2.5 py-0.5 text-xs font-bold text-terra">{tr('未手配')}</span>
                            </td>
                          )}
                          <td className="py-3 text-right">
                            <button className="rounded-md border border-brand-2 px-3 py-1 text-xs font-bold text-brand-2 hover:bg-brand-50" onClick={() => setNightEdit(night)}>
                              {a ? tr('変更') : tr('入力')}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {outsideNights.length > 0 && (
                  <p className="mt-3 rounded-md bg-[#FBEDE6] px-3 py-2 text-xs text-terra">
                    {tr('日程を短くしたため、{list} が旅行期間の外に残っています。ホテルへの取消連絡を忘れないでください。', { list: outsideNights.map((a) => `${tr('{n}泊目', { n: a.night })}（${td(a.hotel_name)}）`).join(', ') })}
                  </p>
                )}
                <a href="#/hotels" className="mt-3 inline-block text-xs text-brand-2 hover:underline">
                  {tr('ホテルへの連絡状況は「宿泊手配」で確認 ›')}
                </a>
              </div>
            )}
            <h2 className="mb-3 mt-6 flex items-center gap-2 font-bold text-brand">
              <IconBus size={20} className="text-gold" />
              {hd('車両')}
            </h2>
            {disp ? (
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                {[
                  ['車両', trip.vehicle ? vehicleLabel(trip.vehicle) : tr('未割当')],
                  ['集合', `${longDate(disp.meeting_at.slice(0, 10))} ${disp.meeting_at.slice(11, 16)}`],
                  ['集合場所', td(disp.meeting_point)],
                  ['状態', disp.status === 'confirmed' ? tr('確定') : tr('未確定')],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-lg bg-sand px-4 py-3">
                    <dt className="text-xs text-[#6B7B74]">{tr(k)}</dt>
                    <dd className="mt-0.5 font-medium text-[#2B3A34]">
                      {k === '車両' && trip.vehicle && (
                        <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: TYPE_COLOR[trip.vehicle.vehicle_type] }} />
                      )}
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-[#9AA69F]">
                {tr('配車の手配はまだありません。')}
                <a href="#/dispatch" className="ml-1 text-brand-2 hover:underline">
                  {tr('配車手配で入力 ›')}
                </a>
              </p>
            )}
          </section>
          <section className="rounded-xl border border-line bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 font-bold text-brand">
              <IconDoc size={20} className="text-gold" />
              {hd('見積')}
            </h2>
            {pay ? (
              <>
                <div className="text-xs text-[#6B7B74]">{tr('見積金額（税込）')}</div>
                <div className="text-3xl font-bold tabular-nums text-brand">{yen(pay.quoted_amount)}</div>
                <div className="mt-1 text-xs text-[#6B7B74]">
                  {tr('{n}名', { n: trip.pax })} ・ {nights > 0 ? tr('{n}泊{d}日', { n: nights, d: nights + 1 }) : tr('日帰り')}
                </div>
                <a href="#/docs" className="mt-5 block w-full rounded-md border border-brand-2 py-2 text-center text-sm font-bold text-brand-2 hover:bg-brand-50">
                  {tr('見積書を開く')}
                </a>
              </>
            ) : (
              <p className="text-sm text-[#9AA69F]">{tr('見積はまだありません')}</p>
            )}
          </section>
        </div>
      )}
      {ai && <AiPanel tripId={trip.id} onClose={() => setAi(false)} />}
      {nightEdit !== null && (
        <AccommodationModal
          tripTitle={td(trip.title)}
          pax={trip.pax}
          date={addDays(trip.start_date, nightEdit - 1)}
          night={nightEdit}
          acc={acc.find((a) => a.night === nightEdit) ?? null}
          onClose={() => setNightEdit(null)}
          onSave={onSaveNight}
        />
      )}
    </div>
  );
}
