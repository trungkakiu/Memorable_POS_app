import { AlertCircle, Loader2, RefreshCw } from 'lucide-react'
import { useAuth } from '../store/auth'

/** Danh sách lĩnh vực/thẻ chưa tải được (thường do hệ thống đang bận): báo rõ kèm nút thử lại, không hiện danh sách rỗng như thể chưa có gì. */
export function CatalogRetry({ what = 'danh sách lĩnh vực và thẻ', className }: { what?: string; className?: string }) {
  const state = useAuth((s) => s.catalogState)
  const load = useAuth((s) => s.loadCatalog)
  if (state !== 'error') return null
  return (
    <div className={`flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 p-4 ${className || ''}`} role="alert">
      <AlertCircle size={20} className="shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0"><b className="block">Chưa tải được {what}</b><span className="text-sm">Hệ thống đang bận. Bạn bấm Thử lại sau vài giây nhé.</span></div>
      <button type="button" className="btn outline sm shrink-0 min-h-[40px]" onClick={() => void load()}><RefreshCw size={14} />Thử lại</button>
    </div>)
}
export const catalogFailed = () => useAuth.getState().catalogState === 'error'
export function CatalogLoading() { return <Loader2 size={18} className="animate-spin" aria-label="Đang tải" /> }
