import clsx from 'clsx'
import { INCIDENTS_ENABLED } from '../lib/releaseStage'
import { SubmissionList, useSubmissions } from '../components/Submissions'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { BadgeCheck, CheckCircle2, ClipboardCheck, GitCompare, X, XCircle } from 'lucide-react'
import { post, useGet } from '../lib/api'
import { dt, noticeText, noticeType, typeName } from '../lib/format'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import type { Notice } from '../lib/types'
import { AdmEmpty } from '../components/admin/AdmEmpty'
import AdmKpiRow from '../components/admin/AdmKpiRow'
import { isAdmRole } from '../lib/admSkin'
import { Field, Modal, MoreMenu, PageHeader, Pill } from '../components/ui'
import TestToggle from '../components/TestToggle'
import { isTestTitle, useShowTest } from '../lib/testData'
import { ErrorBox, Loading, Pager, TypePill, useBusy } from '../components/shared'
import { itemIdOf, useNotices } from '../store/notices'
import { useAuth } from '../store/auth'
import { confirmDialog, toast } from '../store/ui'
import { ChangesModal } from '../components/Changes'
import { ApproveDialog, BatchApproveDialog } from '../components/ApproveDialog'
import { reviewChanged } from '../lib/docControl'
import CaptureTasksBlock from '../components/capture/CaptureTasksBlock'
import { PageTabs } from '../components/PageTabs'
import { listAiActions } from '../lib/aiActions'
import { AiActionList } from './AiActions'
import { MoreToggle, useShowMore } from '../components/ShowMore'
import { addReason, rejectReasonsFor } from '../lib/reviewReasons'
import PageGoal from '../components/admin/PageGoal'
import ScreeningSlip from '../components/review/ScreeningSlip'

interface QItem { id: number; type: string; data_kind?: string | null; title: string; risk_level: string; owner: { id: number; name: string }; version: number; waiting_business_days: number; sla_days: number; sla_breached: boolean; due_date?: string | null; approvals: number; approvals_needed: number; approved_by_me: boolean; screening?: { status: string; verdict: string | null; verdict_label: string | null; finding_count: number } | null }

/** Dòng nhỏ "AI thấy: ..." cho từng bài ở hàng đợi (AI chỉ gợi ý) */
const aiNote = (it: QItem) => { const s = it.screening; return s && s.status === 'done' && s.verdict_label ? `AI thấy: ${s.verdict_label}${s.verdict === 'fix' && s.finding_count ? ` (${s.finding_count} điểm)` : ''}` : null }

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

interface ReviewOverview {
  pending_items: { id: number; title: string; waiting_business_days: number; overdue: boolean }[]
  due_soon_items: { id: number; title: string }[]
  overdue_review_items: { id: number; title: string }[]
  pending_incidents: { id: number }[]
}

