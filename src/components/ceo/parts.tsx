// Phần dùng chung của Bàn điều hành: đầu trang, thẻ số, nhãn Ước tính, chân trang cách tính, thang điểm. Số null luôn hiện "Chưa đủ dữ liệu", không hiện 0.
import { createContext, ReactNode, useContext } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { ArrowDownRight, ArrowUpRight, Info, RefreshCw } from 'lucide-react'
import { ApiError, useGet } from '../../lib/api'
import { money, num } from '../../lib/format'
import { trend } from '../../lib/trend'
import { HelpTip } from '../settings/HelpTip'
import type { Band, Brief } from './types'

export const PERIODS = [7, 30, 90]
export const NO_DATA = 'Chưa đủ dữ liệu'

export function useBrief(days = 30) {
  const r = useGet<Brief>('/executive/brief', { days })
  // Lần tải lại lỗi thì không giữ số cũ như thể còn đúng
  return { ...r, brief: r.error ? null : r.data ?? null }
}

export const bandOf = (v: number | null | undefined): Band | null => (v == null ? null : v >= 80 ? 'good' : v >= 60 ? 'fair' : 'poor')
export const BAND_LABEL: Record<Band, string> = { good: 'Tốt', fair: 'Trung bình', poor: 'Yếu' }

/** Số tiền ngắn cho thẻ lớn; số đầy đủ để ở title. */
export const moneyShort = (v: number) => {
  const a = Math.abs(v)
  if (a >= 1e9) return `${num(v / 1e9, 1)} tỷ`
  if (a >= 1e6) return `${num(v / 1e6, 1)} triệu`
  return money(v)
}
export const usdText = (v: number) => (v > 0 && v < 0.01 ? 'Dưới $0.01' : `$${v.toFixed(2)}`)
const hhmm = (iso: string) => { const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }

/** Nhãn nguồn số: chỉ hiện "Ước tính" ở số dựa trên giả định; số đếm trực tiếp không cần nhãn. */
export const Basis = ({ kind }: { kind: 'measured' | 'estimated' }) =>
  kind === 'estimated' ? <span className="ceo-basis estimated" title="Tính từ giả định ở trang Giá trị đầu tư">Ước tính</span> : null
export const NoData = () => <span className="ceo-nodata">{NO_DATA}</span>

/** Trang nằm trong một tab của trang lớn hơn (Tri thức công ty): bỏ tiêu đề trùng, chỉ giữ câu hỏi và nút điều khiển. */
export const CeoEmbedded = createContext(false)

// TODO(vòng sau): đổi sang PageHead dùng chung của khung khi đã có; giữ cùng bố cục tiêu đề + mô tả một dòng + điều khiển bên phải.
export function CeoHead({ title, question, days, onDays, at, loading, onRefresh, actions }: {
  title: ReactNode; question?: string; days?: number; onDays?: (d: number) => void; at?: string | null; loading?: boolean; onRefresh?: () => void; actions?: ReactNode
}) {
  const embedded = useContext(CeoEmbedded)
  return (
    <div className={clsx('ceo-head', embedded && 'embedded')}>
      <div className="ceo-head-t">
        {!embedded && <div className="ph-trow"><h1>{title}</h1>{question && <HelpTip className="adm-only" label={typeof title === 'string' ? title : 'Trang này'}>{question}</HelpTip>}</div>}
        {question && (embedded ? <span className="ceo-bar-q">{question}</span> : <p className="ceo-q">{question}</p>)}
      </div>
      <div className="ceo-head-c">
        {onDays && (
          <div className="ov-period" role="group" aria-label="Chọn kỳ thống kê">
            {PERIODS.map((d) => <button key={d} type="button" className={clsx(days === d && 'on')} aria-pressed={days === d} onClick={() => onDays(d)}>{d} ngày</button>)}
          </div>)}
        {at && <span className="ceo-at">Cập nhật lúc {hhmm(at)}</span>}
        {actions}
        {onRefresh && <button type="button" className="ov-refresh" onClick={onRefresh} disabled={loading} aria-label="Làm mới"><RefreshCw size={15} className={clsx(loading && 'spin')} aria-hidden /><span className="ceo-refresh-l">Làm mới</span></button>}
      </div>
    </div>)
}

