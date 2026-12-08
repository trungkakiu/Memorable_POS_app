import RunbookCrumb from '../components/runbook/RunbookCrumb'
import { usePublishUi } from '../lib/publish'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import {
  Archive, ArrowLeft, Check, CheckCircle2, Clipboard, Download, FileUp, GitCompare, History, Pencil, Play, RotateCcw, Send, SkipForward,
  Bot, Inbox, Paperclip, Tag, Trash2, X, XCircle, AlertTriangle, FlaskConical, Sparkles, RefreshCw, ShieldCheck, BookOpenText, Loader2,
} from 'lucide-react'
import { ApiError, del, deskApi, download, get, patch, post, put, useGet } from '../lib/api'
import { AttachStrip, AttachmentGrid, Uploader } from '../components/Attachments'
import { PreviewModal } from '../components/FileViewer'
import { can } from '../lib/permissions'
import { bytes, cleanPreview, dt, FILE_ICON, RISK_LABEL, SEVERITY_LABEL, SENS_LABEL, TYPE_LABEL, WORK_TYPE } from '../lib/format'
import { levelName } from '../lib/knowledgeLevel'
import type { Attachment, ItemDetail as Item, PromptVar, RelatedItem, RunbookStep } from '../lib/types'
import { Empty, Field, Modal, MoreMenu, Pill, Seg, TabBar } from '../components/ui'
import { ErrorBox, KV, Loading, Md, Section, TagPicker, TierPill, useBusy } from '../components/shared'
import { itemState, StateBadge, tagText } from './ItemsParts'
import { useIsOfficial, useOfficial } from '../components/Knowledge'
import { useAuth } from '../store/auth'
import { undoBulk } from '../lib/bulkItems'
import Switch from '../components/knowledge/Switch'
import { ChangesModal } from '../components/Changes'
import { ApproveDialog } from '../components/ApproveDialog'
import { loadView, saveView } from '../lib/viewState'
import { confirmDialog, toast } from '../store/ui'
import { AckStat } from '../components/AckBanner'
import { ItemFeedbackBar, ReviewNote } from '../components/ItemFeedback'
import { itemWords, useAutoRead } from '../lib/autoRead'
import { PendingVersionBand, RequiredBadge } from '../components/DocBands'
import { addReason, rejectReasonsFor } from '../lib/reviewReasons'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import SopView, { SOP_TABS } from '../components/sop/SopView'
import type { SopTab } from '../components/sop/SopView'
import SopDiff from '../components/sop/SopDiff'
import { ComplianceSheet } from '../components/sop/ComplianceBar'
import { sopFromApi } from '../components/sop/sopModel'
import { sopCompliance } from '../lib/sopCompliance'
import { ackChanged, changeNoteText, reviewChanged } from '../lib/docControl'
import { ModuleCount } from '../components/knowledge/ModuleCount'
import { friendlyName } from '../lib/friendlyName'
import { ScopeChanger } from '../components/knowledge/ScopeChanger'
import { ResubmitDialog, ReturnedBanner } from '../components/Submissions'

const arr = <T,>(v: unknown): T[] => { if (Array.isArray(v)) return v as T[]; if (typeof v === 'string') { try { const x = JSON.parse(v); return Array.isArray(x) ? x : [] } catch { return [] } } return [] }
type Tab = 'content' | 'merged' | 'detail' | 'versions' | 'files' | 'tests' | 'run' | SopTab
const rememberedTab = (): Tab => { const t = loadView<Tab>('itemTab'); return t && t !== 'run' ? t : 'content' }

import BusinessView from '../components/business/BusinessView'

