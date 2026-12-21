# 旅程の追加・変更・削除と、宿泊・ホテル連絡の連携を、実際の画面で確認する（ローカルの Pages + API + D1）
import asyncio, json, sys
from playwright.async_api import async_playwright, expect

BASE = sys.argv[1]
TRIP = sys.argv[2]
NIGHTS = int(sys.argv[3])
results = []

def ok(name, cond, extra=''):
    results.append((name, bool(cond)))
    print(('OK   ' if cond else 'NG   ') + name + (f'（{extra}）' if extra and not cond else ''))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 1440, 'height': 900}, device_scale_factor=1.5)
        await pg.goto(BASE + '/')
        await pg.evaluate("localStorage.setItem('tabi-musubi-lang', 'ja')")
        await pg.reload()
        await pg.fill('input[type="password"]', 'demo1234')
        await pg.locator('input').first.fill('JSC-0001')
        await pg.keyboard.press('Enter')
        await pg.wait_for_timeout(1500)
        await pg.goto(f'{BASE}/#/trips/{TRIP}')
        await pg.get_by_text('Day-by-day itinerary').wait_for()
        days = await pg.locator('section button[aria-expanded]').count()
        ok('旅行の日数ぶん Day が並ぶ（予定がない日も出る）', days == NIGHTS + 1, f'{days}日')

        # 追加（時刻が早いので Day1 の先頭に入るはず）
        await pg.get_by_role('button', name='予定を追加').first.click()
        await pg.get_by_label('時刻').fill('06:30')
        await pg.get_by_label('予定の名前').fill('E2Eテスト朝食')
        await pg.get_by_label('種類').select_option('other')
        await pg.get_by_role('button', name='追加する').click()
        await pg.get_by_text('E2Eテスト朝食').first.wait_for()
        first = await pg.locator('section').first.locator('li').first.inner_text()
        ok('予定を追加でき、時刻順の位置（Day1 の先頭）に入る', 'E2Eテスト朝食' in first, first[:40])
        await pg.screenshot(path='/home/claude/e2e_add.png', clip={'x': 760, 'y': 150, 'width': 680, 'height': 700})

        # 再読み込みしても残っている（D1 に保存されている）
        await pg.reload()
        await pg.get_by_text('Day-by-day itinerary').wait_for()
        ok('再読み込みしても残る（保存されている）', await pg.get_by_text('E2Eテスト朝食').count() > 0)

        # 変更：名前を変えて Day2 へ移す
        row = pg.locator('li', has_text='E2Eテスト朝食').first
        await row.hover()
        await row.get_by_role('button', name='変更').click()
        await pg.get_by_label('予定の名前').fill('E2Eテスト朝食（変更）')
        await pg.get_by_label('日').select_option('1')
        await pg.get_by_role('button', name='変更する').click()
        await pg.wait_for_timeout(500)
        await pg.locator('section button[aria-expanded]').nth(1).click()
        sec2 = pg.locator('section').nth(1)
        ok('予定を変更して別の日に移せる', await sec2.get_by_text('E2Eテスト朝食（変更）').count() > 0)

        # 削除 → 元に戻す
        row = sec2.locator('li', has_text='E2Eテスト朝食（変更）').first
        await row.hover()
        await row.get_by_role('button', name='削除').click()
        await pg.wait_for_timeout(400)
        ok('予定を削除できる', await pg.locator('li', has_text='E2Eテスト朝食（変更）').count() == 0)
        await pg.get_by_role('button', name='元に戻す').click()
        await pg.wait_for_timeout(800)
        ok('「元に戻す」で戻せる', await pg.locator('li', has_text='E2Eテスト朝食（変更）').count() > 0)
        # 後片付け
        row = pg.locator('li', has_text='E2Eテスト朝食（変更）').first
        await row.hover()
        await row.get_by_role('button', name='削除').click()
        await pg.wait_for_timeout(400)

        # 宿泊：Day1 の夜から入力 → ホテルへの連絡に自動で追加
        await pg.locator('section button[aria-expanded]').nth(0).click()
        await pg.locator('section').first.get_by_role('button', name='1泊目').first.click()
        await pg.get_by_placeholder('例：ホテル那覇シティ').fill('E2Eテストホテル')
        await pg.get_by_role('button', name='保存する').click()
        await pg.wait_for_timeout(800)
        toast = await pg.locator('body').inner_text()
        ok('旅程の画面から1泊目の宿泊を入れられる', 'E2Eテストホテル' in toast)
        ok('入れたホテルが「ホテルへの連絡」に追加されたと出る（2回目以降は既にあるので出ない）', 'ホテルへの連絡（未連絡）に追加' in toast or '1泊目を保存しました' in toast)

        # 宿泊・車両・見積タブ：全泊が並び、入れたホテルが出る
        await pg.get_by_role('button', name='Hotels, vehicle & quote').click()
        rows = await pg.locator('tbody tr').count()
        ok('宿泊タブに全部の泊が並ぶ（未手配の泊も出る）', rows == NIGHTS, f'{rows}行')
        ok('宿泊タブに入れたホテルが出る', await pg.locator('tbody').get_by_text('E2Eテストホテル').count() > 0)
        await pg.screenshot(path='/home/claude/e2e_hotel.png', clip={'x': 0, 'y': 120, 'width': 1440, 'height': 560})

        # 新規案件：泊数を入れると終了日が変わる
        await pg.goto(f'{BASE}/#/')
        await pg.get_by_role('button', name='新規案件').click()
        nights = pg.get_by_label('泊数')
        await nights.fill('3')
        start = await pg.locator('input[type="date"]').nth(0).input_value()
        end = await pg.locator('input[type="date"]').nth(1).input_value()
        from datetime import date
        ok('新規案件で泊数を入れると終了日が決まる', (date.fromisoformat(end) - date.fromisoformat(start)).days == 3, f'{start}〜{end}')
        await b.close()

asyncio.run(main())
bad = [n for n, c in results if not c]
print('----')
print(f'合格 {len(results) - len(bad)} ／ 不合格 {len(bad)}')
sys.exit(1 if bad else 0)
