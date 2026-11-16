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
  | 'upload'      // người được cấp quyền đăng tải (mặc định contributor, moderator, admin, ceo; reader chỉ khi admin cấp): tải tệp lên, tạo nháp, nhập thông minh
  | 'overview'    // admin, ceo: hàng Tình trạng hệ thống trên trang chủ (quyền system:overview)
  | 'executive'   // admin, ceo: màn hình Điều hành (quyền executive:view)
  | 'command'     // chỉ ceo: Bàn điều hành và giao Chỉ đạo (quyền executive:command); Admin không có
  | 'audit'       // moderator, admin, ceo: nhật ký thao tác (quyền audit:view)
  | 'run'         // mọi vai trò trừ ceo: làm theo quy trình (quyền runbook:run)
  | 'incident'    // reader, contributor, moderator, admin: báo sự cố, xem gợi ý quy trình (quyền incident:report)
  | 'capture'     // moderator, admin, ceo: rút tri thức người lâu năm, mời phỏng vấn (quyền capture:manage)
  | 'learn'       // reader, contributor, moderator, admin: học lộ trình nhân viên mới được giao (quyền onboarding:learn)
  | 'modules'     // moderator, admin, ceo: trang Kho kiến thức (module do AI chia); ceo chỉ xem
  | 'agents'      // admin, ceo: Trung tâm Agent (quyền agents-center:view); ceo chỉ xem, chỉ admin bật tắt và quản lý khóa
  | 'gaps'        // moderator, admin, ceo: câu hỏi chat chưa có đáp án (quyền gaps:view)
  | 'drive'       // admin, ceo: duyệt cây Kho tệp (quyền drive:browse); chỉ admin sắp xếp thư mục (drive:manage)

const CAPS: Record<Role, Cap[]> = {
  reader: ['read', 'timelog', 'ask', 'upload', 'run', 'incident', 'learn'],
  contributor: ['read', 'write', 'timelog', 'ask', 'upload', 'run', 'incident', 'learn'],
  moderator: ['read', 'write', 'moderate', 'report', 'timelog', 'ask', 'upload', 'audit', 'run', 'incident', 'capture', 'learn', 'modules', 'gaps'],
  admin: ['read', 'write', 'moderate', 'admin', 'report', 'timelog', 'ask', 'upload', 'overview', 'executive', 'audit', 'run', 'incident', 'capture', 'learn', 'modules', 'drive', 'agents', 'gaps'],
  sponsor: ['read', 'report', 'run'],
  // Giám đốc xem mọi tài liệu kể cả Hạn chế, nhưng không sửa, không duyệt, không quản trị
  ceo: ['read', 'ask', 'upload', 'report', 'overview', 'executive', 'command', 'audit', 'capture', 'modules', 'drive', 'agents', 'gaps'],
}
// Quyền đăng tải là quyền riêng từng người (hồ sơ /user/profile trả can_upload). Chưa biết thì theo mặc định của vai trò;
// admin luôn được. Kho đăng nhập (store/auth.ts) cập nhật giá trị này mỗi khi hồ sơ đổi.
const UPLOAD_DEFAULT: Record<Role, boolean> = { reader: false, sponsor: false, contributor: true, moderator: true, admin: true, ceo: true }
let uploadFlag: boolean | null = null
export const setCanUpload = (v: boolean | null | undefined) => { uploadFlag = typeof v === 'boolean' ? v : null }
const uploadAllowed = (role: Role) => role === 'admin' || (uploadFlag ?? UPLOAD_DEFAULT[role])

export const can = (role: Role | undefined, c: Cap) => !!role && CAPS[role].includes(c) && (c !== 'upload' || uploadAllowed(role))
/** Tạo tài liệu mới (vừa sửa được vừa đăng tải được): nút "Tạo thủ công", đính tệp vào tài liệu. */
export const canCreate = (role: Role | undefined) => can(role, 'write') && can(role, 'upload')
