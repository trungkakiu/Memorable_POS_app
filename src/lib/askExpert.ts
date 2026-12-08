// Hỏi người biết: câu hỏi chưa có tài liệu trả lời được chuyển cho người phụ trách (khớp API /knowledge-questions).
import { get, post, postFiles, LocalFile, isImageName } from './api'

export type KqStatus = 'open' | 'answered' | 'closed'
export type KqScope = 'mine' | 'assigned' | 'all'
export interface KqPerson { id: number; name: string }
export interface KQuestion {
  id: number; question: string; status: KqStatus
  asker: KqPerson | null; assignee: KqPerson | null; space: KqPerson | null
  answer: string | null; answered_at: string | null; item_id: number | null; created_at: string; waiting_hours: number | null
  /** Người xem mở được tài liệu sinh từ câu trả lời (nháp chưa duyệt thì người hỏi chưa mở được) */
  item_viewable?: boolean
  /** Lý do đóng (nếu có) và người đóng */
  close_reason?: string | null; closed_by?: number | null
  /** Số lượt hỏi cùng nội dung đã gộp thành dòng này (câu giao cho tôi, đang mở) và mã các lượt */
  repeat_count?: number; merged_ids?: number[]
  /** Ảnh người hỏi đính kèm (xem nội dung qua GET /knowledge-questions/:id/photos/:photoId). Câu cũ: mảng rỗng hoặc không có */
  photos?: { id: number; filename: string }[]
}
/** Khối `expert` trong câu trả lời /ai/ask khi không đủ thông tin (không có ở câu vượt cấp) */
export interface ExpertInfo { can_ask: boolean; suggested: { id: number; name: string; reason?: string | null } | null; space_id?: number | null }

export const KQ_STATUS_TEXT: Record<KqStatus, string> = { open: 'Đang chờ trả lời', answered: 'Đã trả lời', closed: 'Đã đóng' }
export const KQ_CHANGED = 'memorable:kq-changed'
export const kqChanged = () => { assignedCache = null; window.dispatchEvent(new Event(KQ_CHANGED)) }

/** Danh sách có thể là mảng hoặc bọc trong một khóa: đọc cả hai để không vỡ khi máy chủ đổi cách bọc */
export function rowsOf<T>(r: unknown): T[] {
  if (Array.isArray(r)) return r as T[]
  if (r && typeof r === 'object') for (const k of ['questions', 'rows', 'items', 'data']) { const v = (r as Record<string, unknown>)[k]; if (Array.isArray(v)) return v as T[] }
  return []
}

export const listQuestions = (scope: KqScope, status?: KqStatus | '') =>
  get<unknown>('/knowledge-questions', { scope, ...(status ? { status } : {}) }).then((r) => rowsOf<KQuestion>(r))
/**
 * Câu giao cho tôi đang mở: MỘT nguồn dùng chung cho huy hiệu thanh bên và trang Câu hỏi chờ trả lời.
 * Gộp các lần gọi cùng lúc (StrictMode, thanh bên + trang) thành một yêu cầu và giữ kết quả vài giây; kqChanged() xóa bộ nhớ.
 */
const ASSIGNED_TTL_MS = 10000
let assignedCache: { at: number; rows: KQuestion[] } | null = null
let assignedInflight: Promise<KQuestion[]> | null = null
export function assignedOpenQuestions(): Promise<KQuestion[]> {
  if (assignedCache && Date.now() - assignedCache.at < ASSIGNED_TTL_MS) return Promise.resolve(assignedCache.rows)
  if (!assignedInflight) {
    assignedInflight = listQuestions('assigned', 'open')
      .then((rows) => { assignedCache = { at: Date.now(), rows }; return rows })
      .finally(() => { assignedInflight = null })
  }
  return assignedInflight
}
export const askExpert = (body: { question: string; space_id?: number; assignee_id?: number; source?: 'ask_fail' | 'manual' }) => post<KQuestion>('/knowledge-questions', body)
export const answerQuestion = (id: number, body: { answer: string; make_doc: boolean; title?: string }) => post<KQuestion & { item_id?: number | null; item_status?: string | null; published?: boolean; warnings?: string[] }>(`/knowledge-questions/${id}/answer`, body)
export const reassignQuestion = (id: number, assignee_id: number) => post<KQuestion>(`/knowledge-questions/${id}/reassign`, { assignee_id })
export const closeQuestion = (id: number, reason?: string) => post<KQuestion>(`/knowledge-questions/${id}/close`, reason ? { reason } : {})

/** "chờ 3 giờ", "chờ 2 ngày" */
export function waitText(h: number | null | undefined) {
  if (h == null || h < 0) return ''
  if (h < 1) return 'vừa hỏi'
  if (h < 24) return `chờ ${Math.round(h)} giờ`
  return `chờ ${Math.round(h / 24)} ngày`
}

/** Ảnh gửi kèm câu hỏi: tối đa 3, chỉ ảnh (mỗi ảnh ≤ giới hạn tải lên của máy chủ, 25 MB) */
export const KQ_MAX_PHOTOS = 3
export const photosOnly = (files: LocalFile[]) => files.filter((f) => f.bytes && isImageName(f.name)).slice(0, KQ_MAX_PHOTOS)
/** Đính ảnh vào câu hỏi vừa gửi (mỗi yêu cầu một ảnh). Trả số ảnh gửi không được. */
export async function attachQuestionPhotos(id: number, files: LocalFile[]): Promise<number> {
  let failed = 0
  for (const f of photosOnly(files)) {
    try { await postFiles(`/knowledge-questions/${id}/photos`, [f], {}, 1) } catch { failed++ }
  }
  return failed
}
