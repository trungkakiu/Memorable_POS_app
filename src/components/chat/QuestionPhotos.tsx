// Ảnh đính kèm câu hỏi "Hỏi người biết": ảnh thu nhỏ trong thẻ câu hỏi, bấm để phóng to. Ảnh tải có kiểm quyền (người hỏi, người được hỏi, kiểm duyệt, quản trị).
import { useEffect, useState } from 'react'
import { ImageOff, Loader2 } from 'lucide-react'
import { fetchBlobPath } from '../../lib/api'
import { Modal } from '../ui'

function usePhoto(qid: number, pid: number) {
  const [src, setSrc] = useState<string | null>(null)
  const [bad, setBad] = useState(false)
  useEffect(() => {
    let on = true
    setSrc(null); setBad(false)
    fetchBlobPath(`/knowledge-questions/${qid}/photos/${pid}`).then((u) => on && setSrc(u)).catch(() => on && setBad(true))
    return () => { on = false }
  }, [qid, pid])
  return { src, bad }
}

function Thumb({ qid, photo, onOpen }: { qid: number; photo: { id: number; filename: string }; onOpen: (u: string) => void }) {
  const { src, bad } = usePhoto(qid, photo.id)
  return (
    <button type="button" className="kq-ph" disabled={!src} onClick={() => src && onOpen(src)} aria-label={`Phóng to ảnh ${photo.filename}`} title={photo.filename}>
      {src ? <img src={src} alt={photo.filename} /> : bad ? <ImageOff size={22} aria-label="Không tải được ảnh" /> : <Loader2 size={20} className="animate-spin" />}
    </button>)
}

export function QuestionPhotos({ qid, photos }: { qid: number; photos?: { id: number; filename: string }[] }) {
  const [big, setBig] = useState<string | null>(null)
  if (!photos?.length) return null
  return (
    <div className="kq-phs" aria-label="Ảnh đính kèm câu hỏi">
      {photos.map((p) => <Thumb key={p.id} qid={qid} photo={p} onOpen={setBig} />)}
      {big && <Modal title="Ảnh đính kèm" size="lg" onClose={() => setBig(null)}><img className="kq-ph-big" src={big} alt="Ảnh đính kèm câu hỏi, phóng to" /></Modal>}
    </div>)
}

/** Ảnh thu nhỏ của các ảnh sắp gửi (trong hộp Hỏi người biết) */
export function LocalPhotoStrip({ files }: { files: { name: string; bytes: Uint8Array | null }[] }) {
  const [urls, setUrls] = useState<string[]>([])
  useEffect(() => {
    const u = files.filter((f) => f.bytes).map((f) => URL.createObjectURL(new Blob([f.bytes as BlobPart])))
    setUrls(u)
    return () => u.forEach((x) => URL.revokeObjectURL(x))
  }, [files])
  return <div className="kq-phs">{urls.map((u, i) => <span key={u} className="kq-ph"><img src={u} alt={files[i]?.name || 'Ảnh'} /></span>)}</div>
}
