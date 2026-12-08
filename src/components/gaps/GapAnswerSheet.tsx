// Tấm Trả lời (trượt từ dưới lên) cho một câu hỏi chưa có đáp án: ô trả lời, đính kèm tài liệu liên quan, "Lưu thành tài liệu".
// Dùng ở trang Câu hỏi chưa có đáp án và trang xem câu trả lời (người được giao mở từ thông báo).
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { FileText, Loader2, Paperclip, Send } from 'lucide-react'
import { ApiError, get } from '../../lib/api'
import { answerGap, getGap, GapDetail } from '../../lib/gaps'
import { Sheet } from '../Sheet'
import { toast } from '../../store/ui'

interface ItemHit { id: number; title: string; space?: { name: string } }

export default function GapAnswerSheet({ gapId, onClose, onDone }: { gapId: number; onClose: () => void; onDone?: () => void }) {
  const [gap, setGap] = useState<GapDetail | null>(null)
  const [text, setText] = useState('')
  const [save, setSave] = useState(false)
  const [attach, setAttach] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<ItemHit[] | null>(null)
  const [pick, setPick] = useState<ItemHit | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ta = useRef<HTMLTextAreaElement>(null)
  // Không dùng autoFocus: nó kéo trang cuộn xuống cuối khi tấm đang trượt vào.
  useEffect(() => { if (gap) ta.current?.focus({ preventScroll: true }) }, [gap])

  useEffect(() => { getGap(gapId).then((g) => { setGap(g); setSave(g.is_admin && g.can_save_doc) }).catch((e) => setErr(e instanceof ApiError ? e.full : String(e))) }, [gapId])
  useEffect(() => {
    if (!attach) return
    const t = setTimeout(() => { get<{ items: ItemHit[] }>('/items', { q: q.trim() || undefined, limit: 6, sort: 'updated' }).then((r) => setHits(r.items)).catch(() => setHits([])) }, 250)
    return () => clearTimeout(t)
  }, [q, attach])

  async function send() {
    setBusy(true)
    try {
      const r = await answerGap(gapId, { answer: text.trim(), save_doc: save || undefined, related_item_id: pick?.id })
      toast.ok(r.notified ? `Đã trả lời. ${r.notified} người hỏi được báo.` : 'Đã trả lời')
      onDone?.(); onClose()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }

  return (
    <Sheet title="Trả lời câu hỏi" onClose={() => { if (!busy) onClose() }}>
      {!gap && !err && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
      {err && <p className="m-0 text-sm text-bad">{err}</p>}
      {gap && (
        <div className="gp-ans">
          <p className="gp-q-text">{gap.question}</p>
          <textarea ref={ta} className="textarea" rows={5} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Trả lời ngắn gọn, đúng việc. Có số liệu, bước làm thì ghi rõ." aria-label="Câu trả lời" />
          {!attach
            ? <button className="btn outline" type="button" onClick={() => setAttach(true)}><Paperclip size={15} />Đính kèm tài liệu liên quan</button>
            : (
              <div className="flex flex-col gap-2">
                <input className="input" placeholder="Gõ tên tài liệu…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Tìm tài liệu" />
                <div className="gp-pick" role="listbox" aria-label="Tài liệu">
                  {hits === null && <Loader2 size={16} className="animate-spin" />}
                  {hits?.map((h) => <button key={h.id} type="button" role="option" aria-selected={pick?.id === h.id} className={clsx(pick?.id === h.id && 'on')} onClick={() => setPick(pick?.id === h.id ? null : h)}><FileText size={14} /><span>{h.title}</span></button>)}
                </div>
              </div>)}
          {gap.can_save_doc && <label className="check"><input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />Lưu thành tài liệu</label>}
          <button className="btn" disabled={busy || text.trim().length < 5} onClick={() => void send()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}Gửi trả lời</button>
        </div>)}
    </Sheet>)
}
