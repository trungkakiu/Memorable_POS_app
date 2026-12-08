import { ApiError, del, get, post } from './api'

// Nghiên cứu sâu (máy chủ: /research). Chạy nền vài phút; giao diện hỏi lại tiến độ cho tới khi xong.
export type ResearchStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled'
export interface ResearchStep { key: string; label: string; status: 'pending' | 'running' | 'done' | 'failed' | 'skipped'; detail: string | null }
export interface ResearchFinding { title: string; detail: string; evidence: string[] }
export interface ResearchRecommendation { kind: 'directive' | 'draft' | 'note'; title: string; detail: string; content: string; evidence: string[]; can_act?: boolean }
export interface ResearchSource { ref: string; kind: 'document' | 'module' | 'incident' | 'metric'; title: string; link: string | null }
export interface ResearchReport {
  id: number; question: string; title: string | null; status: ResearchStatus; steps: ResearchStep[]; progress: number
  report: { summary: string; findings: ResearchFinding[]; recommendations: ResearchRecommendation[]; gaps: string } | null
  report_markdown: string | null; sources: ResearchSource[]; cost_usd: number; max_cost_usd: number; error: string | null
  created_at: string; finished_at: string | null
}

export const listResearch = () => get<ResearchReport[]>('/research')
export const getResearch = (id: number) => get<ResearchReport>(`/research/${id}`)
export const startResearch = (question: string) => post<ResearchReport>('/research', { question })
export const cancelResearch = (id: number) => post<ResearchReport>(`/research/${id}/cancel`, {})
export const deleteResearch = (id: number) => del(`/research/${id}`)
export const actOnResearch = (id: number, body: { index: number; assignee_id?: number; due_date?: string }) => post<{ id: number; status: string; link: string | null; summary: string }>(`/research/${id}/actions`, body)

export const isRunning = (r: Pick<ResearchReport, 'status'>) => r.status === 'queued' || r.status === 'running'
export const STATUS_TEXT: Record<ResearchStatus, string> = { queued: 'Đang chờ', running: 'Đang nghiên cứu', done: 'Đã xong', failed: 'Không viết được', cancelled: 'Đã dừng' }
export const STATUS_TONE: Record<ResearchStatus, 'soft' | 'ok' | 'bad' | 'gray'> = { queued: 'soft', running: 'soft', done: 'ok', failed: 'bad', cancelled: 'gray' }
export const KIND_TEXT: Record<ResearchSource['kind'], string> = { document: 'Tài liệu', module: 'Kiến thức', incident: 'Sự cố', metric: 'Số liệu điều hành' }

/** Lỗi gọi /research → câu tiếng Việt dễ hiểu. */
export function researchError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 503) return 'Nghiên cứu sâu đang tạm tắt hoặc AI chưa sẵn sàng. Báo quản trị viên.'
    if (e.status === 429) return 'Hôm nay bạn đã dùng hết số báo cáo nghiên cứu sâu, hoặc AI đang quá tải. Thử lại sau.'
    if (e.status === 409) return /chạy dở/.test(e.message) ? e.message : 'Việc này đã được xử lý hoặc báo cáo chưa xong.'
    if (e.status === 403) return 'Bạn không có quyền làm việc này.'
    if (e.status === 404) return 'Không tìm thấy báo cáo này.'
    if (e.status === 422) return 'Câu hỏi hoặc thông tin chưa hợp lệ (câu hỏi cần 10 ký tự trở lên và không chứa mật khẩu, khóa).'
    if (e.status === 0) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
    return 'Chưa làm được, thử lại sau.'
  }
  return 'Chưa làm được, thử lại sau.'
}
