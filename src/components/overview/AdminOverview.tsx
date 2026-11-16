// Trang Tổng quan của Admin trả lời "hôm nay hệ thống cần tôi làm gì": việc cần xử lý ở trên, bốn số của kỳ, một biểu đồ,
// phần số liệu khác gập lại. Mỗi thông tin chỉ hiện một lần. Số liệu lấy từ GET /admin/stats và GET /admin/overview;
// một nguồn lỗi thì chỉ khối đó báo, phần còn lại vẫn dùng được.
import { FormEvent, ReactNode, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, BookCheck, CalendarClock, ChevronDown, ClipboardCheck, Clock, FileEdit, FileWarning, MessageCircleQuestion, MessagesSquare, NotebookPen, RefreshCw, Repeat, Search, Send, Siren, UserPlus } from 'lucide-react'
import { ApiError, get, useGet } from '../../lib/api'
import { num, STATUS_LABEL } from '../../lib/format'
import { isPathReleased, useReleaseStage } from '../../lib/releaseStage'
import { useAuth } from '../../store/auth'
import { useChat } from '../../store/chat'
import { SystemStatusLine, useSystemOverview, type Overview } from '../SystemHealth'
import PageHead from '../layout/PageHead'
import UploadButtons from '../drive/UploadButtons'
import MyPendingFiles from '../drive/MyPendingFiles'
import TodoList, { type Todo } from './TodoList'
import { ACK_CHANGED, myPendingAcks } from '../../lib/docControl'
import { CAPTURE_CHANGED, myCaptureInvites } from '../capture/api'
import { AgentLine, AiPauseBanner, KnowledgeStoreCard } from './HomeBlocks'
import { NewUsersCard, QueueCard } from './AdminQueue'
import ReleaseStageBar from './ReleaseStageBar'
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
  const good = !change || upGood == null ? '' : up === upGood ? 'good' : 'bad'
  return (
    <span className={clsx('ov-delta', good)}>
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

// ------------------------------------------------------------------- Thanh hỏi và tải lên
/** Ô hỏi (hoặc tìm kiếm tài liệu khi ở Cấp độ 1) và một hàng nút tải lên thấp. Dùng chung với trang chủ Giám đốc và Quản lý. */
export function QuickBar() {
  const nav = useNavigate()
  const chat = useChat()
  const role = useAuth((s) => s.user?.role)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', role, stage, adminPreview)
  const [q, setQ] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const text = q.trim()
    if (!aiAllowed) {
      nav(text ? `/search?q=${encodeURIComponent(text)}` : '/kho-tri-thuc?kho=all&xem=ds')
      setQ('')
      return
    }
    nav('/ai')
    if (text) void chat.ask(text) // trang Hỏi đáp dùng chung hội thoại với ô này; câu quá ngắn thì chỉ mở trang
    setQ('')
  }
  return (
    <div className="ov-quick">
      <form className="ov-ask" onSubmit={submit} role="search">
        {aiAllowed ? <MessageCircleQuestion size={18} aria-hidden /> : <Search size={18} aria-hidden />}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={aiAllowed ? 'Hỏi về tài liệu của công ty' : 'Tìm tài liệu trong kho (tiêu đề, nội dung, thẻ…)'}
          aria-label={aiAllowed ? 'Đặt câu hỏi' : 'Tìm kiếm tài liệu'}
          autoComplete="off"
        />
        <button type="submit" aria-label={aiAllowed ? 'Gửi câu hỏi' : 'Tìm kiếm'}><Send size={16} /></button>
      </form>
      <div className="ov-upload"><UploadButtons compact /></div>
    </div>)
}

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
  // Tài liệu kiểm soát mình chưa xác nhận đọc (admin là đối tượng chính của tài liệu Hạn chế); xác nhận xong thì tự cập nhật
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
  return { todos, failed }
}

const MORE_KEY = 'memorable.overview.more'
// Mặc định mở: người dùng thấy trang "hơi ít thông tin"; ai đã gập lại thì nhớ lựa chọn
const readMore = () => { try { return localStorage.getItem(MORE_KEY) !== '0' } catch { return true } }
const saveMore = (v: boolean) => { try { localStorage.setItem(MORE_KEY, v ? '1' : '0') } catch { /* bỏ qua */ } }

export default function AdminOverview() {
  const [days, setDays] = useState(30)
  const [reloadKey, setReloadKey] = useState(0)
  const [more, setMore] = useState(readMore)
  const { data, loading, error, reload } = useGet<Stats>('/admin/stats', { days })
  const sys = useSystemOverview(true, reloadKey)
  const { todos, failed } = useTodos(sys.data, !sys.loading, reloadKey)
  const refresh = () => { void reload(); setReloadKey((k) => k + 1) }
  // Lần tải lại lỗi thì không giữ số cũ như thể còn đúng
  const stats = error ? null : data ?? null
  const toggleMore = () => { setMore(!more); saveMore(!more) }
  return (
    <div className="hm ov">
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
      <AiPauseBanner />
      <ReleaseStageBar />
      <QuickBar />
      {error && <div className="ov-error" role="alert">{(error as ApiError).status === 403 ? 'Tài khoản này không xem được số liệu tổng quan.' : 'Chưa tải được số liệu thống kê. Các phần khác vẫn dùng được, bấm Làm mới để thử lại.'}</div>}
      <div className="ov-act">
        <TodoList todos={todos} failed={failed || (!sys.loading && !sys.data)}>
          <SystemStatusLine data={sys.data} loading={sys.loading} failed={sys.failed} />
        </TodoList>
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
            <span><b>Số liệu khác</b><small>Hoạt động gần đây, tài liệu theo trạng thái, chi phí AI theo ngày, tài liệu theo lĩnh vực</small></span>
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
      </div>
    </div>)
}
