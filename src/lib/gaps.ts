// Câu hỏi chat chưa có đáp án (/knowledge-gaps): kiểu dữ liệu và lời gọi API dùng chung cho trang, thẻ trang chủ và khối Điểm mù.
import { get, post } from './api'

export type GapStatus = 'new' | 'assigned' | 'covered' | 'answered' | 'dismissed'
export interface Gap {
  id: number; question: string; asks: number; people: number | null; asks_in_range: number | null
  scope: string | null; scope_label: string | null; collection: { id: number; name: string } | null
  asker_role: string | null; asker_audience: string | null
  first_asked_at: string; last_asked_at: string; status: GapStatus
  directive_id: number | null; item_id: number | null; handled_at: string | null; suggested_title: string; answer?: string | null
}
/** Một câu hỏi kèm quyền của người đang xem (GET /knowledge-gaps/:id) */
export interface GapDetail extends Gap { can_answer: boolean; can_save_doc: boolean; is_admin: boolean; answered_by: string | null; item: { id: number; title: string } | null }
export interface GapSummary { open: number; new: number; asks_7d: number; top: { id: number; question: string; asks: number }[] }
export interface GapQuery { status?: GapStatus | ''; scope?: string; from?: string; to?: string }

export const GAP_STATUS_TEXT: Record<GapStatus, string> = { new: 'Mới', assigned: 'Đã giao việc', covered: 'Đã có tài liệu', answered: 'Đã trả lời', dismissed: 'Bỏ qua' }
export const GAP_CHANGED = 'memorable:gaps-changed'

export const gapSummary = () => get<GapSummary>('/knowledge-gaps/summary')
export const listGaps = (q: GapQuery) => get<{ items: Gap[]; total: number }>('/knowledge-gaps', { ...q, status: q.status || undefined, scope: q.scope || undefined, from: q.from || undefined, to: q.to || undefined, limit: 100 })
export const getGap = (id: number) => get<GapDetail>(`/knowledge-gaps/${id}`)
export const gapAssignees = () => get<{ id: number; name: string; role: string }[]>('/knowledge-gaps/assignees')
const changed = () => window.dispatchEvent(new Event(GAP_CHANGED))
export const assignGap = async (id: number, body: { assignee_id: number; due_date?: string; title?: string }) => { const r = await post(`/knowledge-gaps/${id}/assign`, body); changed(); return r }
export const coverGap = async (id: number, item_id: number) => { const r = await post(`/knowledge-gaps/${id}/covered`, { item_id }); changed(); return r }
export const answerGap = async (id: number, body: { answer: string; save_doc?: boolean; related_item_id?: number }) => { const r = await post<{ notified: number; item_id: number | null; published: boolean }>(`/knowledge-gaps/${id}/answer`, body); changed(); return r }
export const dismissGap = async (id: number) => { const r = await post(`/knowledge-gaps/${id}/dismiss`); changed(); return r }
