// Luồng tri thức: ai góp, ai dùng, chỗ nào thiếu, chủ đề nào đang vướng và ai có thể giúp. Chỉ chủ đề, không có nội dung câu hỏi.
// Phần vướng hiện theo chủ đề trước; tên người chỉ hiện khi mở chi tiết, để trang không thành bảng theo dõi từng người.
import { ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { ChevronDown, ChevronRight, HandHelping, Send } from 'lucide-react'
import { useGet } from '../../lib/api'
import { num } from '../../lib/format'
import { ago } from '../../lib/incident'
import { Card, ChartSkeleton } from '../../components/overview/charts'
import { BandBar, BriefError, CeoFoot, CeoHead, NoData } from '../../components/ceo/parts'
import { useDirectiveDialog } from '../../components/ceo/DirectiveDialog'
import Advisor from '../../components/ceo/Advisor'
import type { DirectivePreset, FlowContributor, FlowQuestions, FlowLearner, FlowSpace, FlowState, FlowStuck, FlowTotals, KnowledgeFlow } from '../../components/ceo/types'

const STATE_L: Record<FlowState, string> = { shortage: 'Thiếu', unused: 'Ít dùng', balanced: 'Cân bằng' }
const ORDER: FlowState[] = ['shortage', 'unused', 'balanced']
const pct = (v: number, max: number) => (v <= 0 || max <= 0 ? 0 : Math.max(2, (v / max) * 100))
const SHOW = 8

/** Khối trống chỉ một dòng chữ, không chiếm khung lớn. */
const None = ({ children }: { children: ReactNode }) => <p className="fl-none">{children}</p>

// ---- Dòng chảy: một thẻ, ba nhóm, sáu con số
function Metric({ label, value, unit, tone, children }: { label: string; value: number | null | undefined; unit?: string; tone?: string; children?: ReactNode }) {
  return (
    <div className={clsx('fl-m', value != null && tone)}>
      <span className="fl-m-l">{label}</span>
      {value == null ? <NoData /> : <b>{num(value)}{unit && <small>{unit}</small>}</b>}
      {children}
    </div>)
}

function Flow({ t, pending, days }: { t: FlowTotals; pending: number | null; days: number }) {
  const extra = [t.level_blocked ? `${num(t.level_blocked)} lần vượt cấp` : '', pending ? `${num(pending)} yêu cầu chờ duyệt` : ''].filter(Boolean).join(' · ')
  return (
    <Card title={`Trong ${days} ngày`} className="fl-flow-card">
      <div className="fl-flow">
        <section className="fl-stage">
          <h3>Góp tri thức</h3>
          <div className="fl-ms">
            <Metric label="Người đóng góp" value={t.contributors} />
            <Metric label="Tài liệu mới" value={t.new_documents} />
          </div>
        </section>
        <section className="fl-stage">
          <h3>Dùng tri thức</h3>
          <div className="fl-ms">
            <Metric label="Người tìm hiểu" value={t.learners} />
            <Metric label="Lượt xem" value={t.views}>{t.questions != null && <small className="fl-m-n">{num(t.questions)} câu hỏi</small>}</Metric>
          </div>
        </section>
        <section className="fl-stage">
          <h3>Kết quả</h3>
          <div className="fl-ms">
            <Metric label="Trả lời được" value={t.answered_pct} unit="%" tone={t.answered_pct != null && t.answered_pct < 60 ? 'bad' : undefined}>
              {t.answered_pct != null && <BandBar value={t.answered_pct} label={`Trả lời được ${t.answered_pct}%`} />}
            </Metric>
            <Metric label="Người đang vướng" value={t.stuck_people} tone={t.stuck_people ? 'bad' : undefined}>{extra && <small className="fl-m-n">{extra}</small>}</Metric>
          </div>
        </section>
      </div>
    </Card>)
}

// ---- Cung và cầu: trái là tài liệu, phải là xem và hỏi, phần đỏ là chỗ chưa trả lời được. Ba màu.
function SpaceRow({ s, maxLive, maxDemand, onAssign }: { s: FlowSpace; maxLive: number; maxDemand: number; onAssign: (s: FlowSpace) => void }) {
  const miss = s.failed + s.blocked
  const asked = Math.max(s.questions, miss)
  const demand = s.views + asked
  return (
    <li className={clsx('fl-sd', s.state)}>
      <div className="fl-sd-t">
        <b title={s.name}>{s.name}</b>
        {s.state === 'shortage' ? <span className="ceo-tag poor">{STATE_L.shortage}</span> : <span className="fl-sd-st">{STATE_L[s.state]}</span>}
        {miss > 0 && <span className="fl-sd-miss">{num(miss)}/{num(asked)} câu chưa trả lời được</span>}
        {s.state !== 'balanced' && <button type="button" className="ov-link fl-sd-a" onClick={() => onAssign(s)}><Send size={13} aria-hidden />Giao việc</button>}
      </div>
      <div className="fl-sd-b" role="img" aria-label={`${num(s.live)} tài liệu, ${num(s.supply)} mới. ${num(s.views)} lượt xem, ${num(s.questions)} câu hỏi, ${num(miss)} câu chưa trả lời được.`}>
        <span className="fl-side left">
          <em>{num(s.live)}</em>
          <i className="live" style={{ width: `${pct(s.live, maxLive) * 0.85}%` }} />
        </span>
        <span className="fl-axis" aria-hidden />
        <span className="fl-side">
          <i className="use" style={{ width: `${pct(demand - miss, maxDemand) * 0.85}%` }} />
          <i className="miss" style={{ width: `${pct(miss, maxDemand) * 0.85}%` }} />
          <em>{num(demand)}</em>
        </span>
      </div>
    </li>)
}

const Key = ({ c, children }: { c: string; children: ReactNode }) => <span className="fl-key"><i className={c} aria-hidden />{children}</span>

function SupplyDemand({ rows, onAssign }: { rows: FlowSpace[] | null; onAssign: (s: FlowSpace) => void }) {
  const [all, setAll] = useState(false)
  const sorted = [...(rows ?? [])].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || (b.failed + b.blocked) - (a.failed + a.blocked) || (b.views + b.questions) - (a.views + a.questions))
  const shown = all ? sorted : sorted.slice(0, SHOW)
  const maxLive = Math.max(1, ...sorted.map((s) => s.live))
  const maxDemand = Math.max(1, ...sorted.map((s) => s.views + Math.max(s.questions, s.failed + s.blocked)))
  const short = sorted.filter((s) => s.state === 'shortage').length
  return (
    <Card title="Cung và cầu theo lĩnh vực" aside={short ? <span className="fl-sd-miss">{num(short)} lĩnh vực thiếu tài liệu</span> : null} className="fl-card-sd">
      {!rows ? <None><NoData /></None> : !rows.length ? <None>Chưa có lĩnh vực nào có tài liệu hoặc hoạt động trong kỳ này.</None> : (<>
        <div className="fl-axis-l" aria-hidden><span>Tài liệu</span><span>Xem và hỏi</span></div>
        <ul className="fl-sds">{shown.map((s) => <SpaceRow key={s.space_id} s={s} maxLive={maxLive} maxDemand={maxDemand} onAssign={onAssign} />)}</ul>
        {sorted.length > SHOW && <button type="button" className="ov-link fl-more" onClick={() => setAll(!all)}>{all ? 'Thu gọn' : `Xem thêm ${num(sorted.length - SHOW)} lĩnh vực`}</button>}
        <div className="fl-keys"><Key c="live">Tài liệu</Key><Key c="use">Xem và hỏi</Key><Key c="miss">Chưa trả lời được</Key></div>
      </>)}
    </Card>)
}