export default function ItemDetail() {
  const pub = usePublishUi()
  const { id } = useParams()
  const nav = useNavigate()
  const user = useAuth((s) => s.user)!
  const { tags: allTags } = useAuth()
  const { data: it, loading, error, reload } = useGet<Item>(`/items/${id}`)
  // ?tab=run&incident=ID (mở từ Trung tâm sự cố): vào thẳng chế độ chạy, lần chạy gắn với sự cố
  const [sp] = useSearchParams()
  const incidentId = Number(sp.get('incident')) || null
  const [tab, setTab] = useState<Tab>(sp.get('tab') === 'run' ? 'run' : sp.get('so-do') === '1' ? 'sop-flow' : rememberedTab())
  const [resub, setResub] = useState(false)
  const [chg, setChg] = useState(false)
  const [viewAtt, setViewAtt] = useState<Attachment | null>(null)
  const pickTab = (t: Tab) => { setTab(t); if (t !== 'run') saveView('itemTab', t) }
  const { busy: busyRun, run } = useBusy()
  const [busy2, setBusy2] = useState(false)
  const busy = busyRun || busy2
  const [reject, setReject] = useState(false)
  const [reason, setReason] = useState('')
  const [tagEdit, setTagEdit] = useState<number[] | null>(null)
  const official = useIsOfficial(Number(id))
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', user.role, stage, adminPreview)
  const [appDlg, setAppDlg] = useState(false)
  const [offDlg, setOffDlg] = useState(false)
  const [offNote, setOffNote] = useState('')

  // Chỉ về tab Nội dung khi chuyển sang mục khác; lần mở đầu giữ tab theo ?tab= (VD mở thẳng chế độ chạy quy trình từ sự cố)
  const shownId = useRef(id)
  useEffect(() => {
    if (shownId.current !== id) { shownId.current = id; setTab(rememberedTab()) }
    void post('/usage-events', { event_type: 'view', item_id: Number(id) }).catch(() => undefined)
  }, [id])

  useAutoRead(it?.status === 'draft' ? null : Number(id), it?.version?.id, itemWords(it)) // tự ghi nhận đã đọc khi mở đủ lâu
  if (loading && !it) return <Loading />
  if (error) return <div className="flex flex-col gap-4"><button className="btn outline w-fit" onClick={() => nav(-1)}><ArrowLeft size={15} />Quay lại</button><ErrorBox error={error} onRetry={reload} /></div>
  if (!it) return null

  const w = can(user.role, 'write'); const mod = can(user.role, 'moderate')
  const act = (path: string, body: unknown, ok: string) => run(async () => { const r = await post(path, body); await reload(); return r }, ok)
  const controlled = !!(it.require_ack || it.ack?.required)
  const canWithdraw = w && (it.owner?.id === user.id || user.role === 'admin')
  async function submit() {
    setBusy2(true)
    try { await post(`/items/${id}/submit`, pub.extra); toast.ok(pub.admin ? 'Đã đăng' : it!.risk_level === 'R1' ? 'Đã xuất bản' : 'Đã gửi duyệt'); reload(); reviewChanged() }
    catch (e) {
      const er = e as ApiError
      // Tài liệu kiểm soát: bản mới chưa ghi "Thay đổi gì" thì mở form sửa để ghi rồi gửi lại
      if (er.status === 422 && er.code === 'sop_incomplete') { toast.warn('Quy trình còn thiếu phần bắt buộc — bổ sung rồi gửi duyệt lại'); nav(`/items/${id}/edit?resubmit=1`) }
      else if (er.status === 422 && controlled && /change_note/.test(er.full)) { toast.warn('Tài liệu kiểm soát: ghi rõ “Thay đổi gì” trước khi gửi duyệt'); nav(`/items/${id}/edit?resubmit=1`) }
      else toast.error(er.full ?? String(e))
    } finally { setBusy2(false) }
  }
  // "Đã đọc x/y" chỉ có nghĩa khi đã có bản hiện hành (tài liệu chưa từng xuất bản thì chưa ai phải đọc)
  const seeAcks = controlled && it.ack?.has_current !== false && !!it.version && (it.owner?.id === user.id || mod || can(user.role, 'audit'))

  // Duyệt luôn hỏi lại (xuất bản ngay, không hoàn tác được) và cho đóng dấu nguồn chính thống, giống hàng đợi Cần duyệt
  function approve() { setAppDlg(true) }
  function approved(r: { status: string; approvals: number; needed: number }, official: boolean) {
    setAppDlg(false)
    if (official) useOfficial.getState().set(Number(id), true)
    // Duyệt xong: tải lại chi tiết, khối "Đã đọc x/y" và số "Cần duyệt" trên thanh bên mà không cần tải lại trang
    toast.ok(r.status === 'approved' ? `Đã duyệt & xuất bản${official ? ' (Nguồn chính thống)' : ''}` : `Đã ghi nhận duyệt (${r.approvals}/${r.needed}) — cần thêm người duyệt khác`)
    void reload(); ackChanged(); reviewChanged()
  }
  async function withdraw() {
    if (!(await confirmDialog('Rút về nháp để sửa', 'Bài sẽ thôi chờ duyệt và quay về bản nháp để bạn sửa. Sửa xong bấm Gửi duyệt lại.', { okText: 'Rút về nháp' }))) return
    await act(`/items/${id}/withdraw`, {}, 'Đã rút về nháp, bạn có thể sửa')
    reviewChanged()
  }
  async function doReject() {
    if (!reason.trim()) return toast.warn('Nhập lý do từ chối')
    const r = await run(() => post(`/items/${id}/reject`, { reason: reason.trim() }), 'Đã từ chối duyệt, mục về nháp')
    if (r !== undefined) { setReject(false); setReason(''); reload(); reviewChanged() }
  }
  async function setOfficial(on: boolean) {
    setBusy2(true)
    try { await post(`/items/${id}/official`, { official: on, note: offNote.trim() || undefined }); useOfficial.getState().set(Number(id), on); toast.ok(on ? 'Đã xác nhận là nguồn chính thống' : 'Đã gỡ xác nhận nguồn chính thống'); setOffDlg(false); reload() }
    catch (e) { const er = e as ApiError; toast.error(er.status === 403 ? 'Chủ sở hữu không tự xác nhận mục của mình. ' : er.status === 409 ? 'Mục chưa ở trạng thái đã duyệt. ' : er.status === 422 ? 'Mục hạn chế không dùng làm nguồn cho AI. ' : er.full) }
    finally { setBusy2(false) }
  }
  async function autoTag(force = false) {
    setBusy2(true)
    try {
      const r = await post<{ status: string; tags?: { name: string; created: boolean }[]; created?: number }>(`/items/${id}/auto-tag`, { wait: true, force })
      if (r.status === 'done') { toast.ok(`AI đã gắn ${r.tags?.length ?? 0} thẻ${r.created ? ` (tạo mới ${r.created})` : ''}: ${(r.tags || []).map((x) => '#' + x.name).join(', ')}`); reload() }
      else if (r.status === 'up_to_date') { if (await confirmDialog('Thẻ AI đã cập nhật', 'Nội dung chưa đổi kể từ lần AI gắn thẻ gần nhất. Vẫn chạy lại?', { okText: 'Chạy lại' })) await autoTag(true) }
      else toast.warn(AUTO_TAG_STATUS[r.status] || `Không gắn thẻ (${r.status})`)
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy2(false) }
  }
  async function archive() { if (await confirmDialog('Lưu trữ tài liệu', 'Mục sẽ bị ẩn khỏi tìm kiếm thông thường. Bạn có thể khôi phục về nháp sau.', { okText: 'Lưu trữ' })) act(`/items/${id}/archive`, {}, 'Đã lưu trữ') }
  async function toggleAi(on: boolean) {
    try {
      const r = await post<{ affected: number; undo_token: string | null }>('/items/bulk', { ids: [Number(id)], action: on ? 'ai_on' : 'ai_off' })
      await reload()
      const t = on ? 'Trợ lý đã dùng lại tài liệu này.' : 'Trợ lý sẽ không dùng tài liệu này nữa. Mọi người vẫn xem được.'
      if (r.undo_token) toast.withAction(t, { label: 'Hoàn tác', onClick: () => void undoBulk(r.undo_token!, reload) }, 12000); else toast.ok(t)
    } catch (e) { toast.error(e) }
  }
  async function saveTags() { const r = await run(() => put(`/items/${id}/tags`, { tags: tagEdit }), 'Đã cập nhật thẻ'); if (r !== undefined) { setTagEdit(null); reload() } }

  const x = (it.detail || {}) as Record<string, any>
  const hasDetail = it.type === 'prompt' || it.type === 'runbook'
  const isSop = it.type === 'sop'
  const sopDetail = isSop ? sopFromApi(it.detail) : null
  // 3 tab đầu luôn hiện; các tab còn lại nằm trong "Thêm"
  const tabs: { v: Tab; l: string }[] = isSop ? [
    ...SOP_TABS, { v: 'files', l: `Tệp (${it.attachments?.length ?? 0})` }, { v: 'merged', l: 'Xem toàn bộ' }, { v: 'versions', l: 'Phiên bản' },
  ] : [
    { v: 'content', l: 'Nội dung' }, { v: 'files', l: `Tệp (${it.attachments?.length ?? 0})` },
    ...(it.type === 'runbook' && can(user.role, 'run') ? [{ v: 'run' as Tab, l: 'Làm theo quy trình' }] : []),
    { v: 'merged', l: 'Xem toàn bộ' }, ...(hasDetail ? [{ v: 'detail' as Tab, l: it.type === 'prompt' ? 'Chi tiết câu lệnh' : 'Chi tiết quy trình' }] : []),
    { v: 'versions', l: 'Phiên bản' },
    ...(it.type === 'prompt' ? [{ v: 'tests' as Tab, l: 'Kiểm thử' }] : []),
  ]

  // Tab đã nhớ có thể không có ở mục này (VD Kiểm thử chỉ có ở câu lệnh): về Nội dung
  const curTab: Tab = tabs.some((t) => t.v === tab) ? tab : tabs[0].v
  const rej = it.status === 'draft' ? it.last_rejection : null

  const emptyDoc = it.content_state?.state === 'empty' && it.type === 'document' && it.status === 'approved'
  // Bài rỗng (không chữ, không tệp đọc được) không mang dấu "Đã duyệt" kiểu bình thường
  const st = emptyDoc ? { label: 'Chưa có nội dung', tone: 'warn' as const } : itemState(it, official)
  const tg = tagText(it.tags, 6)
  // Một nút chính theo trạng thái; mọi thao tác khác vào một menu "⋯"
  const primary =
    w && it.status === 'draft' && rej ? null // bài bị trả lại: chỉ còn một nút "Sửa và gửi lại" ở dải đỏ phía trên
      : w && it.status === 'draft' ? <>{pub.tick}<button className="btn ls-grow" disabled={busy} onClick={() => void submit()}><Send size={15} />{pub.label}</button></>
      : mod && it.status === 'pending' ? <button className="btn ls-grow" disabled={busy} onClick={approve}><CheckCircle2 size={15} />Duyệt</button>
        : w && (it.status === 'approved' || it.status === 'overdue') ? <button className="btn ls-grow" disabled={busy} onClick={() => act(`/items/${id}/renew`, {}, 'Đã gia hạn ngày kiểm tra lại')}><RefreshCw size={15} />Xác nhận còn đúng</button>
          : w && it.status === 'archived' ? <button className="btn ls-grow" disabled={busy} onClick={() => act(`/items/${id}/restore`, {}, 'Đã khôi phục về nháp')}><RotateCcw size={15} />Khôi phục</button>
            : w && it.status === 'pending' ? (canWithdraw ? <button className="btn outline ls-grow" disabled={busy} onClick={() => void withdraw()}><RotateCcw size={15} />Rút về nháp để sửa</button> : null)
              : w ? <button className="btn outline ls-grow" onClick={() => nav(`/items/${id}/edit`)}><Pencil size={15} />Sửa</button> : null
  const editIsPrimary = w && !['draft', 'approved', 'overdue', 'archived'].includes(it.status) && it.status !== 'pending'
  const menu = [
    { label: 'Sửa', icon: <Pencil size={15} />, hidden: !w || editIsPrimary || it.status === 'pending', onClick: () => nav(`/items/${id}/edit`) },
    { label: 'Rút về nháp để sửa', icon: <RotateCcw size={15} />, hidden: !(canWithdraw && it.status === 'pending' && mod), disabled: busy, title: 'Bài đang chờ duyệt bị khóa sửa', onClick: () => void withdraw() },
    { label: 'Từ chối duyệt', icon: <XCircle size={15} />, hidden: !(mod && it.status === 'pending'), danger: true, disabled: busy, onClick: () => setReject(true) },
    { label: 'Xem thay đổi', icon: <GitCompare size={15} />, hidden: !((mod || it.owner?.id === user.id) && it.status === 'pending'), onClick: () => setChg(true) },
    { label: official ? 'Gỡ bản chính thức' : 'Xác nhận bản chính thức', icon: <ShieldCheck size={15} />, hidden: !(mod && it.status === 'approved'), disabled: busy, title: 'AI sẽ ưu tiên và tin cậy bản này', onClick: () => { setOffNote(''); setOffDlg(true) } },
    { label: 'Gán thẻ', icon: <Tag size={15} />, hidden: !w, disabled: it.status === 'pending', title: it.status === 'pending' ? 'Bài đang chờ duyệt nên không đổi thẻ được. Rút về nháp để sửa.' : undefined, onClick: () => setTagEdit((it.tags || []).map((t) => t.id)) },
    { label: 'AI gắn thẻ', icon: <Bot size={15} />, hidden: !aiAllowed || !(w || mod), disabled: busy || (it.status === 'pending' && !mod), title: it.status === 'pending' && !mod ? 'Bài đang chờ duyệt nên không đổi thẻ được. Rút về nháp để sửa.' : undefined, onClick: () => void autoTag() },
    { label: 'So sánh với bài khác', icon: <GitCompare size={15} />, hidden: !aiAllowed || !can(user.role, 'ask') || it.sensitivity_level === 'restricted', onClick: () => nav(`/compare?ids=${id}`) },
    { label: 'Lưu trữ', icon: <Archive size={15} />, hidden: !(w && it.status !== 'archived'), danger: true, onClick: () => void archive() },
  ]
  // Ô thông tin: ô cuối giãn ra lấp hàng, không để ô lẻ một mình
  const kv: { k: string; v: React.ReactNode }[] = [
    { k: 'Lĩnh vực › Nghiệp vụ', v: it.space ? (it.business ? <>{it.space.name} › <Link to={`/nghiep-vu/${it.business.id}`} className="underline font-bold">{it.business.name}</Link></> : it.space.name) : undefined }, { k: 'Chủ sở hữu', v: friendlyName(it.owner?.name) },
    ...(it.effective_knowledge_level != null ? [{ k: 'Cấp kiến thức', v: levelName(it.effective_knowledge_level) }] : []),
    { k: 'Kho tổng', v: <ScopeChanger itemId={Number(id)} scope={(it as { scope?: string | null }).scope} onDone={reload} /> },
    { k: 'Mức duyệt', v: RISK_LABEL[it.risk_level] || it.risk_level },
    { k: 'Hiệu lực từ', v: dt(it.effective_date, false) }, { k: 'Hạn kiểm tra lại', v: dt(it.next_review_date, false) },
    { k: 'Phiên bản', v: it.version ? `v${it.version.number} · ${dt(it.version.edited_at)}` : '—' },
    ...(seeAcks ? [{ k: 'Đã đọc', v: <AckStat itemId={Number(id)} /> }] : []),
  ]

  if (it.data_kind === 'business') return <BusinessView it={it} canWrite={w} onChanged={reload} />

  return (
    <div className="flex flex-col gap-4">
      <button type="button" className="idm-back" onClick={() => nav(-1)}><ArrowLeft size={22} aria-hidden />Quay lại</button>
      {sp.get('from') === 'lo-trinh' && <button className="btn outline sm w-fit" onClick={() => nav('/lo-trinh')}><ArrowLeft size={15} />Quay lại lộ trình</button>}
      <PendingVersionBand it={it} />
      {rej && <ReturnedBanner rej={rej} onResubmit={w ? () => nav(`/items/${id}/edit?resubmit=1`) : it.owner?.id === user.id ? () => setResub(true) : undefined} />}
      {resub && <ResubmitDialog itemId={Number(id)} title={it.title} summary={it.summary} onClose={() => setResub(false)} onDone={() => { setResub(false); reload() }} />}
      <section className="panel">
        <div className="px-5 pt-4 pb-4 flex flex-col gap-3">
          {incidentId
            ? <button className="btn ghost sm w-fit !px-0" onClick={() => nav(`/incidents?open=${incidentId}`)}><ArrowLeft size={15} />Về sự cố #{incidentId}</button>
            : <button className="btn ghost sm w-fit !px-0" onClick={() => nav('/kho-tri-thuc?kho=all&xem=ds')}><ArrowLeft size={15} />Danh sách tài liệu</button>}
          <div className="ls-head">
            <div className="ls-head-main">
              {it.type === 'runbook' && <RunbookCrumb bookId={(it.detail as Record<string, unknown> | undefined)?.book_id} />}
              <h1 className="m-0 text-[22px] font-extrabold leading-snug text-ink">{it.title}</h1>
              {/* Tối đa 2 huy hiệu: trạng thái gộp + (Hạn chế hoặc loại khác "Tài liệu"); thẻ là chữ nhạt */}
              <div className="ls-head-badges">
                <StateBadge {...st} />
                {it.sensitivity_level === 'restricted' ? <StateBadge label={SENS_LABEL.restricted} tone="bad" /> : it.type !== 'document' && <StateBadge label={TYPE_LABEL[it.type] || it.type} tone="info" />}
                {controlled && <RequiredBadge />}
                {(it.ai_excluded || it.ai_blocked_by) && <span className="bk-aioff">Trợ lý không dùng{!it.ai_excluded && it.ai_blocked_by ? ` (${it.ai_blocked_by.label})` : ""}</span>}
                {tg.text && <span className="ls-tags" title={tg.all}>{tg.text}</span>}
              </div>
            </div>
            <div className="ls-head-actions">
              {primary}
              <MoreMenu label="" triggerClass="btn outline icon" items={menu} />
            </div>
          </div>
        </div>
        <div className="px-5 py-4 border-t border-line-soft flex flex-col gap-3">
          <div className="ls-kv">{kv.map((c, i) => (
            <div key={c.k} className="ls-kv-cell" style={{ '--s2': i === kv.length - 1 ? 2 - (kv.length - 1) % 2 : 1, '--s4': i === kv.length - 1 ? 4 - (kv.length - 1) % 4 : 1 } as React.CSSProperties}>
              <span className="k">{c.k}</span><span className="v">{c.v || '—'}</span></div>))}</div>
          {user.role === 'admin' && it.status !== 'archived' && (
            <div className="bk-switch">
              <span><b>Cho trợ lý dùng tài liệu này</b><small>{it.sensitivity_level === 'restricted' ? 'Tài liệu Hạn chế không bao giờ được gửi cho trợ lý, dù công tắc bật.' : it.ai_blocked_by ? `Đang tắt ${it.ai_blocked_by.label}. Bật công tắc ở nhóm đó để trợ lý dùng lại.` : 'Tắt thì mọi người vẫn xem, tìm và tải được, chỉ là trợ lý không dùng để trả lời.'}</small></span>
              <Switch checked={!it.ai_excluded} label="Trợ lý dùng tài liệu này" onChange={(on) => void toggleAi(on)} />
            </div>)}
          {it.summary && <p className="ls-summary"><span className="text-muted font-semibold text-xs mr-2">Tóm tắt</span>{it.summary}</p>}
        </div>
      </section>

      <ReviewNote it={it} />
      <div className="ls-tabs"><TabBar value={curTab} onChange={pickTab} max={tabs.length} options={tabs.map((t) => ({ value: t.v, label: t.l }))} /></div>

      {chg && <ChangesModal id={Number(id)} title={it.title} onClose={() => setChg(false)} />}
      {isSop && mod && it.status === 'pending' && sopDetail && curTab === 'sop-overview' && <ComplianceSheet c={sopCompliance(sopFromApi(it.pending_detail || it.detail))} contradictions={(it.pending_detail ? it.pending_contradictions : it.contradictions) || []} />}
      {isSop && sopDetail && curTab.startsWith('sop-') && (
        <SopView tab={curTab as SopTab} detail={sopDetail} onTab={(t) => pickTab(t)} showCompliance={w || mod}
          meta={{ title: it.title, version: it.version?.number, effective: it.effective_date, owner: friendlyName(it.owner?.name), approver: official || it.status === 'approved' ? 'Đã được kiểm duyệt' : null, official, requireAck: controlled }} autoRun={sp.get('run') === '1' || sp.get('lam-theo') === '1'} startAt={Number(sp.get('buoc')) || undefined} />)}
      {curTab === 'content' && (
        <div className="grid xl:grid-cols-[1fr_380px] gap-5 items-start">
          <div className="flex flex-col gap-4 min-w-0">
            {it.content ? <div className="card"><Md checklist={{ docId: it.id, version: it.version?.number }}>{it.content}</Md></div>
              : (it.attachments?.length ?? 0) > 0
                // Bài trống nhưng có tệp: nội dung thật nằm trong tệp, mở ngay được
                ? <div className="ls-empty-line flex-wrap"><Paperclip size={16} /><span className="flex-1 min-w-[180px]">Nội dung nằm trong tệp đính kèm</span>
                  <button className="btn outline sm" onClick={() => (it.attachments!.length === 1 ? setViewAtt(it.attachments![0]) : setTab('files'))}>{it.attachments!.length === 1 ? 'Mở tệp' : `Xem ${it.attachments!.length} tệp`}</button></div>
                : it.content_state?.state === 'in_files'
                  // Tệp gốc không mở được nhưng còn chữ đã đọc: cho xem trước và đọc cả bài
                  ? <div className="card flex flex-col gap-2"><div className="ls-empty-line flex-wrap"><Paperclip size={16} /><span className="flex-1 min-w-[180px]">Nội dung nằm trong tệp đính kèm; tệp gốc chưa mở được, còn chữ đã đọc từ tệp.</span><button className="btn outline sm" onClick={() => setTab('merged')}>Xem toàn bộ</button></div>{it.content_state.preview && <div className="max-h-[240px] overflow-hidden text-sm"><div className="whitespace-pre-wrap">{cleanPreview(it.content_state.preview)}</div></div>}</div>
                  : <div className="ls-empty-line"><Inbox size={16} />Bài chưa có nội dung và không có tệp đọc được</div>}
            {viewAtt && <PreviewModal src={{ type: 'att', id: viewAtt.id, name: viewAtt.filename, size: viewAtt.filesize }} onClose={() => setViewAtt(null)} />}
            {(it.attachments?.length ?? 0) > 0 && (
              <Section title={`Tệp & ảnh đính kèm (${it.attachments!.length})`} right={<button className="btn outline sm" onClick={() => setTab('files')}>{w ? 'Quản lý tệp' : 'Xem tệp'}</button>}>
                <AttachStrip atts={it.attachments} size={72} max={12} label={false} />
              </Section>)}
          </div>
          <div className="flex flex-col gap-4 min-w-0">
            {it.type === 'prompt' && <PromptRender id={Number(id)} vars={arr<PromptVar>(x.variables)} />}
            <ModuleCount id={Number(id)} />
            <RelatedPanel id={Number(id)} />
          </div>
        </div>)}
      {curTab === 'content' && <ItemFeedbackBar itemId={Number(id)} status={it.status} />}
      {curTab === 'merged' && <Merged id={Number(id)} atts={it.attachments || []} restricted={it.sensitivity_level === 'restricted'} />}
      {curTab === 'detail' && <DetailPane it={it} x={x} />}
      {curTab === 'versions' && <Versions id={Number(id)} canWrite={w && it.status !== 'pending'} locked={it.status === 'pending'} onRestored={reload} />}
      {curTab === 'files' && <Files id={Number(id)} atts={it.attachments || []} canWrite={w && it.status !== 'pending'} locked={w && it.status === 'pending'} onChange={reload} />}
      {curTab === 'tests' && <Tests id={Number(id)} canWrite={w} />}
      {curTab === 'run' && <RunbookRun id={Number(id)} incidentId={incidentId} />}

      {offDlg && (
        <Modal title={official ? 'Gỡ nguồn chính thống' : 'Xác nhận nguồn chính thống'} size="sm" onClose={() => setOffDlg(false)}
          footer={<><button className="btn outline" onClick={() => setOffDlg(false)}>Hủy</button><button className="btn" disabled={busy} onClick={() => void setOfficial(!official)}>{official ? 'Gỡ xác nhận' : 'Xác nhận'}</button></>}>
          <div className="flex flex-col gap-3 text-sm leading-relaxed">
            <p className="m-0">{official ? 'Mục sẽ trở về hạng “đã kiểm duyệt”. AI sẽ không còn ưu tiên mục này trước các nguồn khác.' : 'Khi xác nhận, AI sẽ ưu tiên mục này (và các tệp của nó) hơn các nguồn khác và dùng nó để phân xử khi tài liệu mâu thuẫn. Chỉ xác nhận khi bạn đã đối chiếu với bản gốc.'}</p>
            <p className="m-0 text-muted">Người xác nhận phải khác chủ sở hữu mục; mục phải đã duyệt và không ở mức hạn chế.</p>
            <Field label="Ghi chú (tùy chọn)"><textarea className="textarea" rows={3} maxLength={300} value={offNote} onChange={(e) => setOffNote(e.target.value)} placeholder="Đã đối chiếu với bản ký ngày…" /></Field>
          </div>
        </Modal>)}
      {appDlg && <ApproveDialog id={Number(id)} title={it.title} onClose={() => setAppDlg(false)} onDone={approved} />}
      {reject && (
        <Modal title="Từ chối duyệt, trả mục về nháp" size="sm" onClose={() => setReject(false)} footer={<><button className="btn outline" onClick={() => setReject(false)}>Hủy</button><button className="btn danger" disabled={busy} onClick={doReject}>Từ chối</button></>}>
          <div className="flex flex-col gap-3">
            <div>
              <div className="text-xs font-bold text-muted mb-1.5">Chạm để chọn nhanh lý do thường gặp (không cần gõ tay):</div>
              <div className="sop-reasons">{rejectReasonsFor(it.type, it.data_kind).map((q) => <button key={q} type="button" className="btn outline sm !text-xs" onClick={() => setReason((p) => addReason(p, q))}>+ {q}</button>)}</div>
            </div>
            <Field label="Lý do (bắt buộc)"><textarea className="textarea" autoFocus rows={4} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Chọn nhanh ở trên hoặc nhập chi tiết điểm cần bổ sung…" /></Field>
          </div>
        </Modal>)}
      {tagEdit && (
        <Modal title="Gán thẻ cho mục" size="md" onClose={() => setTagEdit(null)} footer={<><button className="btn outline" onClick={() => setTagEdit(null)}>Hủy</button><button className="btn" disabled={busy} onClick={saveTags}>Lưu thẻ</button></>}>
          <TagPicker all={allTags} value={tagEdit} onChange={setTagEdit} />
        </Modal>)}
    </div>
  )
}

