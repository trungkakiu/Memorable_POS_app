import { Link } from 'react-router-dom'
import { Boxes } from 'lucide-react'
import { useGet } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import type { KItemModules } from './modules'

/** Dòng "Đã chia thành n module" ở trang tài liệu. Không hiện gì với tài liệu nháp, Hạn chế, lưu trữ hoặc chưa từng được chia. */
export function ModuleCount({ id }: { id: number }) {
  const role = useAuth((s) => s.user?.role)
  const { data } = useGet<KItemModules>(`/knowledge-modules/items/${id}`)
  if (!data || !data.eligible || !data.run) return null
  const n = data.modules.filter((m) => m.status === 'active').length
  const text = data.run.status === 'failed' ? 'Chưa chia được thành module, sẽ thử lại sau'
    : n ? `Đã chia thành ${n} module kiến thức${data.run.outdated ? ' (tài liệu đã có bản mới, sẽ chia lại)' : ''}` : 'Chưa có module kiến thức nào'
  return (
    <div className="ls-empty-line flex-wrap">
      <Boxes size={16} /><span className="flex-1 min-w-[180px]">{text}</span>
      {n > 0 && can(role, 'modules') && <Link className="btn outline sm" to={`/kho-kien-thuc?item=${id}`}>Xem module</Link>}
    </div>)
}
