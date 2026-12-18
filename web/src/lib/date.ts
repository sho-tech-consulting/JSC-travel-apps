// 日付まわりの小さな関数（タイムゾーンのずれを避けるため 'YYYY-MM-DD' 文字列で扱う）

export const DOW = ['日', '月', '火', '水', '木', '金', '土'] as const;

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
  return DOW[parseISO(s).getDay()];
}

/** 例: 12/7(月) */
export function md(s: string): string {
  const d = parseISO(s);
  return `${d.getMonth() + 1}/${d.getDate()}(${DOW[d.getDay()]})`;
}

/** 例: 2026年12月7日(月) */
export function longDate(s: string): string {
  const d = parseISO(s);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日(${DOW[d.getDay()]})`;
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
  return h > 0 ? `約${h}時間${m}分` : `約${m}分`;
}
