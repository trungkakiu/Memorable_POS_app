import { useCallback, useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import { APP_CONFIG } from './appConfig'
import { cacheGet, cacheKey, cachePut, clearOfflineCache, isCacheable, isQueueable, queueAdd, queueList, queueSet, useOffline } from './offline'

type Reply<T> = { ok: boolean; data?: T; error?: string }
interface Desk {
  /** Trả lời theo các đoạn tài liệu công ty (giao diện lấy đoạn từ máy chủ, Claude trả lời trong Electron). */
  aiDocs?: (a: { mode: 'documents' | 'hybrid'; messages: { role: 'user' | 'assistant'; content: string }[]; passages: { id: number; title: string; tier_label: string; text: string }[] }) => Promise<Reply<{ fallback?: string; answer?: string; model?: string }>>
  /** So sánh 2-5 bài bằng Claude trong Electron. */
  aiCompare?: (a: { docs: { id: number; title: string; tier_label?: string; trust_label?: string; effective_date?: string | null; markdown: string }[]; question?: string }) => Promise<Reply<{ fallback?: string; summary?: string; recommendation?: string; gaps?: string[]; common_points?: { point: string; item_ids: number[] }[]; differences?: { topic: string; positions: { item_id: number; statement: string }[] }[]; conflicts?: { topic: string; detail: string; item_ids: number[]; resolution?: string }[]; model?: string }>>
  /** Chat với Claude ngay trong Electron (chế độ Ngoài tài liệu / Internet); có fallback thì giao diện dùng máy chủ. */
  aiChat?: (a: { mode: 'general' | 'web'; messages: { role: 'user' | 'assistant'; content: string }[]; files?: { name: string; bytes: Uint8Array | null }[]; webScope?: string }) => Promise<Reply<{ fallback?: string; answer?: string; model?: string; citations?: { n: number; url: string; title: string; host: string }[]; searches?: number }>>
  /** Đọc CCCD bằng Claude ngay trong Electron (cần ANTHROPIC_API_KEY trong .env); có fallback thì giao diện dùng máy chủ. */
  scanId?: (a: { files: { name: string; bytes: Uint8Array | null }[]; fields: { key: string; label: string; hint?: string }[] }) => Promise<Reply<{ fallback?: string; values?: Record<string, string>; document_type?: string | null; unclear?: string[]; warnings?: string[] }>>
  request: (a: { method?: string; path: string; query?: object; body?: unknown; token?: string | null }) => Promise<Reply<{ status: number; ok: boolean; json: { RD: unknown; RC: number; RM: string } | null; text?: string; retryAfter?: number }>>
  download: (a: { method?: string; body?: unknown; path: string; query?: object; token?: string | null; filename?: string; filters?: { name: string; extensions: string[] }[] }) => Promise<Reply<{ ok: boolean; canceled?: boolean; filePath?: string; error?: string }>>
  uploadForm: (a: { path: string; query?: object; token?: string | null; files: { name: string; bytes: Uint8Array }[]; confirmMasked?: boolean; fields?: Record<string, string | number | boolean | undefined>; onProgress?: (pct: number) => void }) => Promise<Reply<{ status: number; ok: boolean; json: { RD: unknown; RM: string } | null }>>
  pickFiles: (a: { imagesOnly?: boolean; audioOnly?: boolean; camera?: boolean }) => Promise<Reply<{ name: string; size: number; bytes: Uint8Array | null }[]>>
  openExternal: (a: { name: string; base64: string }) => Promise<Reply<boolean>>
  blob: (a: { path: string; token?: string | null }) => Promise<Reply<{ ok: boolean; status?: number; error?: string; mime?: string; name?: string; base64?: string; size?: number }>>
  ping: () => Promise<Reply<{ online: boolean; ms: number; message?: string }>>
  getConfig: () => Promise<Reply<{ serverUrl: string; email?: string; defaultServer?: string }>>
  setConfig: (p: { serverUrl?: string; email?: string }) => Promise<Reply<{ serverUrl: string; email?: string }>>
  info: () => Promise<Reply<{ version: string; electron: string; node: string; userData: string; platform: string }>>
  toggleFullscreen: () => Promise<Reply<boolean>>
  saveFile: (a: { content: string; filename: string; filters?: { name: string; extensions: string[] }[] }) => Promise<Reply<{ ok: boolean; canceled?: boolean; filePath?: string }>>
  openText: (a: { filters?: { name: string; extensions: string[] }[] }) => Promise<Reply<{ name: string; text: string } | null>>
}
declare global { interface Window { desk: Desk } }

export class ApiError extends Error {
  status: number
  errors?: Record<string, string> | unknown
  /** Mã lỗi ổn định từ máy chủ (RD.code), vd ai_credit_exhausted: giao diện dịch theo mã, không dựa vào RM. */
  code?: string
  /** Giây máy chủ yêu cầu chờ (Retry-After) khi bị giới hạn lượt gọi. */
  retryAfter?: number
  /** Các mục gần giống khi máy chủ báo trùng (RD.similar) */
  similar?: { id: number; title: string }[]
  constructor(message: string, status: number, errors?: unknown, code?: string) { super(message); this.status = status; this.errors = errors; this.code = code }
  /** Lỗi tạm thời (mất mạng, máy chủ bận/khởi động lại, quá nhiều lượt gọi): thử lại sau ít giây thường là được. */
  get retryable() { return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500 }
  /** Gộp RM + danh sách lỗi từng trường thành một câu dễ đọc. */
  get full() {
    const e = this.errors
    if (e && typeof e === 'object') {
      const parts = Array.isArray(e) ? e.map((x) => (typeof x === 'string' ? x : JSON.stringify(x)))
        : Object.entries(e as Record<string, unknown>).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
      if (parts.length) return `${this.message} (${parts.join('; ')})`
    }
    return this.message
  }
}

/** Tình trạng "hệ thống đang bận" (429 hoặc mất đường truyền tạm thời) để hiện dải báo kèm nút Thử lại. */
interface BusyState { phase: 'idle' | 'retrying' | 'failed'; tick: number; retryNow: () => void }
export const useApiBusy = create<BusyState>((set, get_) => ({
  phase: 'idle', tick: 0,
  // Bấm "Thử lại": xóa nhớ đệm khung, tăng số đếm để mọi nơi đang báo lỗi tự tải lại
  retryNow: () => { frameCache.clear(); set({ phase: 'retrying', tick: get_().tick + 1 }) },
}))
const setBusy = (phase: BusyState['phase']) => { if (useApiBusy.getState().phase !== phase) useApiBusy.setState({ phase }) }

/** Câu báo lỗi tiếng Anh của máy chủ (RM) → tiếng Việt thường. Khóa so khớp không phân biệt hoa thường. */
const RM_VI: Record<string, string> = {
  'duplicate value': 'Tên này đã có rồi, bạn hãy dùng tên khác.',
  'not found': 'Không tìm thấy nội dung này, có thể đã bị xóa.',
  'forbidden': 'Bạn không có quyền làm việc này.',
  'unauthorized': 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.',
  'internal server error': 'Máy chủ đang gặp sự cố, bạn thử lại sau ít phút nhé.',
  'bad gateway': 'Máy chủ đang khởi động lại, bạn thử lại sau ít phút nhé.',
  'service unavailable': 'Máy chủ đang bận, bạn thử lại sau ít phút nhé.',
  'validation error': 'Thông tin chưa hợp lệ, bạn kiểm tra lại các ô đã nhập.',
  'file content is missing': 'Tệp bị hỏng hoặc không còn nội dung.',
}
/** Việc vẫn làm được khi AI không dùng được (đều không gọi AI) */
const NO_AI_OK = 'Trong lúc chờ, anh/chị vẫn tìm tài liệu, xin biểu mẫu, tính lương và xem số liệu hệ thống được, không cần AI.'
/** AI tạm ngừng (hết hạn mức tài khoản / khóa sai): chuyện gì, khi nào dùng lại, việc nào vẫn làm được */
export const AI_PAUSED_TEXT = `Trợ lý AI đang tạm ngừng, hệ thống đã báo Quản trị viên. Thường dùng lại được sau ít phút (hệ thống tự thử lại). ${NO_AI_OK}`
/** Hết lượt AI trong ngày của riêng người này */
export const AI_DAILY_TEXT = `Anh/chị đã dùng hết lượt hỏi AI trong hôm nay. Từ 0 giờ đêm nay sẽ có lượt mới. ${NO_AI_OK}`
/** Hết ngân sách AI của tháng (chung cả công ty) */
export const AI_BUDGET_TEXT = `Ngân sách AI của tháng này đã dùng hết. Cần Quản trị viên tăng ngân sách thì AI mới dùng lại được. ${NO_AI_OK}`
const RC_VI: Record<string, string> = {
  ai_credit_exhausted: AI_PAUSED_TEXT,
  ai_credentials_invalid: AI_PAUSED_TEXT,
  ai_daily_limit: AI_DAILY_TEXT,
  ai_budget_reached: AI_BUDGET_TEXT,
  duplicate_value: RM_VI['duplicate value'],
  login_locked: 'Đăng nhập sai nhiều lần, tài khoản tạm khóa. Anh/chị thử lại sau ít phút.',
}
/** Câu tiếng Việt cho lỗi tạm thời (mạng/5xx): không lộ mã HTTP hay câu tiếng Anh của máy chủ. */
export const NETWORK_TEXT = 'Chưa kết nối được tới máy chủ. Anh/chị kiểm tra mạng rồi thử lại nhé.'
export const BUSY_TEXT = 'Máy chủ đang bận, anh/chị thử lại sau ít giây nhé.'
/** Hết giờ chờ (504, 408, ai_timeout): máy chủ vẫn chạy nhưng trả lời chậm, khác với "đang bận" */
export const SLOW_TEXT = 'Máy chủ đang trả lời chậm, anh/chị thử lại sau ít giây nhé.'
export const SERVER_TEXT = 'Máy chủ đang gặp sự cố tạm thời, anh/chị thử lại sau ít giây nhé.'
/** Thay cho "Lỗi HTTP 502": mã lỗi thô không bao giờ tới người dùng. */
export const httpFallback = (status: number): string => (status === 0 ? NETWORK_TEXT : status === 408 || status === 504 ? SLOW_TEXT : status === 429 || status === 502 || status === 503 ? BUSY_TEXT : status >= 500 ? SERVER_TEXT : 'Chưa thực hiện được. Anh/chị thử lại sau nhé.')
/** Dịch câu báo lỗi của máy chủ sang tiếng Việt; không biết thì giữ nguyên. */
export const viMessage = (rm: string | undefined | null, code?: string): string => {
  const raw = String(rm ?? '').trim()
  if (code && RC_VI[code]) return RC_VI[code]
  return RM_VI[raw.toLowerCase().replace(/[.!]+$/, '')] || raw
}

let token: string | null = null
let onUnauthorized: (() => void) | null = null
export const setToken = (t: string | null) => { token = t; frameCache.clear(); if (!t) clearOfflineCache() }
export const getToken = () => token
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn }

