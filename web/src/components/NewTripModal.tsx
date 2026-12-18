import { useEffect, useState } from 'react';
import type { CreateTripRequest, TripStatus, TripSummary, Vehicle } from '../../../shared/types';
import { ApiError, createTrip } from '../lib/api';
import { addDays, diffDays } from '../lib/date';
import { STATUS_LABEL, TYPE_LABEL } from '../lib/labels';
import { IconClose } from './Icons';

const LANGS = ['中国語（簡体字）', '中国語（繁体字）', '英語', '韓国語', '日本語'];

export function NewTripModal({
  vehicles,
  defaultDate,
  onClose,
  onCreated,
}: {
  vehicles: Vehicle[];
  defaultDate: string;
  onClose: () => void;
  onCreated: (t: TripSummary) => void;
}) {
  const [f, setF] = useState<CreateTripRequest>({
    title: '',
    customer_name: '',
    status: 'quoting',
    vehicle_id: null,
    start_date: defaultDate,
    end_date: addDays(defaultDate, 2),
    pax: 30,
    language: LANGS[0],
    area: '',
  });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);

  const set = <K extends keyof CreateTripRequest>(k: K, v: CreateTripRequest[K]) => setF((x) => ({ ...x, [k]: v }));
  const fits = vehicles.filter((v) => v.capacity >= f.pax);

  const submit = async () => {
    if (!f.title.trim() || !f.customer_name.trim()) {
      setErr('案件名と顧客名を入れてください');
      return;
    }
    if (f.end_date < f.start_date) {
      setErr('終了日は開始日以降にしてください');
      return;
    }
    setSaving(true);
    try {
      onCreated(await createTrip({ ...f, title: f.title.trim(), customer_name: f.customer_name.trim() }));
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : '登録できませんでした');
      setSaving(false);
    }
  };

  const input = 'w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand-2 focus:ring-2 focus:ring-brand-100';
  const label = 'mb-1 block text-xs font-bold text-[#6B7B74]';

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="animate-fade-in w-full max-w-lg rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-bold text-brand">新規案件</h2>
          <button className="rounded-full p-1.5 text-[#6B7B74] hover:bg-sand" onClick={onClose} aria-label="閉じる">
            <IconClose size={18} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 px-6 py-5">
          <div className="col-span-2">
            <label className={label}>案件名</label>
            <input className={input} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="例：上海晴空旅行社 沖縄周遊" autoFocus />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={label}>顧客名</label>
            <input className={input} value={f.customer_name} onChange={(e) => set('customer_name', e.target.value)} placeholder="例：上海晴空旅行社" />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={label}>状態</label>
            <div className="flex gap-1 rounded-md border border-line p-1">
              {(['quoting', 'tentative', 'confirmed'] as TripStatus[]).map((s) => (
                <button
                  key={s}
                  className={`flex-1 rounded-lg py-1.5 text-xs ${f.status === s ? 'bg-brand font-bold text-white' : 'text-[#44544D] hover:bg-sand'}`}
                  onClick={() => set('status', s)}
                >
                  {STATUS_LABEL[s]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={label}>開始日</label>
            <input
              type="date"
              className={input}
              value={f.start_date}
              onChange={(e) => {
                // 開始日を動かしても泊数はそのまま（終了日も一緒にずらす）
                const n = Math.max(0, diffDays(f.start_date, f.end_date));
                setF((x) => ({ ...x, start_date: e.target.value, end_date: e.target.value ? addDays(e.target.value, n) : x.end_date }));
              }}
            />
          </div>
          <div>
            <label className={label}>泊数</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={30}
                aria-label="泊数"
                className={`${input} w-20`}
                value={Math.max(0, diffDays(f.start_date, f.end_date))}
                onChange={(e) => set('end_date', addDays(f.start_date, Math.min(30, Math.max(0, Number(e.target.value) || 0))))}
              />
              <span className="whitespace-nowrap text-sm text-[#6B7B74]">
                {diffDays(f.start_date, f.end_date) > 0 ? `泊 ${diffDays(f.start_date, f.end_date) + 1}日` : '泊（日帰り）'}
              </span>
            </div>
          </div>
          <div>
            <label className={label}>終了日</label>
            <input type="date" className={input} min={f.start_date} value={f.end_date} onChange={(e) => set('end_date', e.target.value)} />
          </div>
          <div>
            <label className={label}>人数</label>
            <input type="number" min={1} className={input} value={f.pax} onChange={(e) => set('pax', Math.max(1, Number(e.target.value)))} />
          </div>
          <div>
            <label className={label}>言語</label>
            <select className={input} value={f.language ?? ''} onChange={(e) => set('language', e.target.value || null)}>
              {LANGS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label className={label}>車両（{f.pax}名が乗れる車両だけ表示）</label>
            <select className={input} value={f.vehicle_id ?? ''} onChange={(e) => set('vehicle_id', e.target.value || null)}>
              <option value="">あとで決める</option>
              {fits.map((v) => (
                <option key={v.id} value={v.id}>
                  {TYPE_LABEL[v.vehicle_type]} {v.name}（{v.capacity}席）
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label className={label}>エリア</label>
            <input className={input} value={f.area} onChange={(e) => set('area', e.target.value)} placeholder="例：那覇・本部・恩納" />
          </div>
          {err && <p className="col-span-2 rounded-md bg-[#FBEDEA] px-3 py-2 text-sm text-[#9B3B2E]">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <button className="rounded-md px-5 py-2 text-sm text-[#44544D] hover:bg-sand" onClick={onClose}>
            キャンセル
          </button>
          <button
            className="rounded-md bg-brand px-6 py-2 text-sm font-bold text-white hover:bg-brand-2 disabled:opacity-50"
            onClick={submit}
            disabled={saving}
          >
            {saving ? '登録中…' : '登録する'}
          </button>
        </div>
      </div>
    </div>
  );
}
