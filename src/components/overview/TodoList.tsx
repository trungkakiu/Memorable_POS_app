// Việc cần xử lý: một cột, mỗi dòng một việc, việc gấp lên đầu. Chỉ khẳng định "không tồn đọng" khi mọi số đã tải được.
// Đỏ chỉ dành cho việc gấp thật (quá hạn, chưa ai nhận, đọc lỗi); còn lại chữ thường.
import { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { CheckCircle2 } from 'lucide-react'
import { num } from '../../lib/format'

const MAX_TODOS = 8

export interface Todo { key: string; icon: ReactNode; label: string; value: number | null; urgent: boolean; to: string; /** Chi tiết ngắn cạnh nhãn, VD "2 quá hạn" */ note?: string | null }

export default function TodoList({ todos, failed, title = 'Việc cần xử lý', children }: { todos: Todo[]; failed: boolean; title?: string; /** Dòng thêm ở cuối khối (VD tình trạng hệ thống) */ children?: ReactNode }) {
  const ready = todos.every((t) => t.value != null)
  const shown = todos.filter((t) => !!t.value).sort((a, b) => Number(b.urgent) - Number(a.urgent)).slice(0, MAX_TODOS)
  if (!ready && !failed) {
    return (
      <section className="hm-sec ov-todo" aria-busy="true">
        <h2 className="hm-h">{title}</h2>
        <ul className="hm-todo" aria-hidden="true">{[0, 1, 2].map((i) => <li key={i}><span className="hm-todo-load"><i className="hm-skel wide" /><i className="hm-skel" /></span></li>)}</ul>
        {children}
      </section>)
  }
  return (
    <section className="hm-sec ov-todo">
      <h2 className="hm-h">{title}</h2>
      {/* Lỗi tải và chưa biết có việc gì: không báo "không tồn đọng" */}
      {!ready && !shown.length ? <div className="hm-none">Chưa lấy được danh sách việc. Bấm Làm mới để thử lại.</div>
        : shown.length === 0 ? <div className="hm-none ok"><CheckCircle2 size={18} aria-hidden />Không có việc tồn đọng</div> : (
          <ul className="hm-todo">
            {shown.map((t) => (
              <li key={t.key}>
                <Link to={t.to} className={clsx(t.urgent && 'bad')}>
                  <span className="hm-todo-ic">{t.icon}</span>
                  <span className="hm-todo-l">{t.label}{t.note && <small className="hm-todo-n">{t.note}</small>}</span>
                  <span className="hm-todo-v">{num(t.value)}</span>
                </Link>
              </li>))}
          </ul>)}
      {children}
    </section>)
}
