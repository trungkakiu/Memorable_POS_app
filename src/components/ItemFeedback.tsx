// Dưới mỗi tài liệu: nhắc nhẹ "Chưa rà soát gần đây" (không chặn đọc) và phiếu "Hữu ích / Không hữu ích" của người đọc.
import { useCanFeedback } from '../lib/account'
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { CalendarClock, Check, Loader2, ThumbsDown, ThumbsUp } from 'lucide-react'
import { get, post } from '../lib/api'
import { toast } from '../store/ui'
import { friendlyName } from '../lib/friendlyName'

const dmy = (s?: string | null) => {
  if (!s) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

/** Một dòng nhắc trung tính khi tài liệu đã quá hạn rà soát. Không chặn đọc; ghi lần rà soát cuối nếu biết. */
export function ReviewNote({ it, className }: { it: { freshness?: string; status?: string; past_review?: boolean; last_reviewed_at?: string | null; owner?: { name: string } | null }; className?: string }) {
  const past = it.past_review ?? (it.freshness === 'overdue' || it.status === 'overdue')
  if (!past) return null
  const last = dmy(it.last_reviewed_at)
  return (
    <p className={clsx('rv-note', className)} role="note">
      <CalendarClock size={16} aria-hidden />
      <span><b>Chưa rà soát gần đây.</b>{last ? ` Lần rà soát cuối: ${last}.` : ''} Hãy kiểm tra với {friendlyName(it.owner?.name) ? <b>{friendlyName(it.owner?.name)}</b> : 'người phụ trách'} trước khi làm theo.</span>
    </p>)
}

const REASONS: { key: string; label: string }[] = [
  { key: 'wrong', label: 'Sai' }, { key: 'outdated', label: 'Lỗi thời' }, { key: 'missing', label: 'Thiếu' }, { key: 'unclear', label: 'Khó hiểu' },
]
interface Mine { helpful: boolean; reason: string | null; note: string | null }
interface Fb { helpful: number; not_helpful: number; mine: Mine | null }

/** "Bài này có hữu ích không?" Mỗi người một phiếu cho mỗi phiên bản, đổi được. Không hiện nếu tài liệu chưa xuất bản. */
export function ItemFeedbackBar(props: { itemId: number; status?: string; className?: string }) {
  // Chỉ người được bật quyền Đóng góp ý kiến mới thấy thanh đánh giá
  return useCanFeedback() ? <ItemFeedbackInner {...props} /> : null
}
function ItemFeedbackInner({ itemId, status, className }: { itemId: number; status?: string; className?: string }) {
  const [fb, setFb] = useState<Fb | null>(null)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const published = status === 'approved' || status === 'overdue'

  useEffect(() => {
    setFb(null); setOpen(false); setEditing(false)
    if (!published) return
    let alive = true
    get<Fb>(`/items/${itemId}/feedback`).then((r) => { if (alive) setFb(r) }).catch(() => undefined)
    return () => { alive = false }
  }, [itemId, published])

  if (!published || !fb) return null
  const mine = fb.mine
  const send = async (helpful: boolean) => {
    setBusy(true)
    try {
      await post(`/items/${itemId}/feedback`, helpful ? { helpful } : { helpful, ...(reason ? { reason } : {}), ...(note.trim() ? { note: note.trim() } : {}) })
      const next = await get<Fb>(`/items/${itemId}/feedback`).catch(() => null)
      setFb(next ?? { ...fb, mine: { helpful, reason: helpful ? null : reason, note: helpful ? null : note.trim() || null } })
      setOpen(false); setEditing(false)
      toast.ok(helpful ? 'Cảm ơn bạn đã báo.' : 'Đã báo cho người phụ trách bài này.')
    } catch (e) { toast.error(e) } finally { setBusy(false) }
  }

  if (mine && !editing) {
    return (
      <div className={clsx('fbk', className)} role="status">
        <Check size={16} aria-hidden />
        <span>{mine.helpful ? 'Bạn thấy bài này hữu ích.' : 'Bạn thấy bài này chưa hữu ích.'} Cảm ơn bạn.</span>
        <button type="button" className="fbk-link" onClick={() => { setEditing(true); setReason(mine.reason); setNote(mine.note || ''); setOpen(!mine.helpful) }}>Đổi ý</button>
      </div>)
  }
  return (
    <div className={clsx('fbk', 'col', className)}>
      <div className="fbk-row">
        <span className="fbk-q">Bài này có hữu ích không?</span>
        <button type="button" className="fbk-btn" disabled={busy} onClick={() => void send(true)}><ThumbsUp size={17} aria-hidden />Hữu ích</button>
        <button type="button" className={clsx('fbk-btn', open && 'on')} disabled={busy} aria-expanded={open} onClick={() => setOpen((v) => !v)}><ThumbsDown size={17} aria-hidden />Không hữu ích</button>
      </div>
      {open && (
        <div className="fbk-form">
          <div className="fbk-why" role="group" aria-label="Vì sao chưa hữu ích">
            {REASONS.map((r) => (
              <button key={r.key} type="button" className={clsx('fbk-chip', reason === r.key && 'on')} aria-pressed={reason === r.key} onClick={() => setReason(reason === r.key ? null : r.key)}>{r.label}</button>))}
          </div>
          <textarea className="input" rows={2} maxLength={500} placeholder="Ghi thêm một câu cho người phụ trách (không bắt buộc)" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="fbk-act">
            <button type="button" className="btn sm" disabled={busy} onClick={() => void send(false)}>{busy && <Loader2 size={14} className="animate-spin" />}Gửi</button>
            <button type="button" className="btn outline sm" disabled={busy} onClick={() => { setOpen(false); setEditing(false) }}>Để sau</button>
          </div>
        </div>)}
    </div>)
}