function DetailPane({ it, x }: { it: Item; x: Record<string, any> }) {
  if (it.type === 'prompt') {
    const vars = arr<PromptVar>(x.variables)
    return (
      <div className="grid lg:grid-cols-2 gap-5">
        <Section title="Thông tin"><div className="grid gap-4"><KV k="Mục đích" v={x.purpose} /><KV k="Mô hình đã thử" v={x.model_used} /><KV k="Nhãn phiên bản" v={x.version_label} /><KV k="Hướng dẫn dùng" v={x.usage_guide} /><KV k="Giới hạn" v={x.limitations} /></div></Section>
        <Section title="Ví dụ & biến"><div className="grid gap-4"><KV k="Ví dụ đầu vào" v={x.example_input && <pre className="m-0 whitespace-pre-wrap font-sans">{x.example_input}</pre>} /><KV k="Ví dụ đầu ra" v={x.example_output && <pre className="m-0 whitespace-pre-wrap font-sans">{x.example_output}</pre>} />
          <div><div className="text-[11px] font-bold text-muted mb-2">Biến ({vars.length})</div>
            {vars.length === 0 ? '—' : <div className="flex flex-col gap-1.5">{vars.map((v) => <div key={v.name} className="text-sm"><code className="bg-brand-50 text-brand-fg-strong rounded px-1.5 py-0.5 font-bold">{`{{${v.name}}}`}</code> <Pill sm tone="gray">{v.type || 'string'}</Pill> {v.description}</div>)}</div>}</div></div></Section>
      </div>)
  }
  const steps = arr<RunbookStep>(x.steps)
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Section title="Thông tin sự cố"><div className="grid gap-4">
        <KV k="Hệ thống bị ảnh hưởng" v={x.affected_system} /><KV k="Mức độ nghiêm trọng" v={x.severity_level && <Pill sm tone={x.severity_level === 'critical' || x.severity_level === 'high' ? 'bad' : 'warn'}>{SEVERITY_LABEL[x.severity_level] || x.severity_level}</Pill>} />
        <KV k="Triệu chứng" v={x.symptom} /><KV k="Điều kiện tiên quyết" v={x.prerequisites} /><KV k="Liên hệ leo thang" v={x.contact_info} />
        <KV k="Cách xác minh" v={x.verification} /><KV k="Cách hoàn tác" v={x.rollback} /></div></Section>
      <Section title={`Các bước xử lý (${steps.length})`}>
        {steps.length === 0 ? <Empty text="Chưa có bước nào" /> : <ol className="m-0 pl-0 list-none flex flex-col gap-3">{steps.map((s, i) => (
          <li key={i} className={clsx('flex gap-3 p-3 rounded-lg border-[1.5px]', s.dangerous ? 'border-red-300 bg-red-50' : 'border-line')}>
            <span className="w-8 h-8 shrink-0 rounded-md bg-brand-600 text-white font-black grid place-items-center">{i + 1}</span>
            <div><div className="font-bold">{s.action} {s.dangerous && <Pill sm tone="bad"><AlertTriangle size={11} />Nguy hiểm</Pill>}</div><div className="text-sm text-muted">Mong đợi: {s.expected}</div></div></li>))}</ol>}
      </Section>
    </div>)
}

