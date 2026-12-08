import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { useAuth } from '../store/auth'
import { isAdmRole } from '../lib/admSkin'
import { isIncidentPath, isPathReleased, minStageForPath, useReleaseStage } from '../lib/releaseStage'

const LOCKED_NAMES: [string, string][] = [['/ban-tin', 'Bản tin tuần'], ['/tri-thuc', 'Tri thức công ty'], ['/su-co', 'Sự cố'], ['/incidents', 'Sự cố'], ['/so-lieu', 'Số liệu'], ['/hoi-nguoi-biet', 'Câu hỏi chờ trả lời'], ['/rut-tri-thuc', 'Rút tri thức'], ['/lo-trinh', 'Lộ trình'], ['/web-sources', 'Nguồn Internet'], ['/research', 'Nghiên cứu'], ['/bo-nao-tri-thuc', 'Bộ não tri thức'], ['/kho-kien-thuc', 'Module kiến thức'], ['/trung-tam-agent', 'Trung tâm Agent'], ['/phieu-thang', 'Phiếu tháng'], ['/tro-ly-chuyen-trach', 'Trợ lý chuyên trách'], ['/quy-tac-tu-dong', 'Quy tắc tự động'], ['/ai-de-xuat', 'Việc AI đề xuất']]
const lockedName = (path: string) => isIncidentPath(path) ? '' : LOCKED_NAMES.find(([p]) => path === p || path.startsWith(p + '/'))?.[1] || ''

/** Màn thay cho trang chưa mở ở cấp độ hiện tại: nói rõ lý do thay vì im lặng đưa về trang chủ. */
export function StageLocked({ need, now, admin, adm }: { need: number; now: number; admin?: boolean; /** Admin/Giám đốc: màn theo quy chuẩn giao diện quản trị (màu trà, khối có tiêu đề) */ adm?: boolean }) {
  const nav = useNavigate()
  const loc = useLocation()
  if (adm) {
    const name = lockedName(loc.pathname)
    return (
      <div className="adm-ui adm-ceo adm-locked">
        <section className="ov-card" role="status">
          <div className="adm-locked-c">
            <span className="adm-locked-ic" aria-hidden><Lock size={18} /></span>
            <h1 className="adm-locked-t">{name ? `${name} chưa mở` : 'Tính năng này chưa mở'}</h1>
            <p>{isIncidentPath(loc.pathname) ? 'Tính năng này tạm chưa mở cho công ty.' : admin ? `Mở từ Cấp độ ${need}. Hệ thống đang ở Cấp độ ${now}.` : `Công ty sẽ mở từ Cấp độ ${need}. Hiện đang ở Cấp độ ${now}.`}</p>
            <div className="adm-locked-a">
              {admin && <button type="button" className="btn sm" onClick={() => nav('/admin-settings')}>Đổi cấp độ ở Cài đặt</button>}
              <button type="button" className={admin ? 'btn outline sm' : 'btn sm'} onClick={() => nav('/', { replace: true })}>Về trang chủ</button>
            </div>
          </div>
        </section>
      </div>)
  }
  return (
    <div className="flex flex-col items-center text-center gap-4 py-16 px-4 max-w-[460px] mx-auto" role="status">
      <span className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-100 text-slate-500"><Lock size={30} /></span>
      <h1 className="m-0 text-[1.5em] font-black">Tính năng này chưa mở cho công ty</h1>
      <p className="m-0 text-[1.05em] leading-relaxed text-slate-600">{isIncidentPath(loc.pathname) ? 'Công ty chưa mở tính năng này. Bạn có thể dùng các việc khác ở trang chủ.' : admin ? `Hệ thống đang ở Cấp độ ${now}; tính năng này mở từ Cấp độ ${need}. Bạn có thể đổi cấp độ ở phần quản trị.` : 'Khi công ty mở tính năng này, bạn sẽ dùng được. Hiện bạn có thể dùng các việc khác ở trang chủ.'}</p>
      <button type="button" className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-lg border-0 bg-brand-600 text-white font-bold text-[1.02em] cursor-pointer" onClick={() => nav('/', { replace: true })}>Về trang chủ</button>
    </div>)
}

/** Thay cho <Outlet /> trong mọi khung giao diện: đường dẫn chưa được mở theo cấp độ thì chặn thật (kể cả khi gõ tay). */
export function GatedOutlet() {
  const user = useAuth((s) => s.user)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const { pathname } = useLocation()
  if (user && !isPathReleased(pathname, user.role, stage, adminPreview)) {
    return <StageLocked need={minStageForPath(pathname)} now={user.role === 'admin' && adminPreview ? adminPreview : stage} admin={user.role === 'admin'} adm={isAdmRole(user.role)} />
  }
  return <Outlet />
}
