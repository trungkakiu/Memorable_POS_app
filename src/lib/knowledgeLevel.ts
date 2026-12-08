// Cấp kiến thức: 1 Phổ thông, 2 Nghiệp vụ, 3 Chuyên sâu. Người có cấp riêng hoặc theo vai trò, tài liệu có cấp riêng hoặc theo lĩnh vực.
import type { Role } from './types'

export type KnowledgeLevel = 1 | 2 | 3
export const LEVELS: KnowledgeLevel[] = [1, 2, 3]
export const LEVEL_LABEL: Record<KnowledgeLevel, string> = { 1: 'Phổ thông', 2: 'Nghiệp vụ', 3: 'Chuyên sâu' }
export const levelName = (l: number | null | undefined) => LEVEL_LABEL[l as KnowledgeLevel] ?? 'Chưa rõ'

/** Khớp với mặc định theo vai trò ở máy chủ, chỉ dùng để hiện nhãn "Theo vai trò". */
export const ROLE_LEVEL: Record<Role, KnowledgeLevel> = { reader: 1, sponsor: 1, contributor: 2, moderator: 3, admin: 3, ceo: 3 }

export interface AiPrefs { personalize: boolean; detail: 'brief' | 'normal' | 'deep'; format: 'auto' | 'steps' | 'explain' }
export interface AiProfile {
  prefs: AiPrefs; level: KnowledgeLevel; level_label: string
  topics: { name: string; count: number }[]; tracked: string[]; notice_seen_at: string | null
}
export type AccessStatus = 'pending' | 'approved' | 'rejected'
export interface AccessRequest {
  id: number; user_id: number; requested_level: KnowledgeLevel; reason: string | null; status: AccessStatus
  decided_by: number | null; decided_at: string | null; decision_note: string | null; created_at: string
}
/** Hàng chờ của quản trị: máy chủ kèm thông tin người xin để hiện tên và cấp hiện có. */
export interface AccessRequestRow extends AccessRequest { item_id?: number | null; item_title?: string | null; user?: { id: number; name: string; role?: Role; current_level?: KnowledgeLevel | null } }

export interface LevelBlocked { required_level: KnowledgeLevel; your_level: KnowledgeLevel }
export interface DocSuggestion { type: 'doc'; id: number; title: string }
