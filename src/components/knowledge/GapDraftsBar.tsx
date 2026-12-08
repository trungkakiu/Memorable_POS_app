import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Sparkles } from 'lucide-react'
import { ApiError, post, useGet } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { toast } from '../../store/ui'

interface GapStatus {
  enabled: boolean
  last_run: { at: string; trigger: 'manual' | 'schedule' | null; proposed: number; skipped: number } | null
  pending: number | null
  next_scheduled: string
  can_run_at: string | null
}
interface GapRun { proposed: number; skipped: number; reasons: Record<string, number> }

const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/**
 * Tự lấp chỗ trống tri thức (quản trị, kiểm duyệt viên): một dòng trạng thái và một nút "Tìm chỗ thiếu ngay".
 * Đề xuất hiện ở trang Việc AI đề xuất, không làm danh sách riêng ở đây.
 */
export function GapDraftsBar() {
  const role = useAuth((s) => s.user?.role)
  const allowed = can(role, 'moderate')
  const { data, error, reload } = useGet<GapStatus>(allowed ? '/knowledge/gap-drafts/status' : null)
  const [busy, setBusy] = useState(false)
  if (!allowed || error || !data) return null

  const run = async () => {
    setBusy(true)
    try {
      const r = await post<GapRun>('/knowledge/gap-drafts/run')
      if (r.proposed) toast.ok(`Đã soạn ${r.proposed} tài liệu nháp, đang chờ duyệt`)
      else if (r.reasons.ai_off) toast.warn('AI chưa sẵn sàng hoặc đang tắt, chưa soạn được tài liệu nào')
      else toast.info('Chưa thấy chỗ thiếu mới cần soạn tài liệu')
      reload()
    } catch (e) {
      toast.error(e instanceof ApiError && e.status === 429 ? e.message : e)
    } finally { setBusy(false) }
  }

  const last = data.last_run
  const waitUntil = data.can_run_at && new Date(data.can_run_at).getTime() > Date.now() ? new Date(data.can_run_at) : null
  const hhmm = waitUntil ? waitUntil.toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' }) : ''
  // Nút bị khóa thì nói rõ lý do bằng chữ nhìn thấy được (không chỉ trong title)
  const lockedWhy = busy ? '' : !data.enabled ? 'Bật lại trong Cài đặt để chạy' : waitUntil ? `Chạy lại được lúc ${hhmm}` : ''
  return (
    <div className="card !p-3 flex items-center gap-3 flex-wrap">
      <Sparkles size={18} className="text-brand-fg shrink-0" aria-hidden />
      <div className="flex-1 min-w-[220px] text-sm leading-snug">
        <div className="font-semibold">Tự lấp chỗ trống trong kho</div>
        <div className="text-muted">
          {!data.enabled ? 'Đang tắt trong Cài đặt. '
            : last ? `Lần chạy gần nhất ${when(last.at)}${last.trigger === 'schedule' ? ' (tự động)' : ''}, soạn ${last.proposed} tài liệu. `
              : `Chưa chạy lần nào. Tự chạy ${when(data.next_scheduled)}. `}
          {data.pending === null ? null : data.pending > 0
            ? <Link to="/ai-de-xuat" className="font-semibold text-brand-fg-strong underline-offset-2 hover:underline max-sm:inline-flex max-sm:min-h-11 max-sm:items-center">{data.pending} đề xuất đang chờ duyệt</Link>
            : 'Không có đề xuất nào đang chờ duyệt.'}
        </div>
      </div>
      <div className="flex flex-col items-end gap-1 max-sm:w-full max-sm:items-stretch">
        <button className="btn max-sm:w-full max-sm:min-h-11" disabled={busy || !data.enabled || Boolean(waitUntil)} onClick={run}
          aria-describedby={lockedWhy ? 'gap-locked-why' : undefined}
          title={lockedWhy || 'AI tìm câu hỏi đã có người trả lời và từ tìm không ra, rồi soạn tài liệu nháp để bạn duyệt'}>
          {busy ? <Loader2 size={15} className="animate-spin" /> : null}{busy ? 'Đang tìm…' : 'Tìm chỗ thiếu ngay'}
        </button>
        {lockedWhy && <div id="gap-locked-why" className="text-xs text-muted max-sm:text-center">{lockedWhy}</div>}
      </div>
    </div>)
}
