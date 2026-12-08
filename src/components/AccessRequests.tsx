// Hàng chờ "Yêu cầu xin cấp" trên trang Người dùng: duyệt thì máy chủ nâng cấp và báo người xin. Không hiện khi không có yêu cầu.
import { useState } from 'react'
import { ArrowRight, Check, GraduationCap, X } from 'lucide-react'
import { ApiError, post, useGet } from '../lib/api'
import { ago } from '../lib/incident'
import { AccessRequestRow, levelName, ROLE_LEVEL } from '../lib/knowledgeLevel'
import { useAuth } from '../store/auth'
import { toast } from '../store/ui'
import { Field, Modal } from './ui'

export default function AccessRequests({ onDecided }: { onDecided: () => void }) {
  const me = useAuth((s) => s.user)!
  const { data, error, reload } = useGet<AccessRequestRow[]>('/knowledge-access/requests', { status: 'pending' })
  const [busy, setBusy] = useState<number | null>(null)
  const [rejecting, setRejecting] = useState<AccessRequestRow | null>(null)
  const [note, setNote] = useState('')
  const decide = async (r: AccessRequestRow, act: 'approve' | 'reject', text?: string) => {
    setBusy(r.id)
    try {
      await post(`/knowledge-access/requests/${r.id}/${act}`, { note: text?.trim() || undefined })
      toast.ok(act === 'approve' ? (r.item_id ? 'Đã cho xem tài liệu' : `Đã cấp ${levelName(r.requested_level)}`) : 'Đã từ chối yêu cầu')
      setRejecting(null); setNote(''); reload(); onDecided()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : e) } finally { setBusy(null) }
  }
  if (error && error.status !== 404) return <div className="ov-error" role="alert">Chưa tải được yêu cầu xin cấp. <button type="button" className="ov-link" onClick={reload}>Thử lại</button></div>
  if (!data?.length) return null
  return (
    <section className="card !p-0 ar">
      <header className="ar-h"><GraduationCap size={18} aria-hidden /><b>Yêu cầu xin cấp</b><span className="ar-n">{data.length}</span></header>
      <ul className="ar-list">
        {data.map((r) => {
          const name = r.user?.name ?? `Người dùng #${r.user_id}`
          const from = r.user?.current_level ?? (r.user?.role ? ROLE_LEVEL[r.user.role] : null)
          return (
            <li key={r.id}>
              <span className="ov-av" aria-hidden>{name.trim().charAt(0).toUpperCase()}</span>
              <div className="ar-m">
                <b title={name}>{name}</b>
                <span className="ar-lv">{r.item_id ? <>Xin xem tài liệu Hạn chế <u>{r.item_title || `#${r.item_id}`}</u></> : <>{from != null && <>{levelName(from)}<ArrowRight size={13} aria-hidden /></>}<u>{levelName(r.requested_level)}</u></>}<small>{ago(r.created_at)}</small></span>
                {r.reason && <p>{r.reason}</p>}
              </div>
              {r.user_id === me.id ? <span className="text-xs text-muted">Người khác duyệt yêu cầu của bạn</span> : (
                <span className="ar-a">
                  <button type="button" className="btn sm" disabled={busy === r.id} onClick={() => void decide(r, 'approve')}><Check size={14} />Duyệt</button>
                  <button type="button" className="btn outline sm" disabled={busy === r.id} onClick={() => { setNote(''); setRejecting(r) }}><X size={14} />Từ chối</button>
                </span>)}
            </li>)
        })}
      </ul>
      {rejecting && (
        <Modal title="Từ chối yêu cầu" size="sm" onClose={() => setRejecting(null)}
          footer={<><button type="button" className="btn outline" onClick={() => setRejecting(null)}>Hủy</button><button type="button" className="btn" disabled={busy === rejecting.id} onClick={() => void decide(rejecting, 'reject', note)}>Từ chối</button></>}>
          <Field label="Ghi chú cho người xin (không bắt buộc)"><textarea className="textarea" rows={3} maxLength={300} autoFocus value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        </Modal>)}
    </section>)
}
