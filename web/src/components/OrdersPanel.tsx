// バス会社・ホテルへの手配（連絡）の一覧と追加・変更
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ContactStatus, TripWithMeta, UpdateMetadataRequest, VendorOrder } from '../../../shared/types';
import { getTripsWithMeta, updateMetadata } from '../lib/api';
import { accommodationsFromOrders } from '../lib/hotelSync';
import { md } from '../lib/date';
import { useToast } from './Toast';
import { Empty, Modal, Segments, TripLink, btnGhost, btnPrimary, inputCls, labelCls, monthRange } from './ui';
import { tr, labelTable, td } from '../lib/i18n';

type Field = 'bus_orders' | 'hotel_orders';

export const CONTACT_LABEL: Record<ContactStatus, string> = labelTable({
  not_contacted: '未連絡',
  waiting: '返事待ち',
  confirmed: '確定済み',
});
const CONTACT_COLOR: Record<ContactStatus, string> = {
  not_contacted: 'text-terra border-terra/50 bg-[#FBF1EC]',
  waiting: 'text-[#7A5D10] border-gold/60 bg-gold-50',
  confirmed: 'text-brand border-brand-2/40 bg-brand-50',
};

interface Row {
  trip: TripWithMeta;
  order: VendorOrder;
}

export function OrdersPanel({
  field,
  trips,
  onChanged,
  companyLabel,
  addLabel,
  notePlaceholder,
}: {
  field: Field;
  trips: TripWithMeta[];
  onChanged: () => Promise<void>;
  companyLabel: string;
  addLabel: string;
  notePlaceholder: string;
}) {
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | ContactStatus>('all');
  const [form, setForm] = useState<{ tripId: string; order: VendorOrder; isNew: boolean } | null>(null);
  const [del, setDel] = useState<Row | null>(null);

  const rows = useMemo<Row[]>(
    () =>
      trips
        .flatMap((t) => (t.metadata[field] ?? []).map((order) => ({ trip: t, order })))
        .sort((a, b) => a.trip.start_date.localeCompare(b.trip.start_date) || a.order.company.localeCompare(b.order.company)),
    [trips, field],
  );
  const count = (s: ContactStatus) => rows.filter((r) => r.order.status === s).length;
  const shown = rows.filter((r) => filter === 'all' || r.order.status === filter);

  /** 案件の一覧（配列）を丸ごと保存する */
  const saveList = async (trip: TripWithMeta, list: VendorOrder[]) => {
    const patch: UpdateMetadataRequest = { [field]: list };
    // ホテルへの連絡を「確定済み」にしたら、そのホテルの宿泊も予約済みにそろえる
    if (field === 'hotel_orders') {
      const acc = accommodationsFromOrders(trip.metadata.accommodations ?? [], list);
      if (acc) patch.accommodations = acc;
    }
    await updateMetadata(trip.id, patch);
    await onChanged();
  };

  const changeStatus = async (r: Row, status: ContactStatus) => {
    const list = (r.trip.metadata[field] ?? []).map((o) => (o.id === r.order.id ? { ...o, status, updated_at: new Date().toISOString() } : o));
    await saveList(r.trip, list);
    toast.show(tr('{company}：{status}にしました', { company: td(r.order.company), status: CONTACT_LABEL[status] }), { tone: 'success' });
  };

  const submit = async () => {
    if (!form) return;
    const trip = trips.find((t) => t.id === form.tripId);
    if (!trip) return;
    const order = { ...form.order, company: form.order.company.trim(), note: form.order.note.trim(), updated_at: new Date().toISOString() };
    // 別の案件に付け替えたときは、元の案件から外す
    const prev = rows.find((r) => r.order.id === order.id);
    if (prev && prev.trip.id !== trip.id) {
      await updateMetadata(prev.trip.id, { [field]: (prev.trip.metadata[field] ?? []).filter((o) => o.id !== order.id) });
    }
    const base = (trip.metadata[field] ?? []).filter((o) => o.id !== order.id);
    await saveList(trip, [...base, order]);
    setForm(null);
    toast.show(tr(form.isNew ? '{name} を追加しました' : '{name} を保存しました', { name: td(order.company) }), { tone: 'success' });
  };

  const remove = async () => {
    if (!del) return;
    await saveList(
      del.trip,
      (del.trip.metadata[field] ?? []).filter((o) => o.id !== del.order.id),
    );
    toast.show(tr('{name} を削除しました', { name: td(del.order.company) }), { tone: 'success' });
    setDel(null);
  };

  const openNew = () =>
    setForm({
      tripId: trips[0]?.id ?? '',
      isNew: true,
      order: { id: crypto.randomUUID(), company: '', status: 'not_contacted', note: '', updated_at: '' },
    });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segments
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'all', label: 'すべて', count: rows.length },
            { key: 'not_contacted', label: '未連絡', count: count('not_contacted') },
            { key: 'waiting', label: '返事待ち', count: count('waiting') },
            { key: 'confirmed', label: '確定済み', count: count('confirmed') },
          ]}
        />
        <button className="flex items-center gap-1.5 rounded-md bg-brand px-5 py-2 text-sm font-bold text-white hover:bg-brand-2 disabled:opacity-40" onClick={openNew} disabled={trips.length === 0}>
          <span className="text-lg leading-none text-gold">＋</span>
          {tr(addLabel)}
        </button>
      </div>

      {shown.length === 0 ? (
        <Empty>{rows.length === 0 ? tr('まだありません。「{label}」から登録できます', { label: tr(addLabel) }) : tr('該当するものはありません')}</Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-sand text-left text-xs text-[#6B7B74]">
                <th className="px-4 py-2.5 font-medium">{tr(companyLabel)}</th>
                <th className="px-3 py-2.5 font-medium">{tr('案件名')}</th>
                <th className="px-3 py-2.5 font-medium">{tr('連絡状況')}</th>
                <th className="px-3 py-2.5 font-medium">{tr('備考')}</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.order.id} className="border-b border-line/70 last:border-0">
                  <td className="whitespace-nowrap px-4 py-3 font-bold text-[#2B3A34]">{td(r.order.company)}</td>
                  <td className="max-w-[240px] px-3 py-3">
                    <TripLink id={r.trip.id} title={r.trip.title} sub={`${md(r.trip.start_date)}〜${md(r.trip.end_date)} ・ ${tr('{n}名', { n: r.trip.pax })}`} />
                  </td>
                  <td className="px-3 py-3">
                    <select
                      aria-label={tr('連絡状況')}
                      value={r.order.status}
                      onChange={(e) => void changeStatus(r, e.target.value as ContactStatus)}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-bold outline-none ${CONTACT_COLOR[r.order.status]}`}
                    >
                      {(Object.keys(CONTACT_LABEL) as ContactStatus[]).map((s) => (
                        <option key={s} value={s}>
                          {CONTACT_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="whitespace-pre-wrap break-words px-3 py-3 text-xs text-[#44544D]">{td(r.order.note) || <span className="text-[#C9CFCB]">—</span>}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs">
                    <button className="text-brand-2 hover:underline" onClick={() => setForm({ tripId: r.trip.id, order: r.order, isNew: false })}>
                      {tr('変更')}
                    </button>
                    <button className="ml-3 text-[#9AA69F] hover:text-terra hover:underline" onClick={() => setDel(r)}>
                      {tr('削除')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <Modal
          title={form.isNew ? tr(addLabel) : tr('手配を変更')}
          onClose={() => setForm(null)}
          footer={
            <>
              <button className={btnGhost} onClick={() => setForm(null)}>
                {tr('キャンセル')}
              </button>
              <button className={btnPrimary} disabled={!form.order.company.trim() || !form.tripId} onClick={() => void submit()}>
                {form.isNew ? tr('追加する') : tr('保存する')}
              </button>
            </>
          }
        >
          <div className="space-y-4">
            <div>
              <label className={labelCls} htmlFor={`${field}-company`}>
                {tr(companyLabel)}
              </label>
              <input
                id={`${field}-company`}
                className={inputCls}
                value={form.order.company}
                autoFocus
                onChange={(e) => setForm({ ...form, order: { ...form.order, company: e.target.value } })}
              />
            </div>
            <div>
              <label className={labelCls}>{tr('案件名')}</label>
              <select className={inputCls} value={form.tripId} onChange={(e) => setForm({ ...form, tripId: e.target.value })}>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {md(t.start_date)}〜 {td(t.title)}（{tr('{n}名', { n: t.pax })}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>{tr('連絡状況')}</label>
              <select
                className={inputCls}
                value={form.order.status}
                onChange={(e) => setForm({ ...form, order: { ...form.order, status: e.target.value as ContactStatus } })}
              >
                {(Object.keys(CONTACT_LABEL) as ContactStatus[]).map((s) => (
                  <option key={s} value={s}>
                    {CONTACT_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor={`${field}-note`}>
                {tr('備考')}
              </label>
              <textarea
                id={`${field}-note`}
                rows={3}
                className={inputCls}
                placeholder={tr(notePlaceholder)}
                value={form.order.note}
                onChange={(e) => setForm({ ...form, order: { ...form.order, note: e.target.value } })}
              />
            </div>
          </div>
        </Modal>
      )}

      {del && (
        <Modal
          title={tr('削除しますか？')}
          onClose={() => setDel(null)}
          footer={
            <>
              <button className={btnGhost} onClick={() => setDel(null)}>
                {tr('やめる')}
              </button>
              <button className="rounded-md bg-terra px-5 py-2 text-sm font-bold text-white hover:brightness-95" onClick={() => void remove()}>
                {tr('削除する')}
              </button>
            </>
          }
        >
          <p className="text-sm text-[#44544D]">
            {tr('「{title}」の {company} の手配を削除します。元に戻せません。', { title: td(del.trip.title), company: td(del.order.company) })}
          </p>
        </Modal>
      )}
    </div>
  );
}

/** 月の案件を読み込んで OrdersPanel を出す */
export function OrdersSection({
  month,
  onlyOvernight,
  ...rest
}: Omit<Parameters<typeof OrdersPanel>[0], 'trips' | 'onChanged'> & { month: string; onlyOvernight?: boolean }) {
  const [trips, setTrips] = useState<TripWithMeta[]>([]);
  const [from, to] = monthRange(month);
  const load = useCallback(async () => {
    const all = await getTripsWithMeta(from, to);
    setTrips(onlyOvernight ? all.filter((t) => t.end_date > t.start_date) : all);
  }, [from, to, onlyOvernight]);
  useEffect(() => {
    void load();
  }, [load]);
  return <OrdersPanel {...rest} trips={trips} onChanged={load} />;
}
