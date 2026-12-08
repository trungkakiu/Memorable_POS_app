import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { usePublishUi } from '../lib/publish'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Copy, Eye, FileText, PenLine, Plus, Save, Send, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { ApiError, fromBrowserFile, get, pickLocalFiles, post, postFiles, put, UPLOAD_MB } from '../lib/api'
import { RISK_LABEL, ROLE_LABEL, SENS_LABEL, SEVERITY_LABEL, TYPE_LABEL, todayStr } from '../lib/format'
import { LEVELS, levelName } from '../lib/knowledgeLevel'
import { extractVars, varKey } from '../lib/promptDraft'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import type { Attachment, ItemDetail, ItemType, PromptVar, Role, RunbookStep, Template } from '../lib/types'

const ACK_ROLES: Role[] = ['reader', 'contributor', 'moderator', 'admin', 'ceo']
import { runbookMissing, runbookMissingText } from '../lib/incident'
import type { LocalFile } from '../lib/api'
import { type SpaceHint, peekSopSource, stashSopSource } from '../components/upload/uploadApi'
import { AttachmentGrid, PendingFiles, Uploader, uploadPending } from '../components/Attachments'
import UploadZone from '../components/upload/UploadZone'
import { DriveLinkModal } from '../components/upload/DriveLink'
import TemplateCard from '../components/upload/TemplateCard'
import { Field, Hint, Modal, PageHeader, Pill } from '../components/ui'
import { ErrorBox, Loading, Md, Section, TagPicker, useBusy } from '../components/shared'
import { useAuth } from '../store/auth'
import { toast } from '../store/ui'
import { reviewChanged } from '../lib/docControl'
const ArticleEditor = lazy(() => import('./ArticleEditor')) // trình soạn bài (TipTap) tải riêng, khỏi nặng trang đầu
import { sopCompliance, sopSubmitGate } from '../lib/sopCompliance'
import { detectContradictions } from '../lib/sopContradictions'
import type { Compliance } from '../lib/sopCompliance'
import { ComplianceBar, jumpToSopField } from '../components/sop/ComplianceBar'
import SopEditor from '../components/sop/SopEditor'
import SopFlow from '../components/sop/SopFlow'
import SopQuick from '../components/sop/SopQuick'
import { autoCode, autoPurpose, blankSop, hiddenSummary, pruneBlankSteps, sopFromApi, sopToBody, stepsFromLines } from '../components/sop/sopModel'
import type { SopDetail } from '../components/sop/sopModel'
import BusinessPicker from '../components/nghiepvu/BusinessPicker'
import { AUTO_PLACE, Placement, SuggestedPlace, placeFields } from '../lib/nghiepVu'

interface Form {
  type: ItemType; space_id: number | ''; title: string; summary: string; content: string
  risk_level: 'R1' | 'R2' | 'R3'; sensitivity_level: 'internal' | 'restricted'; knowledge_level: '' | number; effective_date: string; next_review_date: string
  tags: number[]; change_note: string
  purpose: string; model_used: string; variables: PromptVar[]; version_label: '' | 'draft' | 'approved' | 'deprecated'
  usage_guide: string; example_input: string; example_output: string; limitations: string
  symptom: string; affected_system: string; severity_level: '' | 'low' | 'medium' | 'high' | 'critical'; prerequisites: string
  steps: RunbookStep[]; verification: string; rollback: string; contact_info: string
  /** Quy trình chuẩn (type = sop) */
  sop: SopDetail; sopFromFile: string[]
  confirm_masked: boolean; allow_duplicate: boolean; minor_edit: boolean
  require_ack: boolean; ack_roles: Role[] | null
  /** Đã có bản hiện hành: bản mới của tài liệu kiểm soát phải ghi "Thay đổi gì" */
  published: boolean
}
const blank = (): Form => ({
  type: 'article', space_id: '', title: '', summary: '', content: '', risk_level: 'R2', sensitivity_level: 'internal', knowledge_level: '',
  effective_date: todayStr(), next_review_date: '', tags: [], change_note: '', purpose: '', model_used: '', variables: [], version_label: '',
  usage_guide: '', example_input: '', example_output: '', limitations: '', symptom: '', affected_system: '', severity_level: '', prerequisites: '',
  steps: [{ action: '', expected: '', dangerous: false }], verification: '', rollback: '', contact_info: '', sop: blankSop(), sopFromFile: [],
  confirm_masked: false, allow_duplicate: false, minor_edit: false, require_ack: false, ack_roles: null, published: false,
})
const arr = <T,>(v: unknown): T[] => { if (Array.isArray(v)) return v as T[]; if (typeof v === 'string') { try { const x = JSON.parse(v); return Array.isArray(x) ? x : [] } catch { return [] } } return [] }
const s = (v: unknown) => (v == null ? '' : String(v))

function fromDetail(d: ItemDetail): Form {
  const x = (d.detail || {}) as Record<string, unknown>
  const b = blank()
  return {
    ...b, type: d.type, space_id: d.space?.id ?? '', title: d.title, summary: s(d.summary), content: s(d.content),
    risk_level: d.risk_level, sensitivity_level: d.sensitivity_level, knowledge_level: d.knowledge_level ?? '', effective_date: s(d.effective_date).slice(0, 10),
    next_review_date: s(d.next_review_date).slice(0, 10), tags: (d.tags || []).map((t) => t.id),
    purpose: s(x.purpose), model_used: s(x.model_used), variables: arr<PromptVar>(x.variables), version_label: (s(x.version_label) as Form['version_label']),
    usage_guide: s(x.usage_guide), example_input: s(x.example_input), example_output: s(x.example_output), limitations: s(x.limitations),
    symptom: s(x.symptom), affected_system: s(x.affected_system), severity_level: s(x.severity_level) as Form['severity_level'], prerequisites: s(x.prerequisites),
    steps: arr<RunbookStep>(x.steps).length ? arr<RunbookStep>(x.steps).map((st) => ({ action: s(st.action), expected: s(st.expected), dangerous: !!st.dangerous })) : b.steps,
    verification: s(x.verification), rollback: s(x.rollback), contact_info: s(x.contact_info),
    sop: d.type === 'sop' ? sopFromApi(d.detail) : b.sop,
    published: !!d.current_version, require_ack: !!d.require_ack, ack_roles: Array.isArray(d.ack_roles) && d.ack_roles.length ? d.ack_roles : null,
  }
}

