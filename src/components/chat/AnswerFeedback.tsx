import { useState } from 'react'
import { Loader2, ThumbsDown, ThumbsUp } from 'lucide-react'
import { Msg, useChat } from '../../store/chat'

const FLAG = 'memorable.answerFeedback.unsupportedAt'
const DAY = 24 * 3600 * 1000
/** Máy chủ chưa có tính năng đánh giá: ẩn nút trong 24 giờ để người dùng không gặp lỗi lặp lại. */
const unsupported = () => { try { const t = Number(localStorage.getItem(FLAG)); return t > 0 && Date.now() - t < DAY } catch { return false } }
const markUnsupported = () => { try { localStorage.setItem(FLAG, String(Date.now())) } catch { /* bỏ qua */ } }

const REASONS = ['Sai thông tin', 'Thiếu thông tin', 'Không đúng câu hỏi', 'Nguồn cũ hoặc không phù hợp']

/** Đánh giá câu trả lời của AI. Đánh giá "chưa hữu ích" được gửi tới kiểm duyệt viên để bổ sung hoặc sửa tài liệu. */
export function AnswerFeedback({ m }: { m: Msg }) {
  const given = m.ans?.fb
  const [form, setForm] = useState(false)
  const [chips, setChips] = useState<string[]>([])
  const [note, setNote] = useState('')
  const [need, setNeed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [off, setOff] = useState(unsupported)

  const web = m.ans?.web
  if (web) {
    const wf = web.feedback
    return (
      <span className="fb-bar">
        <button className="ans-btn tiny" aria-pressed={wf === 'up'} disabled={!!wf} onClick={() => void useChat.getState().rateWeb(m.id, true)} title="Hữu ích" aria-label="Hữu ích"><ThumbsUp size={16} /></button>
        <button className="ans-btn tiny" aria-pressed={wf === 'down'} disabled={!!wf} onClick={() => void useChat.getState().rateWeb(m.id, false)} title="Chưa đúng" aria-label="Chưa đúng"><ThumbsDown size={16} /></button>
      </span>)
  }
  if (off) return null
  if (given) {
    return <span className="fb-done">{given === 'up' ? 'Cảm ơn anh/chị.' : 'Đã gửi cho kiểm duyệt viên.'}</span>
  }

  const send = async (helpful: boolean) => {
    setBusy(true)
    const reason = [...chips, note.trim()].filter(Boolean).join('; ')
    const r = await useChat.getState().rateAnswer(m.id, helpful, reason || undefined, need)
    if (r === 'unsupported') { markUnsupported(); setOff(true) }
    setBusy(false)
  }
  const toggle = (r: string) => setChips((c) => (c.includes(r) ? c.filter((x) => x !== r) : [...c, r]))

  return (
    <>
      <span className="fb-bar">
        <button className="ans-btn tiny" disabled={busy} onClick={() => void send(true)} title="Hữu ích" aria-label="Hữu ích"><ThumbsUp size={15} /></button>
        <button className="ans-btn tiny" disabled={busy} onClick={() => setForm((v) => !v)} title="Chưa hữu ích" aria-label="Chưa hữu ích" aria-expanded={form}><ThumbsDown size={15} /></button>
      </span>
      {form && (
        <div className="basis-full text-[12px] rounded-md border border-line bg-card p-2.5 flex flex-col gap-2">
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <button key={r} type="button" className={'cat-chip !py-0.5 !px-2 !text-[11px]' + (chips.includes(r) ? ' on' : '')} aria-pressed={chips.includes(r)} onClick={() => toggle(r)}>{r}</button>
            ))}
          </div>
          <textarea className="input" rows={2} maxLength={500} placeholder="Ghi thêm điều chưa đúng (không bắt buộc)" value={note} onChange={(e) => setNote(e.target.value)} />
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={need} onChange={(e) => setNeed(e.target.checked)} />Đề nghị bổ sung tài liệu cho nội dung này</label>
          <div className="flex gap-2">
            <button className="btn sm" disabled={busy} onClick={() => void send(false)}>{busy ? <Loader2 size={12} className="animate-spin" /> : null}Gửi phản hồi</button>
            <button className="btn outline sm" disabled={busy} onClick={() => setForm(false)}>Hủy</button>
          </div>
        </div>)}
    </>
  )
}
