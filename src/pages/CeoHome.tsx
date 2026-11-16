// Trang chủ của Giám đốc trả lời một câu: hôm nay và tuần này tôi cần quyết gì.
// Bố cục giống Tổng quan Admin (không có dòng tiêu đề, vào thẳng việc): Bản tin sáng (1-2 việc quan trọng nhất); ô hỏi Trợ lý và nút tải lên;
// khối "Cần chú ý" (kèm tệp chờ xác nhận bên phải); việc cần quyết khác (không lặp việc đã nêu ở Bản tin sáng); bốn con số; Cố vấn gọn.
// Lỗi hệ thống chỉ là một dòng nhỏ trong khối Cần chú ý.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, BookCheck, ClipboardCheck, Clock, FileCheck2, HeartPulse, KeyRound, Megaphone, MessagesSquare, Newspaper, Repeat, Send, ShieldAlert, Sparkles } from 'lucide-react'
import { useGet } from '../lib/api'
import { num } from '../lib/format'
import { useSystemOverview, type Overview } from '../components/SystemHealth'
import MyPendingFiles from '../components/drive/MyPendingFiles'
import TodoList, { type Todo } from '../components/overview/TodoList'
import { QuickBar } from '../components/overview/AdminOverview'
import CeoAsk from '../components/ceo/CeoAsk'
import MorningBrief, { type MorningItem } from '../components/ceo/MorningBrief'
import { ChartSkeleton } from '../components/overview/charts'
import { BriefError, CeoFoot, CeoTile, Move, moneyShort, NoData, useBrief } from '../components/ceo/parts'
import { useDirectiveDialog } from '../components/ceo/DirectiveDialog'
import Advisor from '../components/ceo/Advisor'
import { SlowDepartments, StrengthsWeaknesses } from '../components/ceo/Departments'
import Trends from '../components/ceo/Trends'
import { Ongoing, RecentResearch } from '../components/ceo/Ongoing'
import { AgentLine, KnowledgeStoreCard } from '../components/overview/HomeBlocks'
import type { WeeklyResponse } from '../components/ceo/weekly/types'
import type { Brief, DirectivePreset, HomeFigures, Level } from '../components/ceo/types'
import { ACK_CHANGED, myPendingAcks, type PendingAck } from '../lib/docControl'
import { isPathReleased, useReleaseStage, type ReleaseStage } from '../lib/releaseStage'

const LEVEL: Record<Level, string> = { high: 'Ưu tiên cao', medium: 'Nên xử lý', low: 'Theo dõi' }

const presetKey = (p?: DirectivePreset | null) => (p?.source_type ? `${p.source_type}:${p.source_ref ?? ''}` : '')

function Decisions({ b, loading, onAssign, skip }: { b: Brief | null; loading: boolean; onAssign: (p: DirectivePreset) => void; skip: Set<string> }) {
  const rows = b?.decisions?.filter((d) => !skip.has(presetKey(d.directive)))
  return (
    <section className="hm-sec ceo-dec-sec">
      <h2 className="hm-h">Việc cần quyết</h2>
      {!b && loading ? <div className="ceo-decisions" aria-hidden>{[0, 1, 2].map((i) => <ChartSkeleton key={i} height={150} />)}</div>
        : !rows ? <p className="ceo-none"><NoData /></p>
        : !rows.length ? <p className="ceo-none">{b?.key_people?.live_documents === 0 ? 'Kho chưa có tài liệu đã xuất bản nên chưa đủ dữ liệu để đề xuất.' : 'Tuần này chưa có việc cần quyết.'}</p>
        : (
          <div className="ceo-decisions">
            {rows.slice(0, 3).map((d) => (
              <article key={d.key} className={clsx('ceo-dec', d.level)}>
                <span className="ceo-dec-lv">{LEVEL[d.level]}</span>
                <h3>{d.title}</h3>
                <p>{d.why}</p>
                <div className="ceo-dec-act">
                  <button type="button" className="btn sm" onClick={() => onAssign(d.directive)}><Send size={14} />Giao việc</button>
                  <Link to={d.to} className="ov-link">Xem chi tiết</Link>
                </div>
              </article>))}
          </div>)}
    </section>)
}

