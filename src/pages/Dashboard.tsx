import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, BookCheck, CalendarClock, ChevronRight, ClipboardCheck, Clock, FileEdit, Siren } from 'lucide-react'
import { ApiError, get } from '../lib/api'
import { can } from '../lib/permissions'
import { isPathReleased, useReleaseStage } from '../lib/releaseStage'
import { KPI_NAME } from './Reports'
import { num, pct } from '../lib/format'
import { greetingLine } from '../lib/greet'
import { fmtMinutes, type IncidentStats } from '../lib/incident'
import { ErrorBox } from '../components/shared'
import UploadButtons from '../components/drive/UploadButtons'
import MyPendingFiles from '../components/drive/MyPendingFiles'
import SystemHealth, { useSystemOverview } from '../components/SystemHealth'
import HomeChat from '../reader/HomeChat'
import { useAuth } from '../store/auth'
import CeoHome from './CeoHome'
import AdminOverview, { QuickBar } from '../components/overview/AdminOverview'
import TodoList, { type Todo } from '../components/overview/TodoList'
import { MyPathBlock } from '../components/onboarding/MyPathBlock'
import { type ControlledRow } from '../lib/docControl'
import { SponsorValue } from '../components/overview/HomeBlocks'
import { reviewQueueCount } from '../lib/reviewQueue'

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
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = isPathReleased('/ai', user.role, stage, adminPreview)
  const incAllowed = isPathReleased('/incidents', user.role, stage, adminPreview)
  const learnAllowed = isPathReleased('/lo-trinh', user.role, stage, adminPreview)
  const report = can(user.role, 'report') && isPathReleased('/reports', user.role, stage, adminPreview)
  const write = can(user.role, 'write'); const moderate = can(user.role, 'moderate')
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
  // Ba con số giá trị cho người bảo trợ / lãnh đạo: tài liệu chính thống, % đã đọc (nếu vai trò xem được danh mục kiểm soát)
  const [ackPct, setAckPct] = useState<number | null | false>(null)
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
    if (!fromOverview && incAllowed) get<IncidentStats>('/incidents/stats').then(setInc).catch(fail)
    if (report && !fromOverview) { setAiUse(null); get<AiUse>('/ai/usage').then(setAiUse).catch(() => setAiUse(false)) }
    if (leader) {
      get<Kpi>('/reports/kpi').then(setKpi).catch(fail)
      if (!can(user.role, 'audit')) setAckPct(false) // người bảo trợ không có quyền xem danh mục kiểm soát: không gọi (tránh 403)
      else get<{ items?: ControlledRow[] }>('/items/controlled').then((r) => {
        const v = (r.items || []).map((x) => x.ack_pct ?? x.pct).filter((x): x is number => typeof x === 'number')
        setAckPct(v.length ? v.reduce((a, b) => a + b, 0) / v.length : false)
      }).catch(() => setAckPct(false))
      return
    }
    if (!fromOverview) {
      Promise.all([total({ status: 'approved' }), total({ status: 'pending' }), total({ status: 'overdue' })])
        .then(([approved, pending, overdue]) => setStats({ approved, pending, overdue })).catch(fail)
    }
    total({ freshness: 'due_soon' }).then(setDueSoon).catch(fail)
    get<unknown[]>('/reviews/tasks').then((r) => setTasks(r.length)).catch(fail)
    if (moderate && !fromOverview) reviewQueueCount().then(setQueue).catch(fail)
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
  const allTodos: Todo[] = [
    ...(incAllowed ? [{ key: 'inc', icon: <Siren size={18} />, label: 'Sự cố đang mở', value: openInc, urgent: fromOverview ? !!backlog?.incidents_unclaimed : !!inc?.open, to: '/incidents' }] : []),
    { key: 'overdue', icon: <AlertTriangle size={18} />, label: 'Quá hạn kiểm tra lại', value: (fromOverview ? backlog?.items_overdue : stats?.overdue) ?? null, urgent: true, to: '/kho-tri-thuc?kho=all&xem=ds&freshness=overdue' },
    ...(moderate ? [{ key: 'queue', icon: <ClipboardCheck size={18} />, label: 'Chờ bạn duyệt', value: fromOverview ? backlog?.review_pending ?? null : queue, urgent: false, to: '/reviews' }] : []),
    { key: 'tasks', icon: <CalendarClock size={18} />, label: 'Việc kiểm tra lại của tôi', value: tasks, urgent: false, to: '/tasks' },
    ...(write ? [{ key: 'rb', icon: <FileEdit size={18} />, label: 'Quy trình chưa gửi duyệt', value: rbDrafts, urgent: false, to: '/kho-tri-thuc?kho=all&xem=ds&type=runbook&status=draft' }] : []),
    { key: 'soon', icon: <Clock size={18} />, label: 'Sắp đến hạn kiểm tra lại', value: dueSoon, urgent: false, to: '/kho-tri-thuc?kho=all&xem=ds&freshness=due_soon' },
  ]
  const todos = allTodos.filter((t) => isPathReleased(t.to, user.role, stage, adminPreview))

  return (
    <div className={clsx('hm', moderate && !leader && 'adm-ui adm-w-read')}>
      <ErrorBox error={loadErr} onRetry={() => setReloadKey((k) => k + 1)} />
      <h1 className="hm-hello">{greetingLine(user.name)}</h1>

      {/* Ở Cấp độ 2+ hiện khung Hỏi đáp AI; ở Cấp độ 1 hiện thanh Tìm kiếm tài liệu & Tải tệp chuẩn */}
      {can(user.role, 'ask') && aiAllowed ? (
        <>
          <div className="rd hm-ask"><HomeChat manager /></div>
          {can(user.role, 'upload') && <div className="hm-upload"><UploadButtons /></div>}
        </>
      ) : (
        <QuickBar />
      )}
      {/* Tình trạng hệ thống đứng trước danh sách tệp chờ để Admin thấy ngay, không phải cuộn */}
      {overview && <SystemHealth data={sys.data} loading={sys.loading} failed={sys.failed} onRefresh={sys.refresh} />}
      {can(user.role, 'upload') && <div className="hm-upload"><MyPendingFiles /></div>}
      {can(user.role, 'learn') && learnAllowed && <MyPathBlock variant="admin" />}

      {leader && <SponsorValue />}
      {leader ? (
        <section className="hm-sec">
          <h2 className="hm-h">Hiệu quả vận hành</h2>
          <div className="hm-kpis">
            {ackPct !== false && <NumTile to="/tai-lieu-kiem-soat" label="Tài liệu bắt buộc đọc đã ký" value={ackPct === null ? null : pct(ackPct / 100)} loading={!failed && ackPct === null} />}
            {incAllowed && <NumTile to="/incidents" label="Sự cố đang mở" value={count(openInc)} loading={!failed} />}
            {incAllowed && <NumTile to="/incidents" label="Thời gian khắc phục sự cố" value={mttr == null ? null : fmtMinutes(mttr)} loading={!failed && !inc} tone={trend != null && trend > 0 ? 'warn' : undefined} note={trendText} />}
            {aiAllowed && aiTile}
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
              <NumTile to="/kho-tri-thuc?kho=all&xem=ds&status=approved" label={moderate ? 'Đang dùng trong phạm vi của bạn' : 'Tài liệu đang dùng'} value={count(stats ? stats.approved + stats.overdue : undefined)} loading={!failed} />
              <NumTile to={moderate ? '/reviews' : '/kho-tri-thuc?kho=all&xem=ds&status=pending'} label="Chờ duyệt" value={count(moderate ? queue : stats?.pending)} loading={!failed} />
              {incAllowed && <NumTile to="/incidents" label="Sự cố đang mở" value={count(openInc)} loading={!failed} />}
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
