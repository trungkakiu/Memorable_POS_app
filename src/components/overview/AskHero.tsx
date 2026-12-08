// Ô hỏi + hàng lối tắt tải lên đầu trang Tổng quan (Admin) và trang chủ Giám đốc. Một nơi duy nhất để hai trang luôn giống nhau.
// exec: hỏi Trợ lý điều hành (cả số liệu công ty lẫn tài liệu). Mặc định: hỏi tài liệu, hoặc tìm kiếm khi chưa mở AI (Cấp độ 1).
import { FormEvent, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { MessageCircleQuestion, Search, Send } from 'lucide-react'
import { isPathReleased, useReleaseStage } from '../../lib/releaseStage'
import { useAuth } from '../../store/auth'
import { useChat } from '../../store/chat'
import UploadButtons from '../drive/UploadButtons'

export function AskHero({ big = false, exec = false }: { big?: boolean; exec?: boolean } = {}) {
  const nav = useNavigate()
  const chat = useChat()
  const role = useAuth((s) => s.user?.role)
  const stage = useReleaseStage((s) => s.stage)
  const adminPreview = useReleaseStage((s) => s.adminPreview)
  const aiAllowed = exec || isPathReleased('/ai', role, stage, adminPreview)
  const [q, setQ] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const text = q.trim()
    if (!aiAllowed) {
      nav(text ? `/search?q=${encodeURIComponent(text)}` : '/kho-tri-thuc?kho=all&xem=ds')
      setQ('')
      return
    }
    if (exec) chat.setExec(true)
    nav('/ai')
    if (text) void chat.ask(text) // trang Hỏi đáp dùng chung hội thoại với ô này; câu quá ngắn thì chỉ mở trang
    setQ('')
  }
  const ico = big ? 24 : 18
  return (
    <div className={clsx('ov-quick', big && 'big')}>
      <form className="ov-ask" onSubmit={submit} role="search">
        {aiAllowed ? <MessageCircleQuestion size={ico} aria-hidden /> : <Search size={ico} aria-hidden />}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={exec ? 'Hỏi trợ lý về tình hình công ty hoặc tài liệu' : aiAllowed ? 'Hỏi về tài liệu của công ty' : 'Tìm tài liệu trong kho (tiêu đề, nội dung, thẻ…)'}
          aria-label={exec ? 'Hỏi trợ lý' : aiAllowed ? 'Đặt câu hỏi' : 'Tìm kiếm tài liệu'}
          autoComplete="off"
        />
        <button type="submit" aria-label={aiAllowed ? 'Gửi câu hỏi' : 'Tìm kiếm'}><Send size={big ? 20 : 16} /></button>
      </form>
      <div className="ov-upload"><UploadButtons compact /></div>
    </div>)
}
