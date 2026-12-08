// Vùng tải lên rõ ràng: kéo thả + nút to 48px, ghi định dạng hỗ trợ và dung lượng tối đa. Dùng ở mọi luồng tải lên.
import { useState } from 'react'
import { Loader2, UploadCloud } from 'lucide-react'
import clsx from 'clsx'
import { UPLOAD_MB } from '../../lib/api'
import { DriveLinkButton } from './DriveLink'

interface Props {
  onPick: () => void
  onDropFiles: (files: File[]) => void
  /** Ví dụ: "Word, PDF, TXT, MD" */
  formats: string
  title?: string
  button?: string
  busy?: boolean
  compact?: boolean
  /** Có thì hiện thêm cách thứ hai: lấy tệp từ link Google Drive. */
  onDrive?: () => void
}

export default function UploadZone({ onPick, onDropFiles, formats, title = 'Kéo thả tệp vào đây', button = 'Chọn tệp từ máy', busy, compact, onDrive }: Props) {
  const [over, setOver] = useState(false)
  return (
    <div className={clsx('upz', over && 'over', compact && 'compact')}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = Array.from(e.dataTransfer.files); if (f.length) onDropFiles(f) }}>
      <UploadCloud className="upz-ico" aria-hidden />
      <div className="upz-title">{title}</div>
      <div className="upz-or">hoặc</div>
      <button type="button" className="upz-btn" disabled={busy} onClick={onPick}>
        {busy ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <UploadCloud size={20} aria-hidden />}{busy ? 'Đang đọc tệp' : button}
      </button>
      {onDrive && <DriveLinkButton onClick={onDrive} disabled={busy} />}
      <div className="upz-fmt">Hỗ trợ: {formats} · tối đa {UPLOAD_MB} MB</div>
    </div>)
}
