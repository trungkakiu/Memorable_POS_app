// Tải nhiều mục về một tệp nén ngay trên trình duyệt, từ danh sách máy chủ trả về.
import { fetchAttachment, forgetAttachment } from '../../lib/api'
import { base64ToBytes } from '../../lib/preview'
import type { Manifest } from './types'

/** Mọi tệp phải nằm trong bộ nhớ trước khi nén, nên giới hạn để máy không bị treo. */
export const MAX_ZIP_BYTES = 500 * 1024 * 1024
const ALREADY_PACKED = /\.(pdf|docx|xlsx|pptx|odt|ods|odp|zip|jpe?g|jfif|png|gif|webp|avif|heic|heif|mp3|m4a|aac|ogg|opus|webm|flac)$/i
const WORKERS = 4

export class ZipCancelled extends Error {}

const cleanSegment = (s: string) => s.replace(/[<>:"|?*\\]/g, '_').replace(/^\.+$/, '_').trim() || '_'

/** Đường dẫn trong tệp nén: `path` chỉ là thư mục tương đối, tệp chọn lẻ thì rỗng. */
function zipPath(f: Manifest['files'][number]) {
  return [...(f.path || '').split('/').map((p) => p.trim()).filter(Boolean), f.filename].map(cleanSegment).join('/')
}
function uniquePath(p: string, used: Set<string>) {
  let out = p
  const dot = p.lastIndexOf('.')
  const head = dot > p.lastIndexOf('/') ? p.slice(0, dot) : p
  const tail = dot > p.lastIndexOf('/') ? p.slice(dot) : ''
  for (let n = 2; used.has(out.toLowerCase()); n++) out = `${head} (${n})${tail}`
  used.add(out.toLowerCase())
  return out
}

export async function buildZip(m: Manifest, onProgress: (pct: number, label: string) => void, cancelled: () => boolean) {
  const JSZip = (await import('jszip')).default
  const zip = new JSZip()
  const failed: string[] = []
  const used = new Set<string>()
  const total = m.total_size || m.files.reduce((a, f) => a + f.filesize, 0) || 1
  let doneBytes = 0
  let doneFiles = 0
  let next = 0
  const worker = async () => {
    while (next < m.files.length) {
      if (cancelled()) throw new ZipCancelled()
      const f = m.files[next++]
      try {
        const r = await fetchAttachment(f.attachment_id)
        forgetAttachment(f.attachment_id) // không giữ bản base64 trong bộ nhớ đệm xem trước
        const path = uniquePath(zipPath(f), used)
        zip.file(path, base64ToBytes(r.base64), { compression: ALREADY_PACKED.test(path) ? 'STORE' : 'DEFLATE' })
      } catch { forgetAttachment(f.attachment_id); failed.push(f.filename) }
      doneBytes += f.filesize; doneFiles++
      onProgress(Math.min(85, Math.round((doneBytes / total) * 85)), `Đang lấy tệp ${doneFiles}/${m.files.length}`)
    }
  }
  await Promise.all(Array.from({ length: Math.min(WORKERS, m.files.length) }, worker))
  if (cancelled()) throw new ZipCancelled()
  if (failed.length === m.files.length) return { blob: null, failed }
  onProgress(85, 'Đang nén')
  const blob = await zip.generateAsync({ type: 'blob', compressionOptions: { level: 3 } }, (meta) => {
    onProgress(85 + Math.round(meta.percent * 0.15), 'Đang nén')
  })
  if (cancelled()) throw new ZipCancelled()
  return { blob, failed }
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
