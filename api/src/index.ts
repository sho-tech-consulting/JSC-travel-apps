// 旅結び API（Cloudflare Workers + Hono + D1）
// - Node.js 固有モジュールは使わず、Web 標準 API（fetch / crypto.randomUUID / Web Streams）だけを使う
// - DeepSeek の API キーは Workers の環境変数 env.DEEPSEEK_API_KEY からのみ読む
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { auth, requireAuth, type AuthBindings, type AuthVariables } from './auth';
import type {
  ItineraryItem,
  ItineraryItemRecord,
  TripDetail,
  TripMetadata,
  TripRecord,
  TripSummary,
  TripWithMeta,
  Vehicle,
  VehicleRecord,
} from '../../shared/types';

type Bindings = AuthBindings & {
  DEEPSEEK_API_KEY?: string; // 未設定ならデモ回答
  ALLOWED_ORIGIN: string; // 例: https://tabi-musubi.pages.dev（カンマ区切りで複数可）。ログインの Cookie を使うので必ず設定する
};

const app = new Hono<{ Bindings: Bindings; Variables: AuthVariables }>();

app.use('/api/*', async (c, next) => {
  const allowed = (c.env.ALLOWED_ORIGIN ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const handler = cors({
    // ログインの Cookie を送るので、決めた画面のドメインからだけ受け付ける
    origin: (origin) => (allowed.includes(origin) ? origin : ''),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type'],
    exposeHeaders: ['X-AI-Demo'],
    credentials: true,
  });
  return handler(c, next);
});

/* ---------- 社員登録・ログイン ---------- */

app.route('/api/auth', auth);

// ここから下の API はログインが必要（/api/health と /api/auth は除く）
app.use('/api/*', async (c, next) => {
  const p = c.req.path;
  if (c.req.method === 'OPTIONS' || p === '/api/health' || p.startsWith('/api/auth/')) return next();
  return requireAuth(c as unknown as Parameters<typeof requireAuth>[0], next);
});

/* ---------- 入力チェック（Zod） ---------- */

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const statusEnum = z.enum(['confirmed', 'tentative', 'quoting']);

const createTripSchema = z
  .object({
    title: z.string().min(1).max(120),
    customer_name: z.string().min(1).max(120),
    status: statusEnum,
    vehicle_id: z.string().min(1).nullable(),
    start_date: dateStr,
    end_date: dateStr,
    pax: z.number().int().min(1).max(500),
    language: z.string().max(40).nullable(),
    area: z.string().max(120),
  })
  .refine((v) => v.end_date >= v.start_date, { message: '終了日は開始日以降にしてください' });

const moveTripSchema = z
  .object({ start_date: dateStr, end_date: dateStr, vehicle_id: z.string().min(1).nullable() })
  .refine((v) => v.end_date >= v.start_date, { message: '終了日は開始日以降にしてください' });

const itemInputSchema = z.object({
  day_index: z.number().int().min(0).max(30),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, '時刻は HH:MM で入力してください'),
  title: z.string().trim().min(1, '予定の名前を入れてください').max(100),
  note: z.string().trim().max(200).nullable(),
  pin_label: z.string().trim().max(4).nullable(),
});
const updateItemSchema = itemInputSchema.extend({ sort_order: z.number().int().optional() });
const reorderSchema = z.object({ day_index: z.number().int().min(0).max(30), sort_order: z.number().int() });

const accommodationSchema = z.object({
  night: z.number().int().min(1).max(60),
  hotel_name: z.string().min(1).max(120),
  area: z.string().max(60),
  rooms: z.string().max(120),
  meals: z.string().max(60),
  status: z.enum(['pending', 'arranged', 'cancelled']),
});
const dispatchSchema = z.object({
  drivers: z.array(z.string().min(1).max(40)).max(6),
  guide: z.string().max(60).nullable(),
  meeting_point: z.string().max(120),
  meeting_at: z.string().max(40),
  status: z.enum(['pending', 'confirmed']),
});
const paymentSchema = z.object({
  quoted_amount: z.number().int().min(0),
  paid_amount: z.number().int().min(0),
  due_date: dateStr.nullable(),
});
const documentSchema = z
  .object({
    kind: z.enum(['quote', 'contract', 'instruction', 'hotel', 'invoice']),
    status: z.enum(['draft', 'checked', 'sent']),
    created_by: z.string().min(1).max(40),
    checked_by: z.string().max(40).nullable(),
    updated_at: z.string().max(40),
  })
  // 社内ルール：お客様に出す書類は、作った人以外の1名が確認してから送る
  .refine((d) => d.status === 'draft' || (d.checked_by !== null && d.checked_by !== d.created_by), {
    message: '確認は作成者以外の人が行ってください',
  });
