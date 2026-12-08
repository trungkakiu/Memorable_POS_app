// Số người đã đọc cho chủ mục / kiểm duyệt / quản trị / giám đốc, danh sách ai đã đọc - chưa đọc và nút nhắc.
// Không còn nút ký đọc: "đã đọc" tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý (xem lib/autoRead.ts).
import { useEffect, useState } from 'react'
import clsx from 'clsx'
import { BellRing, Loader2 } from 'lucide-react'
import { ApiError } from '../lib/api'
import { ACK_CHANGED, AckList, listAcks, remindAcks, whoLabel } from '../lib/docControl'
import { dt } from '../lib/format'
import { toast } from '../store/ui'
import { useAuth } from '../store/auth'
import { can } from '../lib/permissions'
import { Modal } from './ui'

/** "Đã đọc x/y" cho chủ mục, kiểm duyệt, quản trị, giám đốc; bấm để xem ai chưa đọc */
export function AckStat({ itemId }: { itemId: number }) {
  const [data, setData] = useState<AckList | null>(null)
  const [hidden, setHidden] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    let off = false
    const load = () => listAcks(itemId).then((r) => { if (!off) setData(r) }).catch(() => { if (!off) setHidden(true) })
    void load()
    window.addEventListener(ACK_CHANGED, load)
    return () => { off = true; window.removeEventListener(ACK_CHANGED, load) }
  }, [itemId])
  if (hidden) return <span className="text-muted">—</span>
  if (!data) return <Loader2 size={14} className="animate-spin text-muted" aria-label="Đang tải" />
  const total = data.acked.length + data.pending.length
  return (
    <>
      <button type="button" className={clsx('ack-stat', data.pending.length > 0 && 'warn')} onClick={() => setOpen(true)} title="Tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý. Bấm để xem ai chưa đọc">
        Đã đọc {data.acked.length}/{total}{data.pending.length > 0 ? ` · còn ${data.pending.length}` : ''}
      </button>
      <RemindButton itemId={itemId} count={data.pending.length} className="btn outline sm ml-2" />
      {open && <AckListModal itemId={itemId} data={data} onClose={() => setOpen(false)} />}
    </>)
}

function AckListModal({ itemId, data, onClose }: { itemId: number; data: AckList; onClose: () => void }) {
  const [tab, setTab] = useState<'pending' | 'acked'>(data.pending.length ? 'pending' : 'acked')
  return (
    <Modal title={`Đã đọc${data.version ? ` bản v${data.version.number}` : ''}`} size="sm" onClose={onClose} footer={<><RemindButton itemId={itemId} count={data.pending.length} /><button className="btn outline" onClick={onClose}>Đóng</button></>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-sm text-muted">Tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý.</p>
        {data.version?.approved_at && <p className="m-0 text-sm text-muted">Bản này có hiệu lực từ {dt(data.version.approved_at)}.</p>}
        <div className="page-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'pending'} className={clsx(tab === 'pending' && 'on')} onClick={() => setTab('pending')}>Chưa đọc ({data.pending.length})</button>
          <button role="tab" aria-selected={tab === 'acked'} className={clsx(tab === 'acked' && 'on')} onClick={() => setTab('acked')}>Đã đọc ({data.acked.length})</button>
        </div>
        <ul className="ack-people">
          {tab === 'pending' && (data.pending.length ? data.pending.map((p) => <li key={p.id}>{p.name}{whoLabel(p) && <small>{whoLabel(p)}</small>}</li>) : <li className="none">Mọi người đã đọc bản này.</li>)}
          {tab === 'acked' && (data.acked.length ? data.acked.map((a) => <li key={a.user.id}>{a.user.name}<small>{[whoLabel(a.user), dt(a.acked_at)].filter(Boolean).join(' · ')}</small></li>) : <li className="none">Chưa ai đọc.</li>)}
        </ul>
      </div>
    </Modal>)
}

/** "Nhắc người chưa đọc": tạo thông báo cho từng người chưa đọc (theo dữ liệu tự ghi nhận); mỗi tài liệu 1 lần / 24 giờ */
export function RemindButton({ itemId, count, className = 'btn' }: { itemId: number; count: number; className?: string }) {
  const [busy, setBusy] = useState(false)
  const role = useAuth((u) => u.user?.role)
  if (!count || !can(role, 'audit')) return null
  async function go() {
    setBusy(true)
    try { const r = await remindAcks(itemId); toast.ok(r.reminded ? `Đã nhắc ${r.reminded} người chưa đọc` : 'Không còn ai cần nhắc') }
    catch (e) { toast[e instanceof ApiError && e.status === 429 ? 'warn' : 'error'](e instanceof ApiError && e.status === 429 ? 'Tài liệu này đã được nhắc trong 24 giờ qua, mai nhắc lại nhé' : e instanceof ApiError ? e.full : String(e)) }
    finally { setBusy(false) }
  }
  return <button type="button" className={className} disabled={busy} onClick={() => void go()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <BellRing size={15} />}Nhắc người chưa đọc ({count})</button>
}
