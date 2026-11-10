// Khung xem trước bên phải danh sách (Alt+P).
import { useEffect, useRef, useState } from 'react'
import { Eye, Folder } from 'lucide-react'
import { isPreviewable } from '../../lib/preview'
import { FileViewer, dropPreview } from '../FileViewer'
import { FileIcon, fmtSize } from './common'
import { fileName } from './entries'
import type { Entry, FileEntry } from './types'

const DEBOUNCE_MS = 250 // giữ phím mũi tên chạy qua nhiều tệp thì không tải từng tệp
const KEEP = 6 // số bản xem trước giữ trong bộ nhớ

// Bộ nhớ đệm xem trước không tự xóa; duyệt cả kho sẽ nặng dần, nên chỉ giữ vài tệp gần nhất
const recent: number[] = []
function remember(id: number) {
  const at = recent.indexOf(id)
  if (at >= 0) recent.splice(at, 1)
  recent.push(id)
  while (recent.length > KEEP) dropPreview(recent.shift()!)
}

export default function PreviewPane({ selected }: { selected: Entry[] }) {
  const single = selected.length === 1 && selected[0].kind === 'file' ? selected[0] : null
  const [shown, setShown] = useState<FileEntry | null>(null)
  const [height, setHeight] = useState(0)
  const body = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const t = setTimeout(() => setShown(single), single ? DEBOUNCE_MS : 0)
    return () => clearTimeout(t)
  }, [single?.id, single?.file.attachment_id])
  useEffect(() => {
    const el = body.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.clientHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [shown?.id])

  const attId = shown?.file.attachment_id ?? null
  const name = shown ? fileName(shown) : ''
  const viewable = !!attId && isPreviewable(name)
  useEffect(() => { if (viewable && attId) remember(attId) }, [viewable, attId])

  if (selected.length > 1) {
    const folders = selected.filter((e) => e.kind !== 'file').length
    const files = selected.length - folders
    const total = selected.reduce((a, e) => a + (e.kind === 'file' ? e.file.filesize : 0), 0)
    return (
      <div className="dv-pv dv-pv-empty">
        <Eye size={32} />
        <b>Đã chọn {selected.length} mục</b>
        <span>{[folders ? `${folders} thư mục` : '', files ? `${files} tệp` : ''].filter(Boolean).join(', ')}</span>
        {total > 0 && <span>Tổng cỡ các tệp: {fmtSize(total)}</span>}
      </div>)
  }
  if (selected.length === 1 && selected[0].kind !== 'file') {
    return <div className="dv-pv dv-pv-empty"><Folder size={32} className="dv-folder" /><b title={selected[0].name}>{selected[0].name}</b><span>{selected[0].kind === 'space' ? 'Lĩnh vực' : 'Thư mục'}</span></div>
  }
  if (!single || !shown || shown.id !== single.id) {
    return <div className="dv-pv dv-pv-empty"><Eye size={32} /><span>{single ? 'Đang chuẩn bị...' : 'Chọn một tệp để xem trước'}</span></div>
  }
  return (
    <div className="dv-pv">
      <div className="dv-pv-head"><FileIcon name={name} size={18} className="dv-file" /><b title={shown.name}>{shown.name}</b><span>{fmtSize(shown.file.filesize)}</span></div>
      {viewable
        ? <div className="dv-pv-body" ref={body}>{height > 0 && <FileViewer key={attId} src={{ type: 'att', id: attId!, name, size: shown.file.filesize }} height={height} toolbar={false} />}</div>
        : <div className="dv-pv-empty"><FileIcon name={name} size={32} className="dv-file" /><span>{attId ? 'Tệp này chưa xem trước được. Bạn có thể tải về để xem.' : 'Tệp này chưa có nội dung để xem.'}</span></div>}
    </div>)
}
