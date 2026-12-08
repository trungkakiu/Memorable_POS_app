// Khung xem trước tài liệu AI soạn: bên phải (máy tính) hoặc toàn màn hình (điện thoại), không đổi trang.
// Sửa tay, tải Word, in/lưu PDF (chỉ in tờ giấy), sao chép, lưu vào kho. Dựng một lần ở App, mọi khung chat đều mở được.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, FileDown, FileText, Loader2, PencilLine, Save, X } from 'lucide-react'
import { Md } from '../shared'
import { confirmDialog, toast, useUi } from '../../store/ui'
import { useAuth } from '../../store/auth'
import { useBackClose } from '../../lib/useBackClose'
import { useChat } from '../../store/chat'
import { canCreate } from '../../lib/permissions'
import { docMeta, stripLeadingTitle, downloadDocx, downloadAdminPdf, saveDocToKb, useAdminLayout, useDocPreview } from '../../lib/composedDoc'
import AdminSheet from './AdminSheet'

const DESKTOP = '(min-width: 1024px)'
const useDesktop = () => {
  const [on, setOn] = useState(() => window.matchMedia(DESKTOP).matches)
  useEffect(() => { const m = window.matchMedia(DESKTOP); const h = () => setOn(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h) }, [])
  return on
}

export default function DocPreview() {
  const { open, doc, msgId, dirty, autoPrint } = useDocPreview()
  const layout = useAdminLayout(open ? doc : null)
  const role = useAuth((s) => s.user?.role)
  const desktop = useDesktop()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState<'' | 'word' | 'pdf' | 'save'>('')
  const [copied, setCopied] = useState(false)
  const [savedId, setSavedId] = useState<number | null>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLElement>(null)

  // Mở bản khác: về chế độ xem
  useEffect(() => { setEditing(false); setSavedId(null) }, [msgId, open])
  useEffect(() => { if (dirty) setSavedId(null) }, [dirty])

  // Máy tính: dồn trang sang trái để chừa chỗ cho khung (chat hẹp lại, không bị che)
  useEffect(() => {
    document.body.classList.toggle('docp-open', open && desktop)
    return () => document.body.classList.remove('docp-open')
  }, [open, desktop])

  // Trợ lý trả bản mới (ví dụ "thêm mục ngân sách") trong lúc khung đang mở: cập nhật theo
  const msgs = useChat((s) => s.msgs)
  useEffect(() => {
    if (!open || msgId == null) return
    let latest: { id: number; d: NonNullable<(typeof msgs)[number]['ans']>['document'] } | null = null
    for (let i = msgs.length - 1; i >= 0; i--) { const d = msgs[i].ans?.document; if (msgs[i].role === 'ai' && d) { latest = { id: msgs[i].id, d }; break } }
    if (!latest || !latest.d || latest.id <= msgId) return
    if (useDocPreview.getState().dirty) { toast.warn('Trợ lý vừa gửi bản mới trong khung chat. Bản anh/chị đang sửa được giữ nguyên.'); return }
    useDocPreview.getState().show(latest.d, latest.id)
  }, [msgs]) // eslint-disable-line

  async function requestClose() {
    if (useDocPreview.getState().dirty && !(await confirmDialog('Đóng bản đang sửa?', 'Các chỗ anh/chị đã sửa chưa được lưu hay tải về sẽ mất.', { okText: 'Đóng', danger: true }))) return
    useDocPreview.getState().close()
  }
  const closeRef = useRef(requestClose); closeRef.current = requestClose
  useBackClose(() => void closeRef.current(), !desktop)
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !useUi.getState().confirm) { e.stopPropagation(); void closeRef.current() } }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [open])
  // Đưa tiêu điểm vào khung; điện thoại: khóa cuộn trang nền
  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    closeBtn.current?.focus()
    const o = document.body.style.overflow
    if (!desktop) document.body.style.overflow = 'hidden'
    return () => { if (!desktop) document.body.style.overflow = o; prev?.focus?.() }
  }, [open, desktop])
  // Giữ tiêu điểm trong khung khi là cửa sổ toàn màn hình
  const trap = (e: React.KeyboardEvent) => {
    if (desktop || e.key !== 'Tab' || !panel.current) return
    const f = Array.from(panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, input, a[href]')).filter((x) => x.offsetParent !== null)
    if (!f.length) return
    const first = f[0]; const last = f[f.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const printNow = () => {
    setEditing(false)
    // đợi giao diện về chế độ xem rồi mới in; chỉ tờ giấy được in (xem _docs.scss)
    setTimeout(() => {
      const done = () => { document.body.classList.remove('docp-printing'); window.removeEventListener('afterprint', done) }
      document.body.classList.add('docp-printing'); window.addEventListener('afterprint', done)
      try { window.print() } catch { done() }
    }, 120)
  }
  useEffect(() => { if (open && autoPrint && doc) { useDocPreview.getState().clearAutoPrint(); printNow() } }, [open, autoPrint]) // eslint-disable-line

  if (!open || !doc) return null
  const canSave = canCreate(role)

  async function word() {
    if (busy || !doc) return
    setBusy('word')
    try { await downloadDocx(doc); useDocPreview.getState().markClean(); toast.ok('Đã tải tệp Word') } catch (e) { toast.error(e) } finally { setBusy('') }
  }
  // Văn bản hành chính: PDF do máy chủ dựng đúng thể thức; tài liệu thường: in tờ giấy như cũ
  async function pdf() {
    if (busy || !doc) return
    if (layout) {
      setBusy('pdf')
      try { await downloadAdminPdf(doc); toast.ok('Đã tải tệp PDF') } catch (e) { toast.error(e) } finally { setBusy('') }
      return
    }
    printNow()
  }
  async function copy() {
    if (!doc) return
    try { await navigator.clipboard.writeText(doc.markdown); setCopied(true); toast.ok('Đã sao chép nội dung'); setTimeout(() => setCopied(false), 2000) } catch { toast.error('Không sao chép được. Hãy bấm Sửa, chọn hết chữ rồi chép.') }
  }
  async function save() {
    if (busy || !doc) return
    setBusy('save')
    try {
      const id = await saveDocToKb(doc)
      setSavedId(id); useDocPreview.getState().markClean()
      toast.withAction('Đã lưu vào kho thành bản nháp.', { label: 'Mở bài', onClick: () => { useDocPreview.getState().close(); window.location.hash = `#/items/${id}` } })
    } catch (e) { toast.error(e) } finally { setBusy('') }
  }

  return createPortal(
    <aside ref={panel} className={desktop ? 'docp docp-side' : 'docp docp-full'} role={desktop ? 'complementary' : 'dialog'} aria-modal={desktop ? undefined : true} aria-label={`Xem trước tài liệu ${doc.title}`} onKeyDown={trap}>
      <header className="docp-head">
        <span className="docp-ico" aria-hidden><FileText size={18} /></span>
        <div className="docp-title"><b title={doc.title}>{doc.title}</b><small>{docMeta(doc)}{dirty ? ' · đã sửa' : ''}</small></div>
        <button ref={closeBtn} type="button" className="docp-x" onClick={() => void requestClose()} aria-label="Đóng bản xem trước" title="Đóng (Esc)"><X size={20} /></button>
      </header>
      <div className="docp-bar" role="toolbar" aria-label="Thao tác với tài liệu">
        <button type="button" className={editing ? 'docp-b on' : 'docp-b'} onClick={() => setEditing((v) => !v)} aria-pressed={editing} aria-label={editing ? 'Xong, quay lại xem' : 'Sửa nội dung'}>{editing ? <Check size={16} aria-hidden /> : <PencilLine size={16} aria-hidden />}{editing ? 'Xong' : 'Sửa'}</button>
        <button type="button" className="docp-b" onClick={() => void word()} disabled={!!busy} aria-label="Tải về dạng Word">{busy === 'word' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileDown size={16} aria-hidden />}Tải Word</button>
        <button type="button" className="docp-b" onClick={() => void pdf()} aria-label="Tải về dạng PDF"><FileDown size={16} aria-hidden />Tải PDF</button>
        <button type="button" className="docp-b" onClick={() => void copy()} aria-label="Sao chép nội dung">{copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}Sao chép</button>
        {canSave && (savedId
          ? <button type="button" className="docp-b ok" onClick={() => { useDocPreview.getState().close(); window.location.hash = `#/items/${savedId}` }} aria-label="Mở bài đã lưu"><Check size={16} aria-hidden />Đã lưu · Mở bài</button>
          : <button type="button" className="docp-b primary" onClick={() => void save()} disabled={!!busy} aria-label="Lưu vào kho tri thức">{busy === 'save' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Save size={16} aria-hidden />}Lưu vào kho</button>)}
      </div>
      <div className="docp-body">
        {editing
          ? <div className="docp-edit">
            <label className="docp-lbl" htmlFor="docp-title-in">Tiêu đề</label>
            <input id="docp-title-in" className="docp-in" value={doc.title} maxLength={200} onChange={(e) => useDocPreview.getState().setTitle(e.target.value)} />
            <label className="docp-lbl" htmlFor="docp-md-in">Nội dung (# tiêu đề, - gạch đầu dòng, | bảng |)</label>
            <textarea id="docp-md-in" className="docp-ta" value={doc.markdown} spellCheck onChange={(e) => useDocPreview.getState().setMarkdown(e.target.value)} />
          </div>
          : layout
            ? <AdminSheet m={layout} />
            : <div className="docp-paper"><div className="docp-sheet-in"><h1 className="docp-h1">{doc.title}</h1><Md>{stripLeadingTitle(doc.markdown, doc.title)}</Md></div></div>}
      </div>
    </aside>, document.body)
}
