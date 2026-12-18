// API クライアント
// VITE_API_BASE が設定されていれば Workers の API を呼ぶ。
// 未設定のときはブラウザ内のサンプルデータで動く「デモモード」になる（費用ゼロで動かすため）。
import type {
  CreateTripRequest,
  ItineraryItem,
  ItineraryItemInput,
  MoveTripRequest,
  TripDetail,
  TripMetadata,
  TripSummary,
  TripWithMeta,
  UpdateItemRequest,
  UpdateMetadataRequest,
  Vehicle,
} from '../../../shared/types';
import sample from '../../../shared/sample-data.json';

// "/" のときは同じドメインの /api を呼ぶ（Pages Functions が Workers へ中継する。Safari でもログインの Cookie が使える）
const RAW_API_BASE: string = (import.meta.env.VITE_API_BASE as string | undefined) ?? '';
export const DEMO_MODE = RAW_API_BASE === '';
export const API_BASE: string = RAW_API_BASE === '/' ? '' : RAW_API_BASE.replace(/\/$/, '');

import { getLang, tr } from './i18n';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    // サーバーからのメッセージも含めて、ここで画面の言語に訳す
    super(tr(message));
    this.status = status;
  }
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include', // ログインの Cookie を送る
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({ error: undefined }))) as { error?: string };
    throw new ApiError(body.error ?? tr('エラー（{status}）', { status: res.status }), res.status);
  }
  return (await res.json()) as T;
}

/* ---------- デモモード用のデータ置き場 ---------- */

interface SampleTrip extends TripSummary {
  metadata_json: string;
}
interface SampleData {
  vehicles: Vehicle[];
  trips: SampleTrip[];
  items: (ItineraryItem & { trip_id: string })[];
}

const STORE_KEY = 'tabi-musubi-demo-v4';

function loadStore(): SampleData {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as SampleData;
  } catch {
    // ブラウザの保存領域が使えない環境ではサンプルから始める
  }
  return structuredClone(sample as unknown as SampleData);
}

const store: SampleData = loadStore();

function saveStore() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // 保存できなくても画面は動かす
  }
}

export function resetDemo() {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    // 何もしない
  }
  location.reload();
}

const wait = (ms = 120) => new Promise((r) => setTimeout(r, ms));

function conflict(vehicleId: string, start: string, end: string, excludeId: string | null): boolean {
  return store.trips.some(
    (t) => t.vehicle_id === vehicleId && t.id !== excludeId && t.end_date >= start && t.start_date <= end,
  );
}

const summaryOf = (t: SampleTrip): TripSummary => {
  const { metadata_json: _m, ...rest } = t;
  return rest;
};

/** ログインしている人の姓（書類の作成者・確認者に使う）。ログインのたびに setCurrentUser で入れ替える */
export let CURRENT_USER = '';
export function setCurrentUser(name: string) {
  CURRENT_USER = name;
}

/* ---------- 公開する関数 ---------- */

export async function getVehicles(): Promise<Vehicle[]> {
  if (!DEMO_MODE) return (await http<{ vehicles: Vehicle[] }>('/api/vehicles')).vehicles;
  await wait(60);
  return [...store.vehicles].sort((a, b) => a.sort_order - b.sort_order);
}

export async function getTrips(from: string, to: string): Promise<TripSummary[]> {
  if (!DEMO_MODE) return (await http<{ trips: TripSummary[] }>(`/api/trips?from=${from}&to=${to}`)).trips;
  await wait(80);
  return store.trips.filter((t) => t.end_date >= from && t.start_date <= to).map(summaryOf);
}

/** 手配・書類・顧客の画面用：metadata 付きの一覧 */
export async function getTripsWithMeta(from: string, to: string): Promise<TripWithMeta[]> {
  if (!DEMO_MODE) return (await http<{ trips: TripWithMeta[] }>(`/api/trips?from=${from}&to=${to}&with=metadata`)).trips;
  await wait(80);
  return store.trips
    .filter((t) => t.end_date >= from && t.start_date <= to)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
    .map((t) => ({ ...summaryOf(t), metadata: JSON.parse(t.metadata_json) as TripMetadata }));
}

