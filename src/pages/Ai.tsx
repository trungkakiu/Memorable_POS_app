import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, Trash2 } from 'lucide-react'
import { can } from '../lib/permissions'
import { PageHeader } from '../components/ui'
import { AgentBar, Composer, DropOverlay, Messages, useChatDrop } from '../components/chat/Chat'
import { useAuth } from '../store/auth'
import { useChat } from '../store/chat'
import { SearchTabs } from '../components/PageTabs'

export default function Ai() {
  const user = useAuth((s) => s.user)!
  const nav = useNavigate()
  const c = useChat()
  const canAsk = can(user.role, 'ask')
  const drop = useChatDrop()
  useEffect(() => { void c.loadStatus() }, []) // eslint-disable-line
  const st = c.status
  return (
    <div className="chat-page flex flex-col gap-4">
      <SearchTabs />
      <PageHeader title="Hỏi đáp có trích nguồn" subtitle="Trợ lý chỉ trả lời dựa trên các mục bạn được xem; mục “Hạn chế” không bao giờ gửi cho AI. Có thể mở nhanh ở mọi trang bằng bóng chat (Ctrl+J)." actions={<button className="btn outline" onClick={c.clear}><Trash2 size={15} />Xóa hội thoại</button>} />
      {st && !st.ready && <div className="rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-3 flex gap-2 items-center text-sm font-semibold"><AlertTriangle size={18} />AI chưa sẵn sàng — quản trị viên cần cấu hình khóa, bật công tắc, duyệt chính sách dữ liệu và đặt ngân sách (mục Cấu hình máy chủ).</div>}
      {!canAsk && <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm font-semibold">Vai trò của bạn không được dùng chức năng hỏi đáp AI.</div>}
      <div className="chat-panel !static !w-full !h-auto flex-1 min-h-0 !animate-none" style={{ position: 'relative', inset: 'auto' }} {...drop.props}>
        <DropOverlay show={drop.over} />
        <AgentBar />
        <div className="chat-body !p-5"><Messages msgs={c.msgs} busy={c.busy} onPick={(q) => void c.ask(q)} onAsk={(q, m) => void c.ask(q, m)} onOpenItem={(id) => nav(`/items/${id}`)} /></div>
        <Composer drop={drop} disabled={!canAsk} placeholder="Đặt câu hỏi, hoặc kéo thả, dán tệp và ảnh để hỏi về chúng…" />
      </div>
    </div>
  )
}
