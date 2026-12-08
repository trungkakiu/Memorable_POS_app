// Trang chủ của Giám đốc trả lời một câu: hôm nay và tuần này tôi cần quyết gì.
// Bố cục giống Tổng quan Admin (không có dòng tiêu đề, vào thẳng việc): Bản tin sáng (1-2 việc quan trọng nhất); ô hỏi Trợ lý và nút tải lên;
// khối "Cần chú ý" (kèm tệp chờ xác nhận bên phải); việc cần quyết khác (không lặp việc đã nêu ở Bản tin sáng); bốn con số; Cố vấn gọn.
// Lỗi hệ thống chỉ là một dòng nhỏ trong khối Cần chú ý.
import { INCIDENTS_ENABLED } from '../lib/releaseStage'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { AlertTriangle, BookCheck, ShieldCheck, ClipboardCheck, Clock, FileCheck2, HeartPulse, KeyRound, Megaphone, MessagesSquare, Newspaper, Repeat, Send, ShieldAlert, Sparkles } from 'lucide-react'
import { useGet } from '../lib/api'
import { num } from '../lib/format'
import { trend } from '../lib/trend'
import { useSystemOverview, type Overview } from '../components/SystemHealth'
import MyPendingFiles from '../components/drive/MyPendingFiles'
import TodoList, { type Todo } from '../components/overview/TodoList'
import { AskHero } from '../components/overview/AskHero'
import FlowOverview from '../components/overview/FlowOverview'
import MorningBrief, { type MorningItem } from '../components/ceo/MorningBrief'
import { ChartSkeleton } from '../components/overview/charts'
import { BriefError, CeoFoot, CeoTile, Move, moneyShort, NoData, useBrief } from '../components/ceo/parts'
import { useDirectiveDialog } from '../components/ceo/DirectiveDialog'
import Advisor from '../components/ceo/Advisor'
import AiCostCard, { AiCostTile } from '../components/ceo/AiCostCard'
import { askAdminItem, useAskAdmin } from '../components/ceo/AskAdmin'
import { CeoMore } from '../components/ceo/CeoMore'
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
  const ask = useAskAdmin((rows ?? []).slice(0, 3).map((d) => d.key))
  return (
    <section className="hm-sec ceo-dec-sec adm-sec">
      <h2 className="hm-h">Việc cần quyết</h2>
      {!b && loading ? <div className="ceo-decisions" aria-hidden>{[0, 1, 2].map((i) => <ChartSkeleton key={i} height={150} />)}</div>
        : !rows ? <p className="ceo-none"><NoData /></p>
        : !rows.length ? <p className="ceo-none">{b?.key_people?.live_documents === 0 ? 'Kho chưa có tài liệu đã xuất bản nên chưa đủ dữ liệu để đề xuất.' : 'Tuần này chưa có việc cần quyết.'}</p>
        : (
          <div className={clsx('ceo-decisions', `n${Math.min(rows.length, 3)}`)}>
            {rows.slice(0, 3).map((d) => (
              <article key={d.key} className={clsx('ceo-dec', d.level)}>
                <span className="ceo-dec-lv">{LEVEL[d.level]}</span>
                <h3>{d.title}</h3>
                <p>{d.why}</p>
                <div className="ceo-dec-act">
                  <button type="button" className="btn sm" onClick={() => onAssign(d.directive)}><Send size={14} />Giao việc</button>
                  <Link to={d.to} className="ov-link">Xem chi tiết</Link>
                  <CeoMore items={[askAdminItem(ask, { key: d.key, title: d.title, detail: d.why, to: d.to })]} />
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

/** Độ tin cậy kho: % tài liệu còn trong hạn rà soát; bấm ra danh sách tài liệu quá hạn. Xu hướng 7 ngày chỉ hiện khi đã có mốc hợp lệ. */
function TrustTile({ figures, loading }: { figures: HomeFigures | null; loading: boolean }) {
  const t = figures?.trust
  const pct = t?.pct ?? null
  const d = figures?.trends?.trust_pct?.delta
  const tr = d == null ? null : trend(d, { epsilon: 0.5 })
  return (
    <CeoTile to="/kho-tri-thuc?kho=all&xem=ds&freshness=overdue" icon={<ShieldCheck size={18} />} label="Độ tin cậy kho" loading={loading && !figures}
      tip="Phần trăm tài liệu đã xuất bản còn trong hạn rà soát. Bấm để xem tài liệu quá hạn."
      value={pct == null ? null : <>{num(pct)}<small>%</small></>} tone={pct == null ? undefined : pct < 50 ? 'bad' : pct < 80 ? 'warn' : undefined}
      note={t && pct != null ? (
        <>
          {tr && d != null && <span className={clsx('ov-delta', tr.cls)}>{d ? `${d > 0 ? '▲ +' : '▼ -'}${num(Math.abs(d), 1)} điểm so 7 ngày` : 'Không đổi so 7 ngày'}</span>}
          {tr && ' · '}{t.overdue ? `${num(t.overdue)} quá hạn` : 'Không có quá hạn'}
        </>) : null} />)
}

function Tiles({ b, loading, stage, figures }: { b: Brief | null; loading: boolean; stage: ReleaseStage; figures: HomeFigures | null }) {
  const h = b?.health; const v = b?.value; const k = b?.key_people; const dr = b?.directives
  // Số lĩnh vực phụ thuộc một người lấy đúng từ danh sách sẽ mở ra khi bấm, nên hai bên luôn khớp
  const risk = figures ? figures.sole_owner.count : k && k.live_documents > 0 ? k.spaces_at_risk.length : null
  const ph = prevHours(b)
  const hoursBy = v?.hours_saved == null || ph == null ? null : Number((v.hours_saved - ph).toFixed(1))
  return (
    <div className="ceo-tiles five adm-kpi-grid c6">
      <CeoTile to={stage >= 2 ? '/tri-thuc?tab=suc-khoe' : '/dieu-hanh/chi-tiet/suc-khoe'} icon={<HeartPulse size={18} />} label="Sức khỏe tri thức" loading={loading} tip={h?.explain?.text ?? undefined}
        value={h?.score == null ? null : <>{num(h.score)}<small>/100</small></>} tone={h?.band === 'poor' ? 'bad' : h?.band === 'fair' ? 'warn' : undefined}
        note={h?.score == null || h.delta_7d == null ? null : <Move compact by={h.delta_7d} text="so 7 ngày" />} />
      {stage >= 2 ? (
        <CeoTile to="/tri-thuc?tab=gia-tri" icon={<Clock size={18} />} label="Giờ tiết kiệm" tip={`Ước tính trong ${b?.days ?? 30} ngày`} basis="estimated" loading={loading}
          value={v?.hours_saved == null ? null : <>{num(v.hours_saved, 1)}<small> giờ</small></>}
          note={hoursBy != null ? <Move compact by={hoursBy} text="giờ so kỳ trước" /> : v?.value_vnd == null ? null : `≈ ${moneyShort(v.value_vnd)}`} />
      ) : (
        <CeoTile to="/tai-lieu-kiem-soat" icon={<FileCheck2 size={18} />} label="Tài liệu xuất bản" tip="Bấm để xem tuân thủ Tài liệu kiểm soát" loading={loading}
          value={k?.live_documents == null ? null : num(k.live_documents)} />
      )}
      <TrustTile figures={figures} loading={loading} />
      <CeoTile to="/dieu-hanh/chi-tiet/sole" icon={<KeyRound size={18} />} label="Phụ thuộc 1 người" tip={risk ? 'Lĩnh vực chỉ một người giữ tài liệu: nghỉ một người là mất tài liệu' : 'Mỗi lĩnh vực có từ hai người giữ'} loading={loading}
        value={risk == null ? null : num(risk)} tone={risk ? 'bad' : undefined}
        note={risk == null || !figures?.trends?.sole_owner ? null : <Move compact by={figures.trends.sole_owner.delta} upGood={false} text="so 7 ngày" />} />
      <CeoTile to="/chi-dao" icon={<Megaphone size={18} />} label="Chỉ đạo đang mở" loading={loading}
        value={dr ? num(dr.open) : null} tone={dr?.overdue ? 'bad' : undefined}
        note={dr ? (dr.overdue ? <span className="ov-delta adm-tr warn">{num(dr.overdue)} quá hạn</span> : `Xong ${num(dr.done_30d)}/30 ngày`) : null} />
      <AiCostTile />
    </div>)
}

/** Một dòng nhỏ cuối khối "Cần chú ý" khi hệ thống có lỗi thật (việc của Admin, Giám đốc chỉ cần biết); ổn định thì không hiện. */
function SystemNote({ data }: { data: Overview | null }) {
  if (!data) return null
  const issues = [
    data.server && !data.server.db_ok ? 'không đọc được dữ liệu' : '',
    data.ingest?.failed ? `${num(data.ingest.failed)} tệp đọc lỗi` : '',
    INCIDENTS_ENABLED && data.backlog?.incidents_unclaimed ? `${num(data.backlog.incidents_unclaimed)} sự cố chưa ai nhận` : '',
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
    ...(INCIDENTS_ENABLED ? [{ key: 'repeat', icon: <Repeat size={18} />, label: 'Sự cố lặp lại trong 90 ngày', value: p ? p.repeat_incidents_90d : wDone ? 0 : null, urgent: false, to: '/incidents?tab=bai-hoc' }] : []),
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
    <div className="hm ov ceo adm-ui adm-ceo">
      <h1 className="sr-only">Tổng quan điều hành</h1>
      <FlowOverview readOnly />
      <AskHero big exec={stage >= 2} />
      {stage >= 2 && <MorningBrief onAssign={dialog.open} onLoaded={onMorning} />}
      <BriefError error={error} />
      <Tiles b={brief} loading={loading} stage={stage} figures={figures.data ?? null} />
      <div className="ov-act adm-pair-start">
        <div className="ov-col">
          <TodoList title="Cần chú ý" todos={todos} failed={failed}>
            {weekLabel && <p className="sys-line"><Newspaper size={15} aria-hidden /><span>{weekLabel}</span><Link className="ov-link" to="/ban-tin">Đọc bản tin</Link></p>}
            <SystemNote data={sys.data} />
          </TodoList>
          <div className="ov-mine"><MyPendingFiles /></div>
        </div>
        <SlowDepartments />
      </div>
      <div className={clsx('ov-body', loading && brief && 'stale')} aria-busy={loading}>
        {hasDecisions && <Decisions b={brief ? { ...brief, decisions: rest ?? [] } : null} loading={loading} onAssign={dialog.open} skip={shown} />}
        <StrengthsWeaknesses onAssign={dialog.open} />
        <KnowledgeStoreCard role="ceo" liveDocs={brief?.key_people?.live_documents} loadingDocs={loading} figures={figures.data ?? null} />
        {stage >= 2 && <Ongoing />}
        {stage >= 2 && <Trends />}
        {stage >= 2 && <RecentResearch />}
        {stage >= 2 && <Advisor limit={2} more ask={false} />}
        {stage >= 3 && <AgentLine />}
        <AiCostCard />
        <CeoFoot>
          {stage === 1
            ? 'Số đếm trực tiếp từ dữ liệu thực tế của Kho tri thức, tiến độ duyệt bài của các phòng ban và danh mục Tài liệu kiểm soát.'
            : undefined}
        </CeoFoot>
      </div>
      {dialog.el}
    </div>)
}
