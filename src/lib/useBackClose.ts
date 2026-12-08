// Nút Back cứng của điện thoại (Android) / cử chỉ vuốt lùi: đóng tấm phủ đang mở thay vì thoát khỏi trang.
// Khi mở tấm phủ ở màn < 768px, đẩy một mục lịch sử cùng địa chỉ; Back bỏ mục đó và gọi onClose.
// Nếu tấm phủ đóng bằng nút (địa chỉ không đổi) thì tự lùi mục đã đẩy để lịch sử không bị dồn.
// `selfBack`: đếm các lần Back do chính hook này gọi (để lần lắng nghe mới, ví dụ React StrictMode gắn lại ngay,
// không nhầm đó là người dùng bấm Back rồi đóng luôn hộp vừa mở).
import { useEffect, useRef } from 'react'

let selfBack = 0
let ownPop = false
// Nghe đầu tiên (đăng ký lúc nạp tệp, trước mọi hook): đánh dấu popstate này do hook tự gọi hay do người dùng.
if (typeof window !== 'undefined') window.addEventListener('popstate', () => { ownPop = selfBack > 0; if (ownPop) selfBack-- })

// Tấm trượt nhỏ (chọn sổ tay, chọn nghiệp vụ) nằm TRONG một hộp: Back chỉ đóng tấm nhỏ, không đóng luôn hộp bên dưới.
let sheetDepth = 0
export const sheetOpened = () => { sheetDepth++ }
export const sheetClosed = () => { sheetDepth = Math.max(0, sheetDepth - 1) }
/** Tấm nhỏ tự lùi một mục lịch sử khi đóng bằng nút: báo để hộp bên dưới không tưởng là người dùng bấm Back. */
export const markSelfBack = () => { selfBack++ }

// Số tấm/hộp đang mở nhờ useBackClose, và popstate hiện tại có do hook tự lùi không: khung chat trang chủ dùng để KHÔNG coi đó là "rời đoạn chat"
let openCount = 0
export const backOpenCount = () => openCount
export const isOwnBackPop = () => ownPop

export function useBackClose(onClose: () => void, active = true) {
  const cb = useRef(onClose); cb.current = onClose
  useEffect(() => {
    if (!active || typeof window === 'undefined' || !window.matchMedia('(max-width: 767px)').matches) return
    const href = window.location.href
    let popped = false
    openCount++
    window.history.pushState({ ...(window.history.state || {}), bk: true }, '')
    const onPop = () => {
      if (ownPop || sheetDepth > 0) return
      popped = true; cb.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      openCount = Math.max(0, openCount - 1)
      if (!popped && window.location.href === href && window.history.state?.bk) { selfBack++; window.history.back() }
    }
  }, [active])
}
