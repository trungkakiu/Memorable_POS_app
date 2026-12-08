// Nút "…" của trang Giám đốc: mỗi dòng một nút chính, việc phụ (Nhờ admin xử lý, Bỏ qua…) vào menu này.
// Dùng nút "…" chuẩn `.btn.ghost.sm.icon` (_adm-admin-pages.scss).
import { MoreHorizontal } from 'lucide-react'
import { MoreMenu, type MoreItem } from '../ui'

export function CeoMore({ items }: { items: MoreItem[] }) {
  return <MoreMenu label="" items={items} triggerClass="btn ghost sm icon" icon={<MoreHorizontal size={18} aria-hidden />} />
}
