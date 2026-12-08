import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import clsx from 'clsx'
import { trend, type TrendOpts } from '../../lib/trend'

export interface AdmKpi {
  key?: string
  label: string
  /** null/undefined: hiện "-" (hoặc ô đang tải khi `loading`) */
  value: ReactNode
  /** Dòng phụ ngắn (4-5 từ) */
  sub?: ReactNode
  /** Xu hướng: thay `sub`, tô màu theo nghĩa bằng lib/trend.ts. `delta` là hiệu số, `text` là chữ đi kèm ("so 7 ngày") */
  trend?: { delta: number; text?: string } & TrendOpts
  /** Màu của số: nguy cấp / cảnh báo / tốt (mặc định trung tính) */
  tone?: 'bad' | 'warn' | 'good'
  /** Bấm để chuyển trang */
  to?: string
  /** Bấm để lọc (không dùng cùng `to`) */
  onClick?: () => void
  /** Đang là bộ lọc được chọn */
  active?: boolean
  /** Giải thích dài (tooltip) */
  tip?: string
  /** Ô ít quan trọng: ẩn ở 390 nếu là ô lẻ cuối */
  minor?: boolean
}

/**
 * Hàng KPI đầu trang quản trị: 3-5 ô căn giữa, mỗi ô nhãn + số + dòng phụ/xu hướng, bấm được để lọc hoặc chuyển trang.
 * Dùng: <AdmKpiRow loading={!data} items={[{ label: 'Đang mở', value: 3, tone: 'warn', onClick: () => setF('open'), active: f === 'open' }, { label: 'Xử lý TB', value: '19 phút', trend: { delta: -5, text: 'so tháng trước', goodWhen: 'down' } }]} />
 * 3 ô = lưới 3 cột, 4 ô = 4 cột, 5 ô = 5 cột; từ 640px trở xuống luôn 2 cột.
 */
export function AdmKpiRow({ items, loading, className }: { items: AdmKpi[]; loading?: boolean; className?: string }) {
  const list = items.slice(0, 5)
  const cols = list.length <= 3 ? 'c3' : list.length === 5 ? 'c5' : ''
  return (
    <div className={clsx('adm-kpi-grid adm-kpi-row', cols, className)}>
      {list.map((k, i) => {
        const t = k.trend ? trend(k.trend.delta, k.trend) : null
        const d = k.trend?.delta ?? 0
        const sub = t
          ? <span className={clsx('ov-tile-n', t.cls)}>{t.arrow} {d !== 0 ? `${d > 0 ? '+' : ''}${d}` : ''}{k.trend?.text ? ` ${k.trend.text}` : ''}</span>
          : <span className="ov-tile-n">{k.sub}</span>
        const inner = <>
          <span className="ov-tile-l">{k.label}</span>
          <span className="ov-tile-v">{k.value ?? (loading ? <i className="hm-skel" aria-label="Đang tải" /> : '-')}</span>
          {sub}
        </>
        const cls = clsx('ov-tile', k.tone, k.active && 'on', k.minor && 'adm-minor')
        const key = k.key || `${i}-${k.label}`
        if (k.to) return <Link key={key} to={k.to} className={cls} title={k.tip}>{inner}</Link>
        if (k.onClick) return <button key={key} type="button" className={cls} title={k.tip} aria-pressed={k.active} onClick={k.onClick}>{inner}</button>
        return <div key={key} className={cls} title={k.tip}>{inner}</div>
      })}
    </div>)
}
export default AdmKpiRow
