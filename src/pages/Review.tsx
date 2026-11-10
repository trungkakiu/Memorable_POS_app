import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, ClipboardCheck, GitCompare, XCircle } from 'lucide-react'
import { post, useGet } from '../lib/api'
import { dt, noticeText, noticeType, TYPE_LABEL } from '../lib/format'
import type { Notice } from '../lib/types'
import { Empty, Field, Modal, MoreMenu, PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading, Pager, TypePill, useBusy } from '../components/shared'
import { itemIdOf, useNotices } from '../store/notices'
import { toast } from '../store/ui'
import { ChangesModal } from '../components/Changes'
import { AcksPendingBlock } from '../components/AckBanner'
import CaptureTasksBlock from '../components/capture/CaptureTasksBlock'

interface QItem { id: number; type: string; title: string; risk_level: string; owner: { id: number; name: string }; version: number; waiting_business_days: number; sla_days: number; sla_breached: boolean; due_date?: string | null; approvals: number; approvals_needed: number; approved_by_me: boolean }

// Mức rủi ro bằng lời thường (R1–R3 quyết định số người phải duyệt)
const RISK_PLAIN: Record<string, string> = { R1: 'Thấp', R2: 'Vừa', R3: 'Cao' }
const progress = (it: QItem) => `Đã duyệt ${it.approvals}/${it.approvals_needed} người`

/** Hạn duyệt bằng chữ thường: "Còn 2 ngày", "Hạn hôm nay", "Quá hạn 1 ngày" */
function Due({ it }: { it: QItem }) {
  const left = it.sla_days - it.waiting_business_days
  const text = it.sla_breached ? `Quá hạn ${Math.max(1, -left)} ngày` : left <= 0 ? 'Hạn hôm nay' : `Còn ${left} ngày`
  const tone = it.sla_breached ? 'bad' : left <= 0 ? 'warn' : ''
  const tip = `Đã chờ ${it.waiting_business_days} ngày làm việc trên ${it.sla_days} ngày cho phép${it.due_date ? ` · hạn ${dt(it.due_date, false)}` : ''}`
  return <span className={`ls-due ${tone}`} title={tip}>{text}{it.due_date && <span className="ls-muted font-normal"> · {dt(it.due_date, false)}</span>}</span>
}

