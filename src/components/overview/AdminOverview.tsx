// Trang Tổng quan của Admin trả lời "hôm nay hệ thống cần tôi làm gì": việc cần xử lý ở trên, bốn số của kỳ, một biểu đồ,
// phần số liệu khác gập lại. Mỗi thông tin chỉ hiện một lần. Số liệu lấy từ GET /admin/stats và GET /admin/overview;
// một nguồn lỗi thì chỉ khối đó báo, phần còn lại vẫn dùng được.
import { ReactNode, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, BookCheck, CalendarClock, ChevronDown, ClipboardCheck, Clock, FileEdit, FileWarning, MessagesSquare, NotebookPen, RefreshCw, Repeat, ShieldAlert, Siren, UserPlus, ChevronRight, UserCheck, CircleHelp } from 'lucide-react'
import { ApiError, get, useGet } from '../../lib/api'
import { num, STATUS_LABEL } from '../../lib/format'
import { trend } from '../../lib/trend'
import { isPathReleased, useReleaseStage } from '../../lib/releaseStage'
import { SystemStatusLine, useSystemOverview, type Overview } from '../SystemHealth'
import { systemProblems } from '../SystemHealth'
import PageHead from '../layout/PageHead'
import MyPendingFiles from '../drive/MyPendingFiles'
import TodoList, { type Todo } from './TodoList'
import { ACK_CHANGED, myPendingAcks } from '../../lib/docControl'
import { CAPTURE_CHANGED, myCaptureInvites } from '../capture/api'
import { AgentLine, AiPauseBanner, KnowledgeStoreCard } from './HomeBlocks'
import { ADMIN_FOCUS } from '../../lib/nav'
import { INCIDENTS_ENABLED } from '../../lib/releaseStage'
import { NewUsersCard, QueueCard } from './AdminQueue'
import { AskHero } from './AskHero'
import FlowOverview from './FlowOverview'
import UploadButtons from '../drive/UploadButtons'
import ReleaseStageBar from './ReleaseStageBar'
import AdminFixes, { AdminAlertsBlock } from '../admin/AdminFixes'
import type { BackupStatus } from '../admin/BackupCard'
import { RELEASE_STAGES } from '../../lib/releaseStage'
import { Card, ChartSkeleton, DayRow, DayTable, EmptyNote, FailNote, Legend, MiniBar, SegmentBar, SERIES_COLOR, TimeChart } from './charts'

interface Stats {
  days: number
  generated_at: string
  kpis: {
    active_users: number | null; documents_live: number | null; reviews_pending: number | null; incidents_open: number | null; ai_cost_usd: number | null; storage_bytes: number | null
    new_documents: number | null; questions: number | null
    prev: { active_users: number | null; ai_cost_usd: number | null; new_documents: number | null; questions: number | null }
  }
  activity_daily: { date: string; questions: number; uploads: number; searches: number; logins: number }[] | null
  documents_by_status: { status: string; count: number }[] | null
  by_space: { space_id: number | null; name: string | null; documents: number; bytes: number }[] | null
  ai_cost_daily: { date: string; cost_usd: number; calls: number; errors: number }[] | null
  ai_budget_usd: number | null
  ai_month_spent_usd: number | null
  top_gaps: { query: string; searches: number }[] | null
  recent_activity: { at: string; user_name: string; action: string; target: string | null }[] | null
}

const PERIODS = [7, 30, 90]
const TOP_SPACES = 8
const STATUS_COLOR: Record<string, string> = { approved: '#12a150', overdue: '#d92d20', pending: '#d97706', draft: '#9aa3b2', archived: '#d5d9e2' }

