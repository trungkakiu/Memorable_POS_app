// Trang soạn bài viết tối giản (kiểu Notion/Medium), ưu tiên điện thoại. Dùng chung API và định dạng lưu (Markdown) với ItemForm.
// Trên cùng: Lĩnh vực + "Thêm chi tiết"; giữa: Tiêu đề lớn và vùng viết rộng; đáy: thanh công cụ định dạng và Xem trước / Lưu nháp / Gửi duyệt.
import { usePublishUi } from '../lib/publish'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, FileUp, X, ChevronDown, Eye, ImagePlus, Pencil, Save, Send } from 'lucide-react'
import { ApiError, fromBrowserFile, get, pickLocalFiles, post, put, uploadAttachment } from '../lib/api'
import { SENS_LABEL, todayStr } from '../lib/format'
import type { LocalFile } from '../lib/api'
import type { Attachment, ItemDetail, Role } from '../lib/types'
import { AttachmentGrid, Uploader, uploadPending } from '../components/Attachments'
import RichEditor, { RichHandle } from '../components/richtext/RichEditor'
import BusinessPicker from '../components/nghiepvu/BusinessPicker'
import { Placement, placeFields } from '../lib/nghiepVu'
import { useLeaveGuard } from '../components/settings/useLeaveGuard'
import { ErrorBox, Loading, Md, TagPicker } from '../components/shared'
import { useAuth } from '../store/auth'
import { confirmDialog, toast } from '../store/ui'
import { reviewChanged } from '../lib/docControl'

interface Doc {
  space_id: number | ''; title: string; content: string; summary: string
  sensitivity_level: 'internal' | 'restricted'; tags: number[]; change_note: string
  confirm_masked: boolean; minor_edit: boolean
}
/** Các trường máy chủ vẫn dùng nhưng không hiện ra: giữ nguyên giá trị đã có khi sửa. */
interface Kept { risk_level: 'R1' | 'R2' | 'R3'; knowledge_level: number | null; effective_date: string; next_review_date: string; require_ack: boolean; ack_roles: Role[] | null; published: boolean; status: string }

const blankDoc = (): Doc => ({ space_id: '', title: '', content: '', summary: '', sensitivity_level: 'internal', tags: [], change_note: '', confirm_masked: false, minor_edit: false })
const blankKept = (): Kept => ({ risk_level: 'R2', knowledge_level: null, effective_date: todayStr(), next_review_date: '', require_ack: false, ack_roles: null, published: false, status: 'draft' })
const sv = (v: unknown) => (v == null ? '' : String(v))

/** Rút tóm tắt ngắn từ nội dung (bỏ ký tự Markdown) để người dùng khỏi gõ lại. */
function autoSummary(content: string, title: string): string {
  const clean = content.replace(/<\/?u>/gi, '').replace(/<br\s*\/?>/gi, ' ').replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, ' ').replace(/^\s*\|.*\|\s*$/gm, (r) => r.replace(/\|/g, ' ')).replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^#+\s+/gm, '').replace(/[*_`>|-]/g, ' ').replace(/\s+/g, ' ').trim()
  return clean.length >= 10 ? clean.slice(0, 260) : title.trim()
}

const draftKey = (id?: string) => `memorable.articleDraft.${id || 'new'}`
const readDraft = (id?: string): Partial<Doc> | null => { try { const r = localStorage.getItem(draftKey(id)); return r ? JSON.parse(r) : null } catch { return null } }
const writeDraft = (id: string | undefined, d: Doc) => { try { localStorage.setItem(draftKey(id), JSON.stringify({ space_id: d.space_id, title: d.title, content: d.content, summary: d.summary, sensitivity_level: d.sensitivity_level, tags: d.tags })) } catch { /* bộ nhớ đầy hoặc bị chặn: bỏ qua */ } }
const dropDraft = (id?: string) => { try { localStorage.removeItem(draftKey(id)) } catch { /* bỏ qua */ } }
const sig = (d: Doc) => JSON.stringify([d.space_id, d.title, d.content, d.summary, d.sensitivity_level, d.tags, d.change_note, d.confirm_masked, d.minor_edit])

type Errs = { space?: string; title?: string; content?: string; note?: string }