/** Giờ tiết kiệm của kỳ trước, tính đúng như máy chủ (số câu × phút mỗi câu, làm tròn 1 chữ số). */
const prevHours = (b: Brief | null) => {
  const v = b?.value
  const q = v?.prev?.questions_answered
  return v && q != null ? Number(((q * v.assumptions.minutes_per_answer) / 60).toFixed(1)) : null
}

function Tiles({ b, loading, stage, figures }: { b: Brief | null; loading: boolean; stage: ReleaseStage; figures: HomeFigures | null }) {
  const h = b?.health; const v = b?.value; const k = b?.key_people; const dr = b?.directives
  // Số lĩnh vực phụ thuộc một người lấy đúng từ danh sách sẽ mở ra khi bấm, nên hai bên luôn khớp
  const risk = figures ? figures.sole_owner.count : k && k.live_documents > 0 ? k.spaces_at_risk.length : null
  const ph = prevHours(b)
  const hoursBy = v?.hours_saved == null || ph == null ? null : Number((v.hours_saved - ph).toFixed(1))
  return (
    <div className="ceo-tiles">
      <CeoTile to={stage >= 2 ? '/tri-thuc?tab=suc-khoe' : '/dieu-hanh'} icon={<HeartPulse size={18} />} label="Sức khỏe tri thức" loading={loading}
        value={h?.score == null ? null : <>{num(h.score)}<small>/100</small></>} tone={h?.band === 'poor' ? 'bad' : h?.band === 'fair' ? 'warn' : undefined}
        note={h?.score == null ? null : <>{h.explain?.text ? <span className="hs-explain">{h.explain.text}</span> : h.delta_7d != null ? <Move by={h.delta_7d} text="điểm so với 7 ngày trước" /> : null}</>} />
      {stage >= 2 ? (
        <CeoTile to="/tri-thuc?tab=gia-tri" icon={<Clock size={18} />} label={`Giờ tiết kiệm trong ${b?.days ?? 30} ngày`} basis="estimated" loading={loading}
          value={v?.hours_saved == null ? null : <>{num(v.hours_saved, 1)}<small> giờ</small></>}
          note={hoursBy != null ? <Move by={hoursBy} text="giờ so với kỳ trước" /> : v?.value_vnd == null ? null : `Tương đương ${moneyShort(v.value_vnd)}`} />
      ) : (
        <CeoTile to="/tai-lieu-kiem-soat" icon={<FileCheck2 size={18} />} label="Tài liệu đã xuất bản" loading={loading}
          value={k?.live_documents == null ? null : num(k.live_documents)}
          note="Bấm để xem tuân thủ Tài liệu kiểm soát" />
      )}
      <CeoTile to="/dieu-hanh/chi-tiet/sole" icon={<KeyRound size={18} />} label="Lĩnh vực phụ thuộc một người" loading={loading}
        value={risk == null ? null : num(risk)} tone={risk ? 'bad' : undefined}
        note={risk == null ? null : risk ? 'Nghỉ một người là mất tài liệu' : 'Mỗi lĩnh vực có từ hai người giữ'} />
      <CeoTile to="/chi-dao" icon={<Megaphone size={18} />} label="Chỉ đạo đang mở" loading={loading}
        value={dr ? num(dr.open) : null} tone={dr?.overdue ? 'bad' : undefined}
        note={dr ? (dr.overdue ? <span className="ov-delta bad">{num(dr.overdue)} quá hạn</span> : `Xong ${num(dr.done_30d)} việc trong 30 ngày`) : null} />
    </div>)
}

