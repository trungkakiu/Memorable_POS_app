// Cầu nối window.desk cho BẢN WEB (thay cho tiến trình chính của Electron cũ).
// Mọi lời gọi tới Memorable API đi qua đường dẫn cùng origin "/api/*": máy chủ web (server/web.cjs) hoặc proxy của Vite
// chuyển tiếp sang Memorable API, nên trình duyệt không vướng CORS và không cần biết địa chỉ máy chủ thật.
// Cố ý KHÔNG khai báo aiChat / aiDocs / aiCompare / scanId: giao diện tự dùng đường AI của máy chủ Memorable,
// nên không có khóa Anthropic nào nằm trong trình duyệt.
import { AUDIO_EXT, IMAGE_EXT } from './api'
import { APP_CONFIG } from './appConfig'
import { TIMEOUT_MS, DOWNLOAD_TIMEOUT_MS, UPLOAD_TIMEOUT_MS, timeoutFor } from './timeouts'

const API_PREFIX = '/api'

const IMAGE_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', jpe: 'image/jpeg', pjpeg: 'image/jpeg', pjp: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', avif: 'image/avif', tif: 'image/tiff', tiff: 'image/tiff', heic: 'image/heic', heif: 'image/heif' }
const AUDIO_MIME: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', webm: 'audio/webm', flac: 'audio/flac', amr: 'audio/amr', wma: 'audio/x-ms-wma', '3gp': 'audio/3gpp' }
const MIME: Record<string, string> = { ...IMAGE_MIME, ...AUDIO_MIME, pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', json: 'application/json', zip: 'application/zip' }
const ALLOWED = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', ...IMAGE_EXT, ...AUDIO_EXT, 'txt', 'md', 'csv', 'tsv', 'log', 'json', 'xml', 'yaml', 'yml', 'zip']

const MAX_UPLOAD = APP_CONFIG.maxUploadMb * 1024 * 1024
const MAX_AUDIO_UPLOAD = APP_CONFIG.maxAudioMb * 1024 * 1024
const mb = (b: number) => Math.round(b / 1048576)
const extOf = (n: string) => String(n || '').split('.').pop()!.toLowerCase()
const maxFor = (name: string) => (AUDIO_EXT.includes(extOf(name)) ? MAX_AUDIO_UPLOAD : MAX_UPLOAD)

const authHeaders = (token?: string | null): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {})
const ok = <T,>(data: T) => ({ ok: true as const, data })
const fail = (error: string) => ({ ok: false as const, error })

function apiUrl(path: string, query?: object) {
  const u = new URL(API_PREFIX + path, window.location.origin)
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v))
  return u.toString()
}

/** fetch có hạn chờ; lỗi mạng / hết hạn được đổi sang thông báo tiếng Việt. */
async function doFetch(url: string, init: RequestInit, timeout = TIMEOUT_MS) {
  const ctrl = new AbortController()
  const t = timeout > 0 ? setTimeout(() => ctrl.abort(), timeout) : undefined // 0 = không giới hạn (câu hỏi AI)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } catch (e) {
    throw new Error((e as Error).name === 'AbortError' ? 'Máy chủ không phản hồi (hết thời gian chờ)' : 'Không kết nối được máy chủ')
  } finally { if (t) clearTimeout(t) }
}

/** Gửi form kèm tiến độ byte (fetch không báo được tiến độ gửi). */
function sendWithProgress(url: string, headers: Record<string, string>, body: FormData, onProgress: (pct: number) => void) {
  return new Promise<{ ok: true; data: { status: number; ok: boolean; json: { RD: unknown; RM: string } | null } } | { ok: false; error: string }>((resolve) => {
    const x = new XMLHttpRequest()
    x.open('POST', url)
    x.timeout = UPLOAD_TIMEOUT_MS
    x.setRequestHeader('Accept', 'application/json')
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v)
    x.upload.onprogress = (e) => { if (e.lengthComputable && e.total) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100))) }
    x.onload = () => resolve(ok({ status: x.status, ok: x.status >= 200 && x.status < 300, json: parseJson(x.responseText) }))
    x.onerror = () => resolve(fail('Không kết nối được máy chủ'))
    x.ontimeout = () => resolve(fail('Máy chủ không phản hồi (hết thời gian chờ)'))
    x.send(body)
  })
}

const parseJson = (text: string) => { try { return JSON.parse(text) } catch { return null } }
const errMsg = async (res: Response) => { try { return ((await res.json()) as { RM?: string }).RM || `HTTP ${res.status}` } catch { return `HTTP ${res.status}` } }

