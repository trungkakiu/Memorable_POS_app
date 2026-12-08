// Dải thông báo và huy hiệu dùng chung ở trang tài liệu: bản mới đang chờ duyệt, "Bắt buộc đọc".
import { BookCheck, Clock } from 'lucide-react'
import type { ItemDetail } from '../lib/types'

/** Chủ mục / người duyệt đang xem bản hiện hành trong khi có bản mới chờ duyệt */
export function PendingVersionBand({ it }: { it: Pick<ItemDetail, 'pending_version' | 'version' | 'status'> }) {
  const p = it.pending_version
  if (!p || !it.version || p.number === it.version.number || it.status !== 'pending') return null
  return (
    <div className="sop-pending-band" role="status">
      <Clock size={18} />
      <span><b>Bản {p.number} đang chờ duyệt</b> — bạn đang xem bản {it.version.number} đang có hiệu lực. Mọi người vẫn dùng bản {it.version.number} cho tới khi bản {p.number} được duyệt.</span>
    </div>)
}

/** Huy hiệu "Bắt buộc đọc" cho tài liệu kiểm soát */
export function RequiredBadge({ className }: { className?: string }) {
  return <span className={`sop-badge warn ${className || ''}`} title="Tài liệu bắt buộc đọc: tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý"><BookCheck size={14} />Bắt buộc đọc</span>
}
