// Nói thay gõ: ghi âm bằng micro rồi nhờ máy chủ (AI) chép thành chữ. Dùng chung cho Hỏi trợ lý, Báo hỏng và Ghi kinh nghiệm.
// Nút nói dùng được hai cách trên điện thoại: GIỮ nút để nói, thả tay là gửi; hoặc CHẠM một lần để bắt đầu và chạm lần nữa để dừng.
// Mạng yếu: bản ghi không mất khi gửi lỗi, có thể gửi lại (retry) mà không phải nói lại.
import { PointerEvent, useEffect, useRef, useState } from 'react'
import { Recorder, startRecorder, sttError, transcribeFile } from '../lib/stt'
import { LocalFile } from '../lib/api'
import { toast } from '../store/ui'
import { useVoiceWave } from '../components/ui/VoiceWave'

export type VoiceState = 'off' | 'on' | 'busy'
const HOLD_MS = 450 // giữ lâu hơn mức này thì thả tay là dừng; chạm ngắn thì tiếp tục ghi tới lần chạm sau

export interface VoiceOpts {
  /** Có thì bản ghi được giao cho hàm này (ví dụ gửi thẳng lên máy chủ) thay vì chép thành chữ ngay. Ném lỗi để giữ bản ghi cho lần gửi lại. */
  onFile?: (file: LocalFile) => Promise<void>
  maxSeconds?: number
  /** Có thì tự dừng và gửi khi đã nghe thấy tiếng nói rồi im lặng chừng này mili giây (ví dụ 2000) */
  silenceMs?: number
}

/** state: off (chưa ghi) · on (đang ghi) · busy (đang gửi / chép thành chữ). toggle(): bấm lần 1 bắt đầu, lần 2 dừng và trả chữ. hold: gắn vào nút để giữ-nói. */
export function useVoice(onText: (text: string) => void, opts: VoiceOpts = {}) {
  const [err, setErr] = useState('')
  const [state, setState] = useState<VoiceState>('off')
  const [secs, setSecs] = useState(0)
  const wave = useVoiceWave(30)
  const [kept, setKept] = useState<LocalFile | null>(null) // bản ghi chưa gửi được (mất mạng): giữ lại để gửi lại
  const rec = useRef<Recorder | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const downAt = useRef(0)
  const stopWhenReady = useRef(false) // thả tay trước khi micro kịp mở
  const optsRef = useRef(opts); optsRef.current = opts
  const textRef = useRef(onText); textRef.current = onText
  // Rời trang khi đang ghi thì tắt micro
  useEffect(() => () => { rec.current?.cancel(); rec.current = null; if (timer.current) clearInterval(timer.current) }, [])

  async function deliver(file: LocalFile) {
    setState('busy'); setErr('')
    try {
      if (optsRef.current.onFile) await optsRef.current.onFile(file)
      else {
        const t = await transcribeFile(file, { language: 'vi' })
        const text = (t.text || '').trim()
        if (text) textRef.current(text); else toast.warn('Chưa nghe rõ. Vui lòng bấm nút và nói lại.')
      }
      setKept(null)
    } catch (e) { setKept(file); setErr(sttError(e)) } finally { setState('off'); setSecs(0) }
  }

  async function stop() {
    const r = rec.current; if (!r) return
    rec.current = null
    if (timer.current) clearInterval(timer.current)
    setState('busy')
    let file: LocalFile | null = null
    try { file = await r.stop() } catch (e) { setErr((e as Error).message); setState('off'); setSecs(0); return }
    if (!file) { toast.warn('Chưa nghe thấy gì. Bấm nút và nói to, rõ hơn.'); setState('off'); setSecs(0); return }
    await deliver(file)
  }
  async function start() {
    if (rec.current) return
    setErr(''); setKept(null)
    try {
      let heard = false; let lastLoud = Date.now()
      const onLevel = (l: number) => {
        wave.onLevel(l)
        const quiet = optsRef.current.silenceMs
        if (!quiet) return
        const now = Date.now()
        if (l > 0.12) { heard = true; lastLoud = now } else if (heard && now - lastLoud >= quiet) { heard = false; void stop() }
      }
      rec.current = await startRecorder({ maxSeconds: optsRef.current.maxSeconds ?? 120, onLevel, onLimit: () => void stop() })
      setState('on'); setSecs(0)
      timer.current = setInterval(() => setSecs((s) => s + 1), 1000)
      if (stopWhenReady.current) { stopWhenReady.current = false; void stop() }
    } catch (e) { stopWhenReady.current = false; setErr((e as Error).message) }
  }
  const toggle = () => { if (state === 'on') void stop(); else if (state === 'off') void start() }
  const cancel = () => { rec.current?.cancel(); rec.current = null; stopWhenReady.current = false; if (timer.current) clearInterval(timer.current); setState('off'); setSecs(0) }
  const retry = () => { if (kept && state === 'off') void deliver(kept) }

  // Giữ để nói / chạm để bật-tắt
  const hold = {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return
      ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
      if (state === 'busy') return
      if (state === 'on') { downAt.current = 0; void stop(); return }
      downAt.current = Date.now(); stopWhenReady.current = false; void start()
    },
    onPointerUp: () => {
      const long = downAt.current > 0 && Date.now() - downAt.current >= HOLD_MS
      downAt.current = 0
      if (!long) return
      if (rec.current) void stop(); else stopWhenReady.current = true
    },
    onPointerCancel: () => { downAt.current = 0 },
    onContextMenu: (e: { preventDefault: () => void }) => e.preventDefault(), // giữ lâu trên điện thoại không bật menu chuột phải
  }
  return { state, secs, err, wave, kept, retry, toggle, cancel, hold, start: () => { if (state === 'off') void start() } }
}
