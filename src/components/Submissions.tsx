// Bài đã gửi duyệt: dải "bị trả lại" kèm nút Sửa và gửi lại, hộp sửa nhanh cho người đọc, danh sách trạng thái bằng lời thường.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { CheckCircle2, Clock3, Loader2, Pencil, Send, XCircle } from 'lucide-react'
import { ApiError, post, put, useGet } from '../lib/api'
import { dt } from '../lib/format'
import { plainReason, SUBMISSION_LABEL, type SubmissionState } from '../lib/plainWords'
import { toast } from '../store/ui'
import { Field, Modal } from './ui'

export interface Rejection { reason: string; rejected_at: string; rejected_by: { id: number; name: string } | null; version: number | null }
export interface Submission {
  id: number; type: string; title: string; state: SubmissionState; state_label: string; updated_at: string
  reason?: string; rejected_by?: { id: number; name: string } | null; rejected_at?: string
}
export interface SubmissionsRes { counts: Record<SubmissionState, number>; items: Submission[] }

export const useSubmissions = (enabled = true) => useGet<SubmissionsRes>(enabled ? '/me/submissions' : null)

const CHIP: Record<SubmissionState, string> = {
  returned: 'bg-red-100 text-red-800 border-red-300',
  pending: 'bg-amber-100 text-amber-900 border-amber-300',
  approved: 'bg-emerald-100 text-emerald-800 border-emerald-300',
}
const ICON = { returned: XCircle, pending: Clock3, approved: CheckCircle2 }

export function StateChip({ state }: { state: SubmissionState }) {
  const Ico = ICON[state]
  return <span className={clsx('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.82em] font-bold whitespace-nowrap', CHIP[state])}><Ico size={14} aria-hidden />{SUBMISSION_LABEL[state]}</span>
}

/** Dải màu trên trang bài bị trả lại: lý do, người trả, thời gian và một nút lớn. */
export function ReturnedBanner({ rej, onResubmit, reader }: { rej: Rejection; onResubmit?: () => void; reader?: boolean }) {
  return (
    <div className="rounded-xl border-2 border-red-300 bg-red-50 p-4 sm:p-5 flex flex-col sm:flex-row gap-3 sm:gap-4 sm:items-center" role="alert" data-testid="returned-banner">
      <XCircle size={reader ? 30 : 26} className="text-red-600 shrink-0" aria-hidden />
      <div className="flex-1 min-w-0">
        <div className="font-extrabold text-red-800 text-[1.1em]">Bài này bị trả lại, cần sửa</div>
        <div className="text-red-900 mt-1 whitespace-pre-wrap leading-relaxed">{plainReason(rej.reason) || 'Người duyệt không ghi lý do.'}</div>
        <div className="text-[0.85em] text-red-700 mt-1.5">{rej.rejected_by?.name ? `Người trả: ${rej.rejected_by.name} · ` : ''}{dt(rej.rejected_at)}{rej.version ? ` · bản v${rej.version}` : ''}</div>
      </div>
      {onResubmit && <button type="button" className={clsx(reader ? 'rd-btn lg' : 'btn lg', 'shrink-0 w-full sm:w-auto justify-center')} onClick={onResubmit}><Pencil size={reader ? 20 : 17} />Sửa và gửi lại</button>}
    </div>)
}

/** Người đọc không có trang sửa đầy đủ: sửa tiêu đề, tóm tắt rồi gửi lại ngay tại đây. */
export function ResubmitDialog({ itemId, title, summary, onClose, onDone }: { itemId: number; title: string; summary?: string | null; onClose: () => void; onDone: () => void }) {
  const [t, setT] = useState(title)
  const [s, setS] = useState(summary || '')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  async function send() {
    setBusy(true); setErr(null)
    try {
      await put(`/items/${itemId}`, { title: t.trim(), summary: s.trim() || undefined, change_note: note.trim() || undefined })
      await post(`/items/${itemId}/submit`, {})
      toast.ok('Đã gửi lại để kiểm duyệt')
      onDone()
    } catch (e) { setErr(e instanceof ApiError ? e.full : String(e)); setBusy(false) }
  }
  return (
    <Modal title="Sửa và gửi lại" size="sm" onClose={onClose} closable={!busy}
      footer={<>
        <button type="button" className="btn outline" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="btn" disabled={busy || t.trim().length < 3} onClick={() => void send()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}Gửi lại</button>
      </>}>
      <div className="flex flex-col gap-3">
        {err && <div className="ov-error" role="alert">{err}</div>}
        <Field label="Tên tài liệu"><input className="input" value={t} maxLength={200} onChange={(e) => setT(e.target.value)} /></Field>
        <Field label="Tóm tắt" hint="Một hai câu cho biết tài liệu này nói gì."><textarea className="textarea" rows={3} value={s} onChange={(e) => setS(e.target.value)} /></Field>
        <Field label="Bạn đã sửa gì?" hint="Không bắt buộc, giúp người duyệt xem nhanh hơn."><input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Modal>)
}

/** Danh sách bài đã gửi kèm trạng thái bằng lời thường. */
export function SubmissionList({ items, reader, max }: { items: Submission[]; reader?: boolean; max?: number }) {
  const nav = useNavigate()
  const list = max ? items.slice(0, max) : items
  return (
    <div className="flex flex-col gap-2.5" data-testid="submission-list">
      {list.map((s) => (
        <button key={s.id} type="button" onClick={() => nav(`/items/${s.id}`)}
          className={clsx('text-left w-full flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 border rounded-xl p-3.5 bg-white cursor-pointer font-[inherit]', s.state === 'returned' ? 'border-red-300 hover:border-red-500' : 'border-line hover:border-brand-500', reader && 'text-[1.02em]')}>
          <span className="flex-1 min-w-0">
            <span className="block font-extrabold leading-snug break-words">{s.title}</span>
            {s.state === 'returned' && <span className="block text-[0.9em] text-red-800 mt-1 break-words">{plainReason(s.reason) || 'Người duyệt không ghi lý do.'}{s.rejected_by?.name ? ` (${s.rejected_by.name})` : ''}</span>}
          </span>
          <StateChip state={s.state} />
          {s.state === 'returned' && <span className={clsx(reader ? 'rd-btn sm' : 'btn sm', 'pointer-events-none justify-center')}><Pencil size={15} />Sửa và gửi lại</span>}
        </button>))}
    </div>)
}
