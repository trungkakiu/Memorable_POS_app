// "Từ link Google Drive": MỘT CÁCH đưa tệp vào, nằm ngang hàng "Chọn tệp từ máy" ở mỗi luồng tải lên
// (Tài liệu, Kiến thức chuyên môn, Bảng tra cứu, Quy trình, Quy tắc, Hướng dẫn xử lý lỗi, Mẫu câu hỏi). Không phải một luồng riêng.
// Hai kiểu:
//  - 'import': luồng tạo mục từ tệp (Tài liệu, Bảng tra cứu). Máy chủ nạp tệp như tải lên (kiểm link, quyền chia sẻ, trùng tệp,
//    cập nhật khi Drive đổi, hàng đợi đọc nền) rồi luồng đi tiếp các bước của nó với các mục vừa nạp.
//  - 'fetch': luồng chỉ đọc tệp để điền sẵn (Quy trình, Quy tắc, Hướng dẫn xử lý lỗi, Mẫu câu hỏi). Lấy nội dung một tệp rồi đưa cho
//    luồng như một tệp chọn từ máy.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Check, CheckCircle2, Copy, ExternalLink, HardDriveDownload, Loader2, RefreshCw } from 'lucide-react'
import { LocalFile, get, post } from '../../lib/api'
import { toast } from '../../store/ui'
import { Modal } from '../ui'
import { DRIVE_CHANGED, friendly } from '../drive/common'
import { newBatchId } from './batchApi'

interface Info { configured: boolean; share_email: string | null }
interface Skipped { name: string; reason: string; code?: string }
export interface DriveImported { item_id: number; title: string; filename: string; space_name?: string }
interface Result { imported: DriveImported[]; updated?: { item_id: number; title: string; version: number }[]; skipped: Skipped[]; share_email: string | null }

// "Đã có sẵn" = không cần làm gì; mọi lý do khác là việc người dùng cần xử lý
const SETTLED = new Set(['exists', 'exists_other', 'older'])
const SETTLED_TEXT: Record<string, string> = { exists: 'Đã nạp, không đổi', exists_other: 'Tệp này đã được người khác nạp vào hệ thống', older: 'Bản trên Drive cũ hơn bản đã nạp' }
// Cách xử lý, chỉ thêm khi lý do chưa tự nói rõ phải làm gì
const ACTION: Record<string, string> = {
  too_large: 'Nén hoặc tách tệp nhỏ hơn rồi nạp lại.',
  unsupported: 'Đổi sang tệp Word, Excel, PowerPoint hoặc PDF rồi nạp lại.',
  wrong_format: 'Chọn tệp đúng định dạng của mục này rồi dán link lại.',
  restricted: 'Không nạp được. Nếu cần, hãy báo quản trị viên.',
}
function heading(n: { fresh: number; upd: number; needs: number; same: number }) {
  const parts = [n.fresh && `${n.fresh} mới`, n.upd && `${n.upd} cập nhật`, n.needs && `${n.needs} cần xử lý`].filter(Boolean)
  if (n.fresh + n.upd > 0) return `Nạp xong: ${parts.join(', ')}`
  if (n.needs > 0) return `Không có tệp mới: ${n.needs} cần xử lý`
  return n.same > 0 ? 'Không có tệp mới' : 'Chưa nạp được tệp nào'
}