const desk = () => {
  if (!window.desk) throw new Error('Chưa khởi tạo cầu nối trình duyệt (xem src/lib/webShim.ts)')
  return window.desk
}
export const deskApi = desk

function unwrap<T>(r: Reply<{ status: number; ok: boolean; json: { RD: unknown; RC: number; RM: string } | null; text?: string; retryAfter?: number }>, auth: boolean, get = false): T {
  if (!r.ok || !r.data) throw new ApiError(NETWORK_TEXT, 0)
  const { status, ok, json, text } = r.data
  if (status === 401 && auth) onUnauthorized?.()
  if (!ok) {
    const rd = json?.RD as { errors?: unknown; code?: unknown; similar?: { id: number; title: string }[] } | null
    const code = typeof rd?.code === 'string' ? rd.code : undefined
    // 429 do giới hạn lượt gọi (không phải hạn mức AI có mã riêng): nói bằng tiếng Việt, không lộ câu tiếng Anh của máy chủ
    // rate_limited = giới hạn lượt gọi chung (máy chủ nay luôn gắn mã): dịch và tự thử lại như khi không có mã
    const msg = status === 429 && isPlainRateLimit(code) ? (get ? RATE_LIMIT_TEXT : RATE_LIMIT_TEXT_WRITE) : (status >= 500 && !(code && RC_VI[code]) ? httpFallback(status) : viMessage(json?.RM, code) || httpFallback(status))
    const err = new ApiError(msg, status, rd?.errors, code)
    if (status === 429) err.retryAfter = r.data.retryAfter
    if (Array.isArray(rd?.similar)) err.similar = rd.similar
    throw err
  }
  return (json ? json.RD : null) as T
}