const vendorOrderSchema = z.object({
  id: z.string().min(1).max(64),
  company: z.string().min(1).max(120),
  status: z.enum(['not_contacted', 'waiting', 'confirmed']),
  note: z.string().max(1000),
  updated_at: z.string().max(40),
});
const updateMetadataSchema = z
  .object({
    accommodations: z.array(accommodationSchema).max(60),
    dispatch: dispatchSchema,
    payment: paymentSchema,
    documents: z.array(documentSchema).max(20),
    bus_orders: z.array(vendorOrderSchema).max(50),
    hotel_orders: z.array(vendorOrderSchema).max(50),
  })
  .partial()
  .strict();

const aiChatSchema = z.object({ trip_id: z.string().nullable(), message: z.string().min(1).max(2000), lang: z.enum(['ja', 'en', 'zh']).default('ja') });

/* ---------- 変換 ---------- */

const toVehicle = (r: VehicleRecord): Vehicle => ({
  id: r.id,
  name: r.name,
  vehicle_type: r.vehicle_type,
  capacity: r.capacity,
  sort_order: r.sort_order,
});

const toItem = (r: ItineraryItemRecord): ItineraryItem => ({
  id: r.id,
  day_index: r.day_index,
  sort_order: r.sort_order,
  time: r.time,
  title: r.title,
  note: r.note,
  pin_label: r.pin_label,
  lat: r.lat,
  lng: r.lng,
});

const parseMeta = (json: string): TripMetadata => {
  try {
    return JSON.parse(json) as TripMetadata;
  } catch {
    return {};
  }
};

const SUMMARY_COLUMNS =
  'id, title, customer_name, status, vehicle_id, start_date, end_date, pax, language, area';

/** 同じ車両で期間が重なる案件があるか（idx_trips_vehicle_period を使う） */
async function hasConflict(db: D1Database, vehicleId: string, start: string, end: string, excludeId: string | null) {
  const row = await db
    .prepare(
      'SELECT id FROM trips WHERE vehicle_id = ?1 AND end_date >= ?2 AND start_date <= ?3 AND id != ?4 LIMIT 1',
    )
    .bind(vehicleId, start, end, excludeId ?? '')
    .first<{ id: string }>();
  return row !== null;
}

/* ---------- ルート ---------- */

app.get('/api/health', (c) => c.json({ ok: true }));

app.get('/api/vehicles', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM vehicles WHERE is_active = 1 ORDER BY vehicle_type, sort_order',
  ).all<VehicleRecord>();
  return c.json({ vehicles: results.map(toVehicle) });
});

app.get('/api/trips', async (c) => {
  const from = c.req.query('from');
  const to = c.req.query('to');
  if (!from || !to || !dateStr.safeParse(from).success || !dateStr.safeParse(to).success) {
    return c.json({ error: 'from と to を YYYY-MM-DD で指定してください' }, 400);
  }
  // with=metadata のときは手配・書類の情報も返す（手配・書類・顧客の画面用）
  if (c.req.query('with') === 'metadata') {
    const { results } = await c.env.DB.prepare(
      `SELECT ${SUMMARY_COLUMNS}, metadata_json FROM trips WHERE end_date >= ?1 AND start_date <= ?2 ORDER BY start_date`,
    )
      .bind(from, to)
      .all<TripSummary & { metadata_json: string }>();
    const trips: TripWithMeta[] = results.map(({ metadata_json, ...t }) => ({ ...t, metadata: parseMeta(metadata_json) }));
    return c.json({ trips });
  }
  const { results } = await c.env.DB.prepare(
    `SELECT ${SUMMARY_COLUMNS} FROM trips WHERE end_date >= ?1 AND start_date <= ?2 ORDER BY start_date`,
  )
    .bind(from, to)
    .all<TripSummary>();
  return c.json({ trips: results });
});

