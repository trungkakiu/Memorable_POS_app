import { useState } from 'react'
import clsx from 'clsx'

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Ngày (giờ máy) cách hôm nay `n` ngày, dạng YYYY-MM-DD */
export const isoDaysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d) }

/**
 * Chọn nhanh khoảng thời gian: Tất cả | 7 | 30 | 90 ngày | Tùy chọn (hai ô ngày). Giá trị là chuỗi YYYY-MM-DD ('' = không giới hạn).
 * Dùng: <AdmRange from={f.from} to={f.to} onChange={(from, to) => setF({ ...f, from, to })} />
 * "N ngày" = từ (hôm nay - (N-1)) đến hôm nay.
 */
export function AdmRange({ from, to, onChange, presets = [7, 30, 90], allowAll = true, label = 'Khoảng thời gian' }: {
  from: string; to: string; onChange: (from: string, to: string) => void
  presets?: number[]; allowAll?: boolean; label?: string
}) {
  const today = iso(new Date())
  const preset = presets.find((n) => from === isoDaysAgo(n - 1) && (to === today || to === ''))
  const all = !from && !to
  const [custom, setCustom] = useState(false)
  const showCustom = custom || (!all && preset == null)
  return (
    <div className="adm-range" role="group" aria-label={label}>
      <div className="adm-range-seg">
        {allowAll && <button type="button" className={clsx(all && !custom && 'on')} aria-pressed={all && !custom} onClick={() => { setCustom(false); onChange('', '') }}>Tất cả</button>}
        {presets.map((n) => <button key={n} type="button" className={clsx(preset === n && !custom && 'on')} aria-pressed={preset === n && !custom} onClick={() => { setCustom(false); onChange(isoDaysAgo(n - 1), today) }}>{n} ngày</button>)}
        <button type="button" className={clsx(showCustom && 'on')} aria-pressed={showCustom} onClick={() => setCustom(!showCustom)}>Tùy chọn</button>
      </div>
      {showCustom && <div className="adm-range-c">
        <label>Từ <input type="date" className="input" value={from} max={to || undefined} onChange={(e) => onChange(e.target.value, to)} /></label>
        <label>Đến <input type="date" className="input" value={to} min={from || undefined} onChange={(e) => onChange(from, e.target.value)} /></label>
      </div>}
    </div>)
}
export default AdmRange