/** 429 do giới hạn lượt gọi chung (không có mã, hoặc mã rate_limited) — khác hạn mức AI (ai_rate_limited) hay khóa đăng nhập (login_locked). */
const isPlainRateLimit = (code?: string) => !code || code === 'rate_limited'
export const RATE_LIMIT_TEXT = 'Bạn thao tác hơi nhanh, hệ thống sẽ tự thử lại sau ít giây'
export const RATE_LIMIT_TEXT_WRITE = 'Bạn thao tác hơi nhanh, vui lòng thử lại sau ít giây'
const sleep = (ms: number) => new Promise((res) => setTimeout(res, ms))

// ---- Giảm lượt gọi khung (thông báo, huy hiệu thanh bên…): chung một lượt khi đang chờ + nhớ đệm ngắn.
// Đệm xóa sạch khi có thao tác ghi thành công (POST/PUT/PATCH/DELETE) hoặc đổi tài khoản, nên số liệu không cũ quá 1 thao tác.
const FRAME_TTL_MS = 30_000
const FRAME_PATHS = new Set(['/notifications', '/reviews/queue', '/reviews/tasks', '/incidents/stats', '/directives/mine', '/me/acks-pending', '/ai/status', '/spaces', '/tags', '/templates', '/user/release', '/user/profile'])
const inflight = new Map<string, Promise<unknown>>()
const frameCache = new Map<string, { at: number; d: unknown }>()
const frameKey = (path: string, query?: Record<string, unknown>) => `${token ? token.slice(-12) : ''}|${path}|${JSON.stringify(query || {})}`
const clearFrameCache = () => { frameCache.clear() }

