// Tự ghi nhận "đã đọc": mở tài liệu đủ lâu (tab đang hiển thị, người dùng còn thao tác) thì báo máy chủ một lần.
// Không còn nút "Tôi đã đọc". Ngưỡng: tối thiểu 20 giây, cộng 1 giây mỗi 25 từ (đọc lướt ~100 từ/phút), tối đa 3 phút;
// hoặc cuộn tới 80% nội dung và ở lại ít nhất 20 giây.
import { useEffect } from 'react'
import { post } from './api'
import { ACK_CHANGED } from './docControl'

export const READ_MIN_SECONDS = 20
export const READ_MAX_SECONDS = 180
export const READ_WORDS_PER_SECOND = 25
export const READ_SCROLL_RATIO = 0.8
export const READ_IDLE_SECONDS = 60

/** Số giây phải mở tab để được tính là đã đọc, theo độ dài (số từ) */
export const readThresholdSeconds = (words: number) => {
  const w = Number.isFinite(words) && words > 0 ? words : 0
  return Math.min(READ_MAX_SECONDS, Math.max(READ_MIN_SECONDS, READ_MIN_SECONDS + Math.ceil(w / READ_WORDS_PER_SECOND)))
}

/** Đã đủ điều kiện ghi nhận chưa: đủ ngưỡng theo độ dài, hoặc cuộn tới 80% và ở ít nhất 20 giây */
export const hasReadEnough = (activeSeconds: number, words: number, scrollRatio = 0) =>
  activeSeconds >= readThresholdSeconds(words) || (scrollRatio >= READ_SCROLL_RATIO && activeSeconds >= READ_MIN_SECONDS)

export const countWords = (text: string | null | undefined) => (text ? (text.match(/\S+/g) || []).length : 0)

/** Số từ của một tài liệu (nội dung + các bước/chi tiết của quy trình) */
export const itemWords = (it: { content?: string | null; detail?: unknown } | null | undefined) => {
  if (!it) return 0
  let n = countWords(it.content)
  if (it.detail) { try { n += countWords(JSON.stringify(it.detail).replace(/[{}[\]":,]/g, ' ')) } catch { /* bỏ qua */ } }
  return n
}

const scrollRatio = () => {
  const d = document.documentElement
  const total = Math.max(d.scrollHeight, document.body?.scrollHeight || 0)
  if (!total) return 0
  return Math.min(1, (window.scrollY + window.innerHeight) / total)
}

const sentKey = (id: number, version: number) => `memorable:read-sent:${id}:${version}`
const wasSent = (k: string) => { try { return sessionStorage.getItem(k) === '1' } catch { return false } }
const markSent = (k: string) => { try { sessionStorage.setItem(k, '1') } catch { /* bỏ qua */ } }

/**
 * Đếm thời gian tab ĐANG HIỂN THỊ và người dùng còn thao tác (không quá 60 giây im lặng); đủ ngưỡng thì gọi một lần.
 * `versionId` rỗng (tài liệu chưa có bản hiện hành) thì không đếm. Lỗi mạng không làm phiền người đọc.
 */
export function useAutoRead(itemId: number | null | undefined, versionId: number | null | undefined, words: number) {
  useEffect(() => {
    if (!itemId || !versionId) return
    const key = sentKey(itemId, versionId)
    if (wasSent(key)) return
    let active = 0
    let lastActivity = Date.now()
    let done = false
    const touch = () => { lastActivity = Date.now() }
    const events = ['scroll', 'pointermove', 'pointerdown', 'keydown', 'touchstart', 'click', 'wheel']
    for (const e of events) window.addEventListener(e, touch, { passive: true })
    let inFlight = false
    const timer = window.setInterval(() => {
      if (done || inFlight || document.visibilityState !== 'visible') return
      if (Date.now() - lastActivity > READ_IDLE_SECONDS * 1000) return
      active += 1
      if (!hasReadEnough(active, words, scrollRatio())) return
      inFlight = true
      post(`/items/${itemId}/read`, { seconds: active, scrolled: scrollRatio() >= READ_SCROLL_RATIO })
        .then(() => { done = true; markSent(key); window.clearInterval(timer); window.dispatchEvent(new Event(ACK_CHANGED)) })
        .catch(() => { active = Math.max(0, active - 10) }) // lỗi mạng: thử lại sau, không làm phiền người đọc
        .finally(() => { inFlight = false })
    }, 1000)
    return () => { window.clearInterval(timer); for (const e of events) window.removeEventListener(e, touch) }
  }, [itemId, versionId, words])
}
