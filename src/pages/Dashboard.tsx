import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, BookCheck, CalendarClock, ChevronRight, ClipboardCheck, Clock, FileEdit, Siren } from 'lucide-react'
import { ApiError, get } from '../lib/api'
import { can } from '../lib/permissions'
import { KPI_NAME } from './Reports'
import { num, pct } from '../lib/format'
import { fmtMinutes, type IncidentStats } from '../lib/incident'
import { ErrorBox } from '../components/shared'
import UploadButtons from '../components/drive/UploadButtons'
import MyPendingFiles from '../components/drive/MyPendingFiles'
import SystemHealth, { useSystemOverview } from '../components/SystemHealth'
import HomeChat from '../reader/HomeChat'
import { useAuth } from '../store/auth'
import CeoHome from './CeoHome'
import AdminOverview from '../components/overview/AdminOverview'
import TodoList, { type Todo } from '../components/overview/TodoList'
import { MyPathBlock } from '../components/onboarding/MyPathBlock'
import { ACK_CHANGED, myPendingAcks, type PendingAck } from '../lib/docControl'

type Tone = 'bad' | 'warn'
interface KpiVal { numerator: number; denominator: number; value: number | null; target: number }
interface Kpi { K2_search_helpful: KpiVal; K5_weekly_active_users: KpiVal; K6_fresh_owned_items: KpiVal }
interface Stats { approved: number; pending: number; overdue: number }
interface AiUse { spent_usd: number; budget_usd: number }

