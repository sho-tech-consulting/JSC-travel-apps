// 日付まわりの小さな関数（タイムゾーンのずれを避けるため 'YYYY-MM-DD' 文字列で扱う）
// 曜日・日付の書き方は、画面の言語（日本語・English・中文）に合わせる
import { getLang } from './i18n';

const DOW_BY_LANG = {
  ja: ['日', '月', '火', '水', '木', '金', '土'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  zh: ['日', '一', '二', '三', '四', '五', '六'],
} as const;

/** 今の言語の曜日（日曜はじまり） */
export function dowNames(): readonly string[] {
  return DOW_BY_LANG[getLang()];
}

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseISO(s);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseISO(b).getTime() - parseISO(a).getTime()) / 86400000);
}

export function mondayOf(s: string): string {
  const d = parseISO(s);
  const w = d.getDay();
  return addDays(s, w === 0 ? -6 : 1 - w);
}

export function todayISO(): string {
  return toISO(new Date());
}

export function dow(s: string): string {
  return dowNames()[parseISO(s).getDay()];
}

/** 例: 12/7(月)・Mon 12/7・12/7(周一) */
export function md(s: string): string {
  const d = parseISO(s);
  const w = dowNames()[d.getDay()];
  const lang = getLang();
  if (lang === 'en') return `${w} ${d.getMonth() + 1}/${d.getDate()}`;
  return `${d.getMonth() + 1}/${d.getDate()}(${lang === 'zh' ? '周' : ''}${w})`;
}

/** 例: 2026年12月7日(月)・Mon, Dec 7, 2026・2026年12月7日(周一) */
export function longDate(s: string): string {
  const d = parseISO(s);
  const lang = getLang();
  if (lang === 'en') return d.toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日(${lang === 'zh' ? '周' : ''}${dowNames()[d.getDay()]})`;
}

/** 例: 2026年12月・December 2026・2026年12月 */
export function monthLabel(s: string): string {
  const d = parseISO(s);
  return getLang() === 'en' ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'long' }) : `${d.getFullYear()}年${d.getMonth() + 1}月`;
}

export function yen(n: number): string {
  return `¥${n.toLocaleString('ja-JP')}`;
}

export function km(m: number): string {
  return `${(m / 1000).toFixed(1)}km`;
}

export function duration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  const lang = getLang();
  if (lang === 'en') return h > 0 ? `approx. ${h} h ${m} min` : `approx. ${m} min`;
  if (lang === 'zh') return h > 0 ? `约${h}小时${m}分钟` : `约${m}分钟`;
  return h > 0 ? `約${h}時間${m}分` : `約${m}分`;
}
