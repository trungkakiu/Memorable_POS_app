// Đổi chữ khó trong lý do trả bài (và thông báo) sang lời thường. Lý do cũ đã lưu trong dữ liệu vẫn được đổi khi hiển thị.
const SWAPS: [RegExp, string][] = [
  [/Mức rủi ro/g, 'mức độ quan trọng'],
  [/mức rủi ro/g, 'mức độ quan trọng'],
  [/Cấp kiến thức/g, 'ai được xem'],
  [/cấp kiến thức/g, 'ai được xem'],
  [/\(Tài liệu kiểm soát\)/g, '(tài liệu bắt buộc đọc)'],
  [/\bLĩnh vực\b/g, 'lĩnh vực'],
]

export const plainReason = (text?: string | null) => SWAPS.reduce((s, [re, to]) => s.replace(re, to), String(text ?? ''))

/** Trạng thái bài đã gửi, bằng lời thường */
export const SUBMISSION_LABEL = { returned: 'Bị trả lại – cần sửa', pending: 'Đang chờ kiểm duyệt', approved: 'Đã duyệt' } as const
export type SubmissionState = keyof typeof SUBMISSION_LABEL
