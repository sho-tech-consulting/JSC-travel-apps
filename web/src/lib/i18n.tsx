// 画面の言語（日本語・English・中文）
// - 画面の文言は日本語のまま書き、t('日本語') で表示するときに英語・中国語の辞書から引く
// - 辞書にない文言（ユーザーが入れたホテル名など）はそのまま出す
// - 言語を切り替えたら画面を描き直す（App 側で key に言語を渡す）
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { EN } from '../i18n/en';
import { ZH } from '../i18n/zh';

export type Lang = 'ja' | 'en' | 'zh';
export const LANGS: { key: Lang; label: string; short: string }[] = [
  { key: 'en', label: 'English', short: 'EN' },
  { key: 'zh', label: '中文（简体）', short: '中' },
  { key: 'ja', label: '日本語', short: 'JA' },
];

const STORE_KEY = 'tabi-musubi-lang';

function initialLang(): Lang {
  // 画面は日本語に固定（見出しだけ hd() で英語）。言語の切り替えは今は出していない
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    // 保存領域が使えなくても動かす
  }
  return 'ja';
}

let current: Lang = initialLang();
if (typeof document !== 'undefined') document.documentElement.lang = current === 'zh' ? 'zh-CN' : current;
// （タイトルは辞書を読み込んだあとの LangProvider で合わせる）

export function getLang(): Lang {
  return current;
}

// 開発・テスト用：辞書にない文言を集める（window.__i18nMissing）
const missing = new Set<string>();
if (typeof window !== 'undefined') (window as unknown as { __i18nMissing: Set<string> }).__i18nMissing = missing;

const HAS_JA = /[\u3040-\u30ff\u4e00-\u9fff]/;
// すでに訳された文言をもう一度 tr() に通したときは、辞書にないものとして数えない
const valueSets = new Map<Record<string, string>, Set<string>>();
function translatedValues(dict: Record<string, string>): Set<string> {
  let set = valueSets.get(dict);
  if (!set) valueSets.set(dict, (set = new Set(Object.values(dict))));
  return set;
}

