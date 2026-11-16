// Thẻ tài liệu AI soạn, đặt dưới câu dẫn của câu trả lời: Xem trước (mở khung bên cạnh), Tải Word, Tải PDF.
import { useState } from 'react'
import { BarChart3, ClipboardList, Eye, FileDown, FileText, Lightbulb, ListChecks, Loader2, Mail, NotebookPen } from 'lucide-react'
import { ComposedDoc, DocKind, docMeta, downloadDocx, useDocPreview } from '../../lib/composedDoc'
import { toast } from '../../store/ui'

const KIND_ICON: Record<DocKind, typeof FileText> = { plan: ClipboardList, report: BarChart3, minutes: NotebookPen, email: Mail, proposal: Lightbulb, checklist: ListChecks, other: FileText }

export function DocCard({ doc, msgId }: { doc: ComposedDoc; msgId: number }) {
  const [busy, setBusy] = useState(false)
  const open = useDocPreview((s) => s.open && s.msgId === msgId)
  const Ico = KIND_ICON[doc.kind] || FileText
  async function word() {
    if (busy) return
    setBusy(true)
    try { await downloadDocx(doc); toast.ok('Đã tải tệp Word') } catch (e) { toast.error(e) } finally { setBusy(false) }
  }
  const view = (print = false) => useDocPreview.getState().show(doc, msgId, { print })
  return (
    <div className={open ? 'doc-card on' : 'doc-card'} role="group" aria-label={`Tài liệu ${doc.title}`}>
      <div className="doc-card-head">
        <span className="doc-card-ico" aria-hidden><Ico size={20} /></span>
        <span className="doc-card-t"><b title={doc.title}>{doc.title}</b><small>{docMeta(doc)}</small></span>
      </div>
      <div className="doc-card-act">
        <button type="button" className="doc-btn primary" onClick={() => view()} aria-label={`Xem trước ${doc.title}`}><Eye size={16} aria-hidden />Xem trước</button>
        <button type="button" className="doc-btn" onClick={() => void word()} disabled={busy} aria-label="Tải về dạng Word">{busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileDown size={16} aria-hidden />}Tải Word</button>
        <button type="button" className="doc-btn" onClick={() => view(true)} aria-label="Tải về dạng PDF"><FileDown size={16} aria-hidden />Tải PDF</button>
      </div>
    </div>)
}
