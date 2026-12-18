#!/usr/bin/env bash
# 旅程の追加・変更・削除 API の確認（wrangler dev で動かした API に対して流す）
# 使い方: npx wrangler dev --port 8787 を動かした状態で  bash test/items.sh [http://localhost:8787]
set -u
B="${1:-http://localhost:8787}"
J='Content-Type: application/json'
CJ="$(mktemp)"
pass=0; fail=0
check() { # 名前 期待 実際
  if [ "$2" = "$3" ]; then pass=$((pass+1)); echo "OK   $1"; else fail=$((fail+1)); echo "NG   $1（期待 $2 / 実際 $3）"; fi
}
code() { curl -s -o /tmp/body -w '%{http_code}' -b "$CJ" -H "$J" "$@"; }

check "ログインなしは 401" 401 "$(code "$B/api/trips/x/items" -X POST -d '{}')"
curl -s -c "$CJ" -H "$J" -X POST "$B/api/auth/login" -d '{"login":"JSC-0001","password":"demo1234","remember":false}' -o /dev/null
TRIP=$(curl -s -b "$CJ" "$B/api/trips?from=2000-01-01&to=2100-12-31" | python3 -c "import sys,json;t=[x for x in json.load(sys.stdin)['trips'] if x['start_date']!=x['end_date']][0];print(t['id'],t['start_date'],t['end_date'])")
read -r TID START END <<<"$TRIP"
NIGHTS=$(python3 -c "from datetime import date;print((date.fromisoformat('$END')-date.fromisoformat('$START')).days)")
echo "対象: $TID（$START〜$END、${NIGHTS}泊）"

check "予定を追加（Day1）" 201 "$(code "$B/api/trips/$TID/items" -X POST -d '{"day_index":0,"time":"10:30","title":"テスト見学","note":"メモ","pin_label":null}')"
IID=$(python3 -c "import json;print(json.load(open('/tmp/body'))['id'])")
SO=$(python3 -c "import json;print(json.load(open('/tmp/body'))['sort_order'])")
check "追加した予定は100刻みで最後に入る" 0 "$((SO % 100))"
check "最終日の次の日には追加できない" 404 "$(code "$B/api/trips/$TID/items" -X POST -d "{\"day_index\":$((NIGHTS+1)),\"time\":\"10:00\",\"title\":\"x\",\"note\":null,\"pin_label\":null}")"
check "最終日には追加できる" 201 "$(code "$B/api/trips/$TID/items" -X POST -d "{\"day_index\":$NIGHTS,\"time\":\"18:00\",\"title\":\"最終日テスト\",\"note\":null,\"pin_label\":null}")"
LID=$(python3 -c "import json;print(json.load(open('/tmp/body'))['id'])")
check "時刻の形が違うと 400" 400 "$(code "$B/api/trips/$TID/items" -X POST -d '{"day_index":0,"time":"25:00","title":"x","note":null,"pin_label":null}')"
check "名前が空だと 400" 400 "$(code "$B/api/trips/$TID/items" -X POST -d '{"day_index":0,"time":"10:00","title":"  ","note":null,"pin_label":null}')"
check "ない案件には追加できない" 404 "$(code "$B/api/trips/no-such-trip/items" -X POST -d '{"day_index":0,"time":"10:00","title":"x","note":null,"pin_label":null}')"
check "予定を変更" 200 "$(code "$B/api/itinerary-items/$IID" -X PUT -d '{"day_index":0,"time":"11:00","title":"テスト見学（変更）","note":null,"pin_label":"宿"}')"
check "変更した内容が返る" "11:00 宿" "$(python3 -c "import json;b=json.load(open('/tmp/body'));print(b['time'],b['pin_label'])")"
check "案件の詳細に反映されている" 1 "$(curl -s -b "$CJ" "$B/api/trips/$TID" | python3 -c "import sys,json;print(sum(1 for i in json.load(sys.stdin)['items'] if i['title']=='テスト見学（変更）'))")"
check "ない予定の変更は 404" 404 "$(code "$B/api/itinerary-items/nope" -X PUT -d '{"day_index":0,"time":"11:00","title":"x","note":null,"pin_label":null}')"
check "予定を削除" 200 "$(code "$B/api/itinerary-items/$IID" -X DELETE)"
check "2回目の削除は 404" 404 "$(code "$B/api/itinerary-items/$IID" -X DELETE)"
code "$B/api/itinerary-items/$LID" -X DELETE >/dev/null

# 宿泊の保存（metadata）
check "宿泊を保存" 200 "$(code "$B/api/trips/$TID/metadata" -X PATCH -d '{"accommodations":[{"night":1,"hotel_name":"テストホテル","area":"那覇市","rooms":"ツイン 1室","meals":"朝食付","status":"pending"}]}')"
check "宿泊が詳細に反映" "テストホテル" "$(curl -s -b "$CJ" "$B/api/trips/$TID" | python3 -c "import sys,json;print([a for a in json.load(sys.stdin)['metadata']['accommodations'] if a['night']==1][0]['hotel_name'])")"

rm -f "$CJ"
echo "----"; echo "合格 $pass ／ 不合格 $fail"
[ "$fail" -eq 0 ]
