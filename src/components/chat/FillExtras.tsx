// Phần thêm của thẻ điền: câu hỏi kèm nút (chiều điền, chọn người, biểu mẫu không có ô trống), cảnh báo, nút "Xem trên biểu mẫu",
// các kết quả khác (điền hai chiều, mỗi người một tệp) và nút tải gói zip.
import { useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, Download, Eye, Loader2, PackageOpen } from 'lucide-react'
import { download } from '../../lib/api'
import { FillChat, useChat } from '../../store/chat'
import { toast } from '../../store/ui'
import FillOnOriginal from './FillOnOriginal'
import { fillFilesByMsg } from './fillTypes'

const MIME_FILTER: Record<string, { name: string; extensions: string[] }> = { docx: { name: 'Word', extensions: ['docx'] }, xlsx: { name: 'Excel', extensions: ['xlsx'] }, csv: { name: 'CSV', extensions: ['csv'] } }
const BTN = { minHeight: 44 }

export function FillExtras({ msgId, f }: { msgId: number; f: FillChat }) {
  const busy = useChat((s) => s.busy)
  const [view, setView] = useState<{ runId?: number; local?: { name: string; bytes: Uint8Array } } | null>(null)
  const [dl, setDl] = useState<number | 'zip' | null>(null)
  const warns = (f.warnings || []).filter((w) => w.level === 'warn')
  const labelOf = (key: string) => f.filled.find((x) => x.key === key) as { full_label?: string; label: string } | undefined

  async function saveRun(id: number, filename: string, kind: string) {
    setDl(id)
    try { const r = await download(`/fill/runs/${id}/download`, undefined, filename, MIME_FILTER[kind] ? [MIME_FILTER[kind]] : undefined); if (!r.canceled) toast.ok('Đã lưu tệp đã điền') } catch (e) { toast.error(e) } finally { setDl(null) }
  }
  async function saveZip() {
    if (!f.bundle) return
    setDl('zip')
    try { const r = await download('/fill/runs/zip', { ids: f.bundle.runIds.join(',') }, f.bundle.filename, [{ name: 'Zip', extensions: ['zip'] }]); if (!r.canceled) toast.ok(`Đã lưu ${f.bundle.count} tệp trong một gói`) } catch (e) { toast.error(e) } finally { setDl(null) }
  }
  function pick(o: NonNullable<FillChat['ask']>['options'][number]) {
    if (o.action === 'view_original') {
      const keep = fillFilesByMsg.get(msgId)
      const file = keep?.files.find((x) => x.name === (f.ask as { filename?: string } | undefined)?.filename) || keep?.files[0]
      if (file?.bytes) setView({ local: { name: file.name, bytes: file.bytes } })
      return
    }
    if (o.action === 'type') { window.dispatchEvent(new Event('rd:focus-chat')); toast.info('Bạn gõ thông tin cần điền vào ô chat nhé.'); return }
    void useChat.getState().fillAnswer(msgId, o.params || {})
  }

  return (
    <>
      {f.status === 'ask' && f.ask && (
        <div className="fx-ask" role="group" aria-label={f.ask.question}>
          <div className="fx-q">{f.ask.question}</div>
          <div className="fx-opts">
            {f.ask.options.map((o, i) => <button key={i} type="button" className={clsx('rd-btn', !o.primary && 'secondary')} style={BTN} disabled={busy} onClick={() => pick(o)}>{busy && o.primary ? <Loader2 size={16} className="animate-spin" /> : null}{o.label}</button>)}
          </div>
        </div>)}
      {f.fromImage && f.status !== 'ask' && <div className="fx-note"><AlertTriangle size={15} aria-hidden />Đọc từ ảnh, hãy kiểm tra lại.</div>}
      {warns.length > 0 && f.status !== 'ask' && (
        <ul className="fx-warn" aria-label="Chỗ cần xem lại">
          {warns.slice(0, 6).map((w, i) => { const l = labelOf(w.key); return <li key={i}><AlertTriangle size={14} aria-hidden /><span><b>{l ? l.full_label || l.label : 'Ô này'}</b>: {w.text}</span></li> })}
        </ul>)}
      {f.status === 'done' && f.run && !(f.results && f.results.length > 1) && (
        <div className="fx-view">
          <button type="button" className="rd-btn secondary sm" style={BTN} onClick={() => setView({ runId: f.run!.id })}><Eye size={16} aria-hidden />Xem trên biểu mẫu</button>
        </div>)}
      {f.results && f.results.length > 1 && (
        <ul className="fx-results" aria-label="Các tệp đã điền">
          {f.results.map((r) => (
            <li key={r.runId}>
              <span className="fx-rn" title={r.filename}>{r.label || r.filename}</span>
              <button type="button" className="rd-btn secondary sm" style={BTN} onClick={() => setView({ runId: r.runId })}><Eye size={16} aria-hidden />Xem</button>
              <button type="button" className="rd-btn secondary sm" style={BTN} disabled={dl !== null} onClick={() => void saveRun(r.runId, r.filename, r.kind)} aria-label={`Tải ${r.filename}`}>{dl === r.runId ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} aria-hidden />}Tải</button>
            </li>))}
        </ul>)}
      {f.bundle && f.bundle.count > 1 && <button type="button" className="rd-btn sm fx-zip" style={BTN} disabled={dl !== null} onClick={() => void saveZip()}>{dl === 'zip' ? <Loader2 size={16} className="animate-spin" /> : <PackageOpen size={16} aria-hidden />}Tải tất cả {f.bundle.count} tệp (zip)</button>}
      {view && <FillOnOriginal runId={view.runId} local={view.local} onClose={() => setView(null)} />}
    </>)
}
