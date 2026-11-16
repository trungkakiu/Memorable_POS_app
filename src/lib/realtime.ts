// Nhận thông báo realtime từ máy chủ (GET /notifications/stream, text/event-stream) qua fetch có Authorization.
// Có thông báo mới: làm mới chuông, hiện toast nổi và phát tiếng. Mất kết nối thì thử lại (2s → 4s → … tối đa 30s);
// lượt hỏi lại 45 giây cũ của chuông vẫn chạy làm dự phòng.
import { create } from 'zustand'
import { getToken } from './api'
import { chime } from './chime'
import { useNotices } from '../store/notices'
import type { Notice } from './types'

const API_PREFIX = '/api'
const MAX_TOASTS = 3

interface LiveState {
  toasts: (Notice & { key: number })[]
  connected: boolean
  push: (n: Notice) => void
  dismiss: (key: number) => void
}
let seq = 0
export const useLive = create<LiveState>((set) => ({
  toasts: [], connected: false,
  push: (n) => set((s) => ({ toasts: [{ ...n, key: ++seq }, ...s.toasts.filter((t) => t.id !== n.id)].slice(0, MAX_TOASTS) })),
  dismiss: (key) => set((s) => ({ toasts: s.toasts.filter((t) => t.key !== key) })),
}))

let running = false
let ctrl: AbortController | null = null
let retry = 0
let timer: ReturnType<typeof setTimeout> | null = null

function onNotice(n: Notice) {
  useLive.getState().push({ ...n, status: n.status || 'unread' })
  chime()
  void useNotices.getState().refresh() // số chưa đọc, danh sách chuông, tiêu đề tab, thông báo hệ điều hành khi cửa sổ không được xem
}

async function connect() {
  const token = getToken()
  if (!running || !token) return
  ctrl = new AbortController()
  try {
    const res = await fetch(`${API_PREFIX}/notifications/stream`, { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal: ctrl.signal, cache: 'no-store' })
    if (!res.ok || !res.body) throw new Error(`stream ${res.status}`)
    useLive.setState({ connected: true })
    retry = 0
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let buf = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      let i
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2)
        const ev = /^event: (.+)$/m.exec(block)?.[1]
        const data = /^data: (.+)$/m.exec(block)?.[1]
        if (ev === 'notice' && data) { try { onNotice(JSON.parse(data) as Notice) } catch { /* dòng hỏng: bỏ qua */ } }
      }
    }
  } catch { /* mất mạng, hết phiên, máy chủ khởi động lại: thử lại bên dưới */ }
  useLive.setState({ connected: false })
  if (!running) return
  retry = Math.min(retry + 1, 5)
  timer = setTimeout(() => void connect(), Math.min(30000, 1000 * 2 ** retry))
}

/** Bật nhận thông báo realtime (gọi một lần khi đã đăng nhập). Trả hàm tắt. */
export function startRealtime() {
  if (running) return stopRealtime
  running = true; retry = 0
  void connect()
  return stopRealtime
}
export function stopRealtime() {
  running = false
  if (timer) clearTimeout(timer)
  ctrl?.abort(); ctrl = null
  useLive.setState({ connected: false, toasts: [] })
}
