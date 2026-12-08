import { ApiError, get, post } from './api'

// Việc AI đề xuất (máy chủ: /ai-actions). Việc đảo ngược được (soạn nháp riêng) trợ lý làm ngay; việc gửi đi, giao việc, gắn thẻ chờ người có quyền đồng ý.
export type AiActionStatus = 'pending' | 'running' | 'done' | 'rejected' | 'failed' | 'expired'
export interface AiAction {
  id: number; type: string; type_label: string; tier: 'auto' | 'approve' | null
  status: AiActionStatus; status_label: string; source: string; source_label: string
  summary: string; reason: string | null; payload: Record<string, unknown>; preview_markdown: string | null
  requester: { id: number; name: string } | null; requested_by: number | null
  result: Record<string, unknown> | null; error: string | null; link: string | null
  approve_label?: string | null; reject_label?: string | null // chữ riêng trên hai nút (ví dụ "Đã nắm, tôi xử lý")
  created_at: string; expires_at: string; decided_at: string | null; can_approve?: boolean
}
/** Thẻ gọn trong khung chat (kết quả lượt Agent: actions) */
export interface AiActionBrief { id: number; type: string; status: AiActionStatus; summary: string; link?: string | null }

export const listAiActions = (status: 'pending' | 'done' | 'all' = 'pending') => get<AiAction[]>('/ai-actions', { status })
export const approveAiAction = (id: number) => post<AiAction>(`/ai-actions/${id}/approve`, {})
export const rejectAiAction = (id: number, note?: string) => post<AiAction>(`/ai-actions/${id}/reject`, note ? { note } : {})
export const requestAiAction = (body: { type: 'create_draft' | 'ask_expert'; payload: Record<string, unknown>; summary: string; reason?: string }) => post<AiAction>('/ai-actions', body)

export const STATUS_TONE: Record<string, '' | 'soft' | 'ok' | 'warn' | 'bad' | 'gray'> = { pending: 'soft', running: 'soft', done: 'ok', rejected: 'gray', failed: 'bad', expired: 'gray' }
export const STATUS_TEXT: Record<string, string> = { pending: 'Chờ duyệt', running: 'Đang làm', done: 'Đã xong', rejected: 'Đã bỏ qua', failed: 'Không làm được', expired: 'Hết hạn' }

/**
 * Trang của thứ đã tạo, theo giao diện đang dùng: máy chủ trả đường dẫn của giao diện quản lý,
 * giao diện Văn phòng / Sản xuất không có trang sự cố và Hỏi người biết riêng nên đổi sang trang tương ứng.
 */
export function resultLink(a: { link?: string | null; result?: Record<string, unknown> | null }, ui: 'manager' | 'reader' | 'field' = 'manager'): string | null {
  const link = a.link || null
  if (!link) return null
  // Quản lý: câu vừa hỏi nằm ở tab "Tôi đã hỏi" (đề xuất cũ máy chủ trả đường dẫn chưa có tab)
  if (ui === 'manager') return link === '/hoi-nguoi-biet' ? '/hoi-nguoi-biet?tab=mine' : link
  if (link.startsWith('/incidents')) return ui === 'field' ? '/bao-hong' : '/su-co'
  if (link.startsWith('/hoi-nguoi-biet')) return ui === 'field' ? '/tro-ly' : '/me?tab=questions'
  return link
}
export const RESULT_LABEL: Record<string, string> = { create_draft: 'Mở tài liệu nháp', tag_item: 'Mở tài liệu', propose_directive: 'Xem chỉ đạo', open_incident: 'Xem sự cố', ask_expert: 'Xem câu hỏi', create_document: 'Mở tài liệu', field_experience: 'Mở tài liệu nháp' }

// Câu báo lỗi tiếng Việt cho /ai-actions: máy chủ trả RM tiếng Anh, giao diện không in nguyên văn
const RM_VI: [RegExp, string][] = [
  [/no longer pending/i, 'Đề xuất này đã được xử lý'],
  [/has expired/i, 'Đề xuất này đã hết hạn'],
  [/AI action not found/i, 'Không tìm thấy đề xuất này'],
  [/cannot approve/i, 'Bạn không có quyền đồng ý đề xuất này'],
  [/cannot request/i, 'Bạn không được nhờ trợ lý làm việc này'],
  [/turned off/i, 'Tính năng này đang tắt'],
  [/Unknown AI action type/i, 'Loại việc này không còn được hỗ trợ'],
  [/summary is required|must be|is required/i, 'Thông tin đề xuất chưa hợp lệ'],
]
const BY_STATUS: Record<number, string> = { 403: 'Bạn không có quyền làm việc này', 404: 'Không tìm thấy đề xuất này', 409: 'Đề xuất này đã được xử lý', 422: 'Thông tin đề xuất chưa hợp lệ', 429: 'Bạn thao tác hơi nhanh, thử lại sau ít phút', 503: 'Tính năng này đang tắt' }
const VI_CHARS = /[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/i

/** Câu đã là tiếng Việt thì giữ, không thì thay bằng câu chung (dùng cho lỗi khi chạy việc). */
export function viText(msg: string | null | undefined, fallback = 'Không làm được việc này'): string {
  const m = (msg || '').trim()
  if (!m) return fallback
  for (const [re, vi] of RM_VI) if (re.test(m)) return vi
  return VI_CHARS.test(m) ? m : fallback
}

/** Lỗi khi gọi /ai-actions → câu tiếng Việt dễ hiểu. */
export function aiActionErrorText(e: unknown): string {
  if (e instanceof ApiError) {
    for (const [re, vi] of RM_VI) if (re.test(e.message)) return vi
    if (BY_STATUS[e.status]) return BY_STATUS[e.status]
    if (e.status >= 500) return 'Máy chủ đang bận, thử lại sau'
    return viText(e.message, 'Không làm được việc này, thử lại sau')
  }
  return 'Không kết nối được máy chủ, thử lại sau'
}
