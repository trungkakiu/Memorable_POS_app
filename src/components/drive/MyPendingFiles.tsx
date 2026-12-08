// Tệp người dùng đã tải lên và còn chờ họ xác nhận. Không có tệp hoặc lỗi tải thì không hiện gì.
// Có thể tích nhiều tệp, chọn một lĩnh vực chung rồi "Xác nhận & gửi duyệt" một lượt (không gọi AI).
import { usePublishUi } from '../../lib/publish'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, ChevronRight, FileText, Loader2 } from 'lucide-react'
import { ApiError, get, post } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'
import { DRIVE_CHANGED, FileState, friendly } from './common'
import ConfirmDialog from './ConfirmDialog'

interface MineRow { id: number; title: string; filename: string | null; state: FileState; error: string | null; updated_at: string }
interface BatchResult { ok: { id: number; title: string; published?: boolean; submitted?: boolean }[]; failed: { id: number; reason: string }[] }

const NOTE: Partial<Record<FileState, { text: string; tone: string }>> = {
  saved: { text: 'Đang chờ đọc', tone: 'run' },
  reading: { text: 'Đang đọc', tone: 'run' },
  confirm: { text: 'Chờ bạn xác nhận', tone: 'warn' },
  unreadable: { text: 'Chưa đọc được', tone: 'warn' },
  error: { text: 'Đọc bị lỗi', tone: 'bad' },
}
const SHOW_FIRST = 6
const pickable = (f: MineRow) => f.state !== 'reading' // tệp đang được đọc thì chờ xong mới xác nhận được

