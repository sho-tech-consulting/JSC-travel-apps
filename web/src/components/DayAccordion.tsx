import { useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { AccommodationArrangement, DayRoute, ItineraryItem, ItineraryItemInput } from '../../../shared/types';
import { addDays, duration, km, md } from '../lib/date';
import { IconChevronDown, IconGrip, NavBed, NavPencil, NavTrash } from './Icons';
import { DAY_COLOR } from '../lib/labels';
import { ACC_STATUS_LABEL } from './AccommodationModal';
import { inputCls } from './ui';
import { tr, labelTable, td } from '../lib/i18n';

const PIN_BG: Record<string, string> = { 空: '#1F4237', 宿: '#D9902A' };
/** 地図の印の表示：空港は ✈、ホテルは H（国をまたいで分かる記号にする。保存する値は '空' '宿' のまま） */
const pinText = (pin: string) => (pin === '空' ? '✈' : pin === '宿' ? 'H' : pin);

/** 予定の種類（地図の印を自動で決める） */
type Kind = 'spot' | 'other' | 'airport' | 'hotel';
const KIND_LABEL: Record<Kind, string> = labelTable({ spot: '観光・立ち寄り（地図に番号）', other: '食事・その他', airport: '空港', hotel: 'ホテル' });
const kindOf = (pin: string | null): Kind => (pin === '空' ? 'airport' : pin === '宿' ? 'hotel' : pin && /^\d+$/.test(pin) ? 'spot' : 'other');

function nextSpotNumber(list: ItineraryItem[], exceptId?: string): string {
  const nums = list.filter((i) => i.id !== exceptId && i.pin_label && /^\d+$/.test(i.pin_label)).map((i) => Number(i.pin_label));
  return String(Math.max(0, ...nums) + 1);
}

/** 予定の入力欄（追加・変更で共通） */
function ItemForm({
  initial,
  dayCount,
  startDate,
  dayList,
  onCancel,
  onSubmit,
}: {
  initial: ItineraryItemInput & { id?: string };
  dayCount: number;
  startDate: string;
  dayList: (day: number) => ItineraryItem[];
  onCancel: () => void;
  onSubmit: (v: ItineraryItemInput) => Promise<void>;
}) {
  const [v, setV] = useState(initial);
  const [kind, setKind] = useState<Kind>(kindOf(initial.pin_label));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const submit = async () => {
    if (!/^\d{2}:\d{2}$/.test(v.time)) return setErr(tr('時刻を入れてください'));
    if (!v.title.trim()) return setErr(tr('予定の名前を入れてください'));
    const keepPin = kindOf(initial.pin_label) === kind && initial.day_index === v.day_index;
    const pin_label =
      kind === 'airport' ? '空' : kind === 'hotel' ? '宿' : kind === 'other' ? null : keepPin ? initial.pin_label : nextSpotNumber(dayList(v.day_index), initial.id);
    setBusy(true);
    setErr('');
    try {
      await onSubmit({ ...v, title: v.title.trim(), note: v.note?.trim() ? v.note.trim() : null, pin_label });
    } catch (e) {
      setErr(e instanceof Error ? e.message : tr('保存できませんでした'));
      setBusy(false);
    }
  };
  return (
    <div
      className="rounded-md border border-brand-2/30 bg-brand-50/60 p-3"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel();
        if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') submit();
      }}
    >
      <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-2">
        <input type="time" aria-label={tr('時刻')} className={inputCls} value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} />
        <input aria-label={tr('予定の名前')} className={inputCls} placeholder={tr('例：首里城公園 見学')} autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
        <select aria-label={tr('日')} className={inputCls} value={v.day_index} onChange={(e) => setV({ ...v, day_index: Number(e.target.value) })}>
          {Array.from({ length: dayCount }, (_, d) => (
            <option key={d} value={d}>
              Day{d + 1}（{md(addDays(startDate, d))}）
            </option>
          ))}
        </select>
        <input aria-label={tr('メモ')} className={inputCls} placeholder={tr('メモ（任意）例：所要60分・入場券は現地購入')} value={v.note ?? ''} onChange={(e) => setV({ ...v, note: e.target.value })} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select aria-label={tr('種類')} className={`${inputCls} w-auto`} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABEL[k]}
            </option>
          ))}
        </select>
        {err && <span className="text-xs font-bold text-terra">{err}</span>}
        <span className="ml-auto flex gap-2">
          <button className="rounded-md px-3 py-1.5 text-xs text-[#44544D] hover:bg-white" onClick={onCancel}>
            {tr('キャンセル')}
          </button>
          <button className="rounded-md bg-brand px-4 py-1.5 text-xs font-bold text-white hover:bg-brand-2 disabled:opacity-40" disabled={busy} onClick={submit}>
            {busy ? tr('保存中…') : initial.id ? tr('変更する') : tr('追加する')}
          </button>
        </span>
      </div>
    </div>
  );
}

