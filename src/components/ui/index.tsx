import { ReactNode, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { Activity, ChevronRight, Inbox, MoreHorizontal, Search, SlidersHorizontal, X } from 'lucide-react'
import { addDays, todayStr, ymd } from '../../lib/format'
import { useUi } from '../../store/ui'
import { useBackClose } from '../../lib/useBackClose'
import PageHead from '../layout/PageHead'
import { Hint } from './Hint'

export { Hint }

export function Modal({ title, onClose, children, footer, size = 'md', closable = true, className }: {
  title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; closable?: boolean; className?: string
}) {
  useBackClose(onClose, closable)
  useEffect(() => {
    if (!closable) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, closable])
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => { if (closable && e.target === e.currentTarget) onClose() }}>
      <div className={clsx('modal', size, className)} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h3>{title}</h3>
          {closable && <button className="icon-btn" onClick={onClose} aria-label="Đóng"><X size={20} /></button>}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>, document.body)
}

export function Field({ label, children, className, hint }: { label: string; children: ReactNode; className?: string; hint?: string }) {
  return (
    <div className={clsx('field', className)}>
      {hint ? <div className="field-lbl"><label>{label}</label><Hint text={hint} /></div> : <label>{label}</label>}
      {children}
    </div>
  )
}

export const Pill = ({ children, tone = '', sm = false }: { children: ReactNode; tone?: '' | 'soft' | 'ok' | 'warn' | 'bad' | 'gray'; sm?: boolean }) =>
  <span className={clsx('pill', tone, sm && 'sm')}>{children}</span>

/** Ô số. Có `onClick` thì cả ô là nút bấm (mở đúng danh sách hay việc ứng với con số), `action` là chữ gợi ý ở góc. */
export function Stat({ label, value, unit, hint, hintTone, icon, onClick, action, disabled }: { label: string; value: ReactNode; unit?: string; hint?: ReactNode; hintTone?: 'up' | 'down'; icon?: ReactNode; onClick?: () => void; action?: string; disabled?: boolean }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag {...(onClick ? { type: 'button' as const, onClick, disabled, 'aria-label': `${label}: ${typeof value === 'string' || typeof value === 'number' ? value : ''}${action ? `. ${action}` : ''}` } : {})} className={clsx('stat', onClick && 'stat-btn')}>
      <div className="stat-top"><span className="stat-ico">{icon ?? <Activity size={17} />}</span><span className="stat-label">{label}</span>{onClick && action && <span className="stat-go">{action}<ChevronRight size={14} aria-hidden /></span>}</div>
      <div className="stat-value">{value}{unit && <small>{unit}</small>}</div>
      {hint != null && <div className={clsx('stat-hint', hintTone)}>{hint}</div>}
    </Tag>
  )
}

export function Empty({ text = 'Chưa có dữ liệu', icon }: { text?: string; icon?: ReactNode }) {
  return <div className="empty adm-empty">{icon ?? <Inbox size={34} strokeWidth={1.5} />}<div className="t">{text}</div></div>
}

/** Tiêu đề trang kiểu cũ: nay hiển thị đúng như PageHead dùng chung (không khung, không vạch màu) để mọi trang thống nhất. */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return <PageHead title={title} desc={subtitle} actions={actions} />
}

export function SearchBox({ value, onChange, placeholder = 'Tìm kiếm…', className, inputRef, onEnter }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string
  inputRef?: React.Ref<HTMLInputElement>; onEnter?: () => void
}) {
  return (
    <div className={clsx('search-box', className)}>
      <Search size={17} />
      {/* type=search + tắt tự điền: tránh trình duyệt đổ email/tên đăng nhập vào ô tìm khi trang có ô mật khẩu (vd Cài đặt AI) */}
      <input ref={inputRef} className="input" type="search" name="q-search" autoComplete="off" data-lpignore="true" data-1p-ignore="true" value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onEnter?.() }} />
    </div>
  )
}