// ---- Chủ đề đang vướng: gộp theo lĩnh vực, tên người chỉ khi mở chi tiết
const SIGNALS: { k: keyof FlowStuck['signals']; l: string }[] = [
  { k: 'ask_fail', l: 'lần hỏi chưa ra' },
  { k: 'search_empty', l: 'lần tìm không thấy' },
  { k: 'bad_feedback', l: 'lần đánh giá chưa hữu ích' },
  { k: 'level_blocked', l: 'lần vượt cấp' },
]
interface Topic { key: string; space_id: number | null; space: string; people: FlowStuck[]; signals: FlowStuck['signals']; help: FlowStuck['help']; last_at: string }

function topics(rows: FlowStuck[]): Topic[] {
  const map = new Map<string, Topic>()
  for (const s of rows) {
    const key = String(s.space_id ?? s.space)
    const t = map.get(key) ?? { key, space_id: s.space_id, space: s.space, people: [], signals: { ask_fail: 0, bad_feedback: 0, search_empty: 0, level_blocked: 0 }, help: null, last_at: s.last_at }
    t.people.push(s)
    for (const x of SIGNALS) t.signals[x.k] += s.signals[x.k]
    if (!t.help && s.help) t.help = s.help
    if (s.last_at > t.last_at) t.last_at = s.last_at
    map.set(key, t)
  }
  return [...map.values()].sort((a, b) => b.people.length - a.people.length || b.last_at.localeCompare(a.last_at))
}
const signalText = (sg: FlowStuck['signals']) => SIGNALS.filter((x) => sg[x.k] > 0).map((x) => `${num(sg[x.k])} ${x.l}`).join(' · ')

