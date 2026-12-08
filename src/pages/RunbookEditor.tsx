// Soạn / sửa hướng dẫn xử lý lỗi: một trang đơn giản. Chọn Sổ tay › Chương, "Điền nhanh" từ ghi chú hoặc tệp, hoặc bắt đầu từ mẫu.
// Chỉ bắt buộc: tên lỗi + ít nhất một bước có "Làm gì". Lỗi mức Nặng/Rất nặng (cần 2 người duyệt) phải ghi cách hoàn tác.
import { usePublishUi } from '../lib/publish'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type TextareaHTMLAttributes } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, ArrowDown, ArrowUp, ChevronDown, Download, Eye, LayoutTemplate, Loader2, Phone, Plus, Save, Send, Sparkles, Trash2, Upload, X } from 'lucide-react'
import { DriveLinkButton, DriveLinkModal } from '../components/upload/DriveLink'
import { ApiError, LocalFile, download, fromBrowserFile, get, pickLocalFiles, post, postFiles, put } from '../lib/api'
import { RunbookDraft, ParseResult } from '../lib/incident'
import { SEV, Sev, StepDraft, TEMPLATES, Template, bookPath, looksDangerous, newStep, sevLabel, sevTone, suggestTitle, useBookTree } from '../lib/runbookBooks'
import type { ItemDetail } from '../lib/types'
import BookPicker from '../components/runbook/BookPicker'
import { useSheetBack } from '../components/runbook/useSheetBack'
import { Pill } from '../components/ui'
import { Loading, ErrorBox } from '../components/shared'
import { useAuth } from '../store/auth'
import { confirmDialog, toast } from '../store/ui'
import { todayStr } from '../lib/format'

interface F { title: string; bookId: number | null; system: string; severity: Sev; symptom: string; steps: StepDraft[]; verification: string; contact: string; prerequisites: string; rollback: string; spaceId: number | '' }
const blank = (): F => ({ title: '', bookId: null, system: '', severity: 'medium', symptom: '', steps: [newStep()], verification: '', contact: '', prerequisites: '', rollback: '', spaceId: '' })
const str = (v: unknown) => (v == null ? '' : String(v))
function Grow(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const r = useRef<HTMLTextAreaElement>(null)
  const fit = () => { const e = r.current; if (e) { e.style.height = 'auto'; e.style.height = `${e.scrollHeight + 2}px` } }
  useLayoutEffect(fit, [props.value])
  useEffect(() => { window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit) }, [])
  return <textarea ref={r} rows={1} {...props} className={`textarea grow ${props.className || ''}`} />
}
const SHORT: Record<string, string> = { may: 'Máy móc', dien: 'Điện/nước', phanmem: 'Phần mềm' }
const high = (s: Sev) => s === 'high' || s === 'critical'

