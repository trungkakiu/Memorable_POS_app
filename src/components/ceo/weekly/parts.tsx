// Các khối của Bản tin tuần: rủi ro, việc cần quyết, con số so với tuần trước, đề xuất của Cố vấn, dòng tóm tắt trên trang chủ Giám đốc.
import { INCIDENTS_ENABLED } from '../../../lib/releaseStage'
import { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { BookCheck, CheckCircle2, FileCheck2, HeartPulse, Megaphone, MessagesSquare, Newspaper, Repeat, Send, Sparkles } from 'lucide-react'
import { useGet } from '../../../lib/api'
import { num } from '../../../lib/format'
import { trend } from '../../../lib/trend'
import { CeoTile } from '../parts'
import type { Decision, DirectivePreset } from '../types'
import type { WeeklyFigure, WeeklyOnboarding, WeeklyResponse, WeeklyRisk } from './types'

// Trang chỉ Giám đốc mở được (quyền executive:command); admin xem bản tin thì không hiện liên kết tới các trang này
const COMMAND_ONLY = ['/nguoi-chu-chot', '/suc-khoe', '/gia-tri', '/diem-mu', '/luong-tri-thuc']
export const canOpen = (to: string, commander: boolean) => commander || !COMMAND_ONLY.some((p) => to.split('?')[0] === p)

const None = ({ children }: { children: ReactNode }) => <p className="ceo-none">{children}</p>

export function RiskList({ rows, commander, past = false }: { rows: WeeklyRisk[]; commander: boolean; past?: boolean }) {
  return (
    <section className="hm-sec adm-sec">
      <h2 className="hm-h">Rủi ro lớn nhất</h2>
      {!rows.length ? <None>{past ? 'Tuần đó' : 'Tuần này'} không thấy rủi ro lớn.</None> : (
        <ol className="wk-risks">
          {rows.map((r) => (
            <li key={r.key} className={r.level}>
              <span className="wk-dot" aria-label={r.level === 'high' ? 'Mức cao' : 'Mức vừa'} />
              <div className="wk-risk-t"><b>{r.title}</b><p>{r.why}</p></div>
              {canOpen(r.to, commander) && <Link to={r.to} className="ov-link">Xem</Link>}
            </li>))}
        </ol>)}
    </section>)
}

const LEVEL: Record<string, string> = { high: 'Ưu tiên cao', medium: 'Nên xử lý', low: 'Theo dõi' }

/** Việc cần quyết: Giám đốc bấm Giao việc; việc đã có chỉ đạo đang mở hiện "Đã giao"; người không giao được (admin) chỉ xem. */
export function DecisionCards({ rows, assigned, onAssign, commander, past = false }: { rows: Decision[] | null; assigned: string[]; onAssign: ((p: DirectivePreset) => void) | null; commander: boolean; past?: boolean }) {
  const week = past ? 'Tuần đó' : 'Tuần này' // bản tin tuần cũ: không nói "tuần này"
  return (
    <section className="hm-sec adm-sec">
      <h2 className="hm-h">{week} cần quyết</h2>
      {!rows ? <None>Chưa đủ dữ liệu để đề xuất việc cần quyết.</None>
        : !rows.length ? <None>{week} chưa có việc cần quyết.</None>
        : (
          <div className="ceo-decisions">
            {rows.map((d) => {
              const done = assigned.includes(d.key)
              return (
                <article key={d.key} className={clsx('ceo-dec', d.level)}>
                  <span className="ceo-dec-lv">{LEVEL[d.level]}</span>
                  <h3>{d.title}</h3>
                  <p>{d.why}</p>
                  <div className="ceo-dec-act">
                    {done ? <span className="wk-done"><CheckCircle2 size={15} aria-hidden />Đã giao</span>
                      : onAssign && <button type="button" className="btn sm" onClick={() => onAssign(d.directive)}><Send size={14} />Giao việc</button>}
                    {canOpen(d.to, commander) && <Link to={d.to} className="ov-link">Xem chi tiết</Link>}
                  </div>
                </article>)
            })}
          </div>)}
    </section>)
}

const ICON: Record<string, ReactNode> = {
  health: <HeartPulse size={18} />, approved_week: <FileCheck2 size={18} />, questions_open: <MessagesSquare size={18} />,
  repeat_incidents_90d: <Repeat size={18} />, controlled_incomplete: <BookCheck size={18} />, directives_overdue: <Megaphone size={18} />,
}

/** Thay đổi so với tuần trước, màu theo tốt xấu của từng con số. */
function Delta({ f }: { f: WeeklyFigure }) {
  if (f.prev == null || f.delta == null) return <>Chưa có số tuần trước để so</>
  const t = trend(f.delta, { goodWhen: f.better === 'up' ? 'up' : 'down' })
  if (!f.delta) return <span className={clsx('ov-delta', t.cls)}>Không đổi so với tuần trước</span>
  return (
    <span className={clsx('ov-delta', t.cls)}>
      <span aria-hidden>{f.delta > 0 ? '▲' : '▼'}</span>
      {f.delta > 0 ? 'Tăng' : 'Giảm'} {num(Math.abs(f.delta), 1)} so với tuần trước
    </span>)
}

export function FigureGrid({ rows, commander }: { rows: WeeklyFigure[]; commander: boolean }) {
  return (
    <section className="hm-sec adm-sec">
      <h2 className="hm-h">Con số so với tuần trước</h2>
      {!rows.length ? <None>Chưa đọc được số liệu của tuần này.</None> : (
        <div className="ceo-tiles three adm-kpi-grid c3">
          {rows.slice(0, 6).map((f) => (
            <CeoTile key={f.key} to={canOpen(f.to, commander) ? f.to : undefined} icon={ICON[f.key] ?? <Newspaper size={18} />} label={f.label} loading={false}
              value={<>{num(f.value)}{f.unit && <small>{f.unit}</small>}</>} note={<Delta f={f} />} />))}
        </div>)}
    </section>)
}

export function OnboardingNote({ o }: { o: WeeklyOnboarding | null }) {
  if (!o) return null
  const parts = [`${num(o.learning)} người mới đang học lộ trình`]
  if (o.completed_week != null) parts.push(`${num(o.completed_week)} người hoàn thành trong tuần`)
  if (o.median_days_to_complete != null) parts.push(o.median_days_to_complete < 1 ? 'thường học xong trong ngày' : `thường mất ${Math.ceil(o.median_days_to_complete)} ngày để làm được việc`)
  return (
    <section className="hm-sec adm-sec">
      <h2 className="hm-h">Người mới học việc</h2>
      <p className="wk-note">{parts.join(', ')}.</p>
    </section>)
}

/** Đề xuất của Cố vấn trong tuần (tối đa 2). Giao việc ở trang Luồng tri thức, nơi có đủ bằng chứng của đề xuất. */
export function ProposalNote({ rows, link }: { rows: WeeklyResponse['proposals']; link: boolean }) {
  if (!rows.length) return null
  return (
    <section className="hm-sec adm-sec">
      <h2 className="hm-h">Cố vấn gợi ý thêm</h2>
      <ul className="wk-props">
        {rows.map((p) => (
          <li key={p.id}><Sparkles size={15} aria-hidden /><div><b>{p.title}</b><p>{p.why}</p></div></li>))}
      </ul>
      {link && <Link to="/luong-tri-thuc" className="ov-link">Xem và giao việc ở Luồng tri thức</Link>}
    </section>)
}

/** Một dòng trên trang chủ Giám đốc: bản tin tuần này + số câu hỏi chờ trả lời và sự cố lặp lại lúc xem. Lỗi thì không hiện gì. */
export function WeeklyLine() {
  const { data } = useGet<WeeklyResponse>('/executive/weekly')
  if (!data) return null
  const risks = data.brief.risks.length
  const p = data.pulse
  const bits = [
    risks ? `${num(risks)} rủi ro lớn` : 'Không có rủi ro lớn',
    p ? `${num(p.questions_open)} câu hỏi chờ người biết trả lời` : '',
    INCIDENTS_ENABLED && p ? `${num(p.repeat_incidents_90d)} sự cố lặp lại trong 90 ngày` : '',
  ].filter(Boolean)
  return (
    <Link to="/ban-tin" className="wk-line">
      <Newspaper size={17} aria-hidden />
      <b>Bản tin {data.label.replace(/^T/, 't')}</b>
      <span>{bits.join(' · ')}</span>
      <em>Đọc bản tin</em>
    </Link>)
}
