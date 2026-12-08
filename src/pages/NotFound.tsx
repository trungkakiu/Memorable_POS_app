// Đường dẫn không có trang: nói rõ thay vì tự chuyển đi trong im lặng.
import { Link, Navigate } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { useAuth } from '../store/auth'

export default function NotFound() {
  const user = useAuth((s) => s.user)
  if (!user) return <Navigate to="/login" replace />
  return (
    <div className="min-h-full grid place-items-center p-6" role="alert">
      <div className="card flex flex-col items-center gap-3 text-center max-w-[420px] p-8">
        <Compass size={40} strokeWidth={1.4} className="text-brand-fg-strong" />
        <h1 className="m-0 text-xl font-extrabold">Không tìm thấy trang</h1>
        <p className="m-0 text-muted">Đường dẫn này không có, hoặc đã được dời đi.</p>
        <Link to="/" className="btn">Về trang chủ</Link>
      </div>
    </div>)
}
