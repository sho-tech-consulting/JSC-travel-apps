import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { DocKind, ItineraryItem, TripDocument, TripWithMeta, Vehicle } from '../../../shared/types';
import { CURRENT_USER, getTrip, getTripsWithMeta, getVehicles, updateMetadata } from '../lib/api';
import { addDays, diffDays, longDate, md, todayISO, yen } from '../lib/date';
import { PAGE_COLOR, STATUS_LABEL, TYPE_LABEL } from '../lib/labels';
import { IconCheck, IconInfo, IconPdf, IconPrint, IconShare, NavDoc } from '../components/Icons';
import { IN_FRAME, printElement, safeName, savePdf } from '../lib/docOutput';
import { useToast } from '../components/Toast';
import { Chip, Empty, Modal, MonthNav, PageHeader, Segments, TripLink, btnGhost, btnPrimary, monthRange } from '../components/ui';
import { tr, td, labelTable, hd } from '../lib/i18n';

export const DOC_KINDS: { kind: DocKind; label: string; short: string }[] = [
  { kind: 'quote', label: '見積書', short: '見積' },
  { kind: 'contract', label: '運送引受書', short: '引受書' },
  { kind: 'instruction', label: '運行指示書', short: '指示書' },
  { kind: 'hotel', label: '宿泊確認書', short: '宿泊' },
  { kind: 'invoice', label: '請求書', short: '請求' },
];
/** 一覧に出す書類（今は見積書だけ） */
const SHOWN_KINDS = DOC_KINDS.filter((k) => k.kind === 'quote');
const KIND_LABEL = labelTable(Object.fromEntries(DOC_KINDS.map((k) => [k.kind, k.label])) as Record<DocKind, string>);

const DOC_STATUS = {
  none: { label: '未作成', tone: 'gray' },
  draft: { label: '作成済み', tone: 'gold' },
  checked: { label: '確認済み', tone: 'blue' },
  sent: { label: '送付済み', tone: 'green' },
} as const;

const applies = (t: TripWithMeta, k: DocKind) => k !== 'hotel' || diffDays(t.start_date, t.end_date) > 0;
const docOf = (t: TripWithMeta, k: DocKind) => t.metadata.documents?.find((d) => d.kind === k) ?? null;