function Row({
  item,
  active,
  onHover,
  onEdit,
  onDelete,
}: {
  item: ItineraryItem;
  active: boolean;
  onHover: (pin: string | null) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onMouseEnter={() => onHover(item.pin_label)}
      onMouseLeave={() => onHover(null)}
      className={`group relative flex items-center gap-3 rounded-md bg-white py-2.5 pl-1 pr-2 ${
        isDragging ? 'z-10 shadow-lg ring-2 ring-gold' : active ? 'bg-gold-50' : 'hover:bg-sand'
      }`}
    >
      <button
        className="cursor-grab touch-none rounded p-1 text-[#B9C2BD] hover:text-brand-2 active:cursor-grabbing"
        aria-label={tr('{title} を並べ替え', { title: td(item.title) })}
        {...attributes}
        {...listeners}
      >
        <IconGrip size={16} />
      </button>
      <span className="w-11 shrink-0 text-sm font-bold tabular-nums text-brand">{item.time}</span>
      <span
        className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
        style={{ background: item.pin_label ? (PIN_BG[item.pin_label] ?? '#C8754A') : '#C9CFCB' }}
      >
        {item.pin_label ? pinText(item.pin_label) : '・'}
      </span>
      <button className="min-w-0 flex-1 text-left" onClick={onEdit} title={tr('押すと変更できます')}>
        <span className="block truncate text-sm font-medium text-[#2B3A34]">{td(item.title)}</span>
        {item.note && <span className="block truncate text-xs text-[#8A9790]">{td(item.note)}</span>}
      </button>
      <span className="flex shrink-0 gap-1 opacity-100 transition md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
        <button className="flex items-center gap-1 rounded px-2 py-1 text-xs text-brand-2 hover:bg-brand-50" onClick={onEdit} aria-label={tr('変更')}>
          <NavPencil size={14} />
          <span className="hidden lg:inline">{tr('変更')}</span>
        </button>
        <button className="flex items-center gap-1 rounded px-2 py-1 text-xs text-terra hover:bg-[#FBEDE6]" onClick={onDelete} aria-label={tr('削除')}>
          <NavTrash size={14} />
          <span className="hidden lg:inline">{tr('削除')}</span>
        </button>
      </span>
    </li>
  );
}

/** その日の夜の宿泊（最終日以外） */
function NightLine({ night, acc, onEdit }: { night: number; acc: AccommodationArrangement | undefined; onEdit: () => void }) {
  const tone = !acc
    ? 'border-terra/40 bg-[#FBEDE6] text-terra'
    : acc.status === 'arranged'
      ? 'border-brand-2/25 bg-brand-50 text-brand'
      : acc.status === 'cancelled'
        ? 'border-line bg-sand text-[#8A9790]'
        : 'border-gold/40 bg-gold-50 text-[#7A5D10]';
  return (
    <button className={`mt-2 flex w-full items-center gap-2.5 rounded-md border px-3 py-2 text-left text-sm transition hover:brightness-[0.98] ${tone}`} onClick={onEdit}>
      <NavBed size={18} />
      <span className="text-xs font-bold">{tr('{n}泊目', { n: night })}</span>
      {acc ? (
        <span className="min-w-0 flex-1 truncate">
          <b>{td(acc.hotel_name)}</b>
          <span className="ml-2 text-xs opacity-80">
            {td(acc.meals)} ・ {td(acc.rooms)}
          </span>
        </span>
      ) : (
        <span className="flex-1 font-bold">{tr('宿泊が未手配です')}</span>
      )}
      <span className="shrink-0 text-xs font-bold">{acc ? ACC_STATUS_LABEL[acc.status] : tr('入力する ›')}</span>
    </button>
  );
}

