// Tệp do hệ thống tạo trong chat (giá thành, đối chiếu công nợ, tệp xuất) và xuất câu trả lời ra Excel / Word / PDF.
// Máy chủ: POST /files/export (nội dung Markdown -> thẻ tệp), GET /files/generated/:id (tải). Không gọi AI.
import { ApiError, deskApi, download, getToken, post } from './api'
import { base64ToBytes } from './preview'

export type ExportFormat = 'xlsx' | 'docx' | 'pdf'
export const EXPORT_LABEL: Record<ExportFormat, string> = { xlsx: 'Excel', docx: 'Word', pdf: 'PDF' }

/** Thẻ tệp (cùng dạng `files` của trợ lý). Tệp trên kho: attachment_id > 0; tệp hệ thống tạo: gen_id; tệp Hạn chế người hỏi chưa xem được: locked. */
export interface FileHit {
  item_id: number; attachment_id: number; name: string; size: number; ext: string; title: string; can_fill: boolean
  restricted?: boolean; status_label?: string; own?: boolean
  gen_id?: string; generated?: boolean; locked?: boolean; degraded?: boolean
  /** tệp người dùng gửi đã được sửa: nút xem ghi "Xem trên biểu mẫu" */
  view_label?: string; edited?: boolean
}

export const isGen = (f: FileHit) => Boolean(f.gen_id)

/** Nội dung bytes của tệp hệ thống tạo (có đăng nhập). */
export async function fetchGenerated(id: string): Promise<Uint8Array> {
  const b = await deskApi().blob({ path: `/files/generated/${id}`, token: getToken() })
  if (!b.ok || !b.data?.ok || !b.data.base64) throw new ApiError(b.data?.error || b.error || 'Tệp không còn nữa, hãy hỏi lại để tạo lại.', b.data?.status || 0)
  return base64ToBytes(b.data.base64)
}
export async function saveGenerated(f: FileHit) {
  return download(`/files/generated/${f.gen_id}`, undefined, f.name)
}

/** Tạo tệp từ nội dung câu trả lời (Markdown). */
export async function exportMarkdown(title: string, markdown: string, format: ExportFormat, docKind?: string): Promise<FileHit> {
  const r = await post<{ file: FileHit }>('/files/export', { title: title.slice(0, 200), markdown: markdown.slice(0, 190000), format, ...(docKind ? { doc_kind: docKind } : {}) })
  return r.file
}
