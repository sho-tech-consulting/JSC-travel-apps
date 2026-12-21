// 案件一覧：Google カレンダーのような月表示・週表示
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TripStatus, TripSummary, Vehicle, VehicleType } from '../../../shared/types';
import { ApiError, getTrips, getVehicles, moveTrip } from '../lib/api';
import { dowNames, addDays, diffDays, md, monthLabel, parseISO, toISO, todayISO } from '../lib/date';
import { STATUS_LABEL, TYPE_LABEL, typeShort, vehicleLabel } from '../lib/labels';
import { IconBus, IconCalendar, IconClose, IconSearch, IconUsers } from '../components/Icons';
import { useToast } from '../components/Toast';
import { NewTripModal } from '../components/NewTripModal';
import { tr, td, hd } from '../lib/i18n';

/** カレンダーの予定の色（Google カレンダー風の塗り） */
const EVENT_COLOR: Record<TripStatus, string> = {
  confirmed: '#2F7D5E',
  tentative: '#3B82C4',
  quoting: '#E07A4F',
};

type View = 'month' | 'week';
const LANE_H = 22; // 予定1本の高さ
const MONTH_LANES = 4; // 月表示で1日に見せる本数（超えた分は「他◯件」）

/** 日曜はじまりの週の最初の日 */
function sundayOf(s: string): string {
  return addDays(s, -parseISO(s).getDay());
}
function monthStart(s: string): string {
  return s.slice(0, 8) + '01';
}

interface Seg {
  trip: TripSummary;
  start: number; // 週の中の列 0〜6
  end: number;
  lane: number;
  contLeft: boolean; // 前の週から続いている
  contRight: boolean; // 次の週へ続く
}

/** 1週分の予定を、重ならないように段（レーン）に並べる */
function layoutWeek(trips: TripSummary[], weekStart: string): Seg[] {
  const weekEnd = addDays(weekStart, 6);
  const list = trips
    .filter((t) => t.end_date >= weekStart && t.start_date <= weekEnd)
    .sort((a, b) => a.start_date.localeCompare(b.start_date) || diffDays(b.start_date, b.end_date) - diffDays(a.start_date, a.end_date));
  const lanes: number[] = []; // 各段の「埋まっている最後の列」
  return list.map((t) => {
    const start = Math.max(0, diffDays(weekStart, t.start_date));
    const end = Math.min(6, diffDays(weekStart, t.end_date));
    let lane = lanes.findIndex((last) => last < start);
    if (lane === -1) {
      lane = lanes.length;
      lanes.push(end);
    } else lanes[lane] = end;
    return { trip: t, start, end, lane, contLeft: t.start_date < weekStart, contRight: t.end_date > weekEnd };
  });
}

interface DragState {
  trip: TripSummary;
  fromDate: string; // つかんだマスの日付
  overDate: string; // 今いるマスの日付
  moved: boolean;
  x: number;
  y: number;
}