/** 日本語の文言を、今の言語に訳す。{name} の形の部分は vars で置き換える */
export function tr(ja: string, vars?: Record<string, string | number>): string {
  let out = ja;
  if (current !== 'ja') {
    const dict = current === 'en' ? EN : ZH;
    const hit = dict[ja];
    if (hit !== undefined) out = hit;
    else if (HAS_JA.test(ja) && !translatedValues(dict).has(ja)) missing.add(ja);
  }
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

/** 見出し（ページ名・メニュー・タブ・枠のタイトル）だけ英語にする。ほかの文言は日本語のまま */
export function hd(ja: string): string {
  return EN[ja] ?? ja;
}

/** { key: '日本語' } の表を、読むたびに今の言語で返す表にする（呼び出し側は今のまま使える） */
export function labelTable<K extends string>(src: Record<K, string>): Record<K, string> {
  const out = {} as Record<K, string>;
  for (const k of Object.keys(src) as K[]) Object.defineProperty(out, k, { enumerable: true, get: () => tr(src[k]) });
  return out;
}

/** 保存されているデータ（ホテル名・食事・部屋・運転手名など）を表示用に訳す。辞書になければ、決まった形だけ置き換える */
export function td(s: string | null | undefined): string {
  if (!s) return s ?? '';
  if (current === 'ja') return s;
  const dict = current === 'en' ? EN : ZH;
  if (dict[s] !== undefined) return dict[s];
  let out = s;
  const en = current === 'en';
  // 部屋：ツイン 15室・シングル 1室
  out = out.replace(/ツイン\s*(\d+)室/g, (_, n) => (en ? `Twin ×${n}` : `双人间 ${n}间`));
  out = out.replace(/シングル\s*(\d+)室/g, (_, n) => (en ? `Single ×${n}` : `单人间 ${n}间`));
  out = out.replace(/(\d+)号車/g, (_, n) => (en ? `No.${n}` : `${n}号车`));
  out = out.replace(/(\d+)泊目/g, (_, n) => (en ? `Night ${n}` : `第${n}晚`));
  // 連絡先のメモ：配車係 比嘉様 098-…（サンプル）・予約課 098-…
  out = out.replace(/配車係\s*(\S+?)様/g, (_, n) => (en ? `Dispatch: ${dict[n] ?? n}` : `调度员 ${dict[n] ?? n}先生`));
  out = out.replace(/予約課/g, en ? 'Reservations' : '预订部');
  out = out.replace(/（サンプル）/g, en ? ' (sample)' : '（示例）');
  out = out.replace(/滞在\s*/g, en ? 'Stay ' : '停留 ');
  // 運転手の「（交代）」
  out = out.replace(/（交代）/g, en ? ' (relief)' : '（换班）');
  // 名前の部分ごとに辞書を引く（「張 偉」など、区切りのあるもの）
  out = out
    .split(/([・、\s]+)/)
    .map((part) => dict[part] ?? part)
    .join('');
  out = out.replace(/・/g, en ? ', ' : '、');
  return out;
}

/** td() で訳して表示した値を、保存用の元の値に戻す（候補のどれにも当たらなければ入力のまま） */
export function untd(value: string, candidates: (string | null | undefined)[]): string {
  for (const c of candidates) if (c && (c === value || td(c) === value)) return c;
  return value;
}

/** サーバーから来たメッセージなど、文の一部に名前が入る場合もあるものを訳す（辞書になければそのまま） */
export const tMsg = (s: string) => tr(s);

/* ---------- 記号の整え（英語・中国語の画面だけ） ----------
 * 日本語の区切り「・」は中国語・英語では「·」に、英語では「〜（）：」も半角の形にそろえる。
 * 画面に出ている文字（テキスト）だけを直し、入力欄や保存するデータには触れない。 */
const EN_MARKS: [RegExp, string][] = [
  [/\s*・\s*/g, ' · '],
  [/\s*〜\s*/g, ' – '],
  [/（/g, ' ('],
  [/）/g, ')'],
  [/：\s*/g, ': '],
  [/、/g, ', '],
  [/。/g, '. '],
];
const ZH_MARKS: [RegExp, string][] = [[/・/g, '·']];

function fixText(node: Text) {
  const marks = current === 'en' ? EN_MARKS : current === 'zh' ? ZH_MARKS : null;
  if (!marks) return;
  const v = node.nodeValue ?? '';
  if (!/[・〜（）：、。]/.test(v)) return;
  let out = v;
  for (const [re, to] of marks) out = out.replace(re, to);
  if (current === 'en') out = out.replace(/ {2,}/g, ' ').replace(/\( /g, '(');
  if (out !== v) node.nodeValue = out;
}

function fixTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return fixText(root as Text);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) fixText(n as Text);
}

if (typeof window !== 'undefined' && typeof MutationObserver !== 'undefined') {
  const start = () => {
    fixTree(document.body);
    new MutationObserver((list) => {
      if (current === 'ja') return;
      for (const m of list) {
        if (m.type === 'characterData') fixText(m.target as Text);
        else m.addedNodes.forEach(fixTree);
      }
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  };
  if (document.body) start();
  else window.addEventListener('DOMContentLoaded', start);
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: current, setLang: () => undefined });

export function LangProvider({ children }: { children: (lang: Lang) => ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current);
  useEffect(() => {
    document.title = `${hd('旅程管理システム')} | Japan Service Company`;
  }, []);
  const setLang = useCallback((l: Lang) => {
    current = l;
    try {
      localStorage.setItem(STORE_KEY, l);
    } catch {
      // 保存できなくても切り替えは効かせる
    }
    document.documentElement.lang = l === 'zh' ? 'zh-CN' : l;
    document.title = `${hd('旅程管理システム')} | Japan Service Company`;
    setLangState(l);
  }, []);
  return <Ctx.Provider value={{ lang, setLang }}>{children(lang)}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);

/** 言語の切り替え（地球儀のアイコン＋選択） */
export function LangSwitch({ dark = false }: { dark?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <label
      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${
        dark ? 'border-white/25 text-white' : 'border-line bg-white text-brand'
      }`}
      title="Language / 言語 / 语言"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z" />
      </svg>
      <select
        aria-label="Language"
        className={`cursor-pointer bg-transparent outline-none ${dark ? 'text-white' : ''}`}
        value={lang}
        onChange={(e) => setLang(e.target.value as Lang)}
      >
        {LANGS.map((l) => (
          <option key={l.key} value={l.key} className="text-[#2B3A34]">
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
