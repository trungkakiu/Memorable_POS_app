import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { HelpCircle } from 'lucide-react'

/** Biểu tượng (?) mở bong bóng giải thích đầy đủ. Bấm để mở/đóng (dùng được trên điện thoại), Esc hoặc bấm ra ngoài để đóng. */
export function HelpTip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  return (
    <span className={className ? `st-tip ${className}` : 'st-tip'} ref={box}>
      <button type="button" className="st-more" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={`Giải thích: ${label}`} onClick={() => setOpen(!open)}><HelpCircle size={14} /></button>
      {open && <span id={id} role="tooltip" className="st-pop">{children}</span>}
    </span>)
}