export const greeting = () => { const h = new Date().getHours(); return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối' }
const count = (v: number | null | undefined) => (v == null ? null : num(v))
const usd = (v: number) => `$${Number(v).toFixed(2)}`
const rate = (k: KpiVal) => (k.value == null ? null : pct(k.value))
const kpiTone = (k: KpiVal): Tone | undefined => ((k.value ?? 0) >= k.target ? undefined : 'warn')

/** Một con số nhìn nhanh, bấm để mở màn hình tương ứng. Chưa có số thì giữ nguyên chỗ để bố cục không nhảy. */
function NumTile({ to, label, value, loading, tone, note }: { to: string; label: string; value: string | null; loading: boolean; tone?: Tone; note?: string | null }) {
  return (
    <Link to={to} className={clsx('hm-num', tone)}>
      <span className="hm-num-v">{value ?? (loading ? <i className="hm-skel" aria-label="Đang tải" /> : '-')}</span>
      <span className="hm-num-l">{label}</span>
      {note && <span className="hm-num-n">{note}</span>}
    </Link>)
}

export const ReportLink = () => <Link to="/reports" className="hm-report">Xem báo cáo<ChevronRight size={16} aria-hidden /></Link>

export default function Dashboard() {
  const role = useAuth((s) => s.user)!.role
  if (can(role, 'admin')) return <AdminOverview />
  return can(role, 'executive') ? <CeoHome /> : <ManagerHome />
}

function ManagerHome() {
  const user = useAuth((s) => s.user)!
  const report = can(user.role, 'report'); const write = can(user.role, 'write'); const moderate = can(user.role, 'moderate')
  // Lãnh đạo (xem báo cáo, không soạn, không duyệt): trang chủ chỉ giữ số liệu hiệu quả; menu và quyền không đổi.
  // Vai trò lãnh đạo mới có đúng các quyền này sẽ tự vào nhánh này; bố cục nằm ở phần `leader ?` cuối tệp.
  const leader = report && !write && !moderate
  const overview = can(user.role, 'overview')
  // Người có tổng quan hệ thống: hàng tình trạng thay cho hàng số nhìn nhanh, số của "Việc cần xử lý" lấy luôn từ tổng quan
  const fromOverview = overview && !leader

  const [stats, setStats] = useState<Stats | null>(null)
  const [dueSoon, setDueSoon] = useState<number | null>(null)
  const [inc, setInc] = useState<IncidentStats | null>(null)
  const [queue, setQueue] = useState<number | null>(null)
  const [rbDrafts, setRbDrafts] = useState<number | null>(null)
  const [tasks, setTasks] = useState<number | null>(null)
  // Tài liệu kiểm soát mình chưa xác nhận đọc bản hiện hành (một dòng trong Việc cần xử lý; danh sách đầy đủ ở Việc của tôi)
  const [acks, setAcks] = useState<PendingAck[] | null>(null)
  useEffect(() => {
    const load = () => myPendingAcks().then(setAcks).catch(() => setAcks([]))
    void load()
    window.addEventListener(ACK_CHANGED, load)
    return () => window.removeEventListener(ACK_CHANGED, load)
  }, [])
  const [kpi, setKpi] = useState<Kpi | null>(null)
  const [aiUse, setAiUse] = useState<AiUse | false | null>(null) // false: không tải được, chỉ làm trống ô chi phí AI
  // Lỗi tải số liệu: báo rõ thay vì hiện như thể "chưa có dữ liệu"
  const [loadErr, setLoadErr] = useState<ApiError | string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const sys = useSystemOverview(overview, reloadKey)
  const fail = (e: unknown) => setLoadErr((cur) => cur || (e instanceof ApiError ? e : 'Không tải được số liệu trang chủ. Kiểm tra kết nối máy chủ rồi thử lại.'))

  useEffect(() => {
    setLoadErr(null)
    const total = async (q: Record<string, unknown>) => (await get<{ total: number }>('/items', { limit: 1, ...q })).total
    if (!fromOverview) get<IncidentStats>('/incidents/stats').then(setInc).catch(fail)
    if (report && !fromOverview) { setAiUse(null); get<AiUse>('/ai/usage').then(setAiUse).catch(() => setAiUse(false)) }
    if (leader) {
      get<Kpi>('/reports/kpi').then(setKpi).catch(fail)
      return
    }
    if (!fromOverview) {
      Promise.all([total({ status: 'approved' }), total({ status: 'pending' }), total({ status: 'overdue' })])
        .then(([approved, pending, overdue]) => setStats({ approved, pending, overdue })).catch(fail)
    }
    total({ freshness: 'due_soon' }).then(setDueSoon).catch(fail)
    get<unknown[]>('/reviews/tasks').then((r) => setTasks(r.length)).catch(fail)
    if (moderate && !fromOverview) get<{ total: number }>('/reviews/queue', { limit: 1 }).then((r) => setQueue(r.total)).catch(fail)
    if (write) total({ type: 'runbook', status: 'draft' }).then(setRbDrafts).catch(fail)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey])

  const backlog = sys.data?.backlog ?? null
  // Khối việc tồn không lấy được thì "Việc cần xử lý" không được đứng chờ mãi và không được báo "không tồn đọng"
  const failed = !!loadErr || (fromOverview && !sys.loading && !backlog)
  const openInc = fromOverview ? backlog?.incidents_open ?? null : inc ? inc.open + inc.investigating : null
  const mttr = inc?.last_30_days.mttr_minutes ?? null
  const prevMttr = inc?.previous_30_days?.mttr_minutes ?? null
  const trend = mttr != null && prevMttr != null && prevMttr > 0 ? (mttr - prevMttr) / prevMttr : null
  const trendText = trend == null ? null : `${trend <= 0 ? 'Nhanh hơn' : 'Chậm hơn'} ${Math.round(Math.abs(trend) * 100)}%`
  const ai = aiUse || null
  const aiRatio = ai && ai.budget_usd > 0 ? ai.spent_usd / ai.budget_usd : null
  const aiTile = <NumTile to="/reports?tab=ai" label="Chi phí AI tháng này" value={ai ? usd(ai.spent_usd) : null} loading={aiUse === null}
    tone={aiRatio != null && aiRatio >= 0.8 ? 'warn' : undefined} note={leader && aiRatio != null ? `${Math.round(aiRatio * 100)}% ngân sách` : null} />

  // Thứ tự trong mảng là thứ tự ưu tiên; việc gấp được đưa lên đầu, tối đa MAX_TODOS dòng
  const todos: Todo[] = [
    { key: 'inc', icon: <Siren size={18} />, label: 'Sự cố đang mở', value: openInc, urgent: fromOverview ? !!backlog?.incidents_unclaimed : !!inc?.open, to: '/incidents' },
    { key: 'overdue', icon: <AlertTriangle size={18} />, label: 'Quá hạn kiểm tra lại', value: (fromOverview ? backlog?.items_overdue : stats?.overdue) ?? null, urgent: true, to: '/items?freshness=overdue' },
    ...(moderate ? [{ key: 'queue', icon: <ClipboardCheck size={18} />, label: 'Chờ bạn duyệt', value: fromOverview ? backlog?.review_pending ?? null : queue, urgent: false, to: '/reviews' }] : []),
    { key: 'acks', icon: <BookCheck size={18} />, label: 'Cần xác nhận đã đọc', value: acks ? acks.length : null, urgent: false, to: acks?.length === 1 ? `/items/${acks[0].id}` : '/tasks', note: acks?.length === 1 ? acks[0].title : null },
    { key: 'tasks', icon: <CalendarClock size={18} />, label: 'Việc kiểm tra lại của tôi', value: tasks, urgent: false, to: '/tasks' },
    ...(write ? [{ key: 'rb', icon: <FileEdit size={18} />, label: 'Quy trình chưa gửi duyệt', value: rbDrafts, urgent: false, to: '/items?type=runbook&status=draft' }] : []),
    { key: 'soon', icon: <Clock size={18} />, label: 'Sắp đến hạn kiểm tra lại', value: dueSoon, urgent: false, to: '/items?freshness=due_soon' },
  ]

  return (
    <div className="hm">
      <ErrorBox error={loadErr} onRetry={() => setReloadKey((k) => k + 1)} />
      <h1 className="hm-hello">{greeting()}, {user.name.trim().split(/\s+/).slice(-1)[0] || user.name}</h1>

      {/* Lớp rd: ô hỏi dùng chung kiểu với giao diện Văn phòng */}
      {can(user.role, 'ask') && <div className="rd hm-ask"><HomeChat manager /></div>}
      {can(user.role, 'upload') && <div className="hm-upload"><UploadButtons /></div>}
      {/* Tình trạng hệ thống đứng trước danh sách tệp chờ để Admin thấy ngay, không phải cuộn */}
      {overview && <SystemHealth data={sys.data} loading={sys.loading} failed={sys.failed} onRefresh={sys.refresh} />}
      {can(user.role, 'upload') && <div className="hm-upload"><MyPendingFiles /></div>}
      {can(user.role, 'learn') && <MyPathBlock variant="admin" />}

      {leader ? (
        <section className="hm-sec">
          <h2 className="hm-h">Hiệu quả vận hành</h2>
          <div className="hm-kpis">
            <NumTile to="/incidents" label="Sự cố đang mở" value={count(openInc)} loading={!failed} />
            <NumTile to="/incidents" label="Thời gian khắc phục sự cố" value={mttr == null ? null : fmtMinutes(mttr)} loading={!failed && !inc} tone={trend != null && trend > 0 ? 'warn' : undefined} note={trendText} />
            {aiTile}
            <NumTile to="/reports" label={KPI_NAME.K5} value={kpi && rate(kpi.K5_weekly_active_users)} loading={!failed && !kpi} tone={kpi ? kpiTone(kpi.K5_weekly_active_users) : undefined} note={kpi && `Mục tiêu ${pct(kpi.K5_weekly_active_users.target)}`} />
            <NumTile to="/reports" label={KPI_NAME.K2} value={kpi && rate(kpi.K2_search_helpful)} loading={!failed && !kpi} tone={kpi ? kpiTone(kpi.K2_search_helpful) : undefined} note={kpi && `Mục tiêu ${pct(kpi.K2_search_helpful.target)}`} />
            <NumTile to="/reports?tab=fresh" label={KPI_NAME.K6} value={kpi && rate(kpi.K6_fresh_owned_items)} loading={!failed && !kpi} tone={kpi ? kpiTone(kpi.K6_fresh_owned_items) : undefined} note={kpi && `Mục tiêu ${pct(kpi.K6_fresh_owned_items.target)}`} />
          </div>
          <div className="hm-foot"><ReportLink /></div>
        </section>
      ) : (<>
        <TodoList todos={todos} failed={failed} />
        <section className="hm-sec" aria-label={fromOverview ? undefined : 'Số liệu nhìn nhanh'}>
          {!fromOverview && (
            <div className="hm-nums">
              <NumTile to="/items?status=approved" label="Tài liệu đang dùng" value={count(stats?.approved)} loading={!failed} />
              <NumTile to="/items?status=pending" label="Chờ duyệt" value={count(stats?.pending)} loading={!failed} />
              <NumTile to="/incidents" label="Sự cố đang mở" value={count(openInc)} loading={!failed} />
              {report && aiTile}
            </div>)}
          {report && (
            <div className="hm-foot">
              <ReportLink />
            </div>)}
        </section>
      </>)}
    </div>
  )
}
