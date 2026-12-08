// Chip "Đang lọc: ... ✕" cho các trang nhật ký mở từ nút "Điều tra" của cảnh báo (bộ lọc đọc từ tham số đường dẫn).
import { X } from 'lucide-react'

export interface FilterChip { label: string; onClear: () => void }

/** Mỗi chip một điều kiện lọc, bấm ✕ bỏ điều kiện đó; có từ 2 chip thì thêm nút "Bỏ hết". */
export default function FilterChips({ chips, onClearAll }: { chips: FilterChip[]; onClearAll: () => void }) {
  if (!chips.length) return null
  return (
    <div className="flt-chips" role="status" aria-label="Đang lọc">
      <span className="flt-t">Đang lọc:</span>
      {chips.map((c) => (
        <span key={c.label} className="flt-chip">
          <span className="flt-l">{c.label}</span>
          <button type="button" aria-label={`Bỏ lọc ${c.label}`} onClick={c.onClear}><X size={14} aria-hidden /></button>
        </span>))}
      {chips.length > 1 && <button type="button" className="flt-all" onClick={onClearAll}>Bỏ hết</button>}
    </div>)
}

/** "2026-11-19T17:00:00.000Z" -> "00:00 20/11" theo giờ Việt Nam */
export const chipTime = (iso: string) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', hourCycle: 'h23' }).format(d)
}
