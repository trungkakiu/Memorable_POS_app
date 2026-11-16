// "Phòng nào chậm" và "Điểm mạnh / Điểm yếu" của tri thức công ty. Số tính bằng truy vấn ở máy chủ, không gọi AI.
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { Send } from 'lucide-react'
import { useGet } from '../../lib/api'
import { num } from '../../lib/format'
import { Card, ChartSkeleton, EmptyNote, FailNote } from '../overview/charts'
import type { Departments, DeptRow, DirectivePreset, StrengthsData } from './types'

const LEVEL_LABEL = { slow: 'Chậm', watch: 'Theo dõi', ok: 'Ổn' }

function Row({ r }: { r: DeptRow }) {
  return (
    <li>
      <Link to={r.to} className="dp-row" aria-label={`${r.name}: ${LEVEL_LABEL[r.level]}. Bấm để xem danh sách`}>
        <span className="dp-n"><b>{r.name}</b><span className={clsx('dp-lv', r.level)}>{LEVEL_LABEL[r.level]}</span></span>
        <span className="dp-c"><b>{num(r.pending)}</b><small>bài chờ duyệt</small></span>
        <span className={clsx('dp-c', (r.oldest_pending_days ?? 0) >= 5 && 'bad')}><b>{r.pending && r.oldest_pending_days != null ? (r.oldest_pending_days === 0 ? 'Dưới 1 ngày' : `${num(r.oldest_pending_days)} ngày`) : '-'}</b><small>chờ lâu nhất</small></span>
        <span className={clsx('dp-c', r.past_review > 0 && 'bad')}><b>{num(r.past_review)}</b><small>quá hạn rà soát</small></span>
        <span className="dp-c"><b>{r.ack_pct == null ? '-' : `${r.ack_pct}%`}</b><small>ký đọc</small></span>
        <span className={clsx('dp-c', r.late_directives > 0 && 'bad')}><b>{num(r.late_directives)}</b><small>chỉ đạo trễ</small></span>
      </Link>
    </li>)
}

/** Mỗi lĩnh vực một dòng, chậm nhất trước. Bấm một dòng ra danh sách đã lọc của lĩnh vực đó. */
export function SlowDepartments() {
  const { data, loading, error } = useGet<Departments>('/executive/departments')
  const rows = data?.rows ?? []
  const shown = rows.slice(0, 8)
  return (
    <Card title="Phòng nào chậm" className="dp-card"
      aside={data ? <span className="ceo-tag">{data.slow ? `${num(data.slow)} chậm` : data.watch ? `${num(data.watch)} cần theo dõi` : 'Không phòng nào chậm'}</span> : null}>
      {!data && loading ? <ChartSkeleton height={160} /> : error || !data ? <FailNote /> : !shown.length ? <EmptyNote>Chưa có lĩnh vực nào có tài liệu.</EmptyNote> : (
        <>
          <div className="dp-head" aria-hidden><span>Lĩnh vực (phòng)</span><span>Chờ duyệt</span><span>Chờ lâu nhất</span><span>Quá hạn rà soát</span><span>% ký đọc</span><span>Chỉ đạo trễ</span></div>
          <ul className="dp-list">{shown.map((r) => <Row key={r.space_id} r={r} />)}</ul>
          <p className="sp-note">Chậm = từ 2 dấu hiệu: bài chờ duyệt từ {data.wait_sla_days} ngày, có tài liệu quá hạn rà soát, ký đọc dưới {data.ack_target_pct}%, có chỉ đạo trễ.{rows.length > shown.length ? ` Hiện ${shown.length}/${rows.length} lĩnh vực.` : ''}</p>
        </>)}
    </Card>)
}

/** Điểm mạnh / điểm yếu. Mỗi điểm yếu có gợi ý hành động và nút Giao việc điền sẵn chỉ đạo. */
export function StrengthsWeaknesses({ onAssign }: { onAssign: (p: DirectivePreset) => void }) {
  const { data, loading, error } = useGet<StrengthsData>('/executive/strengths')
  return (
    <Card title="Điểm mạnh / Điểm yếu của tri thức công ty">
      {!data && loading ? <ChartSkeleton height={180} /> : error || !data ? <FailNote /> : (
        <div className="sw-cols">
          <div className="sw-sec">
            <h3>Điểm mạnh</h3>
            {!data.strengths.length ? <p className="ceo-none">Chưa có điểm mạnh nổi bật.</p> : data.strengths.map((g) => (
              <div key={g.key}>
                <small className="ceo-sub">{g.title}</small>
                <ul>{g.items.map((i) => <li key={i.space_id}><Link to={i.to} className="ov-link">{i.name}</Link><small>{i.text}</small></li>)}</ul>
              </div>))}
          </div>
          <div className="sw-sec">
            <h3>Điểm yếu cần xử lý</h3>
            {!data.weaknesses.length ? <p className="ceo-none">Chưa phát hiện điểm yếu.</p> : (
              <ul className="sw-weak">
                {data.weaknesses.map((w) => (
                  <li key={w.key}>
                    <span className="sw-t"><b>{w.title}</b><small>{w.detail}</small><span className="sw-a">Gợi ý: {w.action}</span></span>
                    <button type="button" className="btn outline sm" onClick={() => onAssign(w.directive)}><Send size={14} />Giao việc</button>
                  </li>))}
              </ul>)}
          </div>
        </div>)}
      {data?.ai_note && <p className="sp-note">{data.ai_note}</p>}
    </Card>)
}
