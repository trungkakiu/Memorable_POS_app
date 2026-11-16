import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Lock } from 'lucide-react'
import { useAuth } from '../store/auth'
import { isPathReleased, minStageForPath, useReleaseStage } from '../lib/releaseStage'

/** Màn thay cho trang chưa mở ở cấp độ hiện tại: nói rõ lý do thay vì im lặng đưa về trang chủ. */
export function StageLocked({ need, now, admin }: { need: number; now: number; admin?: boolean }) {
  const nav = useNavigate()
  return (
    <div className="flex flex-col items-center text-center gap-4 py-16 px-4 max-w-[460px] mx-auto" role="status">
      <span className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-100 text-slate-500"><Lock size={30} /></span>
      <h1 className="m-0 text-[1.5em] font-black">Tính năng này chưa mở cho công ty</h1>
      <p className="m-0 text-[1.05em] leading-relaxed text-slate-600">{admin ? `Hệ thống đang ở Cấp độ ${now}; tính năng này mở từ Cấp độ ${need}. Bạn có thể đổi cấp độ ở phần quản trị.` : 'Khi công ty mở tính năng này, bạn sẽ dùng được. Hiện bạn có thể dùng các việc khác ở trang chủ.'}</p>
      <button type="button" className="inline-flex items-center justify-center min-h-[48px] px-6 rounded-lg border-0 bg-indigo-600 text-white font-bold text-[1.02em] cursor-pointer" onClick={() => nav('/', { replace: true })}>Về trang chủ</button>
    </div>)
}

/** Thay cho <Outlet /> trong mọi khung giao diện: đường dẫn chưa được mở theo cấp độ thì chặn thật (kể cả khi gõ tay). */
export function GatedOutlet() {
  const user = useAuth((s) => s.user)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const { pathname } = useLocation()
  if (user && !isPathReleased(pathname, user.role, stage, adminPreview)) {
    return <StageLocked need={minStageForPath(pathname)} now={user.role === 'admin' && adminPreview ? adminPreview : stage} admin={user.role === 'admin'} />
  }
  return <Outlet />
}
