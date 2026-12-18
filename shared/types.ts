// フロント（web）と API（api）で共有する型定義
// D1 のレコード型と、API のリクエスト／レスポンス型をここにまとめる

export type VehicleType = 'large' | 'medium' | 'micro';
export type TripStatus = 'confirmed' | 'tentative' | 'quoting';

/** D1: vehicles テーブルの1行 */
export interface VehicleRecord {
  id: string;
  name: string; // 例: '1号車'
  vehicle_type: VehicleType;
  capacity: number;
  plate_number: string | null;
  sort_order: number;
  is_active: 0 | 1;
  metadata_json: string;
  created_at: string;
  updated_at: string;
}

/** D1: trips テーブルの1行 */
export interface TripRecord {
  id: string;
  title: string;
  customer_name: string;
  status: TripStatus;
  vehicle_id: string | null;
  start_date: string; // 'YYYY-MM-DD'
  end_date: string; // 'YYYY-MM-DD'
  pax: number;
  language: string | null; // 例: '中国語（簡体字）'
  area: string; // 例: '那覇・本部・恩納'
  metadata_json: string;
  created_at: string;
  updated_at: string;
}

/** D1: itinerary_items テーブルの1行 */
export interface ItineraryItemRecord {
  id: string;
  trip_id: string;
  day_index: number; // 0 = Day1
  sort_order: number; // 100, 200, 300 ...
  time: string; // 'HH:MM'
  title: string;
  note: string | null;
  pin_label: string | null; // '1' '2' '空' '宿' など。null は地図に出さない
  lat: number | null;
  lng: number | null;
  metadata_json: string;
  created_at: string;
  updated_at: string;
}

/** D1: ai_generations テーブルの1行 */
export interface AiGenerationRecord {
  id: string;
  trip_id: string | null;
  prompt: string;
  response: string;
  model: string;
  created_at: string;
}

/** D1: users テーブルの1行 */
export interface UserRecord {
  id: string;
  name: string; // 表示名（姓 名）
  role: string;
  email: string;
  employee_code: string | null; // 社員ID（例：JSC-0001）
  last_name: string | null;
  first_name: string | null;
  last_name_kana: string | null;
  first_name_kana: string | null;
  password_hash: string | null; // 画面には絶対に返さない
  created_at: string;
}

/** 画面に返す社員の情報（パスワードは含めない） */
export type PublicUser = Omit<UserRecord, 'password_hash'>;

export interface RegisterRequest {
  last_name: string;
  first_name: string;
  last_name_kana: string;
  first_name_kana: string;
  email: string;
  password: string;
}

export interface LoginRequest {
  login: string; // 社員ID または メールアドレス
  password: string;
  remember: boolean;
}

/* ---------- trips.metadata_json の中身 ---------- */

export interface AccommodationArrangement {
  night: number; // 1泊目 = 1
  hotel_name: string;
  area: string;
  rooms: string;
  meals: string;
  status: 'pending' | 'arranged' | 'cancelled';
}

export interface DispatchArrangement {
  drivers: string[];
  guide: string | null;
  meeting_point: string;
  meeting_at: string; // ISO 8601
  status: 'pending' | 'confirmed';
}

export interface PaymentInfo {
  quoted_amount: number; // 税込・円
  paid_amount: number; // 税込・円
  due_date: string | null; // 'YYYY-MM-DD'
}

export interface DayRoute {
  day_index: number;
  encoded_polyline: string; // Google 形式のエンコード済みポリライン
  distance_m: number;
  duration_s: number;
}

/** 書類の種類：見積書・運送引受書・運行指示書・宿泊確認書・請求書 */
export type DocKind = 'quote' | 'contract' | 'instruction' | 'hotel' | 'invoice';
/** 作成済み → 確認済み（作成者以外の1名） → 送付済み */
export type DocStatus = 'draft' | 'checked' | 'sent';

export interface TripDocument {
  kind: DocKind;
  status: DocStatus;
  created_by: string;
  checked_by: string | null;
  updated_at: string; // ISO 8601
}

/** バス会社・ホテルへの連絡状況 */
export type ContactStatus = 'not_contacted' | 'waiting' | 'confirmed';

/** バス会社・ホテルへの手配（連絡）1件 */
export interface VendorOrder {
  id: string;
  company: string; // バス会社名 または ホテル名
  status: ContactStatus;
  note: string; // 備考（連絡先など）
  updated_at: string; // ISO 8601
}

export interface TripMetadata {
  accommodations?: AccommodationArrangement[];
  dispatch?: DispatchArrangement;
  payment?: PaymentInfo;
  routes?: DayRoute[];
  documents?: TripDocument[];
  bus_orders?: VendorOrder[]; // バス会社への配車手配
  hotel_orders?: VendorOrder[]; // ホテルへの宿泊手配
}

/* ---------- API のレスポンス ---------- */

/** 一覧用：metadata_json を除いた軽い形 */
export type TripSummary = Omit<TripRecord, 'metadata_json' | 'created_at' | 'updated_at'>;

export interface Vehicle {
  id: string;
  name: string;
  vehicle_type: VehicleType;
  capacity: number;
  sort_order: number;
}

export interface ItineraryItem {
  id: string;
  day_index: number;
  sort_order: number;
  time: string;
  title: string;
  note: string | null;
  pin_label: string | null;
  lat: number | null;
  lng: number | null;
}

export interface TripDetail extends TripSummary {
  metadata: TripMetadata;
  items: ItineraryItem[];
  vehicle: Vehicle | null;
}

/** 手配・書類・顧客の画面用：一覧に metadata を付けた形 */
export interface TripWithMeta extends TripSummary {
  metadata: TripMetadata;
}

export interface TripsResponse {
  trips: TripSummary[];
}

export interface VehiclesResponse {
  vehicles: Vehicle[];
}

/* ---------- API のリクエスト ---------- */

export interface CreateTripRequest {
  title: string;
  customer_name: string;
  status: TripStatus;
  vehicle_id: string | null;
  start_date: string;
  end_date: string;
  pax: number;
  language: string | null;
  area: string;
}

export interface MoveTripRequest {
  start_date: string;
  end_date: string;
  vehicle_id: string | null;
}

/** 旅程の予定を追加・変更するときの中身 */
export interface ItineraryItemInput {
  day_index: number; // 0 = Day1
  time: string; // 'HH:MM'
  title: string;
  note: string | null;
  pin_label: string | null; // '1' '2' など地図の番号、'空'（空港）、'宿'（宿泊）。null は地図に出さない
}

/** 予定の変更。日を移したときは sort_order（移した先の最後＋100）も送る */
export interface UpdateItemRequest extends ItineraryItemInput {
  sort_order?: number;
}

export interface ReorderItemRequest {
  day_index: number;
  sort_order: number;
}

/** metadata のうち、渡した項目だけを置き換える（routes は対象外） */
export type UpdateMetadataRequest = Partial<
  Pick<TripMetadata, 'accommodations' | 'dispatch' | 'payment' | 'documents' | 'bus_orders' | 'hotel_orders'>
>;

export interface AiChatRequest {
  trip_id: string | null;
  message: string;
  lang?: 'ja' | 'en' | 'zh'; // 答える言語（画面の言語に合わせる）
}

export interface ApiError {
  error: string;
}
