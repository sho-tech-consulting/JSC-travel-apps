// 1泊分の宿泊を入力する画面（宿泊手配の画面と、案件詳細の画面の両方で使う）
import { useState } from 'react';
import type { AccommodationArrangement } from '../../../shared/types';
import { HOTELS, MEALS, roomsFor } from '../lib/hotelSync';
import { md } from '../lib/date';
import { Modal, btnGhost, btnPrimary, inputCls, labelCls } from './ui';
import { tr, labelTable, td, untd } from '../lib/i18n';

export const ACC_STATUS_LABEL: Record<AccommodationArrangement['status'], string> = labelTable({
  pending: '予約中',
  arranged: '予約済み',
  cancelled: '取消',
});

export function AccommodationModal({
  tripTitle,
  pax,
  date,
  night,
  acc,
  onClose,
  onSave,
}: {
  tripTitle: string;
  pax: number;
  date: string; // 泊まる日 'YYYY-MM-DD'
  night: number; // 1泊目 = 1
  acc: AccommodationArrangement | null;
  onClose: () => void;
  onSave: (a: AccommodationArrangement) => Promise<void>;
}) {
  // 画面には今の言語で出し、保存するときに元の名前に戻す（データは元の言葉のまま保つ）
  const [a, setA] = useState<AccommodationArrangement>(() => {
    const base = acc ?? { night, hotel_name: '', area: '', rooms: roomsFor(pax), meals: MEALS[0], status: 'pending' as const };
    return { ...base, hotel_name: td(base.hotel_name), area: td(base.area), rooms: td(base.rooms) };
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof AccommodationArrangement>(k: K, v: AccommodationArrangement[K]) => setA((x) => ({ ...x, [k]: v }));
  return (
    <Modal
      title={tr('{date} の宿泊（{n}泊目）', { date: md(date), n: night })}
      onClose={onClose}
      footer={
        <>
          <button className={btnGhost} onClick={onClose}>
            {tr('キャンセル')}
          </button>
          <button
            className={btnPrimary}
            disabled={busy || !a.hotel_name.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave({
                  ...a,
                  hotel_name: untd(a.hotel_name.trim(), [acc?.hotel_name, ...HOTELS.map((h) => h.name)]),
                  area: untd(a.area.trim(), [acc?.area, ...HOTELS.map((h) => h.area)]),
                  rooms: untd(a.rooms.trim(), [acc?.rooms, roomsFor(pax)]),
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? tr('保存中…') : tr('保存する')}
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-[#6B7B74]">
        {td(tripTitle)} ・ {tr('{n}名', { n: pax })}
      </p>
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className={labelCls}>{tr('ホテル（一覧から選ぶか、名前を入力）')}</label>
          <input
            className={inputCls}
            list="hotel-list"
            value={a.hotel_name}
            placeholder={tr('例：ホテル那覇シティ')}
            autoFocus
            onChange={(e) => {
              const h = HOTELS.find((x) => x.name === e.target.value || td(x.name) === e.target.value);
              setA((x) => ({ ...x, hotel_name: e.target.value, area: h ? td(h.area) : x.area }));
            }}
          />
          <datalist id="hotel-list">
            {HOTELS.map((h) => (
              <option key={h.name} value={td(h.name)}>
                {td(h.area)}
              </option>
            ))}
          </datalist>
        </div>
        <div>
          <label className={labelCls}>{tr('エリア')}</label>
          <input className={inputCls} value={a.area} onChange={(e) => set('area', e.target.value)} />
        </div>
        <div>
          <label className={labelCls}>{tr('食事')}</label>
          <select className={inputCls} value={a.meals} onChange={(e) => set('meals', e.target.value)}>
            {MEALS.map((m) => (
              <option key={m} value={m}>
                {td(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className={labelCls}>{tr('部屋（目安：{rooms}）', { rooms: td(roomsFor(pax)) })}</label>
          <input className={inputCls} value={a.rooms} onChange={(e) => set('rooms', e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>{tr('状態')}</label>
          <div className="flex gap-1 rounded-md border border-line p-1">
            {(['pending', 'arranged', 'cancelled'] as const).map((s) => (
              <button key={s} className={`flex-1 rounded-lg py-1.5 text-xs ${a.status === s ? 'bg-brand font-bold text-white' : 'text-[#44544D] hover:bg-sand'}`} onClick={() => set('status', s)}>
                {ACC_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-[#8A9790]">{tr('ホテルを入れると、「ホテルへの連絡」に未連絡で自動で追加されます。連絡を「確定済み」にすると、ここも予約済みになります。')}</p>
        </div>
      </div>
    </Modal>
  );
}