export default function ArticleEditor() {
  const pub = usePublishUi()
  const { id } = useParams()
  const edit = !!id
  const nav = useNavigate()
  const { spaces, tags } = useAuth()
  const [sp] = useSearchParams()
  const resubmit = edit && sp.get('resubmit') === '1'
  const [doc, setDoc] = useState<Doc>(blankDoc)
  const [kept, setKept] = useState<Kept>(blankKept)
  const [base, setBase] = useState(() => sig(blankDoc()))
  const [loading, setLoading] = useState(edit)
  const [loadErr, setLoadErr] = useState<ApiError | null>(null)
  const [locked, setLocked] = useState(false)
  const [atts, setAtts] = useState<Attachment[]>([])
  const [pending, setPending] = useState<LocalFile[]>([])
  const [more, setMore] = useState(false)
  const [preview, setPreview] = useState(false)
  const [place, setPlace] = useState<Placement>({ auto: false, spaceId: null, businessId: null })
  const [placeTouched, setPlaceTouched] = useState(false)
  const [toolHost, setToolHost] = useState<HTMLDivElement | null>(null)
  const [errs, setErrs] = useState<Errs>({})
  const [serverHint, setServerHint] = useState('')
  const [similar, setSimilar] = useState<{ id: number; title: string }[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState(0)
  const [kb, setKb] = useState(false)
  const rich = useRef<RichHandle>(null)
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const dirtyRef = useRef(false)

  const up = <K extends keyof Doc>(k: K, v: Doc[K]) => {
    setDoc((p) => ({ ...p, [k]: v }))
    if (k === 'title' || k === 'content' || k === 'change_note') setErrs((p) => ({ ...p, [k === 'change_note' ? 'note' : k]: undefined }))
    if (k === 'title' || k === 'content') { setSimilar(null); setServerHint('') }
  }
  const dirty = sig(doc) !== base || pending.length > 0
  dirtyRef.current = dirty

  // Mở sẵn: nạp bài (khi sửa), chọn lĩnh vực mặc định (khi tạo), khôi phục bản nháp trên máy
  useEffect(() => {
    if (!id) return
    get<ItemDetail>(`/items/${id}`).then((d) => {
      const x: Doc = { ...blankDoc(), space_id: d.space?.id ?? '', title: d.title, content: sv(d.content), summary: sv(d.summary), sensitivity_level: d.sensitivity_level, tags: (d.tags || []).map((t) => t.id) }
      setKept({ risk_level: d.risk_level, knowledge_level: d.knowledge_level ?? null, effective_date: sv(d.effective_date).slice(0, 10), next_review_date: sv(d.next_review_date).slice(0, 10), require_ack: !!d.require_ack, ack_roles: Array.isArray(d.ack_roles) && d.ack_roles.length ? d.ack_roles : null, published: !!d.current_version, status: d.status })
      setPlace({ auto: false, spaceId: d.space?.id ?? null, businessId: (d as { business?: { id: number } | null }).business?.id ?? null }); setAtts(d.attachments || []); setLocked(d.status === 'pending'); setBase(sig(x))
      const dr = readDraft(id)
      if (dr && (dr.title !== x.title || dr.content !== x.content) && (dr.title || dr.content)) { setDoc({ ...x, ...dr, space_id: x.space_id } as Doc); toast.info('Đã khôi phục bản chưa lưu trên máy') } else setDoc(x)
    }).catch((e) => setLoadErr(e)).finally(() => setLoading(false))
  }, [id])
  useEffect(() => {
    if (edit) return
    const dr = readDraft()
    if (dr && (dr.title || dr.content)) { setDoc((p) => ({ ...p, ...dr })); setSavedAt(Date.now()) }
  }, [edit])
  useEffect(() => { if (!edit && !doc.space_id && spaces[0]) up('space_id', (spaces.find((s) => s.name !== 'Chưa phân loại') ?? spaces[0]).id) }, [spaces]) // eslint-disable-line

  // Tự lưu nháp vào máy sau khi ngừng gõ
  useEffect(() => {
    if (loading || locked || !dirty) return
    const t = window.setTimeout(() => { if (doc.title || doc.content) { writeDraft(id, doc); setSavedAt(Date.now()) } }, 600)
    return () => window.clearTimeout(t)
  }, [doc, loading, locked, dirty, id])

  // Ô nhập tự giãn theo nội dung
  const grow = useCallback((el: HTMLTextAreaElement | null) => { if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` }, [])
  useEffect(() => { grow(titleRef.current) }, [doc.title, loading, preview, grow])

  // Bàn phím ảo: khung theo đúng vùng nhìn thấy để thanh công cụ nằm sát trên bàn phím
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const fit = () => {
      const el = root.current; if (!el) return
      el.style.setProperty('--ae-h', `${vv.height}px`); el.style.setProperty('--ae-top', `${vv.offsetTop}px`)
      setKb(window.innerHeight - vv.height > 140)
    }
    fit(); vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit)
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit) }
  }, [loading])

  // Nút Back (Android) đóng tấm trượt; bài chưa lưu thì hỏi trước khi rời trang
  useLeaveGuard(dirty, () => dirtyRef.current, () => confirmDialog('Rời trang?', 'Bài còn chỉnh sửa chưa lưu lên hệ thống. Bản nháp vẫn được giữ trên máy này.', { okText: 'Rời đi' }))

  
  // ---- Ảnh dán / chọn trong bài: bài đã lưu thì tải lên làm tệp đính kèm rồi chèn; bài mới thì để vào Tệp đính kèm ----
  const onImages = async (files: File[]) => {
    if (!edit) {
      const lf = await Promise.all(files.map(fromBrowserFile))
      setPending((p) => [...p, ...lf].slice(0, 20)); setMore(true)
      toast.info('Ảnh được thêm vào Tệp đính kèm. Hãy lưu nháp rồi bấm Sửa để chèn ảnh vào đúng chỗ trong bài.')
      return null
    }
    const out: { src: string; alt: string }[] = []
    for (const f of files) {
      const a = await uploadAttachment(Number(id), await fromBrowserFile(f), doc.confirm_masked)
      out.push({ src: `attachment:${a.id}`, alt: a.filename.replace(/\.[^.]+$/, '') })
    }
    get<Attachment[]>(`/items/${id}/attachments`).then(setAtts).catch(() => undefined)
    return out
  }

  // ---- Lưu / gửi duyệt ----
  const check = (content = doc.content): Errs => {
    const e: Errs = {}
    const t = doc.title.trim()
    if (!t) e.title = 'Chưa có tiêu đề'; else if (t.length < 3) e.title = 'Tiêu đề cần ít nhất 3 chữ'
    if (!content.trim()) e.content = 'Chưa có nội dung'
    if (!edit && !doc.space_id) e.space = 'Chọn lĩnh vực'
    if (edit && kept.require_ack && kept.published && (doc.change_note.trim().length < 5 || ['Updated', 'Minor edit', 'Initial version'].includes(doc.change_note.trim()))) e.note = 'Ghi rõ thay đổi gì (ít nhất 5 ký tự)'
    return e
  }
  const jumpTo = (e: Errs) => {
    if (e.space) { document.getElementById('ae-biz')?.focus(); return }
    if (e.title) { titleRef.current?.focus(); return }
    if (e.content) { rich.current?.focus(); return }
    if (e.note) { setMore(true) }
  }
  async function save(submit: boolean, allowDup = false, masked = false) {
    if (saving) return
    const md = rich.current?.flush() ?? doc.content
    const e = check(md); setErrs(e); setServerHint(''); setSimilar(null)
    if (Object.keys(e).length) { jumpTo(e); return }
    const d = { ...doc, content: md, confirm_masked: doc.confirm_masked || masked }
    const summary = d.summary.trim() || autoSummary(d.content, d.title)
    const body: Record<string, unknown> = {
      title: d.title.trim(), summary: summary || undefined, content: d.content, risk_level: kept.risk_level, sensitivity_level: d.sensitivity_level,
      knowledge_level: kept.knowledge_level === null ? (edit ? null : undefined) : kept.knowledge_level, effective_date: kept.effective_date || undefined, next_review_date: kept.next_review_date || undefined,
      tags: d.tags, change_note: d.change_note.trim() || undefined, confirm_masked: d.confirm_masked || undefined,
      require_ack: kept.require_ack, ack_roles: kept.require_ack && kept.ack_roles?.length ? kept.ack_roles : null,
    }
    if (edit) { if (d.minor_edit) body.minor_edit = true; if (resubmit && d.space_id !== '') body.space_id = Number(d.space_id); if (placeTouched) body.business_id = place.businessId ?? null } else { body.type = 'article'; body.space_id = Number(d.space_id); Object.assign(body, placeFields(place, null)); if (allowDup) body.allow_duplicate = true }
    setSaving(true)
    try {
      const r = edit ? await put<{ id: number }>(`/items/${id}`, body) : await post<{ id: number; warnings?: string[] }>('/items', body)
      const targetId = edit ? Number(id) : (r as { id: number }).id
      if (!edit && pending.length) {
        const u = await uploadPending(targetId, pending, d.confirm_masked)
        if (u.ok) toast.ok(`Đã tải lên ${u.ok} tệp đính kèm`)
        if (u.errors.length) toast.warn(`Một số tệp chưa tải được. Thêm lại khi sửa bài: ${u.errors.join(' · ')}`)
      }
      const w = (r as { warnings?: string[] }).warnings; if (w?.length) toast.warn(w.join(' · '))
      dirtyRef.current = false; dropDraft(id); dropDraft(undefined)
      if (submit || resubmit) {
        try { await post(`/items/${targetId}/submit`, pub.extra); toast.ok(pub.admin ? 'Đã đăng' : 'Đã gửi duyệt'); reviewChanged() } catch (e2) { toast.warn(`Đã lưu nhưng chưa gửi duyệt được: ${e2 instanceof ApiError ? e2.full : (e2 as Error).message}. Bấm "Gửi duyệt" ở trang bài.`) }
      } else toast.ok(edit ? 'Đã lưu thay đổi' : 'Đã lưu nháp')
      nav(`/items/${targetId}`)
    } catch (e) {
      const m = e instanceof ApiError ? e.full : (e as Error).message
      if (e instanceof ApiError && e.code === 'item_pending_review') { setLocked(true); return }
      if (e instanceof ApiError && e.status === 409 && /Similar items|allow_duplicate/i.test(m)) { setSimilar(e.similar || []); return }
      setServerHint(m)
    } finally { setSaving(false) }
  }
  async function withdraw() {
    try { await post(`/items/${id}/withdraw`, {}); setLocked(false); reviewChanged(); toast.ok('Đã rút về nháp, bạn có thể sửa') } catch (e) { toast.error(e instanceof ApiError ? e.full : e) }
  }
  const leave = () => { if (window.history.length > 1) nav(-1); else nav('/') }

  const savedText = useMemo(() => (savedAt ? 'Đã lưu nháp trên máy' : ''), [savedAt])
  const secretHint = /bí mật|secret|nhạy cảm|sensitive/i.test(serverHint)

  if (loading) return <Loading />
  if (loadErr) return <ErrorBox error={loadErr} />

  const body = (
    <div className={`ae${kb ? ' kb' : ''}`} ref={root}>
      <header className="ae-top">
        <button type="button" className="ae-ib" onClick={leave} aria-label="Quay lại"><ArrowLeft size={22} /></button>
        <span className="ae-saved" role="status">{savedText}</span>
        <button type="button" className={`ae-more${more ? ' on' : ''}`} aria-expanded={more} onClick={() => setMore((v) => !v)} disabled={locked}>Thêm chi tiết<ChevronDown size={15} aria-hidden /></button>
      </header>
      {!locked && (
        <div className="ae-biz">
          <BusinessPicker id="ae-biz" value={place.auto ? { auto: false, spaceId: null, businessId: null } : place} invalid={!!errs.space} lockSpace={edit && !resubmit && doc.space_id !== '' ? Number(doc.space_id) : null}
            onChange={(p) => { setPlace(p); setPlaceTouched(true); if (p.spaceId) { up('space_id', p.spaceId); setErrs((e) => ({ ...e, space: undefined })) } }} />
        </div>)}

      {locked ? (
        <div className="ae-scroll"><div className="ae-page">
          <h1 className="ae-locked-t">Bài đang chờ duyệt</h1>
          <p className="ae-locked">Muốn sửa, hãy rút về nháp rồi sửa và gửi duyệt lại.</p>
          <button type="button" className="ae-btn solid" onClick={() => void withdraw()}>Rút về nháp để sửa</button>
        </div></div>
      ) : (<>
        <div className="ae-scroll">
          {more && (
            <div className="ae-details">
              <div className="ae-f"><label>Thẻ</label><TagPicker all={tags} value={doc.tags} onChange={(v) => up('tags', v)} /></div>
              <div className="ae-f"><label>Mức bảo mật</label>
                <div className="ae-seg" role="radiogroup" aria-label="Mức bảo mật">
                  {Object.entries(SENS_LABEL).map(([v, l]) => <button type="button" key={v} role="radio" aria-checked={doc.sensitivity_level === v} className={doc.sensitivity_level === v ? 'on' : ''} onClick={() => up('sensitivity_level', v as Doc['sensitivity_level'])}>{l}</button>)}
                </div></div>
              <div className="ae-f"><label htmlFor="ae-sum">Tóm tắt</label>
                <textarea id="ae-sum" className="ae-in" rows={2} maxLength={2000} value={doc.summary} onChange={(e) => up('summary', e.target.value)} placeholder="Để trống: tự rút từ nội dung" /></div>
              <div className="ae-f"><label>Tệp đính kèm{edit ? ` (${atts.length})` : pending.length ? ` (${pending.length})` : ''}</label>
                {edit ? (<>
                  <Uploader itemId={Number(id)} compact onUploaded={() => get<Attachment[]>(`/items/${id}/attachments`).then(setAtts).catch(() => undefined)} />
                  <AttachmentGrid atts={atts} canWrite onChange={() => get<Attachment[]>(`/items/${id}/attachments`).then(setAtts).catch(() => undefined)} onInsert={(md) => { up('content', (doc.content ? doc.content.trimEnd() + '\n\n' : '') + md + '\n'); toast.ok('Đã chèn ảnh vào cuối bài') }} />
                </>) : (
                  <div className="ae-files">
                    <div className="ae-fbtns">
                      <button type="button" className="ae-btn" onClick={async () => { try { const x = await pickLocalFiles(false); setPending((p) => [...p, ...x].slice(0, 20)) } catch (e) { toast.error(e) } }}><FileUp size={17} />Chọn tệp</button>
                      <button type="button" className="ae-btn" onClick={async () => { try { const x = await pickLocalFiles(true); setPending((p) => [...p, ...x].slice(0, 20)) } catch (e) { toast.error(e) } }}><ImagePlus size={17} />Chọn ảnh</button>
                    </div>
                    {pending.map((f, i) => <div key={i} className="ae-file"><span>{f.name}</span><button type="button" className="ae-ib" aria-label={`Bỏ ${f.name}`} onClick={() => setPending((p) => p.filter((_, j) => j !== i))}><X size={18} /></button></div>)}
                  </div>)}
              </div>
              {edit && <div className="ae-f"><label htmlFor="ae-note">{kept.require_ack && kept.published ? 'Thay đổi gì' : 'Ghi chú thay đổi'}</label>
                <input id="ae-note" className={`ae-in${errs.note ? ' bad' : ''}`} maxLength={1000} value={doc.change_note} onChange={(e) => up('change_note', e.target.value)} placeholder="Đã sửa gì" />
                {errs.note && <div className="ae-err" role="alert">{errs.note}</div>}</div>}
              <label className="ae-ck"><input type="checkbox" checked={doc.confirm_masked} onChange={(e) => up('confirm_masked', e.target.checked)} />Đã che thông tin nhạy cảm</label>
              {edit && <label className="ae-ck"><input type="checkbox" checked={doc.minor_edit} onChange={(e) => up('minor_edit', e.target.checked)} />Sửa nhỏ, khỏi duyệt lại</label>}
            </div>)}

          {preview ? (
            <article className="ae-page ae-prev">
              <h1>{doc.title.trim() || 'Chưa có tiêu đề'}</h1>
              <Md>{doc.content.trim() || '*Chưa có nội dung*'}</Md>
            </article>
          ) : (
            <div className="ae-page">
              <textarea ref={titleRef} className="ae-title" rows={1} maxLength={255} value={doc.title} placeholder="Tiêu đề" aria-label="Tiêu đề" aria-invalid={!!errs.title}
                onChange={(e) => up('title', e.target.value.replace(/\n/g, ' '))} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); rich.current?.focus() } }} />
              {errs.title && <div className="ae-err" role="alert">{errs.title}</div>}
              {similar && (
                <div className="ae-err" role="alert">Đã có bài tên gần giống{similar.length > 0 && <>: {similar.slice(0, 3).map((s, i) => <span key={s.id}>{i > 0 && ', '}<a href={`#/items/${s.id}`} target="_blank" rel="noreferrer">{s.title}</a></span>)}</>}.
                  <button type="button" className="ae-btn" onClick={() => void save(false, true)}>Vẫn lưu</button></div>)}
              <RichEditor ref={rich} value={doc.content} onChange={(v) => up('content', v)} onImages={onImages} invalid={!!errs.content} toolbarHost={toolHost} />
              {errs.content && <div className="ae-err" role="alert">{errs.content}</div>}
              {serverHint && <div className="ae-err" role="alert">{serverHint}{secretHint && <button type="button" className="ae-btn" onClick={() => { up('confirm_masked', true); void save(false, false, true) }}>Tôi đã che, lưu lại</button>}</div>}
            </div>)}
        </div>

        {!preview && <div className="rt-host" ref={setToolHost} />}

        <footer className="ae-bar">
          <button type="button" className="ae-ib" onClick={() => setPreview((v) => !v)} aria-label={preview ? 'Quay lại soạn' : 'Xem trước'} aria-pressed={preview}>{preview ? <Pencil size={21} /> : <Eye size={21} />}</button>
          <span className="flex-1" />
          <button type="button" className="ae-btn" disabled={saving} onClick={() => void save(false)}><Save size={17} />Lưu nháp</button>
          {pub.tick}
          <button type="button" className="ae-btn solid" disabled={saving} onClick={() => void save(true)}><Send size={17} />{pub.label}</button>
        </footer>
      </>)}

    </div>)
  return createPortal(body, document.body)
}
