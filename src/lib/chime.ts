// Tiếng báo khi có thông báo mới: hai nốt ngắn, nhẹ, tạo bằng Web Audio (không cần tệp âm thanh).
// Trình duyệt chỉ cho phát tiếng sau khi người dùng đã bấm vào trang: lần bấm đầu tiên sẽ "mở khóa" âm thanh.
// Bật/tắt lưu ở máy người dùng (localStorage 'memorable.notify.sound', mặc định bật).
const KEY = 'memorable.notify.sound'
let ctx: AudioContext | null = null
let last = 0

export const soundOn = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }
export const setSoundOn = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* chế độ riêng tư: bỏ qua */ } }

function audio() {
  try {
    if (!ctx) { const A = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!A) return null; ctx = new A() }
    return ctx
  } catch { return null }
}

// Mở khóa âm thanh ở lần bấm / chạm đầu tiên
if (typeof window !== 'undefined') {
  const unlock = () => { const a = audio(); if (a && a.state === 'suspended') void a.resume(); window.removeEventListener('pointerdown', unlock) }
  window.addEventListener('pointerdown', unlock)
}

/** Phát tiếng báo (bỏ qua nếu đã tắt tiếng hoặc vừa phát trong 2 giây). `force`: phát thử dù đang tắt. */
export function chime(force = false) {
  if (!force && !soundOn()) return
  const now = Date.now()
  if (!force && now - last < 2000) return // nhiều thông báo cùng lúc: chỉ kêu một lần
  last = now
  const a = audio()
  if (!a) return
  if (a.state === 'suspended') void a.resume()
  const t = a.currentTime + 0.01
  const note = (freq: number, start: number, dur: number) => {
    const o = a.createOscillator(); const g = a.createGain()
    o.type = 'sine'; o.frequency.value = freq
    g.gain.setValueAtTime(0.0001, start)
    g.gain.exponentialRampToValueAtTime(0.18, start + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur)
    o.connect(g); g.connect(a.destination)
    o.start(start); o.stop(start + dur + 0.02)
  }
  note(880, t, 0.22) // La5
  note(1318.5, t + 0.12, 0.32) // Mi6
}
