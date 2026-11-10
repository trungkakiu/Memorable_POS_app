// Ba nút tải tài liệu lên ở trang chủ: bấm để chọn tệp hoặc kéo thả tệp lên nút.
// Mặc định là ba thẻ lớn; `compact` là một hàng nút thấp (Tổng quan Admin), mô tả loại tệp nằm trong chú thích khi rê chuột.
import { DragEvent, useState } from 'react'
import clsx from 'clsx'
import { FileSpreadsheet, FileText, Workflow } from 'lucide-react'
import { LocalFile, fromBrowserFile, pickLocalFiles } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { DataKind, KIND_LABEL } from './common'
import UploadDialog from './UploadDialog'

const CARDS: { kind: DataKind; Icon: typeof FileText; desc: string }[] = [
  { kind: 'business', Icon: FileSpreadsheet, desc: 'Bảng số liệu Excel, CSV' },
  { kind: 'process', Icon: Workflow, desc: 'Các bước làm việc dạng CSV, Markdown' },
  { kind: 'document', Icon: FileText, desc: 'Văn bản, ảnh, ghi âm' },
]

export default function UploadButtons({ compact = false }: { compact?: boolean } = {}) {
  const role = useAuth((s) => s.user?.role)
  const [incoming, setIncoming] = useState<{ files: LocalFile[]; kind: DataKind } | null>(null)
  const [dropOn, setDropOn] = useState<DataKind | null>(null)
  if (!can(role, 'upload')) return null

  async function pick(kind: DataKind) {
    try {
      const files = await pickLocalFiles()
      if (files.length) setIncoming({ files, kind })
    } catch (e) { toast.error(e) }
  }
  async function drop(e: DragEvent, kind: DataKind) {
    e.preventDefault(); setDropOn(null)
    const list = Array.from(e.dataTransfer.files)
    if (!list.length) return
    try { setIncoming({ files: await Promise.all(list.map(fromBrowserFile)), kind }) }
    catch { toast.warn('Không đọc được một số mục. Hiện chỉ kéo thả được tệp, chưa kéo được cả thư mục.') }
  }

  return (
    <>
      <div className={compact ? 'up-row' : 'dv-up'} role="group" aria-label="Tải tài liệu lên">
        {compact && <span className="up-row-l" aria-hidden>Tải lên</span>}
        {CARDS.map(({ kind, Icon, desc }) => (
          <button key={kind} type="button" className={clsx(compact ? 'up-row-btn' : 'dv-up-card', dropOn === kind && 'drop')} onClick={() => void pick(kind)}
            title={compact ? `${KIND_LABEL[kind]}: ${desc}. Bấm để chọn tệp hoặc kéo thả tệp vào đây` : undefined}
            aria-label={compact ? `Tải lên ${KIND_LABEL[kind]}: ${desc}` : undefined}
            onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropOn(kind) } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropOn((k) => (k === kind ? null : k)) }}
            onDrop={(e) => { if (e.dataTransfer.types.includes('Files')) void drop(e, kind) }}>
            <Icon className="dv-up-ico" aria-hidden />
            <span className="dv-up-name">{KIND_LABEL[kind]}</span>
            {!compact && <span className="dv-up-desc">{desc}</span>}
          </button>
        ))}
      </div>
      {incoming && <UploadDialog files={incoming.files} kind={incoming.kind} onClose={() => setIncoming(null)} />}
    </>
  )
}
