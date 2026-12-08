// Soạn / sửa Mẫu câu hỏi (prompt cho AI): một trang đơn giản. Chọn Nhóm, "Điền nhanh" từ tệp hoặc ghi chú (không dùng AI), hoặc bắt đầu từ mẫu có sẵn.
// Chỉ bắt buộc: Tên mẫu + Lời dặn cho AI (có ít nhất một dòng; nên có vai trò, nhiệm vụ, dữ liệu đầu vào, định dạng kết quả). Ô cần điền tự nhận từ {{…}}. "Thử mẫu" ghép câu hỏi hoàn chỉnh, chỉ gửi trợ lý khi người dùng bấm.
import { usePublishUi } from '../lib/publish'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref, type TextareaHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { Check, ChevronDown, Clipboard, Eye, FolderOpen, Loader2, Play, Plus, Save, Send, Sparkles, Upload, X } from 'lucide-react'
import { DriveLinkButton, DriveLinkModal } from '../components/upload/DriveLink'
import { ApiError, LocalFile, download, fromBrowserFile, get, pickLocalFiles, post, postFiles, put } from '../lib/api'
import { COMMON_SLOTS, PARTS, PROMPT_TEMPLATES, PromptParseResult, PromptParsed, PromptTpl, extractVars, fillText, hintFor, joinEx, missingVars, slugVar, splitEx, varKey, varRe } from '../lib/promptDraft'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import type { ItemDetail, PromptVar } from '../lib/types'
import { useSheetBack } from '../components/runbook/useSheetBack'
import { Loading, ErrorBox } from '../components/shared'
import { useAuth } from '../store/auth'
import { useChat } from '../store/chat'
import { confirmDialog, toast } from '../store/ui'
import { todayStr } from '../lib/format'

interface VI { label: string; example: string }
interface F { title: string; spaceId: number | ''; tagIds: number[]; content: string; when: string; in1: string; out1: string; in2: string; out2: string; ex2: boolean; note: string; model: string; vinfo: Record<string, VI> }
const blank = (): F => ({ title: '', spaceId: '', tagIds: [], content: '', when: '', in1: '', out1: '', in2: '', out2: '', ex2: false, note: '', model: '', vinfo: {} })
const str = (v: unknown) => (v == null ? '' : String(v))
function Grow({ taRef, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { taRef?: Ref<HTMLTextAreaElement> }) {
  const r = useRef<HTMLTextAreaElement | null>(null)
  const fit = () => { const e = r.current; if (e) { e.style.height = 'auto'; e.style.height = `${e.scrollHeight + 2}px` } }
  useLayoutEffect(fit, [props.value])
  useEffect(() => { window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit) }, [])
  return <textarea ref={(el) => { r.current = el; if (typeof taRef === 'function') taRef(el); else if (taRef) (taRef as { current: HTMLTextAreaElement | null }).current = el }} rows={1} {...props} className={`textarea grow ${props.className || ''}`} />
}

/** Tấm trượt từ dưới (điện thoại) hoặc hộp giữa màn hình (máy tính). Back Android đóng tấm. */
function Sheet({ title, onClose, children, foot }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k) }, []) // eslint-disable-line
  return createPortal(
    <div className="pmt-ov" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="pmt-sheet" role="dialog" aria-label={title}>
        <div className="pmt-sh"><b>{title}</b><button type="button" className="rbk-ic" onClick={onClose} aria-label="Đóng"><X size={18} /></button></div>
        <div className="pmt-sb">{children}</div>
        {foot && <div className="pmt-sf">{foot}</div>}
      </div>
    </div>, document.body)
}

