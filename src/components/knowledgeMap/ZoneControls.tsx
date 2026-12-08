// Điều khiển một hàng cho bản đồ phân khu: breadcrumb kiêm bộ chọn, menu loại liên kết, menu ⋯, bảng kho của phân khu, nút chú giải "?".
// Không có thanh cuộn ngang; mọi danh sách dài nằm trong popover (có ô tìm khi dài).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import clsx from 'clsx'
import { ArrowLeft, ChevronDown, ChevronRight, CircleHelp, MoreHorizontal, X } from 'lucide-react'

export interface PickItem { id: number; label: string; n: number; color?: string }
const n0 = (x: number) => x.toLocaleString('vi-VN')
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')

/** Popover: đóng khi bấm ra ngoài hoặc Esc (Esc chỉ đóng popover, không lùi mức xem). */
export function Pop({ label, trigger, children, className, align = 'left' }: { label: string; trigger: ReactNode; children: (close: () => void) => ReactNode; className?: string; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const me = useRef(Math.random())
  useEffect(() => {
    const other = (e: Event) => { if ((e as CustomEvent).detail !== me.current) setOpen(false) }
    window.addEventListener('km-pop-open', other)
    return () => window.removeEventListener('km-pop-open', other)
  }, [])
  useEffect(() => {
    if (!open) return
    window.dispatchEvent(new CustomEvent('km-pop-open', { detail: me.current }))
    const off = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', off)
    return () => document.removeEventListener('mousedown', off)
  }, [open])
  return (
    <div className={clsx('km-pop', className)} ref={ref} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }}>
      <button className={clsx('km-pop-btn', open && 'on')} aria-haspopup="true" aria-expanded={open} aria-label={label} onClick={() => setOpen((v) => !v)}>{trigger}</button>
      {open && <div className={clsx('km-pop-menu', align === 'right' && 'right')} role="menu">{children(() => setOpen(false))}</div>}
    </div>)
}

/** Một mục của breadcrumb: tên + ▾, bấm xổ danh sách để đổi (phân khu hoặc kho). */
export function CrumbPick({ label, items, value, ariaLabel, onPick, dot }: { label: string; items: PickItem[]; value: number | null; ariaLabel: string; onPick: (id: number) => void; dot?: string }) {
  const [q, setQ] = useState('')
  const s = fold(q.trim())
  return (
    <Pop label={ariaLabel} className="km-crumb-pop" trigger={<>{dot && <i style={{ background: dot }} aria-hidden="true" />}<span className="t">{label}</span><ChevronDown size={14} aria-hidden="true" /></>}>
      {(close) => (
        <>
          {items.length > 8 && <input className="input km-pop-q" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm…" aria-label="Tìm trong danh sách" />}
          <ul>
            {items.filter((i) => !s || fold(i.label).includes(s)).map((i) => (
              <li key={i.id}><button role="menuitemradio" aria-checked={i.id === value} className={clsx(i.id === value && 'on')} onClick={() => { onPick(i.id); close(); setQ('') }}>
                {i.color && <i style={{ background: i.color }} aria-hidden="true" />}<span className="t">{i.label}</span><small>{n0(i.n)}</small></button></li>))}
          </ul>
        </>)}
    </Pop>)
}

export function Crumbs({ back, canBack, items }: { back: () => void; canBack: boolean; items: { key: string; node: ReactNode }[] }) {
  return (
    <div className="km-crumbs1">
      <button className="km-back1" disabled={!canBack} onClick={back} aria-label="Quay lại"><ArrowLeft size={16} /></button>
      <nav aria-label="Vị trí trên bản đồ"><ol>
        {items.map((it, i) => <li key={it.key}>{i > 0 && <ChevronRight size={13} aria-hidden="true" />}{it.node}</li>)}
      </ol></nav>
    </div>)
}

export function LinksMenu({ all, labels, on, onToggle }: { all: string[]; labels: Record<string, string>; on: Set<string>; onToggle: (k: string, v: boolean) => void }) {
  return (
    <Pop label="Loại liên kết hiện trên bản đồ" align="right" trigger={<><span className="t">Liên kết ({on.size})</span><ChevronDown size={14} aria-hidden="true" /></>}>
      {() => (
        <ul className="km-links-list">
          {all.map((k) => <li key={k}><label><input type="checkbox" checked={on.has(k)} onChange={(e) => onToggle(k, e.target.checked)} />{labels[k] || k}</label></li>)}
          <li className="km-pop-note">Toàn cảnh chỉ hiện bó dây gộp; loại liên kết áp dụng khi mở một phân khu hoặc kho.</li>
        </ul>)}
    </Pop>)
}

export function MoreMenu({ items }: { items: { label: string; on: () => void }[] }) {
  return (
    <Pop label="Thêm" align="right" trigger={<MoreHorizontal size={18} aria-hidden="true" />}>
      {(close) => <ul>{items.map((i) => <li key={i.label}><button role="menuitem" onClick={() => { i.on(); close() }}><span className="t">{i.label}</span></button></li>)}</ul>}
    </Pop>)
}

/** Bảng kho của phân khu đang mở: gập được, bấm kho để phóng tới. Điện thoại: gập sẵn, mở dạng bottom sheet. */
export function ColPanel({ title, items, value, onPick, initialOpen }: { title: string; items: PickItem[]; value: number | null; onPick: (id: number) => void; initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen)
  return (
    <aside className={clsx('km-colpanel', open && 'open')} aria-label="Kho trong phân khu">
      <button className="km-colpanel-head" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="t">{title}</span><small>{items.length} kho</small><ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <ul>
          {items.map((i) => <li key={i.id}><button className={clsx(i.id === value && 'on')} onClick={() => { onPick(i.id); if (window.innerWidth < 640) setOpen(false) }}><span className="t">{i.label}</span><small>{n0(i.n)}</small></button></li>)}
        </ul>)}
    </aside>)
}

/** Chú giải gập thành nút "?" để không che bản đồ. */
export function HelpLegend({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="km-help">
      {open && <div className="km-legend-pop" role="dialog" aria-label="Chú giải">{children}<button className="km-help-x" onClick={() => setOpen(false)} aria-label="Đóng chú giải"><X size={14} /></button></div>}
      <button className="km-help-btn" aria-expanded={open} aria-label="Chú giải" onClick={() => setOpen((v) => !v)}><CircleHelp size={18} /></button>
    </div>)
}