export interface Opts { query?: Record<string, unknown>; body?: unknown; auth?: boolean }
export function api<T = any>(method: string, path: string, o: Opts = {}): Promise<T> {
  const m = method.toUpperCase()
  if (m !== 'GET') return apiOnce<T>(method, path, o).then((v) => { clearFrameCache(); return v }, (e) => { throw e })
  const k = frameKey(path, o.query)
  const frame = FRAME_PATHS.has(path) && o.auth !== false
  if (frame) { const c = frameCache.get(k); if (c && Date.now() - c.at < FRAME_TTL_MS) return Promise.resolve(c.d as T) }
  const running = inflight.get(k)
  if (running) return running as Promise<T>
  const p = apiGet<T>(method, path, o).then((v) => { if (frame) frameCache.set(k, { at: Date.now(), d: v }); return v })
  inflight.set(k, p)
  const done = () => { inflight.delete(k) }
  p.then(done, done)
  return p
}

/** GET: bị giới hạn lượt gọi (429) thì tự thử lại tối đa 3 lần, tôn trọng Retry-After, có giãn cách.
 * Trong lúc chờ và khi hết lượt thử, bật dải "Hệ thống đang bận" (có nút Thử lại) thay vì để trang trắng. */
const GET_TRIES = 4
async function apiGet<T>(method: string, path: string, o: Opts): Promise<T> {
  let last: unknown
  for (let i = 0; i < GET_TRIES; i++) {
    try { const v = await apiOnce<T>(method, path, o); setBusy('idle'); return v } catch (e) {
      last = e
      if (!(e instanceof ApiError) || e.status !== 429 || !isPlainRateLimit(e.code)) throw e
      if (i === GET_TRIES - 1) { setBusy('failed'); throw e }
      setBusy('retrying')
      const wait = Math.min(20_000, Math.max(e.retryAfter ? e.retryAfter * 1000 : 0, 2000 * (i + 1)) + Math.random() * 500)
      await sleep(wait)
    }
  }
  throw last
}

async function apiOnce<T = any>(method: string, path: string, o: Opts = {}): Promise<T> {
  const auth = o.auth !== false
  const m = method.toUpperCase()
  const key = m === 'GET' && auth && isCacheable(path) ? cacheKey(path, o.query) : null
  const r = await desk().request({ method, path, query: o.query, body: o.body, token: auth ? token : null })
  if (!r.ok || !r.data) {
    // Mất kết nối tới máy chủ (không phải máy chủ trả lỗi)
    useOffline.getState().setOffline(true)
    if (key) {
      const c = cacheGet(key)
      if (c) { useOffline.getState().setStale(true); return c.d as T }
    }
    if (auth && isQueueable(m, path)) {
      queueAdd({ method: m, path, body: o.body ?? {} })
      throw new ApiError('Đang mất kết nối. Nội dung đã được lưu trên máy và sẽ tự gửi khi có mạng trở lại.', 0, { queued: true })
    }
  } else {
    useOffline.getState().setOffline(false)
    if (key && r.data.ok && r.data.json) cachePut(key, r.data.json.RD)
  }
  return unwrap<T>(r, auth, m === 'GET')
}

