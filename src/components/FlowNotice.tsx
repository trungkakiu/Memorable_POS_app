// Thông báo một lần sau đăng nhập: hệ thống thống kê theo chủ đề, lãnh đạo không xem được nội dung câu hỏi.
import { useEffect } from 'react'
import { BarChart3 } from 'lucide-react'
import { useAuth } from '../store/auth'
import { useAiProfile } from '../store/aiProfile'
import { Modal } from './ui'

export default function FlowNotice() {
  const userId = useAuth((s) => s.user?.id)
  const profile = useAiProfile((s) => s.profile)
  const done = useAiProfile((s) => s.noticeDone)
  useEffect(() => { if (userId) void useAiProfile.getState().load() }, [userId])
  if (!userId || !profile || profile.notice_seen_at || done) return null
  return (
    <Modal title="Thống kê hoạt động" size="sm" closable={false} onClose={() => undefined}
      footer={<button type="button" className="btn" autoFocus onClick={() => void useAiProfile.getState().noticeSeen()}>Đã hiểu</button>}>
      <div className="fn-body">
        <span className="fn-ic" aria-hidden><BarChart3 size={22} /></span>
        <p>Hệ thống thống kê hoạt động theo chủ đề để cải thiện tài liệu; lãnh đạo xem được theo người, không xem được nội dung câu hỏi.</p>
      </div>
    </Modal>)
}
