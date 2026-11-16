// Một lối vào duy nhất cho mọi việc tải lên: hộp có 3 ô lớn (Quy trình · Nghiệp vụ · Tài liệu) và mục "Loại khác".
// Máy tính: hộp giữa màn. Điện thoại: sheet từ dưới lên. Mỗi ô mở một trình hướng dẫn 2–3 bước.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronDown, FileSpreadsheet, FileText, Newspaper, PenLine, Sparkles, TriangleAlert, Workflow } from 'lucide-react'
import { LocalFile, fromBrowserFile, pickLocalFiles, postFiles } from '../../lib/api'
import { isPathReleased, useReleaseStage } from '../../lib/releaseStage'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { Modal } from '../ui'
import { friendly } from '../drive/common'
import type { DataKind } from '../drive/common'
import type { SopDetail } from '../sop/sopModel'
import BusinessFlow from './BusinessFlow'
import DocumentFlow from './DocumentFlow'
import { stashSopSource, type SpaceRef } from './uploadApi'

export interface HubProps {
  /** Vào thẳng một luồng (ba thẻ ở trang chủ). */
  start?: DataKind
  /** Tệp đã có sẵn (kéo thả hoặc đã chọn): vào luồng Tài liệu/Nghiệp vụ ở bước kiểm tra. */
  files?: LocalFile[]
  subPaths?: string[][]
  space?: SpaceRef
  folderId?: number | null
  onClose: () => void
}

const TILES: { kind: DataKind; label: string; Icon: typeof FileText }[] = [
  { kind: 'process', label: 'Quy trình', Icon: Workflow },
  { kind: 'business', label: 'Nghiệp vụ', Icon: FileSpreadsheet },
  { kind: 'document', label: 'Tài liệu', Icon: FileText },
]

export default function UploadHub({ start, files, subPaths, space, folderId, onClose }: HubProps) {
  const nav = useNavigate()
  const user = useAuth((s) => s.user)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', user?.role, stage, adminPreview)
  const [flow, setFlow] = useState<DataKind | null>(start ?? (files?.length ? 'document' : null))
  const [first, setFirst] = useState<LocalFile[] | undefined>(files)
  const [busy, setBusy] = useState(false)

  // Bấm ô Tài liệu / Nghiệp vụ: mở luôn hộp chọn tệp; không chọn gì thì vào bước chọn tệp
  async function open(kind: DataKind) {
    if (kind === 'process') return setFlow('process')
    try {
      const f = await pickLocalFiles()
      setFirst(f.length ? f : undefined)
    } catch (e) { toast.error(friendly(e, 'Không mở được hộp chọn tệp.')) }
    setFlow(kind)
  }
  async function processFromFile() {
    try {
      const picked = await pickLocalFiles()
      if (!picked[0]) return
      setBusy(true)
      const r = await postFiles<{ title: string; detail: SopDetail; filled: string[] }>('/items/sop/parse-file', [picked[0]], {}, 1)
      stashSopSource(picked[0])
      onClose()
      nav('/items/new?type=sop', { state: { sopImport: { title: r.title, detail: r.detail, filled: r.filled } } })
    } catch (e) { toast.error(friendly(e, 'Chưa đọc được tệp này. Hãy thử "Soạn mới".')) } finally { setBusy(false) }
  }
  const go = (type: string) => { onClose(); nav(`/items/new?type=${type}`) }

  if (flow === 'document') return <DocumentFlow files={first} subPaths={subPaths} space={space} folderId={folderId} onClose={onClose} />
  if (flow === 'business') return <BusinessFlow file={first?.[0]} space={space} folderId={folderId} onClose={onClose} />

  if (flow === 'process') {
    return (
      <Modal title="Tải quy trình" size="md" className="wiz" onClose={onClose} footer={<button className="btn outline" onClick={() => (start ? onClose() : setFlow(null))}>{start ? 'Hủy' : 'Quay lại'}</button>}>
        <div className="wiz-tiles two">
          <button type="button" className="wiz-tile" disabled={busy} onClick={() => void processFromFile()}><FileText aria-hidden />Từ tệp</button>
          <button type="button" className="wiz-tile" onClick={() => go('sop')}><PenLine aria-hidden />Soạn mới</button>
        </div>
      </Modal>)
  }

  return (
    <Modal title="Tải lên" size="md" className="wiz" onClose={onClose}
      footer={<button className="btn outline" onClick={onClose}>Đóng</button>}>
      <div className="wiz-tiles" role="group" aria-label="Loại tải lên">
        {TILES.map(({ kind, label, Icon }) => <button key={kind} type="button" className="wiz-tile" onClick={() => void open(kind)}><Icon aria-hidden />{label}</button>)}
      </div>
      <details className="wiz-more">
        <summary>Loại khác <ChevronDown size={14} aria-hidden /></summary>
        <div className="wiz-tiles two">
          <button type="button" className="wiz-tile" onClick={() => go('article')}><Newspaper aria-hidden />Bài viết</button>
          <button type="button" className="wiz-tile" onClick={() => go('runbook')}><TriangleAlert aria-hidden />Xử lý sự cố</button>
          {aiAllowed && <button type="button" className="wiz-tile" onClick={() => go('prompt')}><Sparkles aria-hidden />Câu lệnh AI</button>}
        </div>
      </details>
    </Modal>)
}

void fromBrowserFile
