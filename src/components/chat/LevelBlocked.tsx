// Thẻ "vượt cấp" và gợi ý tài liệu dưới câu trả lời AI, dùng chung cho Chat, HomeChat, Assistant và khối Sản xuất.
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { BookOpen, Clock, Loader2, Lock, RotateCcw } from 'lucide-react'
import { ApiError } from '../../lib/api'
import { DocSuggestion, KnowledgeLevel, LevelBlocked, levelName } from '../../lib/knowledgeLevel'
import { pendingOf, useAiProfile } from '../../store/aiProfile'
import { toast } from '../../store/ui'
import { Field, Modal } from '../ui'

export type UiVariant = 'admin' | 'reader' | 'field'
const BTN: Record<UiVariant, string> = { admin: 'btn sm', reader: 'rd-btn sm', field: 'fd-btn primary' }
const BTN2: Record<UiVariant, string> = { admin: 'btn outline sm', reader: 'rd-btn secondary sm', field: 'fd-btn soft' }

/** Hộp lý do xin cấp. Không gửi kèm câu hỏi. */
export function LevelRequestDialog({ level, onClose }: { level: KnowledgeLevel; onClose: () => void }) {
  const requestLevel = useAiProfile((s) => s.requestLevel)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const send = async () => {
    setBusy(true); setErr(null)
    try {
      await requestLevel(level, reason)
      toast.ok('Đã gửi yêu cầu cho người phụ trách')
      onClose()
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) { toast.info('Bạn đang có một yêu cầu chờ duyệt'); onClose(); return }
      if (e instanceof ApiError && e.status === 422) void useAiProfile.getState().load()
      setErr(e instanceof ApiError ? e.full : String(e)); setBusy(false)
    }
  }
  return (
    <Modal title={`Xin cấp ${levelName(level)}`} size="sm" onClose={onClose} closable={!busy}
      footer={<>
        <button type="button" className="btn outline" disabled={busy} onClick={onClose}>Hủy</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void send()}>{busy && <Loader2 size={15} className="animate-spin" />}Gửi yêu cầu</button>
      </>}>
      <div className="ceo-form">
        {err && <div className="ov-error" role="alert">{err}</div>}
        <Field label="Lý do (không bắt buộc)" hint="Câu hỏi của bạn không được gửi kèm.">
          <textarea className="textarea" rows={3} maxLength={300} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ví dụ: cần cho công việc kho vận" />
        </Field>
      </div>
    </Modal>)
}

export function LevelBlockedCard({ blocked, variant = 'admin', onRetry }: { blocked: LevelBlocked; variant?: UiVariant; onRetry?: () => void }) {
  const profile = useAiProfile((s) => s.profile)
  const mine = useAiProfile((s) => s.mine)
  const [open, setOpen] = useState(false)
  useEffect(() => { const s = useAiProfile.getState(); void s.loadMine(); if (!s.profile) void s.load() }, [])
  const need = blocked.required_level
  const have = profile?.level ?? blocked.your_level
  const pending = pendingOf(mine)
  const granted = have >= need
  return (
    <div className={clsx('lv-card', variant)} role="status">
      <span className="lv-ic" aria-hidden><Lock size={variant === 'field' ? 24 : 18} /></span>
      <div className="lv-m">
        <b>Câu này vượt cấp hiện có của bạn</b>
        <small>Cần cấp <u>{levelName(need)}</u>, bạn đang ở cấp <u>{levelName(have)}</u></small>
      </div>
      <div className="lv-a">
        {granted ? (onRetry && <button type="button" className={BTN[variant]} onClick={onRetry}><RotateCcw size={15} />Hỏi lại</button>)
          : pending ? <span className="lv-wait"><Clock size={14} aria-hidden />Đang chờ duyệt cấp {levelName(pending.requested_level)}</span>
          : <button type="button" className={BTN[variant]} onClick={() => setOpen(true)}>Xin cấp {levelName(need)}</button>}
      </div>
      {open && <LevelRequestDialog level={need} onClose={() => setOpen(false)} />}
    </div>)
}

/** Tài liệu nên đọc tiếp, đã qua kiểm tra quyền ở máy chủ. */
export function DocSuggestions({ items, onOpen, variant = 'admin' }: { items?: DocSuggestion[]; onOpen: (id: number) => void; variant?: UiVariant }) {
  const rows = (items ?? []).filter((x) => x.type === 'doc').slice(0, 3)
  if (!rows.length) return null
  return (
    <div className={clsx('lv-sugg', variant)}>
      <span className="lv-sugg-l"><BookOpen size={14} aria-hidden />Nên đọc tiếp</span>
      {rows.map((d) => <button key={d.id} type="button" className={BTN2[variant] + ' lv-sugg-b'} title={d.title} onClick={() => onOpen(d.id)}><span>{d.title}</span></button>)}
    </div>)
}