export function TripListPage({ query }: { query: string }) {
  const toast = useToast();
  const today = todayISO();
  const [view, setView] = useState<View>('month');
  const [cursor, setCursor] = useState(today); // 表示中の月・週の基準日
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [trips, setTrips] = useState<TripSummary[]>([]);
  const [search, setSearch] = useState(query);
  const [statusOn, setStatusOn] = useState<Record<TripStatus, boolean>>({ confirmed: true, tentative: true, quoting: true });
  const [typeOn, setTypeOn] = useState<Record<VehicleType, boolean>>({ large: true, medium: true, micro: true });
  const [pop, setPop] = useState<{ trip: TripSummary; x: number; y: number } | null>(null);
  const [more, setMore] = useState<{ date: string; x: number; y: number } | null>(null);
  const [showNew, setShowNew] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);

  useEffect(() => {
    setSearch(query);
  }, [query]);

  // 表示範囲（月表示は6週を上限に、その月を含む週ぜんぶ）
  const gridStart = view === 'month' ? sundayOf(monthStart(cursor)) : sundayOf(cursor);
  const weeks = useMemo(() => {
    if (view === 'week') return [gridStart];
    const m = parseISO(monthStart(cursor)).getMonth();
    const out: string[] = [];
    for (let w = gridStart; out.length < 6; w = addDays(w, 7)) {
      if (out.length > 0 && parseISO(w).getMonth() !== m) break;
      out.push(w);
    }
    return out;
  }, [view, gridStart, cursor]);
  const gridEnd = addDays(weeks[weeks.length - 1], 6);

  const reload = useCallback(async () => {
    const [v, t] = await Promise.all([getVehicles(), getTrips(gridStart, gridEnd)]);
    setVehicles(v);
    setTrips(t);
  }, [gridStart, gridEnd]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const vehicleOf = useCallback((t: TripSummary) => vehicles.find((v) => v.id === t.vehicle_id) ?? null, [vehicles]);
  const q = search.trim().toLowerCase();
  const shown = trips.filter((t) => {
    if (!statusOn[t.status]) return false;
    const v = vehicleOf(t);
    if (v && !typeOn[v.vehicle_type]) return false;
    return !q || `${td(t.title)}${td(t.customer_name)}${td(t.area)}`.toLowerCase().includes(q);
  });

  const title = (() => {
    if (view === 'month') return monthLabel(cursor);
    const s = parseISO(gridStart);
    const e = parseISO(addDays(gridStart, 6));
    return s.getMonth() === e.getMonth() ? monthLabel(gridStart) : `${monthLabel(gridStart)} – ${monthLabel(addDays(gridStart, 6))}`;
  })();
  const step = (n: number) => {
    if (view === 'week') setCursor(addDays(cursor, n * 7));
    else {
      const d = parseISO(monthStart(cursor));
      setCursor(toISO(new Date(d.getFullYear(), d.getMonth() + n, 1)));
    }
  };

  /* ---------- ドラッグで日付を動かす ---------- */

  const dateAt = (x: number, y: number) =>
    (document.elementsFromPoint(x, y).find((n) => n instanceof HTMLElement && n.dataset.date) as HTMLElement | undefined)?.dataset.date ?? null;

  const onDown = (e: React.PointerEvent, trip: TripSummary) => {
    if (e.button !== 0) return;
    const d = dateAt(e.clientX, e.clientY);
    if (!d) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { trip, fromDate: d, overDate: d, moved: false, x: e.clientX, y: e.clientY };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = dragRef.current;
    if (!s) return;
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 5) return;
    const d = dateAt(e.clientX, e.clientY) ?? s.overDate;
    const next = { ...s, moved: true, overDate: d };
    dragRef.current = next;
    setDrag(next);
    setPop(null);
  };
  const onUp = async (e: React.PointerEvent) => {
    const s = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!s) return;
    if (!s.moved) {
      setMore(null);
      setPop({ trip: s.trip, x: e.clientX, y: e.clientY });
      return;
    }
    const delta = diffDays(s.fromDate, s.overDate);
    if (delta === 0) return;
    const t = s.trip;
    const before = { start_date: t.start_date, end_date: t.end_date, vehicle_id: t.vehicle_id };
    const after = { start_date: addDays(t.start_date, delta), end_date: addDays(t.end_date, delta), vehicle_id: t.vehicle_id };
    setTrips((ts) => ts.map((x) => (x.id === t.id ? { ...x, ...after } : x)));
    try {
      await moveTrip(t.id, after);
      toast.show(tr('「{title}」を {date} からに変更しました', { title: td(t.title), date: md(after.start_date) }), {
        tone: 'success',
        action: {
          label: tr('元に戻す'),
          onClick: async () => {
            await moveTrip(t.id, before);
            void reload();
          },
        },
      });
    } catch (err) {
      setTrips((ts) => ts.map((x) => (x.id === t.id ? { ...x, ...before } : x)));
      toast.show(err instanceof ApiError ? err.message : tr('動かせませんでした'), { tone: 'error', ms: 3200 });
    }
  };

  // ドラッグ中に薄く色を付ける日
  const ghost = drag?.moved
    ? (() => {
        const delta = diffDays(drag.fromDate, drag.overDate);
        return { from: addDays(drag.trip.start_date, delta), to: addDays(drag.trip.end_date, delta), color: EVENT_COLOR[drag.trip.status] };
      })()
    : null;

  const laneLimit = view === 'month' ? MONTH_LANES : 99;
  const curMonth = parseISO(monthStart(cursor)).getMonth();

  return (
    <div className="flex h-full min-h-0 min-w-[820px]">
      {/* 左の小さいパネル（Google カレンダーの左側） */}
      <aside className="hidden w-60 shrink-0 flex-col gap-5 border-r border-line bg-white p-4 lg:flex">
        <button
          className="flex w-fit items-center gap-3 rounded-xl border border-line bg-white py-3 pl-4 pr-6 text-sm font-bold text-[#2B3A34] shadow-md hover:bg-sand"
          onClick={() => setShowNew(today)}
        >
          <span className="text-2xl leading-none text-brand-2">＋</span>{tr('新規案件')}
        </button>

        <MiniMonth
          cursor={cursor}
          today={today}
          onPick={(d) => {
            setCursor(d);
          }}
        />

        <div>
          <div className="mb-1.5 text-xs font-bold text-[#6B7B74]">{hd('状態')}</div>
          {(Object.keys(EVENT_COLOR) as TripStatus[]).map((s) => (
            <label key={s} className="flex cursor-pointer items-center gap-2.5 rounded px-1 py-1 text-sm hover:bg-sand">
              <input
                type="checkbox"
                checked={statusOn[s]}
                onChange={(e) => setStatusOn({ ...statusOn, [s]: e.target.checked })}
                className="h-4 w-4 cursor-pointer"
                style={{ accentColor: EVENT_COLOR[s] }}
              />
              {STATUS_LABEL[s]}
            </label>
          ))}
        </div>
        <div>
          <div className="mb-1.5 text-xs font-bold text-[#6B7B74]">{hd('車両')}</div>
          {(['large', 'medium', 'micro'] as VehicleType[]).map((k) => (
            <label key={k} className="flex cursor-pointer items-center gap-2.5 rounded px-1 py-1 text-sm hover:bg-sand">
              <input
                type="checkbox"
                checked={typeOn[k]}
                onChange={(e) => setTypeOn({ ...typeOn, [k]: e.target.checked })}
                className="h-4 w-4 cursor-pointer accent-brand"
              />
              {tr('{type}バス', { type: TYPE_LABEL[k] })}
            </label>
          ))}
        </div>
      </aside>

      {/* カレンダー本体 */}
      <section className="flex min-w-0 flex-1 flex-col bg-white">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <button className="rounded-md border border-line px-4 py-1.5 text-sm font-medium hover:bg-sand" onClick={() => setCursor(today)}>
            {tr('今日')}
          </button>
          <button className="grid h-8 w-8 place-items-center rounded-full text-lg text-[#44544D] hover:bg-sand" onClick={() => step(-1)} aria-label={tr('前へ')}>
            ‹
          </button>
          <button className="grid h-8 w-8 place-items-center rounded-full text-lg text-[#44544D] hover:bg-sand" onClick={() => step(1)} aria-label={tr('次へ')}>
            ›
          </button>
          <h1 className="ml-1 text-xl font-medium text-[#2B3A34]">{title}</h1>

          <div className="ml-auto flex items-center gap-2">
            <label className="hidden items-center gap-2 rounded-md border border-line px-3 py-1.5 text-sm md:flex">
              <IconSearch size={15} className="text-[#9AA69F]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('案件を探す')} className="w-32 bg-transparent outline-none" />
            </label>
            <div className="flex rounded-md border border-line p-0.5">
              {(
                [
                  ['month', '月'],
                  ['week', '週'],
                ] as const
              ).map(([k, l]) => (
                <button key={k} className={`rounded px-3.5 py-1 text-sm ${view === k ? 'bg-brand-100 font-bold text-brand' : 'text-[#44544D] hover:bg-sand'}`} onClick={() => setView(k)}>
                  {tr(l)}
                </button>
              ))}
            </div>
            <button className="rounded-md bg-brand px-3 py-1.5 text-sm font-bold text-white lg:hidden" onClick={() => setShowNew(today)}>
              {tr('＋ 新規')}
            </button>
          </div>
        </div>

        {/* 曜日 */}
        <div className="grid grid-cols-7 border-b border-line">
          {dowNames().map((w, i) => (
            <div key={w} className={`py-1.5 text-center text-[11px] font-medium ${i === 0 ? 'text-terra' : i === 6 ? 'text-[#3B82C4]' : 'text-[#6B7B74]'}`}>
              {w}
            </div>
          ))}
        </div>

        <div className={`flex min-h-0 flex-1 flex-col ${view === 'week' ? '' : 'overflow-y-auto'}`}>
          {weeks.map((ws) => {
            const segs = layoutWeek(shown, ws);
            const lanesUsed = segs.reduce((m, s) => Math.max(m, s.lane + 1), 0);
            const visibleLanes = Math.min(lanesUsed, laneLimit);
            const minH = view === 'week' ? Math.max(420, 40 + lanesUsed * (LANE_H + 2)) : 40 + MONTH_LANES * (LANE_H + 2) + 22;
            return (
              <div key={ws} className="relative flex-1 border-b border-line last:border-b-0" style={{ minHeight: minH }}>
                {/* 日のマス */}
                <div className="absolute inset-0 grid grid-cols-7">
                  {Array.from({ length: 7 }, (_, i) => {
                    const d = addDays(ws, i);
                    const dd = parseISO(d);
                    const isToday = d === today;
                    const out = view === 'month' && dd.getMonth() !== curMonth;
                    const inGhost = ghost && d >= ghost.from && d <= ghost.to;
                    const hidden = segs.filter((s) => s.lane >= laneLimit && s.start <= i && s.end >= i).length;
                    return (
                      <div
                        key={d}
                        data-date={d}
                        className={`relative border-r border-line last:border-r-0 ${out ? 'bg-[#FAFAF7]' : ''}`}
                        style={inGhost ? { background: `${ghost.color}1F` } : undefined}
                        onDoubleClick={() => setShowNew(d)}
                      >
                        <div className="flex justify-center pt-1.5">
                          <span
                            className={`grid h-7 min-w-7 place-items-center rounded-full px-1 text-xs font-medium ${
                              isToday ? 'bg-[#2F7BC4] text-white' : out ? 'text-[#B9C2BD]' : 'text-[#2B3A34]'
                            }`}
                          >
                            {dd.getDate() === 1 ? tr('{m}月{d}日', { m: dd.getMonth() + 1, d: dd.getDate() }) : dd.getDate()}
                          </span>
                        </div>
                        {hidden > 0 && (
                          <button
                            className="absolute left-1 right-1 rounded px-1.5 text-left text-[11px] font-bold text-[#44544D] hover:bg-sand"
                            style={{ top: 38 + MONTH_LANES * (LANE_H + 2) }}
                            onClick={(e) => {
                              setPop(null);
                              setMore({ date: d, x: e.clientX, y: e.clientY });
                            }}
                          >
                            {tr('他 {n} 件', { n: hidden })}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* 予定のバー */}
                {segs
                  .filter((s) => s.lane < visibleLanes)
                  .map((s) => {
                    const color = EVENT_COLOR[s.trip.status];
                    const v = vehicleOf(s.trip);
                    const dragging = drag?.moved && drag.trip.id === s.trip.id;
                    return (
                      <div
                        key={s.trip.id}
                        role="button"
                        tabIndex={0}
                        title={`${td(s.trip.title)}（${md(s.trip.start_date)}〜${md(s.trip.end_date)}）`}
                        onPointerDown={(e) => onDown(e, s.trip)}
                        onPointerMove={onMove}
                        onPointerUp={onUp}
                        onPointerCancel={() => {
                          dragRef.current = null;
                          setDrag(null);
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && (location.hash = `#/trips/${s.trip.id}`)}
                        className={`absolute flex cursor-pointer touch-none select-none items-center gap-1 overflow-hidden px-2 text-[12px] font-medium text-white hover:brightness-110 ${
                          dragging ? 'opacity-40' : ''
                        } ${s.contLeft ? 'rounded-l-none' : 'rounded-l'} ${s.contRight ? 'rounded-r-none' : 'rounded-r'}`}
                        style={{
                          left: `calc(${(s.start / 7) * 100}% + ${s.contLeft ? 0 : 3}px)`,
                          width: `calc(${((s.end - s.start + 1) / 7) * 100}% - ${(s.contLeft ? 0 : 3) + (s.contRight ? 0 : 3)}px)`,
                          top: 38 + s.lane * (LANE_H + 2),
                          height: LANE_H,
                          background: s.trip.status === 'tentative' ? undefined : color,
                          backgroundImage:
                            s.trip.status === 'tentative'
                              ? `repeating-linear-gradient(135deg, ${color} 0 8px, ${color}D9 8px 16px)`
                              : undefined,
                        }}
                      >
                        {v && <span className="shrink-0 rounded-sm bg-white/25 px-1 text-[10px] leading-4">{typeShort(v.vehicle_type)}{v.name.replace(/号車$/, '')}</span>}
                        <span className="truncate">{td(s.trip.title)}</span>
                      </div>
                    );
                  })}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-line px-4 py-1.5 text-[11px] text-[#6B7B74]">
          {(Object.keys(EVENT_COLOR) as TripStatus[]).map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ background: EVENT_COLOR[s] }} />
              {STATUS_LABEL[s]}
            </span>
          ))}
          <span className="ml-auto">{tr('クリックで詳細 ・ ドラッグで日付を変更 ・ 日付をダブルクリックで新規')}</span>
        </div>
      </section>

      {/* 予定をクリックしたときの小さい画面（Google カレンダー風） */}
      {pop && (
        <Popover x={pop.x} y={pop.y} onClose={() => setPop(null)}>
          <EventCard trip={pop.trip} vehicle={vehicleOf(pop.trip)} />
        </Popover>
      )}
      {more && (
        <Popover x={more.x} y={more.y} onClose={() => setMore(null)}>
          <div className="mb-2 text-center">
            <div className="text-xs text-[#6B7B74]">{dowNames()[parseISO(more.date).getDay()]}</div>
            <div className="text-2xl font-medium text-[#2B3A34]">{parseISO(more.date).getDate()}</div>
          </div>
          <div className="space-y-1">
            {shown
              .filter((t) => t.start_date <= more.date && t.end_date >= more.date)
              .map((t) => (
                <button
                  key={t.id}
                  className="block w-full truncate rounded px-2 py-1 text-left text-[12px] font-medium text-white hover:brightness-110"
                  style={{ background: EVENT_COLOR[t.status] }}
                  onClick={(e) => {
                    setMore(null);
                    setPop({ trip: t, x: e.clientX, y: e.clientY });
                  }}
                >
                  {td(t.title)}
                </button>
              ))}
          </div>
        </Popover>
      )}

      {showNew && (
        <NewTripModal
          vehicles={vehicles}
          defaultDate={showNew}
          onClose={() => setShowNew(null)}
          onCreated={(t) => {
            setShowNew(null);
            toast.show(tr('「{title}」を登録しました', { title: td(t.title) }), { tone: 'success' });
            setCursor(t.start_date);
            void reload();
          }}
        />
      )}
    </div>
  );
}

/** 左上の小さい月カレンダー */
function MiniMonth({ cursor, today, onPick }: { cursor: string; today: string; onPick: (d: string) => void }) {
  const [base, setBase] = useState(monthStart(cursor));
  useEffect(() => setBase(monthStart(cursor)), [cursor]);
  const start = sundayOf(base);
  const m = parseISO(base).getMonth();
  const shift = (n: number) => {
    const d = parseISO(base);
    setBase(toISO(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between px-1">
        <span className="text-sm font-medium text-[#2B3A34]">
          {monthLabel(base)}
        </span>
        <span className="flex">
          <button className="grid h-7 w-7 place-items-center rounded-full hover:bg-sand" onClick={() => shift(-1)} aria-label={tr('前の月')}>
            ‹
          </button>
          <button className="grid h-7 w-7 place-items-center rounded-full hover:bg-sand" onClick={() => shift(1)} aria-label={tr('次の月')}>
            ›
          </button>
        </span>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] text-[#8A9790]">
        {dowNames().map((w) => (
          <span key={w} className="py-0.5">
            {w}
          </span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = addDays(start, i);
          const dd = parseISO(d);
          const sel = d === cursor;
          return (
            <button
              key={d}
              onClick={() => onPick(d)}
              className={`mx-auto grid h-6 w-6 place-items-center rounded-full text-[11px] ${
                d === today ? 'bg-[#2F7BC4] font-bold text-white' : sel ? 'bg-[#DCE9F7] font-bold text-[#1E5A96]' : dd.getMonth() !== m ? 'text-[#C9CFCB] hover:bg-sand' : 'text-[#2B3A34] hover:bg-sand'
              }`}
            >
              {dd.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Popover({ x, y, onClose, children }: { x: number; y: number; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    // 開いたクリックで閉じないよう、少し遅らせて登録
    const id = setTimeout(() => document.addEventListener('pointerdown', h), 0);
    document.addEventListener('keydown', k);
    return () => {
      clearTimeout(id);
      document.removeEventListener('pointerdown', h);
      document.removeEventListener('keydown', k);
    };
  }, [onClose]);
  const W = 320;
  const left = Math.max(8, Math.min(x - W / 2, window.innerWidth - W - 8));
  const top = Math.min(y + 12, window.innerHeight - 260);
  return (
    <div ref={ref} className="animate-fade-in fixed z-50 rounded-lg border border-line bg-white p-4 shadow-2xl" style={{ left, top, width: W }}>
      <button className="absolute right-2 top-2 rounded-full p-1.5 text-[#6B7B74] hover:bg-sand" onClick={onClose} aria-label={tr('閉じる')}>
        <IconClose size={16} />
      </button>
      {children}
    </div>
  );
}

function EventCard({ trip, vehicle }: { trip: TripSummary; vehicle: Vehicle | null }) {
  const days = diffDays(trip.start_date, trip.end_date) + 1;
  return (
    <div className="pr-6">
      <div className="flex items-start gap-3">
        <span className="mt-1.5 h-3.5 w-3.5 shrink-0 rounded" style={{ background: EVENT_COLOR[trip.status] }} />
        <div className="min-w-0">
          <div className="text-lg font-medium leading-snug text-[#2B3A34]">{td(trip.title)}</div>
          <div className="text-sm text-[#44544D]">
            {md(trip.start_date)}〜{md(trip.end_date)}（{tr('{n}日間', { n: days })}）
          </div>
        </div>
      </div>
      <dl className="mt-3 space-y-1.5 pl-[26px] text-sm text-[#44544D]">
        <div className="flex items-center gap-2">
          <IconCalendar size={15} className="text-[#8A9790]" />
          {STATUS_LABEL[trip.status]} ・ {td(trip.customer_name)}
        </div>
        <div className="flex items-center gap-2">
          <IconUsers size={15} className="text-[#8A9790]" />
          {tr('{n}名', { n: trip.pax })}{trip.language ? ` ・ ${td(trip.language)}` : ''}
        </div>
        <div className="flex items-center gap-2">
          <IconBus size={15} className="text-[#8A9790]" />
          {vehicle ? vehicleLabel(vehicle) : tr('車両 未定')}
        </div>
      </dl>
      <a href={`#/trips/${trip.id}`} className="mt-4 ml-[26px] inline-block rounded-md bg-brand px-4 py-1.5 text-sm font-bold text-white hover:bg-brand-2">
        {tr('詳細を開く')}
      </a>
    </div>
  );
}
