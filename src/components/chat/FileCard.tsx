// Thẻ tệp trợ lý đưa ra: xin tài liệu/biểu mẫu, bảng giá thành, kết quả đối chiếu công nợ, tệp xuất Excel/Word/PDF.
// - Xem trước thu nhỏ đúng bố cục ngay trong khung chat (trang đầu Word/PDF, vài dòng đầu Excel), chỉ tải khi thẻ hiện ra màn hình.
// - Bấm vào thẻ mở xem đầy đủ (PDF nhiều trang, Excel nhiều sheet), nút Back/Esc đóng và vẫn ở đoạn chat.
// - Tệp không xem trước được (.doc, .xls, .ppt, quá 15 MB, hỏng): một câu ngắn + Tải xuống. Tệp Hạn chế người hỏi chưa xem được: tên + khóa + Xin quyền xem.
// - Từ 2 tệp trở lên: danh sách gọn + Tải tất cả (zip).
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Download, Eye, FileSpreadsheet, FileText, Loader2, Lock, PackageOpen, PenLine, X } from 'lucide-react'
import { FileViewer } from '../FileViewer'
import { download, fetchAttachment, post } from '../../lib/api'
import { fetchGenerated, FileHit, isGen, saveGenerated } from '../../lib/exportFile'
import { base64ToBytes } from '../../lib/preview'
import { useBackClose } from '../../lib/useBackClose'
import { MAX_ORIGINAL_BYTES, hasOriginalView } from '../viewer/OriginalView'
import { useChat } from '../../store/chat'
import { toast } from '../../store/ui'

export type { FileHit }

/** Lấy danh sách tệp từ câu trả lời (trường mới của máy chủ, chưa có trong kiểu Ans). */
export const filesOf = (ans: unknown): FileHit[] => { const f = (ans as { files?: FileHit[] } | undefined)?.files; return Array.isArray(f) ? f.filter((x) => x && (x.gen_id || x.attachment_id || x.locked)) : [] }