function PromptRender({ id, vars }: { id: number; vars: PromptVar[] }) {
  const [vals, setVals] = useState<Record<string, string | boolean>>({})
  const [out, setOut] = useState<{ text: string; missing_variables: string[]; version: number } | null>(null)
  const { busy, run } = useBusy()
  async function render() {
    const values: Record<string, unknown> = {}
    vars.forEach((v) => { const raw = vals[v.name]; if (raw === undefined || raw === '') return; values[v.name] = v.type === 'number' ? Number(raw) : v.type === 'boolean' ? !!raw : raw })
    const r = await run(() => post<NonNullable<typeof out>>(`/items/${id}/prompt/render`, { values }))
    if (r) setOut(r)
  }
  async function copy() {
    if (!out) return
    await navigator.clipboard.writeText(out.text); toast.ok('Đã sao chép câu lệnh')
    void post('/usage-events', { event_type: 'copy_prompt', item_id: id }).catch(() => undefined)
  }
  return (
    <Section title="Điền biến & sao chép">
      <div className="flex flex-col gap-3">
        {vars.length === 0 && <div className="text-muted text-sm">Câu lệnh này không có biến cần điền.</div>}
        {vars.map((v) => (
          <Field key={v.name} label={`${v.name}${v.type ? ` (${v.type})` : ''}`} hint={v.description}>
            {v.type === 'boolean' ? <label className="check"><input type="checkbox" checked={!!vals[v.name]} onChange={(e) => setVals({ ...vals, [v.name]: e.target.checked })} />Đúng</label>
              : v.type === 'text' ? <textarea className="textarea" rows={3} placeholder={v.example} value={String(vals[v.name] ?? '')} onChange={(e) => setVals({ ...vals, [v.name]: e.target.value })} />
                : <input className="input" type={v.type === 'number' ? 'number' : 'text'} placeholder={v.example} value={String(vals[v.name] ?? '')} onChange={(e) => setVals({ ...vals, [v.name]: e.target.value })} />}
          </Field>))}
        <button className="btn" disabled={busy} onClick={render}><Play size={14} />Tạo câu lệnh hoàn chỉnh</button>
        {out && (
          <div className="border-[1.5px] border-brand-300 rounded-lg bg-brand-50 p-3">
            {out.missing_variables.length > 0 && <div className="text-amber-700 text-sm font-semibold mb-2">Thiếu biến: {out.missing_variables.join(', ')}</div>}
            <pre className="m-0 whitespace-pre-wrap font-sans text-sm max-h-72 overflow-auto">{out.text}</pre>
            <button className="btn sm mt-3" onClick={copy}><Clipboard size={13} />Sao chép</button>
          </div>)}
      </div>
    </Section>)
}