function TopicRow({ t, onTopic, onPerson }: { t: Topic; onTopic: (t: Topic) => void; onPerson: (s: FlowStuck) => void }) {
  const [open, setOpen] = useState(false)
  const done = t.people.every((p) => p.has_directive)
  return (
    <li className="fl-st">
      <div className="fl-st-m">
        <div className="fl-st-t"><b title={t.space}>{t.space}</b><small>{num(t.people.length)} người · {ago(t.last_at)}</small></div>
        <span className="fl-sig">{signalText(t.signals)}</span>
        {t.help
          ? <div className="fl-help" title={t.help.reason}><HandHelping size={14} aria-hidden /><span>Có thể giúp: <b>{t.help.owner_name}</b></span></div>
          : <div className="fl-help none"><HandHelping size={14} aria-hidden /><span>Chưa thấy người giữ tài liệu ở lĩnh vực này</span></div>}
        <button type="button" className="ov-link fl-st-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <ChevronDown size={14} aria-hidden /> : <ChevronRight size={14} aria-hidden />}{open ? 'Ẩn chi tiết' : 'Xem chi tiết'}</button>
        {open && (
          <ul className="fl-st-who">
            {t.people.map((s) => (
              <li key={s.user_id}>
                <span className="ceo-grow2"><b title={s.name}>{s.name}</b><small>{signalText(s.signals)}</small></span>
                {s.has_directive ? <Link className="ov-link" to="/chi-dao">Đã giao việc</Link> : <button type="button" className="ov-link" onClick={() => onPerson(s)}>Giao việc</button>}
              </li>))}
          </ul>)}
      </div>
      {done
        ? <Link className="ov-link fl-st-a" to="/chi-dao">Đã giao việc</Link>
        : <button type="button" className="btn sm fl-st-a" onClick={() => onTopic(t)}><Send size={14} />Giao việc</button>}
    </li>)
}

function Stuck({ rows, onTopic, onPerson }: { rows: FlowStuck[] | null; onTopic: (t: Topic) => void; onPerson: (s: FlowStuck) => void }) {
  const list = rows ? topics(rows) : null
  return (
    <Card title="Chủ đề đang vướng" aside={<span className="ceo-sub">14 ngày gần nhất</span>} className="fl-card-st">
      {!list ? <None><NoData /></None>
        : !list.length ? <None>Chưa thấy chủ đề nào có người vướng.</None>
        : <ul className="fl-sts">{list.map((t) => <TopicRow key={t.key} t={t} onTopic={onTopic} onPerson={onPerson} />)}</ul>}
    </Card>)
}

// ---- Ai đang đóng góp, ai đang tìm hiểu: tên, số, một dòng chú thích
function Person({ name, last, value, unit, note }: { name: string; last: string | null; value: number; unit: string; note: string }) {
  return (
    <li className="fl-p">
      <span className="ov-av" aria-hidden>{name.trim().charAt(0).toUpperCase()}</span>
      <div className="fl-p-m">
        <div className="fl-p-t"><b title={name}>{name}</b>{last && <small>{ago(last)}</small>}<span className="fl-p-v"><b>{num(value)}</b> {unit}</span></div>
        {note && <span className="fl-p-n">{note}</span>}
      </div>
    </li>)
}
const topSpace = (s: { name: string }[]) => (s[0] ? `Nhiều nhất ở ${s[0].name}` : '')

const Contributors = ({ rows }: { rows: FlowContributor[] | null }) => (
  <Card title="Ai đang đóng góp">
    {!rows ? <None><NoData /></None> : !rows.length ? <None>Chưa có ai đăng tài liệu trong kỳ này.</None> : (
      <ul className="fl-ps">
        {rows.map((c) => {
          const parts = [c.kinds.document && `${num(c.kinds.document)} tài liệu`, c.kinds.process && `${num(c.kinds.process)} quy trình`, c.kinds.business && `${num(c.kinds.business)} nghiệp vụ`, c.approved_pct != null && `đã duyệt ${num(c.approved_pct)}%`, topSpace(c.top_spaces)].filter(Boolean).join(' · ')
          return <Person key={c.user_id} name={c.name} last={c.last_at} value={c.documents} unit="bài" note={parts} />
        })}
      </ul>)}
  </Card>)

const Learners = ({ rows }: { rows: FlowLearner[] | null }) => (
  <Card title="Ai đang tìm hiểu">
    {!rows ? <None><NoData /></None> : !rows.length ? <None>Chưa có hoạt động xem hoặc hỏi trong kỳ này.</None> : (
      <ul className="fl-ps">
        {rows.map((c) => <Person key={c.user_id} name={c.name} last={c.last_at} value={c.activity} unit="lượt" note={[`${num(c.views)} lượt xem · ${num(c.questions)} câu hỏi`, topSpace(c.top_spaces)].filter(Boolean).join(' · ')} />)}
      </ul>)}
  </Card>)

