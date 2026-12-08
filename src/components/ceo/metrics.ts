// Tên trường số liệu mà Cố vấn trích làm bằng chứng (supply, live, approved_pct…) đổi thành câu tiếng Việt có đơn vị.
// Trường lạ thì ẩn, không bao giờ in khóa thô cho Giám đốc.
import { num } from '../../lib/format'

type Fmt = (v: number) => string
const pct = (label: string): Fmt => (v) => `${label} ${num(v)}%`
const count = (unit: string): Fmt => (v) => `${num(v)} ${unit}`

const METRIC: Record<string, Fmt> = {
  // Theo lĩnh vực
  supply: count('tài liệu mới trong kỳ'),
  live: count('tài liệu đã xuất bản'),
  views: count('lượt xem'),
  questions: count('câu hỏi'),
  failed: count('câu hỏi chưa trả lời được'),
  blocked: count('lần vượt cấp'),
  // Tổng
  contributors: count('người đóng góp'),
  learners: count('người tìm hiểu'),
  new_documents: count('tài liệu mới'),
  answered_pct: pct('Trả lời được'),
  stuck_people: count('người có dấu hiệu vướng'),
  level_blocked: count('lần vượt cấp'),
  access_requests_pending: count('yêu cầu quyền chờ duyệt'),
  // Người đóng góp, người tìm hiểu
  documents: count('tài liệu'),
  approved_pct: pct('Đã duyệt'),
  activity: count('lượt xem và hỏi'),
  days_since_last: (v) => `${num(v)} ngày chưa hoạt động`,
  document: count('tài liệu'),
  process: count('quy trình'),
  business: count('bảng nghiệp vụ'),
  // Dấu hiệu vướng
  ask_fail: count('lần hỏi chưa ra'),
  search_empty: count('lần tìm không thấy'),
  bad_feedback: count('lần đánh giá chưa hữu ích'),
  // Sức khỏe
  score: (v) => `Điểm ${num(v)}/100`,
  delta_7d: (v) => `${v > 0 ? 'Tăng' : v < 0 ? 'Giảm' : 'Không đổi'} ${v ? `${num(Math.abs(v))} ` : ''}điểm trong 7 ngày`,
  fresh: pct('Còn hiệu lực'),
  owned: pct('Có người chịu trách nhiệm'),
  used: pct('Được dùng'),
  // Người chủ chốt
  share_pct: pct('Một người giữ'),
  concentration_pct: pct('Độ tập trung'),
  views_90d: count('lượt xem trong 90 ngày'),
  // Chỉ đạo, giá trị
  open: count('chỉ đạo đang mở'),
  overdue: count('chỉ đạo quá hạn'),
  done_30d: count('chỉ đạo xong trong 30 ngày'),
  questions_answered: count('câu hỏi đã trả lời'),
  ai_cost_usd: (v) => `Chi phí AI $${v.toFixed(2)}`,
}

/** Khóa cuối của đường dẫn trường, giống cách máy chủ kiểm bằng chứng (bỏ mã P1, S2 và số thứ tự). */
const keyOf = (metric: string) => metric.split(/[^A-Za-z0-9_]+/).filter((x) => x && !/^\d+$/.test(x) && !/^[PS]\d+$/.test(x)).pop() ?? ''

/** Câu tiếng Việt cho một bằng chứng; null khi không biết trường này (ẩn đi). */
export function metricText(metric: string, value: number | string): string | null {
  const k = keyOf(metric)
  // hasOwnProperty để khóa như "constructor" không lấy nhầm hàm của Object
  if (!Object.prototype.hasOwnProperty.call(METRIC, k)) return null
  const v = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(v) ? METRIC[k](v) : null
}