function Versions({ id, canWrite, locked, onRestored }: { id: number; canWrite: boolean; locked?: boolean; onRestored: () => void }) {
  const { data, loading, error, reload } = useGet<{ current_version_id: number; versions: { id: number; version_number: number; edited_by: number; edited_at: string; change_note?: string; content_hash: string; editor?: { id: number; name: string } | null; approved_at?: string | null }[] }>(`/items/${id}/versions`)
  const [view, setView] = useState<any>(null)
  const [cmp, setCmp] = useState<{ from: number; to: number } | null>(null)
  const [diff, setDiff] = useState<any>(null)
  const { busy, run } = useBusy()
  if (loading) return <Loading />
  if (error) return <ErrorBox error={error} onRetry={reload} />
  const vs = data?.versions || []
  const nums = vs.map((v) => v.version_number).sort((a, b) => a - b)
  // Chưa chọn thì mặc định 2 bản mới nhất: bấm So sánh được ngay
  const sel = cmp ?? (nums.length >= 2 ? { from: nums[nums.length - 2], to: nums[nums.length - 1] } : null)
  async function open(n: number) { const r = await run(() => get(`/items/${id}/versions/${n}`)); if (r) setView(r) }
  async function compare() { if (!sel) return; const r = await run(() => get(`/items/${id}/compare`, sel)); if (r) setDiff(r) }
  async function restore(n: number) {
    if (!(await confirmDialog(`Khôi phục về v${n}?`, `Em sẽ tạo phiên bản mới có nội dung y hệt v${n}, thay vì bản đang dùng. Phiên bản mới phải qua duyệt lại. Các phiên bản cũ vẫn được giữ.`, { danger: true, okText: `Khôi phục về v${n}` }))) return
    const r = await run(() => post(`/items/${id}/versions/${n}/restore`, {}), `Đã khôi phục v${n} thành phiên bản mới`); if (r) { reload(); onRestored() }
  }
  return (
    <div className="flex flex-col gap-5">
      <Section title="Lịch sử phiên bản" right={nums.length >= 2 && (
        <div className="flex items-center gap-2"><GitCompare size={16} />
          <select className="select !w-24 !py-1.5" value={sel?.from ?? ''} onChange={(e) => setCmp({ from: Number(e.target.value), to: sel?.to ?? nums[nums.length - 1] })}><option value="">Từ</option>{nums.map((n) => <option key={n} value={n}>v{n}</option>)}</select>→
          <select className="select !w-24 !py-1.5" value={sel?.to ?? ''} onChange={(e) => setCmp({ from: sel?.from ?? nums[0], to: Number(e.target.value) })}><option value="">Đến</option>{nums.map((n) => <option key={n} value={n}>v{n}</option>)}</select>
          <button className="btn sm" disabled={!sel?.from || !sel?.to || busy} onClick={compare}>So sánh</button></div>)}>
        {locked && <div className="text-sm text-muted mb-2">Bài đang chờ duyệt nên không khôi phục được. Rút về nháp trước nếu cần.</div>}
        <ul className="sm:hidden flex flex-col gap-2 m-0 p-0 list-none" aria-label="Lịch sử phiên bản">
          {vs.map((v) => (
            <li key={v.id} className="rounded-lg border border-line p-3 flex flex-col gap-1.5">
              <div className="flex items-center gap-2"><b>v{v.version_number}</b>{v.id === data?.current_version_id && <Pill sm tone="ok">Hiện hành</Pill>}<span className="text-xs text-muted ml-auto">{v.approved_at ? `Duyệt ${dt(v.approved_at)}` : 'Chưa duyệt'}</span></div>
              <div className="text-sm">{friendlyName(v.editor?.name) || '—'} <span className="text-xs text-muted">· {dt(v.edited_at)}</span></div>
              <div className="text-sm text-muted">{changeNoteText(v.change_note) || '—'}</div>
              <div className="flex gap-2"><button className="btn outline sm" onClick={() => open(v.version_number)}><History size={13} />Xem</button>
                {canWrite && v.id !== data?.current_version_id && <button className="btn ghost sm !text-red-700" onClick={() => restore(v.version_number)}><RotateCcw size={13} />Khôi phục</button>}</div>
            </li>))}
        </ul>
        <div className="tbl-wrap max-h-[420px] max-sm:hidden"><table className="tbl"><thead><tr><th>Phiên bản</th><th>Người sửa</th><th>Duyệt lúc</th><th>Thay đổi gì</th><th /></tr></thead><tbody>
          {vs.map((v) => (
            <tr key={v.id}><td className="font-bold">v{v.version_number} {v.id === data?.current_version_id && <Pill sm tone="ok">Hiện hành</Pill>}</td><td><div className="whitespace-nowrap">{friendlyName(v.editor?.name) || '—'}</div><div className="text-xs text-muted whitespace-nowrap">{dt(v.edited_at)}</div></td><td className="whitespace-nowrap">{v.approved_at ? dt(v.approved_at) : <span className="text-muted">Chưa duyệt</span>}</td><td>{changeNoteText(v.change_note) || '—'}</td>
              <td className="num"><div className="flex gap-1 justify-end items-center"><button className="btn outline sm" onClick={() => open(v.version_number)}><History size={13} />Xem</button>
                {canWrite && v.id !== data?.current_version_id && <button className="btn ghost sm !text-red-700 ml-8 sm:ml-12 border-l border-line !pl-3" title={`Tạo phiên bản mới từ v${v.version_number} (sẽ hỏi lại)`} onClick={() => restore(v.version_number)}><RotateCcw size={13} />Khôi phục</button>}</div></td></tr>))}
        </tbody></table></div>
      </Section>
      {diff && (
        <Section title={`So sánh v${diff.from} → v${diff.to}`} right={<span className="flex gap-2"><Pill sm tone="ok">+{diff.added}</Pill><Pill sm tone="bad">−{diff.removed}</Pill><button className="btn ghost sm" onClick={() => setDiff(null)}><X size={14} /></button></span>}>
          {diff.sop && <SopDiff diff={diff.sop} />}
          {diff.truncated && !diff.sop && <div className="text-amber-700 text-sm mb-2 font-semibold">Kết quả đã bị cắt bớt do quá dài.</div>}
          {!diff.sop && <div className="font-mono text-[13px] border-[1.5px] border-line rounded-lg overflow-auto max-h-[480px]">
            {diff.changes.map((c: { type: string; text: string }, i: number) => (
              <div key={i} className={clsx('px-3 py-0.5 whitespace-pre-wrap', c.type === 'added' && 'bg-green-100 text-green-900', c.type === 'removed' && 'bg-red-100 text-red-900 line-through decoration-red-300')}>
                <span className="inline-block w-5 opacity-60">{c.type === 'added' ? '+' : c.type === 'removed' ? '−' : ' '}</span>{c.text}</div>))}
          </div>}
        </Section>)}
      {view && (
        <Modal title={`Phiên bản v${view.version_number}`} size="lg" onClose={() => setView(null)}>
          <div className="text-sm text-muted mb-3">{friendlyName(view.editor?.name)} · {dt(view.edited_at)} {view.change_note && `· ${changeNoteText(view.change_note)}`}</div>
          <div className="border-[1.5px] border-line rounded-lg p-4"><Md>{view.content || ''}</Md></div>
        </Modal>)}
    </div>
  )
}

