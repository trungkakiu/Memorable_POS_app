// Xem câu trả lời cho một câu hỏi chưa có đáp án (/cau-tra-loi/:id). Người đã hỏi đọc câu trả lời ở đây;
// người được giao mở từ thông báo (?tra-loi=1) thì tấm Trả lời hiện sẵn.
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { FileText, Loader2, MessageSquareReply } from 'lucide-react'
import { ApiError } from '../lib/api'
import { GAP_CHANGED, GAP_STATUS_TEXT, GapDetail, getGap } from '../lib/gaps'
import { dt } from '../lib/format'
import PageHead from '../components/layout/PageHead'
import { ErrorBox } from '../components/shared'
import GapAnswerSheet from '../components/gaps/GapAnswerSheet'

export default function GapAnswerPage() {
  const id = Number(useParams().id)
  const [sp] = useSearchParams()
  const [gap, setGap] = useState<GapDetail | null>(null)
  const [err, setErr] = useState<ApiError | string | null>(null)
  const [open, setOpen] = useState(sp.get('tra-loi') === '1')
  const load = () => { getGap(id).then((g) => { setGap(g); if (!g.can_answer) setOpen(false) }).catch((e) => setErr(e instanceof ApiError ? e : String(e))) }
  useEffect(() => { setGap(null); setErr(null); load() }, [id]) // eslint-disable-line
  useEffect(() => { window.addEventListener(GAP_CHANGED, load); return () => window.removeEventListener(GAP_CHANGED, load) }) // eslint-disable-line

  return (
    <div className="flex flex-col gap-4">
      <PageHead title="Câu hỏi và câu trả lời" />
      <ErrorBox error={err} />
      {!gap && !err && <div className="ls-empty-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
      {gap && (
        <article className="ax-q gp-q">
          <p className="ax-q-text">{gap.question}</p>
          <div className="ax-q-meta"><span>{GAP_STATUS_TEXT[gap.status]}</span>{gap.status === 'answered' && gap.handled_at && <span>{dt(gap.handled_at, false)}{gap.answered_by ? ` · ${gap.answered_by}` : ''}</span>}</div>
          {gap.status === 'answered' && <p className="m-0 whitespace-pre-wrap">{gap.answer}</p>}
          {gap.status === 'answered' && gap.item && <a className="btn outline sm w-fit" href={`#/items/${gap.item.id}`}><FileText size={14} />Mở tài liệu</a>}
          {gap.status !== 'answered' && !gap.can_answer && <p className="m-0 text-sm text-muted">Câu hỏi này chưa có câu trả lời.</p>}
          {gap.can_answer && <button className="btn w-fit" onClick={() => setOpen(true)}><MessageSquareReply size={15} />Trả lời</button>}
        </article>)}
      {open && gap?.can_answer && <GapAnswerSheet gapId={id} onClose={() => setOpen(false)} onDone={load} />}
    </div>)
}
