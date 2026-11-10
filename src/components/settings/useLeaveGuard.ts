// Hỏi trước khi rời trang hoặc danh mục khi còn thay đổi chưa lưu.
// App dùng HashRouter nên không có useBlocker (chỉ chạy với data router). Thay vào đó, trong lúc còn thay đổi:
//  - bọc navigator.push/replace để chặn Link, NavLink và navigate() ở bất kỳ đâu trong app;
//  - bắt popstate trước router để chặn nút quay lại, trả URL về chỗ cũ rồi mới hỏi;
//  - beforeunload cho tab trình duyệt. Trong Electron không dùng: nó âm thầm chặn đóng cửa sổ mà không hỏi gì.
import { useContext, useEffect, useRef } from 'react'
import { UNSAFE_NavigationContext, useLocation } from 'react-router-dom'

// popstate phát thẳng trên window nên các bộ nghe chạy đúng theo thứ tự đăng ký, cờ capture không có tác dụng.
// Phải đăng ký lúc nạp module (App nhập trang này tĩnh, trước khi HashRouter gắn bộ nghe) thì mới chạy trước router.
let popHandler: ((e: PopStateEvent) => void) | null = null
window.addEventListener('popstate', (e) => popHandler?.(e))

export interface NextPath { pathname: string; search: string }
type NavFn = (to: unknown, state?: unknown, opts?: unknown) => void

const toPath = (to: unknown): NextPath => {
  if (typeof to === 'string') { const u = new URL(to, 'http://x'); return { pathname: u.pathname, search: u.search } }
  const p = (to || {}) as { pathname?: string; search?: string }
  return { pathname: p.pathname || '', search: p.search || '' }
}
const fromHash = (): NextPath => toPath(window.location.hash.replace(/^#/, '') || '/')
const historyIdx = () => (window.history.state as { idx?: number } | null)?.idx ?? 0

export function useLeaveGuard(active: boolean, shouldAsk: (next: NextPath) => boolean, ask: () => Promise<boolean>) {
  const { navigator } = useContext(UNSAFE_NavigationContext)
  const location = useLocation()
  const shouldAskRef = useRef(shouldAsk); shouldAskRef.current = shouldAsk
  const askRef = useRef(ask); askRef.current = ask
  const idx = useRef(historyIdx())
  useEffect(() => { idx.current = historyIdx() }, [location])

  useEffect(() => {
    if (!active) return
    const nav = navigator as unknown as { push: NavFn; replace: NavFn }
    const { push, replace } = nav
    const wrap = (fn: NavFn): NavFn => (to, state, opts) => {
      if (!shouldAskRef.current(toPath(to))) { fn(to, state, opts); return }
      void askRef.current().then((ok) => { if (ok) fn(to, state, opts) })
    }
    nav.push = wrap(push); nav.replace = wrap(replace)

    let restoring = false
    let passing = false
    popHandler = (e) => {
      if (passing) { passing = false; return }
      if (restoring) { restoring = false; e.stopImmediatePropagation(); return }
      if (!shouldAskRef.current(fromHash())) return
      const delta = idx.current - historyIdx()
      if (!delta) return
      e.stopImmediatePropagation()
      restoring = true
      window.history.go(delta)
      void askRef.current().then((ok) => { if (ok) { passing = true; window.history.go(-delta) } })
    }

    const inElectron = /Electron/i.test(window.navigator.userAgent)
    const onUnload = (e: BeforeUnloadEvent) => { e.preventDefault() }
    if (!inElectron) window.addEventListener('beforeunload', onUnload)

    return () => {
      nav.push = push; nav.replace = replace
      popHandler = null
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [active, navigator])
}