let flushing = false
/** Gửi lại các việc đã xếp hàng khi mất mạng. Dừng khi vẫn chưa có mạng; máy chủ từ chối thì bỏ mục đó để không gửi lặp mãi. */
export async function flushQueue(): Promise<{ sent: number; failed: number }> {
  if (flushing || !token) return { sent: 0, failed: 0 }
  flushing = true
  let sent = 0, failed = 0
  try {
    let q = queueList()
    while (q.length) {
      const c = q[0]
      const r = await desk().request({ method: c.method, path: c.path, body: c.body, token })
      if (!r.ok || !r.data || r.data.status === 429) break
      if (r.data.ok) sent++; else failed++
      q = q.slice(1)
      queueSet(q)
    }
  } finally { flushing = false }
  if (sent) useOffline.getState().setOffline(false)
  return { sent, failed }
}
export const get = <T = any>(path: string, query?: Record<string, unknown>) => api<T>('GET', path, { query })
export const post = <T = any>(path: string, body?: unknown, query?: Record<string, unknown>) => api<T>('POST', path, { body: body ?? {}, query })
export const put = <T = any>(path: string, body?: unknown) => api<T>('PUT', path, { body: body ?? {} })
export const patch = <T = any>(path: string, body?: unknown) => api<T>('PATCH', path, { body: body ?? {} })
export const del = <T = any>(path: string, query?: Record<string, unknown>) => api<T>('DELETE', path, { query })

export async function download(path: string, query?: Record<string, unknown>, filename?: string, filters?: { name: string; extensions: string[] }[]) {
  const r = await desk().download({ path, query, token, filename, filters })
  if (!r.ok || !r.data) throw new ApiError(r.error || 'Lỗi tải xuống', 0)
  if (!r.data.ok && !r.data.canceled) throw new ApiError(r.data.error || 'Tải xuống thất bại', 0)
  return r.data
}

/** Tải tệp từ một lời gọi POST (vd xuất Word: gửi nội dung, nhận tệp). Bản web: fetch → Blob → tải về. */
export async function downloadPost(path: string, body: unknown, filename?: string) {
  const r = await desk().download({ method: 'POST', body, path, token, filename })
  if (!r.ok || !r.data) throw new ApiError(r.error || 'Lỗi tải xuống', 0)
  if (!r.data.ok && !r.data.canceled) {
    const d = r.data as { error?: string; status?: number }
    if (d.status === 401) onUnauthorized?.()
    throw new ApiError(d.error || 'Tải xuống thất bại', d.status || 0)
  }
  return r.data
}


export interface LocalFile { name: string; size: number; bytes: Uint8Array | null; preview?: string }
/** Mọi loại ảnh máy chủ nhận (đuôi -> kiểu). jfif/jpe/pjpeg/pjp là JPEG đổi đuôi (Windows hay lưu ảnh tải từ web thành .jfif). */
export const IMAGE_MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', jpe: 'image/jpeg', pjpeg: 'image/jpeg', pjp: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif',
}
export const IMAGE_EXT = Object.keys(IMAGE_MIME)
/** Ảnh trình duyệt/ứng dụng không hiển thị được (TIFF, HEIC của iPhone): chỉ tải về; AI vẫn đọc được vì máy chủ tự chuyển sang JPEG. */
export const DOWNLOAD_ONLY_IMAGE = ['tif', 'tiff', 'heic', 'heif']
/** File ghi âm máy chủ nhận (đuôi -> kiểu): chỉ tải về / nghe lại; AI chép lời thành chữ (POST /ai/transcribe, hỏi bằng tệp, nhập tri thức). */
export const AUDIO_MIME: Record<string, string> = {
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg',
  webm: 'audio/webm', flac: 'audio/flac', amr: 'audio/amr', wma: 'audio/x-ms-wma', '3gp': 'audio/3gpp',
}
export const AUDIO_EXT = Object.keys(AUDIO_MIME)
export const ALLOWED_EXT = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', ...IMAGE_EXT, ...AUDIO_EXT, 'txt', 'md', 'csv', 'tsv', 'log', 'json', 'xml', 'yaml', 'yml', 'zip']
/** Giới hạn dung lượng (MB) lấy từ .env: MEMORABLE_MAX_UPLOAD_MB, MEMORABLE_MAX_AUDIO_MB (phải khớp máy chủ) */
export const UPLOAD_MB = APP_CONFIG.maxUploadMb
export const AUDIO_MB = APP_CONFIG.maxAudioMb
export const MAX_UPLOAD = UPLOAD_MB * 1024 * 1024
/** File ghi âm được lớn hơn (cuộc họp dài), đúng giới hạn của máy chủ */
export const MAX_AUDIO_UPLOAD = AUDIO_MB * 1024 * 1024
export const MAX_FILES_PER_REQUEST = 10
const extLower = (n: string) => (n.split('.').pop() || '').toLowerCase()
/** Ảnh xem trực tiếp được trong ứng dụng (ảnh thu nhỏ, phóng to, chèn vào nội dung). */
export const isImageName = (n: string) => n.includes('.') && Boolean(IMAGE_MIME[extLower(n)]) && !DOWNLOAD_ONLY_IMAGE.includes(extLower(n))
/** Mọi tệp ảnh, kể cả loại chỉ tải về. */
export const isAnyImageName = (n: string) => n.includes('.') && Boolean(IMAGE_MIME[extLower(n)])
/** Ảnh/PDF mà AI nhìn được (POST /ai/analyze, /attachments/{id}/ai-extract, /ai/ask-file, /ai/draft-item). */
export const isAiVisionName = (n: string) => isAnyImageName(n) || extLower(n) === 'pdf'
export const isTextName = (n: string) => /\.(txt|md|csv|tsv|log|json|xml|ya?ml)$/i.test(n)
/** File ghi âm (AI chép lời được) */
export const isAudioName = (n: string) => n.includes('.') && Boolean(AUDIO_MIME[extLower(n)])
/** Dung lượng tối đa được gửi cho một tệp */
export const maxBytesFor = (n: string) => (isAudioName(n) ? MAX_AUDIO_UPLOAD : MAX_UPLOAD)

