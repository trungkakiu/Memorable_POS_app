// Tổng quan theo bốn chặng của tri thức (Nhận vào, Kiểm soát, Vận hành, Kết quả): mỗi chặng là một khối dạng bảng, mỗi chỉ số một dòng
// (nhãn bên trái, số bên phải). Thêm chỉ số sau này chỉ cần thêm một dòng vào mảng `metrics` của chặng trong `useFlow`.
// Dùng cho Tổng quan của Admin (có "Cần làm ngay") và đầu trang chủ của Giám đốc (chỉ xem).
// Mỗi nguồn số liệu tải riêng: nguồn nào lỗi thì chỉ các dòng của nguồn đó hiện "Chưa lấy được số", trang không sập.
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { RefreshCw } from 'lucide-react'
import { useGet } from '../../lib/api'
import { num } from '../../lib/format'
import { useMobile } from '../../lib/useMobile'
import { isPathReleased } from '../../lib/releaseStage'
import { useAuth } from '../../store/auth'
import type { Backlog } from '../SystemHealth'
import type { HomeFigures } from '../ceo/types'

/** Một dòng của khối. `bad`: số phải xử lý (đỏ). `trend`: so với kỳ trước, chỉ có khi có số kỳ trước thật. `bar`: thanh tiến độ mảnh (0-100), `over` = đỏ. */
interface Row { key: string; label: string; value: string | null; bad?: boolean; to: string | null; trend?: string | null; bar?: { pct: number; over: boolean } | null; loading: boolean; failed: boolean }
interface Block { id: string; no: number; name: string; rows: Row[] }
interface Todo { key: string; bad: boolean; text: string; to: string | null }

interface Stats {
  kpis: {
    new_documents: number | null; questions: number | null; active_users: number | null
    prev?: { new_documents: number | null; questions: number | null; active_users: number | null }
  } | null
  documents_by_status: { status: string; count: number }[] | null
  ai_budget_usd: number | null
  ai_month_spent_usd: number | null
}
interface Overview {
  ingest: { pending: number; failed: number } | null
  backlog: Backlog | null
  activity: { ai_errors_24h: number } | null
}
interface Gaps { open: number; new: number; asks_7d: number; top: { id: number; question: string; asks: number }[] }
interface AiCost { spent_usd: number; budget_usd: number | null; forecast_usd: number | null; forecast_over_budget: boolean | null }
interface Flow { totals: { answered_pct: number | null } | null }
type Src = { data?: unknown; loading: boolean; error: unknown }

const usd = (v: number) => `$${v.toFixed(v >= 10 ? 0 : 2)}`
const short = (s: string, n = 70) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
/** Xu hướng so với kỳ trước: chỉ khi có cả hai số và kỳ trước khác 0; không đổi thì không hiện. */
const trendOf = (cur: number | null | undefined, prev: number | null | undefined) => {
  if (cur == null || prev == null || prev === 0) return null
  const p = Math.round(((cur - prev) / prev) * 100)
  return p === 0 ? null : `${p > 0 ? '↑' : '↓'} ${Math.abs(p)}%`
}

