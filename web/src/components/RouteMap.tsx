// ルート地図（無料版）
// 実際の道路データから作った SVG を表示する。Google マップなどの有料 API は使わない。
// ドラッグで移動、ボタン・ホイールで拡大縮小できる。
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import maps from '../data/maps.json';
import { IconLocate } from './Icons';
import { tr, td } from '../lib/i18n';

export type MapKey = 'd1' | 'd2' | 'd3' | 'all';
interface MapData {
  paths: string;
  labels: [string, number, number, number][];
  pins: [string, string, number, number][];
}
const MAPS = maps as unknown as Record<MapKey, MapData>;

const W = 1300;
const H = 1150;

const PIN_COLOR: Record<string, string> = { A: '#1F4237', H: '#B8892A' };

export function RouteMap({ mapKey, highlight }: { mapKey: MapKey; highlight: string | null /* ピンの記号（'1' '空' '宿' など） */ }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 420 });
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const drag = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);
  const data = MAPS[mapKey];

  // ピン全体が入るように表示範囲を合わせる
  const fit = useCallback(() => {
    const xs = data.pins.map((p) => p[2]);
    const ys = data.pins.map((p) => p[3]);
    const pad = 90;
    const x0 = Math.min(...xs) - pad;
    const x1 = Math.max(...xs) + pad;
    const y0 = Math.min(...ys) - pad - 40;
    const y1 = Math.max(...ys) + pad;
    const k = Math.min(size.w / (x1 - x0), size.h / (y1 - y0), 2.2);
    setView({ k, x: size.w / 2 - ((x0 + x1) / 2) * k, y: size.h / 2 - ((y0 + y1) / 2) * k });
  }, [size, data]);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    fit();
  }, [fit, mapKey]);

  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    setView((v) => {
      const k = Math.min(4, Math.max(0.35, v.k * factor));
      const f = k / v.k;
      return { k, x: cx - (cx - v.x) * f, y: cy - (cy - v.y) * f };
    });
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const inv = 1 / view.k;

  return (
    <div
      ref={box}
      className="relative h-full w-full cursor-grab touch-none select-none overflow-hidden bg-[#AADAFF] active:cursor-grabbing"
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        setView((v) => ({ ...v, x: d.vx + e.clientX - d.x, y: d.vy + e.clientY - d.y }));
      }}
      onPointerUp={() => (drag.current = null)}
      onDoubleClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        zoomAt(1.6, e.clientX - r.left, e.clientY - r.top);
      }}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ width: W, height: H, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
      >
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} fill="none" className="absolute inset-0" dangerouslySetInnerHTML={{ __html: data.paths }} />
        {data.labels.map(([t, x, y, kind]) => (
          <span
            key={`${t}${x}`}
            className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap"
            style={{
              left: x,
              top: y,
              fontSize: (kind === 1 ? 14 : 12) * Math.min(1.4, inv),
              fontWeight: kind === 1 ? 700 : 500,
              color: kind === 2 ? '#3D7DB8' : '#5B5A55',
              fontStyle: kind === 2 ? 'italic' : 'normal',
              textShadow: '0 0 3px #fff, 0 0 3px #fff, 0 0 2px #fff',
            }}
          >
            {td(t)}
          </span>
        ))}
        {data.pins.map(([label, name, x, y], i) => {
          // 近くに別のピンがあるときは、名前をピンの下に出して重ならないようにする
          const below = data.pins.slice(0, i).some((q) => Math.hypot(q[2] - x, q[3] - y) < 40);
          const disp = label === 'A' ? '空' : label === 'H' ? '宿' : label;
          const on = highlight === disp;
          const color = PIN_COLOR[label] ?? '#C8754A';
          const s = Math.min(1.5, inv) * (on ? 1.25 : 1);
          return (
            <div
              key={`${label}${name}`}
              className="absolute"
              style={{
                left: x,
                top: y,
                transform: below ? `translate(-50%, -38px) scale(${s})` : `translate(-50%, -100%) scale(${s})`,
                transformOrigin: below ? '50% 38px' : '50% 100%',
                zIndex: on ? 3 : 2,
              }}
            >
              <div className={`relative flex items-center ${below ? 'flex-col-reverse' : 'flex-col'}`}>
                <div
                  className={`${below ? 'mt-1' : 'mb-1'} whitespace-nowrap rounded-lg bg-white px-2 py-0.5 text-[11px] font-bold shadow ${on ? 'ring-2 ring-gold' : ''}`}
                  style={{ color }}
                >
                  {td(name)}
                </div>
                <svg width="30" height="38" viewBox="0 0 30 38" aria-hidden>
                  <path d="M15 37C15 37 2 22.5 2 14a13 13 0 0 1 26 0c0 8.5-13 23-13 23z" fill={color} stroke="#fff" strokeWidth="2" />
                  <text x="15" y="19" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff" fontFamily="M PLUS 2, sans-serif">
                    {disp === '空' ? '✈' : disp === '宿' ? 'H' : disp}
                  </text>
                </svg>
              </div>
            </div>
          );
        })}
      </div>

      {/* 操作ボタン */}
      <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-md bg-white shadow-md" onPointerDown={(e) => e.stopPropagation()}>
        <button className="h-9 w-9 text-lg text-[#44544D] hover:bg-sand" onClick={() => zoomAt(1.3, size.w / 2, size.h / 2)} aria-label={tr('拡大')}>
          ＋
        </button>
        <div className="h-px bg-line" />
        <button className="h-9 w-9 text-lg text-[#44544D] hover:bg-sand" onClick={() => zoomAt(1 / 1.3, size.w / 2, size.h / 2)} aria-label={tr('縮小')}>
          −
        </button>
      </div>
      <button
        className="absolute bottom-3 right-3 grid h-9 w-9 place-items-center rounded-md bg-white text-brand-2 shadow-md hover:bg-sand"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={fit}
        aria-label={tr('全体を表示')}
        title={tr('全体を表示')}
      >
        <IconLocate size={18} />
      </button>
      <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-white/80 px-1.5 text-[10px] text-[#6B7B74]">
        {tr('地図は見本（無料版）・道順は実際の道路データから作成')}
      </div>
    </div>
  );
}

export const MAP_KEYS: MapKey[] = ['all', 'd1', 'd2', 'd3'];