app.get('/api/trips/:id', async (c) => {
  const id = c.req.param('id');
  const [tripRes, itemsRes] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT * FROM trips WHERE id = ?1').bind(id),
    c.env.DB.prepare('SELECT * FROM itinerary_items WHERE trip_id = ?1 ORDER BY day_index, sort_order').bind(id),
  ]);
  const trip = (tripRes.results as TripRecord[])[0];
  if (!trip) return c.json({ error: '案件が見つかりません' }, 404);
  let vehicle: Vehicle | null = null;
  if (trip.vehicle_id) {
    const v = await c.env.DB.prepare('SELECT * FROM vehicles WHERE id = ?1').bind(trip.vehicle_id).first<VehicleRecord>();
    vehicle = v ? toVehicle(v) : null;
  }
  const { metadata_json, created_at: _c, updated_at: _u, ...summary } = trip;
  const detail: TripDetail = {
    ...summary,
    metadata: parseMeta(metadata_json),
    items: (itemsRes.results as ItineraryItemRecord[]).map(toItem),
    vehicle,
  };
  return c.json(detail);
});

app.post('/api/trips', async (c) => {
  const parsed = createTripSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? '入力が正しくありません' }, 400);
  const v = parsed.data;
  if (v.vehicle_id && (await hasConflict(c.env.DB, v.vehicle_id, v.start_date, v.end_date, null))) {
    return c.json({ error: 'その車両は期間内に別の案件が入っています' }, 409);
  }
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    `INSERT INTO trips (id, title, customer_name, status, vehicle_id, start_date, end_date, pax, language, area, metadata_json)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, '{}')`,
  )
    .bind(id, v.title, v.customer_name, v.status, v.vehicle_id, v.start_date, v.end_date, v.pax, v.language, v.area)
    .run();
  const summary: TripSummary = { id, ...v };
  return c.json(summary, 201);
});

/** カレンダーでのドラッグ移動：対象の1行だけを UPDATE する */
app.patch('/api/trips/:id', async (c) => {
  const id = c.req.param('id');
  const parsed = moveTripSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? '入力が正しくありません' }, 400);
  const v = parsed.data;
  if (v.vehicle_id && (await hasConflict(c.env.DB, v.vehicle_id, v.start_date, v.end_date, id))) {
    return c.json({ error: 'その車両は期間内に別の案件が入っています' }, 409);
  }
  const res = await c.env.DB.prepare(
    `UPDATE trips SET start_date = ?1, end_date = ?2, vehicle_id = ?3,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?4`,
  )
    .bind(v.start_date, v.end_date, v.vehicle_id, id)
    .run();
  if (res.meta.changes === 0) return c.json({ error: '案件が見つかりません' }, 404);
  return c.json({ ok: true });
});

/** 手配・金額・書類の更新：渡した項目だけを json_set で置き換える（読み直しなしの1行 UPDATE）
 *  ※ json_patch は null の項目を消してしまうため使わない */
app.patch('/api/trips/:id/metadata', async (c) => {
  const id = c.req.param('id');
  const parsed = updateMetadataSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? '入力が正しくありません' }, 400);
  const entries = Object.entries(parsed.data).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return c.json({ error: '更新する項目がありません' }, 400);
  // キーはスキーマで決まったものだけなので、SQL に直接書いても安全
  const setters = entries.map(([k], i) => `'$.${k}', json(?${i + 1})`).join(', ');
  const res = await c.env.DB.prepare(
    `UPDATE trips SET metadata_json = json_set(metadata_json, ${setters}),
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?${entries.length + 1}`,
  )
    .bind(...entries.map(([, v]) => JSON.stringify(v)), id)
    .run();
  if (res.meta.changes === 0) return c.json({ error: '案件が見つかりません' }, 404);
  return c.json({ ok: true });
});

