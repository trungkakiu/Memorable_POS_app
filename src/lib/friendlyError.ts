import { ApiError, BUSY_TEXT, NETWORK_TEXT } from './api'

/** Câu lỗi dễ hiểu cho người dùng: lỗi mạng/máy chủ đã được api.ts đổi sang tiếng Việt; câu kỹ thuật còn sót cũng bị thay. */
export function friendlyError(e: unknown, fallback = 'Chưa thực hiện được. Bạn thử lại sau nhé.'): string {
  const m = e instanceof Error ? e.message : typeof e === 'string' ? e : ''
  if (e instanceof ApiError) return e.message && !/HTTP\s*\d|Failed to fetch|NetworkError|Cannot |undefined|\bnull\b/i.test(e.message) ? e.full : (e.retryable ? (e.status === 0 ? NETWORK_TEXT : BUSY_TEXT) : fallback)
  if (/Failed to fetch|NetworkError|network|ERR_/i.test(m)) return NETWORK_TEXT
  return /[À-ỹ]/.test(m) && !/HTTP\s*\d|Cannot |Error|undefined|\bnull\b/.test(m) ? m : fallback
}

/** Có nên đưa nút "Thử lại" không (lỗi tạm thời, không phải thiếu quyền hay dữ liệu sai). */
export const canRetry = (e: unknown): boolean => (e instanceof ApiError ? e.retryable : !!e)
