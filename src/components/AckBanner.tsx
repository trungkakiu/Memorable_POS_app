// Kiểm soát tài liệu: băng "Có bản mới, vui lòng đọc và xác nhận", số người đã đọc cho chủ mục / kiểm duyệt,
// và khối "Cần xác nhận đã đọc" ở trang chủ và Việc của tôi. Dùng chung cho giao diện Quản lý, Văn phòng, Sản xuất.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { BellRing, BookCheck, CheckCircle2, ChevronRight, Loader2 } from 'lucide-react'
import { ApiError } from '../lib/api'
import { ACK_CHANGED, AckInfo, AckList, ackChanged, ackItem, changeNoteText, listAcks, remindAcks, whoLabel, myPendingAcks, needsMyAck, PendingAck, versionNo } from '../lib/docControl'
import { dt } from '../lib/format'
import { toast } from '../store/ui'
import { useAuth } from '../store/auth'
import { can } from '../lib/permissions'
import { Modal } from './ui'

type Variant = 'admin' | 'reader' | 'field'
const BTN: Record<Variant, string> = { admin: 'btn', reader: 'rd-btn', field: 'fd-btn primary' }

/** Băng nổi bật khi tài liệu bắt buộc xác nhận, đã có bản hiện hành, mình thuộc đối tượng (không phải chủ mục) và chưa xác nhận */
export function AckBanner({ itemId, ack, version, variant = 'admin', isOwner = false, onAcked }: { itemId: number; ack?: AckInfo; version?: number | null; variant?: Variant; isOwner?: boolean; onAcked?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  async function confirm() {
    setBusy(true)
    try { await ackItem(itemId); setDone(true); toast.ok('Đã ghi nhận bạn đã đọc bản này'); ackChanged(); onAcked?.() }
    catch (e) {
      const st = e instanceof ApiError ? e.status : 0
      toast.error(st === 409 ? 'Tài liệu chưa có bản hiện hành để xác nhận' : st === 422 ? 'Tài liệu này không còn bắt buộc xác nhận' : st === 404 ? 'Bạn không còn quyền xem tài liệu này' : e instanceof ApiError ? e.full : String(e))
    } finally { setBusy(false) }
  }
  if (done) return <div className={clsx('ack-bar ok', variant)} role="status"><CheckCircle2 size={variant === 'field' ? 26 : 20} className="shrink-0" /><b>Đã xác nhận đọc{version ? ` bản v${version}` : ''}</b></div>
  // Đã ký từ trước: một dòng nhắc rõ ngày đã xác nhận
  if (ack?.required && ack.mine_required !== false && ack.mine_acked && !isOwner) {
    return <div className={clsx('ack-bar ok', variant)} role="status"><CheckCircle2 size={variant === 'field' ? 26 : 20} className="shrink-0" /><b>✓ Bạn đã xác nhận đọc{ack.mine_acked_at ? ` ngày ${dt(ack.mine_acked_at, false)}` : ''}{version ? ` (bản v${version})` : ''}</b></div>
  }
  if (!needsMyAck(ack, isOwner)) return null
  return (
    <div className={clsx('ack-bar', variant)} role="alert">
      <span className="ack-ic" aria-hidden><BookCheck size={variant === 'field' ? 26 : 20} /></span>
      <div className="ack-m"><b>Có bản mới, vui lòng đọc và xác nhận</b>
        <small>Tài liệu này bắt buộc xác nhận đã đọc bản hiện hành{version ? ` (v${version})` : ''}. Đọc hết nội dung bên dưới rồi bấm xác nhận.</small></div>
      <button type="button" className={BTN[variant]} disabled={busy} onClick={() => void confirm()}>{busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={variant === 'field' ? 24 : 16} />}Tôi đã đọc</button>
    </div>)
}

/** Nút lớn "Tôi đã đọc và hiểu" ở cuối trang (nổi ở đáy màn hình điện thoại) khi còn phải xác nhận */
export function AckFooter({ itemId, ack, version, variant = 'admin', isOwner = false, onAcked }: { itemId: number; ack?: AckInfo; version?: number | null; variant?: Variant; isOwner?: boolean; onAcked?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  if (done || !needsMyAck(ack, isOwner)) return null
  async function confirm() {
    setBusy(true)
    try { await ackItem(itemId); setDone(true); toast.ok('Đã ghi nhận bạn đã đọc bản này'); ackChanged(); onAcked?.() }
    catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(false) }
  }
  return (
    <div className="sop-readbtn-wrap sticky" role="region" aria-label="Xác nhận đã đọc">
      <button type="button" className={clsx(BTN[variant], 'lg')} disabled={busy} onClick={() => void confirm()}>{busy ? <Loader2 size={18} className="animate-spin" /> : <CheckCircle2 size={22} />}Tôi đã đọc và hiểu{version ? ` (bản v${version})` : ''}</button>
    </div>)
}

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
      <button type="button" className={clsx('ack-stat', data.pending.length > 0 && 'warn')} onClick={() => setOpen(true)} title="Xem ai đã đọc, ai chưa đọc">
        Đã đọc {data.acked.length}/{total}{data.pending.length > 0 ? ` · còn ${data.pending.length}` : ''}
      </button>
      <RemindButton itemId={itemId} count={data.pending.length} className="btn outline sm ml-2" />
      {open && <AckListModal itemId={itemId} data={data} onClose={() => setOpen(false)} />}
    </>)
}

