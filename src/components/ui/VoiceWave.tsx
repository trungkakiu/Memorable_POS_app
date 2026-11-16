// Sóng âm khi đang thu micro: các cột nhảy theo âm lượng thật, để người dùng biết hệ thống đang nghe.
// Cập nhật thẳng vào DOM (không render lại React mỗi khung hình) nên nhẹ, kể cả trên điện thoại yếu.
import { useCallback, useRef } from 'react'
import clsx from 'clsx'

export interface VoiceWaveCtl { ref: React.RefObject<HTMLDivElement | null>; onLevel: (level: number) => void; bars: number }

/** Gắn `onLevel` vào startRecorder({ onLevel }) rồi vẽ <VoiceWave wave={...} />. */
export function useVoiceWave(bars = 28): VoiceWaveCtl {
  const ref = useRef<HTMLDivElement | null>(null)
  const hist = useRef<number[]>(Array(bars).fill(0))
  const last = useRef(0)
  const onLevel = useCallback((level: number) => {
    const now = performance.now()
    if (now - last.current < 55) return // ~18 khung/giây là đủ mượt
    last.current = now
    const h = hist.current; h.shift(); h.push(Math.max(0, Math.min(1, level)))
    const el = ref.current; if (!el) return
    const kids = el.children
    for (let i = 0; i < kids.length; i++) (kids[i] as HTMLElement).style.transform = `scaleY(${Math.max(0.12, h[i] ?? 0).toFixed(3)})`
  }, [])
  return { ref, onLevel, bars }
}

export function VoiceWave({ wave, className, label = 'Đang nghe' }: { wave: VoiceWaveCtl; className?: string; label?: string }) {
  return (
    <div className={clsx('vwave', className)} role="status" aria-label={label}>
      <span className="vwave-dot" aria-hidden />
      <div className="vwave-bars" ref={wave.ref} aria-hidden>{Array.from({ length: wave.bars }, (_, i) => <i key={i} />)}</div>
    </div>)
}