const fmt = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`)
const BTN = { minHeight: 44 }
const keyOf = (f: FileHit) => f.gen_id || `a${f.attachment_id}` || `i${f.item_id}`
const EXT_LABEL: Record<string, string> = { xlsx: 'Excel', xls: 'Excel cũ', csv: 'Bảng CSV', docx: 'Word', doc: 'Word cũ', pdf: 'PDF', ppt: 'PowerPoint cũ', pptx: 'PowerPoint' }

/** Lý do không xem trước được (một câu ngắn), hoặc '' nếu xem trước được. */
const noPreview = (f: FileHit) => {
  const e = f.ext.toLowerCase()
  if (['doc', 'xls', 'ppt'].includes(e)) return `Tệp ${e.toUpperCase()} đời cũ chưa xem được trong chat.`
  if (f.size > MAX_ORIGINAL_BYTES) return `Tệp lớn (${fmt(f.size)}) nên không xem ngay được.`
  if (!hasOriginalView(f.name)) return 'Loại tệp này chưa xem được trong chat.'
  return ''
}

/** Bytes của tệp để xem: tệp hệ thống tạo (gen_id) hoặc tệp trên kho. */
const loadBytes = async (f: FileHit): Promise<Uint8Array> => (isGen(f) ? fetchGenerated(f.gen_id!) : base64ToBytes((await fetchAttachment(f.attachment_id)).base64))

/** Hộp xem tệp đầy đủ. Nút Back của điện thoại và Esc đóng hộp, vẫn ở đoạn chat. */
function Viewer({ f, onClose }: { f: FileHit; onClose: () => void }) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [err, setErr] = useState('')
  useBackClose(onClose)
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [onClose])
  useEffect(() => {
    if (!isGen(f)) return
    let on = true
    loadBytes(f).then((b) => on && setBytes(b)).catch(() => on && setErr('Không mở được tệp, hãy hỏi lại để tạo lại.'))
    return () => { on = false }
  }, [f])
  return createPortal(
    <div className="vn-back" onClick={(e) => e.stopPropagation()} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="vn fc-viewer" role="dialog" aria-modal="true" aria-label={`Xem ${f.name}`}>
        <div className="vn-head"><b title={f.name}>{f.title || f.name}</b><button type="button" className="btn outline vn-close" onClick={onClose}><X size={20} aria-hidden />Đóng</button></div>
        <div className="vn-body">
          {err ? <div className="fc-note">{err}</div>
            : isGen(f) ? (bytes ? <FileViewer src={{ type: 'local', name: f.name, bytes }} height="calc(100dvh - 190px)" toolbar={false} /> : <div className="fc-note"><Loader2 className="animate-spin" size={22} aria-hidden />Đang mở…</div>)
              : <FileViewer src={{ type: 'att', id: f.attachment_id, name: f.name, size: f.size }} height="calc(100dvh - 190px)" toolbar={false} />}
        </div>
      </div>
    </div>, document.body)
}

/** Thẻ tệp bị khóa (tài liệu Hạn chế mà người hỏi chưa có quyền xem): chỉ tên, không xem trước, không tải. */
function Locked({ f }: { f: FileHit }) {
  const [state, setState] = useState<'' | 'busy' | 'sent'>('')
  async function ask() {
    if (state) return
    setState('busy')
    try { await post('/ai/cta', { kind: 'request_access', item_id: f.item_id }); setState('sent'); toast.ok('Đã gửi yêu cầu, Quản trị viên sẽ xem xét') } catch (e) { setState(''); toast.error(e) }
  }
  return (
    <div className="doc-card fc-card fc-locked" role="group" aria-label={`Tệp bị khóa ${f.title || f.name}`}>
      <div className="doc-card-head">
        <span className="doc-card-ico" aria-hidden><Lock size={20} /></span>
        <span className="doc-card-t"><b title={f.title || f.name}>{f.title || f.name}</b><small>Tài liệu Hạn chế, anh/chị chưa có quyền xem</small></span>
      </div>
      <div className="doc-card-act">
        <button type="button" className="doc-btn primary" style={BTN} onClick={() => void ask()} disabled={!!state} aria-label={`Xin quyền xem ${f.title || f.name}`}>
          {state === 'busy' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : state === 'sent' ? <Check size={16} aria-hidden /> : <Lock size={16} aria-hidden />}{state === 'sent' ? 'Đã xin quyền, chờ duyệt' : 'Xin quyền xem'}
        </button>
      </div>
    </div>)
}

function Row({ f }: { f: FileHit }) {
  const [view, setView] = useState(false)
  const [busy, setBusy] = useState<'' | 'dl' | 'fill'>('')
  const fillOn = useChat((s) => !s.status || s.status.features.includes('fill_template'))
  const why = noPreview(f)
  async function dl() {
    if (busy) return
    setBusy('dl')
    try { const r = isGen(f) ? await saveGenerated(f) : await download(`/attachments/${f.attachment_id}/download`, undefined, f.name); if (r.ok) toast.ok('Đã tải tệp') } catch (e) { toast.error(e) } finally { setBusy('') }
  }
  async function fill() {
    if (busy) return
    setBusy('fill')
    try {
      const b = await fetchAttachment(f.attachment_id)
      const bytes = base64ToBytes(b.base64)
      await useChat.getState().fillStart({ name: f.name, size: bytes.length, bytes }, '')
    } catch (e) { toast.error(e) } finally { setBusy('') }
  }
  const e = f.ext.toLowerCase()
  const kind = /^xls/.test(e) || e === 'csv' ? 'xls' : /^doc/.test(e) ? 'doc' : e === 'pdf' ? 'pdf' : 'other'
  const Ico = kind === 'xls' ? FileSpreadsheet : FileText
  const hint = [EXT_LABEL[e] || f.ext.toUpperCase(), f.size ? fmt(f.size) : '', f.status_label, why].filter(Boolean).join(' · ')
  // Gọn một hàng: biểu tượng loại tệp + tên (1 dòng) + nút biểu tượng Xem / Tải xuống. Bấm cả thẻ = Xem.
  return (
    <div className={`doc-card fc-card slim k-${kind}${why ? '' : ' clickable'}`} role="group" aria-label={`Tệp ${f.name}`} title={hint} onClick={() => { if (!why) setView(true) }}>
      <div className="doc-card-head">
        <span className="doc-card-ico" aria-hidden><Ico size={20} /></span>
        <span className="doc-card-t"><b title={f.name}>{f.title || f.name}</b></span>
      </div>
      <div className="doc-card-act" onClick={(ev) => ev.stopPropagation()}>
        {!why && <button type="button" className="doc-btn ico" onClick={() => setView(true)} title="Xem" aria-label={`Xem ${f.name}`}><Eye size={18} aria-hidden /></button>}
        <button type="button" className="doc-btn ico" onClick={() => void dl()} disabled={!!busy} title="Tải xuống" aria-label={`Tải xuống ${f.name}`}>{busy === 'dl' ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Download size={18} aria-hidden />}</button>
      </div>
      {f.can_fill && fillOn && !isGen(f) && <button type="button" className="doc-btn primary fill" style={BTN} onClick={(ev) => { ev.stopPropagation(); void fill() }} disabled={!!busy} aria-label={`Điền giúp tôi ${f.name}`}>{busy === 'fill' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <PenLine size={16} aria-hidden />}Điền giúp tôi</button>}
      {view && <Viewer f={f} onClose={() => setView(false)} />}
    </div>)
}

/** Tải tất cả các tệp trong một gói zip (thư viện nén chỉ nạp khi bấm). */
async function zipAll(files: FileHit[]) {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip(); const used = new Set<string>()
  for (const f of files) {
    let name = f.name || 'tep'; let n = 2
    while (used.has(name.toLowerCase())) name = f.name.replace(/(\.[^.]+)?$/, ` (${n++})$1`)
    used.add(name.toLowerCase())
    zip.file(name, await loadBytes(f))
  }
  const blob = await zip.generateAsync({ type: 'blob' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Cac-tep.zip'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

export function FileCards({ files }: { files: FileHit[] }) {
  const [zipping, setZipping] = useState(false)
  if (!files.length) return null
  const open = files.filter((f) => !f.locked)
  const many = open.length > 1
  async function all() {
    if (zipping) return
    setZipping(true)
    try { await zipAll(open); toast.ok(`Đã tải ${open.length} tệp trong một gói`) } catch (e) { toast.error(e) } finally { setZipping(false) }
  }
  return (
    <>
      {files.map((f) => (f.locked ? <Locked key={`l${f.item_id}`} f={f} /> : <Row key={keyOf(f)} f={f} />))}
      {many && <button type="button" className="doc-btn fc-zip" style={BTN} onClick={() => void all()} disabled={zipping}>{zipping ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <PackageOpen size={16} aria-hidden />}Tải tất cả {open.length} tệp (zip)</button>}
    </>)
}

