// Đoạn chat kiểu Claude: "Đoạn chat mới" + "Lịch sử đoạn chat". Dùng chung cho mọi khung chat (trang chủ, thanh trợ lý, cửa sổ nổi, trang /ai, khối Sản xuất).
// Đoạn cũ nằm trên máy chủ (GET /ai/conversations); mở lại thì tải tin nhắn về và nối tiếp đoạn đó.
import { ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { History, Loader2, MessageSquarePlus, Search, Trash2, X } from 'lucide-react'
import { ApiError, del, get } from '../../lib/api'
import { confirmDialog, toast } from '../../store/ui'
import { useChat } from '../../store/chat'

interface ConvRow { id: number; title: string | null; summary: string | null; created_at: string; updated_at: string; messages: number }
const OPEN_EVENT = 'chat:open-history'

const pad = (n: number) => String(n).padStart(2, '0')
/** "hôm nay 14:20", "hôm qua", hoặc ngày tháng */
export function relTime(iso: string, now = new Date()): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((day(now) - day(d)) / 86400000)
  if (diff === 0) return `hôm nay ${pad(d.getHours())}:${pad(d.getMinutes())}`
  if (diff === 1) return 'hôm qua'
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** Hỏi xác nhận rồi xóa đoạn chat đang mở (cả trong Lịch sử) và bắt đầu đoạn mới. Dùng cho nút thùng rác ở đầu khung chat. */
export async function discardChat() {
  if (!(await confirmDialog('Xóa đoạn chat này?', 'Đoạn chat sẽ biến mất khỏi Lịch sử và không khôi phục được.', { danger: true, okText: 'Xóa' }))) return
  await useChat.getState().discard()
}

/** Nút "Đoạn chat mới": khung chat trống, đoạn cũ vẫn ở Lịch sử. label=false chỉ hiện biểu tượng. */
export function NewChatButton({ className, label = true, text = 'Đoạn chat mới', size = 17 }: { className?: string; label?: boolean; text?: string; size?: number }) {
  const busy = useChat((s) => s.busy)
  return (
    <button type="button" className={clsx('ct-b', className)} disabled={busy} onClick={() => useChat.getState().newConversation()} title="Đoạn chat mới (đoạn cũ vẫn nằm ở Lịch sử)" aria-label="Đoạn chat mới">
      <MessageSquarePlus size={size} />{label && <span className="ct-lbl">{text}</span>}
    </button>)
}

/** Nút "Lịch sử" mở danh sách đoạn chat. Cũng mở khi nơi khác phát sự kiện (dòng báo "Đoạn cũ ở Lịch sử"). */
export function HistoryButton({ className, label = true, text = 'Lịch sử', size = 17 }: { className?: string; label?: boolean; text?: string; size?: number }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const h = () => { if (ref.current && ref.current.offsetParent !== null) setOpen(true) } // chỉ khung đang hiện mới mở
    window.addEventListener(OPEN_EVENT, h)
    return () => window.removeEventListener(OPEN_EVENT, h)
  }, [])
  return (
    <>
      <button type="button" ref={ref} className={clsx('ct-b', className)} onClick={() => setOpen(true)} title="Lịch sử đoạn chat" aria-label="Lịch sử đoạn chat" aria-haspopup="dialog">
        <History size={size} />{label && <span className="ct-lbl">{text}</span>}
      </button>
      {open && <HistoryPanel onClose={() => setOpen(false)} />}
    </>)
}

/** Dòng báo "Đã bắt đầu đoạn chat mới" kèm nút mở Lịch sử */
export function ThreadNote({ text, icon }: { text: string; icon?: ReactNode }) {
  return (
    <>{icon}<div className="flex-1 leading-snug">{text.split(' · ')[0]}
      <button type="button" className="ct-note-link" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}>Đoạn cũ ở Lịch sử</button></div></>)
}

export function HistoryPanel({ onClose }: { onClose: () => void }) {
  const cur = useChat((s) => (s.agentId || s.exec ? null : s.askConvId))
  const busy = useChat((s) => s.busy)
  const [rows, setRows] = useState<ConvRow[] | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [pending, setPending] = useState<number | null>(null)
  useEffect(() => {
    let on = true
    get<ConvRow[]>('/ai/conversations').then((r) => { if (on) setRows(Array.isArray(r) ? r : []) }).catch((e) => { if (on) setErr(e instanceof ApiError ? e.full : 'Không tải được lịch sử.') })
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', k)
    return () => { on = false; document.removeEventListener('keydown', k) }
  }, [onClose])
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (rows || []).filter((r) => !s || (r.title || r.summary || '').toLowerCase().includes(s))
  }, [rows, q])

  async function open(r: ConvRow) {
    if (r.id === cur) { onClose(); return }
    setPending(r.id)
    const ok = await useChat.getState().openThread(r.id)
    setPending(null)
    if (ok) onClose()
  }
  async function remove(r: ConvRow) {
    if (!(await confirmDialog('Xóa đoạn chat này?', `“${r.title || 'Đoạn chat'}” sẽ bị xóa, không khôi phục được.`, { danger: true, okText: 'Xóa' }))) return
    try {
      await del(`/agents/conversations/${r.id}`, { keep_memory: true })
      setRows((x) => (x || []).filter((y) => y.id !== r.id))
      if (r.id === cur) useChat.getState().newConversation()
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) }
  }

  return createPortal(
    <div className="ct-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <aside className="ct-panel" role="dialog" aria-modal="true" aria-label="Lịch sử đoạn chat">
        <div className="ct-grip" aria-hidden />
        <div className="ct-head"><b>Lịch sử đoạn chat</b><button type="button" className="ct-x" aria-label="Đóng" onClick={onClose}><X size={19} /></button></div>
        {rows && rows.length > 8 && (
          <label className="ct-search"><Search size={16} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm đoạn chat…" aria-label="Tìm đoạn chat" /></label>)}
        <div className="ct-list">
          {!rows && !err && <div className="ct-empty"><Loader2 size={22} className="animate-spin" />Đang tải…</div>}
          {err && <div className="ct-empty">{err}</div>}
          {rows && rows.length === 0 && <div className="ct-empty">Chưa có đoạn chat nào.<small>Hỏi trợ lý một câu là đoạn chat đầu tiên xuất hiện ở đây.</small></div>}
          {rows && rows.length > 0 && shown.length === 0 && <div className="ct-empty">Không có đoạn chat khớp “{q}”.</div>}
          {shown.map((r) => (
            <div key={r.id} className={clsx('ct-row', r.id === cur && 'cur')}>
              <button type="button" className="ct-open" disabled={busy || pending !== null} onClick={() => void open(r)} aria-current={r.id === cur ? 'true' : undefined}>
                <span className="ct-t">{r.title || r.summary || 'Đoạn chat chưa đặt tên'}</span>
                <span className="ct-m">{relTime(r.updated_at || r.created_at)} · {r.messages} tin{r.id === cur ? ' · đang mở' : ''}</span>
                {pending === r.id && <Loader2 size={16} className="animate-spin ct-spin" />}
              </button>
              <button type="button" className="ct-del" aria-label={`Xóa đoạn chat ${r.title || ''}`} title="Xóa đoạn chat" onClick={() => void remove(r)}><Trash2 size={17} /></button>
            </div>))}
        </div>
      </aside>
    </div>, document.body)
}
