// Các phần dùng chung cho MỘT kiểu câu trả lời gọn (trang /ai, cửa sổ chat, khung chat trang chủ người đọc):
//  - CiteProvider: bấm ô [n] hoặc dòng nguồn thì mở bottom sheet ngay tại chỗ (không rời cuộc trò chuyện)
//  - SourceLine: MỘT dòng nguồn nhỏ "📄 Tên tài liệu · +1"
//  - AnswerBar: 👍 👎 và nút ⋯ ở cuối câu trả lời
//  - FollowChips: tối đa 3 câu gợi ý dạng chip cuộn ngang (chỉ câu trả lời mới nhất)
import { ReactNode, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, FileText } from 'lucide-react'
import { TYPE_LABEL } from '../../lib/format'
import { blocksText } from '../../lib/blocks'
import { routeLine } from '../knowledge/scope'
import { AttachStrip } from '../Attachments'
import { useChat, type Msg } from '../../store/chat'
import { AnswerFeedback } from './AnswerFeedback'
import { AnswerMore } from './AnswerActions'
import { Sheet } from './Sheet'
import { CiteCtx, useCite, type CiteApi } from './citeContext'

type Src = NonNullable<Msg['ans']>['sources'][number]

/** Thứ tự các tài liệu được trích trong cả câu trả lời (văn bản rồi khối), để ô [1] [2] đánh số liền mạch. */
export const citeOrder = (m: Msg) => [...new Set([...(m.text + '\n' + blocksText(m.ans?.blocks)).matchAll(/\[doc:(\d+)\]/g)].map((x) => Number(x[1])))]

// ---------- Nguồn của một câu trả lời ----------

const passageLine = (p: NonNullable<Src['passages']>[number]) => [p.filename || 'Nội dung bài', p.page, p.section && `mục “${p.section}”`].filter(Boolean).join(' · ')

function SourceCard({ s, big }: { s: Src; big?: boolean }) {
  const nav = useNavigate()
  const ps = (s.passages || []).slice(0, big ? 3 : 2)
  return (
    <div className="sh-src">
      <div className="sh-src-t"><FileText size={16} aria-hidden /><b>{s.title}</b><small>{TYPE_LABEL[s.type] || s.type}</small></div>
      {ps.map((p, i) => <blockquote key={i}><small>{passageLine(p)}{p.ai_text_unverified && ' · chữ AI chưa kiểm chứng'}</small>“{p.excerpt}”</blockquote>)}
      {ps.length === 0 && <p className="sh-none">Chưa có đoạn trích. Mở bài để đọc đầy đủ.</p>}
      <AttachStrip itemId={s.id} size={44} max={4} label={false} />
      <button type="button" className="sh-open" onClick={() => nav(`/items/${s.id}`)}>Mở bài<ExternalLink size={14} /></button>
    </div>)
}

