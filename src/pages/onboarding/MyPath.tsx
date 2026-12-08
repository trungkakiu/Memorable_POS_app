// "Lộ trình của tôi" (/lo-trinh): dùng chung cho giao diện Quản lý, Văn phòng và Sản xuất; điện thoại là chính.
// Một việc chính: "Đọc tiếp" bước kế. Mỗi bước: mở tài liệu, "Đã hiểu" hoặc làm câu hỏi kiểm tra nếu có. Bước khóa không lộ tên tài liệu.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { Check, ChevronRight, Loader2, Lock, Route as RouteIcon } from 'lucide-react'
import PageHead from '../../components/layout/PageHead'
import QuizDialog from '../../components/onboarding/QuizDialog'
import { useMyOnboarding } from '../../components/onboarding/MyPathBlock'
import { ApiError } from '../../lib/api'
import { finishedText, markUnderstood, MyAssignment, MyStep, onbChanged, shortDate } from '../../lib/onboarding'
import { toast } from '../../store/ui'

type Variant = 'admin' | 'reader' | 'field'

export default function MyPath({ variant = 'admin' }: { variant?: Variant }) {
  const [rows, setRows] = useMyOnboarding()
  const field = variant === 'field'
  const active = (rows || []).filter((r) => !r.completed_at)
  const done = (rows || []).filter((r) => r.completed_at)
  const replace = (a: MyAssignment) => { setRows((list) => (list || []).map((r) => (r.id === a.id ? a : r))); onbChanged() }
  const title = 'Lộ trình của tôi'
  const desc = 'Đọc lần lượt từng tài liệu, hiểu rồi bấm “Đã hiểu”.'
  return (
    <div className={clsx('ob-page', variant)}>
      {field ? <div><h1 className="fd-title">{title}</h1><p className="fd-sub">{desc}</p></div>
        : variant === 'reader' ? <div><h1 className="rd-home-title">{title}</h1><p className="ob-sub">{desc}</p></div>
          : <PageHead title={title} desc={desc} />}
      {!rows && <div className="ob-line"><Loader2 size={16} className="animate-spin" />Đang tải…</div>}
      {rows && !rows.length && <div className="ob-line"><RouteIcon size={16} />Bạn chưa được giao lộ trình nào. Khi được giao, các tài liệu cần đọc sẽ hiện ở đây.</div>}
      {active.map((a) => <PathCard key={a.id} a={a} variant={variant} onChange={replace} />)}
      {done.length > 0 && (
        <section className="ob-done">
          <h2 className="ob-h">Đã xong</h2>
          {done.map((a) => <p key={a.id} className="ob-done-row"><Check size={16} /><span>{a.path.name}</span><small>{a.days_to_complete != null ? finishedText(a.days_to_complete) : ''}</small></p>)}
        </section>)}
    </div>)
}

function PathCard({ a, variant, onChange }: { a: MyAssignment; variant: Variant; onChange: (a: MyAssignment) => void }) {
  const nav = useNavigate()
  const field = variant === 'field'
  const [busy, setBusy] = useState<number | null>(null)
  const [quiz, setQuiz] = useState<MyStep | null>(null)
  const next = a.steps.find((s) => s.id === a.next_step_id)
  const pct = a.total ? Math.round((a.done / a.total) * 100) : 0
  // ?from=lo-trinh: trang tài liệu hiện nút "Quay lại lộ trình"
  const open = (s: MyStep) => { if (s.item) nav(`/items/${s.item.id}?from=lo-trinh`) }

  async function understood(s: MyStep) {
    setBusy(s.id)
    try {
      const r = await markUnderstood(s.id)
      onChange(r)
      toast.ok(r.completed_at ? 'Bạn đã học xong lộ trình. Giỏi lắm!' : 'Đã ghi nhận')
    } catch (e) { toast.error(e instanceof ApiError ? e.full : String(e)) } finally { setBusy(null) }
  }

  return (
    <section className="ob-card">
      <header className="ob-card-head">
        <div className="min-w-0">
          <h2 className="ob-card-t">{a.path.name}</h2>
          {a.path.description && <p className="ob-card-d">{a.path.description}</p>}
        </div>
        <div className="ob-count"><b>{a.done}/{a.total}</b><small className={clsx(a.overdue && 'late')}>{a.due_date ? (a.overdue ? `Quá hạn ${shortDate(a.due_date)}` : `Hạn ${shortDate(a.due_date)}`) : ''}</small></div>
      </header>
      <span className="ob-bar" aria-label={`Đã xong ${a.done} trên ${a.total} bước`}><i style={{ width: `${pct}%` }} /></span>
      {next?.item && (
        <button className={field ? 'fd-btn primary lg' : variant === 'reader' ? 'rd-btn lg ob-next' : 'btn ob-next'} onClick={() => open(next)}>
          <span className="truncate">Đọc tiếp: {next.item.title}</span><ChevronRight size={field ? 24 : 18} />
        </button>)}
      <ol className="ob-steps">
        {a.steps.map((s, i) => {
          const ok = Boolean(s.understood_at)
          const needQuiz = !ok && !!s.quiz && !s.quiz.passed
          return (
            <li key={s.id} className={clsx('ob-step', ok && 'ok', s.locked && 'locked', s.id === a.next_step_id && 'cur')}>
              <span className="ob-num" aria-hidden>{ok ? <Check size={16} /> : s.locked ? <Lock size={14} /> : i + 1}</span>
              {s.locked ? (
                <span className="ob-step-t"><b>Tài liệu bạn chưa có quyền xem</b><small>Báo người quản lý lộ trình để được mở.</small></span>
              ) : (
                <button type="button" className="ob-step-t link" onClick={() => open(s)}>
                  <b>{s.item?.title}</b>
                  <small>{[!s.required ? 'Không bắt buộc' : '', s.note || '', ok ? `Đã hiểu ${shortDate(s.understood_at)}` : ''].filter(Boolean).join(' · ') || s.item?.space?.name || ''}</small>
                </button>)}
              {!s.locked && !ok && (
                needQuiz
                  ? <button className={field ? 'fd-btn soft ob-act' : variant === 'reader' ? 'rd-btn secondary sm ob-act' : 'btn outline sm ob-act'} onClick={() => setQuiz(s)}>Trả lời {s.quiz!.total} câu hỏi</button>
                  : <button className={field ? 'fd-btn soft ob-act' : variant === 'reader' ? 'rd-btn secondary sm ob-act' : 'btn outline sm ob-act'} disabled={busy === s.id} onClick={() => void understood(s)}>{busy === s.id && <Loader2 size={15} className="animate-spin" />}Đã hiểu</button>)}
            </li>)
        })}
      </ol>
      {quiz && <QuizDialog step={quiz} field={field} onClose={() => setQuiz(null)} onDone={(r, passed) => { onChange(r); if (passed && r.completed_at) toast.ok('Bạn đã học xong lộ trình. Giỏi lắm!') }} />}
    </section>)
}