function filenameOf(res: Response, fallback = '') {
  const cd = res.headers.get('content-disposition') || ''
  const m = /filename\*=UTF-8''([^;]+)/i.exec(cd) || /filename="?([^";]+)"?/i.exec(cd)
  if (!m) return fallback
  try { return decodeURIComponent(m[1]) } catch { return m[1] }
}

function toBase64(buf: ArrayBuffer) {
  const a = new Uint8Array(buf); let s = ''
  for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000))
  return btoa(s)
}

/** Kích hoạt tải xuống một Blob ở trình duyệt. */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename || 'tai-xuong'; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Hộp chọn tệp của trình duyệt; đóng hộp thoại không chọn gì thì trả mảng rỗng. */
function chooseFiles(opts: { accept?: string; multiple?: boolean; capture?: boolean }): Promise<File[]> {
  return new Promise((resolve) => {
    const i = document.createElement('input')
    i.type = 'file'; i.multiple = !!opts.multiple
    if (opts.accept) i.accept = opts.accept
    if (opts.capture) i.setAttribute('capture', 'environment')
    i.style.display = 'none'
    document.body.appendChild(i)
    const done = (files: File[]) => { i.remove(); resolve(files) }
    i.addEventListener('change', () => done(Array.from(i.files || [])))
    i.addEventListener('cancel', () => done([]))
    i.click()
  })
}