function buildBody(f: Form, edit: boolean, resubmit = false) {
  const o: Record<string, unknown> = {
    title: f.title.trim(), summary: f.summary.trim() || undefined, content: f.content || undefined, risk_level: f.risk_level,
    sensitivity_level: f.sensitivity_level, knowledge_level: f.knowledge_level === '' ? (edit ? null : undefined) : f.knowledge_level, effective_date: f.effective_date || undefined, next_review_date: f.next_review_date || undefined,
    tags: f.tags, change_note: f.change_note.trim() || undefined, confirm_masked: f.confirm_masked || undefined,
  }
  if (f.type === 'prompt') {
    Object.assign(o, {
      purpose: f.purpose || undefined, model_used: f.model_used || undefined, version_label: f.version_label || undefined,
      usage_guide: f.usage_guide || undefined, example_input: f.example_input || undefined, example_output: f.example_output || undefined, limitations: f.limitations || undefined,
      variables: f.variables.filter((v) => v.name.trim()).map((v) => ({ name: v.name.trim(), type: v.type || 'string', description: v.description || undefined, example: v.example || undefined })),
    })
  }
  if (f.type === 'runbook') {
    Object.assign(o, {
      symptom: f.symptom || undefined, affected_system: f.affected_system || undefined, severity_level: f.severity_level || undefined,
      prerequisites: f.prerequisites || undefined, verification: f.verification || undefined, rollback: f.rollback || undefined, contact_info: f.contact_info || undefined,
      steps: f.steps.filter((st) => st.action.trim() && st.expected.trim()).map((st) => ({ action: st.action.trim(), expected: st.expected.trim(), dangerous: !!st.dangerous })),
    })
  }
  if (f.type === 'sop') {
    delete o.content // nội dung của quy trình do máy chủ sinh từ các phần đã nhập
    o.sop = sopToBody(f.sop)
    o.summary = f.summary.trim() || undefined
  }
  o.require_ack = f.require_ack
  o.ack_roles = f.require_ack && f.ack_roles?.length ? f.ack_roles : null
  if (edit) { if (f.minor_edit) o.minor_edit = true; if (resubmit && f.space_id !== '') o.space_id = Number(f.space_id) } else { o.type = f.type; o.space_id = Number(f.space_id); if (f.allow_duplicate) o.allow_duplicate = true }
  return o
}