function useFlow(readOnly: boolean) {
  const role = useAuth((s) => s.user?.role)
  const stats = useGet<Stats>('/admin/stats', { days: 7 })
  const ov = useGet<Overview>('/admin/overview')
  const gaps = useGet<Gaps>('/knowledge-gaps/summary')
  const cost = useGet<AiCost>('/executive/ai-cost')
  // Chỉ Giám đốc gọi được hai nguồn này (quyền điều hành)
  const flowOk = readOnly && isPathReleased('/tri-thuc', role) // tỷ lệ trả lời được chỉ có khi phiên bản đã mở Luồng tri thức
  const figures = useGet<HomeFigures>('/executive/home-figures', undefined, readOnly)
  const flow = useGet<Flow>('/executive/knowledge-flow', { days: 7 }, flowOk)
  // Chỉ Quản trị viên: số tài liệu trợ lý đang dùng và bộ tri thức đang dùng
  const aiScope = useGet<{ usable: number; active_set: { name: string } }>('/ai-scope', {}, !readOnly)

  const reach = (to: string | null) => (to && isPathReleased(to.split('?')[0], role) ? to : null)
  const s = stats.data; const o = ov.data; const g = gaps.data; const c = cost.data
  const r = (key: string, label: string, src: Src, value: string | null, to: string | null, extra: Partial<Row> = {}): Row =>
    ({ key, label, value, to: reach(to), loading: src.loading && !src.data, failed: !!src.error && !src.data, ...extra })
  const n = (v: number | null | undefined) => (v == null ? null : num(v))

  // Phần trăm tài liệu chính thống còn hạn: Giám đốc có số chính thức; Admin tính từ số tài liệu theo trạng thái
  let trust: number | null = figures.data?.trust?.pct ?? null
  let trustSrc: Src = figures
  if (trust == null && s?.documents_by_status) {
    const ok = s.documents_by_status.find((x) => x.status === 'approved')?.count ?? 0
    const late = s.documents_by_status.find((x) => x.status === 'overdue')?.count ?? 0
    if (ok + late > 0) { const raw = Math.round((ok / (ok + late)) * 100); trust = late > 0 ? Math.min(raw, 99) : raw }
    trustSrc = stats
  }

  const spent = c?.spent_usd ?? s?.ai_month_spent_usd ?? null
  const budget = c ? c.budget_usd : s?.ai_budget_usd ?? null
  const costSrc: Src = c ? cost : stats
  const usedPct = spent != null && budget ? (spent / budget) * 100 : null
  const costBar = usedPct == null ? null : { pct: Math.min(100, Math.round(usedPct)), over: usedPct > 90 }

  const R = '/reviews'
  const PENDING = '/kho-tri-thuc?kho=all&xem=ds&status=pending'
  const k = s?.kpis
  const blocks: Block[] = [
    { id: 'nhan-vao', no: 1, name: 'Nhận vào', rows: [
      r('new', 'Tài liệu mới', stats, n(k?.new_documents), '/kho-tri-thuc?kho=all&xem=ds', { trend: trendOf(k?.new_documents, k?.prev?.new_documents) }),
      r('failed', 'Tệp đọc lỗi', ov, n(o?.ingest?.failed), readOnly ? '/dieu-hanh' : '/knowledge', { bad: !!o?.ingest?.failed }),
      r('pending', 'Đang đọc', ov, n(o?.ingest?.pending), readOnly ? '/dieu-hanh' : '/knowledge'),
    ] },
    { id: 'kiem-soat', no: 2, name: 'Kiểm soát', rows: [
      r('pending', 'Chờ duyệt', ov, n(o?.backlog?.review_pending), readOnly ? PENDING : R),
      r('overdue', 'Quá hạn duyệt', ov, n(o?.backlog?.review_overdue), readOnly ? PENDING : R, { bad: !!o?.backlog?.review_overdue }),
      r('trust', 'Còn hạn', trustSrc, trust == null ? null : `${num(trust)}%`, '/kho-tri-thuc?kho=all&xem=ds&freshness=overdue', { bad: trust != null && trust < 50 }),
      r('users', 'Tài khoản chờ', ov, n(o?.backlog?.users_pending), readOnly ? null : '/users'),
    ] },
    { id: 'van-hanh', no: 3, name: 'Vận hành', rows: [
      r('asks', 'Câu hỏi', stats, n(k?.questions), '/reports', { trend: trendOf(k?.questions, k?.prev?.questions) }),
      ...(flowOk ? [r('answered', 'Trả lời được', flow, flow.data?.totals?.answered_pct == null ? null : `${num(flow.data.totals.answered_pct)}%`, '/tri-thuc?tab=luong')] : []),
      ...(!readOnly ? [
        r('ai-usable', 'Tài liệu trợ lý đang dùng', aiScope, n(aiScope.data?.usable), '/kho-tri-thuc?kho=all&xem=ds&ai=on'),
        r('ai-set', 'Bộ tri thức đang dùng', aiScope, aiScope.data?.active_set?.name ?? null, '/kho-tri-thuc?bo=1'),
      ] : []),
      r('cost', 'Chi phí AI', costSrc, spent == null ? null : budget ? `${usd(spent)} / ${usd(budget)}` : usd(spent), '/reports?tab=cost', { bad: !!c?.forecast_over_budget, bar: costBar }),
      r('ai-err', 'Lỗi AI hôm nay', ov, n(o?.activity?.ai_errors_24h), '/reports?tab=ai', { bad: (o?.activity?.ai_errors_24h ?? 0) >= 10 }),
    ] },
    { id: 'ket-qua', no: 4, name: 'Kết quả', rows: [
      r('gaps', 'Chưa có đáp án', gaps, n(g?.new), '/cau-hoi-chua-co-dap-an'),
      r('gap-asks', 'Lượt hỏi chưa đáp', gaps, n(g?.asks_7d), '/cau-hoi-chua-co-dap-an'),
      r('active', 'Người dùng', stats, n(k?.active_users), readOnly ? '/reports' : '/users', { trend: trendOf(k?.active_users, k?.prev?.active_users) }),
      ...(readOnly ? [r('dir', 'Chỉ đạo mở', figures, figures.data?.directives_open == null ? null : num(figures.data.directives_open), '/chi-dao')] : []),
    ] },
  ]

  // Việc cần làm ngay: sinh từ chính các số trên, việc gấp (đỏ) lên đầu, tối đa 5
  const todos: Todo[] = []
  const bl = o?.backlog
  if (bl?.review_overdue) todos.push({ key: 'overdue', bad: true, text: `${num(bl.review_overdue)} tài liệu chờ duyệt quá hạn`, to: reach(R) })
  if (o?.ingest?.failed) todos.push({ key: 'failed', bad: true, text: `${num(o.ingest.failed)} tệp tải lên không đọc được`, to: reach('/knowledge') })
  if (c?.forecast_over_budget && c.forecast_usd != null && budget) todos.push({ key: 'cost', bad: true, text: `Chi phí AI dự báo ${usd(c.forecast_usd)}, vượt ngân sách ${usd(budget)}`, to: reach('/reports?tab=cost') })
  const top = g?.top?.find((x) => x.asks >= 2)
  if (top) todos.push({ key: 'gap', bad: false, text: `“${short(top.question)}” hỏi ${num(top.asks)} lần, chưa có đáp án`, to: reach('/cau-hoi-chua-co-dap-an') })
  if (bl?.users_pending) todos.push({ key: 'users', bad: false, text: `${num(bl.users_pending)} tài khoản mới chờ duyệt`, to: reach('/users') })
  const failedBlocks = [stats, ov, gaps, cost].filter((b) => !!b.error && !b.data).length
  const loadingAny = [stats, ov, gaps, cost].some((b) => b.loading && !b.data)
  const reload = () => { void stats.reload(); void ov.reload(); void gaps.reload(); void cost.reload(); if (readOnly) { void figures.reload(); if (flowOk) void flow.reload() } }
  return { blocks, todos: [...todos.filter((t) => t.bad), ...todos.filter((t) => !t.bad)].slice(0, 5), failedBlocks, loadingAny, reload }
}