/** Giải mã nội dung base64 máy chủ trả về thành tệp như tệp chọn từ máy. */
export function fileFromBase64(name: string, base64: string): LocalFile {
  const bin = atob(base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return { name, size: bytes.length, bytes }
}

/** Nút "Từ link Google Drive" dùng chung, ngang hàng nút chọn tệp (cao 48px). */
export function DriveLinkButton({ onClick, disabled, label = 'Từ link Google Drive' }: { onClick: () => void; disabled?: boolean; label?: string }) {
  return <button type="button" className="btn outline gd-via" disabled={disabled} onClick={onClick}><HardDriveDownload size={20} aria-hidden />{label}</button>
}

interface PanelBase {
  /** Đuôi tệp luồng này nhận, ví dụ "xlsx,csv". Bỏ trống = mọi loại hệ thống hỗ trợ. */
  exts?: string
  /** Chữ nêu định dạng nhận, ví dụ "Excel, CSV" (hiện dưới ô dán link). */
  formats?: string
  /** 'business' = Bảng tra cứu: chỉ nhận Excel/CSV. */
  kind?: 'document' | 'business'
  /** Luồng chỉ dùng một tệp mỗi lần (Bảng tra cứu): nút đi tiếp nói rõ chỉ dùng tệp đầu. */
  single?: boolean
  onBack?: () => void
  backText?: string
}
export interface DriveFields { space_id?: number; folder_id?: number; sensitivity_level?: string }
type PanelProps = PanelBase & (
  | { mode: 'import'; fields?: DriveFields | (() => Promise<DriveFields>); onImported: (items: DriveImported[], batch: string) => void; onNavigate?: () => void; onClose?: () => void }
  | { mode: 'fetch'; onFile: (f: LocalFile) => void }
)

export function DriveLinkPanel(props: PanelProps) {
  const nav = useNavigate()
  const { mode, exts, formats, kind, onBack, backText } = props
  const [info, setInfo] = useState<Info | null>(null)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const [result, setResult] = useState<(Result & { batch: string }) | null>(null)

  useEffect(() => { get<Info>('/drive/google/info').then(setInfo).catch(() => setInfo({ configured: false, share_email: null })) }, [])

  async function copy() {
    if (!info?.share_email) return
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 1800) }
    try { await navigator.clipboard.writeText(info.share_email); return done() } catch { /* thử cách dự phòng bên dưới */ }
    try { // trình duyệt chặn clipboard: chọn chữ trong ô tạm rồi sao chép
      const t = document.createElement('textarea'); t.value = info.share_email; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
      document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove()
      if (ok) return done()
    } catch { /* báo lỗi bên dưới */ }
    toast.error('Không sao chép được, hãy chọn và sao chép email bằng tay.')
  }
  async function run() {
    const link = url.trim()
    if (!link || busy) return
    setBusy(true); setErr(''); setResult(null)
    try {
      if (props.mode === 'fetch') {
        const r = await post<{ file: { name: string; size: number; base64: string } }>('/drive/google/fetch', { url: link, ...(exts ? { exts } : {}), ...(kind ? { data_kind: kind } : {}) })
        props.onFile(fileFromBase64(r.file.name, r.file.base64))
      } else {
        const batch = newBatchId()
        const f = typeof props.fields === 'function' ? await props.fields() : props.fields
        const r = await post<Result>('/drive/google/import', { url: link, batch_id: batch, ...(kind ? { data_kind: kind } : {}), ...(exts ? { exts } : {}), ...(f || {}) })
        setResult({ ...r, batch })
        window.dispatchEvent(new Event(DRIVE_CHANGED))
      }
    } catch (e) { setErr(friendly(e, 'Chưa lấy được tệp. Hãy kiểm tra link rồi thử lại.')) }
    setBusy(false)
  }

  const off = info !== null && !info.configured
  const goText = mode === 'fetch' ? 'Lấy tệp từ Drive' : 'Nạp tài liệu'
  return (
    <div className="gd-body gd-embed" data-testid="drive-link-panel">
      {info === null && <p className="gd-wait"><Loader2 size={18} className="animate-spin" aria-hidden />Đang kiểm tra…</p>}
      {off && <p className="gd-off" role="status"><AlertTriangle size={20} aria-hidden />Quản trị viên chưa cài tài khoản Google của hệ thống, nên chưa lấy tệp từ link Drive được.</p>}
      {info?.configured && info.share_email && !result && (
        <div className="gd-share">
          <p>Trước khi dán, hãy chia sẻ tệp{mode === 'import' && ' hoặc thư mục'} cho tài khoản Google của hệ thống (quyền <b>Người xem</b>):</p>
          <div className="gd-mail"><span data-testid="gd-email">{info.share_email}</span>
            <button type="button" className="btn outline gd-copy" onClick={() => void copy()} aria-label="Sao chép email">{copied ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />}{copied ? 'Đã chép' : 'Sao chép'}</button></div>
        </div>)}
      {!result && <>
        <label className="gd-label" htmlFor="gd-url">{mode === 'import' ? 'Dán link tệp hoặc thư mục Google Drive' : 'Dán link tệp Google Drive'}</label>
        <input id="gd-url" className="gd-input" type="url" inputMode="url" autoComplete="off" placeholder="https://drive.google.com/…" value={url} disabled={off || busy}
          onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void run() }} />
        {formats && <p className="gd-fmt">Mục này nhận: {formats}</p>}
        <button type="button" className="btn gd-go" disabled={off || busy || !url.trim()} onClick={() => void run()}>
          {busy ? <><Loader2 size={18} className="animate-spin" aria-hidden />{mode === 'fetch' ? 'Đang lấy tệp…' : 'Đang nạp…'}</> : goText}
        </button>
        {busy && <p className="gd-wait" role="status">Đang lấy tệp từ Google Drive. {mode === 'import' ? 'Thư mục nhiều tệp có thể mất vài phút, xin đừng đóng cửa sổ này.' : 'Xin đợi một chút.'}</p>}
        {err && <p className="gd-err" role="alert"><AlertTriangle size={18} aria-hidden />{err}</p>}
      </>}
      {props.mode === 'import' && result && (() => {
        const fresh = result.imported.length
        const upd = result.updated || []
        const same = result.skipped.filter((x) => SETTLED.has(x.code || ''))
        const needs = result.skipped.filter((x) => !SETTLED.has(x.code || ''))
        const open = (id: number) => { props.onNavigate?.(); props.onClose?.(); nav(`/items/${id}`) }
        return (
          <div className="gd-res" aria-live="polite">
            <h4 data-testid="gd-heading">{heading({ fresh, upd: upd.length, needs: needs.length, same: same.length })}</h4>
            {fresh > 0 && (
              <section className="gd-g gd-new" aria-label="Đã nạp mới"><h5><CheckCircle2 size={18} aria-hidden />Đã nạp mới ({fresh})</h5>
                <ul>{result.imported.map((x) => <li key={x.item_id}><b>{x.title}</b><span>{x.filename}</span></li>)}</ul></section>)}
            {upd.length > 0 && (
              <section className="gd-g gd-upd" aria-label="Đã cập nhật bản mới"><h5><RefreshCw size={18} aria-hidden />Đã cập nhật bản mới ({upd.length})</h5>
                <ul>{upd.map((u) => (
                  <li key={u.item_id}><div><b>{u.title}</b><span>Thêm thành phiên bản {u.version} của tài liệu đã có. Tài liệu đã duyệt sẽ chờ duyệt lại.</span></div>
                    <button type="button" className="btn outline gd-open" onClick={() => open(u.item_id)}><ExternalLink size={16} aria-hidden />Mở tài liệu</button></li>))}</ul></section>)}
            {needs.length > 0 && (
              <section className="gd-g gd-need" aria-label="Cần bạn xử lý"><h5><AlertTriangle size={18} aria-hidden />Cần bạn xử lý ({needs.length})</h5>
                <ul>{needs.map((x, i) => (
                  <li key={i}><b>{x.name}</b><span>{x.reason}</span>{ACTION[x.code || ''] && <span className="gd-act">{ACTION[x.code || '']}</span>}</li>))}</ul></section>)}
            {same.length > 0 && (
              <section className="gd-g gd-same" aria-label="Đã có sẵn, bỏ qua"><h5>Đã có sẵn, bỏ qua ({same.length})</h5>
                <ul>{same.map((x, i) => <li key={i}><b>{x.name}</b><span>{SETTLED_TEXT[x.code || ''] || x.reason}</span></li>)}</ul></section>)}
            {fresh > 0
              ? <button type="button" className="btn gd-go" data-testid="gd-continue" onClick={() => props.onImported(result.imported, result.batch)}>{props.single && fresh > 1 ? 'Tiếp tục với tệp đầu tiên' : `Tiếp tục với ${fresh} tệp`}</button>
              : <button type="button" className="btn gd-go" onClick={() => { setResult(null); setUrl(''); setErr('') }}>Dán link khác</button>}
          </div>)
      })()}
      {onBack && !busy && <button type="button" className="btn outline gd-done" onClick={onBack}>{backText || 'Quay lại chọn tệp'}</button>}
    </div>)
}

/** Cửa sổ nhỏ dùng cho các trang soạn (Quy trình, Hướng dẫn xử lý lỗi, Mẫu câu hỏi) và luồng Quy tắc: lấy một tệp rồi đưa cho trang như tệp chọn từ máy. */
export function DriveLinkModal({ exts, formats, onFile, onClose }: { exts?: string; formats?: string; onFile: (f: LocalFile) => void; onClose: () => void }) {
  return (
    <Modal title="Lấy tệp từ link Google Drive" size="sm" className="gd" onClose={onClose}>
      <DriveLinkPanel mode="fetch" exts={exts} formats={formats} onFile={(f) => { onClose(); onFile(f) }} onBack={onClose} backText="Hủy" />
    </Modal>)
}
