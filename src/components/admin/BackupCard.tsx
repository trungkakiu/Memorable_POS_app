import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Play } from 'lucide-react'
import { post, useGet } from '../../lib/api'
import { bytes, dt } from '../../lib/format'
import { Pill } from '../ui'
import { ErrorBox, Loading, useBusy } from '../shared'

export interface BackupStatus {
  enabled: boolean
  tool_available: boolean
  keep: number
  running: boolean
  stale: boolean
  stale_hours: number
  hours_since_ok: number | null
  last: { status: 'running' | 'ok' | 'error'; trigger: 'auto' | 'manual'; started_at: string; finished_at: string | null; size_bytes: number | null; error_message: string | null } | null
  last_ok: { finished_at: string; size_bytes: number; file_name: string } | null
  files?: { name: string; size_bytes: number; modified_at: string }[]
}

export const agoText = (hours: number | null) => (hours == null ? '' : hours < 1 ? 'dưới 1 giờ trước' : hours < 48 ? `${hours} giờ trước` : `${Math.floor(hours / 24)} ngày trước`)

/** Thẻ sao lưu dữ liệu: lần gần nhất, kích thước, trạng thái, nút "Sao lưu ngay", danh sách bản có và hướng dẫn khôi phục ngắn. */
export default function BackupCard() {
  const { data, error, reload } = useGet<BackupStatus>('/admin/safety/backup')
  const { busy, run } = useBusy()
  // Đang sao lưu thì hỏi lại mỗi 3 giây cho tới khi xong
  useEffect(() => {
    if (!data?.running) return
    const t = setInterval(() => void reload(), 3000)
    return () => clearInterval(t)
  }, [data?.running, reload])
  async function backupNow() {
    const r = await run(() => post('/admin/safety/backup/run'), 'Đã bắt đầu sao lưu, vài phút nữa sẽ xong')
    if (r) setTimeout(() => void reload(), 800)
  }
  if (error) return <ErrorBox error={error} onRetry={reload} />
  if (!data) return <div className="card"><Loading /></div>
  const failed = data.last?.status === 'error'
  const pill = data.running ? <Pill tone="warn">Đang sao lưu…</Pill> : data.stale ? <Pill tone="bad">Quá {data.stale_hours} giờ chưa có bản mới</Pill> : failed ? <Pill tone="bad">Lần gần nhất bị lỗi</Pill> : data.last_ok ? (data.enabled ? <Pill tone="ok">Ổn</Pill> : <Pill tone="gray">Chưa bật tự động</Pill>) : <Pill tone="gray">Chưa có bản nào</Pill>
  // Một dòng thông báo duy nhất cho mọi trường hợp chưa sẵn sàng (cảnh báo quá hạn đứng riêng vì nghiêm trọng hơn)
  const notice = !data.enabled && !data.tool_available ? <>Chưa bật sao lưu tự động và máy chủ chưa có công cụ sao lưu (mysqldump). Bật tại <Link to="/admin-settings">Cài đặt, mục Bảo mật</Link>.</>
    : !data.enabled ? <>Chưa bật sao lưu tự động. Bật tại <Link to="/admin-settings">Cài đặt, mục Bảo mật</Link>.</>
    : !data.tool_available ? <>Máy chủ chưa có công cụ sao lưu (mysqldump), nhờ người cài đặt máy chủ thêm.</> : null
  return (
    <section className="adm-sec" aria-label="Sao lưu dữ liệu">
      <h2>Sao lưu dữ liệu<span className="adm-h-end">{pill}</span></h2>
      {data.stale && <div role="alert" className="adm-note bad"><AlertTriangle size={14} aria-hidden />Đã {data.hours_since_ok == null ? 'từ lâu' : `hơn ${data.hours_since_ok} giờ`} chưa có bản sao lưu nào thành công. Hãy kiểm tra ngay, nếu máy chủ hỏng sẽ không khôi phục được dữ liệu.</div>}
      {notice && <div className="adm-note"><AlertTriangle size={14} aria-hidden /><span>{notice}</span></div>}
      <div className="adm-stats bk-stats">
        <div className="adm-stat"><span className="adm-stat-l">Lần thành công gần nhất</span><b>{data.last_ok ? dt(data.last_ok.finished_at) : 'Chưa có'}</b>{data.last_ok && <span className="adm-stat-s">{agoText(data.hours_since_ok)}</span>}</div>
        <div className="adm-stat"><span className="adm-stat-l">Dung lượng</span><b>{data.last_ok ? bytes(data.last_ok.size_bytes) : '—'}</b></div>
        <div className="adm-stat"><span className="adm-stat-l">Lần gần nhất</span><b>{data.last ? (data.last.status === 'ok' ? 'Thành công' : data.last.status === 'running' ? 'Đang chạy' : 'Bị lỗi') : '—'}</b>{data.last && <span className="adm-stat-s">{dt(data.last.started_at)} · {data.last.trigger === 'manual' ? 'bấm tay' : 'tự động'}</span>}</div>
        <button className="btn bk-go" disabled={busy || data.running || !data.tool_available} onClick={backupNow}><Play size={14} aria-hidden />Sao lưu ngay</button>
      </div>
      {failed && data.last?.error_message && <div className="adm-cap bad break-words">Lý do lỗi: {data.last.error_message}</div>}
      {data.enabled && <div className="adm-cap">Tự động lúc 02:30 mỗi đêm, giữ {data.keep} bản mới nhất.</div>}
      {!!data.files?.length && <details className="adm-det"><summary>Các bản đang giữ ({data.files.length})</summary>
        <ul className="m-0 mt-1 p-0 list-none divide-y divide-line">{data.files.map((f) => <li key={f.name} className="py-2 flex justify-between gap-3 flex-wrap"><span className="break-all">{dt(f.modified_at)}</span><span className="text-muted">{bytes(f.size_bytes)}</span></li>)}</ul></details>}
      <details className="adm-det"><summary>Cách khôi phục (do người quản lý máy chủ làm)</summary>
        <ol className="m-0 pl-5 flex flex-col gap-1 text-muted">
          <li>Dừng ứng dụng để không ai ghi thêm dữ liệu.</li>
          <li>Chọn bản sao lưu muốn dùng trong thư mục sao lưu của máy chủ.</li>
          <li>Giải nén và nạp lại vào cơ sở dữ liệu bằng công cụ của MySQL.</li>
          <li>Bật lại ứng dụng và kiểm tra vài tài liệu quen thuộc.</li>
        </ol>
        <p className="m-0 mt-2 text-xs text-muted">Không có nút khôi phục tự động vì sẽ ghi đè toàn bộ dữ liệu.</p></details>
    </section>)
}