const usd = (v: number) => (v > 0 && v < 0.01 ? 'Dưới $0.01' : `$${v.toFixed(2)}`)
const usdTick = (v: number) => (v === 0 ? '$0' : v < 0.1 ? `$${v.toFixed(3)}` : `$${v.toFixed(2)}`)
const fmtBytes = (b: number) => {
  if (b < 1024) return `${num(b)} byte`
  if (b < 1048576) return `${num(b / 1024, 1)} KB`
  if (b < 1073741824) return `${num(b / 1048576, 1)} MB`
  return `${num(b / 1073741824, 1)} GB`
}
const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
const when = (iso: string) => {
  const d = new Date(iso); const now = new Date()
  return d.toDateString() === now.toDateString() ? `${hhmm(iso)} hôm nay` : `${hhmm(iso)}, ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

// ------------------------------------------------------------------- Thẻ số
/** So với kỳ trước: chỉ hiện khi có đủ hai số. Kỳ trước bằng 0 thì không tính phần trăm. `upGood`: tăng là tốt, null nếu không phân tốt xấu. */
function Delta({ cur, prev, upGood }: { cur: number | null | undefined; prev: number | null | undefined; upGood: boolean | null }) {
  if (cur == null || prev == null || (!cur && !prev)) return null
  if (!prev) return <span className="ov-delta">Kỳ trước chưa có</span>
  const change = (cur - prev) / prev
  const up = change > 0
  const t = upGood == null ? null : trend(change, { goodWhen: upGood ? 'up' : 'down' })
  return (
    <span className={clsx('ov-delta', t?.tone === 'flat' ? '' : t?.cls)}>
      {up ? <ArrowUpRight size={14} aria-hidden /> : change < 0 ? <ArrowDownRight size={14} aria-hidden /> : null}
      {`${up ? 'Tăng' : change < 0 ? 'Giảm' : 'Bằng'}${change ? ` ${Math.round(Math.abs(change) * 100)}%` : ''} so với kỳ trước`}
    </span>)
}

function Tile({ to, label, value, loading, tone, note }: { to: string; label: string; value: string | null; loading: boolean; tone?: 'warn' | 'bad'; note?: ReactNode }) {
  return (
    <Link to={to} className={clsx('ov-tile', tone)}>
      <span className="ov-tile-l">{label}</span>
      <span className="ov-tile-v">{value ?? (loading ? <i className="hm-skel" aria-label="Đang tải" /> : '-')}</span>
      <span className="ov-tile-n">{note}</span>
    </Link>)
}

/** Ba số của kỳ (chi phí AI xem ở Báo cáo). Chờ duyệt và sự cố đã nằm trong "Việc cần xử lý", dung lượng nằm trong phần số liệu khác: không lặp ở đây. */
function Tiles({ s, loading }: { s: Stats | null; loading: boolean }) {
  const k = s?.kpis
  const n = (v: number | null | undefined) => (v == null ? null : num(v))
  return (
    <div className="ov-tiles">
      <Tile to="/users" label="Người dùng hoạt động" value={n(k?.active_users)} loading={loading} note={<Delta cur={k?.active_users} prev={k?.prev.active_users} upGood />} />
      <Tile to="/kho-tri-thuc?kho=all&xem=ds&status=approved" label="Tài liệu đang dùng" value={n(k?.documents_live)} loading={loading} note={k?.new_documents ? `${num(k.new_documents)} mới trong kỳ` : null} />
      <Tile to="/reports" label="Câu hỏi đã hỏi" value={n(k?.questions)} loading={loading} note={<Delta cur={k?.questions} prev={k?.prev.questions} upGood />} />
    </div>)
}

// ------------------------------------------------------------------- Hàng số đầu trang
interface Safety { backup: BackupStatus; logins: { ok_24h: number; failed_24h: number; suspicious: number } }

/** Bốn việc đã có ở hàng số đầu trang: khối "Việc khác cần xử lý" bên dưới không lặp lại. */
const KPI_TODO_KEYS = ['inc', 'ingest', 'queue', 'gaps']

/** Sáu số cần nhìn đầu tiên; mỗi ô bấm tới đúng chỗ xử lý. Số lấy từ cùng nguồn với danh sách việc bên dưới, không tính lại. */
function KpiRow({ s, loading, todos, safety, safetyLoading, backlog }: { s: Stats | null; loading: boolean; todos: Todo[]; safety: Safety | null; safetyLoading: boolean; backlog: Overview['backlog'] | null }) {
  const val = (k: string) => todos.find((t) => t.key === k)?.value ?? null
  const n = (v: number | null) => (v == null ? null : num(v))
  const gapNote = todos.find((t) => t.key === 'gaps')?.note
  const spent = s?.ai_month_spent_usd; const budget = s?.ai_budget_usd
  const pct = spent != null && budget ? Math.round((spent / budget) * 100) : null
  const costTone = pct == null ? undefined : pct >= 100 ? 'bad' : pct >= 80 ? 'warn' : undefined
  const l = safety?.logins
  return (
    <div className="ov-tiles ov-kpis">
      {INCIDENTS_ENABLED && <Tile to="/incidents" label="Sự cố đang mở" value={n(val('inc'))} loading={false} tone={backlog?.incidents_unclaimed ? 'bad' : undefined} note={backlog?.incidents_unclaimed ? `${num(backlog.incidents_unclaimed)} chưa nhận` : null} />}
      <Tile to="/knowledge" label="Tệp đọc lỗi" value={n(val('ingest'))} loading={false} tone={val('ingest') ? 'bad' : undefined} />
      <Tile to="/reviews" label="Bài chờ duyệt" value={n(val('queue'))} loading={false} tone={backlog?.review_overdue ? 'warn' : undefined} note={backlog?.review_overdue ? `${num(backlog.review_overdue)} quá hạn` : null} />
      <Tile to="/cau-hoi-chua-co-dap-an" label="Câu chưa có đáp án" value={n(val('gaps'))} loading={false} note={gapNote?.replace(' hỏi 7 ngày', '/7 ngày')} />
      <Tile to="/reports" label="Chi phí AI tháng" value={spent == null ? null : usd(spent)} loading={loading} tone={costTone} note={pct != null ? `${pct}% ngân sách` : budget === 0 ? 'Chưa đặt ngân sách' : null} />
      <Tile to="/an-toan-he-thong" label="Đăng nhập sai 24h" value={l ? num(l.failed_24h) : null} loading={safetyLoading} tone={l && l.suspicious > 0 ? 'bad' : undefined} note={l && l.suspicious > 0 ? `${num(l.suspicious)} nơi sai nhiều` : null} />
    </div>)
}

/** Một dòng cảnh báo sao lưu (thay cho khối An toàn hệ thống riêng); sao lưu ổn thì không hiện. */
function SecurityLine({ safety }: { safety: Safety | null }) {
  const b = safety?.backup
  if (!b) return null
  const bad = b.stale || b.last?.status === 'error'
  const text = b.stale ? `Quá ${b.stale_hours} giờ chưa sao lưu` : b.last?.status === 'error' ? 'Lần sao lưu gần nhất bị lỗi' : !b.enabled ? 'Chưa bật sao lưu tự động' : ''
  if (!text) return null
  return (
    <section className={`fa-line ${bad ? 'bad' : 'warn'}`} aria-label="An toàn hệ thống">
      <ShieldAlert size={18} aria-hidden />
      <span className="fa-line-t"><b>An toàn hệ thống:</b> {text}</span>
      <Link to="/an-toan-he-thong" className="fa-line-act">{!b.stale && !b.enabled && b.last?.status !== 'error' ? 'Bật sao lưu' : 'Xem chi tiết'}<ArrowRight size={13} aria-hidden /></Link>
    </section>)
}

// Ô hỏi và lối tắt tải lên nằm ở AskHero (dùng chung với trang chủ Giám đốc); giữ tên QuickBar cho các trang cũ.
export { AskHero as QuickBar } from './AskHero'

// ------------------------------------------------------------------- Biểu đồ
function ActivityCard({ s, loading }: { s: Stats | null; loading: boolean }) {
  const rows = s?.activity_daily
  // Tải lên thường đến theo đợt (nhập cả thư mục một lúc) nên không vẽ chung: nó làm dẹt đường câu hỏi, tìm kiếm.
  // Vẽ hoạt động của người dùng trên thang thường, số tệp tải lên ghi ở góc thẻ.
  const series = [
    { key: 'questions', name: 'Câu hỏi', color: SERIES_COLOR[0] },
    { key: 'searches', name: 'Tìm kiếm', color: SERIES_COLOR[2] },
    { key: 'logins', name: 'Người đăng nhập', color: SERIES_COLOR[1] },
  ]
  const total = (k: 'questions' | 'uploads' | 'searches' | 'logins') => (rows || []).reduce((sum, r) => sum + r[k], 0)
  const empty = rows && !series.some((x) => total(x.key as 'questions'))
  const uploads = rows ? total('uploads') : 0
  return (
    <Card title="Hoạt động theo ngày" className="ov-activity" aside={uploads > 0 ? <Link className="ov-total" to="/kho-tri-thuc?kho=all&xem=ds">{num(uploads)} tệp tải lên trong kỳ</Link> : null}>
      {!s && loading ? <ChartSkeleton /> : !rows ? <FailNote /> : empty ? <EmptyNote>Chưa có câu hỏi, lượt tìm hay lượt đăng nhập nào trong kỳ này.</EmptyNote> : (
        <>
          <Legend items={series.map((x) => ({ ...x, value: num(total(x.key as 'questions')) }))} />
          <TimeChart rows={rows as unknown as DayRow[]} series={series} kind="line" extra={[{ key: 'uploads', name: 'Tệp tải lên' }]} label={`Hoạt động theo ngày trong ${s?.days} ngày`} />
          <DayTable rows={rows as unknown as DayRow[]} cols={[...series, { key: 'uploads', name: 'Tệp tải lên' }]} />
        </>)}
    </Card>)
}

function StatusCard({ s, loading }: { s: Stats | null; loading: boolean }) {
  const rows = s?.documents_by_status
  const total = (rows || []).reduce((sum, r) => sum + r.count, 0)
  const parts = (rows || []).map((r) => ({ key: r.status, name: STATUS_LABEL[r.status] || 'Khác', value: r.count, color: STATUS_COLOR[r.status] || '#9aa3b2' }))
  return (
    <Card title="Tài liệu theo trạng thái" aside={rows && total > 0 ? <b className="ov-total">{num(total)} tài liệu</b> : null}>
      {!s && loading ? <ChartSkeleton height={120} /> : !rows ? <FailNote /> : !total ? <EmptyNote>Kho chưa có tài liệu nào.</EmptyNote> : (
        <>
          <SegmentBar parts={parts} label="Tài liệu theo trạng thái" />
          <ul className="ov-rows">
            {parts.map((p) => (
              <li key={p.key}>
                <Link to={p.key === 'overdue' ? '/kho-tri-thuc?kho=all&xem=ds&freshness=overdue' : `/kho-tri-thuc?kho=all&xem=ds&status=${p.key}`}>
                  <i style={{ background: p.color }} /><span>{p.name}</span><b>{num(p.value)}</b><em>{p.value > 0 && p.value / total < 0.005 ? 'Dưới 1%' : `${Math.round((p.value / total) * 100)}%`}</em>
                </Link>
              </li>))}
          </ul>
        </>)}
    </Card>)
}

/** Số tài liệu theo lĩnh vực. Dung lượng từng lĩnh vực thường chỉ vài trăm byte nên không vẽ cột riêng; tổng dung lượng ghi ở góc thẻ. */
function SpaceCard({ s, loading }: { s: Stats | null; loading: boolean }) {
  const rows = s?.by_space
  const shown = (rows || []).slice(0, TOP_SPACES)
  const maxDocs = Math.max(1, ...shown.map((r) => r.documents))
  const rest = (rows?.length || 0) - shown.length
  const storage = s?.kpis.storage_bytes
  return (
    <Card title="Tài liệu theo lĩnh vực" aside={storage != null ? <span className="ov-total">Tổng dung lượng {fmtBytes(storage)}</span> : null}>
      {!s && loading ? <ChartSkeleton height={160} /> : !rows ? <FailNote /> : !shown.length ? <EmptyNote>Chưa có lĩnh vực nào có tài liệu.</EmptyNote> : (
        <>
          <ul className="ov-spaces">
            {shown.map((r) => (
              <li key={r.space_id ?? 'none'} className="ov-space">
                <span className="ov-space-n" title={r.name || 'Chưa xếp lĩnh vực'}>{r.name || 'Chưa xếp lĩnh vực'}</span>
                <MiniBar ratio={r.documents / maxDocs} color={SERIES_COLOR[0]} text={num(r.documents)} title={`${num(r.documents)} tài liệu`} />
              </li>))}
          </ul>
          {rest > 0 && <div className="ov-more">và {num(rest)} lĩnh vực khác</div>}
        </>)}
    </Card>)
}

/** Chi phí theo ngày. Tổng của kỳ đã ở thẻ số phía trên nên ở đây chỉ còn ngân sách tháng, lượt gọi và lượt lỗi. */
function CostCard({ s, loading }: { s: Stats | null; loading: boolean }) {
  const rows = s?.ai_cost_daily
  const budget = s?.ai_budget_usd
  const spent = s?.ai_month_spent_usd ?? 0
  const calls = (rows || []).reduce((sum, r) => sum + r.calls, 0)
  const errors = (rows || []).reduce((sum, r) => sum + r.errors, 0)
  const now = new Date()
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const perDay = budget ? budget / daysInMonth : 0
  const maxDay = Math.max(0, ...(rows || []).map((r) => r.cost_usd))
  // Ngân sách tính theo tháng: quy ra mức đều mỗi ngày để cùng đơn vị; chi phí còn quá nhỏ thì không kéo trục lên làm mất cột
  const refLine = perDay > 0 && maxDay >= perDay * 0.25 ? { value: perDay, name: `Mức đều ${usdTick(perDay)} mỗi ngày` } : undefined
  const ratio = budget ? spent / budget : 0
  return (
    <Card title="Chi phí AI theo ngày">
      {!s && loading ? <ChartSkeleton /> : !rows ? <FailNote /> : (
        <>
          {budget ? (
            <div className="ov-budget">
              <div className="ov-budget-t"><span>Ngân sách tháng này</span><b>{usd(spent)} / {usd(budget)}</b><em>{Math.round(ratio * 100)}%</em></div>
              <div className="ov-meter" role="img" aria-label={`Đã dùng ${Math.round(ratio * 100)}% ngân sách tháng`}><i className={clsx(ratio >= 1 ? 'bad' : ratio >= 0.8 && 'warn')} style={{ width: `${Math.min(100, ratio * 100)}%` }} /></div>
            </div>
          ) : budget === 0 ? <div className="ov-budget-none"><Link to="/admin-settings">Chưa đặt ngân sách AI</Link></div> : null}
          {!calls ? <EmptyNote>Chưa có lượt gọi AI nào trong kỳ này.</EmptyNote> : (
            <>
              <div className="ov-sum"><span>{num(calls)} lượt gọi trong kỳ</span>{errors > 0 && <span className="bad">{num(errors)} lượt lỗi</span>}</div>
              <TimeChart rows={rows as unknown as DayRow[]} series={[{ key: 'cost_usd', name: 'Chi phí', color: SERIES_COLOR[0] }]} kind="bar" scale="auto" fmt={usdTick} integer={false} extra={[{ key: 'calls', name: 'Lượt gọi' }, { key: 'errors', name: 'Lượt lỗi' }]} refLine={refLine} height={180} label={`Chi phí AI theo ngày trong ${s?.days} ngày`} />
              <DayTable rows={rows as unknown as DayRow[]} cols={[{ key: 'cost_usd', name: 'Chi phí', fmt: usdTick }, { key: 'calls', name: 'Lượt gọi' }, { key: 'errors', name: 'Lượt lỗi' }]} />
            </>)}
        </>)}
    </Card>)
}

// ------------------------------------------------------------------- Danh sách
/** Từ tìm có nghĩa với người đọc: bỏ chuỗi mã (VD "fa61ef65", mã băm, số dài) và từ một ký tự. */
const meaningfulGap = (q: string) => { const t = q.trim(); return t.length > 1 && !/^[0-9a-f]{6,}$/i.test(t) && !/^[\d\s\p{P}\p{S}]+$/u.test(t) }
const gapsOf = (s: Stats | null) => s?.top_gaps ? s.top_gaps.filter((r) => meaningfulGap(r.query)) : s?.top_gaps

function GapsCard({ s, loading }: { s: Stats | null; loading: boolean }) {
  const rows = gapsOf(s)
  return (
    <Card title="Người dùng tìm mà chưa có" className="ov-gaps-card">
      {!s && loading ? <ChartSkeleton height={120} /> : !rows ? <FailNote /> : !rows.length ? <div className="ov-empty-line">Kỳ này mọi lượt tìm đều có kết quả.</div> : (
        <ol className="ov-gaps">
          {rows.map((r) => <li key={r.query}><Link to={`/search?q=${encodeURIComponent(r.query)}`} title={r.query}><span>{r.query}</span><b>{num(r.searches)} lần</b></Link></li>)}
        </ol>)}
    </Card>)
}

type Recent = NonNullable<Stats['recent_activity']>[number]
interface RecentGroup extends Recent { count: number }
const MAX_RECENT = 6

/** Gộp các dòng liền nhau cùng người, cùng thao tác: "đã cho đọc lại một tệp" ×7 thành "đã cho đọc lại 7 tệp". */
function groupRecent(rows: Recent[]): RecentGroup[] {
  const out: RecentGroup[] = []
  for (const r of rows) {
    const last = out[out.length - 1]
    if (last && last.user_name === r.user_name && last.action === r.action) {
      last.count++
      if (last.target !== r.target) last.target = null
    } else out.push({ ...r, count: 1 })
  }
  return out
}
const countAction = (action: string, n: number) => {
  if (n < 2) return action
  const swapped = action.replace(/(^|\s)một(\s|$)/, `$1${num(n)}$2`)
  return swapped !== action ? swapped : `${action} (${num(n)} lần)`
}

function RecentCard({ s, loading }: { s: Stats | null; loading: boolean }) {
  const rows = s?.recent_activity
  const groups = rows ? groupRecent(rows).slice(0, MAX_RECENT) : []
  return (
    <Card title="Hoạt động gần đây" className="ov-recent-card" aside={<Link className="ov-link" to="/audit">Xem nhật ký</Link>}>
      {!s && loading ? <ChartSkeleton height={160} /> : !rows ? <FailNote /> : !rows.length ? <div className="ov-empty-line">Chưa có thao tác nào được ghi lại.</div> : (
        <ul className="ov-recent">
          {groups.map((r, i) => (
            <li key={`${r.at}-${i}`}>
              <span className="ov-av" aria-hidden="true">{r.user_name.trim().charAt(0).toUpperCase()}</span>
              <span className="ov-recent-t"><b>{r.user_name}</b> {countAction(r.action, r.count)}{r.target ? <>: <em>{r.target}</em></> : null}</span>
              <time dateTime={r.at}>{when(r.at)}</time>
            </li>))}
        </ul>)}
    </Card>)
}

/** Việc cần xử lý: gộp việc tồn từ /admin/overview (sự cố, duyệt, tài khoản, tệp đọc lỗi) với các số lấy riêng như trang chủ cũ. */
function useTodos(sys: Overview | null, sysDone: boolean, reloadKey: number) {
  const b = sys?.backlog ?? null
  const [tasks, setTasks] = useState<number | null>(null)
  const [dueSoon, setDueSoon] = useState<number | null>(null)
  const [rbDrafts, setRbDrafts] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    setFailed(false)
    const total = async (q: Record<string, unknown>) => (await get<{ total: number }>('/items', { limit: 1, ...q })).total
    const fail = () => setFailed(true)
    total({ freshness: 'due_soon' }).then(setDueSoon).catch(fail)
    total({ type: 'runbook', status: 'draft' }).then(setRbDrafts).catch(fail)
    get<unknown[]>('/reviews/tasks').then((r) => setTasks(r.length)).catch(fail)
  }, [reloadKey])
  // Tài liệu kiểm soát mình chưa đọc (admin là đối tượng chính của tài liệu Hạn chế); xác nhận xong thì tự cập nhật
  const [acks, setAcks] = useState<number | null>(null)
  useEffect(() => {
    const load = () => myPendingAcks().then((r) => setAcks(r.length)).catch(() => setAcks(0))
    void load()
    window.addEventListener(ACK_CHANGED, load)
    return () => window.removeEventListener(ACK_CHANGED, load)
  }, [reloadKey])
  // Phiên rút tri thức đang chờ mình trả lời (admin/kiểm duyệt viên cũng có thể được mời)
  const [invites, setInvites] = useState<number | null>(null)
  useEffect(() => {
    const load = () => myCaptureInvites().then((r) => setInvites(r.length)).catch(() => setInvites(0))
    void load()
    window.addEventListener(CAPTURE_CHANGED, load)
    return () => window.removeEventListener(CAPTURE_CHANGED, load)
  }, [reloadKey])
  // Máy chủ trả về nhưng thiếu phần đọc tệp: coi như 0 để danh sách vẫn hiện; dòng tình trạng hệ thống sẽ báo thiếu số liệu
  const ingestFailed = sys ? sys.ingest?.failed ?? 0 : sysDone ? 0 : null
  const gaps = useGet<{ new: number; asks_7d: number }>('/knowledge-gaps/summary')
  const todos: Todo[] = [
    { key: 'inc', icon: <Siren size={18} />, label: 'Sự cố đang mở', value: b?.incidents_open ?? null, urgent: !!b?.incidents_unclaimed, note: b?.incidents_unclaimed ? `${num(b.incidents_unclaimed)} chưa ai nhận` : null, to: '/incidents' },
    { key: 'queue', icon: <ClipboardCheck size={18} />, label: 'Bài chờ duyệt', value: b?.review_pending ?? null, urgent: !!b?.review_overdue, note: b?.review_overdue ? `${num(b.review_overdue)} quá hạn` : null, to: '/reviews' },
    { key: 'ingest', icon: <FileWarning size={18} />, label: 'Tệp đọc lỗi', value: ingestFailed, urgent: true, to: '/knowledge' },
    { key: 'overdue', icon: <AlertTriangle size={18} />, label: 'Tài liệu quá hạn kiểm tra lại', value: b?.items_overdue ?? null, urgent: true, to: '/kho-tri-thuc?kho=all&xem=ds&freshness=overdue' },
    { key: 'gaps', icon: <MessagesSquare size={18} />, label: 'Câu hỏi chưa có đáp án', value: gaps.data ? gaps.data.new : gaps.error ? 0 : null, urgent: false, to: '/cau-hoi-chua-co-dap-an', note: gaps.data?.asks_7d ? `${num(gaps.data.asks_7d)} lượt hỏi 7 ngày` : null },
    { key: 'users', icon: <UserPlus size={18} />, label: 'Tài khoản chờ duyệt', value: b?.users_pending ?? null, urgent: false, to: '/users' },
    { key: 'repeat', icon: <Repeat size={18} />, label: 'Sự cố lặp lại 90 ngày', value: b ? b.repeat_incidents_90d ?? 0 : sysDone ? 0 : null, urgent: false, to: '/incidents?tab=bai-hoc' },
    { key: 'capture', icon: <NotebookPen size={18} />, label: 'Mời chia sẻ kinh nghiệm', value: invites, urgent: false, to: '/rut-tri-thuc' },
    { key: 'tasks', icon: <CalendarClock size={18} />, label: 'Việc kiểm tra lại của tôi', value: tasks, urgent: false, to: '/tasks' },
    { key: 'rb', icon: <FileEdit size={18} />, label: 'Quy trình chưa gửi duyệt', value: rbDrafts, urgent: false, to: '/kho-tri-thuc?kho=all&xem=ds&type=runbook&status=draft' },
    { key: 'soon', icon: <Clock size={18} />, label: 'Sắp đến hạn kiểm tra lại', value: dueSoon, urgent: false, to: '/kho-tri-thuc?kho=all&xem=ds&freshness=due_soon' },
  ]
  return { todos: INCIDENTS_ENABLED ? todos : todos.filter((t) => t.key !== 'inc' && t.key !== 'repeat'), failed }
}

const MORE_KEY = 'memorable.overview.more'
// Mặc định mở: người dùng thấy trang "hơi ít thông tin"; ai đã gập lại thì nhớ lựa chọn
const readMore = () => { try { return localStorage.getItem(MORE_KEY) !== '0' } catch { return true } }
const saveMore = (v: boolean) => { try { localStorage.setItem(MORE_KEY, v ? '1' : '0') } catch { /* bỏ qua */ } }

/** Phiên bản phát hành: thu gọn, chỉ hiện dòng tóm tắt; mở ra mới thấy cả thanh chọn cấp độ. Việc cần xử lý đứng trên cùng. */
function ReleaseFold() {
  const stage = useReleaseStage((st) => st.stage)
  const preview = useReleaseStage((st) => st.adminPreview)
  const [open, setOpen] = useState(false)
  const info = RELEASE_STAGES.find((x) => x.stage === stage)
  return (
    <section className="fx-rel">
      <button type="button" className="fx-rel-b" aria-expanded={open} aria-controls="fx-rel-body" onClick={() => setOpen(!open)}>
        <ChevronDown size={18} className={clsx('ov-extra-c', open && 'on')} aria-hidden />
        <span><b>Phiên bản phát hành</b><small>{info?.shortLabel || `Cấp độ ${stage}`}{preview ? `, đang xem thử như cấp độ ${preview}` : ''}</small></span>
      </button>
      {open && <div id="fx-rel-body"><ReleaseStageBar /></div>}
    </section>)
}

// ---- Tổng quan thu gọn của Admin (20/11/2026, ADMIN_FOCUS ở lib/nav.tsx): chỉ tài liệu, duyệt bài, tài khoản, câu hỏi chưa có đáp án.
/** Sáu số của kho và việc duyệt; chi phí AI, sự cố, đăng nhập sai, Agent không hiện ở chế độ này. */
type FocusItem = { key: string; to: string; label: string; value: number | null; tone: 'warn' | 'bad'; note?: string | null; Icon: typeof RefreshCw }

function FocusTile({ to, label, value, tone, note, Icon }: Omit<FocusItem, 'key'>) {
  const level = value ? 'is-' + tone : 'is-zero'
  return (
    <Link to={to} className={clsx('fo-tile', level)}>
      <i className="fo-ic" aria-hidden><Icon size={18} /></i>
      <span className="fo-t"><span className="fo-l">{label}</span><span className="fo-n">{note}</span></span>
      <span className="fo-v">{value == null ? '-' : num(value)}</span>
      <ChevronRight size={18} className="fo-go" aria-hidden />
    </Link>)
}

function FocusKpis({ stats, loading, todos, backlog, pendingFiles }: { stats: Stats | null; loading: boolean; todos: Todo[]; backlog: Overview['backlog'] | null; pendingFiles: number | null }) {
  const val = (k: string) => todos.find((t) => t.key === k)?.value ?? null
  const docs = stats?.kpis.documents_live
  const items: FocusItem[] = [
    { key: 'queue', to: '/reviews', label: 'Bài chờ duyệt', value: val('queue'), tone: 'warn', note: backlog?.review_overdue ? `${num(backlog.review_overdue)} quá hạn` : null, Icon: ClipboardCheck },
    { key: 'ingest', to: '/knowledge', label: 'Tệp đọc lỗi', value: val('ingest'), tone: 'bad', note: pendingFiles ? `${num(pendingFiles)} tệp chờ đọc` : null, Icon: FileWarning },
    { key: 'users', to: '/users', label: 'Tài khoản chờ duyệt', value: val('users'), tone: 'warn', Icon: UserCheck },
    { key: 'gaps', to: '/cau-hoi-chua-co-dap-an', label: 'Câu chưa có đáp án', value: val('gaps'), tone: 'warn', note: todos.find((t) => t.key === 'gaps')?.note?.replace(' hỏi 7 ngày', '/7 ngày'), Icon: CircleHelp },
    { key: 'overdue', to: '/kho-tri-thuc?kho=all&xem=ds&freshness=overdue', label: 'Quá hạn kiểm tra lại', value: val('overdue'), tone: 'warn', Icon: Clock },
  ]
  // Việc có số > 0 lên trên, giữ thứ tự ưu tiên ban đầu
  const sorted = [...items.filter((i) => i.value), ...items.filter((i) => !i.value)]
  return (
    <section className="fo" aria-label="Việc cần xử lý">
      <div className="fo-h">
        <h2>Việc cần xử lý</h2>
        <Link to="/kho-tri-thuc?kho=all&xem=ds" className="fo-sum"><b>{docs == null ? (loading ? '...' : '-') : num(docs)}</b> tài liệu trong kho</Link>
      </div>
      <div className="fo-grid">{sorted.map(({ key, ...it }) => <FocusTile key={key} {...it} />)}</div>
    </section>)
}

/** Chỉ hiện khi hệ thống có sự cố (AI ngừng, đọc tệp lỗi...), bình thường không chiếm chỗ. */
function ProblemLine({ data }: { data: Overview | null }) {
  const probs = data ? systemProblems(data).filter((p) => p.key === 'server' || p.key === 'ingest' || p.key === 'activity') : []
  if (!probs.length) return null
  return (
    <section className="sys-line warn" aria-label="Cảnh báo hệ thống">
      <i className="sys-dot" aria-hidden /><b>Cần xem</b>
      <ul className="sys-probs">{probs.map((p) => <li key={p.key}><Link to={p.to} className={p.level}>{p.text}</Link></li>)}</ul>
    </section>)
}

function FocusOverview() {
  const [reloadKey, setReloadKey] = useState(0)
  const { data, loading, error, reload } = useGet<Stats>('/admin/stats', { days: 30 })
  const sys = useSystemOverview(true, reloadKey)
  const { todos, failed } = useTodos(sys.data, !sys.loading, reloadKey)
  const stats = error ? null : data ?? null
  const refresh = () => { void reload(); setReloadKey((k) => k + 1) }
  const keep = ['soon', 'rb', 'tasks']
  return (
    <div className="hm ov adm-ui">
      <PageHead className="ph-inline" title="Tổng quan" desc="Tài liệu, duyệt bài và tài khoản cần bạn xử lý"
        actions={<button type="button" className="ov-refresh icon-sm" onClick={refresh} disabled={loading} title="Làm mới" aria-label="Làm mới"><RefreshCw size={15} className={clsx(loading && 'spin')} aria-hidden /><span className="lbl">Làm mới</span></button>} />
      <AskHero big />
      {error && <div className="ov-error" role="alert">Chưa tải được số liệu thống kê. Bấm Làm mới để thử lại.</div>}
      <AiPauseBanner />
      <FocusKpis stats={stats} loading={loading} todos={todos} backlog={sys.data?.backlog ?? null} pendingFiles={sys.data?.ingest?.pending ?? null} />
      <ProblemLine data={sys.data} />
      <div className="ov-act">
        <div className="ov-col">
          <TodoList title="Việc khác cần xử lý" todos={todos.filter((t) => keep.includes(t.key))} failed={failed} />
        </div>
        <div className="ov-mine"><MyPendingFiles /></div>
      </div>
      <div className="ov-body">
        <div className="hb-pair">
          <KnowledgeStoreCard role="admin" />
          <StatusCard s={stats} loading={loading} />
        </div>
        <NewUsersCard />
        {gapsOf(stats)?.length ? <GapsCard s={stats} loading={loading} /> : null}
      </div>
    </div>)
}

/** Tổng quan của Admin khi ADMIN_FOCUS: "Bức tranh chung" theo bốn chặng. FocusOverview giữ lại để quay về bản cũ khi cần. */
function FlowAdminOverview() {
  return (
    <div className="hm ov adm-ui adm-flow">
      <AiPauseBanner />
      <FlowOverview top={<section className="bt-up" aria-label="Đóng góp tài liệu nhanh"><h2 className="bt-sec">Đóng góp tài liệu nhanh</h2><UploadButtons big="mini" /></section>} after={<AskHero />} />
    </div>)
}

export default function AdminOverview() {
  return ADMIN_FOCUS ? <FlowAdminOverview /> : <FullAdminOverview />
}

function FullAdminOverview() {
  const [days, setDays] = useState(30)
  const [reloadKey, setReloadKey] = useState(0)
  const [more, setMore] = useState(readMore)
  const { data, loading, error, reload } = useGet<Stats>('/admin/stats', { days })
  const sys = useSystemOverview(true, reloadKey)
  const safety = useGet<Safety>('/admin/safety/summary')
  const { todos, failed } = useTodos(sys.data, !sys.loading, reloadKey)
  const refresh = () => { void reload(); setReloadKey((k) => k + 1) }
  // Lần tải lại lỗi thì không giữ số cũ như thể còn đúng
  const stats = error ? null : data ?? null
  const toggleMore = () => { setMore(!more); saveMore(!more) }
  return (
    <div className="hm ov adm-ui">
      <PageHead
        title="Tổng quan"
        desc={`Việc cần xử lý hôm nay và số liệu ${days} ngày qua`}
        actions={<>
          <div className="ov-period" role="group" aria-label="Chọn kỳ thống kê">
            {PERIODS.map((d) => <button key={d} type="button" className={clsx(days === d && 'on')} aria-pressed={days === d} onClick={() => setDays(d)}>{d} ngày</button>)}
          </div>
          <button type="button" className="ov-refresh" onClick={refresh} disabled={loading} title={stats ? `Cập nhật lúc ${hhmm(stats.generated_at)}` : undefined}>
            <RefreshCw size={15} className={clsx(loading && 'spin')} aria-hidden />Làm mới
          </button>
        </>}
      />
      <AskHero big />
      {error && <div className="ov-error" role="alert">{(error as ApiError).status === 403 ? 'Tài khoản này không xem được số liệu tổng quan.' : 'Chưa tải được số liệu thống kê. Các phần khác vẫn dùng được, bấm Làm mới để thử lại.'}</div>}
      <AiPauseBanner />
      <KpiRow s={stats} loading={loading} todos={todos} safety={safety.data ?? null} safetyLoading={safety.loading} backlog={sys.data?.backlog ?? null} />
      <AdminAlertsBlock reloadKey={reloadKey} />
      <SecurityLine safety={safety.data ?? null} />
      <div className="ov-act">
        <div className="ov-col">
          <TodoList title="Việc khác cần xử lý" todos={todos.filter((t) => !KPI_TODO_KEYS.includes(t.key))} failed={failed || (!sys.loading && !sys.data)}>
            <SystemStatusLine data={sys.data} loading={sys.loading} failed={sys.failed} />
          </TodoList>
          <AdminFixes reloadKey={reloadKey} bump={() => setReloadKey((k) => k + 1)} />
        </div>
        <div className="ov-mine"><MyPendingFiles /></div>
      </div>
      <div className={clsx('ov-body', loading && stats && 'stale')} aria-busy={loading}>
        <Tiles s={stats} loading={loading} />
        {stats && !gapsOf(stats)?.length ? <ActivityCard s={stats} loading={loading} /> : (
          <div className="ov-pair">
            <ActivityCard s={stats} loading={loading} />
            <GapsCard s={stats} loading={loading} />
          </div>)}
        <div className="hb-pair">
          <KnowledgeStoreCard role="admin" />
          <QueueCard sys={sys.data} sysLoading={sys.loading} />
        </div>
        <NewUsersCard />
        <section className="ov-extra">
          <button type="button" className="ov-extra-t" aria-expanded={more} aria-controls="ov-extra-body" onClick={toggleMore}>
            <ChevronDown size={18} className={clsx('ov-extra-c', more && 'on')} aria-hidden />
            <span><b>Số liệu khác</b><small>Hoạt động, trạng thái, chi phí, lĩnh vực</small></span>
          </button>
          {more && (
            <div id="ov-extra-body" className="ov-extra-b">
              <RecentCard s={stats} loading={loading} />
              <StatusCard s={stats} loading={loading} />
              <CostCard s={stats} loading={loading} />
              <SpaceCard s={stats} loading={loading} />
            </div>)}
        </section>
        <AgentLine />
        <ReleaseFold />
      </div>
    </div>)
}
