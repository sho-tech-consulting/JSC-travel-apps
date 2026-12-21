import { useEffect, useState } from 'react';
import type { AccommodationArrangement, CreateTripRequest, TripMetadata, TripStatus, TripSummary, Vehicle } from '../../../shared/types';
import { ApiError, createTrip, updateMetadata } from '../lib/api';
import { HOTELS, MEALS, roomsFor, saveNightPatch } from '../lib/hotelSync';
import { ACC_STATUS_LABEL } from './AccommodationModal';
import { addDays, diffDays, md } from '../lib/date';
import { STATUS_LABEL, vehicleLabel } from '../lib/labels';
import { IconClose } from './Icons';
import { useToast } from './Toast';
import { tr, td, untd, hd } from '../lib/i18n';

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
  const toast = useToast();
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);
  // 宿泊：'later' = あとで決める、'enter' = 宿泊を入れる
  const [hotelMode, setHotelMode] = useState<'later' | 'enter'>('later');
  const [stays, setStays] = useState<AccommodationArrangement[]>([]);
  const nights = Math.max(0, diffDays(f.start_date, f.end_date));

  // 泊数が変わったら、入力欄の行数をそろえる（入力済みの泊はそのまま残す）
  useEffect(() => {
    setStays((xs) =>
      Array.from({ length: nights }, (_, n) => xs[n] ?? { night: n + 1, hotel_name: xs[n - 1]?.hotel_name ?? '', area: xs[n - 1]?.area ?? '', rooms: roomsFor(f.pax), meals: MEALS[0], status: 'pending' }),
    );
  }, [nights]); // eslint-disable-line react-hooks/exhaustive-deps

  const setStay = (n: number, patch: Partial<AccommodationArrangement>) => setStays((xs) => xs.map((x, i) => (i === n ? { ...x, ...patch } : x)));
  const setPax = (pax: number) => {
    // 部屋を手で直していない泊だけ、人数に合わせて目安を入れ直す
    setStays((xs) => xs.map((x) => (x.rooms === roomsFor(f.pax) ? { ...x, rooms: roomsFor(pax) } : x)));
    set('pax', pax);
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);

  const set = <K extends keyof CreateTripRequest>(k: K, v: CreateTripRequest[K]) => setF((x) => ({ ...x, [k]: v }));
  const fits = vehicles.filter((v) => v.capacity >= f.pax);

  const submit = async () => {
    if (!f.title.trim() || !f.customer_name.trim()) {
      setErr(tr('案件名と顧客名を入れてください'));
      return;
    }
    if (f.end_date < f.start_date) {
      setErr(tr('終了日は開始日以降にしてください'));
      return;
    }
    const filled = hotelMode === 'enter' ? stays.filter((x) => x.hotel_name.trim()) : [];
    setSaving(true);
    try {
      const trip = await createTrip({ ...f, title: f.title.trim(), customer_name: f.customer_name.trim() });
      if (filled.length > 0) {
        // 宿泊と、ホテルへの連絡（未連絡）を一緒に保存 → 宿泊手配のリストに並ぶ
        let meta: TripMetadata = {};
        for (const x of filled) {
          // 一覧のホテル・部屋の目安は、保存するときに元の言葉に戻す
          const stay = {
            ...x,
            hotel_name: untd(x.hotel_name.trim(), HOTELS.map((h) => h.name)),
            area: untd(x.area.trim(), HOTELS.map((h) => h.area)),
            rooms: untd(x.rooms.trim(), [roomsFor(f.pax)]),
          };
          meta = { ...meta, ...saveNightPatch(meta, stay) };
        }
        await updateMetadata(trip.id, { accommodations: meta.accommodations, hotel_orders: meta.hotel_orders }).catch(() =>
          toast.show(tr('案件は登録しましたが、宿泊を保存できませんでした。案件の画面から入れ直してください'), { tone: 'error', ms: 6000 }),
        );
      }
      onCreated(trip);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : tr('登録できませんでした'));
      setSaving(false);
    }
  };

  const input = 'w-full rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand-2 focus:ring-2 focus:ring-brand-100';
  const label = 'mb-1 block text-xs font-bold text-[#6B7B74]';

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/35 p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`animate-fade-in flex max-h-[92vh] w-full flex-col rounded-xl bg-white shadow-2xl ${hotelMode === 'enter' && nights > 0 ? 'max-w-4xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 className="text-lg font-bold text-brand">{hd('新規案件')}</h2>
          <button className="rounded-full p-1.5 text-[#6B7B74] hover:bg-sand" onClick={onClose} aria-label={tr('閉じる')}>
            <IconClose size={18} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 overflow-y-auto px-6 py-5">
          <div className="col-span-2">
            <label className={label}>{tr('案件名')}</label>
            <input className={input} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder={tr('例：上海晴空旅行社 沖縄周遊')} autoFocus />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={label}>{tr('顧客名')}</label>
            <input className={input} value={f.customer_name} onChange={(e) => set('customer_name', e.target.value)} placeholder={tr('例：上海晴空旅行社')} />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={label}>{tr('状態')}</label>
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
            <label className={label}>{tr('開始日')}</label>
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
            <label className={label}>{tr('泊数')}</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={30}
                aria-label={tr('泊数')}
                className={`${input} w-20`}
                value={Math.max(0, diffDays(f.start_date, f.end_date))}
                onChange={(e) => set('end_date', addDays(f.start_date, Math.min(30, Math.max(0, Number(e.target.value) || 0))))}
              />
              <span className="whitespace-nowrap text-sm text-[#6B7B74]">
                {diffDays(f.start_date, f.end_date) > 0 ? tr('泊 {n}日', { n: diffDays(f.start_date, f.end_date) + 1 }) : tr('泊（日帰り）')}
              </span>
            </div>
          </div>
          <div>
            <label className={label}>{tr('終了日')}</label>
            <input type="date" className={input} min={f.start_date} value={f.end_date} onChange={(e) => set('end_date', e.target.value)} />
          </div>
          <div>
            <label className={label}>{tr('人数')}</label>
            <input type="number" min={1} aria-label={tr('人数')} className={input} value={f.pax} onChange={(e) => setPax(Math.max(1, Number(e.target.value)))} />
          </div>
          <div>
            <label className={label}>{tr('言語')}</label>
            <select className={input} value={f.language ?? ''} onChange={(e) => set('language', e.target.value || null)}>
              {LANGS.map((l) => (
                <option key={l} value={l}>
                  {td(l)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>{tr('ホテル')}</label>
            <select className={input} aria-label={tr('ホテル')} value={hotelMode} onChange={(e) => setHotelMode(e.target.value as 'later' | 'enter')}>
              <option value="later">{tr('あとで決める')}</option>
              <option value="enter">{tr('宿泊を入れる')}</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className={label}>{tr('車両（{n}名が乗れる車両だけ表示）', { n: f.pax })}</label>
            <select className={input} value={f.vehicle_id ?? ''} onChange={(e) => set('vehicle_id', e.target.value || null)}>
              <option value="">{tr('あとで決める')}</option>
              {fits.map((v) => (
                <option key={v.id} value={v.id}>
                  {vehicleLabel(v)}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2">
            <label className={label}>{tr('エリア')}</label>
            <input className={input} value={f.area} onChange={(e) => set('area', e.target.value)} placeholder={tr('例：那覇・本部・恩納')} />
          </div>
          {hotelMode === 'enter' && nights === 0 && (
            <p className="col-span-2 rounded-md bg-sand px-3 py-2 text-xs text-[#6B7B74]">{tr('日帰りのため宿泊はありません。泊数を1以上にすると入力できます。')}</p>
          )}
          {hotelMode === 'enter' && nights > 0 && (
            <div className="col-span-2 rounded-lg border border-line">
              <div className="flex items-center justify-between border-b border-line bg-sand px-3 py-2">
                <span className="text-xs font-bold text-[#6B7B74]">{tr('宿泊（{n}泊）', { n: nights })}</span>
                <button
                  type="button"
                  className="text-xs text-brand-2 hover:underline disabled:opacity-40"
                  disabled={!stays[0]?.hotel_name.trim()}
                  onClick={() => setStays((xs) => xs.map((x, i) => (i === 0 ? x : { ...x, hotel_name: xs[0].hotel_name, area: xs[0].area, meals: xs[0].meals })))}
                >
                  {tr('1泊目と同じホテルを全泊に入れる')}
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-[#6B7B74]">
                      <th className="px-3 py-2 font-medium">{tr('泊')}</th>
                      <th className="px-1 py-2 font-medium">{tr('ホテル')}</th>
                      <th className="px-1 py-2 font-medium">{tr('部屋')}</th>
                      <th className="px-1 py-2 font-medium">{tr('食事')}</th>
                      <th className="py-2 pl-1 pr-3 font-medium">{tr('状態')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stays.map((x, n) => (
                      <tr key={x.night} className="border-t border-line/60">
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-[#6B7B74]">
                          <b className="text-[#2B3A34]">{tr('{n}泊目', { n: x.night })}</b>
                          <div>{md(addDays(f.start_date, n))}</div>
                        </td>
                        <td className="w-[34%] min-w-[180px] px-1 py-2">
                          <input
                            className={input}
                            list="new-trip-hotels"
                            aria-label={tr('{n}泊目のホテル', { n: x.night })}
                            placeholder={tr('ホテル名')}
                            value={x.hotel_name}
                            onChange={(e) => {
                              const h = HOTELS.find((y) => y.name === e.target.value || td(y.name) === e.target.value);
                              setStay(n, { hotel_name: e.target.value, area: h ? h.area : x.area });
                            }}
                          />
                        </td>
                        <td className="min-w-[170px] px-1 py-2">
                          <input className={input} aria-label={tr('{n}泊目の部屋', { n: x.night })} value={td(x.rooms)} onChange={(e) => setStay(n, { rooms: e.target.value })} />
                        </td>
                        <td className="min-w-[150px] px-1 py-2">
                          <select className={input} aria-label={tr('{n}泊目の食事', { n: x.night })} value={x.meals} onChange={(e) => setStay(n, { meals: e.target.value })}>
                            {MEALS.map((m) => (
                              <option key={m} value={m}>
                                {td(m)}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="min-w-[110px] py-2 pl-1 pr-3">
                          <select
                            className={input}
                            aria-label={tr('{n}泊目の状態', { n: x.night })}
                            value={x.status}
                            onChange={(e) => setStay(n, { status: e.target.value as AccommodationArrangement['status'] })}
                          >
                            {(['pending', 'arranged'] as const).map((st) => (
                              <option key={st} value={st}>
                                {ACC_STATUS_LABEL[st]}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <datalist id="new-trip-hotels">
                {HOTELS.map((h) => (
                  <option key={h.name} value={td(h.name)}>
                    {td(h.area)}
                  </option>
                ))}
              </datalist>
              <p className="border-t border-line px-3 py-2 text-xs text-[#8A9790]">
                {tr('登録すると、入れたホテルが「宿泊手配」のリスト（ホテルへの連絡は未連絡）に並びます。ホテルを空けた泊は「未手配」になります。')}
              </p>
            </div>
          )}
          {err && <p className="col-span-2 rounded-md bg-[#FBEDEA] px-3 py-2 text-sm text-[#9B3B2E]">{err}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
          <button className="rounded-md px-5 py-2 text-sm text-[#44544D] hover:bg-sand" onClick={onClose}>
            {tr('キャンセル')}
          </button>
          <button
            className="rounded-md bg-brand px-6 py-2 text-sm font-bold text-white hover:bg-brand-2 disabled:opacity-50"
            onClick={submit}
            disabled={saving}
          >
            {saving ? tr('登録中…') : tr('登録する')}
          </button>
        </div>
      </div>
    </div>
  );
}