export function ReviewQueue() {
  const nav = useNavigate()
  const role = useAuth((s) => s.user?.role)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiActionsAllowed = isPathReleased('/ai-de-xuat', role, stage, adminPreview)
  const [page, setPage] = useState(1)
  const { data, loading, error, reload } = useGet<{ items: QItem[]; total: number; page: number; pages: number }>('/reviews/queue', { page, limit: 20 })
  const [showTest, setShowTest] = useShowTest()
  const view = data && (showTest ? data : { ...data, items: data.items.filter((x) => !isTestTitle(x.title)) })
  const nTestHidden = data && view ? data.items.length - view.items.length : 0
  // Số liệu đầu trang: chờ duyệt (cùng nguồn với huy hiệu menu) và hạn từ /reviews/overview; bỏ mục thử khi không bật "Hiện dữ liệu thử"
  const qc = useGet<{ count: number; hidden_test: number }>('/reviews/queue/count', { include_test: showTest ? 1 : undefined })
  const ov = useGet<ReviewOverview>('/reviews/overview')
  const ovItems = (ov.data?.pending_items || []).filter((x) => showTest || !isTestTitle(x.title))
  const ovLate = ovItems.filter((x) => x.overdue).length
  const ovOldest = ovItems.reduce((m, x) => Math.max(m, x.waiting_business_days || 0), 0)
  const { reload: qcReload } = qc
  const { reload: ovReload } = ov
  useEffect(() => { if (data) { void qcReload(); void ovReload() } }, [data]) // eslint-disable-line
  const ovInc = ov.data?.pending_incidents.length ?? 0
  const ovSoon = (ov.data?.due_soon_items || []).filter((x) => showTest || !isTestTitle(x.title)).length
  const ovStale = (ov.data?.overdue_review_items || []).filter((x) => showTest || !isTestTitle(x.title)).length
  const { busy, run } = useBusy()
  const [rej, setRej] = useState<QItem | null>(null)
  const [reason, setReason] = useState('')
  const [chg, setChg] = useState<QItem | null>(null)
  // Tab AI đề xuất: việc trợ lý đề xuất chờ người có quyền đồng ý (gắn thẻ, tài liệu soạn từ chỗ thiếu...)
  const [sp] = useSearchParams()
  const aiTab = aiActionsAllowed && sp.get('tab') === 'ai'
  const [aiCount, setAiCount] = useState<number | null>(null)
  useEffect(() => {
    if (!aiActionsAllowed) return
    listAiActions('pending').then((r) => setAiCount(r.filter((x) => x.can_approve).length)).catch(() => undefined)
  }, [aiActionsAllowed])
  // Duyệt lẻ: hộp xác nhận nêu số phiên bản và tóm tắt thay đổi (có ô đóng dấu chính thống)
  const [one, setOne] = useState<QItem | null>(null)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const [batch, setBatch] = useState<'plain' | 'official' | null>(null)
  // % độ đạt chuẩn của quy trình đang chờ duyệt (lấy từ danh sách mục, một lần cho cả hàng đợi)
  const { data: pend } = useGet<{ items: { id: number; compliance_pct?: number }[] }>('/items', { status: 'pending', limit: 100 })
  const pctOf = (id: number) => pend?.items.find((x) => x.id === id)?.compliance_pct ?? null
  const selectable = (view?.items || []).filter((x) => !x.approved_by_me)
  const allOn = selectable.length > 0 && selectable.every((x) => sel.has(x.id))
  const toggle = (id: number) => setSel((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleAll = () => setSel(allOn ? new Set() : new Set(selectable.map((x) => x.id)))
  const picked = (view?.items || []).filter((x) => sel.has(x.id))
  function afterApprove(r: { status: string; approvals: number; needed: number }, official: boolean, title: string) {
    setOne(null)
    toast.ok(r.status === 'approved' ? `Đã duyệt & xuất bản “${title}”${official ? ' (Nguồn chính thống)' : ''}` : `Đã ghi nhận (${r.approvals}/${r.needed}) — cần thêm người duyệt`)
    reload(); reviewChanged()
  }
  async function reject() {
    if (!rej || !reason.trim()) return toast.warn('Nhập lý do từ chối')
    const r = await run(() => post(`/items/${rej.id}/reject`, { reason: reason.trim() }), 'Đã từ chối duyệt, mục về nháp')
    if (r !== undefined) { setRej(null); setReason(''); reload(); reviewChanged() }
  }
  const more = (it: QItem) => [
    { label: 'Duyệt & Đóng dấu Chính thống', icon: <BadgeCheck size={15} />, disabled: busy || it.approved_by_me, onClick: () => setOne(it) },
    { label: 'Xem thay đổi (Diff)', icon: <GitCompare size={15} />, title: 'Xem phần khác so với bản đã duyệt trước', onClick: () => setChg(it) },
    { label: 'Từ chối…', icon: <XCircle size={15} />, danger: true, disabled: busy, onClick: () => setRej(it) },
  ]
  return (
    <div className="flex flex-col gap-4 adm-w-table">
      <PageHeader title="Cần duyệt" subtitle={aiTab ? 'Việc trợ lý AI đề xuất. Chỉ làm khi bạn bấm Đồng ý.' : 'Tài liệu đang chờ duyệt. Hạn tính theo ngày làm việc; có thể Duyệt ngay hoặc Duyệt kèm đóng dấu Chính thống.'} actions={!aiTab && <TestToggle show={showTest} onChange={(v) => { setShowTest(v); setPage(1) }} hidden={nTestHidden} />} />
      <PageGoal id="duyet" />
      {aiActionsAllowed && <PageTabs tabs={[{ to: '/reviews', label: 'Tài liệu', on: !aiTab }, { to: '/reviews?tab=ai', label: aiCount ? `AI đề xuất (${aiCount})` : 'AI đề xuất', on: aiTab }]} />}
      {aiTab ? <AiActionList status="pending" onCount={setAiCount} emptyText="Không có việc AI đề xuất nào chờ bạn đồng ý" /> : <>
      <AdmKpiRow loading={qc.loading && !qc.data} items={qc.data ? [
        { label: 'Chờ duyệt', value: qc.data.count, tone: qc.data.count > 0 ? 'warn' : undefined, sub: qc.data.count > 0 ? 'cần người duyệt' : 'không tồn' },
        { label: 'Quá hạn duyệt', value: ov.data ? ovLate : null, tone: ovLate > 0 ? 'bad' : undefined, sub: ovLate > 0 ? 'quá hạn cho phép' : 'đúng hạn' },
        { label: 'Chờ lâu nhất', value: ov.data ? (!ovItems.length ? '-' : ovOldest ? `${ovOldest} ngày` : 'dưới 1 ngày') : null, sub: ovItems.length ? 'ngày làm việc' : 'không có bài chờ' },
        ...(INCIDENTS_ENABLED ? [{ label: 'Sự cố chờ duyệt', value: ov.data ? ovInc : null, tone: ovInc > 0 ? 'warn' as const : undefined, sub: 'kết luận sự cố', to: ovInc > 0 ? '/incidents' : undefined }] : []),
      ] : []} />
      <ErrorBox error={error} onRetry={reload} />
      {view && view.items.length === 0 && <AdmEmpty icon={<ClipboardCheck />} title="Không còn bài chờ duyệt" hint="Bài gửi duyệt sẽ hiện ở đây, hạn tính theo ngày làm việc. Hiện không có bài nào cần bạn duyệt."
        stats={ov.data ? [{ value: ovSoon, label: 'tài liệu sắp tới hạn rà soát (7 ngày)' }, { value: ovStale, label: 'quá hạn rà soát' }, ...(INCIDENTS_ENABLED ? [{ value: ovInc, label: 'sự cố chờ duyệt kết luận' }] : [])] : undefined}
        hiddenTest={nTestHidden} onShowTest={() => { setShowTest(true); setPage(1) }} />}
      <div className={clsx('tbl-wrap ls-table', view && view.items.length === 0 && 'hidden')}><table className="tbl"><thead><tr><th className="rv-chk"><input type="checkbox" aria-label="Chọn tất cả" checked={allOn} disabled={!selectable.length} onChange={toggleAll} /></th><th>Tiêu đề</th><th>Mức rủi ro</th><th>Hạn duyệt</th><th>Tiến độ duyệt</th><th /></tr></thead><tbody>
        {loading && !data && <tr><td colSpan={6}><Loading /></td></tr>}
        {view?.items.map((it) => (
          <tr key={it.id} className={sel.has(it.id) ? 'rv-on' : undefined}>
            <td className="rv-chk"><input type="checkbox" aria-label={`Chọn “${it.title}”`} checked={sel.has(it.id)} disabled={it.approved_by_me} onChange={() => toggle(it.id)} /></td>
            <td className="ls-title-cell" style={{ width: '44%' }}>
              <a className="ls-title" href={`#/items/${it.id}`} onClick={(e) => { e.preventDefault(); nav(`/items/${it.id}`) }}>{it.title}<span className="text-muted font-normal">v{it.version}</span></a>
              <div className="ls-sub">{typeName(it.type, it.data_kind)} · {it.owner?.name}{it.type === 'sop' && pctOf(it.id) != null && <> · <b className={pctOf(it.id)! < 100 ? 'rv-low' : 'rv-full'}>Đạt chuẩn {pctOf(it.id)}%</b></>}{aiNote(it) && <> · <span data-testid="ai-note">{aiNote(it)}</span></>}</div></td>
            <td className="whitespace-nowrap">{RISK_PLAIN[it.risk_level] || it.risk_level}</td>
            <td><Due it={it} /></td>
            <td className="whitespace-nowrap">{progress(it)}</td>
            <td className="num"><div className="flex gap-1 justify-end items-center">
              <button className="btn outline sm" disabled={busy || it.approved_by_me} onClick={() => setOne(it)}><CheckCircle2 size={13} />{it.approved_by_me ? 'Bạn đã duyệt' : 'Duyệt'}</button>
              <MoreMenu label="" triggerClass="btn ghost sm icon" items={more(it)} /></div></td></tr>))}
      </tbody></table></div>
      <div className={clsx('ls-cards', view && view.items.length === 0 && 'hidden')} aria-label="Tài liệu chờ duyệt">
        {loading && !data && <Loading />}
        {view?.items.map((it) => (
          <div key={it.id} className={`ls-card !cursor-default${sel.has(it.id) ? ' rv-on' : ''}`}>
            <label className="rv-cardchk"><input type="checkbox" checked={sel.has(it.id)} disabled={it.approved_by_me} onChange={() => toggle(it.id)} />Chọn để duyệt cùng lúc</label>
            <a className="ls-card-title !text-ink no-underline" href={`#/items/${it.id}`} onClick={(e) => { e.preventDefault(); nav(`/items/${it.id}`) }}>{it.title} <span className="text-muted font-normal">v{it.version}</span></a>
            <span className="ls-sub">{typeName(it.type, it.data_kind)} · {it.owner?.name} · rủi ro {(RISK_PLAIN[it.risk_level] || it.risk_level).toLowerCase()}{it.type === 'sop' && pctOf(it.id) != null && <> · <b className={pctOf(it.id)! < 100 ? 'rv-low' : 'rv-full'}>đạt chuẩn {pctOf(it.id)}%</b></>}{aiNote(it) && <> · {aiNote(it)}</>}</span>
            <span className="ls-card-meta"><Due it={it} /> · {progress(it)}</span>
            <span className="ls-card-actions">
              <button className="btn outline sm ls-grow" disabled={busy || it.approved_by_me} onClick={() => setOne(it)}><CheckCircle2 size={14} />{it.approved_by_me ? 'Bạn đã duyệt' : 'Duyệt'}</button>
              <MoreMenu label="" triggerClass="btn outline sm icon" items={more(it)} />
            </span>
          </div>))}
      </div>
      {view && view.items.length > 0 && <label className="check ls-cards-all"><input type="checkbox" checked={allOn} onChange={toggleAll} />Chọn tất cả trên trang này</label>}
      {data && <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
      </>}
      {sel.size > 0 && !aiTab && <div aria-hidden style={{ height: 96 }} />}
      {sel.size > 0 && !aiTab && createPortal(
        <div className="rv-bar" role="region" aria-label="Duyệt hàng loạt">
          <span className="rv-bar-n">Đã chọn {sel.size}</span>
          <button className="btn" disabled={busy} onClick={() => setBatch('plain')}><CheckCircle2 size={15} />Duyệt ({sel.size})</button>
          <button className="btn outline" disabled={busy} onClick={() => setBatch('official')}><BadgeCheck size={15} />Duyệt &amp; đóng dấu chính thống ({sel.size})</button>
          <button className="btn ghost icon" aria-label="Bỏ chọn" onClick={() => setSel(new Set())}><X size={16} /></button>
        </div>, document.body)}
      {one && <ApproveDialog id={one.id} title={one.title} onClose={() => setOne(null)} onDone={(r, o) => afterApprove(r, o, one.title)} />}
      {batch && <BatchApproveDialog official={batch === 'official'} rows={picked.map((x) => ({ id: x.id, title: x.title, version: x.version, type: x.type, compliancePct: pctOf(x.id) }))} onClose={() => setBatch(null)} onDone={() => { setBatch(null); setSel(new Set()); reload(); reviewChanged() }} />}
      {chg && <ChangesModal id={chg.id} title={chg.title} onClose={() => setChg(null)} />}
      {rej && <Modal title={`Từ chối duyệt: ${rej.title}`} size="sm" onClose={() => setRej(null)} footer={<><button className="btn outline" onClick={() => setRej(null)}>Hủy</button><button className="btn danger" disabled={busy} onClick={reject}>Từ chối</button></>}>
        <div className="flex flex-col gap-3">
          <ScreeningSlip id={rej.id} onCopyReason={(t) => setReason((prev) => (prev.trim() ? `${prev.trim()}
${t}` : t))} />
          <div>
            <div className="text-xs font-bold text-muted mb-1.5">Chạm để chọn nhanh lý do thường gặp (không cần gõ tay):</div>
            <div className="sop-reasons">
              {rejectReasonsFor(rej.type, rej.data_kind).map((q) => (
                <button key={q} type="button" className="btn outline sm !text-xs" onClick={() => setReason((prev) => addReason(prev, q))}>+ {q}</button>
              ))}
            </div>
          </div>
          <Field label="Lý do trả lại (bắt buộc)"><textarea className="textarea" autoFocus rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Chọn nhanh ở trên hoặc nhập chi tiết điểm cần bổ sung..." /></Field>
        </div>
      </Modal>}
    </div>
  )
}

/** Bài tôi đã gửi duyệt: bài bị trả lại hiện đầu tiên để sửa và gửi lại */
function MySubmissionsBlock() {
  const { data } = useSubmissions()
  const rank = { returned: 0, pending: 1, approved: 2 } as const // bài cần sửa lên đầu, rồi đang chờ, rồi đã duyệt
  const more = useShowMore([...(data?.items ?? [])].sort((a, b) => rank[a.state] - rank[b.state]), 8)
  const adm = isAdmRole(useAuth((s) => s.user?.role))
  if (!data || data.items.length === 0) return null
  if (adm) return (
    <section className="ov-card" aria-label="Bài tôi đã gửi">
      <header className="ov-card-h"><h2>Bài tôi đã gửi{data.counts.returned > 0 && ` · ${data.counts.returned} bài cần sửa`}</h2></header>
      <SubmissionList items={more.shown} />
      <MoreToggle rest={more.rest} all={more.all} onClick={more.toggle} noun="bài" />
    </section>)
  return (
    <section className="flex flex-col gap-2.5" aria-label="Bài tôi đã gửi">
      <h2 className="m-0 text-[1.05em] font-extrabold">Bài tôi đã gửi{data.counts.returned > 0 && <span className="ml-2 text-red-700">· {data.counts.returned} bài cần sửa</span>}</h2>
      <SubmissionList items={more.shown} />
      <MoreToggle rest={more.rest} all={more.all} onClick={more.toggle} noun="bài" />
    </section>)
}

export function Tasks() {
  const nav = useNavigate()
  const role = useAuth((s) => s.user?.role)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const captureAllowed = isPathReleased('/rut-tri-thuc', role, stage, adminPreview)
  const { data, loading, error, reload } = useGet<{ id: number; item_id: number; due_date: string; status: string; item: { id: number; title: string; type: string; data_kind?: string | null; status: string } }[]>('/reviews/tasks')
  const adm = isAdmRole(role)
  const subs = useSubmissions()
  const nSub = subs.data?.items.length ?? 0
  const nDue = data?.length ?? 0
  return (
    <div className={clsx('flex flex-col gap-4', adm ? 'adm-w-read' : 'max-w-[1000px]')}>
      <PageHeader title="Việc của tôi" subtitle="Bài bạn đã gửi và tài liệu bạn chịu trách nhiệm đến hạn kiểm tra lại" />
      {adm && data && subs.data && (nSub + nDue > 0 ? <AdmKpiRow items={[
        { label: 'Bài cần sửa', value: subs.data.counts.returned, tone: subs.data.counts.returned ? 'bad' : undefined },
        { label: 'Bài đang chờ duyệt', value: subs.data.counts.pending },
        { label: 'Đến hạn kiểm tra lại', value: nDue, tone: nDue ? 'warn' : undefined },
        { label: 'Bài đã duyệt', value: subs.data.counts.approved },
      ]} /> : <AdmEmpty title="Bạn không có việc nào đang chờ" hint="Bài bạn gửi duyệt bị trả lại và tài liệu bạn phụ trách đến hạn kiểm tra lại sẽ hiện ở đây." stats={[{ value: subs.data.counts.approved, label: 'bài đã được duyệt' }]} action={{ label: 'Mở kho tri thức', to: '/kho-tri-thuc' }} />)}
      <MySubmissionsBlock />
      {captureAllowed && <CaptureTasksBlock />}
      <ErrorBox error={error} onRetry={reload} />
      {loading && <Loading />}
      {data && data.length === 0 && !adm && <div className="ls-empty-line">Bạn không có tài liệu nào đến hạn kiểm tra lại</div>}
      <div className="flex flex-col gap-3">{data?.map((t) => (
        <div key={t.id} className="card !p-4 flex items-center gap-4 cursor-pointer hover:border-brand-500" onClick={() => nav(`/items/${t.item.id}`)}>
          <TypePill t={t.item.type} kind={t.item.data_kind} /><div className="flex-1 font-extrabold truncate">{t.item.title}</div>
          <Pill sm tone={t.status === 'open' ? 'warn' : 'ok'}>{t.status === 'open' ? 'Đang mở' : t.status}</Pill><Pill sm tone="soft">Hạn {dt(t.due_date, false)}</Pill></div>))}</div>
    </div>
  )
}