/** Tự động rút trích tóm tắt ngắn gọn từ nội dung (bỏ ký tự Markdown) để người dùng không phải gõ lại bằng tay. */
function autoSummaryFromContent(content: string, fallbackTitle: string): string {
  const clean = content
    .replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, ' ') // dòng gạch ngăn của bảng
    .replace(/^\s*\|.*\|\s*$/gm, (row) => row.replace(/\|/g, ' ')) // dòng bảng: chỉ giữ chữ
    .replace(/^#+\s+/gm, '')
    .replace(/[*_`>|-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (clean.length >= 10) return clean.slice(0, 260)
  return fallbackTitle.trim()
}

function validate(f: Form, edit: boolean) {
  const e: string[] = []
  if (f.title.trim().length < 3) e.push('Tiêu đề tối thiểu 3 ký tự')
  if (!edit && !f.space_id) e.push('Chọn lĩnh vực')
  if ((f.type === 'document' || f.type === 'article') && !f.summary.trim() && !f.content.trim()) e.push('Tài liệu/bài viết cần có tóm tắt hoặc nội dung')
  if (f.type === 'article' && f.content.trim().length < 50) e.push('Bài viết cần nội dung tối thiểu 50 ký tự')
  if (f.type === 'sop' && !f.sop.steps.some((st) => st.title.trim())) e.push('Cần ít nhất 1 bước có tên')
  if (f.type === 'sop' && edit && !f.change_note.trim() && f.published) e.push('Sửa quy trình đã duyệt: ghi rõ “Thay đổi gì” để người duyệt biết điểm khác')
  if (f.type === 'prompt' && f.risk_level === 'R1') e.push('Câu lệnh AI phải có ít nhất 1 người duyệt')
  if (f.type === 'prompt' && edit && !f.change_note.trim()) e.push('Sửa câu lệnh AI bắt buộc có ghi chú thay đổi')
  if (f.require_ack && f.ack_roles && !f.ack_roles.length) e.push('Chọn ít nhất một vai trò cần đọc')
  if (edit && f.require_ack && f.published && (f.change_note.trim().length < 5 || ['Updated', 'Minor edit', 'Initial version'].includes(f.change_note.trim()))) e.push('Tài liệu bắt buộc đọc: ghi rõ “Thay đổi gì” (ít nhất 5 ký tự)')
  if (f.type === 'runbook') runbookMissing(f).filter((k) => k !== 'title').forEach((k) => e.push(runbookMissingText(k)))
  return e
}

function ItemFormInner() {
  const pub = usePublishUi()
  const { id } = useParams()
  const edit = !!id
  const nav = useNavigate()
  const { user, spaces, tags } = useAuth()
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', user?.role, stage, adminPreview)
  // ?type=runbook hoặc ?title=...&summary=... (từ trang Chỉ đạo của CEO): mở sẵn đúng nội dung không cần gõ lại
  const [sp] = useSearchParams()
  const loc = useLocation()
  const sopImport = (loc.state as { sopImport?: { title: string; detail: SopDetail; filled: string[]; suggested_space?: SpaceHint | null; suggested_placement?: SuggestedPlace | null } } | null)?.sopImport
  const preType = sp.get('type')
  const preTitle = sp.get('title') || ''
  const preSummary = sp.get('summary') || ''
  const resubmit = edit && sp.get('resubmit') === '1' // từ nút "Sửa và gửi lại" của mục bị từ chối
  const [f, setF] = useState<Form>(() => ({
    ...blank(),
    ...(preType && ['article', 'document', 'prompt', 'runbook', 'sop'].includes(preType) ? { type: preType as Form['type'] } : {}),
    ...(preTitle ? { title: preTitle, type: 'document' as const } : {}),
    ...(preSummary ? { summary: preSummary } : {}),
    ...(sopImport ? (() => { const d = sopFromApi(sopImport.detail); if (d.steps.length < 1) d.steps = blankSop().steps; return { type: 'sop' as const, sop: d, sopFromFile: sopImport.filled || [], title: sopImport.title || '', summary: d.purpose.slice(0, 300), ...(sopImport.suggested_space ? { space_id: sopImport.suggested_space.id } : {}) } })() : {}),
  }))
  const [sopStep, setSopStep] = useState<1 | 2 | 3>(edit || sopImport ? 2 : 1)
  const [typing, setTyping] = useState(false) // "Gõ từng bước": ô nhập mỗi dòng một bước
  const [typed, setTyped] = useState('')
  const [detailOpen, setDetailOpen] = useState(false)
  const canDetail = user?.account_role === 'admin' || user?.ui_level !== 'simple' // Quản trị viên hoặc giao diện Đầy đủ
  const [dupHit, setDupHit] = useState(false)
  const [loading, setLoading] = useState(edit)
  const [err, setErr] = useState<ApiError | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const [preview, setPreview] = useState(false)
  const [sugg, setSugg] = useState<any>(null)
  const [dups, setDups] = useState<any>(null)
  const { busy, run } = useBusy()
  const [formErr, setFormErr] = useState<string[]>([])
  const [serverHint, setServerHint] = useState('')
  const [similarItems, setSimilarItems] = useState<{ id: number; title: string }[]>([])
  useEffect(() => { if (dupHit || serverHint) window.setTimeout(() => document.querySelector('.wiz-err')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50) }, [dupHit, serverHint])
  const [pending, setPending] = useState<LocalFile[]>(() => { const src = sopImport ? peekSopSource() : null; return src ? [src] : [] })
  const [lockedPending, setLockedPending] = useState(false) // bài đang chờ duyệt: khóa sửa, phải rút về nháp
  const [atts, setAtts] = useState<Attachment[]>([])
  const reloadAtts = () => get<Attachment[]>(`/items/${id}/attachments`).then(setAtts).catch(() => undefined)

  const up = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }))
  useEffect(() => { get<Template[]>('/templates').then(setTemplates).catch(() => undefined) }, [])
  useEffect(() => {
    if (!id) return
    get<ItemDetail>(`/items/${id}`).then((d) => { setF(fromDetail(d)); setPlace({ auto: false, spaceId: d.space?.id ?? null, businessId: d.business?.id ?? null }); setAtts(d.attachments || []); setLockedPending(d.status === 'pending') }).catch((e) => setErr(e)).finally(() => setLoading(false))
  }, [id])
  useEffect(() => { if (!edit && !f.space_id && spaces[0]) up('space_id', (spaces.find((sp) => sp.name !== 'Chưa phân loại') ?? spaces[0]).id) }, [spaces]) // eslint-disable-line
  useEffect(() => { if ((f.type === 'prompt' || f.type === 'runbook') && f.risk_level === 'R1') up('risk_level', 'R2') }, [f.type]) // eslint-disable-line
  const comp: Compliance | null = useMemo(() => (f.type === 'sop' ? sopCompliance(f.sop) : null), [f.type, f.sop])
  const clashes = useMemo(() => (f.type === 'sop' ? detectContradictions(f.sop, { title: f.title, summary: f.summary }) : []), [f.type, f.sop, f.title, f.summary])
  const aiPayload = useMemo(() => ({ ...(edit ? { item_id: Number(id) } : {}), type: f.type, title: f.title || undefined, summary: f.summary || undefined, content: f.content || undefined }), [f.type, f.title, f.summary, f.content, id, edit])

  // Nhập quy trình từ tệp ngay trong form (Word/Excel/PDF/txt/md): điền sẵn các ô, giữ tệp gốc để đính kèm khi lưu
  const [importing, setImporting] = useState(false)
  const [driveOpen, setDriveOpen] = useState(false) // lấy tệp quy trình từ link Google Drive (cách thứ hai cạnh "Chọn tệp từ máy")
  const [spaceHint, setSpaceHint] = useState<SpaceHint | null>(sopImport?.suggested_space ?? null)
  // Nghiệp vụ của quy trình: mặc định "Để AI xếp" (gợi ý có sau khi đọc tệp); sửa bài cũ thì giữ chỗ hiện có và chỉ gửi khi đổi
  const [sug, setSug] = useState<SuggestedPlace | null>(sopImport?.suggested_placement ?? null)
  const [place, setPlace] = useState<Placement>(AUTO_PLACE)
  const [placeTouched, setPlaceTouched] = useState(false)
  async function importSopFile(file: LocalFile) {
    setImporting(true)
    try {
      const r = await postFiles<{ title: string; detail: SopDetail; filled: string[]; suggested_space?: SpaceHint | null; suggested_placement?: SuggestedPlace | null }>('/items/sop/parse-file', [file], {}, 1)
      const d = sopFromApi(r.detail)
      if (d.steps.length < 1) d.steps = blankSop().steps
      setF((p) => ({ ...p, sop: d, sopFromFile: r.filled || [], title: r.title || p.title, summary: d.purpose.slice(0, 300), ...(r.suggested_space ? { space_id: r.suggested_space.id } : {}) }))
      setSpaceHint(r.suggested_space || null)
      setSug(r.suggested_placement || null)
      stashSopSource(file); setPending([file]); setFormErr([])
      setSopStep(2)
      toast.ok('Đã đọc tệp. Hãy kiểm tra lại tên quy trình và các bước.')
    } catch (e) { toast.error(e instanceof ApiError ? e.full : 'Chưa đọc được tệp này. Hãy thử tệp khác hoặc bấm "Gõ từng bước".') } finally { setImporting(false) }
  }

  async function saveWithHints(submitNow = false, allowDup = false, codeRetry = false) {
    let nextForm: Form = (!f.summary.trim() && (f.type === 'document' || f.type === 'article') && (f.content.trim() || f.title.trim()))
      ? { ...f, summary: autoSummaryFromContent(f.content, f.title) } : f
    if (f.type === 'sop') {
      // Quy trình: bỏ bước trống; mã và mục đích để máy tự điền khi người dùng không nhập (không gọi AI)
      const sop0 = pruneBlankSteps(f.sop)
      const sop = { ...sop0, code: (codeRetry ? '' : sop0.code.trim()) || (edit ? '' : autoCode()), purpose: sop0.purpose.trim() || (edit ? '' : autoPurpose(f.title, sop0.steps)) }
      nextForm = { ...f, sop, summary: f.summary.trim() || sop.purpose.replace(/\s+/g, ' ').trim().slice(0, 300) }
    }
    if (nextForm !== f) setF(nextForm)
    const errs = validate(nextForm, edit); setFormErr(errs); setServerHint(''); setDupHit(false); setSimilarItems([])
    if (errs.length) return toast.warn(errs[0])
    try {
      const body = buildBody(allowDup ? { ...nextForm, allow_duplicate: true } : nextForm, edit, resubmit)
      if (nextForm.type === 'sop' || nextForm.type === 'article' || nextForm.type === 'document') {
        // Chỗ xếp: chọn tay -> space_id + business_id; "Để AI xếp" có gợi ý -> placement (tạo lĩnh vực/nghiệp vụ mới nếu cần, gắn "AI tạo")
        if (!edit) Object.assign(body, placeFields(place, nextForm.type === 'sop' ? sug : null))
        else if (placeTouched) Object.assign(body, { business_id: place.businessId ?? null })
      }
      const r = edit ? await put<{ id: number }>(`/items/${id}`, body) : await post<{ id: number; warnings?: string[] }>('/items', body)
      const targetId = edit ? Number(id) : (r as { id: number }).id
      toast.ok(edit ? 'Đã lưu thay đổi' : 'Đã lưu')
      if (!edit && pending.length) {
        const u = await uploadPending(targetId, pending, nextForm.confirm_masked)
        stashSopSource(null)
        if (u.ok) toast.ok(`Đã tải lên ${u.ok} tệp đính kèm`)
        if (u.errors.length) toast.warn(`Một số tệp chưa tải được — thêm lại ở tab Tệp: ${u.errors.join(' · ')}`)
      }
      const w = (r as { warnings?: string[] }).warnings
      if (w?.length) toast.warn(w.join(' · '))
      if (resubmit || submitNow) {
        try { await post(`/items/${targetId}/submit`, pub.extra); toast.ok(pub.admin ? 'Đã đăng' : resubmit ? 'Đã gửi duyệt lại' : 'Đã tạo và gửi duyệt ngay') } catch (e2) { if (e2 instanceof ApiError && e2.code === 'sop_incomplete') { toast.warn('Đã lưu nháp. Quy trình còn thiếu phần bắt buộc nên chưa gửi duyệt được — bổ sung rồi gửi lại.'); nav(`/items/${targetId}/edit`); return }
          toast.warn(`Đã lưu nhưng chưa gửi duyệt được: ${e2 instanceof ApiError ? e2.full : (e2 as Error).message}. Bấm "Gửi duyệt" ở trang mục.`) }
      }
      nav(`/items/${targetId}`)
    } catch (e) {
      const m = e instanceof ApiError ? e.full : (e as Error).message
      if (e instanceof ApiError && e.status === 409 && f.type === 'sop' && /Mã quy trình/.test(m) && !edit && !codeRetry && (!f.sop.code.trim() || f.sopFromFile.includes('code'))) return saveWithHints(submitNow, allowDup, true) // mã máy tự sinh (hoặc lấy từ tệp, người dùng không nhập) bị trùng: sinh mã mới một lần
      if (e instanceof ApiError && e.status === 409 && f.type === 'sop' && /Mã quy trình/.test(m)) { setServerHint(m); toast.error('Mã quy trình này đã được dùng. Hãy đổi mã khác.'); jumpToSopField('code'); return }
      if (e instanceof ApiError && e.code === 'item_pending_review') { setLockedPending(true); return }
      if (e instanceof ApiError && e.status === 409 && /Similar items|allow_duplicate/i.test(m)) { setDupHit(true); setServerHint(m); setSimilarItems(e.similar || []); return }
      setServerHint(m); toast.error(m)
    }
  }
  async function withdrawToDraft() {
    const r = await run(() => post(`/items/${id}/withdraw`, {}), 'Đã rút về nháp, bạn có thể sửa')
    if (r !== undefined) { setLockedPending(false); reviewChanged() }
  }

  async function askSuggest() { const r = await run(() => post('/ai/suggest', aiPayload)); if (r) setSugg(r) }
  async function askDups() { const r = await run(() => post('/ai/duplicates', aiPayload)); if (r) setDups(r) }
  function applySuggest() {
    if (!sugg) return
    setF((p) => ({
      ...p, summary: sugg.summary || p.summary, risk_level: ((p.type === 'prompt' || p.type === 'runbook') && sugg.risk_level === 'R1' ? 'R2' : sugg.risk_level) || p.risk_level,
      title: sugg.title_suggestion || p.title, tags: Array.from(new Set([...p.tags, ...(sugg.tags || []).map((t: { id: number }) => t.id)])),
    }))
    setSugg(null); toast.ok('Đã áp dụng gợi ý — hãy kiểm tra lại trước khi lưu')
  }

  if (loading) return <Loading />
  if (err) return <ErrorBox error={err} />
  const T = f.type
  if (edit && lockedPending) {
    return (
      <div className="flex flex-col gap-4 max-w-[720px]">
        <PageHeader title={`Sửa tài liệu #${id}`} subtitle="Bài đang chờ duyệt nên tạm khóa sửa" />
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-5 flex flex-col gap-3" role="alert">
          <div className="font-extrabold text-amber-900">Bài đang chờ duyệt, chưa sửa được</div>
          <p className="m-0 text-sm text-amber-900">Người duyệt đang xem đúng bản này, nên bài bị khóa để họ không duyệt nhầm bản đã đổi. Muốn sửa, hãy rút về nháp; sửa xong gửi duyệt lại.</p>
          <div className="flex gap-2 flex-wrap"><button className="btn" disabled={busy} onClick={() => void withdrawToDraft()}>Rút về nháp để sửa</button><button className="btn outline" onClick={() => nav(`/items/${id}`)}>Quay lại bài</button></div>
        </div>
      </div>)
  }

  const nvField = (
    <Field label="Lĩnh vực › Nghiệp vụ" hint="Máy đã xếp sẵn, bấm để đổi">
      <BusinessPicker id="sop-field-business" value={place} onChange={(p) => { setPlace(p); setPlaceTouched(true); if (p.spaceId) up('space_id', p.spaceId) }} suggestion={edit ? null : sug} waiting={!sug} lockSpace={edit && f.space_id !== '' ? Number(f.space_id) : null} />
    </Field>)
  const optionsBlock = (
    <details className="sopg-blk" id="sop-field-options">
      <summary>Tùy chọn ▾</summary>
      <div className="sopg-b">
        <div className="grid md:grid-cols-2 gap-3">
          {edit && f.type === 'sop' && nvField}
          <Field label="Lĩnh vực" hint={spaceHint && f.space_id === spaceHint.id ? (spaceHint.uncertain ? 'Gợi ý (chưa chắc, kiểm tra lại): ' : 'Gợi ý: ') + spaceHint.reason : undefined}><select className="select" value={f.space_id} disabled={edit && !resubmit} onChange={(e) => up('space_id', Number(e.target.value))}>
            <option value="">Chọn</option>{spaces.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}</select>{spaceHint && f.space_id === spaceHint.id && <div className="text-xs text-muted" style={{ marginTop: 4 }}>{spaceHint.uncertain ? 'Gợi ý (chưa chắc, kiểm tra lại)' : 'Gợi ý theo nội dung tệp'}</div>}</Field>
          <Field label="Mức duyệt" hint="Quyết định số người duyệt"><select className="select" value={f.risk_level} onChange={(e) => up('risk_level', e.target.value as Form['risk_level'])}>
            {Object.entries(RISK_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Độ nhạy cảm" hint="Hạn chế = không gửi cho AI"><select className="select" value={f.sensitivity_level} onChange={(e) => up('sensitivity_level', e.target.value as Form['sensitivity_level'])}>
            {Object.entries(SENS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Cấp kiến thức" hint="Người dưới cấp này không xem được và AI không dùng để trả lời họ"><select className="select" value={f.knowledge_level} onChange={(e) => up('knowledge_level', e.target.value === '' ? '' : Number(e.target.value))}>
            <option value="">Theo lĩnh vực{f.space_id !== '' ? ` (${levelName(spaces.find((sp) => sp.id === f.space_id)?.default_knowledge_level ?? 1)})` : ''}</option>{LEVELS.map((l) => <option key={l} value={l}>{levelName(l)}</option>)}</select></Field>
          <Field label="Ngày hiệu lực"><input type="date" className="input" value={f.effective_date} onChange={(e) => up('effective_date', e.target.value)} /></Field>
          <Field label="Kiểm tra lại" hint="Bỏ trống = mặc định theo loại"><input type="date" className="input" value={f.next_review_date} onChange={(e) => up('next_review_date', e.target.value)} /></Field>
          <Field label={edit ? (f.require_ack && f.published ? 'Thay đổi gì *' : 'Ghi chú thay đổi') : 'Ghi chú'} className="md:col-span-2"><input className="input" maxLength={1000} value={f.change_note} onChange={(e) => up('change_note', e.target.value)} placeholder="Đã sửa gì" /></Field>
        </div>
        <label className="check"><input type="checkbox" checked={f.require_ack} onChange={(e) => up('require_ack', e.target.checked)} />Bắt buộc đọc<Hint text="Khi được duyệt, nhân viên thuộc đối tượng phải mở đọc (hệ thống tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý). Dùng cho SOP, HACCP, ISO." /></label>
        {f.require_ack && (
          <div className="ack-ctl-who">
            <label className="check text-sm"><input type="radio" name="ack-who" checked={!f.ack_roles} onChange={() => up('ack_roles', null)} />Mọi người</label>
            <label className="check text-sm"><input type="radio" name="ack-who" checked={!!f.ack_roles} onChange={() => up('ack_roles', f.ack_roles ?? ['reader', 'contributor'])} />Một số vai</label>
            {f.ack_roles && <div className="flex gap-x-4 gap-y-2 flex-wrap pl-6">{ACK_ROLES.map((r) => (
              <label key={r} className="check text-sm"><input type="checkbox" checked={f.ack_roles!.includes(r)} onChange={(e) => up('ack_roles', e.target.checked ? [...f.ack_roles!, r] : f.ack_roles!.filter((x) => x !== r))} />{ROLE_LABEL[r]}</label>))}</div>}
          </div>)}
        <Field label="Thẻ"><TagPicker all={tags} value={f.tags} onChange={(v) => up('tags', v)} /></Field>
        <label className="check"><input type="checkbox" checked={f.confirm_masked} onChange={(e) => up('confirm_masked', e.target.checked)} />Đã che thông tin nhạy cảm</label>
        {edit && <label className="check"><input type="checkbox" checked={f.minor_edit} onChange={(e) => up('minor_edit', e.target.checked)} />Sửa nhỏ, khỏi duyệt lại</label>}
      </div>
    </details>)
  const gate = sopSubmitGate(pruneBlankSteps(f.sop))
  const sopBlocked = !gate.ready && (!edit || resubmit)
  const gateText = gate.missing.map((m) => m.hint).join('; ')
  if (T === 'sop') {
    const step = edit ? 2 : sopStep
    const pickSopFile = async () => { try { const x = await pickLocalFiles(); if (x[0]) await importSopFile(x[0]) } catch (e) { toast.error(e instanceof ApiError ? e.full : 'Không mở được hộp chọn tệp.') } }
    const typedSteps = stepsFromLines(typed)
    const startTyped = () => {
      if (!typedSteps.length) return toast.warn('Hãy gõ ít nhất một bước (mỗi dòng một bước).')
      setF((p) => ({ ...p, sop: { ...p.sop, steps: typedSteps }, sopFromFile: [] })); setFormErr([]); setSopStep(2)
    }
    const fullEditor = (
      <>
      {!edit && <div className="sopg-review"><div className="font-bold">Sơ đồ luồng</div><SopFlow detail={pruneBlankSteps(f.sop)} /></div>}
      <SopEditor value={f.sop} onChange={(d) => up('sop', d)} fromFile={new Set(f.sopFromFile)} title={f.title} onTitle={(t) => up('title', t)} extra={<>{optionsBlock}
        {edit && <details className="sopg-blk"><summary>{`Tệp đính kèm (${atts.length})`}</summary><div className="sopg-b">
          <Uploader itemId={Number(id)} compact onUploaded={reloadAtts} />
          <AttachmentGrid atts={atts} canWrite onChange={reloadAtts} onInsert={() => undefined} /></div></details>}</>} /></>)
    return (
      <div className="flex flex-col gap-3 max-w-[900px] w-full">
        <PageHeader title={edit ? 'Sửa quy trình' : step === 1 ? 'Đăng quy trình' : 'Kiểm tra bản tóm gọn'} />
        {!edit && (
          <ol className="wiz-dots" aria-label="Các bước">
            <li className={step === 1 ? 'on' : 'done'}><i />Chọn tệp</li><li className={step === 2 ? 'on' : ''}><i />Kiểm tra</li><li><i />Xong</li>
          </ol>)}
        {(formErr.length > 0 || serverHint) && (
          <div className="wiz-err" role="alert">
            {formErr.length > 0 && <ul className="m-0 pl-5">{formErr.map((x) => <li key={x}>{x}</li>)}</ul>}
            {serverHint && <div>{dupHit ? <>Đã có mục tên gần giống{similarItems.length > 0 && <>: {similarItems.slice(0, 3).map((s, i) => <span key={s.id}>{i > 0 && ', '}<a href={`#/items/${s.id}`} target="_blank" rel="noreferrer" className="underline font-bold">{s.title}</a></span>)}</>}.</> : serverHint}{dupHit && <> <button type="button" className="btn outline sm" style={{ minHeight: 44 }} disabled={busy} onClick={() => void saveWithHints(!edit, true)}>Vẫn tạo mới</button></>}</div>}
          </div>)}
        {edit && comp && <ComplianceBar c={comp} contradictions={clashes} onJump={(field) => jumpToSopField(field)} />}

        {step === 1 && !edit && (
          <div className="sopstart">
            {!typing ? (<>
              <UploadZone formats="Word, Excel, PDF, TXT, MD" busy={importing} button="Chọn tệp từ máy" title="Kéo thả tệp quy trình vào đây" onPick={() => void pickSopFile()} onDrive={() => setDriveOpen(true)} onDropFiles={async (fs) => { try { await importSopFile(await fromBrowserFile(fs[0])) } catch { toast.error('Chưa đọc được tệp này.') } }} />
              {driveOpen && <DriveLinkModal exts="docx,doc,xlsx,xls,pdf,txt,md" formats="Word, Excel, PDF, TXT, MD" onFile={(f) => void importSopFile(f)} onClose={() => setDriveOpen(false)} />}
              <div className="sopstart-or">hoặc</div>
              <button type="button" className="btn outline" style={{ width: '100%', minHeight: 48, fontSize: 15 }} onClick={() => setTyping(true)}><PenLine size={18} aria-hidden />Gõ từng bước</button>
              <TemplateCard kind="process" line />
            </>) : (<>
              <label htmlFor="sop-typed" className="font-bold">Gõ các bước, mỗi dòng một bước</label>
              <textarea id="sop-typed" className="textarea" rows={8} value={typed} placeholder={'Cân nguyên liệu\nSấy 2 giờ\nĐóng gói'} onChange={(e) => setTyped(e.target.value)} autoFocus />
              <div className="text-sm text-muted">{typedSteps.length ? `${typedSteps.length} bước` : 'Chưa có bước nào'}</div>
            </>)}
          </div>)}

        {step === 2 && !edit && (
          <SopQuick value={f.sop} onChange={(d) => up('sop', d)} title={f.title} onTitle={(t) => up('title', t)}
            place={nvField} canDetail={canDetail} detailOpen={detailOpen} onToggleDetail={() => setDetailOpen((o) => !o)}
            detail={fullEditor} extras={hiddenSummary(f.sop)} />)}
        {step === 2 && edit && fullEditor}

        <div className="sopg-bar" style={{ flexWrap: "wrap" }}>
          {step === 1
              ? <>
                <button className="btn outline" onClick={() => (typing ? setTyping(false) : nav(-1))}>{typing ? 'Quay lại' : 'Hủy'}</button>
                <span className="flex-1" />
                {typing && <button className="btn" onClick={startTyped}>Tiếp</button>}
              </>
              : <>
                <button className="btn outline" onClick={() => (edit ? nav(-1) : setSopStep(1))}>{edit ? 'Hủy' : 'Quay lại'}</button>
                <span className="flex-1" />
                {edit
                  ? <button className="btn" disabled={busy || sopBlocked} onClick={() => void saveWithHints(false)}><Save size={16} />{resubmit ? 'Lưu, gửi lại' : 'Lưu'}</button>
                  : <>
                    {sopBlocked && <span className="text-sm text-amber-800 font-bold" role="status">Còn thiếu: {gateText}</span>}
                    <button className="btn outline" disabled={busy} onClick={() => void saveWithHints(false)}><Save size={16} />Lưu nháp</button>
                    {pub.tick}
                    <button className="btn" disabled={busy || sopBlocked} title={sopBlocked ? `Còn thiếu: ${gateText}` : undefined} onClick={() => void saveWithHints(true)}><Send size={16} />{pub.label}</button>
                  </>}
              </>}
        </div>
      </div>)
  }

  return (
    <div className="flex flex-col gap-5 max-w-[1200px]">
      <PageHeader title={edit ? `Sửa ${TYPE_LABEL[T] || 'tài liệu'}` : `Soạn ${(TYPE_LABEL[T] || 'tài liệu').toLowerCase()}`}
        actions={<>
          <button className="btn outline" onClick={() => nav(-1)}>Hủy</button>
          {!edit && <button className="btn outline" disabled={busy} onClick={() => void saveWithHints(false)}><Save size={16} />Lưu nháp</button>}
          {(!edit || resubmit) && pub.tick}
          <button className="btn" disabled={busy} onClick={() => void saveWithHints(!edit)}>{!edit ? <Send size={16} /> : <Save size={16} />}{resubmit ? (pub.admin ? 'Lưu và đăng' : 'Lưu, gửi lại') : edit ? 'Lưu' : pub.label}</button>
        </>} />
      {(formErr.length > 0 || serverHint) && (
        <div className="rounded-lg bg-red-50 border border-red-200 text-red-800 p-4 text-sm">
          {formErr.length > 0 && <ul className="m-0 pl-5">{formErr.map((x) => <li key={x}>{x}</li>)}</ul>}
          {serverHint && <div><b>Máy chủ từ chối:</b> {serverHint}<div className="mt-1 text-red-700/80">Nếu cảnh báo liên quan <b>bí mật</b> hoặc <b>trùng tiêu đề</b>, bật tùy chọn tương ứng ở khung “Tùy chọn nâng cao” bên dưới rồi lưu lại.</div></div>}
        </div>
      )}

      <div className="contents">
      <div className="flex flex-col gap-5 min-w-0">
      <Section title="Thông tin chung">
        <div className="grid md:grid-cols-4 gap-4">
          {(edit || !preType) && <Field label="Loại" className="md:col-span-1">
            <select className="select" value={f.type} disabled={edit} onChange={(e) => up('type', e.target.value as ItemType)}>
              {Object.entries(TYPE_LABEL).filter(([v]) => v !== 'sop' && (v !== 'prompt' || aiAllowed)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>}
          <Field label="Lĩnh vực" className="md:col-span-1">
            <select className="select" value={f.space_id} disabled={edit && !resubmit} onChange={(e) => up('space_id', Number(e.target.value))}>
              <option value="">— Chọn —</option>{spaces.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}</select></Field>
          {(T === 'article' || T === 'document') && <Field label="Nghiệp vụ" className="md:col-span-1" hint="Đầu việc mà bài này thuộc về (không bắt buộc)">
            <BusinessPicker id="art-field-business" value={place.auto ? { auto: false, spaceId: null, businessId: null } : place} onChange={(p) => { setPlace(p); setPlaceTouched(true); if (p.spaceId) up('space_id', p.spaceId) }} lockSpace={edit && f.space_id !== '' ? Number(f.space_id) : null} />
          </Field>}
          <Field label="Mức rủi ro" hint="Quyết định số người duyệt"><select className="select" value={f.risk_level} onChange={(e) => up('risk_level', e.target.value as Form['risk_level'])}>
            {Object.entries(RISK_LABEL).map(([v, l]) => <option key={v} value={v} disabled={v === 'R1' && (T === 'prompt' || T === 'runbook')}>{l}</option>)}</select></Field>
          <Field label="Độ nhạy cảm" hint="Hạn chế = không gửi cho AI"><select className="select" value={f.sensitivity_level} onChange={(e) => up('sensitivity_level', e.target.value as Form['sensitivity_level'])}>
            {Object.entries(SENS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Cấp kiến thức" hint="Người dưới cấp này không xem được và AI không dùng để trả lời họ"><select className="select" value={f.knowledge_level} onChange={(e) => up('knowledge_level', e.target.value === '' ? '' : Number(e.target.value))}>
            <option value="">Theo lĩnh vực{f.space_id !== '' ? ` (${levelName(spaces.find((sp) => sp.id === f.space_id)?.default_knowledge_level ?? 1)})` : ''}</option>{LEVELS.map((l) => <option key={l} value={l}>{levelName(l)}</option>)}</select></Field>
          <Field label="Tiêu đề *" className="md:col-span-4" hint="Nên theo quy ước “Hệ thống hoặc chủ đề: việc cần làm hoặc triệu chứng”">
            <input className="input" value={f.title} maxLength={255} onChange={(e) => up('title', e.target.value)} placeholder="Cổng thanh toán: lỗi timeout khi gọi bên thứ ba" /></Field>
          <Field label="Tóm tắt" className="md:col-span-4" hint="Để trống, hệ thống tự rút từ nội dung bên dưới">
            <div className="flex flex-col gap-1.5">
              <textarea className="textarea" rows={2} maxLength={2000} value={f.summary} onChange={(e) => up('summary', e.target.value)} placeholder="1–3 câu" />
              {f.content.trim().length > 10 && (
                <div><button type="button" className="btn ghost sm" onClick={() => up('summary', autoSummaryFromContent(f.content, f.title))}><Wand2 size={13} />Tự rút</button></div>
              )}
            </div>
          </Field>
          <Field label="Ngày hiệu lực"><input type="date" className="input" value={f.effective_date} onChange={(e) => up('effective_date', e.target.value)} /></Field>
          <Field label="Hạn kiểm tra lại tiếp theo" hint="Bỏ trống = mặc định theo loại"><input type="date" className="input" value={f.next_review_date} onChange={(e) => up('next_review_date', e.target.value)} /></Field>
          <Field label={edit ? (f.require_ack && f.published ? 'Thay đổi gì *' : `Ghi chú thay đổi${T === 'prompt' ? ' *' : ''}`) : 'Ghi chú phiên bản'} className="md:col-span-2"
            hint={edit && f.require_ack && f.published ? 'Mọi người sẽ được báo đọc lại bản mới; ghi rõ điểm khác.' : undefined}>
            <input className="input" maxLength={1000} value={f.change_note} onChange={(e) => up('change_note', e.target.value)} placeholder="Đã sửa gì và vì sao" /></Field>
          <div className="md:col-span-4 ack-ctl">
            <label className="check"><input type="checkbox" checked={f.require_ack} onChange={(e) => up('require_ack', e.target.checked)} /><b>Bắt buộc đọc</b><Hint text="Khi được duyệt, nhân viên thuộc đối tượng phải mở đọc (hệ thống tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý). Dùng cho quy trình SOP, HACCP, ISO." /></label>
            
            {f.require_ack && (
              <div className="ack-ctl-who">
                <span className="text-xs font-bold text-muted">Ai cần đọc</span>
                <label className="check text-sm"><input type="radio" name="ack-who" checked={!f.ack_roles} onChange={() => up('ack_roles', null)} />Mọi người xem được tài liệu</label>
                <label className="check text-sm"><input type="radio" name="ack-who" checked={!!f.ack_roles} onChange={() => up('ack_roles', f.ack_roles ?? ['reader', 'contributor'])} />Chỉ một số vai trò</label>
                {f.ack_roles && <div className="flex gap-x-4 gap-y-2 flex-wrap pl-6">{ACK_ROLES.map((r) => (
                  <label key={r} className="check text-sm"><input type="checkbox" checked={f.ack_roles!.includes(r)} onChange={(e) => up('ack_roles', e.target.checked ? [...f.ack_roles!, r] : f.ack_roles!.filter((x) => x !== r))} />{ROLE_LABEL[r]}</label>))}</div>}
              </div>)}
          </div>
        </div>
        <div className="mt-4"><Field label="Thẻ (tối đa 20)"><TagPicker all={tags} value={f.tags} onChange={(v) => up('tags', v)} /></Field></div>
      </Section>


      {<Section title={T === 'prompt' ? 'Nội dung câu lệnh (dùng {{ten_bien}})' : 'Nội dung (Markdown)'}
        right={<div className="flex gap-2 flex-wrap">
          {templates.length > 0 && (
            <select className="select !w-auto !py-1.5" value="" onChange={(e) => { const t = templates.find((x) => x.id === Number(e.target.value)); if (t) up('content', (f.content ? f.content + '\n\n' : '') + (t.content || '')) }}>
              <option value="">Chèn mẫu…</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>)}
          <button className="btn outline sm" onClick={() => setPreview(!preview)}>{preview ? <FileText size={14} /> : <Eye size={14} />}{preview ? 'Soạn thảo' : 'Xem trước'}</button>
        </div>}>
        {preview ? <div className="min-h-[260px] border-[1.5px] border-line rounded-lg p-4"><Md>{f.content || '*Chưa có nội dung*'}</Md></div>
          : <textarea className="textarea font-mono text-[13px]" rows={14} maxLength={200000} value={f.content} onChange={(e) => up('content', e.target.value)} placeholder="## Triệu chứng&#10;..." />}
        <div className="text-xs text-muted mt-1 text-right">{f.content.length.toLocaleString('vi-VN')} / 200.000 ký tự</div>
      </Section>}

      {T === 'prompt' && (
        <Section title="Chi tiết prompt">
          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Mục đích — làm gì, cho ai dùng"><textarea className="textarea" rows={2} value={f.purpose} onChange={(e) => up('purpose', e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Mô hình AI đã thử"><input className="input" value={f.model_used} onChange={(e) => up('model_used', e.target.value)} placeholder="gpt-5.4" /></Field>
              <Field label="Nhãn phiên bản"><select className="select" value={f.version_label} onChange={(e) => up('version_label', e.target.value as Form['version_label'])}>
                <option value="">(tự động)</option><option value="draft">Bản nháp</option><option value="approved">Đã duyệt</option><option value="deprecated">Ngừng dùng</option></select></Field>
            </div>
            <Field label="Hướng dẫn cách dùng"><textarea className="textarea" rows={3} value={f.usage_guide} onChange={(e) => up('usage_guide', e.target.value)} /></Field>
            <Field label="Giới hạn đã biết"><textarea className="textarea" rows={3} value={f.limitations} onChange={(e) => up('limitations', e.target.value)} /></Field>
            <Field label="Ví dụ đầu vào tốt"><textarea className="textarea" rows={3} value={f.example_input} onChange={(e) => up('example_input', e.target.value)} /></Field>
            <Field label="Ví dụ đầu ra tương ứng"><textarea className="textarea" rows={3} value={f.example_output} onChange={(e) => up('example_output', e.target.value)} /></Field>
          </div>
          <div className="mt-5">
            <div className="flex items-center justify-between mb-2"><div className="text-xs font-bold text-muted">Biến của prompt (tên phải khớp {'{{...}}'})</div>
              <div className="flex gap-2">
                <button className="btn outline sm" onClick={() => {
                  const names = extractVars(f.content)
                  const have = new Set(f.variables.map((v) => varKey(v.name))); const add = names.filter((n) => !have.has(varKey(n)))
                  if (!add.length) return toast.info('Không có biến mới trong nội dung')
                  up('variables', [...f.variables, ...add.map((name) => ({ name, type: 'string' as const }))])
                }}><Wand2 size={13} />Dò biến từ nội dung</button>
                <button className="btn outline sm" onClick={() => up('variables', [...f.variables, { name: '', type: 'string' }])}><Plus size={13} />Thêm biến</button></div></div>
            <div className="flex flex-col gap-2">
              {f.variables.map((v, i) => (
                <div key={i} className="grid grid-cols-[1.2fr_.8fr_2fr_1.6fr_auto] gap-2 items-center">
                  <input className="input" placeholder="ten_bien" value={v.name} onChange={(e) => up('variables', f.variables.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                  <select className="select" value={v.type || 'string'} onChange={(e) => up('variables', f.variables.map((x, j) => (j === i ? { ...x, type: e.target.value as PromptVar['type'] } : x)))}>
                    <option value="string">Chữ ngắn</option><option value="text">Đoạn văn</option><option value="number">Số</option><option value="boolean">Có / Không</option></select>
                  <input className="input" placeholder="Mô tả" value={v.description || ''} onChange={(e) => up('variables', f.variables.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                  <input className="input" placeholder="Ví dụ" value={v.example || ''} onChange={(e) => up('variables', f.variables.map((x, j) => (j === i ? { ...x, example: e.target.value } : x)))} />
                  <button className="btn ghost icon" onClick={() => up('variables', f.variables.filter((_, j) => j !== i))} aria-label="Xóa biến"><Trash2 size={16} /></button>
                </div>))}
              {f.variables.length === 0 && <div className="text-muted text-sm">Chưa có biến.</div>}
            </div>
          </div>
        </Section>
      )}

      {T === 'runbook' && (
        <Section title="Chi tiết hướng dẫn xử lý">
          <div className="grid md:grid-cols-3 gap-4">
            <Field label="Hệ thống bị ảnh hưởng *"><input className="input" value={f.affected_system} onChange={(e) => up('affected_system', e.target.value)} /></Field>
            <Field label="Mức độ *"><select className="select" value={f.severity_level} onChange={(e) => up('severity_level', e.target.value as Form['severity_level'])}>
              <option value="">—</option>{Object.entries(SEVERITY_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Liên hệ hỗ trợ *"><input className="input" value={f.contact_info} onChange={(e) => up('contact_info', e.target.value)} /></Field>
            <Field label="Dấu hiệu nhận biết *" className="md:col-span-3"><textarea className="textarea" rows={2} value={f.symptom} onChange={(e) => up('symptom', e.target.value)} /></Field>
            <Field label="Chuẩn bị trước *" className="md:col-span-3"><textarea className="textarea" rows={2} value={f.prerequisites} onChange={(e) => up('prerequisites', e.target.value)} /></Field>
          </div>
          <div className="mt-5">
            <div className="flex items-center justify-between mb-2"><div className="text-xs font-bold text-muted">Các bước xử lý (theo thứ tự)</div>
              <button className="btn outline sm" onClick={() => up('steps', [...f.steps, { action: '', expected: '', dangerous: false }])}><Plus size={13} />Thêm bước</button></div>
            <div className="flex flex-col gap-2">
              {f.steps.map((st, i) => (
                <div key={i} className="grid grid-cols-[34px_minmax(0,1fr)_minmax(0,1fr)_auto_auto] gap-2 items-center">
                  <span className="w-8 h-8 rounded-md bg-brand-100 text-brand-fg-strong font-black grid place-items-center">{i + 1}</span>
                  <input className="input" placeholder="Làm gì" value={st.action} onChange={(e) => up('steps', f.steps.map((x, j) => (j === i ? { ...x, action: e.target.value } : x)))} />
                  <input className="input" placeholder="Kết quả mong đợi" value={st.expected} onChange={(e) => up('steps', f.steps.map((x, j) => (j === i ? { ...x, expected: e.target.value } : x)))} />
                  <label className="check text-xs"><input type="checkbox" checked={!!st.dangerous} onChange={(e) => up('steps', f.steps.map((x, j) => (j === i ? { ...x, dangerous: e.target.checked } : x)))} />Nguy hiểm</label>
                  <button className="btn ghost icon" disabled={f.steps.length <= 1} onClick={() => up('steps', f.steps.filter((_, j) => j !== i))} aria-label="Xóa bước"><Trash2 size={16} /></button>
                </div>))}
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-4 mt-5">
            <Field label="Cách xác nhận đã khắc phục *"><textarea className="textarea" rows={3} value={f.verification} onChange={(e) => up('verification', e.target.value)} /></Field>
            <Field label={`Cách hoàn tác${f.risk_level === 'R3' ? ' *' : ''}`}><textarea className="textarea" rows={3} value={f.rollback} onChange={(e) => up('rollback', e.target.value)} /></Field>
          </div>
        </Section>
      )}

      <Section title={edit ? `Tệp & ảnh đính kèm (${atts.length})` : 'Tệp & ảnh đính kèm'}
        right={<Hint text={`Tối đa ${UPLOAD_MB} MB mỗi tệp. AI chỉ đọc txt, md, csv.`} />}>
        {edit ? (
          <div className="flex flex-col gap-4">
            <Uploader itemId={Number(id)} compact onUploaded={reloadAtts} />
            <AttachmentGrid atts={atts} canWrite onChange={reloadAtts} onInsert={(md) => { up('content', (f.content ? f.content.trimEnd() + '\n\n' : '') + md + '\n'); toast.ok('Đã chèn ảnh vào cuối nội dung — nhớ bấm Lưu') }} />
          </div>
        ) : <PendingFiles files={pending} onChange={setPending} />}
      </Section>

      <Section title={aiAllowed ? 'Trợ lý AI & tùy chọn nâng cao' : 'Tùy chọn kiểm soát nâng cao'}>
        {aiAllowed && (
          <div className="flex gap-3 flex-wrap mb-4">
            <button className="btn outline" disabled={busy} onClick={askSuggest}><Sparkles size={15} />Gợi ý tóm tắt · thẻ · rủi ro</button>
            <button className="btn outline" disabled={busy} onClick={askDups}><Copy size={15} />Phát hiện trùng / mâu thuẫn</button>
            <Hint text="AI chỉ gợi ý nháp; mục Hạn chế không bao giờ được gửi cho AI." />
          </div>
        )}
        <div className="flex gap-6 flex-wrap">
          <label className="check"><input type="checkbox" checked={f.confirm_masked} onChange={(e) => up('confirm_masked', e.target.checked)} />Tôi đã che các thông tin nhạy cảm (mật khẩu, số tài khoản…)</label>
          {!edit && <label className="check"><input type="checkbox" checked={f.allow_duplicate} onChange={(e) => up('allow_duplicate', e.target.checked)} />Vẫn tạo dù đã có bài tên gần giống</label>}
          {edit && <label className="check"><input type="checkbox" checked={f.minor_edit} onChange={(e) => up('minor_edit', e.target.checked)} />Chỉ sửa nhỏ (không cần duyệt lại)</label>}
        </div>
      </Section>

      </div>
      </div>

      {sugg && (
        <Modal title="Gợi ý từ AI" size="md" onClose={() => setSugg(null)} footer={<><button className="btn outline" onClick={() => setSugg(null)}>Bỏ qua</button><button className="btn" onClick={applySuggest}>Áp dụng</button></>}>
          <div className="flex flex-col gap-3 text-sm">
            <div><b>Tóm tắt:</b> {sugg.summary}</div>
            <div className="flex items-center gap-2"><b>Mức rủi ro:</b> <Pill tone="warn" sm>{sugg.risk_level}</Pill><span className="text-muted">{sugg.risk_reason}</span></div>
            {sugg.title_suggestion && <div><b>Tiêu đề gợi ý:</b> {sugg.title_suggestion}</div>}
            <div className="flex gap-1 flex-wrap"><b>Thẻ:</b>{(sugg.tags || []).length ? sugg.tags.map((t: { id: number; name: string }) => <Pill key={t.id} tone="soft" sm>#{t.name}</Pill>) : ' (không có)'}</div>
            {sugg.missing_info?.length > 0 && <div><b>Còn thiếu:</b><ul className="m-0 pl-5">{sugg.missing_info.map((m: string) => <li key={m}>{m}</li>)}</ul></div>}
            <div className="text-xs text-muted">{sugg.note} · {sugg.model} · ${sugg.cost_usd}</div>
          </div>
        </Modal>)}
      {dups && (
        <Modal title="Kiểm tra trùng lặp / mâu thuẫn" size="md" onClose={() => setDups(null)} footer={<button className="btn" onClick={() => setDups(null)}>Đóng</button>}>
          {dups.findings?.length ? (
            <div className="flex flex-col gap-3">{dups.findings.map((x: any) => (
              <div key={x.item_id} className="p-3 rounded-lg border border-line">
                <div className="flex items-center gap-2"><Pill sm tone={x.relation === 'contradicts' ? 'bad' : 'warn'}>{x.relation === 'contradicts' ? 'Mâu thuẫn' : x.relation === 'duplicate' ? 'Trùng' : x.relation}</Pill>
                  <a className="font-bold cursor-pointer text-brand-fg-strong" onClick={() => window.open(`#/items/${x.item_id}`, '_blank')}>#{x.item_id} {x.title}</a></div>
                <div className="text-sm mt-1">{x.reason}</div></div>))}</div>
          ) : <div className="text-center py-6 font-semibold text-green-700">Không phát hiện mục trùng hoặc mâu thuẫn (đã so sánh {dups.compared}).</div>}
          <div className="text-xs text-muted mt-3">{dups.note}</div>
        </Modal>)}
    </div>
  )
}

/** Bài viết dùng trang soạn tối giản (ArticleEditor) cho cả tạo mới và sửa; các loại khác dùng biểu mẫu chung ở trên. */
export default function ItemForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const loc = useLocation()
  const hasImport = !!(loc.state as { sopImport?: unknown } | null)?.sopImport
  const preType = sp.get('type')
  const [type, setType] = useState<string | null>(id ? null : (hasImport || sp.get('title')) ? 'other' : (preType || 'article'))
  useEffect(() => { if (id) get<{ type: string }>(`/items/${id}`).then((d) => setType(d.type)).catch(() => setType('other')) }, [id])
  if (type === null) return <Loading />
  return type === 'article' ? <Suspense fallback={<Loading />}><ArticleEditor /></Suspense> : <ItemFormInner />
}
