// Bottom sheet dùng chung trong chat (nguồn, đoạn gốc, menu ⋯)
import { ReactNode, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [onClose])
  return createPortal(
    <div className="sh-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="sh" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sh-grip" aria-hidden />
        <div className="sh-head"><b>{title}</b><button type="button" className="sh-x" aria-label="Đóng" onClick={onClose}><X size={18} /></button></div>
        <div className="sh-body">{children}</div>
      </div>
    </div>, document.body)
}

