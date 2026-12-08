// Khối "Mời bạn chia sẻ kinh nghiệm" ở Việc của tôi (Quản lý), trang chủ Văn phòng và Sản xuất. Không có phiên nào thì không hiện.
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, NotebookPen } from 'lucide-react'
import { CAPTURE_CHANGED, listCaptures, type CaptureRow } from './api'
import { dt } from '../../lib/format'
import { friendlyName } from '../../lib/friendlyName'

type Variant = 'admin' | 'reader' | 'field'

// Ngắn để vừa một dòng trên điện thoại: "2/6 câu · hạn 20/11"; người mời chỉ hiện ở giao diện Quản lý
const sub = (r: CaptureRow, who = false) => [
  `${r.answered}/${r.total} câu`,
  who && r.creator ? `${friendlyName(r.creator.name)} mời` : '',
  r.due_date ? `${r.overdue ? 'quá hạn' : 'hạn'} ${dt(r.due_date, false).slice(0, 5)}` : '',
].filter(Boolean).join(' · ')

export default function CaptureTasksBlock({ variant = 'admin' }: { variant?: Variant }) {
  const nav = useNavigate()
  const [rows, setRows] = useState<CaptureRow[]>([])
  useEffect(() => {
    const load = () => listCaptures('mine', 'in_progress').then((r) => setRows(Array.isArray(r) ? r : [])).catch(() => setRows([]))
    void load()
    window.addEventListener(CAPTURE_CHANGED, load)
    return () => window.removeEventListener(CAPTURE_CHANGED, load)
  }, [])
  if (!rows.length) return null
  const title = `Mời bạn chia sẻ kinh nghiệm (${rows.length})`
  if (variant === 'field') return (
    <section className="flex flex-col gap-3">
      <p className="fd-cap">{title}</p>
      <div className="fd-rows">{rows.map((r) => (
        <button key={r.id} className="fd-row blue" onClick={() => nav(`/rut-tri-thuc/${r.id}`)}>
          <span className="ico"><NotebookPen size={28} /></span><span className="txt"><b>{r.topic}</b><small>{sub(r)}</small></span><ChevronRight className="go" size={26} />
        </button>))}</div>
    </section>)
  if (variant === 'reader') return (
    <section>
      <h2 className="rd-home-h">{title}</h2>
      <div className="rd-worklist">{rows.map((r) => (
        <button key={r.id} onClick={() => nav(`/rut-tri-thuc/${r.id}`)}><NotebookPen size={18} /><span className="t">{r.topic}</span><span className="s accent">{sub(r)}</span></button>))}</div>
    </section>)
  return (
    <section className="hm-sec">
      <h2 className="hm-h">{title}</h2>
      <ul className="ack-list">{rows.map((r) => (
        <li key={r.id}><Link to={`/rut-tri-thuc/${r.id}`}><NotebookPen size={17} className="shrink-0 text-brand" /><span className="t">{r.topic}</span><span className="s">{sub(r, true)}</span><ChevronRight size={16} className="shrink-0 text-muted" /></Link></li>))}
      </ul>
    </section>)
}