/** Hỏi người biết: số câu đang chờ, đã trả lời, thời gian trả lời; theo lĩnh vực chỉ có số đếm, không có nội dung câu hỏi. */
function Questions({ q }: { q: FlowQuestions }) {
  const top = q.by_space.filter((s) => s.open > 0).slice(0, 3)
  return (
    <Card title="Hỏi người biết" className="fl-q-card">
      <div className="fl-ms fl-q">
        <Metric label="Đang chờ trả lời" value={q.open} tone={q.open ? 'bad' : undefined}>{top.length > 0 && <small className="fl-m-n">Nhiều nhất: {top.map((s) => `${s.name} ${num(s.open)}`).join(' · ')}</small>}</Metric>
        <Metric label="Đã trả lời trong 30 ngày" value={q.answered_30d} />
        <Metric label="Thời gian trả lời thường gặp" value={q.median_hours_to_answer} unit=" giờ" />
      </div>
    </Card>)
}

export default function KnowledgeFlowPage() {
  const [days, setDays] = useState(30)
  const { data, loading, error, reload } = useGet<KnowledgeFlow>('/executive/knowledge-flow', { days })
  const flow = error ? null : data ?? null
  const dialog = useDirectiveDialog(() => reload())
  const assignSpace = (s: FlowSpace) => {
    const miss = s.failed + s.blocked
    const p: DirectivePreset = s.state === 'shortage'
      ? { title: `Bổ sung tài liệu cho lĩnh vực ${s.name}`, note: `${miss} trong ${Math.max(s.questions, miss)} câu hỏi chưa trả lời được, trong ${days} ngày gần nhất.` }
      : { title: `Rà soát lĩnh vực ${s.name}`, note: `${s.live} tài liệu nhưng chưa có lượt xem hay câu hỏi nào trong ${days} ngày gần nhất.` }
    dialog.open({ ...p, source_type: 'space', source_ref: String(s.space_id) })
  }
  const assignStuck = (s: FlowStuck) => {
    const signals = SIGNALS.filter((x) => s.signals[x.k] > 0).map((x) => `${s.signals[x.k]} ${x.l}`).join(', ')
    dialog.open({
      title: `Hỗ trợ ${s.name} về ${s.space}`,
      note: `${s.name} có dấu hiệu vướng ở lĩnh vực ${s.space} trong 14 ngày gần nhất: ${signals}.${s.help ? ` Người có thể giúp: ${s.help.owner_name}.` : ''}`,
      source_type: 'stuck', source_ref: `${s.user_id}:${s.space_id ?? 0}`, suggested_assignee_id: s.help?.owner_id ?? null,
    })
  }
  // Một người thì giữ đúng nguồn "vướng" như trước để hiện "Đã giao việc"; nhiều người thì giao theo lĩnh vực, không kê tên
  const assignTopic = (t: Topic) => {
    if (t.people.length === 1) return assignStuck(t.people[0])
    dialog.open({
      title: `Hỗ trợ nhóm đang vướng về ${t.space}`,
      note: `${t.people.length} người có dấu hiệu vướng ở lĩnh vực ${t.space} trong 14 ngày gần nhất: ${signalText(t.signals)}.${t.help ? ` Người có thể giúp: ${t.help.owner_name}.` : ''}`,
      source_type: t.space_id == null ? null : 'space', source_ref: t.space_id == null ? null : String(t.space_id), suggested_assignee_id: t.help?.owner_id ?? null,
    })
  }
  return (
    <div className="hm ov ceo fl adm-ui adm-ceo">
      <CeoHead title="Luồng tri thức" question="Ai góp, ai dùng, chỗ nào thiếu. Chỉ hiện chủ đề, không hiện nội dung câu hỏi." days={days} onDays={setDays} at={flow?.generated_at} loading={loading} onRefresh={() => reload()} />
      <BriefError error={error} />
      {!flow && loading ? <div className="ov-body" aria-hidden><ChartSkeleton height={120} /><div className="fl-hot adm-pair-start"><ChartSkeleton height={340} /><ChartSkeleton height={340} /></div></div> : flow && (
        <div className={clsx('ov-body', loading && 'stale')} aria-busy={loading}>
          {flow.totals ? <Flow t={flow.totals} pending={flow.requests?.pending ?? null} days={flow.days ?? days} /> : <None><NoData /></None>}
          {flow.questions && <Questions q={flow.questions} />}
          <div className="fl-hot adm-pair-start">
            <SupplyDemand rows={flow.by_space} onAssign={assignSpace} />
            <Stuck rows={flow.stuck} onTopic={assignTopic} onPerson={assignStuck} />
          </div>
          <Advisor limit={2} />
          <div className="ceo-2col adm-pair-start">
            <Contributors rows={flow.contributors} />
            <Learners rows={flow.learners} />
          </div>
          <CeoFoot>Số đếm trực tiếp từ hoạt động trong hệ thống, không có số ước tính trên trang này.</CeoFoot>
        </div>)}
      {dialog.el}
    </div>)
}
