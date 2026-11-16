// Biểu tượng (i): giải thích ngắn hiện khi rê chuột (máy tính) hoặc chạm (điện thoại). Thay cho dòng chữ nhỏ dưới ô nhập.
import { useEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'

export function Hint({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const off = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [open])
  return (
    <span ref={box} className="hint-i" data-open={open || undefined}>
      <button type="button" aria-label="Giải thích" aria-expanded={open} title={text} onClick={(e) => { e.preventDefault(); setOpen((v) => !v) }}><Info size={14} aria-hidden /></button>
      <span role="tooltip" className="hint-tip">{text}</span>
    </span>)
}
