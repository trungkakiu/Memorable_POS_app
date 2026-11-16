// Ô hỏi ở trang chủ Giám đốc: gửi sang Trợ lý điều hành (POST /executive/assistant) để hỏi được cả số liệu công ty lẫn tài liệu.
// Cùng hội thoại với trang Trợ lý (/ai) và bóng chat. Bên phải là nút tải lên gọn như trang chủ Admin.
import { FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MessageCircleQuestion, Send } from 'lucide-react'
import { useChat } from '../../store/chat'
import UploadButtons from '../drive/UploadButtons'

export default function CeoAsk() {
  const nav = useNavigate()
  const chat = useChat()
  const [q, setQ] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const text = q.trim()
    chat.setExec(true)
    nav('/ai')
    if (text) void chat.ask(text)
    setQ('')
  }
  return (
    <div className="ov-quick">
      <form className="ov-ask" onSubmit={submit} role="search">
        <MessageCircleQuestion size={18} aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hỏi trợ lý về tình hình công ty hoặc tài liệu" aria-label="Hỏi trợ lý" autoComplete="off" />
        <button type="submit" aria-label="Gửi câu hỏi"><Send size={16} /></button>
      </form>
      <div className="ov-upload"><UploadButtons compact /></div>
    </div>)
}