function AckListModal({ itemId, data, onClose }: { itemId: number; data: AckList; onClose: () => void }) {
  const [tab, setTab] = useState<'pending' | 'acked'>(data.pending.length ? 'pending' : 'acked')
  return (
    <Modal title={`Xác nhận đã đọc${data.version ? ` bản v${data.version.number}` : ''}`} size="sm" onClose={onClose} footer={<><RemindButton itemId={itemId} count={data.pending.length} /><button className="btn outline" onClick={onClose}>Đóng</button></>}>
      <div className="flex flex-col gap-3">
        {data.version?.approved_at && <p className="m-0 text-sm text-muted">Bản này có hiệu lực từ {dt(data.version.approved_at)}.</p>}
        <div className="page-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'pending'} className={clsx(tab === 'pending' && 'on')} onClick={() => setTab('pending')}>Chưa đọc ({data.pending.length})</button>
          <button role="tab" aria-selected={tab === 'acked'} className={clsx(tab === 'acked' && 'on')} onClick={() => setTab('acked')}>Đã đọc ({data.acked.length})</button>
        </div>
        <ul className="ack-people">
          {tab === 'pending' && (data.pending.length ? data.pending.map((p) => <li key={p.id}>{p.name}{whoLabel(p) && <small>{whoLabel(p)}</small>}</li>) : <li className="none">Mọi người đã đọc bản này.</li>)}
          {tab === 'acked' && (data.acked.length ? data.acked.map((a) => <li key={a.user.id}>{a.user.name}<small>{[whoLabel(a.user), dt(a.acked_at)].filter(Boolean).join(' · ')}</small></li>) : <li className="none">Chưa ai xác nhận.</li>)}
        </ul>
      </div>
    </Modal>)
}

/** Khối "Cần xác nhận đã đọc (n)": không có việc thì không hiện gì */
export function AcksPendingBlock({ variant = 'admin', max = 5 }: { variant?: Variant; max?: number }) {
  const nav = useNavigate()
  const [rows, setRows] = useState<PendingAck[]>([])
  useEffect(() => {
    const load = () => myPendingAcks().then(setRows).catch(() => setRows([]))
    void load()
    window.addEventListener(ACK_CHANGED, load)
    return () => window.removeEventListener(ACK_CHANGED, load)
  }, [])
  if (!rows.length) return null
  const shown = rows.slice(0, max)
  const sub = (r: PendingAck) => {
    const v = versionNo(r); const note = changeNoteText(r.version?.change_note)
    return [v ? `Bản v${v}` : '', note && note.length <= 60 ? note : r.space?.name || ''].filter(Boolean).join(' · ')
  }
  if (variant === 'field') return (
    <section className="flex flex-col gap-3">
      <p className="fd-cap">Cần xác nhận đã đọc ({rows.length})</p>
      <div className="fd-rows">{shown.map((r) => (
        <button key={r.id} className="fd-row amber" onClick={() => nav(`/items/${r.id}`)}>
          <span className="ico"><BookCheck size={28} /></span><span className="txt"><b>{r.title}</b><small>{sub(r) || 'Đọc và bấm Tôi đã đọc'}</small></span><ChevronRight className="go" size={26} />
        </button>))}</div>
    </section>)
  if (variant === 'reader') return (
    <section>
      <h2 className="rd-home-h">Cần xác nhận đã đọc ({rows.length})</h2>
      <div className="rd-worklist">{shown.map((r) => (
        <button key={r.id} onClick={() => nav(`/items/${r.id}`)}><BookCheck size={18} /><span className="t">{r.title}</span><span className="s accent">{sub(r) || 'Bản mới'}</span></button>))}</div>
    </section>)
  return (
    <section className="hm-sec">
      <h2 className="hm-h">Cần xác nhận đã đọc ({rows.length})</h2>
      <ul className="ack-list">{shown.map((r) => (
        <li key={r.id}><Link to={`/items/${r.id}`}><BookCheck size={17} className="shrink-0 text-brand" /><span className="t">{r.title}</span><span className="s">{sub(r)}</span><ChevronRight size={16} className="shrink-0 text-muted" /></Link></li>))}
      </ul>
      {rows.length > max && <span className="text-xs text-muted">Còn {rows.length - max} tài liệu khác</span>}
    </section>)
}

/** "Nhắc tất cả người chưa đọc": tạo thông báo cho từng người chưa xác nhận; mỗi tài liệu 1 lần / 24 giờ */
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
  return <button type="button" className={className} disabled={busy} onClick={() => void go()}>{busy ? <Loader2 size={15} className="animate-spin" /> : <BellRing size={15} />}Nhắc tất cả người chưa đọc ({count})</button>
}
