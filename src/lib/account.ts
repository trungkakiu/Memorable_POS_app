// Chuyển hồ sơ từ máy chủ (3 vai: Người dùng / Quản trị viên / Giám đốc) về dạng giao diện đang dùng.
// Người dùng có quyền đăng tài liệu được xử lý như "contributor", không có thì như "reader"; mức giao diện quyết định khối làm việc
// (Đơn giản = giao diện xưởng, Đầy đủ = giao diện người đọc). Dữ liệu kiểu cũ (reader/contributor/moderator) vẫn hiểu được.
import { useAuth } from '../store/auth'
import type { AccountRole, Audience, Role, UiLevel, UserInfo } from './types'

export const ROLE_LABEL: Record<AccountRole, string> = { user: 'Người dùng', admin: 'Quản trị viên', ceo: 'Giám đốc', sponsor: 'Người bảo trợ (vai cũ)' }
export const UI_LEVEL_LABEL: Record<UiLevel, string> = { simple: 'Đơn giản', full: 'Đầy đủ' }

export function normalizeUser(raw: UserInfo): UserInfo {
  const r = String(raw.role) as string
  const account: AccountRole = r === 'user' || r === 'reader' || r === 'contributor' ? 'user' : r === 'moderator' ? 'admin' : (r as AccountRole)
  let role: Role = raw.role
  if (r === 'user') role = raw.can_upload ? 'contributor' : 'reader'
  if (r === 'moderator') role = 'admin'
  const ui: UiLevel = raw.ui_level || (raw.audience === 'field' ? 'simple' : 'full')
  const audience: Audience | null = account === 'user' ? (ui === 'simple' ? 'field' : 'office') : raw.audience ?? null
  return { ...raw, role, account_role: raw.account_role || account, ui_level: ui, audience, can_feedback: raw.can_feedback !== false }
}

/** Công tắc "Duyệt thư viện" (duyệt theo lĩnh vực, loại, thẻ) ở giao diện người dùng. Tắt từ 20/11/2026: ẩn mục, không xóa dữ liệu. Ô tìm kiếm và Hỏi vẫn giữ. */
export const LIBRARY_BROWSE = false

/** Đóng góp ý kiến (góp ý/đánh giá tài liệu, trả lời câu hỏi chờ): cờ riêng của Người dùng. Quản trị viên và Giám đốc luôn có. */
export function useCanFeedback() {
  return useAuth((s) => !s.user || s.user.can_feedback !== false)
}
