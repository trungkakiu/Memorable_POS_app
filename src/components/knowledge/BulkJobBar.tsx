// Thanh tiến độ của việc hàng loạt chạy nền ("Đã xử lý 600/1.240"). Đóng trang, mở lại vẫn thấy (máy chủ lưu tiến độ). Có nút Hủy và Hoàn tác.
// Việc mới bắt đầu thì lib/bulkItems.ts phát sự kiện BULK_JOBS_CHANGED để thanh này tải lại ngay.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { ApiError, get, post } from '../../lib/api'
import { num } from '../../lib/format'
import { toast } from '../../store/ui'
import { BULK_JOBS_CHANGED } from '../../lib/bulkItems'

interface Job { undone?: boolean; id: string; action: string; status: 'queued' | 'running' | 'done' | 'canceled' | 'failed'; total: number; processed: number; affected: number; skipped_count: number; cancel_requested: boolean; undo_token: string | null; error: string | null }

const DOING: Record<string, string> = {
  ai_off: 'Đang tắt khỏi trợ lý', ai_on: 'Đang bật lại cho trợ lý', archive: 'Đang lưu trữ', restore: 'Đang khôi phục', set_space: 'Đang đổi lĩnh vực', add_tags: 'Đang gắn thẻ',
  remove_tags: 'Đang gỡ thẻ', set_sensitivity: 'Đang đổi mức nhạy cảm', set_review_due: 'Đang đặt hạn kiểm tra lại', resubmit_review: 'Đang gửi duyệt lại', undo: 'Đang hoàn tác',
}

const DONE: Record<string, string> = {
  ai_off: 'tắt khỏi trợ lý', ai_on: 'bật lại cho trợ lý', archive: 'lưu trữ', restore: 'khôi phục', set_space: 'đổi lĩnh vực', add_tags: 'gắn thẻ',
  remove_tags: 'gỡ thẻ', set_sensitivity: 'đổi mức nhạy cảm', set_review_due: 'đặt hạn kiểm tra lại', resubmit_review: 'gửi duyệt lại', undo: 'hoàn tác',
}

export default function BulkJobBar({ onChanged }: { onChanged?: () => void }) {
  const [jobs, setJobs] = useState<Job[]>([])
  const hidden = useRef(new Set<string>())
  const seenRunning = useRef(new Set<string>())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const load = useCallback(async () => {
    try {
      const r = await get<{ jobs: Job[] }>('/items/bulk/jobs')
      for (const j of r.jobs) {
        if (['queued', 'running'].includes(j.status)) seenRunning.current.add(j.id)
        else if (seenRunning.current.delete(j.id)) onChanged?.() // vừa chạy xong trong lúc đang mở trang: tải lại danh sách
      }
      setJobs(r.jobs.filter((j) => !hidden.current.has(j.id) && !j.undone && !(j.action === 'undo' && !['queued', 'running'].includes(j.status)) && (['queued', 'running'].includes(j.status) || seenRunning.current.has(j.id) || j.status !== 'done' || j.affected > 0)))
      // Đang chạy: hỏi lại mỗi 1,2 giây; không có việc nào: thỉnh thoảng hỏi để thấy việc bắt đầu từ nơi khác (tab khác, máy khác)
      timer.current = setTimeout(() => void load(), r.jobs.some((j) => ['queued', 'running'].includes(j.status)) ? 1200 : 6000)
    } catch { /* thanh tiến độ không được làm hỏng trang */ }
  }, [onChanged])

  useEffect(() => {
    void load()
    const h = () => { if (timer.current) clearTimeout(timer.current); void load() }
    window.addEventListener(BULK_JOBS_CHANGED, h)
    return () => { window.removeEventListener(BULK_JOBS_CHANGED, h); if (timer.current) clearTimeout(timer.current) }
  }, [load])

  const cancel = async (j: Job) => {
    try { await post(`/items/bulk/jobs/${j.id}/cancel`); toast.info('Đã báo dừng. Việc sẽ dừng sau lô đang làm, phần đã làm giữ nguyên.'); void load() } catch (e) { toast.error(e instanceof ApiError ? e.message : e) }
  }
  const undo = async (j: Job) => {
    try {
      await post('/items/bulk/undo', { undo_token: j.undo_token })
      hidden.current.add(j.id); setJobs((l) => l.filter((x) => x.id !== j.id))
      window.dispatchEvent(new Event(BULK_JOBS_CHANGED)); onChanged?.()
    } catch (e) { toast.error(e instanceof ApiError ? e.message : e) }
  }
  const close = (j: Job) => { hidden.current.add(j.id); setJobs((l) => l.filter((x) => x.id !== j.id)) }

  if (!jobs.length) return null
  return (
    <div className="bj-wrap" role="status" aria-live="polite">
      {jobs.map((j) => {
        const live = j.status === 'queued' || j.status === 'running'
        const pct = j.total ? Math.min(100, Math.round((j.processed / j.total) * 100)) : 0
        return (
          <div key={j.id} className="bj">
            <div className="bj-top">
              <b>{live ? <><Loader2 size={15} className="bj-spin" aria-hidden />{DOING[j.action] || 'Đang làm'}</> : j.status === 'done' ? `Đã xong: ${DONE[j.action] || 'việc hàng loạt'}` : j.status === 'canceled' ? `Đã dừng: ${DONE[j.action] || 'việc hàng loạt'}` : 'Có lỗi'}</b>
              <span>{live ? `Đã xử lý ${num(j.processed)}/${num(j.total)}` : `${num(j.affected)} tài liệu${j.skipped_count ? `, bỏ qua ${num(j.skipped_count)}` : ''}`}{j.error ? `: ${j.error}` : ''}</span>
              {live ? <button type="button" className="btn outline sm" disabled={j.cancel_requested} onClick={() => void cancel(j)}>{j.cancel_requested ? 'Đang dừng…' : 'Hủy'}</button>
                : <span className="bj-end">{j.undo_token && j.affected > 0 && <button type="button" className="btn outline sm" onClick={() => void undo(j)}>Hoàn tác</button>}<button type="button" className="bj-x" aria-label="Đóng" onClick={() => close(j)}><X size={16} aria-hidden /></button></span>}
            </div>
            {live && <div className="bj-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>}
            {live && <small>Việc chạy nền, anh/chị có thể đóng trang và quay lại sau.</small>}
          </div>)
      })}
    </div>)
}