/** Kiểm tra tệp phía máy khách trước khi gửi; trả về thông báo lỗi hoặc null. */
export function checkFile(f: { name: string; size: number }): string | null {
  const ext = f.name.split('.').pop()?.toLowerCase() || ''
  if (!ALLOWED_EXT.includes(ext)) return `Loại .${ext} không được phép`
  if (f.size === 0) return 'Tệp rỗng'
  if (f.size > maxBytesFor(f.name)) return isAudioName(f.name) ? `File ghi âm vượt quá ${AUDIO_MB} MB` : `Tệp quá lớn, tối đa ${UPLOAD_MB} MB. Hãy nén hoặc chia nhỏ rồi tải lại.`
  return null
}

/** Mở hộp chọn tệp. `true`/'image': chỉ ảnh; 'audio': chỉ tệp âm thanh. */
/** `camera`: trên điện thoại mở thẳng máy ảnh; trên máy tính giống 'image'. */
export async function pickLocalFiles(only: boolean | 'image' | 'audio' | 'camera' = false): Promise<LocalFile[]> {
  const r = await desk().pickFiles({ imagesOnly: only === true || only === 'image' || only === 'camera', audioOnly: only === 'audio', camera: only === 'camera' })
  if (!r.ok) throw new ApiError(r.error || 'Không mở được hộp thoại chọn tệp', 0)
  return r.data || []
}
/** Chuyển File (kéo-thả / dán) thành LocalFile. */
export async function fromBrowserFile(f: File): Promise<LocalFile> {
  const bytes = f.size <= maxBytesFor(f.name || '') ? new Uint8Array(await f.arrayBuffer()) : null
  return { name: f.name || `anh-${Date.now()}.png`, size: f.size, bytes }
}

export interface UploadedAtt {
  id: number; filename: string; filetype: string; kind?: string; filesize: number; duplicate_of: number | null; warnings: string[]
  viewable_inline?: boolean; text_source?: string | null; ai_readable?: boolean; text_extracted?: boolean
}
export interface UploadOutcome { file: LocalFile; ok: boolean; att?: UploadedAtt; status?: number; message?: string; findings?: unknown }

