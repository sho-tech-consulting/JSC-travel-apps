import { useEffect, useRef, useState } from 'react';
import { DEMO_MODE, askAi } from '../lib/api';
import { IconClose, IconSend } from './Icons';
import { tr, hd } from '../lib/i18n';

interface Msg {
  role: 'user' | 'ai';
  text: string;
}

const SUGGEST = ['この旅程で気をつける点は？', '雨の日の代わりの行き先は？', '40名で入れる昼食の候補は？'];

/** AI のマーク（黒い丸に白い光。DeepSeek の公式ロゴではない汎用の形） */
export function AiMark({ size = 32 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full bg-black ring-1 ring-white/15" style={{ width: size, height: size }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" aria-hidden>
        <path d="M12 2.5c.5 4.6 2.9 7 7.5 7.5-4.6.5-7 2.9-7.5 7.5-.5-4.6-2.9-7-7.5-7.5 4.6-.5 7-2.9 7.5-7.5z" fill="#fff" />
        <path d="M18.5 15.5c.2 1.8 1.1 2.7 3 3-1.9.3-2.8 1.2-3 3-.2-1.8-1.1-2.7-3-3 1.9-.3 2.8-1.2 3-3z" fill="#fff" opacity=".7" />
      </svg>
    </span>
  );
}

export function AiPanel({ tripId, onClose }: { tripId: string; onClose: () => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);

  const send = async (q: string) => {
    if (!q.trim() || busy) return;
    setText('');
    setBusy(true);
    setMsgs((m) => [...m, { role: 'user', text: q }, { role: 'ai', text: '' }]);
    await askAi(tripId, q, (delta) =>
      setMsgs((m) => {
        const c = [...m];
        c[c.length - 1] = { role: 'ai', text: c[c.length - 1].text + delta };
        return c;
      }),
    );
    setBusy(false);
  };

  return (
    <aside className="animate-slide-in fixed bottom-0 right-0 top-14 z-40 flex w-full max-w-sm flex-col border-l border-black/10 bg-[#F7F7F8] shadow-2xl">
      {/* 見出し（黒） */}
      <div className="flex items-center gap-3 bg-[#0F0F10] px-4 py-3.5 text-white">
        <AiMark size={34} />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-bold leading-tight">{hd('AI に相談')}</div>
          <div className="flex items-center gap-1.5 text-[11px] text-white/60">
            <span className={`h-1.5 w-1.5 rounded-full ${DEMO_MODE ? 'bg-[#F5B841]' : 'bg-[#4ADE80]'}`} />
            DeepSeek ・ deepseek-flash{DEMO_MODE ? ` ・ ${tr('デモ（未接続）')}` : ''}
          </div>
        </div>
        <button className="rounded-full p-1.5 text-white/70 hover:bg-white/10 hover:text-white" onClick={onClose} aria-label={tr('閉じる')}>
          <IconClose size={18} />
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
        {msgs.length === 0 && (
          <div className="pt-6 text-center">
            <div className="mx-auto mb-3 w-fit">
              <AiMark size={48} />
            </div>
            <p className="text-sm font-bold text-[#111]">{tr('この案件について聞いてみましょう')}</p>
            <p className="mt-1 text-xs text-[#6B6B70]">{tr('旅程の見直し、雨の日の代わり、食事の候補など')}</p>
            {DEMO_MODE && <p className="mx-auto mt-3 w-fit rounded-md bg-[#FFF4DB] px-2.5 py-1 text-[11px] text-[#8A6410]">{tr('デモ版のため、見本の回答が出ます')}</p>}
          </div>
        )}
        {msgs.map((m, i) =>
          m.role === 'user' ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-[#0F0F10] px-4 py-2.5 text-sm leading-relaxed text-white">{m.text}</div>
            </div>
          ) : (
            <div key={i} className="flex items-start gap-2">
              <AiMark size={26} />
              <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-tl-md border border-black/8 bg-white px-4 py-2.5 text-sm leading-relaxed text-[#1F1F22] shadow-sm">
                {m.text || (
                  <span className="flex gap-1 py-1.5">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#9A9AA0]" style={{ animationDelay: `${d * 120}ms` }} />
                    ))}
                  </span>
                )}
              </div>
            </div>
          ),
        )}
        <div ref={end} />
      </div>

      <div className="border-t border-black/8 bg-white p-3">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {SUGGEST.map((s) => (
            <button
              key={s}
              className="rounded-full border border-black/10 bg-[#F7F7F8] px-3 py-1 text-xs text-[#2A2A2E] hover:border-black/25 hover:bg-white disabled:opacity-40"
              onClick={() => void send(tr(s))}
              disabled={busy}
            >
              {tr(s)}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2 rounded-2xl border border-black/15 bg-white px-3 py-2 focus-within:border-black/50">
          <textarea
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(text);
              }
            }}
            placeholder={tr('質問を入力（Enter で送信）')}
            className="max-h-28 flex-1 resize-none bg-transparent text-sm outline-none"
          />
          <button className="grid h-8 w-8 place-items-center rounded-full bg-[#0F0F10] text-white disabled:opacity-30" onClick={() => void send(text)} disabled={busy || !text.trim()} aria-label={tr('送信')}>
            <IconSend size={15} />
          </button>
        </div>
        <p className="mt-1.5 text-[10px] text-[#8A8A90]">{tr('AI の回答は参考です。最終判断は担当者が行ってください。')}</p>
      </div>
    </aside>
  );
}
