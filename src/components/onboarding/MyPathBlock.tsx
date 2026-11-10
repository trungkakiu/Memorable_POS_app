// Khối "Lộ trình của bạn: n/m" trên trang chủ: chỉ hiện khi đang có lộ trình chưa xong; một nút đi tiếp bước kế.
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronRight, Route as RouteIcon } from 'lucide-react'
import { MyAssignment, myOnboarding, ONB_CHANGED, shortDate } from '../../lib/onboarding'

type Variant = 'admin' | 'reader' | 'field'

export function useMyOnboarding() {
  const [rows, setRows] = useState<MyAssignment[] | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => myOnboarding().then((r) => alive && setRows(r)).catch(() => alive && setRows([]))
    void load()
    window.addEventListener(ONB_CHANGED, load)
    return () => { alive = false; window.removeEventListener(ONB_CHANGED, load) }
  }, [])
  return [rows, setRows] as const
}

export function MyPathBlock({ variant = 'admin' }: { variant?: Variant }) {
  const nav = useNavigate()
  const [rows] = useMyOnboarding()
  const a = (rows || []).find((r) => !r.completed_at)
  if (!a) return null
  const next = a.steps.find((s) => s.id === a.next_step_id)
  const pct = a.total ? Math.round((a.done / a.total) * 100) : 0
  const sub = next?.item ? `Tiếp theo: ${next.item.title}` : 'Mở để xem các bước'
  const due = a.due_date ? (a.overdue ? `Quá hạn ${shortDate(a.due_date)}` : `Hạn ${shortDate(a.due_date)}`) : ''
  return (
    <section className={clsx('ob-home', variant)} aria-label="Lộ trình của bạn">
      <button type="button" className="ob-home-btn" onClick={() => nav('/lo-trinh')}>
        <span className="ob-home-ic"><RouteIcon size={variant === 'field' ? 28 : 20} /></span>
        <span className="ob-home-t">
          <b>Lộ trình của bạn: {a.done}/{a.total}</b>
          <small>{sub}</small>
          <span className="ob-bar" aria-hidden><i style={{ width: `${pct}%` }} /></span>
          {due && <small className={clsx('ob-due', a.overdue && 'late')}>{a.path.name} · {due}</small>}
        </span>
        <ChevronRight size={variant === 'field' ? 26 : 18} className="ob-home-go" />
      </button>
    </section>)
}
