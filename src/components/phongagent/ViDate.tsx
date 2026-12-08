import { useEffect, useRef, useState } from 'react'
import { CalendarDays } from 'lucide-react'

const toVn = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
const parseVn = (t: string): string => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim())
  if (!m) return ''
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(Date.UTC(y, mo - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : ''
}

/** Ô ngày kiểu Việt Nam dd/mm/yyyy. Giá trị vào/ra là YYYY-MM-DD ('' khi chưa hợp lệ); nút lịch mở bộ chọn ngày của trình duyệt. */
export default function ViDate({ value, onChange, label }: { value: string; onChange: (iso: string) => void; label: string }) {
  const [text, setText] = useState(toVn(value))
  const pick = useRef<HTMLInputElement>(null)
  useEffect(() => { if (value && parseVn(text) !== value) setText(toVn(value)) }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  const bad = text.trim() !== '' && !parseVn(text)
  return (
    <span className="pa-vidate">
      <input className="input" inputMode="numeric" placeholder="dd/mm/yyyy" maxLength={10} aria-label={label} aria-invalid={bad || undefined} value={text}
        onChange={(e) => { setText(e.target.value); onChange(parseVn(e.target.value)) }} />
      <button type="button" className="btn ghost pa-vidate-btn" aria-label="Chọn ngày từ lịch" onClick={() => { try { pick.current?.showPicker() } catch { pick.current?.focus() } }}><CalendarDays size={16} /></button>
      <input ref={pick} type="date" tabIndex={-1} aria-hidden="true" className="pa-vidate-native" value={value} onChange={(e) => { if (e.target.value) { setText(toVn(e.target.value)); onChange(e.target.value) } }} />
      {bad && <small className="pa-vidate-err">Nhập ngày theo dạng dd/mm/yyyy</small>}
    </span>)
}
