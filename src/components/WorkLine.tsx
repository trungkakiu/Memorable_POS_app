// Một dòng ngắn "Phòng ban · Chức danh · Cấp bậc" của người đang đăng nhập (lấy từ hồ sơ nhân sự HRBP). Không có hồ sơ thì không hiện gì.
import { useAuth } from '../store/auth'

export function workText(p?: { department?: string | null; position?: string | null; level_label?: string | null } | null) {
  if (!p) return ''
  return [p.department, p.position, p.level_label].filter(Boolean).join(' · ')
}

export function WorkLine({ className }: { className?: string }) {
  const text = useAuth((s) => workText(s.user?.profile))
  return text ? <div className={className} data-testid="work-line">{text}</div> : null
}