export function ReviewQueue() {
  const nav = useNavigate()
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useGet<{ items: QItem[]; total: number; page: number; pages: number }>('/reviews/queue', { page, limit: 20 })
  const { busy, run } = useBusy()
  const [rej, setRej] = useState<QItem | null>(null)
  const [reason, setReason] = useState('')
  const [chg, setChg] = useState<QItem | null>(null)
  async function approve(it: QItem) {
    const r = await run(() => post<{ status: string; approvals: number; needed: number }>(`/items/${it.id}/approve`, {}))
    if (r) { toast.ok(r.status === 'approved' ? `Đã duyệt & xuất bản “${it.title}”` : `Đã ghi nhận (${r.approvals}/${r.needed}) — cần thêm người duyệt`); reload() }
  }
  async function reject() {
    if (!rej || !reason.trim()) return toast.warn('Nhập lý do từ chối')
    const r = await run(() => post(`/items/${rej.id}/reject`, { reason: reason.trim() }), 'Đã từ chối duyệt, mục về nháp')
    if (r !== undefined) { setRej(null); setReason(''); reload() }
  }
  const more = (it: QItem) => [
    { label: 'Xem thay đổi', icon: <GitCompare size={15} />, title: 'Xem phần khác so với bản đã duyệt trước', onClick: () => setChg(it) },
    { label: 'Từ chối…', icon: <XCircle size={15} />, danger: true, disabled: busy, onClick: () => setRej(it) },
  ]
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Cần duyệt" subtitle="Tài liệu đang chờ duyệt. Hạn tính theo ngày làm việc; quản trị viên được tự duyệt tài liệu của mình." />
      <ErrorBox error={error} onRetry={reload} />
      <div className="tbl-wrap ls-table"><table className="tbl"><thead><tr><th>Tiêu đề</th><th>Mức rủi ro</th><th>Hạn duyệt</th><th>Tiến độ duyệt</th><th /></tr></thead><tbody>
        {loading && !data && <tr><td colSpan={5}><Loading /></td></tr>}
        {data && data.items.length === 0 && <tr><td colSpan={5}><Empty text="Hàng đợi trống — không có mục nào chờ duyệt" icon={<ClipboardCheck size={42} strokeWidth={1.4} />} /></td></tr>}
        {data?.items.map((it) => (
          <tr key={it.id}>
            <td className="ls-title-cell" style={{ width: '44%' }}>
              <a className="ls-title" href={`#/items/${it.id}`} onClick={(e) => { e.preventDefault(); nav(`/items/${it.id}`) }}>{it.title}<span className="text-muted font-normal">v{it.version}</span></a>
              <div className="ls-sub">{TYPE_LABEL[it.type] || it.type} · {it.owner?.name}</div></td>
            <td className="whitespace-nowrap">{RISK_PLAIN[it.risk_level] || it.risk_level}</td>
            <td><Due it={it} /></td>
            <td className="whitespace-nowrap">{progress(it)}</td>
            <td className="num"><div className="flex gap-1 justify-end items-center">
              <button className="btn outline sm" disabled={busy || it.approved_by_me} onClick={() => approve(it)}><CheckCircle2 size={13} />{it.approved_by_me ? 'Bạn đã duyệt' : 'Duyệt'}</button>
              <MoreMenu label="" triggerClass="btn ghost sm icon" items={more(it)} /></div></td></tr>))}
      </tbody></table></div>
      <div className="ls-cards" aria-label="Tài liệu chờ duyệt">
        {loading && !data && <Loading />}
        {data && data.items.length === 0 && <Empty text="Hàng đợi trống — không có mục nào chờ duyệt" icon={<ClipboardCheck size={42} strokeWidth={1.4} />} />}
        {data?.items.map((it) => (
          <div key={it.id} className="ls-card !cursor-default">
            <a className="ls-card-title !text-ink no-underline" href={`#/items/${it.id}`} onClick={(e) => { e.preventDefault(); nav(`/items/${it.id}`) }}>{it.title} <span className="text-muted font-normal">v{it.version}</span></a>
            <span className="ls-sub">{TYPE_LABEL[it.type] || it.type} · {it.owner?.name} · rủi ro {(RISK_PLAIN[it.risk_level] || it.risk_level).toLowerCase()}</span>
            <span className="ls-card-meta"><Due it={it} /> · {progress(it)}</span>
            <span className="ls-card-actions">
              <button className="btn outline sm ls-grow" disabled={busy || it.approved_by_me} onClick={() => approve(it)}><CheckCircle2 size={14} />{it.approved_by_me ? 'Bạn đã duyệt' : 'Duyệt'}</button>
              <MoreMenu label="" triggerClass="btn outline sm icon" items={more(it)} />
            </span>
          </div>))}
      </div>
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      {chg && <ChangesModal id={chg.id} title={chg.title} onClose={() => setChg(null)} />}
      {rej && <Modal title={`Từ chối duyệt: ${rej.title}`} size="sm" onClose={() => setRej(null)} footer={<><button className="btn outline" onClick={() => setRej(null)}>Hủy</button><button className="btn danger" disabled={busy} onClick={reject}>Từ chối</button></>}>
        <Field label="Lý do (bắt buộc)"><textarea className="textarea" autoFocus rows={4} value={reason} onChange={(e) => setReason(e.target.value)} /></Field></Modal>}
    </div>
  )
}

export function Tasks() {
  const nav = useNavigate()
  const { data, loading, error, reload } = useGet<{ id: number; item_id: number; due_date: string; status: string; item: { id: number; title: string; type: string; status: string } }[]>('/reviews/tasks')
  return (
    <div className="flex flex-col gap-4 max-w-[1000px]">
      <PageHeader title="Việc của tôi" subtitle="Tài liệu cần xác nhận đã đọc và tài liệu bạn chịu trách nhiệm đến hạn kiểm tra lại" />
      <AcksPendingBlock max={10} />
      <CaptureTasksBlock />
      <ErrorBox error={error} onRetry={reload} />
      {loading && <Loading />}
      {data && data.length === 0 && <div className="ls-empty-line">Bạn không có tài liệu nào đến hạn kiểm tra lại</div>}
      <div className="flex flex-col gap-3">{data?.map((t) => (
        <div key={t.id} className="card !p-4 flex items-center gap-4 cursor-pointer hover:border-brand-500" onClick={() => nav(`/items/${t.item.id}`)}>
          <TypePill t={t.item.type} /><div className="flex-1 font-extrabold truncate">{t.item.title}</div>
          <Pill sm tone={t.status === 'open' ? 'warn' : 'ok'}>{t.status === 'open' ? 'Đang mở' : t.status}</Pill><Pill sm tone="soft">Hạn {dt(t.due_date, false)}</Pill></div>))}</div>
    </div>
  )
}
