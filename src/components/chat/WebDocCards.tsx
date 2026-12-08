// KT-25: danh sách 3-5 tài liệu tìm được trên mạng: mỗi tài liệu một thẻ gọn (tên, tên miền, nhãn Chính thống, loại tệp, dòng "dùng để làm gì", nút Mở nguồn)
// và nút "Tổng hợp thành 1 tài liệu" (máy chủ đọc các trang, ghép tài liệu có nguồn kèm liên kết).
import { ExternalLink, FileStack, Loader2, ShieldCheck } from 'lucide-react'
import { useChat } from '../../store/chat'

export interface WebDoc { n: number; title: string; host: string; url: string; official: boolean; tier_label?: string; file_type?: string; purpose: string }
export const webDocsOf = (ans: unknown): WebDoc[] => { const f = (ans as { web_docs?: WebDoc[] } | undefined)?.web_docs; return Array.isArray(f) ? f.filter((d) => d && /^https?:\/\//.test(d.url)) : [] }

export function WebDocCards({ docs }: { docs: WebDoc[] }) {
  const busy = useChat((s) => s.busy)
  if (!docs.length) return null
  return (
    <div className="wd" role="list" aria-label="Tài liệu tìm được trên mạng">
      {docs.map((d) => (
        <div key={d.url} className="doc-card wd-card" role="listitem">
          <b className="wd-t" title={d.title}>{d.title}</b>
          <div className="wd-meta">
            <span>{d.host}</span>
            {d.official && <span className="wd-ok"><ShieldCheck size={14} aria-hidden />Chính thống</span>}
            {d.file_type && <span className="wd-type">{d.file_type}</span>}
          </div>
          <p className="wd-why">{d.purpose}</p>
          <a className="doc-btn primary wd-open" href={d.url} target="_blank" rel="noopener noreferrer" style={{ minHeight: 44 }} aria-label={`Mở nguồn ${d.title}`}><ExternalLink size={16} aria-hidden />Mở nguồn</a>
        </div>))}
      <button type="button" className="doc-btn primary wd-synth" style={{ minHeight: 44 }} disabled={busy} onClick={() => void useChat.getState().ask('Tổng hợp các tài liệu vừa tìm thành 1 tài liệu hướng dẫn')}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileStack size={16} aria-hidden />}Tổng hợp thành 1 tài liệu
      </button>
    </div>)
}
