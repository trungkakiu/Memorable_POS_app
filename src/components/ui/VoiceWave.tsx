// Sóng âm khi đang thu micro kiểu ChatGPT / Gemini: nhiều vạch dọc mảnh (rộng 3px, cách 2px) lấp đầy chiều ngang ô, cao thấp theo
// âm lượng thật, cuộn từ phải sang trái. Vẽ bằng MỘT canvas bằng requestAnimationFrame; chỉ chạy khi component còn hiện (tắt mic là
// component biến mất và vòng vẽ dừng). Im lặng thì các vạch thấp đều. Màu lấy từ CSS `color` của canvas nên theo giao diện Sáng/Tối.
import { useCallback, useEffect, useRef } from 'react'
import clsx from 'clsx'

interface WaveState { hist: number[]; peak: number; last: number }
export interface VoiceWaveCtl { canvas: React.RefObject<HTMLCanvasElement | null>; st: React.RefObject<WaveState>; onLevel: (level: number) => void; reset: () => void; bars: number }

const BAR = 3, GAP = 2, STEP_MS = 45, MIN = 0.08

/** Gắn `onLevel` vào startRecorder({ onLevel }) rồi vẽ <VoiceWave wave={...} />. Tham số `bars` giữ lại cho tương thích, số vạch tính theo chiều rộng thật. */
export function useVoiceWave(bars = 28): VoiceWaveCtl {
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const st = useRef<WaveState>({ hist: [], peak: 0, last: 0 })
  const onLevel = useCallback((level: number) => {
    const s = st.current, now = performance.now()
    s.peak = Math.max(s.peak, Math.max(0, Math.min(1, level)))
    if (now - s.last < STEP_MS) return
    s.last = now
    s.hist.push(s.peak); s.peak = 0
    if (s.hist.length > 600) s.hist.splice(0, s.hist.length - 600)
  }, [])
  const reset = useCallback(() => { st.current = { hist: [], peak: 0, last: performance.now() } }, [])
  return { canvas, st, onLevel, reset, bars }
}

export function VoiceWave({ wave, className, label = 'Đang nghe' }: { wave: VoiceWaveCtl; className?: string; label?: string }) {
  const st = wave.st
  useEffect(() => {
    const cv = wave.canvas.current
    if (!cv) return
    wave.reset()
    const ctx = cv.getContext('2d')
    if (!ctx) return
    let raf = 0, w = 0, h = 0, dpr = 1, color = '#3a7f50', n = 0
    const fit = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1)
      w = cv.clientWidth; h = cv.clientHeight
      cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr))
    }
    fit()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null
    ro?.observe(cv)
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      if (!w || !h) return
      if (n++ % 30 === 0) color = getComputedStyle(cv).color || color
      const s = st.current
      const stride = BAR + GAP
      const count = Math.ceil(w / stride) + 1
      const shift = Math.min(1, (now - s.last) / STEP_MS) * stride // cuộn mượt giữa hai lần lấy mẫu
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = color
      const hist = s.hist
      for (let i = 0; i < count; i++) {
        // i = 0 là vạch ngoài cùng bên phải (mới nhất)
        const v = hist[hist.length - 1 - i]
        const lv = v === undefined ? MIN : Math.max(MIN, Math.min(1, v * 1.15))
        const bh = Math.max(3, lv * (h - 2))
        const x = w - BAR - i * stride - shift + stride
        if (x + BAR < 0) break
        const y = (h - bh) / 2
        ctx.beginPath()
        if (ctx.roundRect) ctx.roundRect(x, y, BAR, bh, BAR / 2); else ctx.rect(x, y, BAR, bh)
        ctx.fill()
      }
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); ro?.disconnect() }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={clsx('vwave', className)} role="status" aria-label={label}>
      <span className="vwave-dot" aria-hidden />
      <canvas className="vwave-bars" ref={wave.canvas} aria-hidden />
    </div>)
}
