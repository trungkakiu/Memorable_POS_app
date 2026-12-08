// Thẻ "Việc hôm nay" trên cùng trang chủ khối Sản xuất: chỉ đạo đang mở giao cho mình, tin chưa đọc, quy trình cần đọc.
// Mỗi dòng chạm một lần là mở. Không có việc: một dòng "Hôm nay chưa có việc mới".
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BellRing, ClipboardCheck, FileText } from 'lucide-react'
import { useGet } from '../lib/api'
import { myPendingAcks, type PendingAck } from '../lib/docControl'
import { useNotices } from '../store/notices'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import { useAuth } from '../store/auth'
import type { Directive } from '../components/ceo/types'
import './today.scss'

export const openDirectives = (rows?: Directive[]) => (rows || []).filter((d) => d.status === 'open')

/** Số chỉ đạo đang mở giao cho mình (thanh dưới dùng để hiện lối vào "Chỉ đạo") */
export function useMyOpenDirectives() {
  const user = useAuth((s) => s.user)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const ok = !!user && isPathReleased('/chi-dao', user.role, stage, adminPreview)
  const { data, loading } = useGet<Directive[]>('/directives/mine', undefined, ok)
  return { rows: ok ? openDirectives(data) : [], loading: ok && loading }
}

// Tạm ẩn "Việc hôm nay" và lối vào "Chỉ đạo" ở giao diện Sản xuất theo chủ sản phẩm 20/11/2026. Bật lại: đổi thành true.
export const FIELD_TODAY_ENABLED = false

export default function TodayCard() {
  const nav = useNavigate()
  const unread = useNotices((s) => s.unread)
  const { rows: dirs, loading } = useMyOpenDirectives()
  const [acks, setAcks] = useState<PendingAck[] | null>(null)
  useEffect(() => { let on = true; myPendingAcks().then((r) => on && setAcks(r)).catch(() => on && setAcks([])); return () => { on = false } }, [])
  const wait = loading || acks === null
  const empty = !wait && dirs.length === 0 && unread === 0 && !acks?.length
  return (
    <section className="fd-today" aria-label="Việc hôm nay">
      <h2>Việc hôm nay</h2>
      {wait && <p className="none">Đang xem việc của bạn…</p>}
      {empty && <p className="none">Hôm nay chưa có việc mới</p>}
      {dirs.slice(0, 3).map((d) => (
        <button key={`d${d.id}`} className={`it${d.overdue ? ' late' : ''}`} onClick={() => nav('/chi-dao')}>
          <span className="ico"><ClipboardCheck size={24} /></span>
          <span className="t"><b>{d.title}</b><small>{d.overdue ? 'Quá hạn' : 'Chỉ đạo giao cho bạn'}</small></span>
        </button>))}
      {dirs.length > 3 && <button className="it" onClick={() => nav('/chi-dao')}><span className="ico"><ClipboardCheck size={24} /></span><span className="t"><b>Xem tất cả {dirs.length} chỉ đạo</b></span></button>}
      {(acks || []).slice(0, 3).map((a) => (
        <button key={`a${a.id}`} className="it" onClick={() => nav(`/items/${a.id}?run=1`)}>
          <span className="ico"><FileText size={24} /></span>
          <span className="t"><b>{a.title}</b><small>Quy trình cần đọc</small></span>
        </button>))}
      {unread > 0 && (
        <button className="it" onClick={() => nav('/thong-bao')}>
          <span className="ico"><BellRing size={24} /></span>
          <span className="t"><b>{unread} tin chưa đọc</b></span>
        </button>)}
    </section>)
}
