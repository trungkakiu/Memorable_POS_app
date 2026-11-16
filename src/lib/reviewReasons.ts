// Thẻ lý do trả bài: chạm để chọn nhanh, dùng chung ở hàng đợi Cần duyệt và trang chi tiết tài liệu.
export const QUICK_REJECT_REASONS = [
  'Thiếu các bước thực hiện chi tiết trong quy trình',
  'Cần bổ sung biểu mẫu hoặc tệp đính kèm chuẩn',
  'Chưa chọn đúng lĩnh vực, mức độ quan trọng hoặc người được xem',
  'Cần bật bắt buộc xác nhận đã đọc (tài liệu bắt buộc đọc)',
  'Số liệu hoặc quy định trích dẫn đã hết hiệu lực',
]

/** Hai thẻ riêng cho Quy trình (loại sop) */
export const SOP_REJECT_REASONS = [
  'Thiếu thông số kiểm soát',
  'Sơ đồ luồng chưa rõ người thực hiện',
]

/** Hai thẻ riêng cho bộ số liệu Nghiệp vụ */
export const BUSINESS_REJECT_REASONS = [
  'Ngày số liệu chưa đúng',
  'Bảng thiếu cột hoặc dòng cần thiết',
]

const STEP_REASON = QUICK_REJECT_REASONS[0]
const NOT_STEP = QUICK_REJECT_REASONS.slice(1)

/** Thẻ lý do theo loại: chỉ Quy trình mới có thẻ "thiếu các bước thực hiện" */
export const rejectReasonsFor = (type?: string, kind?: string | null) => (type === 'sop' ? [...SOP_REJECT_REASONS, STEP_REASON, ...NOT_STEP] : kind === 'business' ? [...BUSINESS_REJECT_REASONS, NOT_STEP[1], NOT_STEP[3]] : NOT_STEP)

/** Nối thêm một lý do vào ô đang gõ */
export const addReason = (current: string, reason: string) => (current.includes(reason) ? current : current.trim() ? `${current.trim()}; ${reason}` : reason)
