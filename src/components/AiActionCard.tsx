import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, ChevronDown, ChevronUp, ExternalLink, Sparkles } from 'lucide-react'
import { AiAction, AiActionBrief, aiActionErrorText, approveAiAction, listAiActions, rejectAiAction, RESULT_LABEL, resultLink, STATUS_TEXT, STATUS_TONE, viText } from '../lib/aiActions'
import { ApiError } from '../lib/api'
import { useIsField } from '../lib/persona'
import { useUiMode } from '../reader/common'
import { useAuth } from '../store/auth'
import { toast } from '../store/ui'
import { Md } from './shared'
import { Pill } from './ui'
import { dt } from '../lib/format'

/** Giao diện đang dùng (cùng cách tính với App.tsx) để liên kết kết quả mở đúng trang. */
export function useUiKind(): 'manager' | 'reader' | 'field' {
  const role = useAuth((s) => s.user?.role)
  const field = useIsField()
  const simple = useUiMode((s) => s.simple)
  if (field) return 'field'
  if (role === 'reader' || (role !== 'ceo' && role !== 'admin' && simple)) return 'reader'
  return 'manager'
}

/**
 * Thẻ một việc AI đề xuất: tóm tắt, lý do, nguồn, "Xem trước", một nút chính "Đồng ý" và nút phụ "Bỏ qua".
 * Xong thì có liên kết tới thứ đã tạo. Không gọi AI.
 */
export function AiActionCard({ a, onChanged, compact }: { a: AiAction; onChanged?: (row: AiAction) => void; compact?: boolean }) {
  const nav = useNavigate()
  const ui = useUiKind()
  const [row, setRow] = useState(a)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<'' | 'ok' | 'no'>('')
  // Khóa đồng bộ: state cập nhật trễ một nhịp nên hai cú bấm liền nhau vẫn lọt; ref chặn ngay lập tức
  const lock = useRef(false)
  const pending = row.status === 'pending'
  const link = resultLink(row, ui)
  // Tải lại trạng thái thẻ từ hàng chờ (khi người khác hoặc tab khác đã xử lý)
  async function reload() {
    try {
      const fresh = (await listAiActions('all')).find((x) => x.id === row.id)
      if (fresh) { setRow(fresh); onChanged?.(fresh) }
    } catch { /* giữ trạng thái cũ */ }
  }
  async function act(kind: 'ok' | 'no') {
    if (lock.current) return
    lock.current = true
    setBusy(kind)
    try {
      const r = kind === 'ok' ? await approveAiAction(row.id) : await rejectAiAction(row.id)
      setRow((old) => ({ ...r, requester: r.requester ?? old.requester })); onChanged?.(r)
      if (kind === 'ok') { if (r.status === 'done') toast.ok('Đã làm xong'); else toast.warn(viText(r.error)) }
    } catch (e) {
      toast.error(aiActionErrorText(e))
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) await reload()
    } finally { lock.current = false; setBusy('') }
  }
  return (
    <article className={`aa-card${compact ? ' compact' : ''}`} aria-label={row.summary}>
      <div className="aa-top">
        <span className="aa-ico" aria-hidden><Sparkles size={15} /></span>
        <div className="min-w-0 flex-1">
          <div className="aa-sum">{row.summary}</div>
          <div className="aa-meta">{row.source_label}{row.requester && !compact ? ` · ${row.requester.name}` : ''} · {dt(row.created_at)}</div>
        </div>
        {!pending && <Pill sm tone={STATUS_TONE[row.status] || 'gray'}>{STATUS_TEXT[row.status] || row.status_label}</Pill>}
      </div>
      {row.reason && <div className="aa-reason">{row.reason}</div>}
      {row.status === 'failed' && row.error && <div className="aa-err">{viText(row.error)}</div>}
      {pending && !row.can_approve && <div className="aa-reason">Đang chờ người có quyền đồng ý.</div>}
      {row.preview_markdown && (
        <>
          <button type="button" className="aa-link" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}{open ? 'Ẩn bản xem trước' : 'Xem trước'}</button>
          {open && <div className="aa-preview"><Md>{row.preview_markdown}</Md></div>}
        </>)}
      {(pending || link) && (
        <div className="aa-actions">
          {pending && row.can_approve && <button className="btn sm aa-btn" disabled={!!busy} onClick={() => act('ok')}><Check size={14} />{busy === 'ok' ? 'Đang làm…' : row.approve_label || 'Đồng ý'}</button>}
          {pending && (row.can_approve || row.requested_by === useAuth.getState().user?.id) && <button className="btn ghost sm aa-btn" disabled={!!busy} onClick={() => act('no')}>{row.reject_label || 'Bỏ qua'}</button>}
          {link && <button className="btn outline sm aa-btn" onClick={() => nav(link)}><ExternalLink size={13} />{RESULT_LABEL[row.type] || 'Mở'}</button>}
        </div>)}
    </article>)
}

/**
 * Thẻ đề xuất ngay dưới câu trả lời trong khung chat. Nhận bản gọn {id,type,status,summary} của lượt Agent,
 * nạp bản đầy đủ (lý do, xem trước, quyền đồng ý) từ hàng chờ của người dùng.
 */
export function ChatActionCards({ actions }: { actions: AiActionBrief[] }) {
  const [full, setFull] = useState<Record<number, AiAction> | null>(null)
  const ui = useUiKind()
  const nav = useNavigate()
  const key = actions.map((a) => a.id).join(',')
  useEffect(() => {
    if (!key) return
    let alive = true
    listAiActions('all').then((rows) => { if (alive) setFull(Object.fromEntries(rows.filter((r) => actions.some((x) => x.id === r.id)).map((r) => [r.id, r]))) }).catch(() => undefined)
    return () => { alive = false }
  }, [key]) // eslint-disable-line
  if (!actions.length) return null
  return (
    <div className="flex flex-col gap-2" aria-label="Việc trợ lý đề xuất">
      {actions.map((b) => full?.[b.id]
        ? <AiActionCard key={b.id} a={full[b.id]} compact />
        : (
          <div key={b.id} className="aa-card compact">
            <div className="aa-top"><span className="aa-ico" aria-hidden><Sparkles size={15} /></span>
              <div className="min-w-0 flex-1"><div className="aa-sum">{b.summary}</div><div className="aa-meta">Trợ lý đề xuất khi bạn hỏi</div></div>
              <Pill sm tone={STATUS_TONE[b.status] || 'gray'}>{STATUS_TEXT[b.status] || b.status}</Pill></div>
            {b.status === 'done' && resultLink(b, ui) && <div className="aa-actions"><button className="btn outline sm aa-btn" onClick={() => nav(resultLink(b, ui)!)}><ExternalLink size={13} />{RESULT_LABEL[b.type] || 'Mở'}</button></div>}
          </div>))}
    </div>)
}
