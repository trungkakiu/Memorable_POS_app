import { BadgeCheck } from 'lucide-react'
import { useAuth } from '../store/auth'

const STATUS: Record<string, string> = { active: 'Đang làm việc', leave: 'Đang nghỉ phép', terminated: 'Đã nghỉ việc' }

/** Hồ sơ nhân sự đồng bộ từ HRBP. Chỉ hiển thị cho tài khoản đăng nhập qua HRBP; ứng dụng không sửa được các trường này. */
export default function HrProfileCard({ className = '' }: { className?: string }) {
  const user = useAuth((s) => s.user)
  const p = user?.profile
  if (!user || user.auth_source !== 'hrbp' || !p) return null
  const rows: [string, string | null | undefined][] = [
    ['Mã nhân sự', p.employee_code], ['Phòng ban', p.department], ['Chức danh', p.position],
    ['Đơn vị', p.unit], ['Cấp bậc', p.level], ['Quản lý trực tiếp', p.manager_name],
    ['Tình trạng', p.hr_status ? STATUS[p.hr_status] ?? p.hr_status : null],
  ]
  return (
    <section className={`card flex flex-col gap-3 ${className}`}>
      <div className="flex items-center gap-2 font-black"><BadgeCheck size={18} className="text-brand-700" />Hồ sơ nhân sự (đồng bộ từ HRBP)</div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 m-0 text-sm">
        {rows.filter(([, v]) => v).map(([k, v]) => (<div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="m-0 font-semibold">{v}</dd></div>))}
      </dl>
      <p className="m-0 text-xs text-muted">Thông tin do phòng Nhân sự quản lý trên HRBP; cần chỉnh sửa vui lòng liên hệ phòng Nhân sự.{p.synced_at ? ` Đồng bộ lần cuối: ${new Date(p.synced_at).toLocaleString('vi-VN')}.` : ''}</p>
    </section>)
}