/** 予定の追加：その日の最後（今の最大の sort_order＋100）に入れる。読み直しなしの1文で済ませる */
app.post('/api/trips/:id/items', async (c) => {
  const tripId = c.req.param('id');
  const parsed = itemInputSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? '入力が正しくありません' }, 400);
  const v = parsed.data;
  const id = crypto.randomUUID();
  // 案件がない、または日が旅行期間の外なら1行も入らない（julianday で泊数を出す）
  const row = await c.env.DB.prepare(
    `INSERT INTO itinerary_items (id, trip_id, day_index, sort_order, time, title, note, pin_label)
     SELECT ?1, t.id, ?2,
       COALESCE((SELECT MAX(sort_order) FROM itinerary_items WHERE trip_id = t.id AND day_index = ?2), 0) + 100,
       ?3, ?4, ?5, ?6
     FROM trips t
     WHERE t.id = ?7 AND ?2 <= CAST(julianday(t.end_date) - julianday(t.start_date) AS INTEGER)
     RETURNING *`,
  )
    .bind(id, v.day_index, v.time, v.title, v.note, v.pin_label, tripId)
    .first<ItineraryItemRecord>();
  if (!row) return c.json({ error: '案件が見つからないか、旅行期間の外の日です' }, 404);
  return c.json(toItem(row), 201);
});

/** 予定の変更（時刻・名前・メモ・地図の印・日）：対象1行だけを UPDATE する */
app.put('/api/itinerary-items/:id', async (c) => {
  const id = c.req.param('id');
  const parsed = updateItemSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? '入力が正しくありません' }, 400);
  const v = parsed.data;
  const row = await c.env.DB.prepare(
    `UPDATE itinerary_items SET day_index = ?1, time = ?2, title = ?3, note = ?4, pin_label = ?5,
       sort_order = COALESCE(?6, sort_order), updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
     WHERE id = ?7 RETURNING *`,
  )
    .bind(v.day_index, v.time, v.title, v.note, v.pin_label, v.sort_order ?? null, id)
    .first<ItineraryItemRecord>();
  if (!row) return c.json({ error: '予定が見つかりません' }, 404);
  return c.json(toItem(row));
});

/** 予定の削除 */
app.delete('/api/itinerary-items/:id', async (c) => {
  const res = await c.env.DB.prepare('DELETE FROM itinerary_items WHERE id = ?1').bind(c.req.param('id')).run();
  if (res.meta.changes === 0) return c.json({ error: '予定が見つかりません' }, 404);
  return c.json({ ok: true });
});

/** 旅程の並べ替え：前後の sort_order の間の値をフロントで計算し、対象1行だけを UPDATE する */
app.patch('/api/itinerary-items/:id', async (c) => {
  const id = c.req.param('id');
  const parsed = reorderSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: '入力が正しくありません' }, 400);
  const res = await c.env.DB.prepare(
    `UPDATE itinerary_items SET day_index = ?1, sort_order = ?2,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?3`,
  )
    .bind(parsed.data.day_index, parsed.data.sort_order, id)
    .run();
  if (res.meta.changes === 0) return c.json({ error: '予定が見つかりません' }, 404);
  return c.json({ ok: true });
});