/** Một dòng nhỏ cuối khối "Cần chú ý" khi hệ thống có lỗi thật (việc của Admin, Giám đốc chỉ cần biết); ổn định thì không hiện. */
function SystemNote({ data }: { data: Overview | null }) {
  if (!data) return null
  const issues = [
    data.server && !data.server.db_ok ? 'không đọc được dữ liệu' : '',
    data.ingest?.failed ? `${num(data.ingest.failed)} tệp đọc lỗi` : '',
    data.backlog?.incidents_unclaimed ? `${num(data.backlog.incidents_unclaimed)} sự cố chưa ai nhận` : '',
  ].filter(Boolean)
  if (!issues.length) return null
  return (
    <p className="sys-line warn" role="status">
      <i className="sys-dot" aria-hidden /><b>Hệ thống cần Admin xem</b><span>{issues.join(', ')}</span>
      <Link className="ov-link" to="/dieu-hanh">Xem chi tiết</Link>
    </p>)
}

/** Các việc đang chờ Giám đốc, gom về một khối giống trang Admin thay cho nhiều dải thông báo xếp chồng. */
/** Số đề xuất AI chờ duyệt từ GET /ai-actions?status=pending; máy chủ chưa có API này thì coi như 0. */
// Mảng gồm cả việc chính Giám đốc yêu cầu: chỉ đếm việc Giám đốc duyệt được (can_approve)
const countOf = (d: unknown): number => {
  if (Array.isArray(d)) return d.filter((x) => (x as { can_approve?: boolean })?.can_approve !== false).length
  const o = (d ?? {}) as Record<string, unknown>
  for (const k of ['rows', 'items', 'actions', 'data']) if (Array.isArray(o[k])) return (o[k] as unknown[]).length
  return typeof o.total === 'number' ? o.total : 0
}

function useCeoTodos(b: Brief | null, briefFailed: boolean, stage: ReleaseStage, sysData: Overview | null) {
  const weekly = useGet<WeeklyResponse>('/executive/weekly')
  const aiq = useGet<unknown>('/ai-actions', { status: 'pending' })
  const gaps = useGet<{ new: number; asks_7d: number }>('/knowledge-gaps/summary')
  const [acks, setAcks] = useState<number | null>(null)
  useEffect(() => {
    const load = () => myPendingAcks().then((r: PendingAck[]) => setAcks(r.length)).catch(() => setAcks(0))
    void load()
    window.addEventListener(ACK_CHANGED, load)
    return () => window.removeEventListener(ACK_CHANGED, load)
  }, [])
  const w = weekly.data
  const wDone = !!w || !!weekly.error
  const p = w?.pulse
  const dr = b?.directives
  const backlog = sysData?.backlog
  const allTodos: Todo[] = [
    { key: 'overdue', icon: <Megaphone size={18} />, label: 'Chỉ đạo quá hạn', value: dr ? dr.overdue : briefFailed ? 0 : null, urgent: true, to: '/chi-dao' },
    { key: 'items-overdue', icon: <AlertTriangle size={18} />, label: 'Tài liệu quá hạn rà soát', value: backlog ? backlog.items_overdue : null, urgent: true, to: '/kho-tri-thuc?kho=all&xem=ds&freshness=overdue' },
    { key: 'review-pending', icon: <ClipboardCheck size={18} />, label: 'Tài liệu chờ các bộ phận duyệt', value: backlog ? backlog.review_pending : null, urgent: false, to: '/kho-tri-thuc?kho=all&xem=ds&status=pending' },
    { key: 'risks', icon: <ShieldAlert size={18} />, label: 'Rủi ro lớn trong bản tin tuần', value: w ? w.brief.risks.length : wDone ? 0 : null, urgent: false, to: '/ban-tin' },
    { key: 'ask', icon: <MessagesSquare size={18} />, label: 'Câu hỏi chờ người biết trả lời', value: p ? p.questions_open : wDone ? 0 : null, urgent: false, to: '/hoi-nguoi-biet' },
    { key: 'gaps', icon: <MessagesSquare size={18} />, label: 'Câu hỏi chưa có đáp án', value: gaps.data ? gaps.data.new : gaps.error ? 0 : null, urgent: false, to: '/cau-hoi-chua-co-dap-an', note: gaps.data?.asks_7d ? `${num(gaps.data.asks_7d)} lượt hỏi 7 ngày` : null },
    { key: 'repeat', icon: <Repeat size={18} />, label: 'Sự cố lặp lại trong 90 ngày', value: p ? p.repeat_incidents_90d : wDone ? 0 : null, urgent: false, to: '/incidents?tab=bai-hoc' },
    { key: 'ai', icon: <Sparkles size={18} />, label: 'AI đề xuất chờ bạn duyệt', value: aiq.data !== undefined ? countOf(aiq.data) : aiq.error ? 0 : null, urgent: false, to: '/ai-de-xuat' },
  ]
  const todos = allTodos.filter((t) => isPathReleased(t.to, 'ceo', stage, null))
  return { todos, failed: briefFailed && !!weekly.error, weekLabel: stage >= 2 && w ? `Bản tin ${w.label.replace(/^T/, 't')}` : null, reload: weekly.reload }
}

