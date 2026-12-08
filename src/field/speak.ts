// Đọc to câu trả lời cho người lớn tuổi đang làm tay chân, không tiện đọc.
// Ưu tiên giọng AI của máy chủ (FPT.AI, POST /tts → mp3, phát bằng Audio); máy chủ chưa bật hoặc gặp lỗi thì dùng giọng
// tiếng Việt có sẵn trên máy (speechSynthesis). Máy không có giọng Việt mà máy chủ cũng không bật thì không hiện nút "Nghe đọc".
import { useEffect, useState } from 'react'
import { ApiError, deskApi, get, getToken, post } from '../lib/api'
import { plainText } from '../lib/format'
import { toast } from '../store/ui'

const synth = () => (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null)
// Ưu tiên giọng tự nhiên: Edge có sẵn "HoaiMy/NamMinh Online (Natural)", Android có giọng Google, iPhone có "Linh".
// Giọng máy cũ của Windows ("An") đọc cứng nên xếp cuối.
const voiceRank = (v: SpeechSynthesisVoice) => {
  const n = v.name.toLowerCase()
  if (/natural|neural|online/.test(n)) return 0
  if (/google|linh|premium|enhanced/.test(n)) return 1
  if (!v.localService) return 2
  return 3
}
const viVoice = () => {
  const vs = synth()?.getVoices().filter((v) => /^vi([-_]|$)/i.test(v.lang)) || []
  return vs.sort((a, b) => voiceRank(a) - voiceRank(b))[0] || null
}

// ---- Giọng AI của máy chủ ----
let serverOn: boolean | null = null // null = chưa biết
let serverAt = 0
let serverFor = ''
let inflightStatus: Promise<void> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())
const STATUS_TTL = 5 * 60_000

function refreshStatus(force = false) {
  const tk = getToken() || ''
  if (!tk) return Promise.resolve()
  if (!force && serverFor === tk && serverOn !== null && Date.now() - serverAt < STATUS_TTL) return Promise.resolve()
  if (inflightStatus) return inflightStatus
  inflightStatus = get<{ enabled: boolean }>('/tts/status')
    .then((r) => { serverOn = !!r?.enabled }, () => { serverOn = false })
    .then(() => { serverAt = Date.now(); serverFor = tk; inflightStatus = null; emit() })
  return inflightStatus
}
/** Máy chủ báo không dùng được (hết hạn mức, khóa sai, tắt): tạm ngừng gọi, dùng giọng máy cho tới lần kiểm tra sau. */
const markServerDown = () => { serverOn = false; serverAt = Date.now(); emit() }

/** Có đọc to được không: máy chủ bật giọng AI hoặc máy có giọng tiếng Việt (danh sách giọng nạp chậm nên theo dõi voiceschanged). */
export function useCanSpeak() {
  const [local, setLocal] = useState(() => !!viVoice())
  const [, bump] = useState(0)
  useEffect(() => {
    const s = synth()
    const h = () => setLocal(!!viVoice())
    h(); s?.addEventListener('voiceschanged', h)
    const l = () => bump((n) => n + 1)
    listeners.add(l); void refreshStatus()
    return () => { s?.removeEventListener('voiceschanged', h); listeners.delete(l) }
  }, [])
  return serverOn === true || local
}

let audio: HTMLAudioElement | null = null
let audioUrl = ''
let gen = 0 // mỗi lần đọc mới (hoặc dừng) tăng lên để bỏ kết quả tải của lượt cũ

function stopAudio() {
  if (audio) { audio.onended = null; audio.onerror = null; audio.pause(); audio = null }
  if (audioUrl) { URL.revokeObjectURL(audioUrl); audioUrl = '' }
}

export function stopSpeak() { gen++; stopAudio(); synth()?.cancel() }

// Tự đọc to câu trả lời ở màn hình khối Sản xuất: mặc định BẬT; người dùng tắt được, nhớ theo máy.
const AUTO_KEY = 'mem.field.autoSpeak'
export function getAutoSpeak(): boolean {
  try { return localStorage.getItem(AUTO_KEY) !== '0' } catch { return true }
}
export function setAutoSpeak(on: boolean) {
  try { localStorage.setItem(AUTO_KEY, on ? '1' : '0') } catch { /* trình duyệt chặn lưu: chỉ áp cho lần này */ }
}

/** Lấy mp3 từ máy chủ bằng đúng lớp gọi API của giao diện (địa chỉ máy chủ, đăng nhập, bản web và Electron):
 * POST /tts tạo (hoặc lấy từ đệm) rồi GET /tts/audio/:id tải mp3. Ném lỗi có `code` khi máy chủ từ chối. */
export async function fetchAudio(text: string, opt?: { voice?: string; speed?: number }): Promise<Blob> {
  const { id } = await post<{ id: string }>('/tts', { text, ...opt })
  const r = await deskApi().blob({ path: `/tts/audio/${id}`, token: getToken() })
  if (!r.ok || !r.data?.ok || !r.data.base64) throw new ApiError('Không tải được âm thanh', r.data?.status ?? 0)
  const bin = atob(r.data.base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type: 'audio/mpeg' })
}

function playBlob(b: Blob, onEnd?: () => void): Promise<void> {
  stopAudio()
  audioUrl = URL.createObjectURL(b)
  const a = new Audio(audioUrl); audio = a
  a.onended = () => { onEnd?.() }
  return a.play()
}

function browserSpeak(text: string, onEnd?: () => void): boolean {
  const s = synth(); const v = viVoice()
  if (!s || !v) return false
  s.cancel()
  const u = new SpeechSynthesisUtterance(text.slice(0, 3000))
  u.lang = 'vi-VN'; u.voice = v; u.rate = 0.92
  u.onend = () => onEnd?.(); u.onerror = () => onEnd?.()
  s.speak(u)
  return true
}

/** Nghe thử giọng AI (trang Cài đặt): ném lỗi nếu máy chủ không đọc được. */
export async function previewServerVoice(text: string, voice: string, speed: number): Promise<void> {
  stopSpeak()
  const my = gen
  const blob = await fetchAudio(text, { voice, speed })
  if (my !== gen) return
  await playBlob(blob)
}

/** Đọc to đoạn chữ (bỏ ký hiệu Markdown). Trả về false nếu không đọc được. */
export function speak(text: string, onEnd?: () => void): boolean {
  const clean = plainText(text).slice(0, 3000)
  if (!clean) return false
  stopSpeak()
  if (serverOn !== true) {
    // Chưa biết máy chủ có bật không (vừa mở trang): kiểm tra nền cho lần sau, lần này dùng giọng máy
    if (serverOn === null) void refreshStatus()
    return browserSpeak(clean, onEnd)
  }
  const my = gen
  const slow = setTimeout(() => { if (my === gen) toast.info('Đang tải giọng đọc, bạn chờ một chút nhé…') }, 1500)
  fetchAudio(clean)
    .then((b) => (my === gen ? playBlob(b, onEnd) : undefined))
    .catch((e: { code?: string }) => {
      if (my !== gen) return
      if (e?.code && /^tts_(disabled|no_key|bad_key|quota)$/.test(e.code)) markServerDown()
      if (!browserSpeak(clean, onEnd)) { toast.warn('Chưa đọc to được lúc này. Bạn thử lại sau nhé.'); onEnd?.() } // không có giọng máy: báo cho người dùng, rồi cho nút trở lại như cũ
    })
    .finally(() => clearTimeout(slow))
  return true
}