/** Tải nhiều tệp (tối đa 10 mỗi yêu cầu) bằng multipart; trả kết quả riêng từng tệp. Không ném lỗi theo từng tệp. */
export async function uploadAttachments(itemId: number, files: LocalFile[], confirmMasked = false): Promise<UploadOutcome[]> {
  const out: UploadOutcome[] = []
  const valid: LocalFile[] = []
  for (const f of files) {
    const bad = checkFile(f)
    if (bad || !f.bytes) out.push({ file: f, ok: false, status: 0, message: bad || 'Không đọc được nội dung tệp' })
    else valid.push(f)
  }
  for (let i = 0; i < valid.length; i += MAX_FILES_PER_REQUEST) {
    const batch = valid.slice(i, i + MAX_FILES_PER_REQUEST)
    const r = await desk().uploadForm({ path: `/items/${itemId}/attachments`, token, files: batch.map((f) => ({ name: f.name, bytes: f.bytes! })), confirmMasked })
    if (!r.ok || !r.data) { batch.forEach((f) => out.push({ file: f, ok: false, status: 0, message: r.error || 'Lỗi tải lên' })); continue }
    const d = r.data
    if (d.status === 401) onUnauthorized?.()
    const rd = (d.json?.RD || {}) as { uploaded?: UploadedAtt[]; rejected?: { filename: string; status: number; message: string; findings?: unknown }[]; errors?: unknown }
    const uploaded = rd.uploaded || []; const rejected = rd.rejected || []
    for (const f of batch) {
      const ok = uploaded.find((u) => u.filename === f.name)
      const rej = rejected.find((x) => x.filename === f.name)
      if (ok) out.push({ file: f, ok: true, att: ok })
      else if (rej) out.push({ file: f, ok: false, status: rej.status, message: rej.message, findings: rej.findings })
      else out.push({ file: f, ok: false, status: d.status, message: (d.status >= 500 ? httpFallback(d.status) : d.json?.RM) || httpFallback(d.status) })
    }
  }
  return out
}

/** Tải một tệp lên mục; ném ApiError nếu bị từ chối. */
export async function uploadAttachment(itemId: number, f: LocalFile, confirmMasked = false) {
  const [o] = await uploadAttachments(itemId, [f], confirmMasked)
  if (!o.ok) throw new ApiError(o.message || 'Tải lên thất bại', o.status || 0)
  return o.att!
}

const blobCache = new Map<number, Promise<{ mime: string; name: string; dataUrl: string; base64: string }>>()
type BlobFile = { mime: string; name: string; base64: string; dataUrl: string }
/** Tải một lần (không qua cache) nội dung tệp đính kèm bằng đường 'view' (xem ảnh) hoặc 'download' (tải về). */
async function loadBlob(id: number, kind: 'view' | 'download'): Promise<BlobFile> {
  const r = await desk().blob({ path: `/attachments/${id}/${kind}`, token })
  if (!r.ok || !r.data) throw new ApiError(r.error || 'Lỗi tải tệp', 0)
  const d = r.data
  if (!d.ok) { if (d.status === 401) onUnauthorized?.(); throw new ApiError((d.status || 0) >= 500 || !d.status ? httpFallback(d.status || 0) : d.error || httpFallback(d.status), d.status || 0) }
  return { mime: d.mime || 'application/octet-stream', name: d.name || '', base64: d.base64 || '', dataUrl: `data:${d.mime};base64,${d.base64}` }
}
/** Tải nội dung tệp đính kèm (có cache) để xem trước. Đường xem ảnh lỗi (trừ hết phiên đăng nhập) thì thử đường tải về. */
export function fetchAttachment(id: number, view = false): Promise<BlobFile> {
  let p = blobCache.get(id)
  if (!p) {
    p = view ? loadBlob(id, 'view').catch((e) => { if (e instanceof ApiError && e.status === 401) throw e; return loadBlob(id, 'download') }) : loadBlob(id, 'download')
    p.catch(() => blobCache.delete(id))
    blobCache.set(id, p)
  }
  return p
}
/** Tải một tệp (ảnh) bất kỳ theo đường dẫn API có đăng nhập, trả về data URL để hiện thẳng trong <img>. */
export async function fetchBlobPath(path: string): Promise<string> {
  const r = await desk().blob({ path, token })
  if (!r.ok || !r.data) throw new ApiError(r.error || 'Lỗi tải ảnh', 0)
  const d = r.data
  if (!d.ok) { if (d.status === 401) onUnauthorized?.(); throw new ApiError((d.status || 0) >= 500 || !d.status ? httpFallback(d.status || 0) : d.error || httpFallback(d.status), d.status || 0) }
  return `data:${d.mime};base64,${d.base64}`
}
export const forgetAttachment = (id: number) => { blobCache.delete(id) }
export const decodeBase64Text = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))

export interface Paged<T> { total: number; page: number; limit: number; pages: number; rows: T[] }

