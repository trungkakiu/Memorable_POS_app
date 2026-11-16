// Ba thẻ tải lên ở trang chủ (Quy trình · Nghiệp vụ · Tài liệu): chỉ biểu tượng và một từ; bấm vào đi thẳng luồng tương ứng.
// Kéo thả tệp lên thẻ cũng được. `compact`: một hàng ba nút (trang chủ Admin, Giám đốc, Văn phòng).
import { DragEvent, useState } from 'react'
import clsx from 'clsx'
import { FileSpreadsheet, FileText, TrendingUp, Workflow } from 'lucide-react'
import { LocalFile, fromBrowserFile, pickLocalFiles } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { DataKind, KIND_LABEL } from './common'
import UploadHub from '../upload/UploadHub'

const CARDS: { kind: DataKind; Icon: typeof FileText }[] = [
  { kind: 'process', Icon: Workflow },
  { kind: 'business', Icon: FileSpreadsheet },
  { kind: 'document', Icon: FileText },
]

export default function UploadButtons({ compact = false }: { compact?: boolean } = {}) {
  const role = useAuth((s) => s.user?.role)
  const [incoming, setIncoming] = useState<{ files?: LocalFile[]; kind: DataKind } | null>(null)
  const [dropOn, setDropOn] = useState<DataKind | null>(null)
  if (!can(role, 'upload')) return null

  async function pick(kind: DataKind) {
    if (kind === 'process') return setIncoming({ kind })
    try {
      const files = await pickLocalFiles()
      setIncoming({ files: files.length ? files : undefined, kind })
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
      <div className={compact ? 'up-row' : 'dv-up'} role="group" aria-label="Tải lên">
        {CARDS.map(({ kind, Icon }) => (
          <button key={kind} type="button" className={clsx(compact ? 'up-row-btn' : 'dv-up-card', dropOn === kind && 'drop')} onClick={() => void pick(kind)}
            aria-label={`Tải lên ${KIND_LABEL[kind].toLowerCase()}`}
            onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropOn(kind) } }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropOn((k) => (k === kind ? null : k)) }}
            onDrop={(e) => { if (e.dataTransfer.types.includes('Files')) void drop(e, kind) }}>
            {compact
              ? <><span className="up-row-ico" aria-hidden><Icon /></span><span className="up-row-t"><b>{KIND_LABEL[kind]}</b></span></>
              : <><Icon className="dv-up-ico" aria-hidden /><span className="dv-up-name">{KIND_LABEL[kind]}</span></>}
          </button>
        ))}
        {/* Thị trường: chỗ để sẵn, chưa phát triển */}
        {compact && (
          <button type="button" className="up-row-btn soon" onClick={() => toast.info('Mục Thị trường đang được chuẩn bị, sẽ có sau.')} aria-label="Thị trường, sắp có">
            <span className="up-row-ico" aria-hidden><TrendingUp /></span><span className="up-row-t"><b>Thị trường</b><small className="up-soon">Sắp có</small></span>
          </button>)}
      </div>
      {incoming && <UploadHub start={incoming.kind} files={incoming.files} onClose={() => setIncoming(null)} />}
    </>
  )
}
