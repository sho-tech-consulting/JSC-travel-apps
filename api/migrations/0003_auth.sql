-- 社員登録・ログイン用の列を users に足す（テーブルは増やさない）
ALTER TABLE users ADD COLUMN employee_code TEXT;        -- 社員ID（例：JSC-0001）
ALTER TABLE users ADD COLUMN last_name TEXT;            -- 姓
ALTER TABLE users ADD COLUMN first_name TEXT;           -- 名
ALTER TABLE users ADD COLUMN last_name_kana TEXT;       -- セイ
ALTER TABLE users ADD COLUMN first_name_kana TEXT;      -- メイ
ALTER TABLE users ADD COLUMN password_hash TEXT;        -- 'pbkdf2$回数$salt$hash'（平文は保存しない）

-- ログインは社員ID かメールで探すので、どちらにも索引を張る（email は既に UNIQUE）
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_employee_code ON users(employee_code);
