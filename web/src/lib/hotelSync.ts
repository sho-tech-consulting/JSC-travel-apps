// 宿泊（accommodations）とホテルへの連絡（hotel_orders）をつなぐ処理
// - 宿泊にホテルを入れたら、そのホテルへの連絡が「未連絡」で自動で1件できる
// - ホテルへの連絡を「確定済み」にしたら、そのホテルの宿泊が「予約済み」になる（確定を外したら「予約中」に戻る）
import type { AccommodationArrangement, TripMetadata, UpdateMetadataRequest, VendorOrder } from '../../../shared/types';

export const HOTELS = [
  { name: 'ホテル那覇シティ', area: '那覇市' },
  { name: '那覇ポートホテル', area: '那覇市' },
  { name: 'リゾートホテル海風', area: '恩納村' },
  { name: '美ら海ビューホテル', area: '本部町' },
  { name: '名護ベイリゾート', area: '名護市' },
  { name: '北谷サンセットホテル', area: '北谷町' },
];

export const MEALS = ['2食付（朝・夕）', '朝食付', '素泊まり'] as const;

/** 人数から部屋数の目安（ツイン中心、奇数ならシングル1室） */
export function roomsFor(pax: number): string {
  const tw = Math.floor(pax / 2);
  return pax % 2 === 0 ? `ツイン ${tw}室` : `ツイン ${tw}室・シングル 1室`;
}

const nightsText = (list: AccommodationArrangement[], hotel: string) =>
  list
    .filter((a) => a.hotel_name === hotel && a.status !== 'cancelled')
    .map((a) => `${a.night}泊目`)
    .join('・');

/** 1泊分を差し替えた宿泊一覧と、それに合わせたホテルへの連絡一覧を作る */
export function saveNightPatch(meta: TripMetadata, next: AccommodationArrangement): UpdateMetadataRequest {
  const accommodations = [...(meta.accommodations ?? []).filter((a) => a.night !== next.night), next].sort((a, b) => a.night - b.night);
  const orders = [...(meta.hotel_orders ?? [])];
  let ordersChanged = false;
  const hotels = [...new Set(accommodations.filter((a) => a.status !== 'cancelled').map((a) => a.hotel_name))];
  for (const h of hotels) {
    const i = orders.findIndex((o) => o.company === h);
    if (i < 0) {
      // まだ連絡の行がないホテル → 未連絡で追加
      orders.push({ id: crypto.randomUUID(), company: h, status: 'not_contacted', note: nightsText(accommodations, h), updated_at: new Date().toISOString() });
      ordersChanged = true;
    } else if (orders[i].status === 'confirmed' && next.hotel_name === h && next.status === 'pending') {
      // もう確定済みのホテルに泊を足したときは、その泊も予約済みにそろえる
      accommodations[accommodations.findIndex((a) => a.night === next.night)] = { ...next, status: 'arranged' };
    }
  }
  return ordersChanged ? { accommodations, hotel_orders: orders } : { accommodations };
}

/** ホテルへの連絡を保存するとき、状態に合わせて宿泊の状態もそろえる（変わらなければ null） */
export function accommodationsFromOrders(acc: AccommodationArrangement[], orders: VendorOrder[]): AccommodationArrangement[] | null {
  let changed = false;
  const next = acc.map((a) => {
    const o = orders.find((x) => x.company === a.hotel_name);
    if (!o || a.status === 'cancelled') return a;
    if (o.status === 'confirmed' && a.status !== 'arranged') {
      changed = true;
      return { ...a, status: 'arranged' as const };
    }
    if (o.status !== 'confirmed' && a.status === 'arranged') {
      changed = true;
      return { ...a, status: 'pending' as const };
    }
    return a;
  });
  return changed ? next : null;
}
