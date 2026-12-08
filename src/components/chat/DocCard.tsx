// Thẻ tài liệu AI soạn, đặt dưới câu dẫn của câu trả lời: Xem trước (mở khung bên cạnh), Tải Word, Tải PDF.
import { ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BarChart3, ClipboardList, Eye, FileDown, FileSpreadsheet, FileText, Lightbulb, ListChecks, Loader2, Mail, MoreHorizontal, NotebookPen, Save } from 'lucide-react'
import { ComposedDoc, DocKind, docMeta, downloadAdminPdf, downloadDocx, saveDocToKb, useDocPreview } from '../../lib/composedDoc'
import { exportMarkdown, saveGenerated } from '../../lib/exportFile'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'

const KIND_ICON: Record<DocKind, typeof FileText> = { plan: ClipboardList, report: BarChart3, minutes: NotebookPen, email: Mail, proposal: Lightbulb, checklist: ListChecks, other: FileText }

/** Chỉ tài liệu có bảng số (có dòng phân cách |---|) mới có nút Tải Excel; thư, phiếu, văn bản thường thì không. */
const hasTable = (md: string) => /^\s*\|.+\|\s*$/m.test(md || '') && /\|\s*:?-{3,}/.test(md || '')
export function DocCard({ doc, msgId }: { doc: ComposedDoc; msgId: number }) {
  const [busy, setBusy] = useState(false)
  const [xl, setXl] = useState(false)
  const [saved, setSaved] = useState(false)
  const role = useAuth((s) => s.user?.role)
  const canSave = Boolean(role && ['reader', 'contributor', 'moderator', 'admin'].includes(role))
  const open = useDocPreview((s) => s.open && s.msgId === msgId)
  const Ico = KIND_ICON[doc.kind] || FileText
  async function word() {
    if (busy) return
    setBusy(true)
    try { await downloadDocx(doc); toast.ok('Đã tải tệp Word') } catch (e) { toast.error(e) } finally { setBusy(false) }
  }
  // Văn bản hành chính: PDF đúng thể thức từ máy chủ; tài liệu thường: mở bản xem trước và in như cũ
  async function pdf() {
    if (busy) return
    setBusy(true)
    try { if (await downloadAdminPdf(doc)) toast.ok('Đã tải tệp PDF'); else view(true) } catch (e) { toast.error(e) } finally { setBusy(false) }
  }
  async function excel() {
    if (xl) return
    setXl(true)
    try { await saveGenerated(await exportMarkdown(doc.title, doc.markdown, 'xlsx')); toast.ok('Đã tải tệp Excel') } catch (e) { toast.error(e) } finally { setXl(false) }
  }
  async function keep() {
    if (saved) return
    try { await saveDocToKb(doc); setSaved(true); toast.ok('Đã lưu vào kho làm bản nháp, chờ người có quyền đăng') } catch (e) { toast.error(e) }
  }
  const view = (print = false) => useDocPreview.getState().show(doc, msgId, { print })
  const showExcel = doc.kind !== 'email' && hasTable(doc.markdown)
  const canKeep = canSave && doc.kind === 'other'
  // Gọn một hàng: biểu tượng + tên + nút Xem trước + nút Tải (mở menu định dạng) + nút ⋯ (Lưu vào kho nháp)
  return (
    <div className={open ? 'doc-card slim clickable on' : 'doc-card slim clickable'} role="group" aria-label={`Tài liệu ${doc.title}`} title={docMeta(doc)} onClick={() => view()}>
      <div className="doc-card-head">
        <span className="doc-card-ico" aria-hidden><Ico size={20} /></span>
        <span className="doc-card-t"><b title={doc.title}>{doc.title}</b></span>
      </div>
      <div className="doc-card-act" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="doc-btn ico" onClick={() => view()} title="Xem trước" aria-label={`Xem trước ${doc.title}`}><Eye size={18} aria-hidden /></button>
        <PopMenu icon={busy || xl ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <FileDown size={18} aria-hidden />} label="Tải tài liệu" title="Tải về">
          {(close) => (<>
            <button type="button" role="menuitem" onClick={() => { close(); void word() }} disabled={busy} aria-label="Tải về dạng Word"><FileDown size={16} aria-hidden />Tải Word</button>
            <button type="button" role="menuitem" onClick={() => { close(); void pdf() }} aria-label="Tải về dạng PDF"><FileDown size={16} aria-hidden />Tải PDF</button>
            {showExcel && <button type="button" role="menuitem" onClick={() => { close(); void excel() }} disabled={xl} aria-label="Tải về dạng Excel"><FileSpreadsheet size={16} aria-hidden />Tải Excel</button>}
          </>)}
        </PopMenu>
        {canKeep && (
          <PopMenu icon={<MoreHorizontal size={18} aria-hidden />} label="Thêm" title="Thêm">
            {(close) => <button type="button" role="menuitem" onClick={() => { close(); void keep() }} disabled={saved} aria-label="Lưu vào kho làm bản nháp"><Save size={16} aria-hidden />{saved ? 'Đã lưu nháp' : 'Lưu vào kho (nháp)'}</button>}
          </PopMenu>)}
      </div>
    </div>)
}

/** Nút biểu tượng mở menu nhỏ (cố định theo màn hình để không bị khung chat cắt); đóng khi bấm ra ngoài hoặc Esc. */
function PopMenu({ icon, label, title, children }: { icon: ReactNode; label: string; title: string; children: (close: () => void) => ReactNode }) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const close = () => setPos(null)
  useEffect(() => {
    if (!pos) return
    const h = (e: Event) => { if (!(e.target as Element)?.closest?.('.doc-pop-menu') && e.target !== btn.current && !btn.current?.contains(e.target as Node)) close() }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k); window.addEventListener('resize', close)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); window.removeEventListener('resize', close) }
  }, [pos])
  function toggle() {
    if (pos) return close()
    const r = btn.current!.getBoundingClientRect()
    const below = window.innerHeight - r.bottom > 150
    setPos({ top: below ? r.bottom + 4 : Math.max(8, r.top - 4 - 140), right: Math.max(8, window.innerWidth - r.right) })
  }
  return (
    <>
      <button type="button" ref={btn} className="doc-btn ico" onClick={toggle} title={title} aria-label={label} aria-haspopup="menu" aria-expanded={!!pos}>{icon}</button>
      {pos && createPortal(<div className="doc-pop-menu" role="menu" style={{ top: pos.top, right: pos.right }}>{children(close)}</div>, document.body)}
    </>)
}
