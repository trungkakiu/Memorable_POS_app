// "Phòng nào chậm" và "Điểm mạnh / Điểm yếu" của tri thức công ty. Số tính bằng truy vấn ở máy chủ, không gọi AI.
import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { BellRing, ChevronDown, Info, Send } from 'lucide-react'
import { ApiError, post, useGet } from '../../lib/api'
import { toast } from '../../store/ui'
import { dt, num } from '../../lib/format'
import { NUDGE_ENABLED } from '../../lib/releaseStage'
import { Card, ChartSkeleton, EmptyNote, FailNote } from '../overview/charts'
import type { Departments, DeptRow, DirectivePreset, StrengthsData } from './types'

const LEVEL_LABEL = { slow: 'Chậm', watch: 'Theo dõi', ok: 'Ổn' }
const defText = (d: Departments) => `Chậm = từ 2 dấu hiệu: bài chờ duyệt từ ${d.wait_sla_days} ngày, có tài liệu quá hạn rà soát, đã đọc dưới ${d.ack_target_pct}%, có chỉ đạo trễ. Đã đọc: tự ghi nhận khi mở đủ lâu hoặc được trích dẫn khi hỏi trợ lý.`

/** Cắt theo từ (không cắt giữa chữ), thêm … khi dài; nội dung đầy đủ nằm ở tooltip. */
const cutWords = (t: string, n: number) => {
  if (t.length <= n) return t
  let c = t.slice(0, n)
  if (!/\s/.test(t[n])) c = c.replace(/\s+\S*$/, '') // đang giữa chữ: bỏ chữ dở
  c = c.replace(/[;,.\s]+$/, '')
  return (c || t.slice(0, n)) + '…'
}

function Row({ r, bare = false, onChanged }: { r: DeptRow; bare?: boolean; onChanged?: () => void }) {
  const Wrap = bare ? Fragment : 'li'
  const [busy, setBusy] = useState(false)
  const remind = async () => {
    setBusy(true)
    try { const out = await post<{ reminded: number }>(`/executive/departments/${r.space_id}/remind-review`, {}); toast.ok(out.reminded ? 'Đã nhắc kiểm duyệt viên' : 'Chưa có kiểm duyệt viên để nhắc'); onChanged?.() }
    catch (e) { if (e instanceof ApiError && e.status === 429) { toast.info('Phòng này đã được nhắc trong 24 giờ qua.'); onChanged?.() } else toast.error(e) } finally { setBusy(false) }
  }
  return (
    <Wrap>
      <Link to={r.to} className="dp-row" aria-label={`${r.name}: ${LEVEL_LABEL[r.level]}. Bấm để xem danh sách`}>
        <span className="dp-n"><b title={r.name}>{r.name}</b><span className="dp-sub"><span className={clsx('dp-lv', r.level)}>{LEVEL_LABEL[r.level]}</span>{r.level !== 'ok' && r.reasons.length > 0 && <small className="dp-why" title={r.reasons.join('; ')}><span className="dp-why-s">{cutWords(r.reasons.join('; '), 24)}</span><span className="dp-why-f">{r.reasons.join('; ')}</span></small>}</span></span>
        <span className="dp-c"><b>{num(r.pending)}</b><small>bài chờ duyệt</small></span>
        <span className={clsx('dp-c', (r.oldest_pending_days ?? 0) >= 5 && 'bad')}><b>{r.pending && r.oldest_pending_days != null ? (r.oldest_pending_days === 0 ? '<1 ngày' : `${num(r.oldest_pending_days)} ngày`) : '-'}</b><small>chờ lâu nhất</small></span>
        <span className={clsx('dp-c', r.past_review > 0 && 'bad')}><b>{num(r.past_review)}</b><small>quá hạn rà soát</small></span>
        <span className="dp-c"><b>{r.ack_pct == null ? '-' : `${r.ack_pct}%`}</b><small>đã đọc</small></span>
        <span className={clsx('dp-c', r.late_directives > 0 && 'bad')}><b>{num(r.late_directives)}</b><small>chỉ đạo trễ</small></span>
      </Link>
      {NUDGE_ENABLED && r.pending > 0 && r.level !== 'ok' && (
        <div className="dp-remind" style={{ padding: '0 12px 10px', display: 'flex', justifyContent: 'flex-end' }}>
          {r.reminded_at ? <small>Đã nhắc kiểm duyệt lúc {dt(r.reminded_at)}</small>
            : <button type="button" className="btn outline sm" disabled={busy} onClick={() => void remind()}><BellRing size={14} />Nhắc kiểm duyệt</button>}
        </div>)}
    </Wrap>)
}

/** Mỗi lĩnh vực một dòng, chậm nhất trước. Bấm một dòng ra danh sách đã lọc của lĩnh vực đó. */
export function SlowDepartments() {
  const { data, loading, error, reload } = useGet<Departments>('/executive/departments')
  const rows = data?.rows ?? []
  const shown = rows.slice(0, 8)
  const [showOk, setShowOk] = useState(false)
  const [showDef, setShowDef] = useState(false)
  const attention = shown.filter((r) => r.level !== 'ok')
  const calm = shown.filter((r) => r.level === 'ok')
  return (
    <Card title="Phòng nào chậm" className="dp-card"
      aside={data ? (
        <span className="dp-aside">
          <span className="ceo-tag">{data.slow ? `${num(data.slow)} chậm` : data.watch ? `${num(data.watch)} cần theo dõi` : 'Không phòng nào chậm'}</span>
          <button type="button" className="dp-info" aria-expanded={showDef} aria-label="Cách tính Chậm" title={defText(data)} onClick={() => setShowDef(!showDef)}><Info size={14} aria-hidden /></button>
        </span>) : null}>
      {!data && loading ? <ChartSkeleton height={160} /> : error || !data ? <FailNote /> : !shown.length ? <EmptyNote>Chưa có lĩnh vực nào có tài liệu.</EmptyNote> : (
        <>
          <div className="dp-head" aria-hidden><span>Lĩnh vực (phòng)</span><span title="Bài chờ duyệt">Chờ duyệt</span><span title="Bài chờ duyệt lâu nhất">Chờ lâu nhất</span><span title="Tài liệu quá hạn rà soát">Quá hạn</span><span>% đã đọc</span><span>Chỉ đạo trễ</span></div>
          <ul className="dp-list">
            {attention.map((r) => <Row key={r.space_id} r={r} onChanged={() => void reload()} />)}
            {calm.length > 0 && attention.length > 0 && (
              <li className="dp-more-li">
                <button type="button" className="dp-more" aria-expanded={showOk} onClick={() => setShowOk(!showOk)}>
                  <ChevronDown size={16} aria-hidden className={clsx(showOk && 'open')} />{showOk ? 'Ẩn các phòng ổn' : `${num(calm.length)} phòng ổn, bấm để xem`}
                </button>
              </li>)}
            {calm.map((r) => <li key={r.space_id} className={clsx('dp-ok', attention.length > 0 && !showOk && 'collapsed')}><Row r={r} bare /></li>)}
          </ul>
          {(showDef || rows.length > shown.length) && <p className="sp-note">{showDef ? defText(data) : ''}{rows.length > shown.length ? ` Hiện ${shown.length}/${rows.length} lĩnh vực.` : ''}</p>}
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
