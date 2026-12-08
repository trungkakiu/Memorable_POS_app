// Các phần dùng chung cho MỘT kiểu câu trả lời gọn (trang /ai, cửa sổ chat, khung chat trang chủ người đọc):
//  - CiteProvider: bấm ô [n] hoặc dòng nguồn thì mở bottom sheet ngay tại chỗ (không rời cuộc trò chuyện)
//  - SourceLine: MỘT dòng "Nguồn (3)", bấm mới mở danh sách (gồm cả "Đọc thêm")
//  - AnswerBar: chỉ biểu tượng nhỏ mờ: sao chép, 👍, 👎, đọc to, ⋯
//  - FollowChips: tối đa 3 câu gợi ý dạng chip cuộn ngang (chỉ câu trả lời mới nhất)
import { ReactNode, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, ExternalLink, FileText, Lock } from 'lucide-react'
import { LEVEL, LINK_TEXT, TIER_STYLE } from '../WebAnswer'
import { TYPE_LABEL } from '../../lib/format'
import { blocksText } from '../../lib/blocks'
import { routeLine } from '../knowledge/scope'
import { AttachStrip } from '../Attachments'
import { useChat, type Msg } from '../../store/chat'
import { AnswerFeedback } from './AnswerFeedback'
import { useCanFeedback } from '../../lib/account'
import { AnswerMore, CopyAnswer, SpeakAnswer } from './AnswerActions'
import { AnswerCtas } from './AnswerCtas'
import { Sheet } from './Sheet'
import { CiteCtx, useCite, type CiteApi } from './citeContext'

type Src = NonNullable<Msg['ans']>['sources'][number]

/** Thứ tự các tài liệu được trích trong cả câu trả lời (văn bản rồi khối), để ô [1] [2] đánh số liền mạch. */
export const citeOrder = (m: Msg) => [...new Set([...(m.text + '\n' + blocksText(m.ans?.blocks)).matchAll(/\[doc:(\d+)\]/g)].map((x) => Number(x[1])))]

// ---------- Nguồn của một câu trả lời ----------

// Đoạn trích lấy từ chữ gốc của bài: bỏ dấu định dạng (##, **, `, >, gạch đầu dòng) để người đọc không thấy ký hiệu lạ
const plainExcerpt = (t: string) => t.replace(/^\s*#{1,6}\s+/gm, '').replace(/\s#{1,6}\s+(?=\S)/g, ' ').replace(/\*\*|__|`/g, '').replace(/\s{2,}/g, ' ').trim()
const passageLine = (p: NonNullable<Src['passages']>[number]) => [p.filename || 'Nội dung bài', p.page, p.section && `mục “${p.section}”`].filter(Boolean).join(' · ')

function SourceCard({ s, big }: { s: Src; big?: boolean }) {
  const nav = useNavigate()
  const ps = (s.passages || []).slice(0, big ? 3 : 2)
  return (
    <div className="sh-src">
      <div className="sh-src-t"><FileText size={16} aria-hidden /><b>{s.title}</b>{s.past_review && <span className="rv-dot" title="Tài liệu này chưa rà soát gần đây" aria-label="Chưa rà soát gần đây" />}<small>{s.past_review ? 'Chưa rà soát gần đây' : TYPE_LABEL[s.type] || s.type}</small></div>
      {ps.map((p, i) => <blockquote key={i}><small>{passageLine(p)}{p.ai_text_unverified && ' · chữ AI chưa kiểm chứng'}</small>“{plainExcerpt(p.excerpt || "")}”</blockquote>)}
      {ps.length === 0 && <p className="sh-none">Chưa có đoạn trích. Mở bài để đọc đầy đủ.</p>}
      <AttachStrip itemId={s.id} size={44} max={4} label={false} />
      <button type="button" className="sh-open" onClick={() => nav(`/items/${s.id}`)}>Mở bài<ExternalLink size={14} /></button>
    </div>)
}

/** Nguồn không có thẻ chi tiết: bài chỉ có mã (sourceIds) và bài "nên đọc tiếp" (gộp vào cùng danh sách, không còn dòng riêng) */
const extrasOf = (m: Msg) => {
  const have = new Set((m.ans?.sources || []).map((s) => s.id))
  const extraIds = [...new Set(m.ans?.sourceIds || [])].filter((id) => !have.has(id))
  const taken = new Set([...have, ...extraIds])
  const more = m.ans?.level_blocked ? [] : (m.ans?.suggestions || []).filter((x) => x.type === 'doc' && !taken.has(x.id)).slice(0, 3)
  return { extraIds, more }
}
/** Đoạn kiến thức chung nối bằng dấu chấm phẩy thì tách thành danh sách gạch đầu dòng */
export const bulletize = (t: string) => {
  const s = t.trim()
  if (s.includes('\n') || /^\s*(?:[-*•]|\d+[.)])\s/.test(s)) return s.replace(/^\s*•\s*/gm, '- ')
  const parts = s.split(/;\s+/).map((x) => x.trim().replace(/[.;]$/, '')).filter(Boolean)
  return parts.length > 2 ? parts.map((x) => `- ${x}`).join('\n') : s
}
export const sourceCount = (m: Msg) => {
  const a = m.ans
  // Không thật sự trích nguồn nào (chưa đủ thông tin, hoặc không bám tài liệu và không có dấu trích): không hiện "Nguồn (N)"
  if (a?.web) return a.web.citations?.length ?? 0
  if (a && ((a.insufficient_info && !a.partial) || (!a.grounded && citeOrder(m).length === 0 && !a.procedures?.length))) return 0
  const { extraIds, more } = extrasOf(m); return (m.ans?.sources || []).length + extraIds.length + more.length }

