// Rút tri thức người lâu năm: kiểu dữ liệu và lời gọi API /capture (khớp services/capture/sessions.js của máy chủ).
import { get, post, postFiles, put, type LocalFile } from '../../lib/api'

export type CaptureStatus = 'draft' | 'in_progress' | 'answered' | 'drafted' | 'closed'
export type WorkType = 'san_xuat' | 'kho' | 'kinh_doanh' | 'chat_luong' | 'khac'
export interface CapPerson { id: number; name: string }
export interface CaptureRow {
  id: number; topic: string; work_type: WorkType | null; work_type_label: string | null; status: CaptureStatus
  expert: CapPerson | null; creator: CapPerson | null; space: CapPerson | null
  due_date: string | null; overdue: boolean; total: number; answered: number
  item_id: number | null; draft_source: 'ai' | 'manual' | null; created_at: string; answered_at: string | null; closed_at: string | null
}
export interface CaptureQuestion { id: number; position: number; question: string; answer: string | null; answered_at: string | null; audio: { filename: string; size: number; transcript: 'pending' } | null }
export interface CaptureDetail extends CaptureRow { questions: CaptureQuestion[]; can: { answer: boolean; draft: boolean; close: boolean } }
export interface CaptureSummary {
  by_expert: { user_id: number; open: number; done: number }[]
  by_space: { space_id: number; open: number; done: number }[]
  risk: { spaces: number; documented: number; pct: number | null }
  totals: { open: number; done: number }
  /** Tài liệu từ phiên còn chờ duyệt (không tính vào done/documented, chỉ tài liệu đã xuất bản mới tính) */
  pending?: { total: number; risk_spaces: number }
}

export const WORK_TYPES: { v: WorkType; l: string }[] = [
  { v: 'san_xuat', l: 'Sản xuất' }, { v: 'kho', l: 'Kho' }, { v: 'kinh_doanh', l: 'Kinh doanh' }, { v: 'chat_luong', l: 'Chất lượng' }, { v: 'khac', l: 'Việc khác' },
]
export const CAPTURE_STATUS_TEXT: Record<CaptureStatus, string> = {
  draft: 'Chưa gửi', in_progress: 'Đang trả lời', answered: 'Đã trả lời xong', drafted: 'Đã có tài liệu', closed: 'Đã đóng',
}
export const CAPTURE_CHANGED = 'memorable:capture-changed'
export const captureChanged = () => window.dispatchEvent(new Event(CAPTURE_CHANGED))

export const listCaptures = (scope: 'mine' | 'created' | 'all', status?: string) => get<CaptureRow[]>('/capture/sessions', { scope, ...(status ? { status } : {}) })
export const getCapture = (id: number) => get<CaptureDetail>(`/capture/sessions/${id}`)
export const suggestQuestions = (body: { topic: string; work_type?: WorkType; space_id?: number }) =>
  post<{ questions: string[]; source: 'ai' | 'template'; note: string | null; cost_usd: number }>('/capture/suggest', body)
export const createCapture = (body: { expert_id: number; topic: string; work_type?: WorkType; space_id?: number; due_date?: string; questions: string[] }) =>
  post<CaptureDetail>('/capture/sessions', body)
export const saveAnswers = (id: number, answers: { question_id: number; answer: string }[], finish = false) =>
  put<CaptureDetail>(`/capture/sessions/${id}/answers`, { answers, finish })
export const draftCapture = (id: number, useAi = true) =>
  post<CaptureDetail & { item_status: string; published: boolean; source: 'ai' | 'manual'; cost_usd: number; warnings: string[] }>(`/capture/sessions/${id}/draft`, { use_ai: useAi })
export const closeCapture = (id: number, reason?: string) => post<CaptureDetail>(`/capture/sessions/${id}/close`, reason ? { reason } : {})
export const captureSummary = () => get<CaptureSummary>('/capture/summary')

// Phiên đang chờ MÌNH trả lời: thanh bên và "Việc cần xử lý" dùng chung một lần gọi (đệm ngắn, gộp lời gọi đang chạy)
const INVITES_TTL_MS = 20000
let invitesCache: { at: number; rows: CaptureRow[] } | null = null
let invitesInflight: Promise<CaptureRow[]> | null = null
export function myCaptureInvites(): Promise<CaptureRow[]> {
  if (invitesCache && Date.now() - invitesCache.at < INVITES_TTL_MS) return Promise.resolve(invitesCache.rows)
  if (!invitesInflight) {
    invitesInflight = listCaptures('mine', 'in_progress')
      .then((r) => { const rows = Array.isArray(r) ? r : []; invitesCache = { at: Date.now(), rows }; return rows })
      .finally(() => { invitesInflight = null })
  }
  return invitesInflight
}
if (typeof window !== 'undefined') window.addEventListener(CAPTURE_CHANGED, () => { invitesCache = null })

/** Gửi một tệp ghi âm cho một câu hỏi (multipart, như tải tệp đính kèm). Máy chủ chỉ lưu tệp, chưa chép lời. */
export const uploadAnswerAudio = (id: number, qid: number, file: LocalFile) => postFiles<CaptureQuestion>(`/capture/sessions/${id}/questions/${qid}/audio`, [file], {}, 1)

/** Mã phiên trong nội dung thông báo ("… phiên #12 …" hoặc "phiên rút tri thức #12"). */
export const captureIdOf = (content: string) => { const m = /phiên(?: rút tri thức)? #(\d+)/.exec(content || ''); return m ? Number(m[1]) : null }
