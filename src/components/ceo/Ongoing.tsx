// Trang chủ Giám đốc: "Đang diễn ra" (chỉ đạo, sự cố, tài liệu mới) và "Báo cáo nghiên cứu gần đây". Chỉ đọc API sẵn có.
// Không có câu hỏi riêng của nhân viên; chỉ tiêu đề, người nhận, hạn.
import { INCIDENTS_ENABLED } from '../../lib/releaseStage'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { FlaskConical } from 'lucide-react'
import { useGet } from '../../lib/api'
import { dt } from '../../lib/format'
import { ChartSkeleton } from '../overview/charts'
import { dm, MiniList, readable } from '../overview/HomeBlocks'

interface Dir { id: number; title: string; due_date: string | null; overdue: boolean; assignee: { name: string } | null }
interface Inc { id: number; title: string; system: string; detected_at: string }
interface Doc { id: number; title: string; summary?: string | null; space?: { name: string } | null; updated_at: string }
interface Rep { id: number; title?: string | null; question: string; status: string; status_label?: string; created_at: string; progress?: number }

const RS_LABEL: Record<string, string> = { queued: 'Đang chờ', running: 'Đang chạy', done: 'Đã xong', failed: 'Chưa xong', cancelled: 'Đã hủy' }

export function Ongoing() {
  const dir = useGet<Dir[]>('/executive/directives', { status: 'open' })
  const inc = useGet<{ incidents: Inc[] }>('/incidents', { status: 'open', limit: 3 }, INCIDENTS_ENABLED)
  const docs = useGet<{ items: Doc[] }>('/items', { status: 'approved', sort: 'updated', limit: 5 })
  return (
    <section className="hm-sec hb-ongoing">
      <h2 className="hm-h">Đang diễn ra</h2>
      <div className="hb-cols">
        <MiniList title="Chỉ đạo đang mở" to="/chi-dao" rows={dir.data} loading={dir.loading} error={!!dir.error} limit={4} empty="Chưa có chỉ đạo nào đang mở."
          render={(d) => (
            <Link to="/chi-dao">
              <span className="hb-t">{d.title}</span>
              <span className="hb-m">{d.assignee?.name || 'Chưa giao'}{d.due_date ? ` · hạn ${dm(d.due_date)}` : ''}{d.overdue && <em className="hb-late">Quá hạn</em>}</span>
            </Link>)} />
        {INCIDENTS_ENABLED && <MiniList title="Sự cố đang mở" to="/incidents" rows={inc.data?.incidents} loading={inc.loading} error={!!inc.error} limit={3} empty="Không có sự cố nào đang mở."
          render={(s) => (
            <Link to="/incidents">
              <span className="hb-t">{s.title}</span>
              <span className="hb-m">{s.system}{s.detected_at ? ` · từ ${dm(s.detected_at)}` : ''}</span>
            </Link>)} />}
        <MiniList title="Tài liệu mới xuất bản" to="/kho-tri-thuc?kho=all&xem=ds&status=approved" rows={docs.data?.items} loading={docs.loading} error={!!docs.error} limit={5} empty="Tuần này chưa có tài liệu mới."
          render={(d) => (
            <Link to={`/items/${d.id}`}>
              <span className="hb-t">{readable(d.title, d.summary)}</span>
              <span className="hb-m">{d.space?.name || 'Chưa xếp lĩnh vực'} · {dm(d.updated_at)}</span>
            </Link>)} />
      </div>
    </section>)
}

/** Báo cáo của chính Giám đốc (GET /research), kèm nút Nghiên cứu sâu. */
export function RecentResearch() {
  const { data, loading, error } = useGet<Rep[]>('/research', { limit: 4 })
  return (
    <section className="hm-sec hb-research">
      <div className="hb-col-h">
        <h2 className="hm-h">Báo cáo nghiên cứu gần đây</h2>
        <Link to="/nghien-cuu" className="btn sm"><FlaskConical size={14} />Nghiên cứu sâu</Link>
      </div>
      {!data && loading ? <ChartSkeleton height={72} />
        : !data || error ? <p className="hb-none">Chưa lấy được danh sách báo cáo.</p>
        : !data.length ? <p className="hb-none">Chưa có báo cáo nào. Đặt một câu hỏi lớn, ví dụ "Vì sao tháng này có nhiều sự cố đóng gói?", hệ thống sẽ viết báo cáo có trích nguồn.</p>
        : (
          <ul className="hb-list hb-rs">
            {data.slice(0, 4).map((r) => (
              <li key={r.id}>
                <Link to="/nghien-cuu">
                  <span className="hb-t">{r.title || r.question}</span>
                  <span className="hb-m">{dt(r.created_at)}<em className={clsx('hb-tag', r.status)}>{RS_LABEL[r.status] || 'Khác'}</em></span>
                </Link>
              </li>))}
          </ul>)}
    </section>)
}