function Files({ id, atts, canWrite, locked, onChange }: { id: number; atts: Attachment[]; canWrite: boolean; locked?: boolean; onChange: () => void }) {
  // tệp mới tải lên được đọc ở nền: tự làm mới đến khi xong
  const waiting = atts.some((a) => a.ingest_status === 'pending' || a.ingest_status === 'processing')
  useEffect(() => { if (!waiting) return; const t = setInterval(onChange, 5000); return () => clearInterval(t) }, [waiting, onChange])
  return (
    <div className="flex flex-col gap-4">
      {locked && <div className="card !py-3 text-sm text-muted" role="note">Bài đang chờ duyệt nên không thêm hay xóa tệp được. Bấm <b>Rút về nháp để sửa</b> rồi gửi duyệt lại.</div>}
      {canWrite && <Section title="Tải tệp & ảnh lên"><Uploader itemId={id} onUploaded={onChange} /></Section>}
      <Section title={`Tệp đính kèm (${atts.length})`} right={<span className="text-xs text-muted">Ảnh: bấm để phóng to · nút MD để chèn vào nội dung</span>}>
        <AttachmentGrid atts={atts} canWrite={canWrite} onChange={onChange} />
      </Section>
    </div>)
}

function Tests({ id, canWrite }: { id: number; canWrite: boolean }) {
  const tests = useGet<{ id: number; test_name: string; input_sample?: string; criteria_type: string; criteria: string }[]>(`/items/${id}/tests`)
  const matrix = useGet<{ versions: number[]; tests: { id: number; test_name: string; results: Record<string, { result: string; model_used: string; tester: string; tested_at: string }> }[] }>(`/items/${id}/test-matrix`)
  const { busy, run } = useBusy()
  const [add, setAdd] = useState(false)
  const [nt, setNt] = useState({ test_name: '', input_sample: '', criteria_type: 'pattern', criteria: '' })
  const [manual, setManual] = useState<number | null>(null)
  const [mr, setMr] = useState({ model_used: '', output_text: '', result: 'pass' })
  const [aiRes, setAiRes] = useState<any>(null)
  const reloadAll = () => { tests.reload(); matrix.reload() }

  async function create() {
    if (!nt.test_name.trim() || !nt.criteria.trim()) return toast.warn('Nhập tên ca và tiêu chí')
    const r = await run(() => post(`/items/${id}/tests`, { ...nt, input_sample: nt.input_sample || undefined }), 'Đã thêm ca kiểm thử')
    if (r) { setAdd(false); setNt({ test_name: '', input_sample: '', criteria_type: 'pattern', criteria: '' }); reloadAll() }
  }
  async function recordManual() {
    if (!mr.model_used.trim() || !mr.output_text.trim()) return toast.warn('Nhập mô hình và kết quả đầu ra')
    const r = await run(() => post(`/tests/${manual}/runs`, mr), 'Đã ghi kết quả')
    if (r) { setManual(null); setMr({ model_used: '', output_text: '', result: 'pass' }); reloadAll() }
  }
  async function aiRun() { const r = await run(() => post('/ai/prompt-tests/run', { item_id: id })); if (r) { setAiRes(r); matrix.reload() } }
  async function rm(tid: number) { if (await confirmDialog('Xóa ca kiểm thử', 'Xóa ca kiểm thử này cùng kết quả đã chạy?', { danger: true, okText: 'Xóa' })) { await run(() => del(`/tests/${tid}`), 'Đã xóa'); reloadAll() } }
  const crit: Record<string, string> = { checklist: 'Danh sách kiểm', pattern: 'Mẫu chuỗi (mỗi dòng 1 chuỗi cần có)', manual: 'Chấm tay' }

  return (
    <div className="flex flex-col gap-5">
      <Section title="Ca kiểm thử" right={canWrite && <div className="flex gap-2"><button className="btn outline" disabled={busy} onClick={aiRun}><Sparkles size={15} />Chạy & chấm bằng AI</button><button className="btn" onClick={() => setAdd(true)}>Thêm ca</button></div>}>
        {tests.loading ? <Loading /> : tests.error ? <ErrorBox error={tests.error} onRetry={tests.reload} /> : !tests.data?.length ? <Empty text="Chưa có ca kiểm thử" icon={<FlaskConical size={40} strokeWidth={1.4} />} /> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Tên ca</th><th>Đầu vào mẫu</th><th>Loại tiêu chí</th><th>Tiêu chí</th><th /></tr></thead><tbody>
            {tests.data.map((t) => (<tr key={t.id}><td className="font-bold">{t.test_name}</td><td className="font-mono text-xs"><div className="max-w-[220px] truncate">{t.input_sample || '—'}</div></td><td><Pill sm tone="soft">{crit[t.criteria_type] || t.criteria_type}</Pill></td><td className="max-w-[260px] whitespace-pre-wrap text-xs">{t.criteria}</td>
              <td className="num"><div className="flex gap-1 justify-end">{canWrite && <button className="btn outline sm" onClick={() => setManual(t.id)}>Ghi kết quả</button>}{canWrite && <button className="btn ghost icon" onClick={() => rm(t.id)}><Trash2 size={15} /></button>}</div></td></tr>))}
          </tbody></table></div>)}
      </Section>
      <Section title="Bảng đạt / không đạt theo phiên bản">
        {!matrix.data?.tests.length ? <Empty text="Chưa có kết quả chạy" /> : (
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Ca kiểm thử</th>{matrix.data.versions.map((v) => <th key={v} className="center">v{v}</th>)}</tr></thead><tbody>
            {matrix.data.tests.map((t) => (<tr key={t.id}><td className="font-bold">{t.test_name}</td>{matrix.data!.versions.map((v) => { const r = t.results[String(v)]; return (
              <td key={v} className="center">{r ? <span title={`${r.model_used} · ${r.tester} · ${dt(r.tested_at)}`}><Pill sm tone={r.result === 'pass' ? 'ok' : 'bad'}>{r.result === 'pass' ? <Check size={11} /> : <X size={11} />}{r.result === 'pass' ? 'Đạt' : 'Không'}</Pill></span> : <span className="text-muted">—</span>}</td>) })}</tr>))}
          </tbody></table></div>)}
      </Section>
      {add && <Modal title="Thêm ca kiểm thử" onClose={() => setAdd(false)} footer={<><button className="btn outline" onClick={() => setAdd(false)}>Hủy</button><button className="btn" disabled={busy} onClick={create}>Thêm</button></>}>
        <div className="grid gap-4">
          <Field label="Tên ca *"><input className="input" value={nt.test_name} onChange={(e) => setNt({ ...nt, test_name: e.target.value })} /></Field>
          <Field label="Đầu vào mẫu (JSON giá trị biến)" hint='Ví dụ: {"van_ban":"Xin chào"}'><textarea className="textarea font-mono text-xs" value={nt.input_sample} onChange={(e) => setNt({ ...nt, input_sample: e.target.value })} /></Field>
          <Field label="Loại tiêu chí"><select className="select" value={nt.criteria_type} onChange={(e) => setNt({ ...nt, criteria_type: e.target.value })}>{Object.entries(crit).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Tiêu chí *"><textarea className="textarea" rows={3} value={nt.criteria} onChange={(e) => setNt({ ...nt, criteria: e.target.value })} /></Field>
        </div></Modal>}
      {manual != null && <Modal title="Ghi kết quả chạy thủ công" onClose={() => setManual(null)} footer={<><button className="btn outline" onClick={() => setManual(null)}>Hủy</button><button className="btn" disabled={busy} onClick={recordManual}>Ghi nhận</button></>}>
        <div className="grid gap-4">
          <Field label="Mô hình đã dùng *"><input className="input" value={mr.model_used} onChange={(e) => setMr({ ...mr, model_used: e.target.value })} /></Field>
          <Field label="Kết quả đầu ra *"><textarea className="textarea" rows={5} value={mr.output_text} onChange={(e) => setMr({ ...mr, output_text: e.target.value })} /></Field>
          <Field label="Đánh giá"><Seg sm value={mr.result as 'pass' | 'fail'} onChange={(v) => setMr({ ...mr, result: v })} options={[{ value: 'pass', label: 'Đạt' }, { value: 'fail', label: 'Không đạt' }]} /></Field>
        </div></Modal>}
      {aiRes && <Modal title={`Kết quả AI chấm · phiên bản v${aiRes.version}`} onClose={() => setAiRes(null)} footer={<button className="btn" onClick={() => setAiRes(null)}>Đóng</button>}>
        <div className="flex flex-col gap-2">{aiRes.results.map((r: any) => (
          <div key={r.test_id} className="p-3 rounded-lg border border-line flex items-start gap-3"><Pill sm tone={r.result === 'pass' ? 'ok' : r.result === 'fail' ? 'bad' : 'gray'}>{r.result === 'pass' ? 'Đạt' : r.result === 'fail' ? 'Không đạt' : 'Bỏ qua'}</Pill>
            <div><div className="font-bold">{r.test_name}</div><div className="text-sm text-muted">{r.detail}</div></div></div>))}</div></Modal>}
    </div>)
}