export function Seg<T extends string>({ value, onChange, options, sm }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; sm?: boolean }) {
  return (
    <div className={clsx('seg', sm && 'sm')}>
      {options.map((o) => <button key={o.value} className={clsx(value === o.value && 'on')} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  )
}

export interface MoreItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean; hidden?: boolean; title?: string; on?: boolean }

/** Nút "Thêm": gom các thao tác ít dùng. Menu mở ở lớp trên cùng nên không bị bảng hay khung cuộn cắt mất. */
export function MoreMenu({ items, label = 'Thêm', triggerClass = 'btn outline', icon }: { items: MoreItem[]; label?: string; triggerClass?: string; icon?: ReactNode }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const shown = items.filter((i) => !i.hidden)
  useEffect(() => {
    if (!pos) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setPos(null) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [pos])
  if (!shown.length) return null
  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (pos) return setPos(null)
    const r = e.currentTarget.getBoundingClientRect()
    const z = parseFloat(getComputedStyle(document.documentElement).zoom) || 1 // giao diện quản trị có thể đang phóng to
    const w = 230; const h = shown.length * 38 + 12
    const x = r.right / z - w
    const below = r.bottom / z + 4
    setPos({ x: x < 8 ? r.left / z : x, y: below + h > window.innerHeight / z ? Math.max(8, r.top / z - h - 4) : below })
  }
  return (
    <>
      <button type="button" className={triggerClass} aria-label={label || 'Thêm'} title={label ? undefined : 'Thêm'} aria-haspopup="menu" aria-expanded={!!pos} onClick={open}>{icon ?? <MoreHorizontal size={15} />}{label}</button>
      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-[80]" onClick={(e) => { e.stopPropagation(); setPos(null) }} aria-hidden />
          <div className="more-menu" role="menu" style={{ left: pos.x, top: pos.y }}>
            {shown.map((i) => (
              <button key={i.label} type="button" role="menuitem" className={clsx(i.danger && 'danger', i.on && 'on')} disabled={i.disabled} title={i.title} onClick={(e) => { e.stopPropagation(); setPos(null); i.onClick() }}>{i.icon}{i.label}</button>))}
          </div>
        </>, document.body)}
    </>)
}

/** Thanh tab tối đa `max` tab; các tab còn lại nằm trong "Thêm". Đang ở tab trong "Thêm" thì nút hiện đúng tên tab đó. */
export function TabBar<T extends string>({ value, onChange, options, max = 3 }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; max?: number }) {
  const main = options.slice(0, max)
  const rest = options.slice(max)
  const cur = rest.find((o) => o.value === value)
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <Seg value={value} onChange={onChange} options={main} />
      {rest.length > 0 && <MoreMenu label={cur ? cur.label : 'Thêm'} triggerClass={clsx('btn sm outline', cur && 'tab-on')} items={rest.map((o) => ({ label: o.label, on: o.value === value, onClick: () => onChange(o.value) }))} />}
    </div>)
}

/** Nút "Bộ lọc" kèm số bộ lọc đang bật; bấm để hiện hoặc ẩn phần lọc chi tiết. */
export function FilterButton({ open, onToggle, count }: { open: boolean; onToggle: () => void; count: number }) {
  return <button type="button" className={clsx('btn sm', !open && 'outline')} aria-expanded={open} onClick={onToggle}><SlidersHorizontal size={15} />Bộ lọc{count > 0 && ` (${count})`}</button>
}

export type Range = { from: string; to: string }
export function DateRange({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const t = todayStr()
  const preset = (from: string, to = t) => onChange({ from, to })
  const now = new Date()
  const first = ymd(new Date(now.getFullYear(), now.getMonth(), 1))
  const lastFrom = ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1))
  const lastTo = ymd(new Date(now.getFullYear(), now.getMonth(), 0))
  return (
    <div className="flex items-center gap-2 flex-wrap dr-wrap">
      <select className="select !w-auto !py-1.5 dr-quick" aria-label="Chọn nhanh khoảng thời gian" value="" onChange={(e) => {
        const v = e.target.value
        if (v === 'today') preset(t); else if (v === 'yday') preset(ymd(addDays(now, -1)), ymd(addDays(now, -1)))
        else if (v === '7d') preset(ymd(addDays(now, -6))); else if (v === 'month') preset(first); else if (v === 'last') preset(lastFrom, lastTo)
      }}>
        <option value="">Chọn nhanh…</option><option value="today">Hôm nay</option><option value="yday">Hôm qua</option><option value="7d">7 ngày</option><option value="month">Tháng này</option><option value="last">Tháng trước</option>
      </select>
      <input type="date" className="input !w-auto !py-1.5" value={value.from} max={value.to} onChange={(e) => onChange({ ...value, from: e.target.value })} />
      <span className="text-muted">→</span>
      <input type="date" className="input !w-auto !py-1.5" value={value.to} min={value.from} onChange={(e) => onChange({ ...value, to: e.target.value })} />
    </div>
  )
}

