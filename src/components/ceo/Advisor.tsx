// Khối Cố vấn: Agent chỉ đề xuất, Giám đốc bấm Giao việc mới thành Chỉ đạo. Dùng ở trang Luồng tri thức và trang chủ Giám đốc.
import { FormEvent, ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowRightLeft, Eye, FileText, GraduationCap, HelpCircle, Loader2, Send, ShieldPlus, Sparkles } from 'lucide-react'
import { ApiError, post, useGet } from '../../lib/api'
import type { AiStatus } from '../../store/chat'
import { toast } from '../../store/ui'
import { Md } from '../shared'
import { ChartSkeleton, FailNote } from '../overview/charts'
import { useDirectiveDialog } from './DirectiveDialog'
import { CeoMore } from './CeoMore'
import { metricText } from './metrics'
import type { Proposal, ProposalAction } from './types'

const ACTION: Record<ProposalAction, { l: string; icon: ReactNode }> = {
  write_doc: { l: 'Viết tài liệu', icon: <FileText size={14} /> },
  training: { l: 'Đào tạo', icon: <GraduationCap size={14} /> },
  handover: { l: 'Bàn giao', icon: <ArrowRightLeft size={14} /> },
  review: { l: 'Rà soát', icon: <Eye size={14} /> },
  grant_access: { l: 'Cấp quyền', icon: <ShieldPlus size={14} /> },
  other: { l: 'Việc khác', icon: <HelpCircle size={14} /> },
}

/** Lý do AI chưa chạy được, nói bằng lời thường; null là sẵn sàng. */
function notReady(s: AiStatus | null | undefined): string | null {
  if (!s) return null
  if (!s.enabled) return 'AI đang tắt trong Cài đặt.'
  if (!s.api_key_configured) return 'Máy chủ chưa có khóa AI.'
  if (!s.data_policy_approved) return 'Công ty chưa duyệt việc gửi nội dung ra nhà cung cấp AI.'
  if (!s.budget_set) return 'Chưa đặt ngân sách AI.'
  if (!s.ready) return 'AI chưa sẵn sàng.'
  if (!s.features.includes('exec_advisor')) return 'Tính năng Cố vấn đang tắt trong Cài đặt.'
  return null
}

const BENEFIT: Record<string, string> = { business: 'Lợi cho doanh nghiệp', satisfaction: 'Lợi cho người dùng', both: 'Lợi cho doanh nghiệp và người dùng' }

function ProposalCard({ p, busy, onAssign, onDismiss }: { p: Proposal; busy: boolean; onAssign: () => void; onDismiss: () => void }) {
  const a = ACTION[p.action] ?? ACTION.other
  // Bằng chứng nói bằng câu tiếng Việt; trường lạ thì bỏ, không in khóa thô
  const ev = (p.evidence ?? []).map((e) => metricText(e.metric, e.value)).filter((x): x is string => !!x)
  return (
    <article className="ad-p">
      <div className="ad-p-top">
        <span className="ad-act">{a.icon}{a.l}</span>
        {BENEFIT[p.benefit] && <span className="ceo-sub">{BENEFIT[p.benefit]}</span>}
      </div>
      <h3>{p.title}</h3>
      <p>{p.why}</p>
      {ev.length > 0 && <p className="ad-ev" aria-label="Bằng chứng">{[...new Set(ev)].join(' · ')}</p>}
      <div className="ad-p-act">
        <button type="button" className="btn sm" disabled={busy} onClick={onAssign}><Send size={14} />Giao việc</button>
        <CeoMore items={[{ label: 'Bỏ qua đề xuất này', disabled: busy, onClick: onDismiss }]} />
      </div>
    </article>)
}

