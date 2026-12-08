// Khung chờ khi trợ lý đang trả lời: MỘT dòng ("Đang tìm trong tài liệu…") có chấm chuyển động, kèm nút Dừng nhỏ.
// Chỉ là hoạt ảnh phía giao diện (không gọi thêm máy chủ). Câu hỏi về hệ thống trả lời gần như tức thì nên thường không kịp thấy.
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { useChat } from '../../store/chat'
import { Md } from '../shared'

export type ThinkKind = 'docs' | 'web' | 'file'
const LINE: Record<ThinkKind, string> = { docs: 'Đang tìm trong tài liệu', web: 'Đang tìm trên Internet', file: 'Đang đọc tệp của anh/chị' }

/** Câu trả lời đang chạy ra dần: Markdown dựng dần, con trỏ nhấp nháy ở cuối; tự cuộn theo chữ khi người dùng đang xem đoạn cuối, cuộn lên thì hiện nút "↓ Mới". */
function LiveBubble({ text, className }: { text: string; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const follow = useRef(true) // đang đi theo chữ; tắt NGAY khi người dùng lăn lên / chạm / bấm phím lên, bật lại khi họ tự cuộn về sát cuối hoặc bấm "↓ Mới"
  const [below, setBelow] = useState(false)
  const scrollerOf = () => {
    let sc: HTMLElement | null = box.current?.parentElement || null
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement
    return sc || (document.scrollingElement as HTMLElement)
  }
  useEffect(() => {
    const sc = scrollerOf(); if (!sc) return
    const isPage = sc === document.scrollingElement || sc === document.documentElement
    const tgt: HTMLElement | Window = isPage ? window : sc
    const off = () => { follow.current = false }
    const wheel = (e: Event) => { if ((e as WheelEvent).deltaY < 0) off() }
    const keys = (e: Event) => { if (['ArrowUp', 'PageUp', 'Home'].includes((e as KeyboardEvent).key)) off() }
    const onScroll = () => {
      const left = isPage ? document.documentElement.scrollHeight - window.scrollY - window.innerHeight : sc.scrollHeight - sc.scrollTop - sc.clientHeight
      if (left < 40 + (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hc-foot-h')) || 0)) { follow.current = true; setBelow(false) }
    }
    tgt.addEventListener('wheel', wheel, { passive: true }); tgt.addEventListener('touchstart', off, { passive: true }); tgt.addEventListener('touchmove', off, { passive: true })
    window.addEventListener('keydown', keys); tgt.addEventListener('scroll', onScroll, { passive: true })
    return () => { tgt.removeEventListener('wheel', wheel); tgt.removeEventListener('touchstart', off); tgt.removeEventListener('touchmove', off); window.removeEventListener('keydown', keys); tgt.removeEventListener('scroll', onScroll) }
  }, [])
  useEffect(() => {
    const el = box.current; if (!el) return
    if (!follow.current) { setBelow(true); return }
    const sc = scrollerOf()
    const viewBottom = sc === document.scrollingElement ? window.innerHeight : sc.getBoundingClientRect().bottom
    const pad = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--hc-foot-h')) || 90
    const endY = el.getBoundingClientRect().bottom
    if (endY > viewBottom - pad) sc.scrollTop += endY - (viewBottom - pad) + 12
  }, [text])
  return (
    <div ref={box} className={clsx('live-wrap', className)}>
      <div className="rd-bubble bot live" aria-live="off"><Md>{text}</Md></div>
      {below && <button type="button" className="live-new" onClick={(e) => { follow.current = true; setBelow(false); box.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); (e.currentTarget as HTMLElement).blur() }}>↓ Mới</button>}
    </div>)
}

/** Biểu tượng nhỏ (tám tia, tự vẽ) xoay chậm và "thở", đứng trước dòng trạng thái; chữ có dải sáng lướt qua, đổi trạng thái thì chữ mờ dần vào. */
function ThinkMark() {
  return (
    <span className="think-mark" aria-hidden>
      <svg viewBox="0 0 16 16" width="15" height="15" focusable="false"><g stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none"><path d="M8 1.6v12.8M1.6 8h12.8M3.5 3.5l9 9M12.5 3.5l-9 9" /></g></svg>
    </span>)
}
function ThinkLine({ text }: { text: string }) {
  return <span className="think-line"><ThinkMark /><span key={text} className="think-text">{text}</span></span>
}

export default function Thinking({ kind = 'docs', className }: { kind?: ThinkKind; className?: string }) {
  const live = useChat((s) => s.live)
  const [sec, setSec] = useState(0)
  useEffect(() => {
    const t0 = Date.now()
    const id = setInterval(() => setSec((Date.now() - t0) / 1000), 1000)
    return () => clearInterval(id)
  }, [])
  const slow = sec > 15
  if (live?.text) return (
    <>
      <LiveBubble text={live.text} className={className} />
      <div className="think think-live" role="status"><ThinkLine text={live.status || 'Đang viết'} /><button type="button" className="think-stop" onClick={() => useChat.getState().stop()}>Dừng</button></div>
    </>)
  return (
    <div className={clsx('think', className)} role="status" aria-live="polite">
      <ThinkLine text={live?.status || LINE[kind]} />
      {slow && <span className="think-note">câu này khá phức tạp</span>}
      <button type="button" className="think-stop" onClick={() => useChat.getState().stop()}>Dừng</button>
    </div>)
}
