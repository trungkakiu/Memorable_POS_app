// Trang chủ Admin: "Hàng chờ" (chỉ những dòng chưa có trong "Việc cần xử lý") và "Người dùng mới". Dùng API sẵn có.
// Bài chờ duyệt, tài khoản chờ duyệt, tệp đọc lỗi, sự cố đã nằm trong "Việc cần xử lý" nên không lặp ở đây.
import { ReactNode, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { get, useGet } from '../../lib/api'
import { num, ROLE_LABEL } from '../../lib/format'
import type { Overview } from '../SystemHealth'
import type { AdminUser } from '../../lib/types'
import { Card, ChartSkeleton, EmptyNote, FailNote } from './charts'
import { dm } from './HomeBlocks'

const aiCount = (d: unknown): number => (Array.isArray(d) ? d.filter((x) => (x as { can_approve?: boolean })?.can_approve !== false).length : 0)

interface Row { key: string; label: string; value: number | null; to: string; note?: ReactNode }

export function QueueCard({ sys, sysLoading }: { sys: Overview | null; sysLoading: boolean }) {
  const ai = useGet<unknown>('/ai-actions', { status: 'pending' })
  const weekly = useGet<{ pulse?: { questions_open: number } }>('/executive/weekly')
  const rows: Row[] = [
    { key: 'ai', label: 'Việc AI đề xuất chờ duyệt', value: ai.data !== undefined ? aiCount(ai.data) : ai.error ? null : null, to: '/ai-de-xuat' },
    { key: 'ask', label: 'Câu hỏi chờ người biết trả lời', value: weekly.data?.pulse ? weekly.data.pulse.questions_open : null, to: '/hoi-nguoi-biet' },
    { key: 'pend', label: 'Tệp đang chờ đọc', value: sys?.ingest ? sys.ingest.pending : null, to: '/knowledge' },
    { key: 'vec', label: 'Đoạn nội dung chưa lập chỉ mục tìm nhanh', value: sys?.ingest ? sys.ingest.missing_vectors : null, to: '/knowledge' },
  ]
  const wait = ai.loading || weekly.loading || sysLoading
  const known = rows.filter((r) => r.value != null)
  const shown = known.filter((r) => r.value)
  const failed = !known.length && !wait
  return (
    <Card title="Hàng chờ" className="hb-queue">
      {failed ? <FailNote /> : !known.length ? <ChartSkeleton height={96} />
        : !shown.length ? <EmptyNote>Không có việc nào đang chờ ngoài danh sách việc cần xử lý.</EmptyNote> : (
          <ul className="hb-q">
            {shown.map((r) => (
              <li key={r.key}><Link to={r.to}><span>{r.label}</span><b>{num(r.value)}</b></Link></li>))}
          </ul>)}
    </Card>)
}

/** Tài khoản tạo trong 30 ngày qua, mới nhất trước. Máy chủ xếp theo số thứ tự tăng dần nên lấy trang cuối. */
export function NewUsersCard() {
  const [users, setUsers] = useState<AdminUser[] | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const first = await get<{ users: AdminUser[]; pages: number }>('/admin/users', { limit: 50 })
        const last = first.pages > 1 ? await get<{ users: AdminUser[] }>('/admin/users', { limit: 50, page: first.pages }) : first
        if (live) setUsers(last.users)
      } catch { if (live) setErr(true) }
    })()
    return () => { live = false }
  }, [])
  const since = Date.now() - 30 * 86400000
  const rows = users?.filter((u) => new Date(u.created_at).getTime() >= since).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)
  return (
    <Card title="Người dùng mới" aside={<Link className="ov-link" to="/users">Xem tất cả</Link>}>
      {err ? <FailNote /> : !rows ? <ChartSkeleton height={96} /> : !rows.length ? <EmptyNote>Không có tài khoản mới trong 30 ngày qua.</EmptyNote> : (
        <ul className="hb-q">
          {rows.map((u) => (
            <li key={u.id}><Link to="/users"><span>{u.name}<small> · {ROLE_LABEL[u.role] || 'Người dùng'}{u.status === 'pending' ? ' · chờ duyệt' : ''}</small></span><em>{dm(u.created_at)}</em></Link></li>))}
        </ul>)}
    </Card>)
}