export default function RunbookEditor() {
  const pub = usePublishUi()
  const { id } = useParams()
  const edit = !!id
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const spaces = useAuth((s) => s.spaces)
  const { books } = useBookTree()
  const resubmit = edit && sp.get('resubmit') === '1'
  const [f, setF] = useState<F>(() => ({ ...blank(), bookId: Number(sp.get('book')) || null }))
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
  const [tplOpen, setTplOpen] = useState(false)
  useEffect(() => { setFast((x) => ({ ...x, open: !edit })) }, [edit])
  const [filled, setFilled] = useState<Set<string>>(new Set())
  const [showPreview, setShowPreview] = useState(false)
  const dragFrom = useRef<number | null>(null)
  const up = <K extends keyof F>(k: K, v: F[K]) => { setF((p) => ({ ...p, [k]: v })); setFilled((s) => { if (!s.has(k)) return s; const n = new Set(s); n.delete(k); return n }); setErrs((e) => { if (!e[k]) return e; const { [k]: _x, ...rest } = e; return rest }) }

  useEffect(() => { if (!edit && f.spaceId === '' && spaces.length) setF((p) => ({ ...p, spaceId: (spaces.find((s) => s.name !== 'Chưa phân loại') ?? spaces[0]).id })) }, [spaces, edit]) // eslint-disable-line
  useEffect(() => {
    if (!id) return
    get<ItemDetail>(`/items/${id}`).then((d) => {
      const x = (d.detail || {}) as Record<string, unknown>
      const st = Array.isArray(x.steps) ? (x.steps as { action?: string; expected?: string; dangerous?: boolean }[]).map((s) => ({ ...newStep(str(s.action), str(s.expected), !!s.dangerous), manual: true })) : []
      setF({ title: d.title, bookId: Number(x.book_id) || null, system: str(x.affected_system), severity: (str(x.severity_level) as Sev) || 'medium', symptom: str(x.symptom), steps: st.length ? st : [newStep()], verification: str(x.verification), contact: str(x.contact_info), prerequisites: str(x.prerequisites), rollback: str(x.rollback), spaceId: d.space?.id ?? '' })
      setTitleEdited(true); setLocked(d.status === 'pending'); setMoreOpen(!!str(x.rollback) || !!str(x.prerequisites))
    }).catch((e) => setLoadErr(e)).finally(() => setLoading(false))
  }, [id])

  const hasDanger = f.steps.some((s) => s.dangerous)
  const needRollback = high(f.severity)
  // Chi tiết thêm tự mở khi có bước nguy hiểm hoặc mức Nặng/Rất nặng
  useEffect(() => { if (hasDanger || needRollback) setMoreOpen(true) }, [hasDanger, needRollback])
  useSheetBack(showPreview, () => setShowPreview(false))
  useEffect(() => {
    const onIn = (e: FocusEvent) => { const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA)$/.test(t.tagName)) window.setTimeout(() => t.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300) }
    document.addEventListener('focusin', onIn); return () => document.removeEventListener('focusin', onIn)
  }, [])
  const sugTitle = suggestTitle(f.system, f.symptom)

  function setStep(i: number, p: Partial<StepDraft>) { setF((cur) => ({ ...cur, steps: cur.steps.map((s, j) => (j === i ? { ...s, ...p } : s)) })); setErrs((e) => { if (!e.steps) return e; const { steps: _s, ...r } = e; return r }) }
  function typeAction(i: number, action: string) {
    setF((cur) => ({ ...cur, steps: cur.steps.map((s, j) => (j === i ? { ...s, action, dangerous: s.manual ? s.dangerous : looksDangerous(action) } : s)) }))
    setErrs((e) => { if (!e.steps) return e; const { steps: _s, ...r } = e; return r })
  }
  const [pasteOpen, setPasteOpen] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const pasteLines = pasteText.split(/\r?\n/).map((l) => l.replace(/^\s*(?:\d+\s*[.)]|[-•*])\s*/, '').trim()).filter(Boolean)
  const addStep = () => { setF((c) => ({ ...c, steps: [...c.steps, newStep()] })); window.setTimeout(() => document.getElementById(`rbk-f-step-${f.steps.length}`)?.focus(), 60) }
  const pasteSteps = () => {
    setF((c) => { const keep = c.steps.length === 1 && !c.steps[0].action.trim() && !c.steps[0].expected.trim() ? [] : c.steps; return { ...c, steps: [...keep, ...pasteLines.map((l) => newStep(l, '', looksDangerous(l)))] } })
    setPasteOpen(false); setPasteText('')
  }
  const move = (from: number, to: number) => setF((cur) => { if (to < 0 || to >= cur.steps.length || from === to) return cur; const a = [...cur.steps]; const [m] = a.splice(from, 1); a.splice(to, 0, m); return { ...cur, steps: a } })

  async function applyTemplate(t: Template) {
    const dirty = f.title.trim() || f.symptom.trim() || f.steps.some((s) => s.action.trim())
    if (dirty && !(await confirmDialog('Dùng mẫu này?', 'Nội dung đang soạn sẽ được thay bằng nội dung mẫu.', { okText: 'Dùng mẫu' }))) return
    setF((p) => ({ ...p, title: t.title, system: t.system, severity: t.severity, symptom: t.symptom, steps: t.steps.map(([a, e]) => ({ ...newStep(a, e, looksDangerous(a)), manual: false })), verification: t.verification, contact: t.contact, prerequisites: t.prerequisites || '', rollback: t.rollback || '' }))
    setTitleEdited(true); setTplOpen(false); setErrs({}); setFilled(new Set())
    toast.ok('Đã điền sẵn từ mẫu. Hãy sửa lại cho đúng thực tế của bạn.')
  }

  function applyParsed(r: ParseResult) {
    const rb: RunbookDraft | undefined = r.runbooks[0]
    if (!rb) return
    const sev = (['low', 'medium', 'high', 'critical'].includes(rb.severity_level) ? rb.severity_level : '') as Sev | ''
    const got = new Set<string>()
    setF((p) => {
      const n = { ...p }
      const set = <K extends keyof F>(k: K, v: F[K], has: boolean) => { if (has) { n[k] = v; got.add(k) } }
      set('title', rb.title.trim(), !!rb.title.trim() && !titleEdited)
      set('system', rb.affected_system.trim(), !!rb.affected_system.trim())
      set('severity', sev as Sev, !!sev)
      set('symptom', rb.symptom.trim(), !!rb.symptom.trim())
      set('verification', rb.verification.trim(), !!rb.verification.trim())
      set('contact', rb.contact_info.trim(), !!rb.contact_info.trim())
      set('prerequisites', rb.prerequisites.trim(), !!rb.prerequisites.trim())
      set('rollback', rb.rollback.trim(), !!rb.rollback.trim())
      if (!n.title.trim() && !titleEdited) { const t = suggestTitle(n.system, n.symptom) || n.symptom.trim().slice(0, 80); if (t) { n.title = t; got.add('title') } }
      if (rb.steps.length) { n.steps = rb.steps.map((s) => ({ ...newStep(s.action, s.expected, s.dangerous), manual: false })); got.add('steps') }
      return n
    })
    setFilled(got); setErrs({})
    if (!titleEdited && rb.title.trim()) setTitleEdited(true)
  }
  async function quickFill(file?: LocalFile) {
    if (fast.busy) return
    if (!file && fast.text.trim().length < 10) return
    setFast((s) => ({ ...s, busy: true, note: '' }))
    try {
      const r = file ? await postFiles<ParseResult>('/runbooks/import/parse', [file], { use_ai: true, text: fast.text.trim() || undefined }, 1) : await post<ParseResult>('/runbooks/import/parse', { text: fast.text.trim(), use_ai: true })
      applyParsed(r)
      window.setTimeout(() => document.getElementById('rbk-f-title')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150)
      toast.ok(file ? 'Đã điền từ tệp, kiểm tra lại' : 'Đã điền từ ghi chú, kiểm tra lại')
      const multi = r.runbooks.length > 1 ? ` Tệp có ${r.runbooks.length} hướng dẫn, đã lấy cái đầu (nhập nhiều cái: dùng trang Nhập hướng dẫn).` : ''
      setFast((s) => ({ ...s, busy: false, note: `Đã điền ${file ? 'từ tệp' : 'từ ghi chú'}${r.method === 'ai' ? ' nhờ trợ lý' : ''}, kiểm tra lại các ô có dấu xanh.${multi}` }))
    } catch (e) {
      const er = e as ApiError
      setFast((s) => ({ ...s, busy: false, note: er.status === 422 ? 'Chưa thấy các bước trong nội dung này. Hãy ghi mỗi bước một dòng, ví dụ "1. Tắt nguồn máy".' : er.full || 'Chưa đọc được. Thử lại hoặc nhập tay nhé.' }))
    }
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
  async function dropFile(f: File) { try { await quickFill(await fromBrowserFile(f)) } catch (e) { toast.error(e) } }
  async function getTemplate(format: 'xlsx' | 'docx' | 'csv') {
    try {
      const r = await download('/runbooks/template', { format }, `mau-huong-dan-xu-ly-loi.${format}`, [{ name: format === 'docx' ? 'Word' : format === 'csv' ? 'CSV' : 'Excel', extensions: [format] }])
      if (!r.canceled) toast.ok('Đã lưu tệp mẫu')
    } catch (e) { toast.error(e) }
  }
  async function pickFile() { try { const [file] = await pickLocalFiles(false); if (file) await quickFill(file) } catch (e) { toast.error(e) } }

  function validate(): Record<string, string> {
    const e: Record<string, string> = {}
    if (f.title.trim().length < 3) e.title = 'Hãy đặt tên lỗi (ít nhất 3 chữ), ví dụ "Máy sấy: báo quá nhiệt".'
    if (!f.steps.some((s) => s.action.trim())) e.steps = 'Cần ít nhất một bước. Ghi việc cần làm vào ô "Làm gì".'
    if (needRollback && !f.rollback.trim()) e.rollback = 'Lỗi mức Nặng hoặc Rất nặng cần ghi cách quay lại như cũ nếu làm hỏng.'
    return e
  }
  function focusFirst(e: Record<string, string>) {
    const target = e.title ? 'rbk-f-title' : e.steps ? 'rbk-f-step-0' : e.rollback ? 'rbk-f-rollback' : ''
    window.setTimeout(() => { const el = document.getElementById(target); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); (el as HTMLElement | null)?.focus() }, 30)
  }

  async function save(submit: boolean, allowDup = false) {
    const e = validate(); setErrs(e)
    if (Object.keys(e).length) { focusFirst(e); return toast.warn(Object.values(e)[0]) }
    setBusy(submit ? 'submit' : 'draft'); setSimilar(null)
    const steps = f.steps.filter((s) => s.action.trim()).map((s) => ({ action: s.action.trim(), expected: s.expected.trim(), dangerous: s.dangerous }))
    const body: Record<string, unknown> = {
      title: f.title.trim(), summary: f.symptom.trim().slice(0, 300) || undefined, risk_level: needRollback ? 'R3' : 'R2',
      symptom: f.symptom.trim() || undefined, affected_system: f.system.trim() || undefined, severity_level: f.severity, prerequisites: f.prerequisites.trim() || undefined,
      verification: f.verification.trim() || undefined, rollback: f.rollback.trim() || undefined, contact_info: f.contact.trim() || undefined, steps,
      book_id: f.bookId || undefined, effective_date: edit ? undefined : todayStr(),
    }
    if (edit) { if (resubmit && f.spaceId !== '') body.space_id = Number(f.spaceId) } else { body.type = 'runbook'; body.space_id = Number(f.spaceId); if (allowDup) body.allow_duplicate = true }
    try {
      const r = edit ? await put<{ id: number }>(`/items/${id}`, body) : await post<{ id: number }>('/items', body)
      const tid = edit ? Number(id) : r.id
      if (submit || resubmit) {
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

  const path = useMemo(() => bookPath(books, f.bookId), [books, f.bookId])
  if (loading) return <Loading />
  if (loadErr) return <ErrorBox error={loadErr} />
  if (edit && locked) {
    return (
      <div className="rbk-ed"><div className="rbk-card rbk-lock" role="alert"><b>Bài đang chờ duyệt, chưa sửa được</b><p>Người duyệt đang xem đúng bản này. Muốn sửa, hãy rút về nháp; sửa xong gửi duyệt lại.</p>
        <div className="rbk-row"><button className="btn" onClick={() => void withdraw()}>Rút về nháp để sửa</button><button className="btn outline" onClick={() => nav(`/items/${id}`)}>Quay lại</button></div></div></div>)
  }
  const dot = (k: string) => (filled.has(k) ? <i className="rbk-dot" title="Điền sẵn, hãy kiểm tra lại" aria-label="Điền sẵn, hãy kiểm tra lại" /> : null)
  const errMsg = (k: string) => (errs[k] ? <div className="rbk-err" role="alert">{errs[k]}</div> : null)

  return (
    <div className="rbk-ed">
      <header className="rbk-head">
        <h1>{edit ? 'Sửa hướng dẫn xử lý lỗi' : 'Hướng dẫn xử lý lỗi mới'}</h1>
      </header>
      <BookPicker value={f.bookId} onChange={(v) => up('bookId', v)} />
      {edit && !fast.open && <button type="button" className="rbk-link rbk-refill" onClick={() => setFast((s) => ({ ...s, open: true }))}><Sparkles size={16} aria-hidden />Điền lại từ ghi chú hoặc tệp</button>}
      {fast.open && (
        <div className="rbk-panel rbk-fast">
          <div role="button" tabIndex={0} aria-busy={fast.busy} className={clsx('rbk-drop', drag && 'over', fast.busy && 'busy')}
            onClick={() => { if (!fast.busy) void pickFile() }} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !fast.busy) { e.preventDefault(); void pickFile() } }}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f && !fast.busy) void dropFile(f) }}>
            {fast.busy ? <Loader2 size={22} className="animate-spin" aria-hidden /> : <Upload size={22} aria-hidden />}
            <b>{fast.busy ? 'Đang đọc…' : 'Chọn tệp hoặc dán ghi chú'}</b>
          </div>
          <DriveLinkButton onClick={() => setDriveOpen(true)} disabled={fast.busy} />
          {driveOpen && <DriveLinkModal exts="csv,tsv,txt,md,xlsx,docx,pdf,doc" formats="Word, Excel, CSV, PDF, TXT, MD" onFile={(f) => void quickFill(f)} onClose={() => setDriveOpen(false)} />}
          <Grow id="rbk-fast" className="rbk-fast-ta" aria-label="Dán ghi chú hoặc tin nhắn để điền giúp" value={fast.text} onChange={(e) => setFast((s2) => ({ ...s2, text: e.target.value, note: '' }))} onBlur={autoFill} placeholder="Dán ghi chú, tin nhắn vào đây" />
          {fast.note && <div className="rbk-note" role="status">{fast.note}</div>}
          <div className="rbk-fast-foot">
            <span className="rbk-dlrow">Mẫu:
              <button type="button" className="rbk-link" onClick={() => void getTemplate('xlsx')}>Excel</button>
              <button type="button" className="rbk-link" onClick={() => void getTemplate('csv')}>CSV</button>
              <button type="button" className="rbk-link" onClick={() => void getTemplate('docx')}>Word</button></span>
            {!edit ? <button type="button" className="rbk-link" aria-expanded={tplOpen} onClick={() => setTplOpen((o) => !o)}>Mẫu có sẵn <ChevronDown size={14} aria-hidden /></button>
              : <button type="button" className="rbk-link" onClick={() => setFast((s2) => ({ ...s2, open: false }))}>Thu gọn</button>}
          </div>
          {tplOpen && !edit && <div className="rbk-tplist" role="group" aria-label="Mẫu có sẵn">{TEMPLATES.map((t) => <button key={t.id} type="button" onClick={() => void applyTemplate(t)}>{t.name}</button>)}</div>}
        </div>)}

      <div className="rbk-cols">
        <div className="rbk-main">
          <div className="rbk-card">
            <section className="rbk-sec" aria-label="Lỗi gì">
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="rbk-f-title">Tên lỗi <span className="req" aria-label="bắt buộc">*</span> {dot('title')}</label>
                <input id="rbk-f-title" className={clsx('input', errs.title && 'bad')} value={f.title} maxLength={200} placeholder="Máy sấy: báo quá nhiệt" onChange={(e) => { setTitleEdited(true); up('title', e.target.value) }} aria-invalid={!!errs.title} />
                {errMsg('title')}
                {sugTitle && !f.title.trim() && <div className="rbk-chipsug"><button type="button" className="rbk-sug" onClick={() => { up('title', sugTitle); setTitleEdited(true) }}>{sugTitle}</button></div>}
              </div>
              <div className="rbk-two">
                <div className="rbk-fld">
                  <label className="rbk-lab" htmlFor="rbk-f-system">Máy hoặc hệ thống {dot('system')}</label>
                  <input id="rbk-f-system" className="input" value={f.system} maxLength={120} placeholder="Máy sấy, máy in…" onChange={(e) => up('system', e.target.value)} />
                </div>
                <div className="rbk-fld">
                  <div className="rbk-lab" id="rbk-sev">Mức độ {dot('severity')}</div>
                  <div className="rbk-sev" role="radiogroup" aria-labelledby="rbk-sev">
                    {SEV.map((s) => <button key={s.v} type="button" role="radio" title={s.hint} aria-checked={f.severity === s.v} className={clsx('rbk-sevb', s.v, f.severity === s.v && 'on')} onClick={() => up('severity', s.v)}>{s.l}</button>)}
                  </div>
                </div>
              </div>
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="rbk-f-symptom">Dấu hiệu thấy được {dot('symptom')}</label>
                <textarea id="rbk-f-symptom" className="textarea" rows={2} value={f.symptom} maxLength={2000} placeholder="Đèn đỏ sáng, màn hình hiện mã E04…" onChange={(e) => up('symptom', e.target.value)} />
              </div>
            </section>

            <section className="rbk-sec" aria-label="Các bước">
              <h2>Các bước <span className="req" aria-label="ít nhất một bước">*</span> {dot('steps')}</h2>
              {errMsg('steps')}
              <ol className="rbk-steps">
                {f.steps.map((s, i) => (
                  <li key={s.key} className={clsx('rbk-step', s.dangerous && 'danger')}>
                    <div className="rbk-steptop">
                      <span className="rbk-stepno">Bước {i + 1}</span>
                      <span className="flex-1" />
                      <button type="button" className="rbk-ic" disabled={i === 0} onClick={() => move(i, i - 1)} title="Lên" aria-label={`Đưa bước ${i + 1} lên`}><ArrowUp size={17} /></button>
                      <button type="button" className="rbk-ic" disabled={i === f.steps.length - 1} onClick={() => move(i, i + 1)} title="Xuống" aria-label={`Đưa bước ${i + 1} xuống`}><ArrowDown size={17} /></button>
                      <button type="button" className="rbk-ic del" disabled={f.steps.length <= 1} onClick={() => setF((c) => ({ ...c, steps: c.steps.filter((_, j) => j !== i) }))} title="Xóa" aria-label={`Xóa bước ${i + 1}`}><Trash2 size={17} /></button>
                    </div>
                    <label className="rbk-lab2" htmlFor={`rbk-f-step-${i}`}>Làm gì</label>
                    <Grow id={`rbk-f-step-${i}`} className={clsx(errs.steps && i === 0 && !s.action.trim() && 'bad')} value={s.action} placeholder="Ví dụ: Tắt máy và rút điện" maxLength={2000} aria-label={`Bước ${i + 1}: làm gì`} onChange={(e) => typeAction(i, e.target.value)}
                      onKeyDown={(e) => { const t = e.currentTarget; if (e.key === 'Enter' && !e.shiftKey && i === f.steps.length - 1 && s.action.trim() && t.selectionStart === t.value.length) { e.preventDefault(); addStep() } }} />
                    <label className="rbk-lab2" htmlFor={`rbk-f-exp-${i}`}>Dấu hiệu làm đúng <small>(không bắt buộc)</small></label>
                    <Grow id={`rbk-f-exp-${i}`} value={s.expected} placeholder="Ví dụ: Đèn đỏ tắt, máy hết kêu" maxLength={1000} aria-label={`Bước ${i + 1}: thấy gì là đúng`} onChange={(e) => setStep(i, { expected: e.target.value })} />
                    <button type="button" className={clsx('rbk-dangerbtn', s.dangerous && 'on')} aria-pressed={s.dangerous} aria-label={`Bước ${i + 1}: nguy hiểm`} onClick={() => setStep(i, { dangerous: !s.dangerous, manual: true })}><AlertTriangle size={16} aria-hidden />{s.dangerous ? 'Đã đánh dấu nguy hiểm (bấm để bỏ)' : 'Đánh dấu nguy hiểm'}</button>
                    {s.dangerous && <div className="rbk-dangernote" role="note">Bước này nguy hiểm: người làm sẽ thấy cảnh báo đỏ trước khi thực hiện.</div>}
                  </li>))}
              </ol>
              <div className="rbk-btnrow">
                <button type="button" className="btn rbk-addstep" onClick={addStep}><Plus size={18} aria-hidden />Thêm bước</button>
                <button type="button" className="btn outline rbk-pastebtn" aria-expanded={pasteOpen} onClick={() => setPasteOpen((o) => !o)}>Dán nhiều bước</button>
              </div>
              {pasteOpen && (
                <div className="rbk-paste">
                  <label className="rbk-lab2" htmlFor="rbk-paste">Dán danh sách, mỗi dòng một bước</label>
                  <textarea id="rbk-paste" className="textarea" rows={6} value={pasteText} placeholder={'1. Tắt máy\n2. Rút điện\n3. Mở nắp kiểm tra'} onChange={(e) => setPasteText(e.target.value)} autoFocus />
                  <div className="rbk-pasteact"><button type="button" className="btn outline" onClick={() => { setPasteOpen(false); setPasteText('') }}>Hủy</button><button type="button" className="btn" disabled={!pasteLines.length} onClick={pasteSteps}>Thêm {pasteLines.length || ''} bước</button></div>
                </div>)}
            </section>

            <section className="rbk-sec" aria-label="Đã hoàn thành công việc?">
              <h2>Điều kiện hoàn thành {dot('verification')}</h2>
              <textarea className="textarea" rows={2} value={f.verification} maxLength={2000} placeholder="Làm sao biết lỗi đã hết? Ví dụ: chạy thử, không báo lỗi lại trong 15 phút." aria-label="" onChange={(e) => up('verification', e.target.value)} />
            </section>

            <section className="rbk-sec" aria-label="Gọi ai khi cần">
              <h2>Liên lạc khi cần {dot('contact')}</h2>
              <div className="rbk-contact"><Phone size={16} aria-hidden /><input className="input" value={f.contact} maxLength={250} placeholder="Tên người hoặc bộ phận, số điện thoại" aria-label="Người cần gọi" onChange={(e) => up('contact', e.target.value)} /></div>
            </section>

            <details className="rbk-sec rbk-more" open={moreOpen} onToggle={(e) => setMoreOpen((e.currentTarget as HTMLDetailsElement).open)}>
              <summary><ChevronDown size={16} aria-hidden />Thêm chi tiết{(hasDanger || needRollback) && <Pill sm tone="warn">Nên ghi hoàn tác</Pill>}</summary>
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="rbk-f-rollback">Hoàn tác nếu làm hỏng {needRollback && <span className="req" aria-label="bắt buộc">*</span>} {dot('rollback')}</label>
                <textarea id="rbk-f-rollback" className={clsx('textarea', errs.rollback && 'bad')} rows={2} value={f.rollback} maxLength={2000} onChange={(e) => up('rollback', e.target.value)} aria-invalid={!!errs.rollback} />
                {errMsg('rollback')}
              </div>
              <div className="rbk-fld">
                <label className="rbk-lab" htmlFor="rbk-f-pre">Chuẩn bị trước {dot('prerequisites')}</label>
                <textarea id="rbk-f-pre" className="textarea" rows={2} value={f.prerequisites} maxLength={2000} placeholder="Găng tay, chìa khóa tủ điện…" onChange={(e) => up('prerequisites', e.target.value)} />
              </div>
              {(!edit || resubmit) && spaces.length > 1 && (
                <div className="rbk-fld"><label className="rbk-lab" htmlFor="rbk-f-space">Lĩnh vực</label>
                  <select id="rbk-f-space" className="select" value={f.spaceId} onChange={(e) => up('spaceId', Number(e.target.value))}>{spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>)}
            </details>
          </div>

          {similar && (
            <div className="rbk-card rbk-dup" role="alert"><b>Đã có hướng dẫn gần giống</b>
              <ul>{similar.map((x) => <li key={x.id}><a href={`#/items/${x.id}`} target="_blank" rel="noreferrer">{x.title}</a></li>)}</ul>
              <p>Nên mở bài cũ để sửa thay vì tạo thêm. Nếu đây đúng là lỗi khác thì bấm "Vẫn tạo mới".</p>
              <button type="button" className="btn outline sm" onClick={() => void save(false, true)}>Vẫn tạo mới</button></div>)}

          <div className="rbk-bar">
            <button type="button" className="btn ghost sm rbk-pv-btn" aria-label="Xem trước" onClick={() => setShowPreview(true)}><Eye size={16} aria-hidden /><span className="lbl">Xem trước</span></button>
            <button type="button" className="btn outline sm" disabled={!!busy} onClick={() => void save(false)}>{busy === 'draft' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />}Lưu nháp</button>
            {pub.tick}
            <button type="button" className="btn sm" disabled={!!busy} onClick={() => void save(true)}>{busy === 'submit' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Send size={16} aria-hidden />}{pub.label}</button>
          </div>
        </div>
        <aside className="rbk-side" aria-label="Xem trước"><div className="rbk-side-in"><div className="rbk-lab">Xem trước</div><Preview f={f} path={path.text} /></div></aside>
      </div>
      {showPreview && (
        <div className="rbk-sheet" role="dialog" aria-label="Xem trước">
          <div className="rbk-sheet-h"><b>Xem trước</b><button type="button" className="rbk-ic" onClick={() => setShowPreview(false)} aria-label="Đóng xem trước"><X size={18} /></button></div>
          <div className="rbk-sheet-b"><Preview f={f} path={path.text} /></div>
        </div>)}
    </div>)
}

