// Giao diện Sáng / Tối / Theo máy. Lựa chọn lưu theo từng người ở trình duyệt (memorable.theme.u<id>), kèm bản "lần chọn gần nhất"
// (memorable.theme) để script đầu index.html đặt data-theme trước khi vẽ trang, không bị nháy trắng.
import { useEffect, useState } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
const LAST = 'memorable.theme'
const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null)

const read = (k: string): ThemePref | null => { try { const v = localStorage.getItem(k); return v === 'light' || v === 'dark' || v === 'system' ? v : null } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* trình duyệt chặn lưu: vẫn dùng được trong phiên */ } }

let userKey: string | null = null
let pref: ThemePref = read(LAST) || 'system'
const subs = new Set<() => void>()

export const resolveTheme = (p: ThemePref): 'light' | 'dark' => (p === 'system' ? (mq()?.matches ? 'dark' : 'light') : p)
function apply() {
  const t = resolveTheme(pref)
  const el = document.documentElement
  el.setAttribute('data-theme', t)
  el.style.colorScheme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#0e1310' : '#f4f7f5')
  subs.forEach((f) => f())
}
export const getThemePref = () => pref
export function setThemePref(p: ThemePref) {
  pref = p
  write(LAST, p)
  if (userKey) write(userKey, p)
  apply()
}
/** Gọi khi đăng nhập / đổi người: nạp lựa chọn riêng của người đó (chưa có thì giữ lựa chọn hiện tại) */
export function bindThemeUser(id: number | string | null | undefined) {
  userKey = id == null ? null : `${LAST}.u${id}`
  const mine = userKey ? read(userKey) : null
  if (mine) { pref = mine; write(LAST, mine) }
  apply()
}
export function initTheme() {
  apply()
  mq()?.addEventListener?.('change', () => { if (pref === 'system') apply() })
}
export function useThemePref(): [ThemePref, (p: ThemePref) => void] {
  const [, force] = useState(0)
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => { subs.delete(f) } }, [])
  return [pref, setThemePref]
}
