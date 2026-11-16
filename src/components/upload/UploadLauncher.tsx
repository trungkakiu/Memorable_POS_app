// Nút "Tải lên" duy nhất: bấm mở hộp có 3 ô (Quy trình · Nghiệp vụ · Tài liệu).
import { useState } from 'react'
import { Upload } from 'lucide-react'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import UploadHub from './UploadHub'
import type { DataKind } from '../drive/common'

/** `start`: đang ở một kho cụ thể thì chọn sẵn loại đúng kho đó, bỏ qua bước chọn 3 ô. */
export default function UploadLauncher({ className = 'btn', start }: { className?: string; start?: DataKind }) {
  const role = useAuth((s) => s.user?.role)
  const [open, setOpen] = useState(false)
  if (!can(role, 'upload')) return null
  return <><button type="button" className={className} onClick={() => setOpen(true)}><Upload size={16} />Tải lên</button>{open && <UploadHub start={start} onClose={() => setOpen(false)} />}</>
}