/** Hook tải dữ liệu GET; tự tải lại khi path/query đổi; reload() để tải lại thủ công. */
export function useGet<T = any>(path: string | null, query?: Record<string, unknown>, enabled = true) {
  const [data, setData] = useState<T | undefined>()
  const [loading, setLoading] = useState(!!path && enabled)
  const [error, setError] = useState<ApiError | null>(null)
  const seq = useRef(0)
  const key = JSON.stringify([path, query, enabled])
  const reload = useCallback(async () => {
    if (!path || !enabled) { setLoading(false); return }
    const id = ++seq.current
    setLoading(true)
    try {
      const d = await get<T>(path, query)
      if (id === seq.current) { setData(d); setError(null) }
    } catch (e) {
      if (id === seq.current) setError(e instanceof ApiError ? e : new ApiError((e as Error).message, 0))
    } finally { if (id === seq.current) setLoading(false) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => { reload() }, [reload])
  // Bấm "Thử lại" ở dải "Hệ thống đang bận": chỉ nơi đang báo lỗi mới tải lại
  const tick = useApiBusy((s) => s.tick)
  const lastTick = useRef(tick)
  useEffect(() => { if (tick !== lastTick.current) { lastTick.current = tick; if (error) void reload() } }, [tick]) // eslint-disable-line react-hooks/exhaustive-deps
  return { data, loading, error, reload, setData }
}

/** Hỏi bằng tệp: gửi thẳng tối đa 5 tệp (ảnh/PDF/Word/Excel…) kèm câu hỏi; máy chủ đọc, đối chiếu kho rồi trả lời. Tệp không được lưu. */
export async function askWithFiles<T>(files: LocalFile[], fields: { question?: string; mode?: string; source_policy?: string; item_ids?: string }): Promise<T> {
  const valid = files.filter((f) => f.bytes && !checkFile(f)).slice(0, 5)
  if (!valid.length) throw new ApiError(`Không có tệp hợp lệ để gửi (tối đa ${UPLOAD_MB} MB mỗi tệp, ghi âm ${AUDIO_MB} MB, đúng loại cho phép)`, 422)
  const r = await desk().uploadForm({ path: '/ai/ask-file', token, files: valid.map((f) => ({ name: f.name, bytes: f.bytes! })), fields })
  if (!r.ok || !r.data) throw new ApiError(r.error || 'Không gửi được tệp', 0)
  const d = r.data
  if (d.status === 401) onUnauthorized?.()
  const body = d.json as { RD: unknown; RM: string } | null
  if (!d.ok) { const rd = (body?.RD || null) as { errors?: unknown; skipped?: unknown; code?: string } | null; const code = typeof rd?.code === 'string' ? rd.code : undefined; throw new ApiError((code && RC_VI[code]) || (d.status >= 500 ? '' : body?.RM) || httpFallback(d.status), d.status, rd?.errors ?? rd?.skipped, code) }
  return body?.RD as T
}

/** Gửi tệp (multipart) kèm trường văn bản tới một API AI bất kỳ, trả RD; lỗi HTTP thành ApiError (kèm RD.errors/skipped). */
export async function postFiles<T>(path: string, files: LocalFile[], fields: Record<string, string | number | boolean | undefined>, max = 5): Promise<T> {
  const valid = files.filter((f) => f.bytes && !checkFile(f)).slice(0, max)
  if (!valid.length) throw new ApiError(`Không có tệp hợp lệ để gửi (tối đa ${UPLOAD_MB} MB mỗi tệp, ghi âm ${AUDIO_MB} MB, đúng loại cho phép)`, 422)
  const r = await desk().uploadForm({ path, token, files: valid.map((f) => ({ name: f.name, bytes: f.bytes! })), fields })
  if (!r.ok || !r.data) throw new ApiError(r.error || 'Không gửi được tệp', 0)
  const d = r.data
  if (d.status === 401) onUnauthorized?.()
  const body = d.json as { RD: unknown; RM: string } | null
  if (!d.ok) { const rd = (body?.RD || null) as { errors?: unknown; skipped?: unknown; code?: string } | null; const code = typeof rd?.code === 'string' ? rd.code : undefined; throw new ApiError((code && RC_VI[code]) || (d.status >= 500 ? '' : body?.RM) || httpFallback(d.status), d.status, rd?.errors ?? rd?.skipped, code) }
  return body?.RD as T
}