/** 手配・金額・書類を更新（渡した項目だけ置き換える） */
export async function updateMetadata(id: string, patch: UpdateMetadataRequest): Promise<void> {
  if (!DEMO_MODE) {
    await http(`/api/trips/${id}/metadata`, { method: 'PATCH', body: JSON.stringify(patch) });
    return;
  }
  await wait(80);
  for (const d of patch.documents ?? []) {
    if (d.status !== 'draft' && (!d.checked_by || d.checked_by === d.created_by)) {
      throw new ApiError('確認は作成者以外の人が行ってください', 400);
    }
  }
  const t = store.trips.find((x) => x.id === id);
  if (!t) throw new ApiError('案件が見つかりません', 404);
  t.metadata_json = JSON.stringify({ ...(JSON.parse(t.metadata_json) as TripMetadata), ...patch });
  saveStore();
}

export async function getTrip(id: string): Promise<TripDetail> {
  if (!DEMO_MODE) return http<TripDetail>(`/api/trips/${id}`);
  await wait(120);
  const t = store.trips.find((x) => x.id === id);
  if (!t) throw new ApiError('案件が見つかりません', 404);
  const metadata = JSON.parse(t.metadata_json) as TripMetadata;
  const items = store.items
    .filter((i) => i.trip_id === id)
    .sort((a, b) => a.day_index - b.day_index || a.sort_order - b.sort_order)
    .map(({ trip_id: _t, ...i }) => i);
  const vehicle = store.vehicles.find((v) => v.id === t.vehicle_id) ?? null;
  return { ...summaryOf(t), metadata, items, vehicle };
}

export async function createTrip(req: CreateTripRequest): Promise<TripSummary> {
  if (!DEMO_MODE) return http<TripSummary>('/api/trips', { method: 'POST', body: JSON.stringify(req) });
  await wait();
  if (req.end_date < req.start_date) throw new ApiError('終了日は開始日以降にしてください', 400);
  if (req.vehicle_id && conflict(req.vehicle_id, req.start_date, req.end_date, null)) {
    throw new ApiError('その車両は期間内に別の案件が入っています', 409);
  }
  const t: SampleTrip = { id: crypto.randomUUID(), ...req, metadata_json: '{}' };
  store.trips.push(t);
  saveStore();
  return summaryOf(t);
}

export async function moveTrip(id: string, req: MoveTripRequest): Promise<void> {
  if (!DEMO_MODE) {
    await http(`/api/trips/${id}`, { method: 'PATCH', body: JSON.stringify(req) });
    return;
  }
  await wait(80);
  if (req.vehicle_id && conflict(req.vehicle_id, req.start_date, req.end_date, id)) {
    throw new ApiError('その車両は期間内に別の案件が入っています', 409);
  }
  const t = store.trips.find((x) => x.id === id);
  if (!t) throw new ApiError('案件が見つかりません', 404);
  t.start_date = req.start_date;
  t.end_date = req.end_date;
  t.vehicle_id = req.vehicle_id;
  saveStore();
}

export async function reorderItem(id: string, day_index: number, sort_order: number): Promise<void> {
  if (!DEMO_MODE) {
    await http(`/api/itinerary-items/${id}`, { method: 'PATCH', body: JSON.stringify({ day_index, sort_order }) });
    return;
  }
  await wait(60);
  const it = store.items.find((x) => x.id === id);
  if (!it) throw new ApiError('予定が見つかりません', 404);
  it.day_index = day_index;
  it.sort_order = sort_order;
  saveStore();
}

/** 予定を追加（その日の最後に入る） */
export async function createItem(tripId: string, req: ItineraryItemInput): Promise<ItineraryItem> {
  if (!DEMO_MODE) return http<ItineraryItem>(`/api/trips/${tripId}/items`, { method: 'POST', body: JSON.stringify(req) });
  await wait(60);
  const t = store.trips.find((x) => x.id === tripId);
  const nights = t ? Math.round((Date.parse(t.end_date) - Date.parse(t.start_date)) / 86_400_000) : -1;
  if (!t || req.day_index > nights) throw new ApiError('案件が見つからないか、旅行期間の外の日です', 404);
  const last = Math.max(0, ...store.items.filter((i) => i.trip_id === tripId && i.day_index === req.day_index).map((i) => i.sort_order));
  const item: ItineraryItem = { id: crypto.randomUUID(), ...req, sort_order: last + 100, lat: null, lng: null };
  store.items.push({ ...item, trip_id: tripId });
  saveStore();
  return item;
}

