// Cuộn khung chat: khi có câu trả lời, đưa ĐẦU câu trả lời lên gần đỉnh vùng nhìn thấy (kèm câu hỏi vừa gửi ngay phía trên),
// không kéo xuống đáy. Chữ chạy dần hay dài tới đâu cũng không cuộn thêm. Người dùng tự cuộn thì không giật về.
// Dùng ở /ai, Agent, chat trang chủ, trợ lý của người đọc, chat theo tệp. Cần một phần tử "mốc" (div rỗng) đặt cuối danh sách tin nhắn.
import { RefObject, useEffect, useRef } from 'react'

const USER_BLOCK = '.msg.user, .rd-bubble.me'
const TOP_GAP = 8

/** Phần tử cuộn gần nhất bao quanh danh sách (hoặc cả trang nếu không có khung riêng). */
function scrollerOf(from: HTMLElement | null): HTMLElement {
  for (let el = from; el && el !== document.body; el = el.parentElement) {
    const oy = getComputedStyle(el).overflowY
    if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) return el
  }
  return (document.scrollingElement as HTMLElement) || document.documentElement
}

/** Khối con trực tiếp của danh sách chứa phần tử này. */
const childOf = (root: HTMLElement, el: Element): HTMLElement | null => { let c: Element | null = el; while (c && c.parentElement !== root) c = c.parentElement; return c as HTMLElement | null }

export function anchorTop(scroller: HTMLElement, block: HTMLElement): number {
  const isPage = scroller === document.scrollingElement || scroller === document.documentElement
  const base = isPage ? 0 : scroller.getBoundingClientRect().top
  const view = isPage ? window.innerHeight : scroller.clientHeight
  const r0 = block.getBoundingClientRect()
  // Tin nhắn mới trượt vào bằng hiệu ứng (transform): trừ độ lệch đó để đo vị trí đã ổn định, không bị lệch khi hiệu ứng chạy xong
  const t = getComputedStyle(block).transform
  const ty = t && t !== 'none' ? new DOMMatrix(t).m42 : 0
  const rect = { top: r0.top - ty, bottom: r0.bottom - ty, height: r0.height }
  const cur = isPage ? window.scrollY : scroller.scrollTop
  // Câu hỏi quá cao (hơn 40% khung): chừa lại vài dòng cuối của câu hỏi để vẫn thấy ngay trên đầu câu trả lời
  const top = rect.height > view * 0.4 ? rect.bottom - base - 80 : rect.top - base - TOP_GAP
  return Math.max(0, cur + top)
}

export function useAnchorScroll(end: RefObject<HTMLElement | null>, count: number, busy: boolean, enabled = true) {
  const st = useRef({ users: -1, touched: false })
  useEffect(() => {
    const mark = end.current
    const root = mark?.parentElement
    if (!enabled || !mark || !root) return
    const scroller = scrollerOf(root)
    const target = scroller === document.scrollingElement || scroller === document.documentElement ? window : scroller
    const touch = () => { st.current.touched = true }
    const keys = (e: Event) => { if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes((e as KeyboardEvent).key)) touch() }
    target.addEventListener('wheel', touch, { passive: true })
    target.addEventListener('touchmove', touch, { passive: true })
    target.addEventListener('touchstart', touch, { passive: true }) // vừa chạm là thôi tự cuộn
    target.addEventListener('keydown', keys)
    let mo: MutationObserver | undefined
    let ro: ResizeObserver | undefined
    let tick = 0
    let stop = 0
    const apply = (smooth: boolean) => {
      const users = [...root.querySelectorAll(USER_BLOCK)]
      const last = users[users.length - 1]
      const block = last ? childOf(root, last) : null
      if (!block) return
      if (users.length !== st.current.users) { st.current.touched = false; st.current.users = users.length } // câu hỏi mới: tính lại từ đầu
      if (st.current.touched) return
      scroller.scrollTo({ top: anchorTop(scroller, block), behavior: smooth ? 'smooth' : 'auto' })
    }
    const raf = requestAnimationFrame(() => {
      apply(true)
      // Câu trả lời vẽ xong sau một nhịp (khung còn ngắn nên lần cuộn đầu bị chặn ở đáy): giữ đúng chỗ trong ~2,5 giây đầu, sau đó để yên
      // (khung chat có chiều cao cố định nên phải theo dõi nội dung và kích thước từng tin nhắn bên trong, không phải kích thước khung;
      //  tin nhắn cũ co lại khi tin mới tới, ví dụ mất hàng câu gợi ý, cũng làm vị trí câu hỏi dịch đi)
      const again = () => { cancelAnimationFrame(tick); tick = requestAnimationFrame(() => apply(false)) }
      mo = new MutationObserver(() => { watch(); again() })
      mo.observe(root, { childList: true, subtree: true, characterData: true })
      if (typeof ResizeObserver !== 'undefined') ro = new ResizeObserver(again)
      const watch = () => { if (ro) for (const c of Array.from(root.children)) ro.observe(c) }
      watch()
      // Thêm vài lần kiểm tra lại: một số thay đổi bố cục chỉ lộ ra sau vài khung hình
      const later = [120, 350, 800, 1600].map((ms) => window.setTimeout(again, ms))
      stop = window.setTimeout(() => { mo?.disconnect(); ro?.disconnect(); later.forEach(clearTimeout) }, 2500)
    })
    return () => { cancelAnimationFrame(raf); clearTimeout(stop); cancelAnimationFrame(tick); mo?.disconnect(); ro?.disconnect(); target.removeEventListener('wheel', touch); target.removeEventListener('touchmove', touch); target.removeEventListener('touchstart', touch); target.removeEventListener('keydown', keys) }
  }, [count, busy, enabled]) // eslint-disable-line
}