export function CiteProvider({ m, children }: { m: Msg; children: ReactNode }) {
  const [view, setView] = useState<{ kind: 'cite'; id: number } | { kind: 'all' } | null>(null)
  const sources = m.ans?.sources || []
  const nav = useNavigate()
  const ctx = useMemo<CiteApi>(() => ({ openCite: (id) => setView({ kind: 'cite', id }), openSources: () => setView({ kind: 'all' }) }), [])
  const one = view?.kind === 'cite' ? sources.find((s) => s.id === view.id) : undefined
  const route = routeLine(m.ans?.retrieval?.route)
  return (
    <CiteCtx.Provider value={ctx}>
      {children}
      {view?.kind === 'cite' && (
        <Sheet title="Đoạn gốc" onClose={() => setView(null)}>
          {one ? <SourceCard s={one} big /> : <div className="sh-src"><p className="sh-none">Đây là tài liệu #{view.id}.</p><button type="button" className="sh-open" onClick={() => nav(`/items/${view.id}`)}>Mở bài<ExternalLink size={14} /></button></div>}
        </Sheet>)}
      {view?.kind === 'all' && (
        <Sheet title={`Nguồn (${sources.length})`} onClose={() => setView(null)}>
          {route && <div className="sh-route">{route}</div>}
          {sources.map((s) => <SourceCard key={s.id} s={s} />)}
        </Sheet>)}
    </CiteCtx.Provider>)
}

/** MỘT dòng nguồn: "📄 Chính sách đổi trả · +1". Bấm mở danh sách nguồn. */
export function SourceLine({ m }: { m: Msg }) {
  const c = useCite()
  const order = citeOrder(m)
  const proc = new Set((m.ans?.procedures || []).map((p) => p.id)) // nguồn đã có thẻ quy trình thì không lặp lại ở dòng nguồn
  const list = [...(m.ans?.sources || [])].filter((s) => !proc.has(s.id)).sort((a, b) => (order.indexOf(a.id) < 0 ? 999 : order.indexOf(a.id)) - (order.indexOf(b.id) < 0 ? 999 : order.indexOf(b.id)))
  if (!list.length) return null
  const t = list[0].title
  return (
    <button type="button" className="src-line tiny" onClick={() => c?.openSources()} aria-haspopup="dialog" title={list.map((s) => s.title).join('\n')}>
      <FileText size={13} aria-hidden /><span className="src-line-t">{t.length > 34 ? `${t.slice(0, 32)}…` : t}</span>{list.length > 1 && <span className="src-line-n">+{list.length - 1}</span>}
    </button>)
}

/** Tối đa 3 câu gợi ý, chip nhỏ cuộn ngang; chỉ câu trả lời mới nhất mới có. */
export function FollowChips({ qs, onPick }: { qs: string[]; onPick: (q: string) => void }) {
  const busy = useChat((s) => s.busy)
  const list = qs.slice(0, 3)
  if (!list.length) return null
  return <div className="fu-row" aria-label="Hỏi tiếp">{list.map((q) => <button key={q} type="button" className="fu-chip" disabled={busy} onClick={() => onPick(q)}>{q}</button>)}</div>
}

/** Cuối câu trả lời: dòng nguồn bên trái; 👍 👎 và ⋯ bên phải. Tổng cộng 4 thứ bấm được. */
export function AnswerBar({ m, feedback }: { m: Msg; feedback: boolean }) {
  return (
    <div className="ans-bar">
      <SourceLine m={m} />
      <span className="ans-tools">{feedback && <AnswerFeedback m={m} />}<AnswerMore m={m} /></span>
    </div>)
}

// "Đã xác minh" chỉ khi: có trích nguồn (bám tài liệu), không báo thiếu thông tin, và mọi nguồn đã kiểm duyệt hoặc chính thống (không "chưa kiểm duyệt", không quá hạn)
type VerSrc = { tier?: string; trust_label?: string }
// Câu trả lời từ chối / thiếu thông tin ("không thể khẳng định", "chưa có tài liệu"…) không được gắn "Đã xác minh"
const REFUSAL_RE = /không thể (?:khẳng định|xác nhận|trả lời|kết luận)|không có (?:thông tin|dữ liệu|tài liệu)|chưa có (?:thông tin|dữ liệu|tài liệu)|không tìm thấy|không (?:được )?đề cập|không đủ (?:thông tin|dữ liệu|căn cứ|cơ sở)|chưa đủ (?:thông tin|dữ liệu|căn cứ)|thiếu thông tin|không có căn cứ|tài liệu (?:hiện )?không (?:nói|có|ghi|đề cập)|chưa (?:tìm|thấy) (?:được )?(?:thông tin|tài liệu)/i
export const looksLikeRefusal = (text?: string) => REFUSAL_RE.test(String(text || '').replace(/\s+/g, ' ').slice(0, 400))
export const isVerified = (m: { err?: string; text?: string; ans?: { verified?: boolean; grounded?: boolean; insufficient_info?: boolean; partial?: boolean; sources?: unknown[]; web?: unknown; level_blocked?: unknown } }) => {
  const a = m.ans
  if (m.err || !a || a.web || a.level_blocked || a.insufficient_info || a.partial) return false
  if (looksLikeRefusal(m.text)) return false // lịch sử cũ chưa ghi cờ thiếu thông tin: nhận ra qua lời lẽ ở đầu câu trả lời
  if (typeof a.verified === 'boolean' && !a.verified) return false
  const srcs = (a.sources || []) as VerSrc[]
  if (!a.grounded || srcs.length === 0) return false
  return srcs.every((s) => (s.tier ? s.tier === 'official' || s.tier === 'reviewed' : s.trust_label !== 'unreviewed'))
}

/** Bỏ dấu trích dẫn thô (doc:98) / [doc:98] trỏ tới tài liệu không có trong nguồn của câu trả lời; giữ nguyên các trích dẫn hợp lệ dạng [doc:N] */
export const cleanCites = (text: string, ids: number[]) => String(text || '')
  .replace(/\s*\((?:doc:\s*\d+[,;\s]*)+\)/gi, (m) => { const ok = (m.match(/\d+/g) || []).filter((n) => ids.includes(Number(n))); return ok.length ? ' ' + ok.map((n) => `[doc:${n}]`).join('') : '' })
  .replace(/\[doc:\s*(\d+)\]/gi, (m, n) => (ids.includes(Number(n)) ? `[doc:${n}]` : ''))
  .replace(/\s+([.,;:])/g, '$1')
