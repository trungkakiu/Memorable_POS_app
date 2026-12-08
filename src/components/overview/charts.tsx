// Biểu đồ của trang Tổng quan: SVG tự vẽ, không thêm thư viện. Trục và chữ dùng màu chữ của giao diện; màu chỉ nằm trên nét và thanh.
// Bảng màu chuỗi đã qua công cụ kiểm tra của dataviz trên nền trắng: tách biệt với người mù màu, tương phản từ 3:1.
import { KeyboardEvent, PointerEvent, ReactNode, useEffect, useRef, useState } from 'react'
import { num } from '../../lib/format'

export const SERIES_COLOR = ['var(--series-0, #2e6b3f)', '#eb6834', '#199e70']
const GRID = 'var(--line-soft)'
const AXIS = 'var(--line)'
const INK_MUTED = 'var(--muted)'

const dayLabel = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const WEEKDAY = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy']
const fullDay = (d: string) => `${WEEKDAY[new Date(`${d}T00:00:00`).getDay()]}, ${dayLabel(d)}`

/** Bề rộng thật của khung vẽ. clientWidth đo trong chính hệ tọa độ đã phóng to nên chữ trong SVG giữ đúng cỡ khi có CSS zoom. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const read = () => setW(el.clientWidth)
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function niceTicks(max: number, integer: boolean, count = 4): number[] {
  if (max <= 0) return [0]
  const raw = max / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step0 = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const step = integer ? Math.max(1, Math.ceil(step0)) : step0
  const out: number[] = []
  for (let v = 0; v < max + step * 0.999; v += step) out.push(Number(v.toFixed(6)))
  return out
}

export interface Series { key: string; name: string; color: string }
export interface Extra { key: string; name: string; fmt?: (v: number) => string }
export type DayRow = { date: string } & Record<string, number | string>

/** Một ngày cao vượt hẳn (gấp 8 lần mức thường) thì thang thẳng làm các ngày còn lại nằm bẹp ở đáy. */
function spiky(values: number[]): boolean {
  const pos = values.filter((v) => v > 0).sort((a, b) => a - b)
  if (pos.length < 3) return false
  const typical = pos[Math.floor(pos.length * 0.75) - 1] || pos[0]
  return pos[pos.length - 1] >= typical * 8
}

/** Biểu đồ theo ngày: đường (nhiều chuỗi) hoặc cột (một chuỗi), một trục. Rê chuột hoặc dùng phím mũi tên để xem số từng ngày.
 *  `scale="auto"`: khi có một ngày cao vượt hẳn thì chuyển sang thang nén (log) và ghi số của ngày cao nhất lên biểu đồ. */