export function DocsPage() {
  const toast = useToast();
  const [month, setMonth] = useState(() => todayISO().slice(0, 8) + '01');
  const [trips, setTrips] = useState<TripWithMeta[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [filter, setFilter] = useState<'all' | 'draft' | 'checked'>('all');
  const [open, setOpen] = useState<{ tripId: string; kind: DocKind } | null>(null);
  const [share, setShare] = useState<{ tripId: string; x: number; y: number } | null>(null);
  const [output, setOutput] = useState<{ tripId: string; mode: 'print' | 'pdf' } | null>(null);
  const outRef = useRef<HTMLDivElement>(null);
  const [from, to] = monthRange(month);

  const load = useCallback(async () => {
    const [t, v] = await Promise.all([getTripsWithMeta(from, to), getVehicles()]);
    setTrips(t);
    setVehicles(v);
  }, [from, to]);
  useEffect(() => {
    void load();
  }, [load]);


  const shown = useMemo(
    () =>
      trips.filter((t) => {
        const ds = t.metadata.documents ?? [];
        if (filter === 'draft') return ds.some((d) => d.kind === 'quote' && d.status === 'draft');
        if (filter === 'checked') return ds.some((d) => d.kind === 'quote' && d.status === 'checked');
        return true;
      }),
    [trips, filter],
  );

  const openTrip = open ? trips.find((t) => t.id === open.tripId) ?? null : null;
  const outTrip = output ? trips.find((t) => t.id === output.tripId) ?? null : null;

  // 印刷・PDF：書類を画面の外に描いてから、印刷または PDF 保存をする
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const running = useRef(false);
  useEffect(() => {
    if (!output || !outTrip || !outRef.current || running.current) return;
    running.current = true;
    const toast = toastRef.current;
    const el = outRef.current;
    const name = `${tr('見積書')}_${safeName(td(outTrip.title))}_${outTrip.start_date}.pdf`;
    const run = output.mode === 'print' ? printElement() : savePdf(el, name);
    run
      .then(() => {
        if (IN_FRAME) toast.show(tr('プレビュー画面では印刷・保存が止められることがあります。公開したアプリでは使えます'), { ms: 4500 });
        else if (output.mode === 'pdf') toast.show(tr('見積書の PDF を保存しました'), { tone: 'success' });
      })
      .catch(() => toast.show(tr('うまく作れませんでした。もう一度お試しください'), { tone: 'error' }))
      .finally(() => {
        running.current = false;
        setOutput(null);
      });
  }, [output, outTrip]);

  /** 「見積書PDF」：まだなければ作成してから、中身を開く */
  const openQuote = async (t: TripWithMeta) => {
    if (!docOf(t, 'quote')) {
      await saveDoc(t, { kind: 'quote', status: 'draft', created_by: CURRENT_USER, checked_by: null, updated_at: new Date().toISOString() }, tr('見積書を作成しました。右の共有ボタンから印刷・PDF にできます'));
    }
    setOpen({ tripId: t.id, kind: 'quote' });
  };

  const saveDoc = async (t: TripWithMeta, doc: TripDocument, msg: string) => {
    const list = [...(t.metadata.documents ?? []).filter((d) => d.kind !== doc.kind), doc];
    try {
      await updateMetadata(t.id, { documents: list });
      await load();
      toast.show(msg, { tone: 'success' });
    } catch (e) {
      toast.show(e instanceof Error ? e.message : tr('保存できませんでした'), { tone: 'error' });
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <PageHeader title={hd('書類')} lead={tr('見積書は「作成 → 別の人が確認 → 送付」の順に進めます。')} icon={<NavDoc size={22} />} color={PAGE_COLOR.docs} right={<MonthNav month={month} onChange={setMonth} />} />


      <div className="mb-3">
        <Segments
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'all', label: 'すべて' },
            { key: 'draft', label: '確認が必要' },
            { key: 'checked', label: '送付が必要' },
          ]}
        />
      </div>

      {shown.length === 0 ? (
        <Empty>{tr('該当する案件はありません')}</Empty>
      ) : (
        <div className="max-w-4xl overflow-x-auto rounded-lg border border-line bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-sand text-left text-xs text-[#6B7B74]">
                <th className="px-4 py-2.5 font-medium">{tr('案件')}</th>
                {SHOWN_KINDS.map((k) => (
                  <th key={k.kind} className="w-32 px-4 py-2.5 text-center font-medium">
                    {tr(k.label)}
                  </th>
                ))}
                <th className="w-44 px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => {
                return (
                  <tr key={t.id} className="border-b border-line/70 last:border-0">
                    <td className="max-w-[260px] px-4 py-3">
                      <TripLink id={t.id} title={t.title} sub={`${md(t.start_date)}〜${md(t.end_date)} ・ ${STATUS_LABEL[t.status]}`} />
                    </td>
                    {SHOWN_KINDS.map(({ kind }) => {
                      if (!applies(t, kind)) return <td key={kind} className="px-2 py-3 text-center text-xs text-[#C9CFCB]">—</td>;
                      const d = docOf(t, kind);
                      const st = DOC_STATUS[d ? d.status : 'none'];
                      return (
                        <td key={kind} className="px-2 py-3 text-center">
                          <button
                            className="rounded-md px-2 py-1 hover:bg-sand"
                            onClick={() => setOpen({ tripId: t.id, kind })}
                            title={tr('{label}を開く', { label: KIND_LABEL[kind] })}
                          >
                            <Chip tone={st.tone}>{tr(st.label)}</Chip>
                          </button>
                        </td>
                      );
                    })}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          className="flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#7A55C7]/40 bg-[#F3EEFC] px-3 py-1.5 text-xs font-bold text-[#5B3A99] hover:bg-[#E9E0FA]"
                          onClick={() => void openQuote(t)}
                        >
                          <IconPdf size={15} />
                          {tr('見積書PDF')}
                        </button>
                        {docOf(t, 'quote') ? (
                          <button
                            className="grid h-8 w-8 place-items-center rounded-md border border-line text-[#44544D] hover:border-brand-2 hover:text-brand"
                            title={tr('印刷・PDF')}
                            aria-label={tr('印刷・PDF')}
                            onClick={(e) => {
                              const r = e.currentTarget.getBoundingClientRect();
                              setShare({ tripId: t.id, x: r.right, y: r.bottom });
                            }}
                          >
                            <IconShare size={16} />
                          </button>
                        ) : (
                          <span className="h-8 w-8" />
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-[#9AA69F]">{tr('「見積書PDF」で見積書を作成・表示、共有ボタンから印刷か PDF を選べます。')}</p>

      {share && (
        <ShareMenu
          x={share.x}
          y={share.y}
          draft={trips.find((t) => t.id === share.tripId)?.metadata.documents?.find((d) => d.kind === 'quote')?.status === 'draft'}
          onClose={() => setShare(null)}
          onPick={(mode) => {
            setOutput({ tripId: share.tripId, mode });
            setShare(null);
          }}
        />
      )}
      {outTrip &&
        createPortal(
          <div id="doc-output" ref={outRef}>
            <DocPaper trip={outTrip} kind="quote" vehicle={vehicles.find((v) => v.id === outTrip.vehicle_id) ?? null} items={[]} printMode />
          </div>,
          document.body,
        )}

      {open && openTrip && (
        <DocModal
          trip={openTrip}
          kind={open.kind}
          vehicle={vehicles.find((v) => v.id === openTrip.vehicle_id) ?? null}
          onClose={() => setOpen(null)}
          onSave={saveDoc}
          onOutput={(mode) => setOutput({ tripId: openTrip.id, mode })}
        />
      )}
    </div>
  );
}

function DocModal({
  trip,
  kind,
  vehicle,
  onClose,
  onSave,
  onOutput,
}: {
  trip: TripWithMeta;
  kind: DocKind;
  vehicle: Vehicle | null;
  onClose: () => void;
  onSave: (t: TripWithMeta, d: TripDocument, msg: string) => Promise<void>;
  onOutput: (mode: 'print' | 'pdf') => void;
}) {
  const toast = useToast();
  const doc = docOf(trip, kind);
  const [items, setItems] = useState<ItineraryItem[]>([]);
  useEffect(() => {
    if (kind === 'instruction') void getTrip(trip.id).then((d) => setItems(d.items));
  }, [kind, trip.id]);

  const now = new Date().toISOString();
  const label = KIND_LABEL[kind];
  const mine = doc?.created_by === CURRENT_USER;

  const actions = (() => {
    if (!doc)
      return (
        <button className={btnPrimary} onClick={() => onSave(trip, { kind, status: 'draft', created_by: CURRENT_USER, checked_by: null, updated_at: now }, tr('{label}を作成しました。次は作成者以外の人が確認します', { label }))}>
          {tr('この内容で作成する')}
        </button>
      );
    if (doc.status === 'draft')
      return mine ? (
        <button className={btnPrimary} onClick={() => toast.show(tr('ほかの社員に確認を依頼しました（デモ）'), { tone: 'success' })}>
          {tr('確認をお願いする')}
        </button>
      ) : (
        <button className={btnPrimary} onClick={() => onSave(trip, { ...doc, status: 'checked', checked_by: CURRENT_USER, updated_at: now }, tr('{label}を確認済みにしました', { label }))}>
          {tr('確認した')}
        </button>
      );
    if (doc.status === 'checked')
      return (
        <button className={btnPrimary} onClick={() => onSave(trip, { ...doc, status: 'sent', updated_at: now }, tr('{label}を送付済みにしました', { label }))}>
          {tr('送付した')}
        </button>
      );
    return null;
  })();

  return (
    <Modal
      wide
      title={`${label} ・ ${td(trip.title)}`}
      onClose={onClose}
      footer={
        <>
          {doc && kind === 'quote' && (
            <>
              <button className={`${btnGhost} flex items-center gap-1.5`} onClick={() => onOutput('print')}>
                <IconPrint size={16} />
                {tr('印刷')}
              </button>
              <button className={`${btnGhost} flex items-center gap-1.5`} onClick={() => onOutput('pdf')}>
                <IconPdf size={16} />
                PDF
              </button>
            </>
          )}
          <button className={btnGhost} onClick={onClose}>
            {tr('閉じる')}
          </button>
          {actions}
        </>
      }
    >
      {/* 進み具合 */}
      <ol className="mb-4 flex items-center gap-2 text-xs">
        {(['draft', 'checked', 'sent'] as const).map((s, i) => {
          const order = { none: 0, draft: 1, checked: 2, sent: 3 }[doc ? doc.status : 'none'];
          const done = order >= i + 1;
          const names = [tr('作成'), tr('確認（別の人）'), tr('送付')];
          return (
            <li key={s} className="flex items-center gap-2">
              {i > 0 && <span className={`h-px w-6 ${done ? 'bg-brand-2' : 'bg-line'}`} />}
              <span className={`flex items-center gap-1 rounded-md px-2.5 py-1 ${done ? 'bg-brand-100 font-bold text-brand' : 'bg-sand text-[#9AA69F]'}`}>
                {done && <IconCheck size={13} />}
                {names[i]}
              </span>
            </li>
          );
        })}
      </ol>
      {doc && (
        <p className="mb-3 text-xs text-[#6B7B74]">
          {tr('作成：{name}', { name: td(doc.created_by) })}
          {doc.checked_by && ` ・ ${tr('確認：{name}', { name: td(doc.checked_by) })}`} ・ {tr('更新 {date}', { date: md(doc.updated_at.slice(0, 10)) })}
        </p>
      )}
      {doc?.status === 'draft' && mine && (
        <p className="mb-3 flex items-center gap-1.5 rounded-md bg-gold-50 px-3 py-2 text-xs text-[#7A5D10]">
          <IconInfo size={14} />
          {tr('{name}さんが作った書類なので、確認は別の人が行います。', { name: td(CURRENT_USER) })}
        </p>
      )}

      <DocPaper trip={trip} kind={kind} vehicle={vehicle} items={items} />
    </Modal>
  );
}

/** 書類の見本（紙のような見た目） */
function DocPaper({ trip, kind, vehicle, items, printMode }: { trip: TripWithMeta; kind: DocKind; vehicle: Vehicle | null; items: ItineraryItem[]; printMode?: boolean }) {
  const m = trip.metadata;
  const pay = m.payment;
  const days = diffDays(trip.start_date, trip.end_date) + 1;
  const veh = vehicle ? tr('{type}バス {name}（{n}席）', { type: TYPE_LABEL[vehicle.vehicle_type], name: td(vehicle.name), n: vehicle.capacity }) : tr('未定');
  const quoted = pay?.quoted_amount ?? 0;
  const lines =
    kind === 'quote' || kind === 'invoice'
      ? [
          { name: tr('貸切バス（{veh}）{n}日間', { veh, n: days }), amount: Math.round((quoted * 0.55) / 1000) * 1000 },
          { name: tr('宿泊・食事（{n}泊）', { n: days - 1 }), amount: days > 1 ? Math.round((quoted * 0.35) / 1000) * 1000 : 0 },
          { name: tr('手配料・その他'), amount: 0 },
        ]
      : [];
  if (lines.length) lines[2].amount = quoted - lines[0].amount - lines[1].amount;
  const th = 'border border-[#D8D3C6] bg-[#F4F1EA] px-3 py-1.5 text-left font-medium';
  const tdCls = 'border border-[#D8D3C6] px-3 py-1.5';

  return (
    <div className={`relative bg-white text-[13px] leading-relaxed text-[#222] ${printMode ? 'p-12' : 'rounded-md border border-line p-6 shadow-inner md:p-8'}`} style={{ fontFamily: '"Noto Serif JP", "Yu Mincho", serif' }}>
      {(() => {
        const st = m.documents?.find((d) => d.kind === kind)?.status;
        const label = !st ? tr('未作成') : st === 'draft' ? tr('確認前') : null;
        return label ? (
          <span className="absolute right-4 top-4 rounded border border-terra px-2 py-0.5 text-[11px] font-bold text-terra" style={{ fontFamily: 'inherit' }}>
            {label}
          </span>
        ) : null;
      })()}
      <h3 className="mb-1 text-center text-2xl tracking-[0.3em]">{KIND_LABEL[kind]}</h3>
      <p className="mb-6 text-center text-xs text-[#777]">{tr('発行日 {date}', { date: longDate(todayISO()) })}</p>
      <div className="mb-5 flex flex-wrap justify-between gap-4">
        <div>
          <p className="border-b border-[#222] pb-1 text-lg">{tr('{name} 御中', { name: td(trip.customer_name) })}</p>
          <p className="mt-1 text-xs text-[#555]">{tr('件名：{title}', { title: td(trip.title) })}</p>
        </div>
        <div className="text-right text-xs text-[#555]">
          <p className="text-sm font-bold text-[#222]">Japan Service Company</p>
          <p>{tr('沖縄県那覇市（サンプル）')}</p>
          <p>{tr('担当：{name}', { name: td(m.documents?.find((d) => d.kind === kind)?.created_by ?? CURRENT_USER) })}</p>
        </div>
      </div>

      {(kind === 'quote' || kind === 'invoice') && (
        <>
          <p className="mb-3 text-base">
            {kind === 'quote' ? tr('お見積金額') : tr('ご請求金額')}{tr('（税込）')}
            <b className="ml-3 text-xl">{yen(kind === 'invoice' ? quoted - (pay?.paid_amount ?? 0) : quoted)}</b>
          </p>
          <table className="mb-4 w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>{tr('内容')}</th>
                <th className={`${th} w-36 text-right`}>{tr('金額')}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.name}>
                  <td className={tdCls}>{td(l.name)}</td>
                  <td className={`${tdCls} text-right`}>{yen(l.amount)}</td>
                </tr>
              ))}
              {kind === 'invoice' && pay && (
                <tr>
                  <td className={tdCls}>{tr('前受金（入金済み）')}</td>
                  <td className={`${tdCls} text-right`}>−{yen(pay.paid_amount)}</td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="text-xs text-[#555]">
            {tr('ご旅行日：{from}〜{to}', { from: longDate(trip.start_date), to: longDate(trip.end_date) })} ・ {tr('{n}名', { n: trip.pax })}
            {pay?.due_date && kind === 'invoice' && ` ・ ${tr('お支払い期限：{date}', { date: longDate(pay.due_date) })}`}
          </p>
        </>
      )}

      {kind === 'contract' && (
        <table className="w-full border-collapse">
          <tbody>
            {[
              ['申込者', td(trip.customer_name)],
              ['運送期間', `${longDate(trip.start_date)}〜${longDate(trip.end_date)}（${tr('{n}日間', { n: days })}）`],
              ['車種・台数', `${veh} ${tr('{n}台', { n: 1 })}`],
              ['旅客の人数', tr('{n}名', { n: trip.pax })],
              ['配車の場所・時刻', m.dispatch ? `${td(m.dispatch.meeting_point)} ${m.dispatch.meeting_at.slice(11, 16)}` : tr('未定')],
              ['主な経路', td(trip.area)],
              ['運賃・料金', yen(Math.round((quoted * 0.55) / 1000) * 1000)],
            ].map(([k, v]) => (
              <tr key={k}>
                <th className={`${th} w-40`}>{tr(k)}</th>
                <td className={tdCls}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {kind === 'instruction' && (
        <>
          <table className="mb-4 w-full border-collapse">
            <tbody>
              {[
                ['車両', veh],
                ['運転手', m.dispatch?.drivers.map(td).join(', ') || tr('未定')],
                ['ガイド', m.dispatch?.guide ? td(m.dispatch.guide) : tr('なし')],
                ['出庫・集合', m.dispatch ? `${longDate(trip.start_date)} ${m.dispatch.meeting_at.slice(11, 16)} ${td(m.dispatch.meeting_point)}` : tr('未定')],
              ].map(([k, v]) => (
                <tr key={k}>
                  <th className={`${th} w-32`}>{tr(k)}</th>
                  <td className={tdCls}>{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {items.length > 0 ? (
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={`${th} w-24`}>{tr('日')}</th>
                  <th className={`${th} w-16`}>{tr('時刻')}</th>
                  <th className={th}>{tr('行き先・予定')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className={tdCls}>{md(addDays(trip.start_date, i.day_index))}</td>
                    <td className={tdCls}>{i.time}</td>
                    <td className={tdCls}>{td(i.title)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="text-xs text-[#777]">{tr('行程の明細は、旅程を登録すると自動で入ります。')}</p>
          )}
        </>
      )}

      {kind === 'hotel' && (
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={th}>{tr('宿泊日')}</th>
              <th className={th}>{tr('ホテル')}</th>
              <th className={th}>{tr('部屋')}</th>
              <th className={th}>{tr('食事')}</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: days - 1 }, (_, k) => {
              const a = m.accommodations?.find((x) => x.night === k + 1);
              return (
                <tr key={k}>
                  <td className={tdCls}>{md(addDays(trip.start_date, k))}</td>
                  <td className={tdCls}>{a ? td(a.hotel_name) : tr('（未手配）')}</td>
                  <td className={tdCls}>{a ? td(a.rooms) : '—'}</td>
                  <td className={tdCls}>{a ? td(a.meals) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** 共有ボタンのメニュー（印刷・PDF） */
function ShareMenu({ x, y, draft, onClose, onPick }: { x: number; y: number; draft: boolean; onClose: () => void; onPick: (m: 'print' | 'pdf') => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const id = setTimeout(() => document.addEventListener('pointerdown', h), 0);
    document.addEventListener('keydown', k);
    return () => {
      clearTimeout(id);
      document.removeEventListener('pointerdown', h);
      document.removeEventListener('keydown', k);
    };
  }, [onClose]);
  const W = 220;
  return (
    <div
      ref={ref}
      className="animate-fade-in fixed z-50 overflow-hidden rounded-lg border border-line bg-white py-1 shadow-xl"
      style={{ left: Math.max(8, Math.min(x - W, window.innerWidth - W - 8)), top: Math.min(y + 6, window.innerHeight - 160), width: W }}
    >
      <div className="px-3 pb-1 pt-1.5 text-[11px] font-bold text-[#8A9790]">{tr('見積書を出力')}</div>
      <button className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-sand" onClick={() => onPick('print')}>
        <IconPrint size={18} className="text-brand-2" />
        {tr('印刷する')}
      </button>
      <button className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-sand" onClick={() => onPick('pdf')}>
        <IconPdf size={18} className="text-[#C0392B]" />
        {tr('PDF で保存')}
      </button>
      {draft && <p className="mx-3 mb-1.5 mt-1 rounded bg-[#FCE6DC] px-2 py-1 text-[11px] text-[#B4532A]">{tr('まだ確認前です。「確認前」の印が入ります')}</p>}
    </div>
  );
}
