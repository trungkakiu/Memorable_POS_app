// Kiểm soát tài liệu (HACCP/ISO): xác nhận đã đọc bản hiện hành, danh mục tài liệu kiểm soát (khớp API /items/:id/ack(s), /items/controlled, /me/acks-pending).
import { get, post } from './api'
import { rowsOf } from './askExpert'

/**
 * Khối `ack` của chi tiết mục. `required` chỉ đúng khi tài liệu bắt buộc xác nhận VÀ đã có bản hiện hành (`has_current`);
 * `mine_required`: người xem thuộc đối tượng phải xác nhận (chủ mục không phải xác nhận, chủ mục xem "Đã đọc x/y").
 */
export interface AckInfo { required: boolean; has_current?: boolean; mine_required?: boolean; mine_acked: boolean; mine_acked_at?: string; pct: number | null }
/** Băng "Có bản mới" chỉ hiện khi có bản hiện hành, người xem thuộc đối tượng, không phải chủ mục và chưa xác nhận */
export const needsMyAck = (ack: AckInfo | undefined | null, isOwner = false) =>
  !!ack && ack.required && ack.has_current !== false && ack.mine_required !== false && !ack.mine_acked && !isOwner
export interface AckList {
  version: { id: number; number: number; approved_at: string | null } | null
  required: boolean; acked: { user: { id: number; name: string; role?: string | null; audience?: string | null }; acked_at: string }[]; pending: { id: number; name: string; role?: string | null; audience?: string | null }[]; pct: number | null
}
/** Tài liệu mình chưa xác nhận đọc bản hiện hành */
export interface PendingAck {
  id: number; title: string; type?: string; space?: { id: number; name: string } | null
  version?: { id?: number; number: number; change_note?: string | null; edited_at?: string | null; approved_at?: string | null } | null; version_number?: number | null; approved_at?: string | null; effective_date?: string | null
}
/** Một dòng danh mục tài liệu kiểm soát. Tên trường theo hợp đồng; vài trường đọc thêm tên thay thế cho chắc. */
export interface ControlledRow {
  id: number; code?: string | null; title: string; space?: { id: number; name: string } | null; owner?: { id: number; name: string } | null
  version?: { id?: number; number: number } | number | null; current_version?: { number: number } | null; version_number?: number | null
  effective_date?: string | null; next_review_date?: string | null
  ack_pct?: number | null; pct?: number | null; pending?: number | null; pending_count?: number | null; unread?: number | null
  require_ack?: boolean; is_official?: boolean
}

export const ACK_CHANGED = 'memorable:ack-changed'
export const ackChanged = () => window.dispatchEvent(new Event(ACK_CHANGED))
/** Vừa duyệt hoặc trả lại một tài liệu: số "Cần duyệt" trên thanh bên tải lại ngay */
export const REVIEW_CHANGED = 'memorable:review-changed'
export const reviewChanged = () => window.dispatchEvent(new Event(REVIEW_CHANGED))

/** Ghi chú phiên bản do hệ thống tự điền (tiếng Anh trong dữ liệu cũ): hiện bằng tiếng Việt, dữ liệu giữ nguyên */
const DEFAULT_NOTE_TEXT: Record<string, string> = { 'Initial version': 'Bản đầu tiên', Updated: 'Chưa ghi chú (bản cũ)', 'Minor edit': 'Sửa nhỏ' }
export const changeNoteText = (note?: string | null) => { const t = (note || '').trim(); return DEFAULT_NOTE_TEXT[t] || t }

export const ackItem = (id: number) => post(`/items/${id}/ack`, {})
export const listAcks = (id: number) => get<AckList>(`/items/${id}/acks`)
export const myPendingAcks = () => get<unknown>('/me/acks-pending').then((r) => rowsOf<PendingAck>(r))

export const versionNo = (r: { version?: { number: number } | number | null; current_version?: { number: number } | null; version_number?: number | null }) =>
  typeof r.version === 'number' ? r.version : r.version?.number ?? r.current_version?.number ?? r.version_number ?? null
export const ackPct = (r: ControlledRow) => r.ack_pct ?? r.pct ?? null
export const ackPendingCount = (r: ControlledRow) => r.pending_count ?? r.pending ?? r.unread ?? null
/** Phần trăm 0..100 */
export const pctText = (p: number | null | undefined) => (p == null ? '—' : `${Math.round(p)}%`)

/** Vai và khối của một người, bằng lời thường: "Văn phòng · Người đọc" */
export const whoLabel = (p: { role?: string | null; audience?: string | null }) => {
  const role = ({ reader: 'Nhân viên', field: 'Nông dân / Công nhân', contributor: 'Người đóng góp', moderator: 'Kiểm duyệt viên', ceo: 'Giám đốc', admin: 'Quản trị' } as Record<string, string>)[p.role || ''] || ''
  const aud = p.audience === 'office' ? 'Văn phòng' : p.audience === 'field' ? 'Sản xuất' : ''
  return [aud, role].filter(Boolean).join(' · ')
}
export interface RemindResult { item_id: number; reminded: number; next_allowed_at?: string }
/** Nhắc mọi người chưa đọc (mỗi tài liệu 1 lần / 24 giờ; sớm hơn thì máy chủ trả 429) */
export const remindAcks = (id: number) => post<RemindResult>(`/items/${id}/acks/remind`, {})
