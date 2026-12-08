// Hàng nút hành động dưới câu trả lời: tối đa 3 nút gọn, nút phụ vào ⋯. Máy chủ gắn `ans.ctas` (tất định, theo quyền từng người); riêng "Lưu vào kho chung" do giao diện tự tính từ tệp đã gửi vào chat.
import { useMemo, useState } from 'react'
import { Check, FilePlus2, Loader2, MoreHorizontal } from 'lucide-react'
import { ApiError, post, type LocalFile } from '../../lib/api'
import { can } from '../../lib/permissions'
import { useAuth } from '../../store/auth'
import { useChat, type Msg } from '../../store/chat'
import { toast } from '../../store/ui'
import { DirectiveDialog } from '../ceo/DirectiveDialog'
import UploadHub from '../upload/UploadHub'
import { AskExpertDialog } from './AskExpert'
import { Sheet } from './Sheet'

export interface AnswerCta {
  kind: 'request_access' | 'report_conflict' | 'nudge' | 'ask_expert' | 'ask' | 'feedback_wrong' | 'dismiss' | 'assign' | 'save_kb'
  label: string; secondary?: boolean
  item_id?: number; item_ids?: number[]; question?: string; where?: string; message_id?: number | null; source_ids?: number[]; title?: string; note?: string
}
interface ExpertLite { can_ask: boolean; suggested: { id: number; name: string; reason?: string | null } | null }
const MAX_PRIMARY = 3
const DONE_TEXT: Partial<Record<AnswerCta['kind'], string>> = { request_access: 'Đã gửi yêu cầu xin xem', report_conflict: 'Đã báo Quản trị viên', feedback_wrong: 'Đã gửi', nudge: 'Đã nhắc' }
const BTN = { minHeight: 44 }

/** Tệp anh/chị đã gửi vào chat và còn giữ trong máy (để lưu vào kho chung). */
const sentFiles = (m: Msg, ctx: LocalFile[]): LocalFile[] => {
  const names = new Set((m.ans?.fileChat?.files || []).map((f) => f.filename))
  return ctx.filter((f) => names.has(f.name) && f.bytes)
}

