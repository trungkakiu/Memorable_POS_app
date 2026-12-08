import { useState } from 'react'
import { Check, Send, X } from 'lucide-react'
import clsx from 'clsx'
import type { ClarifyAsk } from '../../store/chat'

/**
 * Agent hỏi lại một câu kèm vài lựa chọn. Chọn một: gửi ngay. Chọn nhiều: tick rồi bấm "Gửi". Có thể tự trả lời bằng chữ, hoặc bỏ qua.
 * Nút to (≥44px), mô tả nhỏ dưới nhãn; không phải biểu mẫu: không bắt buộc, không báo lỗi.
 */
export function ClarifyCard({ c, onAnswer, onDismiss, busy }: { c: ClarifyAsk; onAnswer: (selected: number[], text?: string) => Promise<'ok' | 'gone' | 'fail'>; onDismiss: () => void; busy?: boolean }) {
  const [picked, setPicked] = useState<number[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const off = busy || sending
  const go = async (sel: number[], t?: string) => { if (off) return; setSending(true); try { await onAnswer(sel, t) } finally { setSending(false) } }
  const toggle = (i: number) => setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))
  const free = text.trim()
  return (
    <section className="clr" aria-label="Trợ lý hỏi lại anh/chị">
      <div className="clr-q">{c.question}</div>
      {c.multi && <div className="clr-hint">Chọn một hay nhiều ý, rồi bấm Gửi</div>}
      <div className="clr-opts" role={c.multi ? 'group' : 'list'}>
        {c.options.map((o, i) => {
          const on = picked.includes(i)
          return (
            <button key={i} type="button" disabled={off} className={clsx('clr-opt', on && 'on')} aria-pressed={c.multi ? on : undefined}
              onClick={() => (c.multi ? toggle(i) : void go([i]))}>
              {c.multi && <span className="clr-box" aria-hidden>{on && <Check size={13} strokeWidth={3} />}</span>}
              <span className="clr-t"><b>{o.label}</b>{o.description && <small>{o.description}</small>}</span>
            </button>)
        })}
      </div>
      {c.multi && <button type="button" className="btn clr-send" disabled={off || (!picked.length && !free)} onClick={() => void go(picked, free || undefined)}><Send size={14} />Gửi{picked.length ? ` (${picked.length})` : ''}</button>}
      <form className="clr-free" onSubmit={(e) => { e.preventDefault(); if (free) void go(c.multi ? picked : [], free) }}>
        <input className="clr-in" value={text} maxLength={500} disabled={off} onChange={(e) => setText(e.target.value)} placeholder="Hoặc tự trả lời…" aria-label="Tự trả lời" />
        {free && !c.multi && <button type="submit" className="clr-go" disabled={off} aria-label="Gửi câu trả lời"><Send size={16} /></button>}
      </form>
      <button type="button" className="clr-skip" disabled={off} onClick={onDismiss}><X size={13} />Bỏ qua câu hỏi này</button>
    </section>)
}
