// Báo kết quả tự giao lộ trình người mới mà máy chủ trả kèm khi duyệt tài khoản, đổi vai/khối, hoặc người đọc chọn khối.
// Phản hồi không có `onboarding` thì không báo gì.
import { toast } from '../store/ui'

export interface OnboardingResult {
  assigned?: { id: number; name: string; due_date?: string | null }[]
  no_longer_matching?: { id: number; name: string }[]
  error?: boolean
}

const names = (xs: { name: string }[]) => xs.map((x) => `“${x.name}”`).join(', ')

/** `self`: người dùng tự chọn khối (nói "Bạn"); không thì quản trị vừa thao tác cho người khác. */
export function reportOnboarding(res: unknown, opts: { self?: boolean; who?: string } = {}) {
  const ob = (res as { onboarding?: OnboardingResult } | null | undefined)?.onboarding
  if (!ob) return
  if (ob.error) toast.warn(opts.self ? 'Chưa tự giao được lộ trình cho bạn. Hãy báo quản trị viên.' : 'Chưa tự giao được lộ trình người mới. Hãy giao tay ở trang Lộ trình người mới.')
  if (ob.assigned?.length) {
    toast.ok(opts.self
      ? `Bạn vừa được giao lộ trình ${names(ob.assigned)}. Xem ở mục Lộ trình của tôi.`
      : `Đã giao lộ trình ${names(ob.assigned)}${opts.who ? ` cho ${opts.who}` : ''}.`)
  }
  if (!opts.self && ob.no_longer_matching?.length) {
    toast.info(`Lộ trình ${names(ob.no_longer_matching)} không còn khớp vai trò mới nhưng vẫn giữ. Thu hồi ở trang Lộ trình người mới nếu cần.`)
  }
}