export default function MyPendingFiles() {
  const pub = usePublishUi()
  const nav = useNavigate()
  const writable = can(useAuth((s) => s.user?.role), 'upload')
  const spaces = useAuth((s) => s.spaces)
  const [files, setFiles] = useState<MineRow[]>([])
  const [opening, setOpening] = useState<number | null>(null)
  const [sel, setSel] = useState<Set<number>>(new Set())
  const [spaceId, setSpaceId] = useState<number | ''>('')
  const [busy, setBusy] = useState(false)
  const [all, setAll] = useState(false) // mặc định chỉ hiện 6 tệp đầu để trang chủ không dài hàng chục dòng
  const [result, setResult] = useState<(BatchResult & { names: Record<number, string> }) | null>(null)
  const seq = useRef(0)
  const load = useCallback(async () => {
    const id = ++seq.current
    try {
      const r = await get<{ files: MineRow[] }>('/drive/mine')
      if (id === seq.current) {
        const rows = (r.files || []).filter((f) => NOTE[f.state])
        setFiles(rows)
        setSel((s) => new Set([...s].filter((x) => rows.some((f) => f.id === x && pickable(f))))) // bỏ tích tệp không còn trong danh sách
      }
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
  const busyReading = files.some((f) => f.state === 'saved' || f.state === 'reading')
  useEffect(() => {
    if (!busyReading) return
    const t = setInterval(() => { void load() }, 4000)
    return () => clearInterval(t)
  }, [busyReading, load])

  const selectable = files.filter(pickable)
  const allOn = selectable.length > 0 && selectable.every((f) => sel.has(f.id))
  const toggle = (id: number) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const toggleAll = () => setSel(allOn ? new Set() : new Set(selectable.map((f) => f.id)))

  async function confirmBatch() {
    if (!sel.size || spaceId === '') return
    setBusy(true)
    try {
      const names = Object.fromEntries(files.map((f) => [f.id, f.title || f.filename || `Tệp ${f.id}`]))
      const r = await post<BatchResult>('/drive/files/confirm-batch', { ids: [...sel].slice(0, 50), space_id: spaceId, submit: true, ...pub.extra })
      setResult({ ...r, names })
      setSel(new Set())
      window.dispatchEvent(new Event(DRIVE_CHANGED))
    } catch (e) { toast.error(e instanceof ApiError ? e.full : friendly(e)) } finally { setBusy(false) }
  }

  if (!writable || (!files.length && opening === null && !result)) return null

  if (result) {
    const sent = result.ok.filter((x) => x.submitted !== false)
    return (
      <section className="dv-mine" aria-live="polite">
        <h2 className="dv-mine-h">Kết quả xác nhận</h2>
        <div className="dv-mine-res">
          <p className="dv-mine-res-ok"><CheckCircle2 size={20} aria-hidden /><span>Đã xác nhận <b>{result.ok.length}</b> tệp{sent.length ? `, ${sent.filter((x) => x.published).length ? 'có tệp đã vào kho' : 'đã gửi duyệt'}` : ''}.</span></p>
          {result.ok.length > 0 && <ul className="dv-mine-res-list">{result.ok.slice(0, 6).map((x) => <li key={x.id}>{x.title}</li>)}{result.ok.length > 6 && <li>và {result.ok.length - 6} tệp khác</li>}</ul>}
          {result.failed.length > 0 && (
            <div className="dv-mine-res-bad">
              <b>{result.failed.length} tệp chưa xác nhận được:</b>
              <ul>{result.failed.map((f) => <li key={f.id}><span className="t">{result.names[f.id] || `Tệp ${f.id}`}</span> — {f.reason}</li>)}</ul>
              <small>Các tệp này vẫn nằm trong danh sách chờ để bạn xử lý lại.</small>
            </div>)}
          <div className="dv-mine-res-act"><button type="button" className="btn" onClick={() => { setResult(null); void load() }}>Xong</button></div>
        </div>
      </section>)
  }

  return (
    <section className="dv-mine">
      {files.length > 0 && <>
        <h2 className="dv-mine-h">Tệp chờ xác nhận của bạn</h2>
        {/* bỏ dòng mô tả nhỏ (21/11/2026) */}
        <div className="dv-mine-bar">
          <label className="dv-mine-all"><input type="checkbox" checked={allOn} disabled={!selectable.length || busy} onChange={toggleAll} /><span>Chọn tất cả</span></label>
          {sel.size > 0 && <>
            <select className="select" aria-label="Lĩnh vực chung cho các tệp đã chọn" value={spaceId} disabled={busy} onChange={(e) => setSpaceId(e.target.value ? Number(e.target.value) : '')}>
              <option value="">Chọn lĩnh vực chung</option>
              {spaces.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {pub.tick}
            <button type="button" className="btn" disabled={busy || spaceId === ''} onClick={() => void confirmBatch()}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : null}{pub.admin ? 'Đăng' : 'Xác nhận'} đã chọn ({sel.size})
            </button>
            {spaceId === '' && <span className="dv-mine-hint" role="status">Chọn lĩnh vực để tiếp tục</span>}
          </>}
        </div>
        <div className="dv-mine-list">
          {(all ? files : files.slice(0, SHOW_FIRST)).map((f) => {
            const note = NOTE[f.state]!
            return (
              <div key={f.id} className="dv-mine-row">
                <label className="dv-mine-ck" aria-label={`Chọn ${f.title || f.filename}`}>
                  <input type="checkbox" checked={sel.has(f.id)} disabled={!pickable(f) || busy} onChange={() => toggle(f.id)} />
                </label>
                <button type="button" onClick={() => setOpening(f.id)}>
                  <FileText className="dv-mine-ico" aria-hidden />
                  <span className="dv-mine-main">
                    <span className="dv-mine-t" title={f.filename || f.title}>{f.title || f.filename}</span>
                    <span className={`dv-state ${note.tone}`}>{note.text}</span>
                  </span>
                  <ChevronRight className="dv-mine-go" aria-hidden />
                </button>
              </div>)
          })}
          {files.length > SHOW_FIRST && <button type="button" className="btn outline sm dv-mine-more" onClick={() => setAll((v) => !v)}>{all ? 'Thu gọn danh sách' : `Xem thêm ${files.length - SHOW_FIRST} tệp`}</button>}
        </div>
      </>}
      {opening !== null && <ConfirmDialog id={opening} plain onOpenFull={() => { const id = opening; setOpening(null); nav(`/items/${id}`) }} onClose={() => { setOpening(null); void load() }} />}
    </section>
  )
}
