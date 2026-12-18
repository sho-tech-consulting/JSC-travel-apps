import { tr } from '../lib/i18n';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { IconCheck, IconInfo } from './Icons';

type Tone = 'info' | 'success' | 'error';
interface ToastItem {
  id: number;
  message: string;
  tone: Tone;
  action?: { label: string; onClick: () => void };
}
interface ToastApi {
  show: (message: string, opts?: { tone?: Tone; action?: ToastItem['action']; ms?: number }) => void;
  soon: () => void;
}

const Ctx = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);

  const show = useCallback<ToastApi['show']>(
    (message, opts) => {
      const id = ++seq.current;
      setItems((xs) => [...xs.slice(-2), { id, message, tone: opts?.tone ?? 'info', action: opts?.action }]);
      setTimeout(() => remove(id), opts?.ms ?? (opts?.action ? 6000 : 2200));
    },
    [remove],
  );

  const soon = useCallback(() => show(tr('サンプルのため、この操作は準備中です')), [show]);

  return (
    <Ctx.Provider value={{ show, soon }}>
      {children}
      <div className="pointer-events-none fixed left-1/2 top-[68px] z-[100] flex w-[min(380px,calc(100vw-2rem))] -translate-x-1/2 flex-col items-center gap-2">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`animate-fade-in pointer-events-auto flex max-w-full items-center gap-2 rounded-md border border-line bg-white px-3.5 py-2 text-xs shadow-md ${
              t.tone === 'error' ? 'text-[#9B3B2E]' : 'text-[#2B3A34]'
            }`}
          >
            {t.tone === 'error' ? <IconInfo size={15} className="shrink-0" /> : <IconCheck size={15} className="shrink-0 text-[#2F9E6B]" />}
            <span>{t.message}</span>
            {t.action && (
              <button
                className="ml-1 shrink-0 rounded border border-line px-2 py-0.5 font-bold text-brand-2 hover:bg-sand"
                onClick={() => {
                  t.action?.onClick();
                  remove(t.id);
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast(): ToastApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('ToastProvider の外で useToast が呼ばれました');
  return v;
}