interface RunData { run_id: number; started_at: string; steps: { index: number; action: string; expected: string; dangerous: boolean }[]; verification?: string; rollback?: string }
function RunbookRun({ id, incidentId }: { id: number; incidentId?: number | null }) {
  const nav = useNavigate()
  const [rn, setRn] = useState<RunData | null>(null)
  const [state, setState] = useState<Record<number, 'done' | 'skipped' | 'failed'>>({})
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [finished, setFinished] = useState<{ duration_minutes: number | null } | null>(null)
  const { busy, run } = useBusy()
  async function start() {
    const r = await run(() => post<RunData>(`/items/${id}/runs`, incidentId ? { incident_id: incidentId } : {})); if (r) { setRn(r); setState({}); setNotes({}); setFinished(null); void post('/usage-events', { event_type: 'run_runbook', item_id: id }).catch(() => undefined) }
  }
  async function mark(step: RunData['steps'][number], st: 'done' | 'skipped' | 'failed') {
    let confirmed = false
    if (step.dangerous && st === 'done') {
      if (!(await confirmDialog('Bước nguy hiểm', `Bước “${step.action}” được đánh dấu NGUY HIỂM. Bạn xác nhận đã hiểu rủi ro và thực hiện?`, { danger: true, okText: 'Tôi xác nhận' }))) return
      confirmed = true
    }
    const r = await run(() => patch(`/runs/${rn!.run_id}`, { step_index: step.index, step_status: st, confirmed_dangerous: confirmed || undefined, note: notes[step.index] || undefined }))
    if (r !== undefined) setState((p) => ({ ...p, [step.index]: st }))
  }
  async function finish() {
    const r = await run(() => patch<{ duration_minutes: number | null }>(`/runs/${rn!.run_id}`, { finish: true }), 'Đã kết thúc lần chạy'); if (r) setFinished(r)
  }
  const incidentBar = incidentId ? (
    <div className="rounded-lg bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2.5 mb-3 flex items-center gap-2 flex-wrap text-sm">
      <AlertTriangle size={16} className="shrink-0" /><span className="flex-1">Lần chạy này gắn với <b>sự cố #{incidentId}</b>: từng bước được ghi vào dòng thời gian của sự cố.</span>
      <button className="btn outline sm" onClick={() => nav(`/incidents?open=${incidentId}`)}>Về sự cố</button></div>) : null
  if (!rn) return (
    <Section title="Làm theo quy trình khi xử lý sự cố">{incidentBar}
      <div className="empty"><Play size={40} strokeWidth={1.4} /><div>Bắt đầu một lần chạy để ghi lại từng bước đã làm (có tính thời gian xử lý).</div><button className="btn lg" disabled={busy} onClick={start}><Play size={16} />Bắt đầu chạy</button></div>
    </Section>)
  const done = Object.keys(state).length
  return (
    <Section title={`Đang chạy #${rn.run_id}`} right={<div className="flex items-center gap-3"><Pill tone="soft">{done}/{rn.steps.length} bước</Pill>
      {!finished && <button className="btn success" disabled={busy} onClick={finish}><Check size={15} />Kết thúc</button>}{finished && <button className="btn outline" onClick={start}>Chạy lại</button>}</div>}>
      {incidentBar}
      <div className="progress mb-4"><i style={{ width: `${(done / Math.max(1, rn.steps.length)) * 100}%` }} /></div>
      {finished && <div className="rounded-lg bg-green-50 border border-green-200 text-green-900 p-3 mb-4 font-semibold flex items-center gap-3 flex-wrap"><span className="flex-1">Hoàn tất. Thời gian xử lý: {finished.duration_minutes != null ? `${finished.duration_minutes} phút` : 'chưa xác định'}.</span>{incidentId && <button className="btn sm" onClick={() => nav(`/incidents?open=${incidentId}`)}>Về sự cố để đóng</button>}</div>}
      <div className="flex flex-col gap-3">
        {rn.steps.map((s) => { const st = state[s.index]; return (
          <div key={s.index} className={clsx('p-4 rounded-lg border-[1.5px]', s.dangerous ? 'border-red-300 bg-red-50/60' : 'border-line', st === 'done' && '!border-green-400 !bg-green-50', st === 'failed' && '!border-red-400 !bg-red-100')}>
            <div className="flex items-start gap-3">
              <span className="w-8 h-8 shrink-0 rounded-md bg-brand-600 text-white font-black grid place-items-center">{s.index + 1}</span>
              <div className="flex-1"><div className="font-bold">{s.action} {s.dangerous && <Pill sm tone="bad"><AlertTriangle size={11} />Nguy hiểm</Pill>}</div><div className="text-sm text-muted">Mong đợi: {s.expected}</div></div>
              {st && <Pill sm tone={st === 'done' ? 'ok' : st === 'failed' ? 'bad' : 'gray'}>{st === 'done' ? 'Đã làm' : st === 'failed' ? 'Thất bại' : 'Bỏ qua'}</Pill>}
            </div>
            {!finished && <div className="flex gap-2 mt-3 pl-11 flex-wrap items-center">
              <input className="input !w-64 !py-1.5" placeholder="Ghi chú (tùy chọn)" value={notes[s.index] || ''} onChange={(e) => setNotes({ ...notes, [s.index]: e.target.value })} />
              <button className="btn success sm" disabled={busy} onClick={() => mark(s, 'done')}><Check size={13} />Đã làm</button>
              <button className="btn outline sm" disabled={busy} onClick={() => mark(s, 'skipped')}><SkipForward size={13} />Bỏ qua</button>
              <button className="btn danger sm" disabled={busy} onClick={() => mark(s, 'failed')}><X size={13} />Thất bại</button></div>}
          </div>) })}
      </div>
      {(rn.verification || rn.rollback) && <div className="grid md:grid-cols-2 gap-4 mt-5">
        {rn.verification && <div className="p-3 rounded-lg bg-brand-50 border border-brand-100"><b>Xác minh đã khỏi:</b><div className="text-sm mt-1">{rn.verification}</div></div>}
        {rn.rollback && <div className="p-3 rounded-lg bg-amber-50 border border-amber-200"><b>Hoàn tác nếu làm sai:</b><div className="text-sm mt-1">{rn.rollback}</div></div>}</div>}
    </Section>)
}
void WORK_TYPE; void ApiError; void deskApi