/** AI 相談：DeepSeek の応答を SSE でそのまま流し、終わったら ai_generations に保存する */
app.post('/api/ai/chat', async (c) => {
  const parsed = aiChatSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: '入力が正しくありません' }, 400);
  const { trip_id, message } = parsed.data;

  let context = '';
  if (trip_id) {
    const trip = await c.env.DB.prepare(`SELECT ${SUMMARY_COLUMNS} FROM trips WHERE id = ?1`).bind(trip_id).first<TripSummary>();
    const { results } = await c.env.DB.prepare(
      'SELECT day_index, time, title FROM itinerary_items WHERE trip_id = ?1 ORDER BY day_index, sort_order',
    )
      .bind(trip_id)
      .all<{ day_index: number; time: string; title: string }>();
    if (trip) {
      const lines = results.map((r) => `Day${r.day_index + 1} ${r.time} ${r.title}`).join('\n');
      context = `案件: ${trip.title}（${trip.start_date}〜${trip.end_date}・${trip.pax}名・言語: ${trip.language ?? '不明'}・行き先: ${trip.area}）\n旅程:\n${lines}`;
    }
  }

  // DeepSeek は有料（残高から引かれる）なので、キー未設定のあいだはデモ回答を流す
  if (!c.env.DEEPSEEK_API_KEY) return demoStream(message);

  const model = 'deepseek-flash';
  const upstream = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        {
          role: 'system',
          content:
            'あなたは沖縄の団体旅行（主に中華圏からのインバウンド）を手配する旅行会社のアシスタントです。' +
            { ja: '日本語で', en: '英語（English）で', zh: '簡体字の中国語で' }[parsed.data.lang] +
            '、短く、箇条書きを使って答えてください。営業時間や料金など変わりやすい情報は「要確認」（英語なら "please verify"、中国語なら「需确认」）と添えてください。',
        },
        ...(context ? [{ role: 'system', content: context }] : []),
        { role: 'user', content: message },
      ],
    }),
  });

  if (!upstream.ok || !upstream.body) {
    return c.json({ error: `AI の呼び出しに失敗しました（${upstream.status}）` }, 502);
  }

  // DeepSeek の SSE を読み、本文だけを {"delta": "..."} の SSE にして返す
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let full = '';
  let buffer = '';
  const db = c.env.DB;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = upstream.body!.getReader();
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            const t = line.trim();
            if (!t.startsWith('data:')) continue;
            const data = t.slice(5).trim();
            if (data === '[DONE]') continue;
            try {
              const json = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
              const delta = json.choices?.[0]?.delta?.content ?? '';
              if (delta) {
                full += delta;
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta })}\n\n`));
              }
            } catch {
              // 途中で切れた行は次のチャンクで続きが来るので無視する
            }
          }
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      } finally {
        controller.close();
      }
    },
  });

  // 片方を画面へ、もう片方を読み切ったら保存する
  const [toClient, toSave] = stream.tee();
  c.executionCtx.waitUntil(
    (async () => {
      const r = toSave.getReader();
      for (;;) {
        const { done } = await r.read();
        if (done) break;
      }
      if (full) {
        await db
          .prepare('INSERT INTO ai_generations (id, trip_id, prompt, response, model) VALUES (?1, ?2, ?3, ?4, ?5)')
          .bind(crypto.randomUUID(), trip_id, message, full, model)
          .run();
      }
    })(),
  );

  return new Response(toClient, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
});

/** キー未設定時のデモ回答（本物と同じ SSE 形式で少しずつ流す） */
function demoStream(message: string): Response {
  const text =
    `【デモ回答】DeepSeek の API キーが未設定のため、見本の回答を表示しています。\n\nご相談：「${message}」\n\n` +
    '雨の日でも楽しめる、屋内中心の行き先を3つ挙げます。\n\n① 琉球村：古い沖縄の町並みで、伝統芸能や体験ができる\n② 名護パイナップルパーク：見学と試食、買い物がまとめてできる\n③ 美ら海水族館の滞在を延ばす：館内の展示やショーをゆっくり見られる\n\n中国語の案内があるかは、事前に施設へ確認してください。';
  const encoder = new TextEncoder();
  const chars = Array.from(text);
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      for (let i = 0; i < chars.length; i += 4) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify({ delta: chars.slice(i, i + 4).join('') })}\n\n`));
        await new Promise((r) => setTimeout(r, 25));
      }
      controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      controller.close();
    },
  });
  // X-AI-Demo: 画面側でデモ回答だと分かるように付ける（画面の言語で見本の回答を出すため）
  return new Response(stream, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache', 'X-AI-Demo': '1' } });
}

app.notFound((c) => c.json({ error: 'Not Found' }, 404));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'サーバーでエラーが起きました' }, 500);
});

export default app;