export function TimeChart({ rows, series, kind, fmt = (v) => num(v), integer = true, extra = [], refLine, height = 220, label, scale = 'linear', stack = false, tipTitle }: {
  rows: DayRow[]; series: Series[]; kind: 'line' | 'bar'; fmt?: (v: number) => string; integer?: boolean; extra?: Extra[]; refLine?: { value: number; name: string }; height?: number; label: string; scale?: 'linear' | 'auto'
  /** Cột chồng: mỗi cột là tổng các chuỗi, mỗi chuỗi một đoạn màu (chuỗi đầu ở dưới cùng) */
  stack?: boolean
  /** Tiêu đề chú thích khi rê chuột (mặc định là ngày đầy đủ), VD "Tuần 09/11" */
  tipTitle?: (date: string) => string
}) {
  const [box, W] = useWidth()
  const [hover, setHover] = useState<number | null>(null)
  const H = height
  const m = { l: 0, r: 8, t: refLine ? 22 : 12, b: 26 }
  const val = (r: DayRow, k: string) => Number(r[k]) || 0
  const stacked = kind === 'bar' && stack && series.length > 1
  const all = stacked ? rows.map((r) => series.reduce((sum, s) => sum + val(r, s.key), 0)) : rows.flatMap((r) => series.map((s) => val(r, s.key)))
  const top = Math.max(...all, refLine?.value ?? 0)
  const log = scale === 'auto' && spiky(all)
  // Thang nén: f(v) = log10(1 + v/c), vạch chia 0, c, 10c, 100c… với c là đơn vị nhỏ nhất đáng kể
  const unit = integer ? 1 : 0.01
  const f = (v: number) => (log ? Math.log10(1 + Math.max(0, v) / unit) : v)
  const ticks = log ? (() => { const t = [0]; for (let v = unit; t[t.length - 1] < top; v *= 10) t.push(Number(v.toFixed(6))); return t })() : niceTicks(top, integer)
  const yMax = ticks[ticks.length - 1] || 1
  if (log) m.t = Math.max(m.t, 22)
  m.l = Math.max(...ticks.map((t) => fmt(t).length)) * 7 + 10
  const plotW = Math.max(10, W - m.l - m.r)
  const plotH = H - m.t - m.b
  const n = rows.length
  const band = plotW / n
  const xAt = (i: number) => (kind === 'bar' ? m.l + band * (i + 0.5) : m.l + (n > 1 ? (plotW * i) / (n - 1) : plotW / 2))
  const yAt = (v: number) => m.t + plotH - (f(v) / f(yMax)) * plotH
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 64))))
  const xLabels = rows.map((_, i) => i).filter((i) => (n - 1 - i) % labelEvery === 0)

  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    if (!rect.width) return
    const x = ((e.clientX - rect.left) / rect.width) * W
    const i = kind === 'bar' ? Math.floor((x - m.l) / band) : Math.round(((x - m.l) / plotW) * (n - 1))
    setHover(Math.min(n - 1, Math.max(0, i)))
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    setHover((h) => Math.min(n - 1, Math.max(0, (h ?? n) + (e.key === 'ArrowLeft' ? -1 : 1))))
  }
  const cur = hover == null ? null : rows[hover]
  // Ngày cao nhất: ghi số ngay trên biểu đồ khi dùng thang nén để người xem không đọc nhầm độ cao
  const peak = (() => {
    if (!log) return null
    let best = { i: 0, v: -1, s: series[0] }
    rows.forEach((r, i) => series.forEach((s) => { const v = val(r, s.key); if (v > best.v) best = { i, v, s } }))
    return best.v > 0 ? best : null
  })()
  const tipLeft = hover == null || !W ? 0 : (xAt(hover) / W) * 100
  return (
    <div ref={box} className="ov-plot" style={{ height: H + (log ? 20 : 0) }}>
      {W > 0 && (
        <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} tabIndex={0} onPointerMove={pick} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onFocus={() => setHover((h) => h ?? n - 1)} onBlur={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={m.l} x2={W - m.r} y1={yAt(t)} y2={yAt(t)} stroke={t === 0 ? AXIS : GRID} />
              <text x={m.l - 8} y={yAt(t) + 4} textAnchor="end" className="ov-tick">{fmt(t)}</text>
            </g>))}
          {xLabels.map((i) => (
            <text key={i} x={i === n - 1 ? W - m.r : xAt(i)} y={H - 6} textAnchor={i === n - 1 ? 'end' : i === 0 && kind === 'line' ? 'start' : 'middle'} className="ov-tick">{dayLabel(rows[i].date)}</text>))}
          {kind === 'bar' && hover != null && <rect x={m.l + band * hover} y={m.t} width={band} height={plotH} fill="var(--brand-soft)" />}
          {stacked && rows.map((r, i) => {
            const w = Math.max(1.5, Math.min(28, band - 4))
            const x = xAt(i) - w / 2
            let base = 0
            return (
              <g key={r.date}>
                {series.map((s) => {
                  const v = val(r, s.key)
                  if (v <= 0) return null
                  const y0 = m.t + plotH - (base / yMax) * plotH
                  base += v
                  const y1 = m.t + plotH - (base / yMax) * plotH
                  return <rect key={s.key} x={x} y={y1} width={w} height={Math.max(1.5, y0 - y1)} fill={s.color} />
                })}
              </g>)
          })}
          {kind === 'bar' && !stacked && rows.map((r, i) => {
            const v = val(r, series[0].key)
            if (v <= 0) return null
            const w = Math.max(1.5, Math.min(24, band - 2))
            const h = Math.max(2, (f(v) / f(yMax)) * plotH)
            const x = xAt(i) - w / 2
            const y = m.t + plotH - h
            const rad = Math.min(4, w / 2, h)
            return <path key={r.date} d={`M${x},${y + h}V${y + rad}Q${x},${y} ${x + rad},${y}H${x + w - rad}Q${x + w},${y} ${x + w},${y + rad}V${y + h}Z`} fill={series[0].color} />
          })}
          {kind === 'line' && series.map((s) => (
            <polyline key={s.key} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={rows.map((r, i) => `${xAt(i)},${yAt(val(r, s.key))}`).join(' ')} />))}
          {refLine && (
            <g>
              <line x1={m.l} x2={W - m.r} y1={yAt(refLine.value)} y2={yAt(refLine.value)} stroke={INK_MUTED} />
              <text x={W - m.r} y={yAt(refLine.value) - 5} textAnchor="end" className="ov-tick">{refLine.name}</text>
            </g>)}
          {kind === 'line' && hover != null && (
            <g>
              <line x1={xAt(hover)} x2={xAt(hover)} y1={m.t} y2={m.t + plotH} stroke={AXIS} />
              {series.map((s) => <circle key={s.key} cx={xAt(hover)} cy={yAt(val(rows[hover], s.key))} r={4} fill={s.color} stroke="var(--card)" strokeWidth={2} />)}
            </g>)}
          {peak && W > 0 && hover == null && (() => {
            const x = xAt(peak.i)
            const anchor = x > W * 0.7 ? 'end' : x < W * 0.3 ? 'start' : 'middle'
            return <text x={anchor === 'end' ? x + 4 : x} y={yAt(peak.v) - 8} textAnchor={anchor} className="ov-peak">{`${fmt(peak.v)}${series.length > 1 ? ` ${peak.s.name.toLowerCase()}` : ''}, ${dayLabel(rows[peak.i].date)}`}</text>
          })()}
        </svg>)}
      {log && <span className="ov-scale-note">Thang chia nén để thấy cả những ngày ít</span>}
      {cur && (
        <div className="ov-tip" style={{ left: `${tipLeft}%`, transform: tipLeft > 55 ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}>
          <div className="ov-tip-d">{tipTitle ? tipTitle(cur.date) : fullDay(cur.date)}</div>
          {series.map((s) => <div key={s.key} className="ov-tip-r"><i style={{ background: s.color }} /><b>{fmt(val(cur, s.key))}</b><span>{s.name}</span></div>)}
          {extra.map((x) => <div key={x.key} className="ov-tip-r"><i /><b>{(x.fmt || num)(val(cur, x.key))}</b><span>{x.name}</span></div>)}
        </div>)}
    </div>)
}

