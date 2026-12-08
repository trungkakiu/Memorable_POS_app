// Hai biểu tượng nhỏ dưới câu hỏi của người dùng: Sao chép và Hỏi lại (chủ sản phẩm 21/11/2026).
import { useState } from 'react'
import { Check, Copy, RotateCcw } from 'lucide-react'
import { toast } from '../../store/ui'

export function UserMsgTools({ text, onAgain, disabled }: { text: string; onAgain?: () => void; disabled?: boolean }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500) } catch { toast.error('Không sao chép được') }
  }
  return (
    <div className="umt">
      <button type="button" onClick={() => void copy()} title="Sao chép" aria-label="Sao chép câu hỏi">{done ? <Check size={14} /> : <Copy size={14} />}</button>
      {onAgain && <button type="button" onClick={onAgain} disabled={disabled} title="Hỏi lại" aria-label="Hỏi lại câu này"><RotateCcw size={14} /></button>}
    </div>)
}