export function DayAccordion({
  startDate,
  nights,
  items,
  routes,
  accommodations,
  openDay,
  onToggle,
  hoverPin,
  onHoverPin,
  onReorder,
  onAdd,
  onUpdate,
  onDelete,
  onEditNight,
}: {
  startDate: string;
  nights: number; // 0 = 日帰り
  items: ItineraryItem[];
  routes: DayRoute[];
  accommodations: AccommodationArrangement[];
  openDay: number | null;
  onToggle: (day: number) => void;
  hoverPin: string | null;
  onHoverPin: (pin: string | null) => void;
  onReorder: (day: number, ordered: ItineraryItem[], movedId: string) => void;
  onAdd: (v: ItineraryItemInput) => Promise<void>;
  onUpdate: (item: ItineraryItem, v: ItineraryItemInput) => Promise<void>;
  onDelete: (item: ItineraryItem) => void;
  onEditNight: (night: number) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  // 追加中の日（-1 は無し）と、変更中の予定
  const [adding, setAdding] = useState<number>(-1);
  const [editing, setEditing] = useState<string | null>(null);
  const dayCount = nights + 1;
  const dayList = (d: number) => items.filter((i) => i.day_index === d);
  // 日程を短くしたなどで、旅行期間の外に残った予定
  const outside = items.filter((i) => i.day_index >= dayCount);

  const form = (initial: ItineraryItemInput & { id?: string }, onSubmit: (v: ItineraryItemInput) => Promise<void>, onCancel: () => void) => (
    <ItemForm initial={initial} dayCount={dayCount} startDate={startDate} dayList={dayList} onCancel={onCancel} onSubmit={onSubmit} />
  );

  const rowFor = (i: ItineraryItem) =>
    editing === i.id ? (
      <li key={i.id} className="py-1">
        {form(
          { id: i.id, day_index: Math.min(i.day_index, nights), time: i.time, title: i.title, note: i.note, pin_label: i.pin_label },
          async (v) => {
            await onUpdate(i, v);
            setEditing(null);
          },
          () => setEditing(null),
        )}
      </li>
    ) : (
      <Row
        key={i.id}
        item={i}
        active={!!i.pin_label && hoverPin === i.pin_label}
        onHover={onHoverPin}
        onEdit={() => {
          setAdding(-1);
          setEditing(i.id);
        }}
        onDelete={() => onDelete(i)}
      />
    );

  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: dayCount }, (_, d) => {
        const list = dayList(d);
        const open = openDay === d;
        const r = routes.find((x) => x.day_index === d);
        const stops = list.filter((i) => i.pin_label && /\d/.test(i.pin_label)).map((i) => i.title.replace(/（.*?）/g, ''));
        const acc = d < nights ? accommodations.find((a) => a.night === d + 1) : undefined;
        const onDragEnd = (e: DragEndEvent) => {
          if (!e.over || e.active.id === e.over.id) return;
          const from = list.findIndex((i) => i.id === e.active.id);
          const to = list.findIndex((i) => i.id === e.over?.id);
          onReorder(d, arrayMove(list, from, to), String(e.active.id));
        };
        const lastTime = list.at(-1)?.time;
        return (
          <section key={d} className={`overflow-hidden rounded-lg border bg-white transition-shadow ${open ? 'border-brand-2/40 shadow-md' : 'border-line'}`}>
            <button className="flex w-full items-center gap-3 px-4 py-3.5 text-left" onClick={() => onToggle(d)} aria-expanded={open}>
              <span className="rounded-md px-2.5 py-1 text-xs font-bold text-white" style={{ background: DAY_COLOR[d % DAY_COLOR.length], opacity: open ? 1 : 0.85 }}>
                Day{d + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-[#2B3A34]">{md(addDays(startDate, d))}</span>
                <span className="block truncate text-xs text-[#8A9790]">
                  {list.length === 0 ? tr('予定はまだありません') : stops.map(td).join(' → ') || tr('{n}件の予定', { n: list.length })}
                  {d < nights && (acc ? ` ・ ${tr('泊：{hotel}', { hotel: td(acc.hotel_name) })}` : ` ・ ${tr('宿泊 未手配')}`)}
                </span>
              </span>
              {r && (
                <span className="hidden text-right text-xs text-[#6B7B74] sm:block">
                  {km(r.distance_m)}
                  <br />
                  {duration(r.duration_s)}
                </span>
              )}
              <IconChevronDown size={20} className={`text-[#9AA69F] transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
              <div className="border-t border-line px-2 py-2">
                {list.length > 0 && (
                  <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                    <SortableContext items={list.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                      <ul className="flex flex-col gap-0.5">{list.map(rowFor)}</ul>
                    </SortableContext>
                  </DndContext>
                )}
                <div className="px-1 pt-1.5">
                  {adding === d ? (
                    form(
                      { day_index: d, time: lastTime ? addHour(lastTime) : '09:00', title: '', note: null, pin_label: null },
                      async (v) => {
                        await onAdd(v);
                        setAdding(-1);
                      },
                      () => setAdding(-1),
                    )
                  ) : (
                    <button
                      className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-line py-2 text-sm text-brand-2 hover:border-brand-2/50 hover:bg-brand-50"
                      onClick={() => {
                        setEditing(null);
                        setAdding(d);
                      }}
                    >
                      <span className="text-base leading-none">＋</span> {tr('予定を追加')}
                    </button>
                  )}
                  {d < nights && <NightLine night={d + 1} acc={acc} onEdit={() => onEditNight(d + 1)} />}
                </div>
              </div>
            )}
          </section>
        );
      })}

      {outside.length > 0 && (
        <section className="rounded-lg border border-terra/40 bg-[#FBEDE6]/60 p-3">
          <p className="mb-2 text-sm font-bold text-terra">{tr('旅行期間の外に残っている予定（{n}件）', { n: outside.length })}</p>
          <p className="mb-2 text-xs text-[#8A5A43]">{tr('日程を短くしたため、どの日にも入っていません。「変更」で日を選び直すか、削除してください。')}</p>
          <ul className="flex flex-col gap-0.5">
            <DndContext sensors={sensors}>
              <SortableContext items={outside.map((i) => i.id)}>{outside.map(rowFor)}</SortableContext>
            </DndContext>
          </ul>
        </section>
      )}
    </div>
  );
}

/** 'HH:MM' の1時間後（23時台はそのまま） */
function addHour(t: string): string {
  const h = Number(t.slice(0, 2));
  return h >= 23 ? t : `${String(h + 1).padStart(2, '0')}${t.slice(2)}`;
}
