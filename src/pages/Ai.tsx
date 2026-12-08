import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, ListChecks, Microscope, MoreHorizontal, Trash2 } from 'lucide-react'
import { can } from '../lib/permissions'
import { AgentBar, Composer, DropOverlay, Messages, useChatDrop, useHasConv } from '../components/chat/Chat'
import { useAuth } from '../store/auth'
import { useChat } from '../store/chat'
import { SearchTabs } from '../components/PageTabs'
import { HistoryButton, NewChatButton, discardChat } from '../components/chat/ChatThreads'
import PageGoal from '../components/admin/PageGoal'

/** Menu ⋯ gom các thao tác phụ của trang hỏi đáp để khung hội thoại được rộng nhất. */
function AiMenu({ researchOn }: { researchOn: boolean }) {
  const c = useChat()
  const nav = useNavigate()
  const hasConv = useHasConv()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k)
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k) }
  }, [open])
  const go = (fn: () => void) => () => { setOpen(false); fn() }
  return (
    <div className="ai-menu ai-menu-row" ref={box}>
      {(hasConv || c.msgs.length > 0) && <NewChatButton className="ai-menu-btn ai-menu-txt" />}
      <HistoryButton className="ai-menu-btn ai-menu-txt" />
      <button type="button" className="ai-menu-btn" aria-haspopup="menu" aria-expanded={open} aria-label="Thêm thao tác" title="Thêm thao tác" onClick={() => setOpen(!open)}><MoreHorizontal size={20} /></button>
      {open && (
        <div className="ai-menu-list" role="menu">
          {(hasConv || c.msgs.length > 0) && <button role="menuitem" onClick={go(() => void discardChat())}><Trash2 size={16} />Xóa đoạn chat này</button>}
          {researchOn && <button role="menuitem" onClick={go(() => nav('/nghien-cuu'))}><Microscope size={16} />Nghiên cứu sâu<small>Câu hỏi lớn, nhiều bước, có báo cáo</small></button>}
          {researchOn && <button role="menuitem" onClick={go(() => nav('/nghien-cuu'))}><ListChecks size={16} />Báo cáo của tôi</button>}
        </div>)}
    </div>)
}

export default function Ai() {
  const user = useAuth((s) => s.user)!
  const nav = useNavigate()
  const c = useChat()
  const canAsk = can(user.role, 'ask')
  const drop = useChatDrop()
  useEffect(() => { void c.loadStatus() }, []) // eslint-disable-line
  // Giám đốc: mặc định hỏi Trợ lý điều hành (đọc được số liệu công ty); đã chọn tắt thì giữ lựa chọn trong phiên
  const command = can(user.role, 'command')
  useEffect(() => { if (command && c.exec === null) c.setExec(true) }, [command]) // eslint-disable-line
  const st = c.status
  const chatting = c.msgs.length > 0
  const researchOn = canAsk && !st?.features_off?.includes('deep_research')
  return (
    <div className="chat-page flex flex-col gap-2">
      <h1 className="sr-only">Hỏi đáp AI</h1>
      {!chatting && (user.role === 'admin' || user.role === 'ceo') && <PageGoal id="hoi-dap" />}
      <div className={chatting ? 'ai-bar has-chat' : 'ai-bar'}><SearchTabs /><AiMenu researchOn={researchOn} /></div>
      {chatting && <div className="ai-bar-chat only-m"><button type="button" className="ai-back" aria-label="Quay lại" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))}><ArrowLeft size={20} /></button><span className="ai-ttl">Trợ lý</span><AiMenu researchOn={researchOn} /></div>}
      {st && !st.ready && <div className="rounded-lg bg-amber-50 border border-amber-200 text-amber-900 p-3 flex gap-2 items-center text-sm font-semibold"><AlertTriangle size={18} />AI chưa sẵn sàng — quản trị viên cần cấu hình khóa, bật công tắc, duyệt chính sách dữ liệu và đặt ngân sách (mục Cấu hình máy chủ).</div>}
      {!canAsk && <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm font-semibold">Vai trò của bạn không được dùng chức năng hỏi đáp AI.</div>}
      <div className="chat-panel !static !w-full !h-auto flex-1 min-h-0 !animate-none" style={{ position: 'relative', inset: 'auto' }} {...drop.props}>
        <DropOverlay show={drop.over} />
        <AgentBar />
        <div className="chat-body"><Messages msgs={c.msgs} busy={c.busy} onPick={(q) => void c.ask(q)} onAsk={(q, m) => void c.ask(q, m)} onOpenItem={(id) => nav(`/items/${id}`)} /></div>
        <Composer drop={drop} disabled={!canAsk} placeholder="Nhập câu hỏi…" />
      </div>
    </div>
  )
}
