-- 0001_init.sql
-- 旅結び（旅程管理システム）の初期スキーマ
-- テーブルは最小限（users / trips / itinerary_items / ai_generations / vehicles）。
-- 細かい情報は各テーブルの metadata_json に JSON 文字列で持つ。

CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,                    -- crypto.randomUUID()
  name       TEXT NOT NULL,
  role       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS vehicles (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,                    -- 例: '1号車'
  vehicle_type  TEXT NOT NULL CHECK (vehicle_type IN ('large', 'medium', 'micro')),
  capacity      INTEGER NOT NULL,
  plate_number  TEXT,
  sort_order    INTEGER NOT NULL DEFAULT 100,
  is_active     INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- カレンダーの行一覧（稼働中の車両をタイプ→並び順で取得）
CREATE INDEX IF NOT EXISTS idx_vehicles_active_type_sort
  ON vehicles (is_active, vehicle_type, sort_order);

CREATE TABLE IF NOT EXISTS trips (
  id            TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('confirmed', 'tentative', 'quoting')),
  vehicle_id    TEXT REFERENCES vehicles(id),     -- 1案件＝1車両。未割当は NULL
  start_date    TEXT NOT NULL,                    -- 'YYYY-MM-DD'
  end_date      TEXT NOT NULL,                    -- 'YYYY-MM-DD'
  pax           INTEGER NOT NULL,
  language      TEXT,
  area          TEXT NOT NULL DEFAULT '',
  metadata_json TEXT NOT NULL DEFAULT '{}',       -- 宿泊・配車・入金・ルート
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (end_date >= start_date)
);

-- カレンダー表示: WHERE end_date >= :from AND start_date <= :to ORDER BY start_date
CREATE INDEX IF NOT EXISTS idx_trips_period
  ON trips (end_date, start_date);

-- 空き確認: WHERE vehicle_id = ? AND end_date >= ? AND start_date <= ?
CREATE INDEX IF NOT EXISTS idx_trips_vehicle_period
  ON trips (vehicle_id, end_date, start_date);

CREATE TABLE IF NOT EXISTS itinerary_items (
  id            TEXT PRIMARY KEY,
  trip_id       TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_index     INTEGER NOT NULL,                 -- 0 = Day1
  sort_order    INTEGER NOT NULL,                 -- 100, 200, 300 ... 入れ替えは1行の UPDATE だけ
  time          TEXT NOT NULL,                    -- 'HH:MM'
  title         TEXT NOT NULL,
  note          TEXT,
  pin_label     TEXT,
  lat           REAL,
  lng           REAL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 案件の旅程を日ごと・並び順で取得: WHERE trip_id = ? ORDER BY day_index, sort_order
CREATE INDEX IF NOT EXISTS idx_items_trip_day_sort
  ON itinerary_items (trip_id, day_index, sort_order);

CREATE TABLE IF NOT EXISTS ai_generations (
  id         TEXT PRIMARY KEY,
  trip_id    TEXT REFERENCES trips(id) ON DELETE SET NULL,
  prompt     TEXT NOT NULL,
  response   TEXT NOT NULL,
  model      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 案件ごとの相談履歴: WHERE trip_id = ? ORDER BY created_at DESC
CREATE INDEX IF NOT EXISTS idx_ai_trip_created
  ON ai_generations (trip_id, created_at);
