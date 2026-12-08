// Thao tác hàng loạt với tài liệu (chỉ Quản trị viên): hỏi máy chủ "sẽ áp cho bao nhiêu" trước, người dùng xác nhận, rồi mới làm.
// Làm xong có thông báo kèm nút "Hoàn tác" (hoàn tác lần gần nhất). Máy chủ: POST /items/bulk, POST /items/bulk/undo.
import { ApiError, post } from './api'
import { confirmDialog, toast } from '../store/ui'
import { num } from './format'

export type BulkAction = 'ai_off' | 'ai_on' | 'archive' | 'restore' | 'set_space' | 'add_tags' | 'remove_tags' | 'set_sensitivity' | 'set_review_due' | 'resubmit_review'
/** Chọn bằng danh sách mã, hoặc bằng bộ lọc của danh sách (không phải tải hết mã về). */
export type BulkSel = { ids: number[] } | { filter: Record<string, unknown> }
/** Một lần làm tối đa (đến 200 tài liệu làm ngay; nhiều hơn thì máy chủ chạy nền theo lô). */
export const BULK_MAX = 20000
export const BULK_NOW = 200
export const BULK_JOBS_CHANGED = 'bulk-jobs-changed'

interface DryRun { dry_run: true; background?: boolean; matched: number; limit: number; over_limit: boolean; will_affect: number; sample: { id: number; title: string }[]; skipped: { id: number; reason: string }[]; skipped_count: number }
interface Done { job_id?: string; total?: number; affected: number; skipped: { id: number; reason: string }[]; undo_token: string | null; undoable: boolean }

interface Say { title: string; ask: (n: number) => string; done: (n: number) => string; ok: string; danger?: boolean }
const SAY: Record<string, Say> = {
  ai_off: { title: 'Tắt khỏi trợ lý?', ask: (n) => `Trợ lý sẽ không dùng ${num(n)} tài liệu để trả lời nữa. Mọi người vẫn xem, tìm và tải các tài liệu này như thường.`, done: (n) => `Đã tắt ${num(n)} tài liệu khỏi trợ lý.`, ok: 'Tắt khỏi trợ lý' },
  ai_on: { title: 'Bật lại cho trợ lý?', ask: (n) => `Trợ lý sẽ dùng lại ${num(n)} tài liệu để trả lời.`, done: (n) => `Đã bật lại ${num(n)} tài liệu cho trợ lý.`, ok: 'Bật lại' },
  archive: { title: 'Lưu trữ tài liệu?', ask: (n) => `${num(n)} tài liệu sẽ được lưu trữ: ẩn khỏi danh sách và khỏi trợ lý. Không xóa hẳn, khôi phục lại được.`, done: (n) => `Đã lưu trữ ${num(n)} tài liệu.`, ok: 'Lưu trữ', danger: true },
  restore: { title: 'Khôi phục tài liệu?', ask: (n) => `${num(n)} tài liệu sẽ về lại thành bản nháp. Cần gửi duyệt lại trước khi dùng.`, done: (n) => `Đã khôi phục ${num(n)} tài liệu.`, ok: 'Khôi phục' },
  set_space: { title: 'Đổi lĩnh vực?', ask: (n) => `${num(n)} tài liệu sẽ chuyển sang lĩnh vực mới và ra khỏi thư mục hiện tại.`, done: (n) => `Đã đổi lĩnh vực cho ${num(n)} tài liệu.`, ok: 'Đổi lĩnh vực' },
  add_tags: { title: 'Gắn thẻ?', ask: (n) => `Gắn thẻ đã chọn vào ${num(n)} tài liệu.`, done: (n) => `Đã gắn thẻ cho ${num(n)} tài liệu.`, ok: 'Gắn thẻ' },
  remove_tags: { title: 'Gỡ thẻ?', ask: (n) => `Gỡ thẻ đã chọn khỏi ${num(n)} tài liệu.`, done: (n) => `Đã gỡ thẻ khỏi ${num(n)} tài liệu.`, ok: 'Gỡ thẻ' },
  set_review_due: { title: 'Đặt hạn kiểm tra lại?', ask: (n) => `Đặt cùng một hạn kiểm tra lại cho ${num(n)} tài liệu.`, done: (n) => `Đã đặt hạn kiểm tra lại cho ${num(n)} tài liệu.`, ok: 'Đặt hạn' },
  resubmit_review: { title: 'Gửi duyệt lại?', ask: (n) => `Gửi ${num(n)} tài liệu đi duyệt lại. Việc này không hoàn tác được.`, done: (n) => `Đã gửi duyệt lại ${num(n)} tài liệu.`, ok: 'Gửi duyệt lại' },
  to_restricted: { title: 'Chuyển sang Hạn chế?', ask: (n) => `${num(n)} tài liệu sẽ thành Hạn chế: chỉ người được phép mới xem được, trợ lý và AI không bao giờ đọc, và không còn là nguồn chính thống. Anh/chị có chắc không?`, done: (n) => `Đã chuyển ${num(n)} tài liệu sang Hạn chế.`, ok: 'Chuyển sang Hạn chế', danger: true },
  to_normal: { title: 'Bỏ Hạn chế?', ask: (n) => `${num(n)} tài liệu sẽ về mức thường: những người có quyền xem tài liệu của lĩnh vực sẽ thấy, và trợ lý có thể dùng.`, done: (n) => `Đã chuyển ${num(n)} tài liệu về mức thường.`, ok: 'Về mức thường', danger: true },
}
const keyOf = (action: BulkAction, value: unknown) => (action === 'set_sensitivity' ? (value === 'restricted' ? 'to_restricted' : 'to_normal') : action)

