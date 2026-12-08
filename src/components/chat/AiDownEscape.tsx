// Khi AI tạm ngừng: không để người dùng cụt đường. Hai lối thoát, không gọi AI: tìm trong tài liệu và hỏi người biết.
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, MessageCircleQuestion, Search } from 'lucide-react'
import { AskExpertDialog } from './AskExpert'
import type { UiVariant } from './LevelBlocked'

const PRIMARY: Record<UiVariant, string> = { admin: 'btn sm', reader: 'rd-btn sm', field: 'fd-btn primary' }
const SECOND: Record<UiVariant, string> = { admin: 'btn outline sm', reader: 'rd-btn secondary sm', field: 'fd-btn soft' }

export function AiDownEscape({ question, variant = 'admin' }: { question?: string; variant?: UiVariant }) {
  const nav = useNavigate()
  const [open, setOpen] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const q = (question || '').trim()
  const icon = variant === 'field' ? 22 : 15
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2" data-testid="ai-down-escape">
      {sentTo ? <span className="inline-flex items-center gap-1.5 text-[0.92em]"><CheckCircle2 size={icon} />Đã gửi cho {sentTo}. Anh/chị sẽ nhận thông báo khi có câu trả lời.</span> : <>
        <button type="button" className={PRIMARY[variant]} onClick={() => nav(variant === 'field' ? '/huong-dan' : `/search${q.length >= 2 ? `?q=${encodeURIComponent(q)}` : ''}`)}><Search size={icon} />Tìm trong tài liệu</button>
        {q.length >= 5 && <button type="button" className={SECOND[variant]} onClick={() => setOpen(true)}><MessageCircleQuestion size={icon} />Hỏi người biết</button>}
      </>}
      {open && <AskExpertDialog question={q} expert={{ can_ask: true, suggested: null }} onClose={() => setOpen(false)} onSent={(name) => { setSentTo(name); setOpen(false) }} />}
    </div>)
}