export default function CeoHome() {
  const stage = useReleaseStage((s) => s.stage)
  const { brief, loading, error, reload } = useBrief(30)
  const sys = useSystemOverview(true, 0)
  const dialog = useDirectiveDialog(() => void reload())
  const figures = useGet<HomeFigures>('/executive/home-figures')
  const { todos, failed, weekLabel } = useCeoTodos(brief, !!error, stage, sys.data)
  // Việc đã nêu ở Bản tin sáng thì không lặp lại ở khối Việc cần quyết
  const [shown, setShown] = useState<Set<string>>(() => new Set())
  const onMorning = (items: MorningItem[]) => setShown(new Set(items.map((i) => presetKey(i.directive)).filter(Boolean)))
  const rest = brief?.decisions?.filter((d) => !shown.has(presetKey(d.directive)) && isPathReleased(d.to, 'ceo', stage, null))
  const hasDecisions = !!rest?.length || (!brief && loading)
  return (
    <div className="hm ov ceo">
      <h1 className="sr-only">Tổng quan điều hành</h1>
      {stage >= 2 && <MorningBrief onAssign={dialog.open} onLoaded={onMorning} />}
      {stage >= 2 ? <CeoAsk /> : <QuickBar />}
      <BriefError error={error} />
      <div className="ov-act">
        <TodoList title="Cần chú ý" todos={todos} failed={failed}>
          {weekLabel && <p className="sys-line"><Newspaper size={15} aria-hidden /><span>{weekLabel}</span><Link className="ov-link" to="/ban-tin">Đọc bản tin</Link></p>}
          <SystemNote data={sys.data} />
        </TodoList>
        <div className="ov-mine"><MyPendingFiles /></div>
      </div>
      <div className={clsx('ov-body', loading && brief && 'stale')} aria-busy={loading}>
        {hasDecisions && <Decisions b={brief ? { ...brief, decisions: rest ?? [] } : null} loading={loading} onAssign={dialog.open} skip={shown} />}
        <Tiles b={brief} loading={loading} stage={stage} figures={figures.data ?? null} />
        <SlowDepartments />
        <StrengthsWeaknesses onAssign={dialog.open} />
        <KnowledgeStoreCard role="ceo" liveDocs={brief?.key_people?.live_documents} loadingDocs={loading} figures={figures.data ?? null} />
        {stage >= 2 && <Ongoing />}
        {stage >= 2 && <Trends />}
        {stage >= 2 && <RecentResearch />}
        {stage >= 2 && <Advisor limit={2} more ask={false} />}
        {stage >= 3 && <AgentLine />}
        <CeoFoot>
          {stage === 1
            ? 'Số đếm trực tiếp từ dữ liệu thực tế của Kho tri thức, tiến độ duyệt bài của các phòng ban và danh mục Tài liệu kiểm soát.'
            : undefined}
        </CeoFoot>
      </div>
      {dialog.el}
    </div>)
}
