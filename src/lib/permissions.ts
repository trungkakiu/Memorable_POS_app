import type { Role } from './types'

// Ma trận quyền lấy từ mục "Ai gọi được" của từng API trong Swagger.
export type Cap =
  | 'read'        // mọi người dùng đăng nhập
  | 'write'       // contributor, moderator, admin: tạo/sửa/gửi duyệt/tệp/kiểm thử/sự cố/AI gợi ý
  | 'moderate'    // moderator, admin: duyệt, thẻ/mẫu/từ đồng nghĩa, nhập hàng loạt
  | 'admin'       // admin: người dùng, lĩnh vực, cấu hình, xuất toàn bộ
  | 'report'      // moderator, admin, sponsor: báo cáo, xem chi phí/baseline, mức dùng AI
  | 'timelog'     // reader, contributor, moderator, admin: ghi giờ công
  | 'ask'         // reader, contributor, moderator, admin: hỏi AI
  | 'upload'      // reader, contributor, moderator, admin, ceo: tải tệp lên từ trang chủ
  | 'overview'    // admin, ceo: hàng Tình trạng hệ thống trên trang chủ (quyền system:overview)
  | 'executive'   // admin, ceo: màn hình Điều hành (quyền executive:view)
  | 'command'     // chỉ ceo: Bàn điều hành và giao Chỉ đạo (quyền executive:command); Admin không có
  | 'audit'       // moderator, admin, ceo: nhật ký thao tác (quyền audit:view)
  | 'run'         // mọi vai trò trừ ceo: làm theo quy trình (quyền runbook:run)
  | 'incident'    // reader, contributor, moderator, admin: báo sự cố, xem gợi ý quy trình (quyền incident:report)
  | 'capture'     // moderator, admin, ceo: rút tri thức người lâu năm, mời phỏng vấn (quyền capture:manage)
  | 'learn'       // reader, contributor, moderator, admin: học lộ trình nhân viên mới được giao (quyền onboarding:learn)

const CAPS: Record<Role, Cap[]> = {
  reader: ['read', 'timelog', 'ask', 'upload', 'run', 'incident', 'learn'],
  contributor: ['read', 'write', 'timelog', 'ask', 'upload', 'run', 'incident', 'learn'],
  moderator: ['read', 'write', 'moderate', 'report', 'timelog', 'ask', 'upload', 'audit', 'run', 'incident', 'capture', 'learn'],
  admin: ['read', 'write', 'moderate', 'admin', 'report', 'timelog', 'ask', 'upload', 'overview', 'executive', 'audit', 'run', 'incident', 'capture', 'learn'],
  sponsor: ['read', 'report', 'run'],
  // Giám đốc xem mọi tài liệu kể cả Hạn chế, nhưng không sửa, không duyệt, không quản trị
  ceo: ['read', 'ask', 'upload', 'report', 'overview', 'executive', 'command', 'audit', 'capture'],
}
export const can = (role: Role | undefined, c: Cap) => !!role && CAPS[role].includes(c)
