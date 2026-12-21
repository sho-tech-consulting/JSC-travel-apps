# 新規案件で宿泊を入れて登録 → 宿泊手配のリストに並ぶかを、実際の画面で確認する
# 使い方: python3 web/test/e2e_newtrip.py http://localhost:8788
import asyncio, sys, time
from playwright.async_api import async_playwright

BASE = sys.argv[1]
TITLE = f'E2E宿泊テスト{int(time.time()) % 100000}'
HOTEL = f'E2E新規ホテル{int(time.time()) % 100000}'
results = []

def ok(name, cond, extra=''):
    results.append(bool(cond))
    print(('OK   ' if cond else 'NG   ') + name + (f'（{extra}）' if extra and not cond else ''))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 1440, 'height': 1000}, device_scale_factor=1.5)
        await pg.goto(BASE + '/')
        await pg.evaluate("localStorage.setItem('tabi-musubi-lang', 'ja')")
        await pg.reload()
        await pg.fill('input[type="password"]', 'demo1234')
        await pg.locator('input').first.fill('JSC-0001')
        await pg.keyboard.press('Enter')
        await pg.wait_for_timeout(1500)

        await pg.get_by_role('button', name='新規案件').click()
        await pg.get_by_placeholder('例：上海晴空旅行社 沖縄周遊').fill(TITLE)
        await pg.get_by_placeholder('例：上海晴空旅行社', exact=True).fill('E2Eテスト旅行社')
        ok('最初は「あとで決める」で、宿泊の欄は出ない', await pg.get_by_label('1泊目のホテル').count() == 0)
        await pg.get_by_label('泊数').fill('2')
        await pg.get_by_label('ホテル', exact=True).select_option('enter')
        ok('「宿泊を入れる」にすると、泊数ぶんの行が出る', await pg.get_by_label('2泊目のホテル').count() == 1 and await pg.get_by_label('3泊目のホテル').count() == 0)
        ok('部屋に人数（30名）からの目安が入る', (await pg.get_by_label('1泊目の部屋').input_value()) == 'ツイン 15室')
        await pg.get_by_label('人数').fill('31')
        ok('人数を変えると部屋の目安も変わる', (await pg.get_by_label('1泊目の部屋').input_value()) == 'ツイン 15室・シングル 1室')
        await pg.get_by_label('1泊目のホテル').fill(HOTEL)
        await pg.get_by_label('1泊目の食事').select_option('朝食付')
        await pg.get_by_role('button', name='1泊目と同じホテルを全泊に入れる').click()
        ok('「全泊に入れる」で2泊目にも同じホテルが入る', (await pg.get_by_label('2泊目のホテル').input_value()) == HOTEL)
        await pg.get_by_label('泊数').fill('3')
        ok('泊数を増やすと行が増え、前の泊のホテルが引き継がれる', (await pg.get_by_label('3泊目のホテル').input_value()) == HOTEL)
        await pg.get_by_label('3泊目のホテル').fill('')
        await pg.screenshot(path='/home/claude/newtrip_modal.png')
        await pg.get_by_role('button', name='登録する').click()
        await pg.wait_for_timeout(1500)

        # 宿泊手配のリストに並ぶか
        await pg.goto(BASE + '/#/hotels')
        await pg.wait_for_timeout(1200)
        body = await pg.locator('main').inner_text()
        ok('宿泊手配「ホテルへの連絡」に、入れたホテルが並ぶ', HOTEL in body and TITLE in body)
        await pg.screenshot(path='/home/claude/newtrip_hotels.png')
        await pg.get_by_role('button', name='By night').click()
        await pg.wait_for_timeout(600)
        body = await pg.locator('main').inner_text()
        ok('「泊ごとの状況」に、入れた泊が並ぶ', body.count(HOTEL) >= 2)
        ok('ホテルを空けた3泊目は「未予約」として並ぶ', TITLE in body and '未予約' in body)

        # 案件の画面にも出るか
        tid = await pg.evaluate("async (t) => (await (await fetch('/api/trips?from=2000-01-01&to=2100-12-31')).json()).trips.find((x) => x.title === t).id", TITLE)
        await pg.goto(f'{BASE}/#/trips/{tid}')
        await pg.get_by_text('Day-by-day itinerary').wait_for()
        await pg.get_by_role('button', name='Hotels, vehicle & quote').click()
        rows = await pg.locator('tbody tr').all_inner_texts()
        ok('案件の宿泊タブに3泊並び、1・2泊目が朝食付で入っている', len(rows) == 3 and all(HOTEL in r and '朝食付' in r for r in rows[:2]) and '未手配' in rows[2], ' / '.join(r.replace('\n', ' ')[:30] for r in rows))
        await b.close()

asyncio.run(main())
print('----')
print(f'合格 {sum(results)} ／ 不合格 {len(results) - sum(results)}')
sys.exit(0 if all(results) else 1)
