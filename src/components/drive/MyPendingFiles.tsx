// Tệp người dùng đã tải lên và còn chờ họ xác nhận. Không có tệp hoặc lỗi tải thì không hiện gì.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRight, FileText } from 'lucide-react'
import { get } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { DRIVE_CHANGED, FileState } from './common'
import ConfirmDialog from './ConfirmDialog'

interface MineRow { id: number; title: string; filename: string | null; state: FileState; error: string | null; updated_at: string }

const NOTE: Partial<Record<FileState, { text: string; tone: string }>> = {
  saved: { text: 'Đang chờ đọc', tone: 'run' },
  reading: { text: 'Đang đọc', tone: 'run' },
  confirm: { text: 'Chờ bạn xác nhận', tone: 'warn' },
  unreadable: { text: 'Chưa đọc được', tone: 'warn' },
  error: { text: 'Đọc bị lỗi', tone: 'bad' },
}

export default function MyPendingFiles() {
  const nav = useNavigate()
  const writable = can(useAuth((s) => s.user?.role), 'upload')
  const [files, setFiles] = useState<MineRow[]>([])
  const [opening, setOpening] = useState<number | null>(null)
  const seq = useRef(0)
  const load = useCallback(async () => {
    const id = ++seq.current
    try {
      const r = await get<{ files: MineRow[] }>('/drive/mine')
      if (id === seq.current) setFiles((r.files || []).filter((f) => NOTE[f.state]))
    } catch { if (id === seq.current) setFiles([]) }
  }, [])

  useEffect(() => {
    if (!writable) return
    void load()
    const h = () => { void load() }
    window.addEventListener(DRIVE_CHANGED, h)
    return () => window.removeEventListener(DRIVE_CHANGED, h)
  }, [writable, load])

  // Còn tệp đang xử lý thì tự cập nhật trạng thái
  const busy = files.some((f) => f.state === 'saved' || f.state === 'reading')
  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => { void load() }, 4000)
    return () => clearInterval(t)
  }, [busy, load])

  if (!writable || (!files.length && opening === null)) return null
  return (
    <section className="dv-mine">
      {files.length > 0 && <>
        <h2 className="dv-mine-h">Tệp chờ xác nhận của bạn</h2>
        <div className="dv-mine-list">
          {files.map((f) => {
            const note = NOTE[f.state]!
            return (
              <button key={f.id} type="button" onClick={() => setOpening(f.id)}>
                <FileText className="dv-mine-ico" aria-hidden />
                <span className="dv-mine-t" title={f.filename || f.title}>{f.title || f.filename}</span>
                <span className={`dv-state ${note.tone}`}>{note.text}</span>
                <ChevronRight className="dv-mine-go" aria-hidden />
              </button>)
          })}
        </div>
      </>}
      {opening !== null && <ConfirmDialog id={opening} plain onOpenFull={() => { const id = opening; setOpening(null); nav(`/items/${id}`) }} onClose={() => { setOpening(null); void load() }} />}
    </section>
  )
}
