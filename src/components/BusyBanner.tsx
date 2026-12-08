import { Loader2, RefreshCw } from 'lucide-react'
import { useApiBusy } from '../lib/api'

/** Dải báo "Hệ thống đang bận" khi máy chủ giới hạn lượt gọi (429): đang tự thử lại, hết lượt thì có nút Thử lại. */
export function BusyBanner() {
  const phase = useApiBusy((s) => s.phase)
  const retryNow = useApiBusy((s) => s.retryNow)
  if (phase === 'idle') return null
  const failed = phase === 'failed'
  return (
    <div className="busy-banner fixed top-0 inset-x-0 z-[60] flex items-center justify-center gap-3 px-4 py-2 text-[14px] bg-amber-50 text-amber-900 border-b border-amber-300 shadow" role="status" aria-live="polite">
      {!failed && <Loader2 size={16} className="animate-spin shrink-0" />}
      <span><b>Hệ thống đang bận{failed ? '.' : ', đang thử lại…'}</b>{failed && ' Bạn chờ vài giây rồi bấm Thử lại nhé.'}</span>
      {failed && <button type="button" className="btn outline sm shrink-0 min-h-[36px]" onClick={retryNow}><RefreshCw size={14} />Thử lại</button>}
    </div>)
}
