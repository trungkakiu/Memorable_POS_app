// Số bài chờ duyệt của người đang đăng nhập: đúng danh sách trang Cần duyệt (chỉ bài người này được duyệt).
// Máy chủ đếm (GET /reviews/queue/count, nguồn chung services/metrics/counts) và bỏ dữ liệu thử khi công tắc "Hiện dữ liệu thử" tắt.
// Dùng chung cho chuông menu, trang chủ và thẻ số liệu để các số luôn khớp nhau.
import { get } from './api'
import { loadView } from './viewState'

export async function reviewQueueCount(): Promise<number> {
  const include = loadView<boolean>('adm:show-test') ? 1 : undefined
  const r = await get<{ count: number }>('/reviews/queue/count', { include_test: include })
  return r.count || 0
}
