// Trang "Đóng góp tài liệu" của giao diện người dùng (mục riêng ở thanh bên): bốn lựa chọn Nghiệp vụ · Tài liệu / Bài viết ·
// Hướng dẫn xử lý lỗi · Mẫu câu hỏi, dùng lại UploadButtons (cùng cửa sổ UploadHub như trước đây ở trang chủ).
import { Navigate } from 'react-router-dom'
import UploadButtons from '../components/drive/UploadButtons'
import { SubmissionList, useSubmissions } from '../components/Submissions'
import MyPendingFiles from '../components/drive/MyPendingFiles'
import { can } from '../lib/permissions'
import { useAuth } from '../store/auth'

export default function ReaderUploadPage() {
  const role = useAuth((s) => s.user?.role)
  const subs = useSubmissions()
  if (!can(role, 'upload')) return <Navigate to="/" replace />
  const items = (subs.data?.items ?? []).slice(0, 6)
  return (
    <div className="up-page">
      <h1 className="rd-h2 !text-[1.8em] !mb-0">Đóng góp tài liệu</h1>
      <UploadButtons big />
      <MyPendingFiles />
      <section>
        <h2 className="rd-home-h">Bài bạn đã đăng gần đây</h2>
        {!subs.data ? <p className="text-muted m-0">Đang tải…</p>
          : items.length === 0 ? <p className="text-muted m-0">Chưa có bài nào.</p>
          : <SubmissionList items={items} reader />}
      </section>
    </div>)
}