/** `ask`: có ô hỏi Cố vấn hay không. Trang chủ tắt để chỉ có một ô hỏi trên trang; hỏi Cố vấn ở trang Luồng tri thức. */
export default function Advisor({ limit, more, ask: canAsk = true }: { limit?: number; more?: boolean; ask?: boolean }) {
  const list = useGet<Proposal[]>('/executive/proposals', { status: 'proposed' })
  const status = useGet<AiStatus>('/ai/status')
  const [running, setRunning] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [hidden, setHidden] = useState<number[]>([])
  const [all, setAll] = useState(false)
  const [q, setQ] = useState('')
  const [asking, setAsking] = useState(false)
  const [reply, setReply] = useState<{ q: string; a: string } | null>(null)
  const [askErr, setAskErr] = useState<string | null>(null)
  const dialog = useDirectiveDialog(() => list.reload())
  const reason = notReady(status.data)
  const rows = (list.data ?? []).filter((p) => !hidden.includes(p.id))
  const shown = limit && !all ? rows.slice(0, limit) : rows

  const run = async () => {
    setRunning(true)
    try {
      await post('/executive/advisor/run')
      toast.ok('Cố vấn đã phân tích xong')
      list.reload()
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) toast.warn('Cố vấn vừa chạy trong 10 phút qua, hãy thử lại sau')
      else toast.error(e instanceof ApiError ? e.full : e)
    } finally { setRunning(false) }
  }
  const dismiss = async (p: Proposal) => {
    setBusyId(p.id)
    try { await post(`/executive/proposals/${p.id}/dismiss`); setHidden((h) => [...h, p.id]) } catch (e) { toast.error(e instanceof ApiError ? e.full : e) } finally { setBusyId(null) }
  }
  const ask = async (e: FormEvent) => {
    e.preventDefault()
    const question = q.trim()
    if (question.length < 3 || asking) return
    setAsking(true); setAskErr(null)
    try { const r = await post<{ answer: string }>('/executive/advisor/ask', { question }); setReply({ q: question, a: r.answer }); setQ('') } catch (x) { setAskErr(x instanceof ApiError ? x.full : String(x)) } finally { setAsking(false) }
  }

  return (
    <section className="ov-card ad">
      <header className="ad-h">
        <span className="ad-mark" aria-hidden><Sparkles size={18} /></span>
        <div className="ad-t"><h2>Cố vấn</h2><span className="ceo-sub">Chỉ đề xuất, bạn quyết định</span></div>
        <div className="ad-run">
          {more && rows.length > 0 && <Link className="ov-link" to="/tri-thuc?tab=luong">Xem tất cả{rows.length > shown.length ? ` (${rows.length})` : ''}</Link>}
          <button type="button" className="btn outline sm" disabled={running || !!reason} onClick={() => void run()} title="Mỗi lần phân tích dùng AI và tính vào ngân sách AI">{running ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}Phân tích ngay</button>
        </div>
      </header>
      {reason && <div className="ad-off" role="status">{reason} Cố vấn chưa phân tích được.</div>}
      {list.loading && !list.data ? <ChartSkeleton height={150} />
        : list.error && list.error.status !== 404 ? <FailNote />
        : !shown.length ? <div className="ad-none">Chưa có đề xuất mới. Cố vấn tự chạy sáng thứ Hai.</div>
        : (
          <div className={clsx('ad-list', shown.length === 1 && 'one')}>
            {shown.map((p) => (
              <ProposalCard key={p.id} p={p} busy={busyId === p.id}
                onAssign={() => dialog.open({ title: p.title, note: p.why, suggested_assignee_id: p.person_ids?.[0] ?? null, post_to: `/executive/proposals/${p.id}/accept` })}
                onDismiss={() => void dismiss(p)} />))}
          </div>)}
      {limit && !more && rows.length > limit && <button type="button" className="ov-link ad-more" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem thêm ${rows.length - limit} đề xuất`}</button>}
      {reply && (
        <div className="ad-reply">
          <small>{reply.q}</small>
          <Md>{reply.a}</Md>
        </div>)}
      {askErr && <div className="ov-error" role="alert">{askErr}</div>}
      {canAsk && <form className="ad-ask" onSubmit={(e) => void ask(e)}>
        <input value={q} maxLength={500} disabled={!!reason} onChange={(e) => setQ(e.target.value)} placeholder="Hỏi Cố vấn về số liệu, ví dụ: lĩnh vực nào cần ưu tiên?" aria-label="Câu hỏi cho Cố vấn" autoComplete="off" />
        <button type="submit" disabled={asking || !!reason || q.trim().length < 3} aria-label="Gửi câu hỏi">{asking ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}</button>
      </form>}
      {dialog.el}
    </section>)
}