/** Chú giải cạnh biểu đồ: nét màu, tên, tổng trong kỳ. */
export function Legend({ items }: { items: { key: string; name: string; color: string; value: string }[] }) {
  return (
    <ul className="ov-legend">
      {items.map((i) => <li key={i.key}><i style={{ background: i.color }} /><span>{i.name}</span><b>{i.value}</b></li>)}
    </ul>)
}

/** Bảng số thay thế biểu đồ: chỉ gồm các ngày có số, mới nhất trước. */
export function DayTable({ rows, cols }: { rows: DayRow[]; cols: { key: string; name: string; fmt?: (v: number) => string }[] }) {
  const [open, setOpen] = useState(false)
  const shown = rows.filter((r) => cols.some((c) => Number(r[c.key]))).reverse()
  return (
    <div className="ov-table-wrap">
      <button type="button" className="ov-link" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Ẩn bảng số' : 'Xem bảng số'}</button>
      {open && (
        <div className="ov-table-scroll">
          <table className="ov-table">
            <thead><tr><th>Ngày</th>{cols.map((c) => <th key={c.key}>{c.name}</th>)}</tr></thead>
            <tbody>{shown.map((r) => <tr key={r.date}><td>{dayLabel(r.date)}</td>{cols.map((c) => <td key={c.key}>{(c.fmt || num)(Number(r[c.key]) || 0)}</td>)}</tr>)}</tbody>
          </table>
        </div>)}
    </div>)
}

/** Một tổng chia thành các phần: thanh chia đoạn và bảng ngay dưới nên đọc được số mà không cần rê chuột. */
export function SegmentBar({ parts, label }: { parts: { key: string; name: string; value: number; color: string; to?: string }[]; label: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0)
  return (
    <div className="ov-seg" role="img" aria-label={`${label}: ${parts.map((p) => `${p.name} ${p.value}`).join(', ')}`}>
      {parts.filter((p) => p.value > 0).map((p) => <span key={p.key} style={{ flexGrow: p.value, background: p.color }} title={`${p.name}: ${num(p.value)} (${Math.round((p.value / total) * 100)}%)`} />)}
    </div>)
}

/** Thanh ngang đơn, giá trị in cạnh thanh. */
export function MiniBar({ ratio, color, text, title }: { ratio: number; color: string; text: string; title?: string }) {
  return (
    <span className="ov-mini" title={title}>
      <span className="ov-mini-track"><i style={{ width: `${Math.max(ratio > 0 ? 2 : 0, ratio * 100)}%`, background: color }} /></span>
      <b>{text}</b>
    </span>)
}

/** Khung một khối: tiêu đề, phần phụ bên phải, nội dung. */
export function Card({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`ov-card ${className || ''}`}>
      <header className="ov-card-h"><h2>{title}</h2>{aside && <div className="ov-card-a">{aside}</div>}</header>
      {children}
    </section>)
}

/** Trống vì chưa có dữ liệu thật: nói rõ, không vẽ trục rỗng. */
export const EmptyNote = ({ children }: { children: ReactNode }) => <div className="ov-empty">{children}</div>
/** Khối không lấy được số: không được giống như "bằng 0". */
export const FailNote = () => <div className="ov-empty fail">Chưa lấy được số liệu này. Bấm Làm mới để thử lại.</div>
export const ChartSkeleton = ({ height = 220 }: { height?: number }) => <div className="ov-chart-skel" style={{ height }} aria-hidden="true" />