function Preview({ f, path }: { f: F; path: string }) {
  const steps = f.steps.filter((s) => s.action.trim())
  return (
    <article className="rbk-pv">
      {path && <div className="rbk-crumb">{path}</div>}
      <h3>{f.title.trim() || 'Tên lỗi sẽ hiện ở đây'}</h3>
      <div className="rbk-chips">{f.system.trim() && <span className="rbk-chip">{f.system.trim()}</span>}<Pill sm tone={sevTone(f.severity)}>{sevLabel(f.severity)}</Pill></div>
      {f.symptom.trim() && <div className="rbk-pv-sec"><b>Dấu hiệu</b><p>{f.symptom.trim()}</p></div>}
      {f.prerequisites.trim() && <div className="rbk-pv-sec"><b>Cần chuẩn bị</b><p>{f.prerequisites.trim()}</p></div>}
      <div className="rbk-pv-sec"><b>Các bước</b>
        {steps.length === 0 ? <p className="mut">Chưa có bước nào.</p> : <ol>{steps.map((s, i) => <li key={s.key} className={clsx(s.dangerous && 'danger')}><span>Bước {i + 1}</span><div>{s.action.trim()}{s.dangerous && <em> Nguy hiểm</em>}{s.expected.trim() && <small>Thấy: {s.expected.trim()}</small>}</div></li>)}</ol>}</div>
      {f.verification.trim() && <div className="rbk-pv-sec"><b>Kiểm tra đã khỏi</b><p>{f.verification.trim()}</p></div>}
      {f.rollback.trim() && <div className="rbk-pv-sec"><b>Hoàn tác</b><p>{f.rollback.trim()}</p></div>}
      {f.contact.trim() && <div className="rbk-pv-sec"><b>Không được thì gọi</b><p>{f.contact.trim()}</p></div>}
    </article>)
}