export default function PromptEditor() {
  const pub = usePublishUi()
  const { id } = useParams()
  const edit = !!id
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const user = useAuth((s) => s.user)
  const spaces = useAuth((s) => s.spaces)
  const tags = useAuth((s) => s.tags)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const chat = useChat()
  const [f, setF] = useState<F>(blank)
  const [loading, setLoading] = useState(edit)
  const [loadErr, setLoadErr] = useState<ApiError | null>(null)
  const [locked, setLocked] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<'' | 'draft' | 'submit'>('')
  const [similar, setSimilar] = useState<{ id: number; title: string }[] | null>(null)
  const [titleEdited, setTitleEdited] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [fast, setFast] = useState({ open: !edit, text: '', busy: false, note: '' })
  const [driveOpen, setDriveOpen] = useState(false) // lấy tệp từ link Google Drive (cách thứ hai cạnh chọn tệp)
  const [multi, setMulti] = useState<PromptParsed[] | null>(null)
  const [tplOpen, setTplOpen] = useState(false)
  const [filled, setFilled] = useState<Set<string>>(new Set())
  const [sheet, setSheet] = useState<'' | 'group' | 'slot' | 'part' | 'try' | 'preview'>('')
  const [slotName, setSlotName] = useState('')
  const [tryVals, setTryVals] = useState<Record<string, string>>({})
  useSheetBack(sheet !== '', () => { setSheet(''); setSlotName('') }) // Back Android đóng tấm (gọi ở đây, không trong tấm, để không bị đóng nhầm khi mở lần đầu)
  const taRef = useRef<HTMLTextAreaElement | null>(null)
  const caret = useRef<number | null>(null)
  const up = <K extends keyof F>(k: K, v: F[K]) => { setF((p) => ({ ...p, [k]: v })); setFilled((s) => { if (!s.has(k)) return s; const n = new Set(s); n.delete(k); return n }); setErrs((e) => { if (!e[k]) return e; const { [k]: _x, ...rest } = e; return rest }) }
  const isAdmin = user?.role === 'admin' || user?.role === 'moderator'

  useEffect(() => { if (!edit && f.spaceId === '' && spaces.length) setF((p) => ({ ...p, spaceId: (spaces.find((s) => s.name !== 'Chưa phân loại') ?? spaces[0]).id })) }, [spaces, edit]) // eslint-disable-line
  useEffect(() => {
    if (!id) return
    get<ItemDetail & { tags?: { id: number }[] }>(`/items/${id}`).then((d) => {
      const x = (d.detail || {}) as Record<string, unknown>
      const [i1, i2] = splitEx(str(x.example_input)); const [o1, o2] = splitEx(str(x.example_output))
      const vinfo: Record<string, VI> = {}
      for (const v of (Array.isArray(x.variables) ? x.variables : []) as PromptVar[]) vinfo[v.name] = { label: str(v.description), example: str(v.example) }
      setF({ title: d.title, spaceId: d.space?.id ?? '', tagIds: (d.tags || []).map((t) => t.id), content: str(d.content), when: str(x.usage_guide), in1: i1, out1: o1, in2: i2, out2: o2, ex2: !!(i2 || o2), note: str(x.limitations), model: str(x.model_used), vinfo })
      setTitleEdited(true); setLocked(d.status === 'pending'); setMoreOpen(!!str(x.limitations) || !!str(x.model_used))
    }).catch((e) => setLoadErr(e)).finally(() => setLoading(false))
  }, [id])
  useEffect(() => {
    const onIn = (e: FocusEvent) => { const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA)$/.test(t.tagName)) window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300) }
    document.addEventListener('focusin', onIn); return () => document.removeEventListener('focusin', onIn)
  }, [])

  const names = useMemo(() => extractVars(f.content), [f.content])
  const info = (n: string): VI => { const o = f.vinfo[n] ?? Object.entries(f.vinfo).find(([k]) => varKey(k) === varKey(n))?.[1]; const h = hintFor(n); return { label: o?.label ?? h.label, example: o?.example ?? h.example } }
  const setInfo = (n: string, p: Partial<VI>) => setF((c) => ({ ...c, vinfo: { ...c.vinfo, [n]: { ...info(n), ...p } } }))
  const groupText = useMemo(() => {
    const s = spaces.find((x) => x.id === f.spaceId)?.name || ''
    const t = f.tagIds.map((i) => tags.find((x) => x.id === i)?.name).filter(Boolean).join(', ')
    return [s, t].filter(Boolean).join(' › ')
  }, [spaces, tags, f.spaceId, f.tagIds])
  const categoryTags = useMemo(() => tags.filter((t) => t.kind === 'category'), [tags])

  function applyTemplate(t: PromptTpl) {
    const dirty = f.title.trim() || f.content.trim()
    const go = () => {
      const [i1] = [t.exIn]; const o1 = t.exOut
      setF((p) => ({ ...p, title: t.title, content: t.content, when: t.when, in1: i1, out1: o1, in2: '', out2: '', ex2: false, note: t.note, vinfo: {} }))
      setTitleEdited(true); setTplOpen(false); setErrs({}); setFilled(new Set())
      toast.ok('Đã điền sẵn từ mẫu. Hãy sửa lại cho đúng thực tế của bạn.')
    }
    if (!dirty) return go()
    void confirmDialog('Dùng mẫu này?', 'Nội dung đang soạn sẽ được thay bằng nội dung mẫu.', { okText: 'Dùng mẫu' }).then((ok) => { if (ok) go() })
  }

  function applyParsed(r: PromptParseResult) {
    const p = r.prompts[0]
    if (!p) return
    const got = new Set<string>()
    setF((cur) => {
      const n = { ...cur }
      const set = <K extends keyof F>(k: K, v: F[K], has: boolean) => { if (has) { n[k] = v; got.add(k) } }
      set('title', p.title.trim(), !!p.title.trim() && !titleEdited)
      set('content', p.content.trim(), !!p.content.trim())
      set('when', p.when.trim(), !!p.when.trim())
      const [i1, i2] = splitEx(p.example_in); const [o1, o2] = splitEx(p.example_out)
      set('in1', i1, !!i1); set('out1', o1, !!o1)
      if (i2 || o2) { n.in2 = i2; n.out2 = o2; n.ex2 = true }
      set('note', p.note.trim(), !!p.note.trim())
      if (p.space_id) n.spaceId = p.space_id
      if (p.tag_ids?.length) n.tagIds = p.tag_ids
      n.vinfo = {}
      return n
    })
    setFilled(got); setErrs({})
    if (!titleEdited && p.title.trim()) setTitleEdited(true)
    if (p.note.trim() || p.when.trim()) setMoreOpen(!!p.note.trim())
  }
  async function quickFill(file?: LocalFile) {
    if (fast.busy) return
    if (!file && fast.text.trim().length < 10) return
    setFast((s) => ({ ...s, busy: true, note: '' })); setMulti(null)
    try {
      const r = file ? await postFiles<PromptParseResult>('/prompts/import/parse', [file], { text: fast.text.trim() || undefined }, 1) : await post<PromptParseResult>('/prompts/import/parse', { text: fast.text.trim() })
      applyParsed(r)
      window.setTimeout(() => document.getElementById('pmt-f-title')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150)
      toast.ok(file ? 'Đã điền từ tệp, kiểm tra lại' : 'Đã điền từ ghi chú, kiểm tra lại')
      if (r.prompts.length > 1) setMulti(r.prompts)
      const extra = r.prompts.length > 1 ? ` Tệp có ${r.prompts.length} mẫu, đã lấy mẫu đầu.` : ''
      setFast((s) => ({ ...s, busy: false, note: `Đã điền ${file ? 'từ tệp' : 'từ ghi chú'}, kiểm tra lại các ô có dấu xanh.${extra}` }))
    } catch (e) {
      const er = e as ApiError
      setFast((s) => ({ ...s, busy: false, note: er.status === 422 ? 'Chưa thấy lời dặn nào trong nội dung này. Hãy viết lời dặn cho AI, chỗ cần điền để trong {{ }}.' : er.full || 'Chưa đọc được. Thử lại hoặc nhập tay nhé.' }))
    }
  }
  async function importAll() {
    if (!multi || f.spaceId === '') return
    if (!(await confirmDialog(`Nhập cả ${multi.length} mẫu?`, 'Các mẫu được lưu thành bản nháp ở lĩnh vực đã chọn (mẫu có nhóm riêng thì vào nhóm đó). Chưa gửi duyệt.', { okText: 'Nhập hết' }))) return
    try {
      const r = await post<{ created: number; failed: number }>('/prompts/import/commit', { space_id: Number(f.spaceId), submit: false, prompts: multi.map((p) => ({ group: p.group, title: p.title, content: p.content, when: p.when, example_in: p.example_in, example_out: p.example_out, note: p.note, space_id: p.space_id, tag_ids: p.tag_ids })) })
      toast.ok(`Đã tạo ${r.created} mẫu nháp${r.failed ? `, ${r.failed} mẫu chưa tạo được (trùng tên hoặc thiếu)` : ''}`)
      nav('/kho-tri-thuc?kho=all&xem=ds&type=prompt&status=draft')
    } catch (e) { toast.error(e instanceof ApiError ? e.full : e) }
  }
  const lastText = useRef('')
  const autoFill = () => { const t = fast.text.trim(); if (t.length < 10 || t === lastText.current || fast.busy) return; lastText.current = t; void quickFill() }
  useEffect(() => {
    if (!fast.open) return
    const t = fast.text.trim()
    if (t.length < 10 || t === lastText.current) return
    const h = window.setTimeout(autoFill, 1000)
    return () => window.clearTimeout(h)
  }, [fast.text]) // eslint-disable-line
  const [drag, setDrag] = useState(false)
  async function dropFile(file: File) { try { await quickFill(await fromBrowserFile(file)) } catch (e) { toast.error(e) } }
  async function getTemplate(format: 'xlsx' | 'docx' | 'csv') {
    try {
      const r = await download('/prompts/template', { format }, `mau-cau-hoi.${format}`, [{ name: format === 'docx' ? 'Word' : format === 'csv' ? 'CSV' : 'Excel', extensions: [format] }])
      if (!r.canceled) toast.ok('Đã lưu tệp mẫu')
    } catch (e) { toast.error(e) }
  }
  async function pickFile() { try { const [file] = await pickLocalFiles(false); if (file) await quickFill(file) } catch (e) { toast.error(e) } }

  function insertSlot(label: string) {
    const name = slugVar(label)
    if (!name) return toast.warn('Hãy gõ tên chỗ cần điền, ví dụ "Tên khách hàng".')
    const tag = `{{${name}}}`
    const at = caret.current ?? f.content.length
    const next = `${f.content.slice(0, at)}${tag}${f.content.slice(at)}`
    setF((p) => ({ ...p, content: next, vinfo: p.vinfo[name] ? p.vinfo : { ...p.vinfo, [name]: { label: label.trim(), example: hintFor(name).example } } }))
    caret.current = at + tag.length
    setSheet(''); setSlotName(''); setErrs((e) => { const { content: _c, ...r } = e; return r })
    window.setTimeout(() => { const el = taRef.current; if (el) { el.focus(); el.setSelectionRange(at + tag.length, at + tag.length) } }, 80)
  }

  function addPart(head: string) {
    const cur = f.content.replace(/\s+$/, '')
    const next = `${cur}${cur ? '\n\n' : ''}${head} `
    setF((p) => ({ ...p, content: next }))
    caret.current = next.length
    setSheet('')
    setErrs((e) => { const { content: _c, ...r } = e; return r })
    window.setTimeout(() => { const el = taRef.current; if (el) { el.focus(); el.setSelectionRange(next.length, next.length); el.scrollIntoView({ block: 'center', behavior: 'smooth' }) } }, 80)
  }

  function validate(): Record<string, string> {
    const e: Record<string, string> = {}
    if (f.title.trim().length < 3) e.title = 'Hãy đặt tên mẫu (ít nhất 3 chữ), ví dụ "Soạn email trả lời khách".'
    if (!f.content.trim()) e.content = 'Hãy viết lời dặn cho AI (ít nhất một dòng).'
    return e
  }
  function focusFirst(e: Record<string, string>) {
    const target = e.title ? 'pmt-f-title' : 'pmt-f-content'
    window.setTimeout(() => { const el = document.getElementById(target); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); (el as HTMLElement | null)?.focus() }, 30)
  }
  const variables = (): PromptVar[] => names.map((n) => { const i = info(n); return { name: n, type: hintFor(n).long ? 'text' : 'string', description: i.label || undefined, example: i.example || undefined } })

  async function save(submit: boolean, allowDup = false) {
    const e = validate(); setErrs(e)
    if (Object.keys(e).length) { focusFirst(e); return toast.warn(Object.values(e)[0]) }
    setBusy(submit ? 'submit' : 'draft'); setSimilar(null)
    const opt = (s: string) => (edit ? s.trim() : s.trim() || undefined)
    const body: Record<string, unknown> = {
      title: f.title.trim(), summary: f.when.trim().slice(0, 300) || undefined, risk_level: 'R2', content: f.content.trim(), variables: variables(),
      usage_guide: opt(f.when), example_input: opt(joinEx(f.in1, f.ex2 ? f.in2 : '')), example_output: opt(joinEx(f.out1, f.ex2 ? f.out2 : '')), limitations: opt(f.note), model_used: opt(f.model),
      tags: f.tagIds, effective_date: edit ? undefined : todayStr(),
    }
    if (edit) { body.change_note = 'Sửa mẫu câu hỏi'; if (f.spaceId !== '') body.space_id = Number(f.spaceId) } else { body.type = 'prompt'; body.space_id = Number(f.spaceId); if (allowDup) body.allow_duplicate = true }
    try {
      const r = edit ? await put<{ id: number }>(`/items/${id}`, body) : await post<{ id: number }>('/items', body)
      const tid = edit ? Number(id) : r.id
      if (submit) {
        try { await post(`/items/${tid}/submit`, pub.extra); toast.ok(pub.admin ? 'Đã đăng' : 'Đã lưu và gửi duyệt') } catch (e2) { toast.warn(`Đã lưu nháp nhưng chưa gửi duyệt được: ${e2 instanceof ApiError ? e2.full : (e2 as Error).message}`) }
      } else toast.ok('Đã lưu nháp')
      nav(`/items/${tid}`)
    } catch (e3) {
      const er = e3 as ApiError
      if (er.code === 'item_pending_review') { setLocked(true); return }
      if (er.status === 409 && /Similar items|allow_duplicate/i.test(er.full || '')) { setSimilar(er.similar || []); return }
      toast.error(er.full || 'Chưa lưu được. Thử lại nhé.')
    } finally { setBusy('') }
  }
  async function withdraw() { try { await post(`/items/${id}/withdraw`, {}); setLocked(false); toast.ok('Đã rút về nháp, bạn sửa được rồi') } catch (e) { toast.error(e instanceof ApiError ? e.full : e) } }

  const full = fillText(f.content, tryVals, (n) => info(n).label || n)
  const lack = missingVars(f.content, tryVals)
  const allFilled = lack.length === 0
  const field = user?.ui_level === 'simple' && user.role !== 'admin' && user.role !== 'ceo'
  const askPath = field ? '/hoi' : '/ai'
  const aiAllowed = isPathReleased(askPath, user?.role, stage, adminPreview)
  async function copyFull() { try { await navigator.clipboard.writeText(full); toast.ok('Đã sao chép lời dặn') } catch { toast.warn('Chưa sao chép được, hãy chọn chữ rồi sao chép tay.') } }
  function sendToAssistant() { if (lack.length) return toast.warn(`Còn thiếu: ${lack.map((n) => info(n).label || n).join(', ')}`); nav(askPath); void chat.ask(full) }

  if (loading) return <Loading />
  if (loadErr) return <ErrorBox error={loadErr} />
  if (edit && locked) {
    return (
      <div className="rbk-ed"><div className="rbk-card rbk-lock" role="alert"><b>Bài đang chờ duyệt, chưa sửa được</b><p>Người duyệt đang xem đúng bản này. Muốn sửa, hãy rút về nháp; sửa xong gửi duyệt lại.</p>
        <div className="rbk-row"><button className="btn" onClick={() => void withdraw()}>Rút về nháp để sửa</button><button className="btn outline" onClick={() => nav(`/items/${id}`)}>Quay lại</button></div></div></div>)
  }
  const dot = (k: string) => (filled.has(k) ? <i className="rbk-dot" title="Điền sẵn, hãy kiểm tra lại" aria-label="Điền sẵn, hãy kiểm tra lại" /> : null)
  const errMsg = (k: string) => (errs[k] ? <div className="rbk-err" role="alert">{errs[k]}</div> : null)
  const openTry = () => { if (!f.content.trim()) { setErrs((e) => ({ ...e, content: 'Hãy viết lời dặn cho AI trước khi thử.' })); return focusFirst({ content: 'x' }) } setSheet('try') }

  return (
    <div className="rbk-ed pmt-ed">
      <header className="rbk-head"><h1>{edit ? 'Sửa mẫu câu hỏi' : 'Mẫu câu hỏi mới'}</h1></header>
      <div className="rbk-pick">
        <button type="button" className="rbk-pick-btn" aria-haspopup="dialog" aria-label="Chọn nhóm" onClick={() => setSheet('group')}>
          <FolderOpen size={16} aria-hidden />
          <span className={clsx('t', !groupText && 'ph')}>{groupText ? groupText.split(' › ').map((p, i, a) => <span key={i}>{p}{i < a.length - 1 && <em> › </em>}</span>) : 'Chọn nhóm'}</span>
          <ChevronDown size={16} aria-hidden />
        </button>
      </div>
      {edit && !fast.open && <button type="button" className="rbk-link rbk-refill" onClick={() => setFast((s) => ({ ...s, open: true }))}><Sparkles size={16} aria-hidden />Điền lại từ ghi chú hoặc tệp</button>}
      {fast.open && (
        <div className="rbk-panel rbk-fast">
          <div role="button" tabIndex={0} aria-busy={fast.busy} className={clsx('rbk-drop', drag && 'over', fast.busy && 'busy')}
            onClick={() => { if (!fast.busy) void pickFile() }} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !fast.busy) { e.preventDefault(); void pickFile() } }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const file = e.dataTransfer.files?.[0]; if (file && !fast.busy) void dropFile(file) }}>
            {fast.busy ? <Loader2 size={22} className="animate-spin" aria-hidden /> : <Upload size={22} aria-hidden />}
            <b>{fast.busy ? 'Đang đọc…' : 'Chọn tệp hoặc dán ghi chú'}</b>
          </div>
          <DriveLinkButton onClick={() => setDriveOpen(true)} disabled={fast.busy} />
          {driveOpen && <DriveLinkModal exts="csv,tsv,txt,md,xlsx,docx" formats="Excel, CSV, Word, TXT, MD" onFile={(f) => void quickFill(f)} onClose={() => setDriveOpen(false)} />}
          <Grow id="pmt-fast" className="rbk-fast-ta" aria-label="Dán ghi chú hoặc lời dặn cho AI để điền giúp" value={fast.text} onChange={(e) => setFast((s2) => ({ ...s2, text: e.target.value, note: '' }))} onBlur={autoFill} placeholder="Dán lời dặn cho AI hoặc ghi chú vào đây" />
          {fast.note && <div className="rbk-note" role="status">{fast.note}</div>}
          {multi && isAdmin && <button type="button" className="btn outline sm pmt-multi" onClick={() => void importAll()}><Plus size={16} aria-hidden />Nhập cả {multi.length} mẫu trong tệp</button>}
          <div className="rbk-fast-foot">
            <span className="rbk-dlrow">Mẫu:
              <button type="button" className="rbk-link" onClick={() => void getTemplate('xlsx')}>Excel</button>
              <button type="button" className="rbk-link" onClick={() => void getTemplate('csv')}>CSV</button>
              <button type="button" className="rbk-link" onClick={() => void getTemplate('docx')}>Word</button></span>
            {!edit ? <button type="button" className="rbk-link" aria-expanded={tplOpen} onClick={() => setTplOpen((o) => !o)}>Mẫu có sẵn <ChevronDown size={14} aria-hidden /></button>
              : <button type="button" className="rbk-link" onClick={() => setFast((s2) => ({ ...s2, open: false }))}>Thu gọn</button>}
          </div>
          {tplOpen && !edit && <div className="rbk-tplist" role="group" aria-label="Mẫu có sẵn">{PROMPT_TEMPLATES.map((t) => <button key={t.id} type="button" onClick={() => applyTemplate(t)}>{t.name}</button>)}</div>}
        </div>)}

      <div className="rbk-cols">
        <div className="rbk-main">
          <div className="rbk-card">
            <section className="rbk-sec" aria-label="Lời dặn cho AI">
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="pmt-f-title">Tên mẫu <span className="req" aria-label="bắt buộc">*</span> {dot('title')}</label>
                <input id="pmt-f-title" className={clsx('input', errs.title && 'bad')} value={f.title} maxLength={200} placeholder="Soạn email trả lời khách" onChange={(e) => { setTitleEdited(true); up('title', e.target.value) }} aria-invalid={!!errs.title} />
                {errMsg('title')}
              </div>
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="pmt-f-content">Lời dặn cho AI <span className="req" aria-label="bắt buộc">*</span> {dot('content')}</label>
                <Grow id="pmt-f-content" taRef={taRef} className={clsx('pmt-ta', errs.content && 'bad')} value={f.content} maxLength={20000} aria-invalid={!!errs.content}
                  placeholder={'Bạn là… Nhiệm vụ: … Kết quả trả về dạng: … Chỗ cần điền mỗi lần dùng thì bấm "Chèn ô điền".'}
                  onChange={(e) => { caret.current = e.target.selectionStart; up('content', e.target.value) }} onSelect={(e) => { caret.current = e.currentTarget.selectionStart }} onBlur={(e) => { caret.current = e.currentTarget.selectionStart }} />
                {errMsg('content')}
                <div className="pmt-tools">
                  <button type="button" className="btn outline sm" onClick={() => setSheet('slot')}><Plus size={16} aria-hidden />Chèn ô điền</button>
                  <button type="button" className="btn outline sm" onClick={openTry}><Play size={16} aria-hidden />Thử mẫu</button>
                  <button type="button" className="btn outline sm" onClick={() => setSheet('part')}><Plus size={16} aria-hidden />Thêm phần</button>
                </div>
              </div>
              {names.length > 0 && (
                <div className="rbk-fld" aria-label="Ô cần điền">
                  <div className="rbk-lab">Ô cần điền <span className="pmt-cnt">{names.length}</span></div>
                  <ul className="pmt-slots">
                    {names.map((n) => { const i = info(n); return (
                      <li key={n} className="pmt-slot">
                        <code>{`{{${n}}}`}</code>
                        <input className="input" value={i.label} maxLength={80} placeholder="Tên ô, ví dụ: Tên khách hàng" aria-label={`Tên ô ${n}`} onChange={(e) => setInfo(n, { label: e.target.value })} />
                        <input className="input" value={i.example} maxLength={120} placeholder="Ví dụ: Chị Lan" aria-label={`Ví dụ cho ô ${n}`} onChange={(e) => setInfo(n, { example: e.target.value })} />
                      </li>) })}
                  </ul>
                </div>)}
            </section>

            <section className="rbk-sec" aria-label="Dùng khi nào">
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="pmt-f-when">Dùng khi nào {dot('when')}</label>
                <input id="pmt-f-when" className="input" value={f.when} maxLength={300} placeholder="Cần trả lời nhanh khiếu nại của khách" onChange={(e) => up('when', e.target.value)} />
              </div>
            </section>

            <section className="rbk-sec" aria-label="Ví dụ">
              <h2>Ví dụ {dot('in1')}</h2>
              <div className="pmt-ex">
                <Grow value={f.in1} placeholder="Điền vào: ví dụ nội dung cho các ô" maxLength={3000} aria-label="Ví dụ điền vào" onChange={(e) => up('in1', e.target.value)} />
                <Grow value={f.out1} placeholder="Kết quả mong đợi" maxLength={3000} aria-label="Ví dụ kết quả mong đợi" onChange={(e) => up('out1', e.target.value)} />
              </div>
              {f.ex2
                ? <div className="pmt-ex"><Grow value={f.in2} placeholder="Ví dụ 2: điền vào" maxLength={3000} aria-label="Ví dụ 2 điền vào" onChange={(e) => up('in2', e.target.value)} /><Grow value={f.out2} placeholder="Ví dụ 2: kết quả mong đợi" maxLength={3000} aria-label="Ví dụ 2 kết quả" onChange={(e) => up('out2', e.target.value)} /></div>
                : <button type="button" className="btn outline sm rbk-addstep" onClick={() => setF((p) => ({ ...p, ex2: true }))}><Plus size={16} aria-hidden />Thêm ví dụ thứ 2</button>}
            </section>

            <details className="rbk-sec rbk-more" open={moreOpen} onToggle={(e) => setMoreOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary><ChevronDown size={16} aria-hidden />Thêm chi tiết</summary>
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="pmt-f-note">Giới hạn, lưu ý {dot('note')}</label>
                <textarea id="pmt-f-note" className="textarea" rows={2} value={f.note} maxLength={2000} placeholder="Không dán số liệu mật, đọc lại trước khi gửi…" onChange={(e) => up('note', e.target.value)} />
              </div>
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="pmt-f-model">Mô hình AI</label>
                <input id="pmt-f-model" className="input" value={f.model} maxLength={100} placeholder="Để trống: dùng mặc định của hệ thống" onChange={(e) => up('model', e.target.value)} />
              </div>
            </details>
          </div>

          {similar && (
            <div className="rbk-card rbk-dup" role="alert"><b>Đã có mẫu gần giống</b>
              <ul>{similar.map((x) => <li key={x.id}><a href={`#/items/${x.id}`} target="_blank" rel="noreferrer">{x.title}</a></li>)}</ul>
              <p>Nên mở mẫu cũ để sửa thay vì tạo thêm. Nếu đây đúng là mẫu khác thì bấm "Vẫn tạo mới".</p>
              <button type="button" className="btn outline sm" onClick={() => void save(false, true)}>Vẫn tạo mới</button></div>)}

          <div className="rbk-bar">
            <button type="button" className="btn ghost sm rbk-pv-btn" aria-label="Xem trước" onClick={() => setSheet('preview')}><Eye size={16} aria-hidden /><span className="lbl">Xem trước</span></button>
            <button type="button" className="btn outline sm" disabled={!!busy} onClick={() => void save(false)}>{busy === 'draft' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />}Lưu nháp</button>
            {pub.tick}
            <button type="button" className="btn sm" disabled={!!busy} onClick={() => void save(true)}>{busy === 'submit' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />}{pub.label}</button>
          </div>
        </div>
        <aside className="rbk-side" aria-label="Xem trước"><div className="rbk-side-in"><div className="rbk-lab">Xem trước</div><Preview f={f} names={names} info={info} path={groupText} /></div></aside>
      </div>

      {sheet === 'preview' && <Sheet title="Xem trước" onClose={() => setSheet('')}><Preview f={f} names={names} info={info} path={groupText} /></Sheet>}

      {sheet === 'group' && (
        <Sheet title="Chọn nhóm" onClose={() => setSheet('')} foot={<button type="button" className="btn" onClick={() => setSheet('')}>Xong</button>}>
          <div className="pmt-gl">Lĩnh vực</div>
          {spaces.map((s) => (
            <button key={s.id} type="button" role="option" aria-selected={f.spaceId === s.id} className={clsx('rbk-opt', f.spaceId === s.id && 'on')} onClick={() => up('spaceId', s.id)}><span className="nm">{s.name}</span>{f.spaceId === s.id && <Check size={16} aria-hidden />}</button>))}
          {categoryTags.length > 0 && <>
            <div className="pmt-gl">Nhóm nhỏ (chọn tối đa 3, có thể bỏ trống)</div>
            {categoryTags.map((t) => { const on = f.tagIds.includes(t.id); return (
              <button key={t.id} type="button" role="option" aria-selected={on} className={clsx('rbk-opt', on && 'on')}
                onClick={() => { if (!on && f.tagIds.length >= 3) return toast.warn('Chọn tối đa 3 nhóm nhỏ.'); up('tagIds', on ? f.tagIds.filter((i) => i !== t.id) : [...f.tagIds, t.id]) }}>
                <span className="nm">{t.name}</span>{on && <Check size={16} aria-hidden />}</button>) })}
          </>}
        </Sheet>)}

      {sheet === 'part' && (
        <Sheet title="Thêm phần cho lời dặn" onClose={() => setSheet('')}>
          <p className="pmt-p">Một lời dặn tốt nên có đủ các phần dưới đây. Bấm để thêm tiêu đề phần vào cuối rồi viết tiếp.</p>
          {PARTS.map((x) => (
            <button key={x.key} type="button" className="rbk-opt" disabled={f.content.includes(x.head)} onClick={() => addPart(x.head)}><span className="nm">{x.head.replace(':', '')}<small>{x.hint}</small></span>{f.content.includes(x.head) ? <Check size={16} aria-hidden /> : <Plus size={16} aria-hidden />}</button>))}
        </Sheet>)}

      {sheet === 'slot' && (
        <Sheet title="Chèn ô điền" onClose={() => { setSheet(''); setSlotName('') }}>
          <p className="pmt-p">Chỗ nào người dùng cần điền mỗi lần, hãy chèn một ô. Bấm một gợi ý hoặc gõ tên ô.</p>
          <div className="pmt-chips">{COMMON_SLOTS.map((s) => <button key={s} type="button" className="rbk-sug" onClick={() => insertSlot(s)}>{s}</button>)}</div>
          <div className="rbk-addrow pmt-addrow">
            <input className="input" autoFocus value={slotName} maxLength={60} placeholder="Tên ô khác, ví dụ: Số lô" aria-label="Tên ô khác" onChange={(e) => setSlotName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); insertSlot(slotName) } }} />
            <button type="button" className="btn" onClick={() => insertSlot(slotName)}>Chèn</button>
          </div>
        </Sheet>)}

      {sheet === 'try' && (
        <Sheet title="Thử mẫu" onClose={() => setSheet('')}
          foot={<><button type="button" className="btn outline" onClick={() => void copyFull()}><Clipboard size={16} aria-hidden />Sao chép</button>
            {aiAllowed && <button type="button" className="btn" disabled={!allFilled || !full.trim()} title={allFilled ? '' : 'Điền hết các ô trước'} onClick={sendToAssistant}><Send size={16} aria-hidden />Gửi cho trợ lý</button>}</>}>
          {names.length === 0 ? <p className="pmt-p">Mẫu này chưa có ô cần điền. Lời dặn sẽ được gửi nguyên văn.</p>
            : names.map((n) => { const i = info(n); const long = hintFor(n).long; return (
              <div key={n} className="rbk-fld pmt-tf">
                <label className="rbk-lab" htmlFor={`pmt-t-${names.indexOf(n)}`}>{i.label || n}</label>
                {long ? <Grow id={`pmt-t-${names.indexOf(n)}`} value={tryVals[n] || ''} placeholder={i.example ? `Ví dụ: ${i.example}` : ''} onChange={(e) => setTryVals((v) => ({ ...v, [n]: e.target.value }))} />
                  : <input id={`pmt-t-${names.indexOf(n)}`} className="input" value={tryVals[n] || ''} placeholder={i.example ? `Ví dụ: ${i.example}` : ''} onChange={(e) => setTryVals((v) => ({ ...v, [n]: e.target.value }))} />}
              </div>) })}
          <div className="rbk-lab pmt-gl2">Lời dặn hoàn chỉnh gửi cho AI</div>
          <pre className="pmt-full" aria-live="polite">{full}</pre>
          {!allFilled && names.length > 0 && <div className="rbk-hint">Còn thiếu: <b>{lack.map((n) => info(n).label || n).join(', ')}</b>. Điền hết các ô để gửi cho trợ lý. Ô chưa điền hiện trong ngoặc vuông. Chỉ gửi khi bạn bấm nút.</div>}
        </Sheet>)}
    </div>)
}