export function Toasts() {
  const toasts = useUi((s) => s.toasts)
  const dismiss = useUi((s) => s.dismiss)
  return (
    <div className="toasts">
      {toasts.map((t) => <div key={t.id} className={clsx('toast', t.kind)} onClick={() => dismiss(t.id)}>{t.text}{t.action && <> — <button type="button" className="underline font-bold bg-transparent border-0 text-inherit cursor-pointer p-0 min-h-[32px]" onClick={(e) => { e.stopPropagation(); t.action!.onClick(); dismiss(t.id) }}>{t.action.label}</button></>}</div>)}
    </div>
  )
}

export function ConfirmHost() {
  const c = useUi((s) => s.confirm)
  const close = useUi((s) => s.closeConfirm)
  if (!c) return null
  return (
    <Modal title={c.title} size="sm" onClose={() => close(false)}
      footer={<>
        <button className="btn outline" onClick={() => close(false)}>Hủy</button>
        <button className={clsx('btn', c.danger && 'danger')} autoFocus onClick={() => close(true)}>{c.okText || 'Đồng ý'}</button>
      </>}>
      <p className="m-0 text-[15px] leading-relaxed" style={{ whiteSpace: "pre-line" }}>{c.message}</p>
    </Modal>
  )
}

/** Hộp nhập chữ (promptDialog): tự focus ô nhập, Enter = đồng ý, Esc = Hủy, không cho để trống / quá ngắn. */
export function PromptHost() {
  const p = useUi((s) => s.prompt)
  const close = useUi((s) => s.closePrompt)
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => { setV(p?.defaultValue ?? ''); setErr('') }, [p])
  if (!p) return null
  const min = p.minLength ?? 1
  const submit = () => {
    const t = v.trim()
    if (t.length < min) { setErr(min <= 1 ? 'Bạn chưa nhập gì.' : `Cần ít nhất ${min} ký tự.`); return }
    close(t)
  }
  return (
    <Modal title={p.title} size="sm" onClose={() => close(null)}
      footer={<>
        <button type="button" className="btn outline" onClick={() => close(null)}>Hủy</button>
        <button type="button" className="btn" onClick={submit}>{p.okText || 'Đồng ý'}</button>
      </>}>
      <form onSubmit={(e) => { e.preventDefault(); submit() }} className="flex flex-col gap-2">
        {p.label && <label htmlFor="prompt-dialog-input" className="text-[14px] font-semibold">{p.label}</label>}
        <input id="prompt-dialog-input" className="input" autoFocus value={v} maxLength={p.maxLength ?? 200} placeholder={p.placeholder}
          onChange={(e) => { setV(e.target.value); setErr('') }} onFocus={(e) => e.target.select()}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); close(null) } }} aria-invalid={!!err} />
        {err && <span className="text-[13px]" style={{ color: 'var(--danger)' }} role="alert">{err}</span>}
      </form>
    </Modal>
  )
}

/** Ô nhập số có định dạng ngăn nghìn. */
export function MoneyInput({ value, onChange, className, placeholder, autoFocus, disabled }: {
  value: number; onChange: (n: number) => void; className?: string; placeholder?: string; autoFocus?: boolean; disabled?: boolean
}) {
  const [txt, setTxt] = useState(value ? String(value) : '')
  useEffect(() => { setTxt((cur) => (Number(cur.replace(/\D/g, '')) === value ? cur : value ? String(value) : '')) }, [value])
  return (
    <input className={clsx('input right', className)} inputMode="numeric" value={txt ? Number(txt).toLocaleString('vi-VN') : ''}
      placeholder={placeholder ?? '0'} autoFocus={autoFocus} disabled={disabled}
      onChange={(e) => { const d = e.target.value.replace(/\D/g, '').slice(0, 12); setTxt(d); onChange(Number(d || 0)) }}
      onFocus={(e) => e.target.select()} />
  )
}
