import type { ReactNode } from 'react'
import { useAuth } from '../store/auth'
import { isAdmRole } from '../lib/admSkin'

/** Bọc trang quản trị bằng lớp `adm-ui` (quy chuẩn giao diện quản trị) chỉ khi vai là Admin hoặc Giám đốc; vai khác giữ giao diện cũ. */
export default function AdmWrap({ children, modOnly }: { children: ReactNode; /** chỉ bọc cho Kiểm duyệt viên (trang mà Admin/Giám đốc đã có bố cục riêng) */ modOnly?: boolean }) {
  const role = useAuth((s) => s.user?.role)
  return isAdmRole(role) && (!modOnly || role === 'moderator') ? <div className="adm-ui adm-pg">{children}</div> : <>{children}</>
}
