import { useState } from 'react'
import clsx from 'clsx'
import { AlertTriangle, HelpCircle, RotateCcw } from 'lucide-react'
import { Pill } from '../ui'
import { boolOn, canon, differsFromDefault, display, effective, parseList, validate, type SettingDef } from './registry'

export interface SettingRowProps {
  def: SettingDef
  /** Giá trị đang lưu trên máy chủ; undefined là chưa đặt */
  raw: string | null | undefined
  /** Giá trị đang sửa, chưa lưu */
  draft: string | undefined
  saveError?: string
  disabled?: boolean
  flash?: boolean
  onChange: (v: string) => void
}

function Control({ def, value, disabled, onChange }: { def: SettingDef; value: string; disabled?: boolean; onChange: (v: string) => void }) {
  const [openList, setOpenList] = useState(false)
  if (def.kind === 'bool') {
    const isOn = boolOn(def, value)
    return (
      // Không ghi chữ "Bật/Tắt" cạnh công tắc: công tắc đã cho thấy trạng thái, trình đọc màn hình dùng aria-label + aria-checked
      <span className="st-toggle">
        <button type="button" role="switch" aria-checked={isOn} aria-label={def.title} disabled={disabled} className={clsx('st-switch', isOn && 'on')} onClick={() => onChange(isOn ? 'false' : 'true')}><span /></button>
      </span>)
  }
  if (def.kind === 'select') {
    const known = def.options?.some(([o]) => o === value)
    return (
      <select className="select st-select" aria-label={def.title} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)}>
        {!known && <option value={value} disabled>Giá trị lạ: {value}</option>}
        {def.options?.map(([o, l]) => <option key={o} value={o}>{l}</option>)}
      </select>)
  }
  if (def.kind === 'number') {
    return (
      <span className="st-number">
        <input className="input" inputMode="decimal" aria-label={def.title} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} />
        {def.unit && <span className="st-unit">{def.unit}</span>}
      </span>)
  }
  if (def.kind === 'list') {
    const items = parseList(value)
    if (!openList) return <button type="button" className="btn outline sm" disabled={disabled} onClick={() => setOpenList(true)}>Xem và sửa</button>
    return (
      <textarea className="textarea st-list" aria-label={def.title} disabled={disabled} rows={4} placeholder="Mỗi dòng một giá trị" defaultValue={(items || []).join('\n')}
        onChange={(e) => onChange(JSON.stringify(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean)))} />)
  }
  // Mốc thời gian do hệ thống ghi (VD tạm dừng AI): hiện giờ Việt Nam; nút "Mở lại ngay" xóa trống giá trị
  if (def.time) {
    const has = !!value.trim()
    const past = has && new Date(value).getTime() <= Date.now()
    return (
      <span className="st-time">
        <span className={clsx('st-time-v', !has && 'empty')}>{display(def, value)}{past ? ' (đã qua)' : ''}</span>
        {has && <button type="button" className="btn outline sm" disabled={disabled} onClick={() => onChange('')}>Mở lại ngay</button>}
      </span>)
  }
  if (def.secret) return <input className="input st-text" type="password" autoComplete="new-password" data-lpignore="true" data-1p-ignore="true" aria-label={def.title} disabled={disabled} placeholder="Nhập giá trị mới" value={value} onChange={(e) => onChange(e.target.value)} />
  if (value.length > 60) return <textarea className="textarea st-list" aria-label={def.title} disabled={disabled} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
  return <input className="input st-text" aria-label={def.title} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} />
}

export function SettingRow({ def, raw, draft, saveError, disabled, flash, onChange }: SettingRowProps) {
  const [more, setMore] = useState(false)
  const saved = effective(def, raw)
  const dirty = draft !== undefined
  // Khóa bí mật: ô nhập luôn bắt đầu trống, không đưa giá trị đã lưu ra giao diện
  const value = dirty ? draft : def.secret ? '' : saved
  const error = dirty ? validate(def, draft) : null
  const warning = !error && def.warn ? def.warn(value) : null
  const isSet = raw !== undefined && raw !== null
  const changed = differsFromDefault(def, saved)
  const canReset = def.def !== undefined && !def.time && differsFromDefault(def, value) // khóa thời gian đã có nút "Mở lại ngay"
  const badStored = def.kind === 'list' && parseList(saved) === null
  // Điều khiển đã cho thấy giá trị (công tắc, ô số, danh sách chọn): chỉ ghi thêm khi điều khiển không cho thấy (khóa bí mật, danh sách)
  const status = def.secret ? (isSet ? 'Đã đặt' : 'Chưa đặt') : def.kind === 'list' ? `Đang dùng ${display(def, saved)}` : null
  // Mô tả hiện 2 dòng; chỉ mô tả rất dài (quá 2 dòng) mới cần nút "?" để xem đủ
  const longHelp = def.help.length > 140
  return (
    <div id={`st-${def.key}`} className={clsx('st-row', def.kind === 'bool' && 'bool', dirty && 'dirty', flash && 'flash', !!(error || saveError) && 'bad')}>
      <div className="st-row-text">
        <div className="st-row-title" title={def.key}>
          <span>{def.title}</span>
          {changed && <span className="st-changed">Đã đổi</span>}
          {dirty && <Pill sm tone="warn">Chưa lưu</Pill>}
          {longHelp && <button type="button" className="st-more" aria-expanded={more} aria-label={more ? 'Ẩn giải thích' : 'Xem giải thích đầy đủ'} title={more ? 'Ẩn giải thích' : 'Xem giải thích đầy đủ'} onClick={() => setMore(!more)}><HelpCircle size={14} /></button>}
        </div>
        <p className={clsx('st-row-help', !more && 'clamp')}>{def.help}</p>
        {(status || (changed && def.def !== undefined) || more) && (
          <p className="st-row-meta">
            {status && <span>{status}</span>}
            {changed && def.def !== undefined && <span>Mặc định: {display(def, def.def)}</span>}
            {more && <code className="st-key">{def.key}</code>}
          </p>)}
        {badStored && <p className="st-row-warn"><AlertTriangle size={13} />Giá trị đang lưu không đọc được nên máy chủ đang coi như danh sách trống.</p>}
        {warning && <p className="st-row-warn"><AlertTriangle size={13} />{warning}</p>}
        {(error || saveError) && <p className="st-row-err" role="alert">{error || saveError}</p>}
      </div>
      <div className="st-row-ctl">
        <Control def={def} value={value} disabled={disabled} onChange={onChange} />
        {/* Nút khôi phục chỉ ở dòng đang khác mặc định; dòng khác giữ chỗ trống để các điều khiển thẳng hàng */}
        {canReset
          ? <button type="button" className="btn ghost sm icon st-reset" disabled={disabled} aria-label={`Khôi phục mặc định: ${def.title}`}
            title={`Khôi phục mặc định (${display(def, def.def!)})`} onClick={() => onChange(canon(def, def.def!))}><RotateCcw size={14} /></button>
          : <span className="st-reset-gap" aria-hidden />}
      </div>
    </div>)
}
