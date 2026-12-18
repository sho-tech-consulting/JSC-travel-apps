import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { DayRoute, ItineraryItem } from '../../../shared/types';
import { addDays, duration, km, md } from '../lib/date';
import { IconChevronDown, IconGrip } from './Icons';
import { DAY_COLOR } from '../lib/labels';

const PIN_BG: Record<string, string> = { 空: '#1F4237', 宿: '#D9902A' };

function Row({
  item,
  active,
  onHover,
}: {
  item: ItineraryItem;
  active: boolean;
  onHover: (pin: string | null) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onMouseEnter={() => onHover(item.pin_label)}
      onMouseLeave={() => onHover(null)}
      className={`relative flex items-center gap-3 rounded-md bg-white py-2.5 pl-1 pr-3 ${
        isDragging ? 'z-10 shadow-lg ring-2 ring-gold' : active ? 'bg-gold-50' : 'hover:bg-sand'
      }`}
    >
      <button
        className="cursor-grab touch-none rounded p-1 text-[#B9C2BD] hover:text-brand-2 active:cursor-grabbing"
        aria-label={`${item.title} を並べ替え`}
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
        {item.pin_label ?? '・'}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-[#2B3A34]">{item.title}</span>
        {item.note && <span className="block truncate text-xs text-[#8A9790]">{item.note}</span>}
      </span>
    </li>
  );
}

export function DayAccordion({
  startDate,
  items,
  routes,
  openDay,
  onToggle,
  hoverPin,
  onHoverPin,
  onReorder,
}: {
  startDate: string;
  items: ItineraryItem[];
  routes: DayRoute[];
  openDay: number | null;
  onToggle: (day: number) => void;
  hoverPin: string | null;
  onHoverPin: (pin: string | null) => void;
  onReorder: (day: number, ordered: ItineraryItem[], movedId: string) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const dayIdx = [...new Set(items.map((i) => i.day_index))].sort((a, b) => a - b);

  if (dayIdx.length === 0) {
    return <div className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-[#9AA69F]">旅程はまだ登録されていません</div>;
  }

  return (
    <div className="flex flex-col gap-3">
      {dayIdx.map((d) => {
        const list = items.filter((i) => i.day_index === d);
        const open = openDay === d;
        const r = routes.find((x) => x.day_index === d);
        const stops = list.filter((i) => i.pin_label && /\d/.test(i.pin_label)).map((i) => i.title.replace(/（.*?）/g, ''));
        const onDragEnd = (e: DragEndEvent) => {
          if (!e.over || e.active.id === e.over.id) return;
          const from = list.findIndex((i) => i.id === e.active.id);
          const to = list.findIndex((i) => i.id === e.over?.id);
          onReorder(d, arrayMove(list, from, to), String(e.active.id));
        };
        return (
          <section key={d} className={`overflow-hidden rounded-lg border bg-white transition-shadow ${open ? 'border-brand-2/40 shadow-md' : 'border-line'}`}>
            <button className="flex w-full items-center gap-3 px-4 py-3.5 text-left" onClick={() => onToggle(d)} aria-expanded={open}>
              <span className="rounded-md px-2.5 py-1 text-xs font-bold text-white" style={{ background: DAY_COLOR[d % DAY_COLOR.length], opacity: open ? 1 : 0.85 }}>
                Day{d + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-[#2B3A34]">{md(addDays(startDate, d))}</span>
                <span className="block truncate text-xs text-[#8A9790]">{stops.join(' → ') || `${list.length}件の予定`}</span>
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
                <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                  <SortableContext items={list.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                    <ul className="flex flex-col gap-0.5">
                      {list.map((i) => (
                        <Row key={i.id} item={i} active={!!i.pin_label && hoverPin === i.pin_label} onHover={onHoverPin} />
                      ))}
                    </ul>
                  </SortableContext>
                </DndContext>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