const reasonLine = (r: { reason: string }[]) => {
  const c = new Map<string, number>()
  r.forEach((x) => c.set(x.reason, (c.get(x.reason) || 0) + 1))
  return [...c].slice(0, 3).map(([t, n]) => `${n} × ${t.toLowerCase()}`).join('; ')
}

/**
 * Hỏi trước, xác nhận, làm, báo kết quả kèm "Hoàn tác". Trả true khi đã làm được ít nhất một tài liệu (để danh sách tải lại).
 * `onUndone` gọi sau khi hoàn tác xong.
 */
export async function bulkWithConfirm(sel: BulkSel, action: BulkAction, value?: unknown, onUndone?: () => void): Promise<boolean> {
  const say = SAY[keyOf(action, value)]
  try {
    const dry = await post<DryRun>('/items/bulk', { ...sel, action, value, dry_run: true })
    if (dry.over_limit) { toast.warn(`Đang chọn ${num(dry.matched)} tài liệu, một lần làm được tối đa ${num(BULK_MAX)}. Hãy lọc hẹp hơn rồi làm tiếp.`); return false }
    if (!dry.will_affect) { toast.info(dry.skipped.length ? `Không có tài liệu nào làm được: ${reasonLine(dry.skipped)}.` : 'Không có tài liệu nào để làm.'); return false }
    const names = dry.sample.map((s) => `• ${s.title}`).join('\n')
    const more = dry.will_affect > dry.sample.length ? `\n… và ${num(dry.will_affect - dry.sample.length)} tài liệu khác` : ''
    const skip = dry.skipped_count ? `\n\nBỏ qua ${num(dry.skipped_count)} tài liệu: ${reasonLine(dry.skipped)}.` : ''
    const bg = dry.background ? '\n\nViệc này lớn nên chạy nền theo lô. Anh/chị có thể đóng trang và quay lại xem tiến độ, hoặc bấm Hủy giữa chừng.' : ''
    const msg = `Sẽ áp cho ${num(dry.will_affect)} tài liệu.\n${say.ask(dry.will_affect)}\n\n${names}${more}${skip}${bg}`
    // Bật lại cho trợ lý thì không cần xác nhận (không mất gì, hoàn tác được); các việc khác thì hỏi trước
    if (action !== 'ai_on' && !(await confirmDialog(say.title, msg, { okText: say.ok, danger: say.danger }))) return false
    const r = await post<Done>('/items/bulk', { ...sel, action, value })
    if (r.job_id) { window.dispatchEvent(new Event(BULK_JOBS_CHANGED)); toast.info(`Đang làm ${num(r.total ?? dry.will_affect)} tài liệu ở chế độ nền. Xem tiến độ ngay trên trang.`); return true }
    const text = `${say.done(r.affected)}${r.skipped.length ? ` Bỏ qua ${num(r.skipped.length)}.` : ''}`
    if (r.undo_token) {
      const token = r.undo_token
      toast.withAction(text, { label: 'Hoàn tác', onClick: () => void undoBulk(token, onUndone) }, 15000)
    } else toast.ok(text)
    return r.affected > 0
  } catch (e) { toast.error(e instanceof ApiError ? e.message : e); return false }
}

export async function undoBulk(token: string, onUndone?: () => void) {
  try {
    const r = await post<{ restored: number; skipped: { reason: string }[]; job_id?: string }>('/items/bulk/undo', { undo_token: token })
    if (r.job_id) { window.dispatchEvent(new Event(BULK_JOBS_CHANGED)); toast.info('Đang hoàn tác ở chế độ nền. Xem tiến độ ngay trên trang.'); return }
    toast.ok(`Đã hoàn tác ${num(r.restored)} tài liệu.${r.skipped.length ? ` ${num(r.skipped.length)} tài liệu đã được đổi sau đó nên giữ nguyên.` : ''}`)
    onUndone?.()
  } catch (e) { toast.error(e instanceof ApiError ? e.message : e) }
}