export function AnswerCtas({ m }: { m: Msg }) {
  const role = useAuth((s) => s.user?.role)
  const fileCtx = useChat((s) => s.fileCtx)
  const msgs = useChat((s) => s.msgs)
  const busyChat = useChat((s) => s.busy)
  const [state, setState] = useState<Record<string, string>>({})
  const [gone, setGone] = useState(false)
  const [more, setMore] = useState(false)
  const [expert, setExpert] = useState(false)
  const [assign, setAssign] = useState<AnswerCta | null>(null)
  const [save, setSave] = useState<LocalFile[] | null>(null)
  const ans = m.ans
  const ctas = useMemo<AnswerCta[]>(() => {
    const list = [...(ans?.ctas || [])]
    const files = ans?.fileChat ? sentFiles(m, fileCtx) : []
    if (files.length && can(role, 'upload')) list.push({ kind: 'save_kb', label: 'Lưu vào kho chung' })
    return list
  }, [ans, m, fileCtx, role])
  const pages = (ans?.fileChat?.files || []).map((f) => f.pages)
  const totalPages = pages.length && pages.every((p) => typeof p === 'number') ? (pages as number[]).reduce((a, b) => a + b, 0) : null
  if (!ans || m.err || gone || (!ctas.length && !ans.fileChat)) return null
  const key = (c: AnswerCta, i: number) => `${c.kind}:${i}`

  async function run(c: AnswerCta, i: number) {
    const k = key(c, i)
    if (state[k]) return
    if (c.kind === 'ask_expert') { setExpert(true); return }
    if (c.kind === 'assign') { setAssign(c); return }
    if (c.kind === 'dismiss') { setGone(true); return }
    if (c.kind === 'ask') { if (c.question) void useChat.getState().ask(c.question); return }
    if (c.kind === 'save_kb') { setSave(sentFiles(m, fileCtx)); return }
    setState((s) => ({ ...s, [k]: 'busy' }))
    try {
      if (c.kind === 'feedback_wrong') {
        const idx = msgs.findIndex((x) => x.id === m.id)
        const prev = [...msgs.slice(0, Math.max(0, idx))].reverse().find((x) => x.role === 'ai' && x.ans && !x.ans.clarify && x.ans.sources.length > 0)
        await post('/ai/answers/feedback', { question: prev?.question || '', answer: (prev?.text || c.where || 'Câu trả lời').slice(0, 1500), mode: 'documents', helpful: false, reason: `Sai ở: ${c.where || 'chưa nêu'}`.slice(0, 500), ...(c.message_id ? { message_id: c.message_id } : {}), source_ids: c.source_ids || [] })
        setState((s) => ({ ...s, [k]: DONE_TEXT.feedback_wrong || 'Đã gửi' }))
        return
      }
      const r = await post<{ message?: string }>('/ai/cta', { kind: c.kind, ...(c.item_id ? { item_id: c.item_id } : {}), ...(c.item_ids ? { item_ids: c.item_ids } : {}) })
      setState((s) => ({ ...s, [k]: r?.message || DONE_TEXT[c.kind] || 'Đã xong' }))
    } catch (e) {
      setState((s) => { const n = { ...s }; delete n[k]; return n })
      toast.error(e instanceof ApiError ? e.full : e)
    }
  }

  // Tối đa 3 nút (1 chính + 2 phụ) hiện hết trên một hàng xuống dòng được; không giấu nút phụ sau dấu "…" (người dùng không thấy nút đặc thù của loại việc)
  const shown = ctas.slice(0, MAX_PRIMARY)
  const rest = ctas.filter((c) => !shown.includes(c))
  const btn = (c: AnswerCta, inSheet = false) => {
    const i = ctas.indexOf(c)
    const st = state[key(c, i)]
    const done = Boolean(st && st !== 'busy')
    return (
      <button key={key(c, i)} type="button" className={inSheet ? 'sh-act' : 'doc-btn'} style={inSheet ? undefined : BTN} disabled={st === 'busy' || done || (c.kind === 'ask' && busyChat)} onClick={() => { setMore(false); void run(c, i) }}>
        {st === 'busy' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : done ? <Check size={16} aria-hidden /> : c.kind === 'save_kb' ? <FilePlus2 size={16} aria-hidden /> : null}
        {st === 'busy' ? 'Đang gửi…' : st || c.label}
      </button>)
  }
  const expertInfo: ExpertLite = ans.expert || { can_ask: true, suggested: null }
  return (
    <div className="flex flex-col gap-2 w-full">
      {ans.fileChat && ans.fileChat.files.length > 0 && <p className="m-0 text-[14px]">Đọc từ tệp anh/chị gửi{totalPages ? ` (${totalPages} trang)` : ''}.</p>}
      {(shown.length > 0 || rest.length > 0) && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Việc tiếp theo">
          {shown.map((c) => btn(c))}
          {rest.length > 0 && <button type="button" className="doc-btn" style={BTN} onClick={() => setMore(true)} aria-label="Thêm việc khác" aria-haspopup="dialog"><MoreHorizontal size={18} aria-hidden /></button>}
        </div>)}
      {more && <Sheet title="Việc khác" onClose={() => setMore(false)}><div className="sh-acts">{rest.map((c) => btn(c, true))}</div></Sheet>}
      {expert && m.question && <AskExpertDialog question={m.question} expert={expertInfo} onClose={() => setExpert(false)} onSent={(name) => { setExpert(false); toast.ok(`Đã gửi cho ${name}`) }} />}
      {assign && <DirectiveDialog preset={{ title: assign.title, note: assign.note }} onClose={() => setAssign(null)} onDone={() => setAssign(null)} />}
      {save && <UploadHub files={save} onClose={() => setSave(null)} />}
    </div>)
}