function Merged({ id, atts, restricted }: { id: number; atts: Attachment[]; restricted: boolean }) {
  const [withAtt, setWithAtt] = useState(true)
  const { data, loading, error, reload } = useGet<{ markdown: string; title: string }>(`/items/${id}/markdown`, { attachments: withAtt })
  return (
    <Section title="Xem toàn bộ: bài viết và chữ trong từng tệp" right={<div className="flex gap-2 items-center"><label className="check text-sm"><input type="checkbox" checked={withAtt} onChange={(e) => setWithAtt(e.target.checked)} />Kèm nội dung tệp ({atts.length})</label>
      <button className="btn outline sm" disabled={!data} onClick={() => { void navigator.clipboard.writeText(data!.markdown); toast.ok('Đã sao chép Markdown') }}><Clipboard size={13} />Sao chép</button></div>}>
      <p className="m-0 mb-3 text-xs text-muted flex items-center gap-1.5"><BookOpenText size={14} />{restricted ? 'Tài liệu mức Hạn chế: bản gộp này chỉ để xem, không bao giờ gửi cho AI.' : 'Đây chính là văn bản mà AI đọc cho mục này: mỗi nguồn được tách riêng, ghi rõ hạng tin cậy và chữ nào do AI đọc chưa kiểm chứng.'}</p>
      {loading && !data ? <Loading /> : error ? <ErrorBox error={error} onRetry={reload} /> : data ? <div className="border border-line rounded-lg p-5 bg-card max-h-[68vh] overflow-auto"><Md>{data.markdown}</Md></div> : null}
    </Section>)
}

const AUTO_TAG_STATUS: Record<string, string> = { disabled: 'Quản trị đã tắt tính năng AI tự gắn thẻ', not_taggable: 'Mục nháp, hạn chế hoặc đã lưu trữ không gửi cho AI', no_content: 'Mục quá ít nội dung để gắn thẻ', missing: 'Không tìm thấy mục' }

/** Tài liệu liên quan: chung thẻ (kể cả khác nhóm) và gần nghĩa nội dung */
function RelatedPanel({ id }: { id: number }) {
  const nav = useNavigate()
  const { data, loading, error } = useGet<{ related: RelatedItem[] }>(`/items/${id}/related`, { limit: 8 })
  if (error?.status === 404) return null
  if (data && !data.related.length) return <div className="ls-empty-line"><Inbox size={16} />Chưa có tài liệu liên quan</div>
  return (
    <Section title="Tài liệu liên quan" right={data && <span className="text-xs text-muted">{data.related.length} mục</span>}>
      {loading && !data ? <Loading /> : error ? <ErrorBox error={error} /> : !data ? null : (
        <div className="flex flex-col gap-2.5">{data.related.map((r) => (
          <button key={r.id} className="text-left border border-line rounded-lg p-3 bg-card hover:border-brand-300 hover:bg-brand-50 cursor-pointer flex flex-col gap-1.5" onClick={() => nav(`/items/${r.id}`)}>
            <div className="flex items-start gap-2"><b className="flex-1 leading-snug text-brand-fg-strong">{r.title}</b><TierPill tier={r.tier} /></div>
            {r.shared_tags.length > 0 && <div className="ls-sub ls-tags">{r.shared_tags.map((t) => `${t.kind === 'category' ? '' : '#'}${t.name}`).join(', ')}</div>}
          </button>))}</div>)}
    </Section>)
}