export function CiteProvider({ m, children }: { m: Msg; children: ReactNode }) {
  const [view, setView] = useState<{ kind: 'cite'; id: number } | { kind: 'all' } | null>(null)
  const sources = m.ans?.sources || []
  const nav = useNavigate()
  const ctx = useMemo<CiteApi>(() => ({ openCite: (id) => setView({ kind: 'cite', id }), openSources: () => setView({ kind: 'all' }) }), [])
  const one = view?.kind === 'cite' ? sources.find((s) => s.id === view.id) : undefined
  const route = routeLine(m.ans?.retrieval?.route)
  const { extraIds, more } = extrasOf(m)
  return (
    <CiteCtx.Provider value={ctx}>
      {children}
      {view?.kind === 'cite' && (
        <Sheet title="Đoạn gốc" onClose={() => setView(null)}>
          {one ? <SourceCard s={one} big /> : <div className="sh-src"><p className="sh-none">Đây là tài liệu #{view.id}.</p><button type="button" className="sh-open" onClick={() => nav(`/items/${view.id}`)}>Mở bài<ExternalLink size={14} /></button></div>}
        </Sheet>)}
      {view?.kind === 'all' && (
        <Sheet title={`Nguồn (${sourceCount(m)})`} onClose={() => setView(null)}>
          {route && <div className="sh-route">{route}</div>}
          {m.ans?.web?.citations?.map((c) => <a key={c.n} className="sh-src sh-web" href={c.url} target="_blank" rel="noreferrer noopener"><div className="sh-src-t"><ExternalLink size={16} aria-hidden /><b>{c.title || c.host}</b></div><small>{c.host} · {(TIER_STYLE[c.tier] || TIER_STYLE.unverified).label} · {(LINK_TEXT[c.link || 'skipped'] || LINK_TEXT.skipped).t}</small></a>)}
          {m.ans?.web && <div className="sh-route"><Lock size={12} aria-hidden /> Chỉ câu hỏi được gửi đi tìm, không gửi tài liệu công ty. Việc quan trọng hãy mở trang gốc để kiểm tra.</div>}
          {sources.map((s) => <SourceCard key={s.id} s={s} />)}
          {extraIds.map((id) => <div key={id} className="sh-src"><div className="sh-src-t"><FileText size={16} aria-hidden /><b>Tài liệu #{id}</b></div><button type="button" className="sh-open" onClick={() => nav(`/items/${id}`)}>Mở bài<ExternalLink size={14} /></button></div>)}
          {more.length > 0 && <div className="sh-more"><div className="sh-cap"><BookOpen size={14} aria-hidden />Đọc thêm</div>{more.map((d) => <button key={d.id} type="button" className="sh-act" onClick={() => nav(`/items/${d.id}`)}>{d.title}</button>)}</div>}
        </Sheet>)}
    </CiteCtx.Provider>)
}

/** MỘT dòng "Nguồn (3)". Bấm mới mở danh sách nguồn (kèm bài nên đọc tiếp). */
export function SourceLine({ m }: { m: Msg }) {
  const c = useCite()
  const n = sourceCount(m)
  if (!n) return null
  const stale = (m.ans?.sources || []).some((x) => x.past_review)
  return (
    <button type="button" className="src-line tiny" onClick={() => c?.openSources()} aria-haspopup="dialog">
      <FileText size={13} aria-hidden />Nguồn ({n}){stale && <span className="rv-dot" aria-label="Có nguồn chưa rà soát gần đây" />}
    </button>)
}

/** Tối đa 3 câu gợi ý, chip nhỏ cuộn ngang; chỉ câu trả lời mới nhất mới có. */
export function FollowChips({ qs, onPick }: { qs: string[]; onPick: (q: string) => void }) {
  const busy = useChat((s) => s.busy)
  const list = qs.slice(0, 3)
  if (!list.length) return null
  return <div className="fu-row" aria-label="Hỏi tiếp">{list.map((q) => <button key={q} type="button" className="fu-chip" disabled={busy} onClick={() => onPick(q)}>{q}</button>)}</div>
}

/** Cuối câu trả lời: "Nguồn (n)" bên trái; bên phải chỉ biểu tượng nhỏ mờ: sao chép, 👍, 👎, đọc to, ⋯. */
export function AnswerBar({ m, feedback }: { m: Msg; feedback: boolean }) {
  const canFeedback = useCanFeedback() // 👍 👎 chỉ hiện cho người có quyền Đóng góp ý kiến (máy chủ cũng chặn 403 feedback_not_allowed)
  return (
    <>
    <AnswerCtas m={m} />
    <div className="ans-bar">
      <SourceLine m={m} />
      {isVerified(m) && <span className="msg-ok" title="Đã xác minh: bám tài liệu đã duyệt" aria-label="Đã xác minh"><i aria-hidden />Đã xác minh</span>}
      <span className="ans-tools"><CopyAnswer m={m} />{(feedback || !!m.ans?.web) && canFeedback && <AnswerFeedback m={m} />}<SpeakAnswer m={m} /><AnswerMore m={m} /></span>
    </div>
    </>)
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
