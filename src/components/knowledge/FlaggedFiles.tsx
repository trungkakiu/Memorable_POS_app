// Sức khỏe dữ liệu, chỉ quản trị viên: tệp có thông tin nhạy cảm (chỉ người tải lên và quản trị tải được) và tệp hỏng (không còn nội dung).
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Archive, EyeOff, FileWarning, Lock } from 'lucide-react'
import { post, useGet } from '../../lib/api'
import { confirmDialog, toast } from '../../store/ui'
import { ErrorBox, Loading } from '../shared'
import { Pill } from '../ui'

interface Row { id: number; item_id: number; filename: string; filesize: number; item_title: string | null; item_status: string | null; uploader: string | null; hidden: boolean }
interface Res { secret: Row[]; missing: Row[] }

export function FlaggedFiles() {
  const nav = useNavigate()
  const { data, loading, error, reload } = useGet<Res>('/attachments/flagged')
  const [busy, setBusy] = useState<number | null>(null)

  async function hide(r: Row) {
    if (!(await confirmDialog('Ẩn tệp hỏng', `Ẩn “${r.filename}” khỏi tìm kiếm và trang tài liệu? Tệp không bị xóa, bạn hiện lại được.`, { okText: 'Ẩn tệp' }))) return
    setBusy(r.id)
    try { await post(`/attachments/${r.id}/hide`, {}); toast.ok('Đã ẩn tệp'); reload() } catch (e) { toast.error(e) } finally { setBusy(null) }
  }
  async function archive(r: Row) {
    if (!(await confirmDialog('Lưu trữ tài liệu', `Lưu trữ tài liệu “${r.item_title || r.filename}”? Tài liệu rời khỏi danh sách nhưng không bị xóa.`, { okText: 'Lưu trữ' }))) return
    setBusy(r.id)
    try { await post(`/attachments/${r.id}/archive-item`, {}); toast.ok('Đã lưu trữ tài liệu'); reload() } catch (e) { toast.error(e) } finally { setBusy(null) }
  }

  return (
    <section className="flex flex-col gap-4" data-testid="flagged-files">
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && (
        <>
          <div className="panel p-4 flex flex-col gap-3">
            <h2 className="m-0 text-[1.05em] font-extrabold flex items-center gap-2"><Lock size={18} className="text-amber-700" aria-hidden />Tệp có thông tin nhạy cảm<Pill sm tone={data.secret.length ? 'warn' : 'ok'}>{data.secret.length}</Pill></h2>
            <p className="m-0 text-[0.9em] text-muted">Trong tệp có mật khẩu hoặc thông tin đăng nhập. Chỉ người tải lên và quản trị viên tải được bản gốc; người khác thấy thông báo thay cho nút tải. Hãy đổi các mật khẩu này nếu tệp đã có trên bản chính.</p>
            {data.secret.length === 0 ? <div className="ls-empty-line">Không có tệp nào có thông tin nhạy cảm.</div> : (
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {data.secret.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border border-line rounded-lg p-3">
                    <div className="flex-1 min-w-[200px]"><b className="break-words">{r.filename}</b><div className="text-[0.85em] text-muted">{r.item_title ? `Trong tài liệu “${r.item_title}”` : ''}{r.uploader ? ` · Người tải lên: ${r.uploader}` : ''}</div></div>
                    <button type="button" className="btn outline sm" onClick={() => nav(`/items/${r.item_id}`)}>Mở tài liệu</button>
                  </li>))}
              </ul>)}
          </div>
          <div className="panel p-4 flex flex-col gap-3">
            <h2 className="m-0 text-[1.05em] font-extrabold flex items-center gap-2"><FileWarning size={18} className="text-red-700" aria-hidden />Tệp hỏng (không còn nội dung)<Pill sm tone={data.missing.length ? 'bad' : 'ok'}>{data.missing.length}</Pill></h2>
            <p className="m-0 text-[0.9em] text-muted">Tệp có tên trong hệ thống nhưng nội dung đã mất, bấm tải sẽ báo lỗi. Các tệp này đã được ẩn khỏi tìm kiếm và trang tài liệu. Bạn có thể ẩn hẳn tệp hoặc lưu trữ cả tài liệu.</p>
            {data.missing.length === 0 ? <div className="ls-empty-line">Không có tệp hỏng.</div> : (
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {data.missing.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border border-line rounded-lg p-3">
                    <div className="flex-1 min-w-[200px]"><b className="break-words">{r.filename}</b><div className="text-[0.85em] text-muted">{r.item_title ? `Trong tài liệu “${r.item_title}”` : ''}{r.uploader ? ` · Người tải lên: ${r.uploader}` : ''}</div></div>
                    {r.hidden ? <Pill sm tone="gray">Đã ẩn</Pill> : <button type="button" className="btn outline sm" disabled={busy === r.id} onClick={() => void hide(r)}><EyeOff size={14} />Ẩn tệp</button>}
                    {r.item_status !== 'archived' && <button type="button" className="btn outline sm" disabled={busy === r.id} onClick={() => void archive(r)}><Archive size={14} />Lưu trữ tài liệu</button>}
                  </li>))}
              </ul>)}
          </div>
        </>)}
    </section>)
}
