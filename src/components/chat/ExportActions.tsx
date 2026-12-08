// Mục "Xuất Excel / Word / PDF" trong ⋯ của câu trả lời: tạo tệp từ chữ và khối của câu trả lời (máy chủ làm, không AI), gắn thẻ tệp có xem trước + tải ngay dưới câu trả lời.
import { useState } from 'react'
import { FileDown, FileSpreadsheet, FileText } from 'lucide-react'
import { EXPORT_LABEL, ExportFormat, exportMarkdown } from '../../lib/exportFile'
import { useChat, type Msg } from '../../store/chat'
import { toast } from '../../store/ui'

const titleOf = (m: Msg) => {
  const blk = (m.ans?.blocks || []).find((b) => b.title)?.title
  const q = (m.question || '').replace(/\s+/g, ' ').trim().replace(/[?？]+$/, '')
  const t = blk || q || 'Câu trả lời của trợ lý'
  return t.length > 100 ? `${t.slice(0, 99)}…` : t
}

/** Câu trả lời có nội dung để xuất (chữ đủ dài hoặc có khối bảng/danh sách). */
export const exportable = (m: Msg, markdown: string) => Boolean(m.ans && !m.err && !m.ans.level_blocked && !m.ans.insufficient_info && !m.ans.analysis && !m.ans.web && (markdown.length >= 40 || (m.ans.blocks || []).length > 0))

export function ExportItems({ m, markdown, onStart }: { m: Msg; markdown: string; onStart: () => void }) {
  const [busy, setBusy] = useState<ExportFormat | ''>('')
  async function go(format: ExportFormat) {
    if (busy) return
    onStart()
    setBusy(format)
    try {
      const file = await exportMarkdown(titleOf(m), markdown, format)
      useChat.getState().attachFiles(m.id, [file])
      toast.ok(`Đã tạo tệp ${EXPORT_LABEL[format]}, xem ngay dưới câu trả lời`)
    } catch (e) { toast.error(e) } finally { setBusy('') }
  }
  const item = (icon: React.ReactNode, f: ExportFormat) => <button type="button" role="menuitem" className="sh-act" disabled={!!busy} onClick={() => void go(f)}>{icon}Xuất {EXPORT_LABEL[f]}</button>
  return <>{item(<FileSpreadsheet size={17} />, 'xlsx')}{item(<FileText size={17} />, 'docx')}{item(<FileDown size={17} />, 'pdf')}</>
}