/** 予定を変更（日を移したときは sort_order も渡す） */
export async function updateItem(id: string, req: UpdateItemRequest): Promise<ItineraryItem> {
  if (!DEMO_MODE) return http<ItineraryItem>(`/api/itinerary-items/${id}`, { method: 'PUT', body: JSON.stringify(req) });
  await wait(60);
  const it = store.items.find((x) => x.id === id);
  if (!it) throw new ApiError('予定が見つかりません', 404);
  Object.assign(it, { ...req, sort_order: req.sort_order ?? it.sort_order });
  saveStore();
  const { trip_id: _t, ...rest } = it;
  return rest;
}

/** 予定を削除 */
export async function deleteItem(id: string): Promise<void> {
  if (!DEMO_MODE) {
    await http(`/api/itinerary-items/${id}`, { method: 'DELETE' });
    return;
  }
  await wait(60);
  const i = store.items.findIndex((x) => x.id === id);
  if (i < 0) throw new ApiError('予定が見つかりません', 404);
  store.items.splice(i, 1);
  saveStore();
}

/** AI 相談。デモモード（または API 未接続）では見本の回答を少しずつ流す */
export async function askAi(
  tripId: string | null,
  message: string,
  onDelta: (text: string) => void,
): Promise<{ demo: boolean }> {
  if (!DEMO_MODE) {
    const res = await fetch(`${API_BASE}/api/ai/chat`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trip_id: tripId, message, lang: getLang() }),
    });
    // サーバーの AI キーが未設定（デモ回答）のときは、画面の言語の見本回答を出す
    if (res.ok && res.headers.get('X-AI-Demo') === '1') {
      void res.body?.cancel();
      const answer = `${tr('【デモ回答】DeepSeek の API キーが未設定のため、見本の回答を表示しています。')}\n\n${demoAnswer(message)}`;
      for (let i = 0; i < answer.length; i += 3) {
        await wait(18);
        onDelta(answer.slice(i, i + 3));
      }
      return { demo: true };
    }
    if (res.ok && res.body) {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split('\n\n');
        buf = parts.pop() ?? '';
        for (const p of parts) {
          const data = p.replace(/^data:\s*/, '');
          if (data === '[DONE]') continue;
          try {
            onDelta((JSON.parse(data) as { delta: string }).delta);
          } catch {
            // 形が違う行は飛ばす
          }
        }
      }
      return { demo: false };
    }
  }
  const answer = demoAnswer(message);
  for (let i = 0; i < answer.length; i += 3) {
    await wait(18);
    onDelta(answer.slice(i, i + 3));
  }
  return { demo: true };
}

function demoAnswer(message: string): string {
  if (/雨|天気|rain|weather|天气|下雨/i.test(message)) {
    return tr('雨の日でも楽しめる、屋内中心の行き先を3つ挙げます。\n\n① 琉球村：古い沖縄の町並みで、伝統芸能や体験ができる\n② 名護パイナップルパーク：見学と試食、買い物がまとめてできる\n③ 美ら海水族館の滞在を延ばす：館内の展示やショーをゆっくり見られる\n\n中国語の案内やパンフレットがあるかは、事前に施設へ確認してください。');
  }
  if (/食|ランチ|昼|夕|lunch|dinner|meal|food|午餐|晚餐|餐/i.test(message)) {
    return tr('団体（30〜40名）で入りやすい食事の候補です。\n\n① 大型バスが停められる郷土料理店（沖縄そば・ラフテー）\n② ホテルの宴会場での中華対応メニュー\n③ 道の駅のフードコート（短時間で済ませたい日向け）\n\n人数・予算・アレルギーを伝えて、事前に予約してください。');
  }
  return tr('この案件の旅程をもとに、次の点を確認するとよさそうです。\n\n・移動が長い日（Day2）は、途中でトイレ休憩を1回入れる\n・中国語ガイドの集合時刻と、空港での待ち合わせ場所を共有する\n・免税店の滞在時間は、買い物の量に合わせて少し余裕を持たせる\n\n※ これはデモの回答です。本番では AI が案件の内容を読んで答えます。');
}
