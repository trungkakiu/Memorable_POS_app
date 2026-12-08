// Nút "⋯" cuối mỗi dòng của bảng quản trị: một nút cùng kích thước ở mọi dòng, bấm mở menu thao tác.
// Dòng không có thao tác (ví dụ chính mình) dùng `empty` để vẫn giữ đúng chỗ, cột thao tác thẳng hàng tuyệt đối.
// Menu hiện bằng portal (không bị bảng cắt), đóng khi bấm ra ngoài, nhấn Esc hoặc cuộn.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { MoreHorizontal } from 'lucide-react'

export interface RowMenuItem { label: string; icon?: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }

export default function RowMenu({ items, label, empty }: { items: RowMenuItem[]; label: string; empty?: boolean }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { const t = e.target as Node; if (!box.current?.contains(t) && !btn.current?.contains(t)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus() } }
    const close = () => setOpen(false)
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc)
    window.addEventListener('scroll', close, true); window.addEventListener('resize', close)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) }
  }, [open])
  if (empty || !items.length) return <span className="rm-btn rm-empty" aria-hidden />
  const toggle = () => {
    if (!open && btn.current) { const r = btn.current.getBoundingClientRect(); setPos({ top: r.bottom + 4, right: Math.max(8, window.innerWidth - r.right) }) }
    setOpen(!open)
  }
  return (
    <>
      <button ref={btn} type="button" className="rm-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={toggle}><MoreHorizontal size={18} aria-hidden /></button>
      {open && pos && createPortal(
        <div ref={box} role="menu" className="rm-pop adm-ui" style={{ top: pos.top, right: pos.right }}>
          {items.map((it) => (
            <button key={it.label} type="button" role="menuitem" disabled={it.disabled} className={clsx('rm-it', it.danger && 'is-bad')} onClick={() => { setOpen(false); it.onClick() }}>
              {it.icon}<span>{it.label}</span>
            </button>))}
        </div>, document.body)}
    </>)
}
