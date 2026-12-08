// Hỏi đáp dạng "chữ chạy ra dần" (SSE): POST /ai/ask/stream phát status {stage,text} · delta {text} · final {kết quả như /ai/ask} · error {code,message}.
// Dự phòng: máy chủ chưa có đường này (404/405/501), không phải trình duyệt web, hoặc luồng đứt giữa chừng → trả null để nơi gọi dùng /ai/ask cũ
// (cùng request_key nên máy chủ không chạy hai lần). Chỉ lỗi do máy chủ báo bằng sự kiện `error` mới được ném ra như ApiError.
import { ApiError, getToken } from './api'
import { webShimActive } from './webShim'

export interface SseHandlers { onStatus?: (text: string, stage?: string) => void; onDelta?: (text: string) => void; onReset?: () => void }
/** Mã lỗi tạm thời của máy chủ stream: tự gửi lại một lần bằng /ai/ask cùng request_key (trả null để nơi gọi dùng đường cũ) */
const RETRY_CODES = new Set(['TIMEOUT', 'SERVER_RESTART'])

/** Đọc luồng SSE: các sự kiện cách nhau bằng dòng trống; mỗi sự kiện có dòng `event:` và một hoặc nhiều dòng `data:` (JSON). */
export async function readSse(body: ReadableStream<Uint8Array>, onEvent: (event: string, data: unknown) => void, onChunk?: () => void, signal?: AbortSignal): Promise<void> {
  const reader = body.getReader(); const dec = new TextDecoder(); let buf = ''
  signal?.addEventListener('abort', () => { reader.cancel().catch(() => undefined) }) // đang chờ read() thì hủy để vòng đọc thoát ngay
  const flush = (block: string) => {
    let ev = 'message'; const data: string[] = []
    for (const ln of block.split(/\r?\n/)) {
      if (ln.startsWith('event:')) ev = ln.slice(6).trim()
      else if (ln.startsWith('data:')) data.push(ln.slice(5).replace(/^ /, ''))
    }
    if (!data.length) return
    const raw = data.join('\n'); let parsed: unknown = raw
    try { parsed = JSON.parse(raw) } catch { /* giữ chuỗi */ }
    onEvent(ev, parsed)
  }
  for (;;) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    const { value, done } = await reader.read()
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    onChunk?.() // kể cả dòng ping ":" cũng tính là còn sống
    if (value) buf += dec.decode(value, { stream: !done })
    let i: number
    while ((i = buf.search(/\r?\n\r?\n/)) >= 0) { flush(buf.slice(0, i)); buf = buf.slice(i).replace(/^\r?\n\r?\n/, '') }
    if (done) { if (buf.trim()) flush(buf); return }
  }
}

const unwrap = (d: unknown) => { const o = d as { RD?: unknown } | null; return (o && typeof o === 'object' && 'RD' in o ? o.RD : d) as Record<string, unknown> }

/** Trả kết quả `final` (hoặc null nếu cần dùng đường cũ). AbortError (người dùng bấm Dừng) được ném lại nguyên. */
export interface StreamLimits { noEventMs?: number; idleMs?: number; deadline?: number }
/** Chốt chống treo: không có gì (kể cả ping) trong noEventMs → bỏ luồng, dùng đường cũ; đã có chữ mà im idleMs → giữ chữ, dùng đường cũ lấy kết quả cuối; quá deadline → lỗi "chậm" (nút Thử lại). */
export async function streamAsk<T>(payload: unknown, h: SseHandlers, signal: AbortSignal, lim: StreamLimits = {}): Promise<{ result: T; streamed: boolean } | null> {
  if (!webShimActive || typeof fetch === 'undefined') return null
  const test = (window as unknown as { __ST?: { noEvent?: number; idle?: number } }).__ST
  const noEventMs = test?.noEvent ?? lim.noEventMs ?? 45_000, idleMs = test?.idle ?? lim.idleMs ?? 60_000
  const inner = new AbortController(); let reason: '' | 'idle' | 'deadline' = ''
  const onUser = () => inner.abort(); signal.addEventListener('abort', onUser)
  let last = Date.now(); let gotDelta0 = false
  const watch = setInterval(() => {
    const now = Date.now()
    if (lim.deadline && now > lim.deadline) { reason = 'deadline'; inner.abort() }
    else if (now - last > (gotDelta0 ? idleMs : noEventMs)) { reason = 'idle'; inner.abort() }
  }, 500)
  try { return await run() } catch (e) {
    if (signal.aborted) throw e
    if ((reason as string) === 'deadline') throw new ApiError('Trợ lý trả lời quá chậm', 504, undefined, 'ai_timeout')
    if ((e as Error).name === 'AbortError') return null
    throw e
  } finally { clearInterval(watch); signal.removeEventListener('abort', onUser) }
  async function run() {
  const token = getToken()
  let res: Response
  try {
    res = await fetch(new URL('/api/ai/ask/stream', window.location.origin).toString(), {
      method: 'POST', signal: inner.signal,
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(payload),
    })
  } catch (e) { if ((e as Error).name === 'AbortError') throw e; return null }
  last = Date.now()
  if (!res.ok || !res.body || !/text\/event-stream/i.test(res.headers.get('content-type') || '')) return null
  let result: T | null = null; let gotDelta = false; let err: ApiError | null = null
  try {
    await readSse(res.body, (ev, d) => {
      const o = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>
      if (ev === 'status') h.onStatus?.(String(o.text ?? ''), o.stage as string | undefined)
      else if (ev === 'delta') { gotDelta = true; gotDelta0 = true; h.onDelta?.(String(o.text ?? '')) }
      else if (ev === 'reset') h.onReset?.()
      else if (ev === 'final') result = unwrap(d) as T
      else if (ev === 'error') err = new ApiError(String(o.message ?? 'Lỗi'), Number(o.status) || 500, undefined, o.code as string | undefined)
    }, () => { last = Date.now() }, inner.signal)
  } catch (e) { if ((e as Error).name === 'AbortError') throw e; return null }
  if (err) { if (RETRY_CODES.has(String((err as ApiError).code || '').toUpperCase())) return null; throw err }
  return result ? { result, streamed: gotDelta } : null
  }
}
