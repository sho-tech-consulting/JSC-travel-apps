// 1泊分の宿泊を入力する画面（宿泊手配の画面と、案件詳細の画面の両方で使う）
import { useState } from 'react';
import type { AccommodationArrangement } from '../../../shared/types';
import { HOTELS, MEALS, roomsFor } from '../lib/hotelSync';
import { md } from '../lib/date';
import { Modal, btnGhost, btnPrimary, inputCls, labelCls } from './ui';

export const ACC_STATUS_LABEL: Record<AccommodationArrangement['status'], string> = {
  pending: '予約中',
  arranged: '予約済み',
  cancelled: '取消',
};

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
  const [a, setA] = useState<AccommodationArrangement>(
    acc ?? { night, hotel_name: '', area: '', rooms: roomsFor(pax), meals: MEALS[0], status: 'pending' },
  );
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof AccommodationArrangement>(k: K, v: AccommodationArrangement[K]) => setA((x) => ({ ...x, [k]: v }));
  return (
    <Modal
      title={`${md(date)} の宿泊（${night}泊目）`}
      onClose={onClose}
      footer={
        <>
          <button className={btnGhost} onClick={onClose}>
            キャンセル
          </button>
          <button
            className={btnPrimary}
            disabled={busy || !a.hotel_name.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onSave({ ...a, hotel_name: a.hotel_name.trim(), area: a.area.trim() });
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? '保存中…' : '保存する'}
          </button>
        </>
      }
    >
      <p className="mb-4 text-sm text-[#6B7B74]">
        {tripTitle} ・ {pax}名
      </p>
      <div className="grid grid-cols-2 gap-4">
        <div className="col-span-2">
          <label className={labelCls}>ホテル（一覧から選ぶか、名前を入力）</label>
          <input
            className={inputCls}
            list="hotel-list"
            value={a.hotel_name}
            placeholder="例：ホテル那覇シティ"
            autoFocus
            onChange={(e) => {
              const h = HOTELS.find((x) => x.name === e.target.value);
              setA((x) => ({ ...x, hotel_name: e.target.value, area: h ? h.area : x.area }));
            }}
          />
          <datalist id="hotel-list">
            {HOTELS.map((h) => (
              <option key={h.name} value={h.name}>
                {h.area}
              </option>
            ))}
          </datalist>
        </div>
        <div>
          <label className={labelCls}>エリア</label>
          <input className={inputCls} value={a.area} onChange={(e) => set('area', e.target.value)} />
        </div>
        <div>
          <label className={labelCls}>食事</label>
          <select className={inputCls} value={a.meals} onChange={(e) => set('meals', e.target.value)}>
            {MEALS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        <div className="col-span-2">
          <label className={labelCls}>部屋（目安：{roomsFor(pax)}）</label>
          <input className={inputCls} value={a.rooms} onChange={(e) => set('rooms', e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className={labelCls}>状態</label>
          <div className="flex gap-1 rounded-md border border-line p-1">
            {(['pending', 'arranged', 'cancelled'] as const).map((s) => (
              <button key={s} className={`flex-1 rounded-lg py-1.5 text-xs ${a.status === s ? 'bg-brand font-bold text-white' : 'text-[#44544D] hover:bg-sand'}`} onClick={() => set('status', s)}>
                {ACC_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-[#8A9790]">ホテルを入れると、「ホテルへの連絡」に未連絡で自動で追加されます。連絡を「確定済み」にすると、ここも予約済みになります。</p>
        </div>
      </div>
    </Modal>
  );
}