function Preview({ f, names, info, path }: { f: F; names: string[]; info: (n: string) => VI; path: string }) {
  const parts: (string | { name: string })[] = []
  { let at = 0; for (const m of f.content.matchAll(varRe())) { parts.push(f.content.slice(at, m.index)); parts.push({ name: m[1].replace(/\s+/g, ' ').trim() }); at = (m.index ?? 0) + m[0].length } parts.push(f.content.slice(at)) }
  return (
    <article className="rbk-pv">
      {path && <div className="rbk-crumb">{path}</div>}
      <h3>{f.title.trim() || 'Tên mẫu sẽ hiện ở đây'}</h3>
      {f.when.trim() && <div className="rbk-pv-sec"><b>Dùng khi</b><p>{f.when.trim()}</p></div>}
      <div className="rbk-pv-sec"><b>Lời dặn cho AI</b>
        {f.content.trim() ? <p className="pmt-pvc">{parts.map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <mark key={i}>{info(p.name).label || p.name}</mark>))}</p> : <p className="mut">Chưa có nội dung.</p>}</div>
      {names.length > 0 && <div className="rbk-pv-sec"><b>Ô cần điền</b><p>{names.map((n) => info(n).label || n).join(' · ')}</p></div>}
      {(f.in1.trim() || f.out1.trim()) && <div className="rbk-pv-sec"><b>Ví dụ</b>{f.in1.trim() && <p>Điền: {f.in1.trim()}</p>}{f.out1.trim() && <p>Kết quả: {f.out1.trim()}</p>}</div>}
      {f.ex2 && (f.in2.trim() || f.out2.trim()) && <div className="rbk-pv-sec"><b>Ví dụ 2</b>{f.in2.trim() && <p>Điền: {f.in2.trim()}</p>}{f.out2.trim() && <p>Kết quả: {f.out2.trim()}</p>}</div>}
      {f.note.trim() && <div className="rbk-pv-sec"><b>Lưu ý</b><p>{f.note.trim()}</p></div>}
    </article>)
}