/** true khi chạy bản web (không phải Electron): chỉ khi đó mới dùng được fetch trực tiếp, vd luồng chữ chạy dần */
export let webShimActive = false
export function installWebShim() {
  if (window.desk) return
  webShimActive = true
  window.desk = {
    request: async ({ method = 'GET', path, query, body, token }) => {
      try {
        const headers: Record<string, string> = { Accept: 'application/json', ...authHeaders(token) }
        let payload: string | undefined
        if (body !== undefined && body !== null) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }
        const res = await doFetch(apiUrl(path, query), { method, headers, body: payload }, timeoutFor(path))
        const text = await res.text(); const json = parseJson(text)
        const ra = Number(res.headers.get('retry-after')); const reset = Number(res.headers.get('ratelimit-reset'))
        return ok({ status: res.status, ok: res.ok, json, text: json ? undefined : text.slice(0, 2000), retryAfter: res.status === 429 ? (ra > 0 ? ra : reset > 0 ? reset : undefined) : undefined })
      } catch (e) { return fail((e as Error).message) }
    },

    download: async ({ method = 'GET', body, path, query, token, filename }) => {
      try {
        const headers: Record<string, string> = { ...authHeaders(token) }
        let payload: string | undefined
        if (body !== undefined && body !== null) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body) }
        const res = await doFetch(apiUrl(path, query), { method, headers, body: payload }, DOWNLOAD_TIMEOUT_MS)
        if (!res.ok) return ok({ ok: false, status: res.status, error: await errMsg(res) })
        const name = filenameOf(res, filename || 'tai-xuong')
        saveBlob(await res.blob(), name)
        return ok({ ok: true, filePath: name })
      } catch (e) { return fail((e as Error).message) }
    },

    uploadForm: async ({ path, query, token, files, confirmMasked, fields, onProgress }) => {
      try {
        const fd = new FormData()
        for (const f of files || []) {
          const ext = extOf(f.name)
          if (!ALLOWED.includes(ext)) return ok({ status: 415, ok: false, json: { RM: `Loại tệp .${ext} không được phép`, RD: null } })
          if (f.bytes.length === 0) return ok({ status: 400, ok: false, json: { RM: 'Tệp rỗng', RD: null } })
          if (f.bytes.length > maxFor(f.name)) return ok({ status: 413, ok: false, json: { RM: AUDIO_EXT.includes(ext) ? `File ghi âm vượt quá ${mb(MAX_AUDIO_UPLOAD)} MB` : `Tệp vượt quá ${mb(MAX_UPLOAD)} MB`, RD: null } })
          fd.append('file', new Blob([f.bytes as BlobPart], { type: MIME[ext] || 'application/octet-stream' }), f.name)
        }
        if (confirmMasked) fd.append('confirm_masked', 'true')
        for (const [k, v] of Object.entries(fields || {})) if (v !== undefined && v !== null && v !== '') fd.append(k, String(v))
        if (onProgress) return await sendWithProgress(apiUrl(path, query), authHeaders(token), fd, onProgress)
        const res = await doFetch(apiUrl(path, query), { method: 'POST', headers: { Accept: 'application/json', ...authHeaders(token) }, body: fd }, timeoutFor(path, UPLOAD_TIMEOUT_MS))
        return ok({ status: res.status, ok: res.ok, json: parseJson(await res.text()) })
      } catch (e) { return fail((e as Error).message) }
    },

    pickFiles: async ({ imagesOnly, audioOnly, camera }) => {
      const exts = imagesOnly ? IMAGE_EXT : audioOnly ? AUDIO_EXT : ALLOWED
      const picked = (await chooseFiles({ accept: exts.map((e) => '.' + e).join(','), multiple: !camera, capture: !!camera })).slice(0, 20)
      const out = await Promise.all(picked.map(async (f) => ({ name: f.name, size: f.size, bytes: f.size <= maxFor(f.name) ? new Uint8Array(await f.arrayBuffer()) : null })))
      return ok(out)
    },

    blob: async ({ path, token }) => {
      try {
        const res = await doFetch(apiUrl(path), { headers: authHeaders(token) }, DOWNLOAD_TIMEOUT_MS)
        if (!res.ok) return ok({ ok: false, status: res.status, error: await errMsg(res) })
        const buf = await res.arrayBuffer()
        const name = filenameOf(res)
        if (buf.byteLength > maxFor(name)) return ok({ ok: false, status: 413, error: 'Tệp quá lớn để xem trước' })
        let mime = (res.headers.get('content-type') || '').split(';')[0]
        if (!mime || mime === 'application/octet-stream') mime = MIME[extOf(name)] || 'application/octet-stream'
        return ok({ ok: true, mime, name, base64: toBase64(buf), size: buf.byteLength })
      } catch (e) { return fail((e as Error).message) }
    },

    // Bản desktop mở tệp bằng Word/Excel/PDF của máy. Trên web: mở trong tab mới nếu trình duyệt xem được, còn lại thì tải về.
    openExternal: async ({ name, base64 }) => {
      const ext = extOf(name)
      if (!ALLOWED.includes(ext)) return fail('Loại tệp này không được mở từ ứng dụng')
      const bin = atob(String(base64 || ''))
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const mime = MIME[ext] || 'application/octet-stream'
      const blob = new Blob([bytes], { type: mime })
      const viewable = mime === 'application/pdf' || mime.startsWith('image/') || mime.startsWith('audio/') || mime === 'text/plain'
      if (viewable && window.open(URL.createObjectURL(blob), '_blank', 'noopener')) return ok(true)
      saveBlob(blob, name)
      return ok(true)
    },

    ping: async () => {
      const t = Date.now()
      try {
        const res = await doFetch(apiUrl('/'), { headers: { Accept: 'application/json' } })
        const json = parseJson(await res.text()) as { RM?: string } | null
        // Máy chủ có trả lời (kể cả 429 vì giới hạn lượt gọi) nghĩa là vẫn kết nối được
        return ok({ online: res.status < 500, ms: Date.now() - t, message: json?.RM })
      } catch { return ok({ online: false, ms: Date.now() - t }) }
    },

    // Địa chỉ máy chủ Memorable do máy chủ web quyết định (MEMORABLE_SERVER), trình duyệt chỉ nhớ email đăng nhập gần nhất.
    getConfig: async () => {
      let email: string | undefined
      try { email = localStorage.getItem('memorable.email') || undefined } catch { /* chế độ riêng tư */ }
      return ok({ serverUrl: window.location.origin, email, defaultServer: window.location.origin })
    },
    setConfig: async (p) => {
      try { if (typeof p.email === 'string') localStorage.setItem('memorable.email', p.email) } catch { /* bỏ qua */ }
      return ok({ serverUrl: window.location.origin, email: p.email })
    },

    info: async () => ok({ version: 'web', electron: '-', node: '-', userData: '', platform: 'web' }),

    toggleFullscreen: async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      } catch { /* trình duyệt từ chối */ }
      return ok(!!document.fullscreenElement)
    },

    saveFile: async ({ content, filename }) => {
      saveBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), filename)
      return ok({ ok: true, filePath: filename })
    },

    openText: async ({ filters }) => {
      const accept = (filters || []).flatMap((f) => f.extensions).map((e) => '.' + e).join(',')
      const [f] = await chooseFiles({ accept })
      if (!f) return ok(null)
      if (f.size > 8 * 1024 * 1024) return fail('Tệp quá lớn (tối đa 8 MB)')
      return ok({ name: f.name, text: await f.text() })
    },
  }
}
