-- 0004_seed_auth.sql
-- デモ用の社員アカウント（パスワード demo1234）。本番では流さないこと。

UPDATE users SET name='張 偉', employee_code='JSC-0002', last_name='張', first_name='偉', last_name_kana='チョウ', first_name_kana='イ', email='chou@example.com', password_hash='pbkdf2$100000$ZGVtby1zYWx0LWNob3UwMQ$7Ts2cXg4h4pYdc_-RDGJvLya7YbxXKzPlbu3UThL5zQ' WHERE id='1af18cfe-6eb3-5fc1-908a-6cf218e221ac';
INSERT INTO users (id,name,role,email,employee_code,last_name,first_name,last_name_kana,first_name_kana,password_hash,created_at) VALUES ('8468f049-10cb-52a8-a298-d8c132902495','玉城 太郎','営業部','tamaki@example.com','JSC-0001','玉城','太郎','タマキ','タロウ','pbkdf2$100000$ZGVtby1zYWx0LXRhbWFraQ$m54S1VBuc0TWK9WTrGCIR83pcc7YK8y0irIGgkBUK7E','2026-12-01T09:00:00Z');