/** Một dòng chân trang nói chung cách đọc số, thay cho nhãn "Đo được" lặp trên từng ô. */
export function CeoFoot({ children }: { children?: ReactNode }) {
  return (
    <p className="ceo-foot">
      <Info size={14} aria-hidden />
      <span>{children ?? <>Số đếm trực tiếp từ dữ liệu của hệ thống. Số có nhãn Ước tính dựa trên giả định, xem cách tính ở <Link to="/tri-thuc?tab=gia-tri">Giá trị đầu tư</Link>.</>}</span>
    </p>)
}

export function BriefError({ error }: { error: ApiError | null }) {
  if (!error) return null
  return <div className="ov-error" role="alert">{error.status === 403 ? 'Tài khoản này không xem được số liệu điều hành.' : 'Chưa tải được số liệu. Bấm Làm mới để thử lại.'}</div>
}

/** Thẻ số: nhãn, số lớn, nhãn nguồn, ghi chú. `value` null là chưa đủ dữ liệu, không phải 0. */
export function CeoTile({ to, icon, label, value, loading, tone, note, basis, title, tip, className }: {
  to?: string; /** Giải thích đầy đủ, hiện khi rê chuột (chữ trên ô giữ ngắn) */ tip?: string; icon: ReactNode; label: string; value: ReactNode | null; loading: boolean; tone?: 'warn' | 'bad' | 'good'; note?: ReactNode; basis?: 'measured' | 'estimated'; title?: string; className?: string
}) {
  const body = (
    <>
      <span className="ov-tile-top"><span className="ov-tile-ic">{icon}</span><span className="ov-tile-l">{label}</span></span>
      <span className="ov-tile-v"><span className="ceo-tile-num" title={title}>{value ?? (loading ? <i className="hm-skel" aria-label="Đang tải" /> : <NoData />)}</span>{basis === 'estimated' && value != null && <Basis kind={basis} />}</span>
      {note && <span className="ov-tile-n">{note}</span>}
    </>)
  const cls = clsx('ov-tile ceo-tile', value != null && tone, className)
  return to ? <Link to={to} className={cls} title={tip}>{body}</Link> : <div className={clsx(cls, 'static')} title={tip}>{body}</div>
}

/** Thay đổi bằng số điểm hoặc số lượng: mũi tên, màu theo tốt xấu. */
export function Move({ by, upGood = true, text, compact }: { by: number | null | undefined; upGood?: boolean; text: string; /** Ngắn gọn cho ô KPI: "+17 so 7 ngày" */ compact?: boolean }) {
  if (by == null) return null
  const t = trend(by, { goodWhen: upGood ? 'up' : 'down' })
  if (compact) return <span className={clsx('ov-delta', t.cls)}>{by ? `${by > 0 ? '▲ +' : '▼ -'}${num(Math.abs(by), 1)} ${text}` : `Không đổi ${text}`}</span>
  return (
    <span className={clsx('ov-delta', t.cls)}>
      {by > 0 ? <ArrowUpRight size={14} aria-hidden /> : by < 0 ? <ArrowDownRight size={14} aria-hidden /> : null}
      {by ? `${by > 0 ? 'Tăng' : 'Giảm'} ${num(Math.abs(by), 1)} ${text}` : `Không đổi ${/^so với/.test(text) ? text : text.replace(/^\S+\s/, '')}`}
    </span>)
}

/** Vòng điểm 0..100; viền màu theo mức, số ở giữa. */
export function ScoreRing({ score, size = 148 }: { score: number | null; size?: number }) {
  const sw = 12
  const r = (size - sw) / 2
  const c = 2 * Math.PI * r
  const band = bandOf(score)
  return (
    <div className={clsx('ceo-ring', band)} style={{ width: size, height: size }} role="img" aria-label={score == null ? NO_DATA : `Điểm ${score} trên 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={sw} className="trk" />
        {score != null && <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={sw} strokeLinecap="round" className="val" strokeDasharray={`${(Math.max(0, Math.min(100, score)) / 100) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </svg>
      <span className="ceo-ring-t">{score == null ? <NoData /> : <><b>{num(score)}</b><small>/100</small></>}</span>
    </div>)
}

/** Thanh ngang theo thang 0..100, màu theo mức. */
export const BandBar = ({ value, label }: { value: number | null; label?: string }) => (
  <span className={clsx('ceo-bar', bandOf(value))} role="img" aria-label={label ?? (value == null ? NO_DATA : `${value}%`)}>
    <i style={{ width: `${value == null ? 0 : Math.max(value > 0 ? 2 : 0, Math.min(100, value))}%` }} />
  </span>)
