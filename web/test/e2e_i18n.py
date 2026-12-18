# 英語・中国語で全画面を開き、日本語が残っていないかを調べる（訳し漏れチェック）
# 使い方: python3 web/test/e2e_i18n.py http://localhost:8788 [en|zh]
# ※ ユーザーが入れたデータ（テストで作った「E2E…」など）は対象外
import asyncio, json, re, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1]
LANGS = sys.argv[2:] or ['en', 'zh']
# 日本語だけにある文字（ひらがな・カタカナ）。中国語は漢字を使うので、かなが出たら訳し漏れとみなす
KANA = re.compile(r'[\u3040-\u309f\u30a0-\u30fa\u30fc-\u30ff]+')
IGNORE = re.compile(r'E2E|JSC-\d|@')
SHOTS = {}

async def visible_text(pg):
    return await pg.evaluate("""() => {
      const out = [];
      const walk = (n) => {
        if (n.nodeType === 3) { const t = n.textContent.trim(); if (t) out.push(t); return; }
        if (n.nodeType !== 1) return;
        const st = getComputedStyle(n);
        if (st.display === 'none' || st.visibility === 'hidden') return;
        for (const a of ['placeholder', 'aria-label', 'title']) { const v = n.getAttribute && n.getAttribute(a); if (v) out.push(v); }
        if (n.tagName === 'OPTION') { out.push(n.textContent.trim()); return; }
        for (const c of n.childNodes) walk(c);
      };
      walk(document.body);
      return out;
    }""")

CJK = re.compile(r'[\u3040-\u30ff\u4e00-\u9fff]')

async def check(pg, lang, where, found):
    await pg.wait_for_timeout(700)
    # 英語では漢字が1文字でも残っていたら訳し漏れ、中国語ではかなが残っていたら訳し漏れ
    pat = CJK if lang == 'en' else KANA
    for t in await visible_text(pg):
        if pat.search(t) and not IGNORE.search(t) and not t.startswith(('Language /', '中文', '日本語')):
            found.setdefault(t, where)

async def run(lang):
    found = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 1440, 'height': 900})
        await pg.goto(BASE + '/')
        await pg.evaluate(f"localStorage.setItem('tabi-musubi-lang', '{lang}')")
        await pg.reload()
        await check(pg, lang, 'ログイン', found)
        await pg.screenshot(path=f'/home/claude/i18n_{lang}_login.png')
        await pg.goto(BASE + '/#/register'); await check(pg, lang, '社員登録', found)
        await pg.goto(BASE + '/#/login')
        await pg.fill('input[type="password"]', 'demo1234')
        await pg.locator('input').first.fill('JSC-0001')
        await pg.keyboard.press('Enter')
        await pg.wait_for_timeout(1500)
        await check(pg, lang, '案件一覧', found)
        await pg.screenshot(path=f'/home/claude/i18n_{lang}_trips.png')
        # 新規案件（宿泊を入れる）
        await pg.locator('button', has_text=re.compile('New trip|新建项目')).first.click()
        await pg.locator('select[aria-label]').filter(has=pg.locator('option[value="enter"]')).select_option('enter')
        await check(pg, lang, '新規案件', found)
        await pg.screenshot(path=f'/home/claude/i18n_{lang}_newtrip.png')
        await pg.keyboard.press('Escape')
        # 案件詳細（地図のある案件）
        trips = await pg.evaluate("async () => (await (await fetch('/api/trips?from=2000-01-01&to=2100-12-31')).json()).trips")
        first = sorted([t for t in trips if 'E2E' not in t['title']], key=lambda t: t['start_date'])
        sample = next((t for t in first if t['title'].startswith('上海晴空旅行社 沖縄周遊')), first[0])
        await pg.goto(f"{BASE}/#/trips/{sample['id']}")
        await check(pg, lang, '案件詳細（旅程）', found)
        await pg.screenshot(path=f'/home/claude/i18n_{lang}_detail.png')
        await pg.locator('button', has_text=re.compile('Add a stop|添加行程')).first.click()
        await check(pg, lang, '予定の追加', found)
        await pg.keyboard.press('Escape')
        await pg.locator('button', has_text=re.compile('Hotels, vehicle|住宿.车辆')).first.click()
        await check(pg, lang, '案件詳細（宿泊）', found)
        await pg.locator('tbody button').first.click()
        await check(pg, lang, '宿泊の入力', found)
        await pg.keyboard.press('Escape')
        # AI
        await pg.locator('button', has_text=re.compile('Ask AI|问 AI')).first.click()
        await pg.wait_for_timeout(300)
        await pg.locator('button', has_text=re.compile('rainy|下雨')).first.click()
        await pg.wait_for_timeout(4500)
        await check(pg, lang, 'AI に相談', found)
        await pg.screenshot(path=f'/home/claude/i18n_{lang}_ai.png')
        # 各ページ
        for path, name in [('/#/hotels', '宿泊手配'), ('/#/dispatch', '配車手配'), ('/#/docs', '書類'), ('/#/customers', '顧客一覧')]:
            await pg.goto(BASE + path)
            await check(pg, lang, name, found)
            if name in ('宿泊手配', '配車手配'):
                tabs = pg.locator('main button[role="tab"], main [role="tablist"] button')
                n = await tabs.count()
                for i in range(n):
                    await tabs.nth(i).click(); await check(pg, lang, name + f'（タブ{i + 1}）', found)
            if name == '顧客一覧':
                await pg.locator('main li button').first.click(); await check(pg, lang, '顧客の詳細', found)
            if name == '書類':
                # 前の月にさかのぼって案件のある月を探し、見積書を開く
                for _ in range(3):
                    if await pg.locator('main tbody tr button').count(): break
                    await pg.locator('main button[aria-label]').first.click(); await pg.wait_for_timeout(600)
                if await pg.locator('main tbody tr button').count():
                    await pg.locator('main tbody tr button').first.click()
                    await check(pg, lang, '書類（見積書）', found)
                    await pg.screenshot(path=f'/home/claude/i18n_{lang}_doc.png')
                    await pg.keyboard.press('Escape')
            await pg.screenshot(path=f"/home/claude/i18n_{lang}_{path.strip('/#')}.png")
        missing = await pg.evaluate("[...window.__i18nMissing]")
        await b.close()
    return found, missing

async def main():
    bad = 0
    for lang in LANGS:
        found, missing = await run(lang)
        print(f'===== {lang}: 日本語が残っている表示 {len(found)} 件 / 辞書にない文言 {len(missing)} 件')
        for t, w in list(found.items())[:200]:
            print(f'  [{w}] {t[:120]}')
        json.dump({'found': found, 'missing': missing}, open(f'/home/claude/i18n_{lang}_report.json', 'w'), ensure_ascii=False, indent=1)
        bad += len(found)
    sys.exit(1 if bad else 0)

asyncio.run(main())