function RowView({ x }: { x: Row }) {
  const body = (
    <>
      <span className="bt-l">{x.label}</span>
      <span className="bt-v">
        {x.value != null ? <>{x.trend && <small className="bt-tr">{x.trend}</small>}<b className={clsx(x.bad && 'is-bad')}>{x.value}</b></>
          : x.loading ? <i className="hm-skel" aria-label="Đang tải" /> : <em>Chưa lấy được số</em>}
      </span>
      {x.bar && <span className="bt-bar" aria-hidden><i className={clsx(x.bar.over && 'is-bad')} style={{ width: `${x.bar.pct}%` }} /></span>}
    </>)
  return <li>{x.to ? <Link to={x.to} className="bt-r">{body}</Link> : <div className="bt-r">{body}</div>}</li>
}

/** Khối dạng bảng: dải tiêu đề nền xám nhạt (tên bên trái, `aside` bên phải) và các dòng bên dưới. */
export function Panel({ title, aside, children, className }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('bt-blk', className)}>
      <header className="bt-bh"><h2>{title}</h2>{aside != null && <span>{aside}</span>}</header>
      {children}
    </section>)
}

function NowList({ todos, ready, failedBlocks }: { todos: Todo[]; ready: boolean; failedBlocks: number }) {
  const mobile = useMobile()
  const [all, setAll] = useState(false)
  const shown = mobile && !all ? todos.slice(0, 3) : todos
  // Không có việc gấp và đã tải đủ số: không hiện khối này
  if (ready && !todos.length && !failedBlocks) return null
  return (
    <Panel title="Cần làm ngay" aside={ready && todos.length ? num(todos.length) : undefined}>
      {!ready ? <ul aria-hidden>{[0, 1].map((i) => <li key={i} className="bt-r"><i className="hm-skel wide" /></li>)}</ul>
        : todos.length ? (
          <>
            <ul>
              {shown.map((t) => {
                const body = <><i className={clsx('bt-dot', t.bad && 'is-bad')} aria-hidden /><span className="bt-n-t">{t.text}</span>{t.to && <span className="bt-n-c" aria-hidden>›</span>}</>
                return <li key={t.key}>{t.to ? <Link to={t.to} className="bt-r bt-n">{body}</Link> : <div className="bt-r bt-n">{body}</div>}</li>
              })}
            </ul>
            {mobile && todos.length > 3 && <button type="button" className="bt-more" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem thêm (${todos.length - 3})`}</button>}
          </>)
          : <p className="bt-none">Chưa lấy được đủ số liệu. Bấm làm mới để thử lại.</p>}
    </Panel>)
}

/** Tổng quan. `readOnly`: Giám đốc, chỉ xem (không có "Cần làm ngay"). `after`: ô hỏi AI đặt ở cuối. */
export default function FlowOverview({ readOnly = false, after, top }: { readOnly?: boolean; after?: ReactNode; top?: ReactNode }) {
  const f = useFlow(readOnly)
  const H = readOnly ? 'h2' : 'h1'
  return (
    <section className="bt" aria-label="Tổng quan">
      <header className="bt-head">
        <H className="bt-title">Tổng quan</H>
        <span className="bt-period">7 ngày</span>
        <button type="button" className="bt-refresh" onClick={f.reload} disabled={f.loadingAny} title="Làm mới" aria-label="Làm mới"><RefreshCw size={16} className={clsx(f.loadingAny && 'spin')} aria-hidden /></button>
      </header>
      {top}
      {!readOnly && <NowList todos={f.todos} ready={!f.loadingAny} failedBlocks={f.failedBlocks} />}
      <div className="bt-grid">
        {f.blocks.map((b) => (
          <Panel key={b.id} title={<><small>{b.no}</small> {b.name}</>}>
            <ul>{b.rows.map((x) => <RowView key={x.key} x={x} />)}</ul>
          </Panel>))}
      </div>
      {after}
    </section>)
}
