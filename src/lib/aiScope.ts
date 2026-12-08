// "Trợ lý dùng tài liệu nào" (chỉ Quản trị viên): công tắc theo NHÓM (kho / lĩnh vực / thư mục) và bộ tri thức. Máy chủ: /ai-scope.
// Tài liệu được trợ lý dùng khi kho, lĩnh vực, thư mục chứa nó đều bật, VÀ nó không bị tắt riêng. Đổi là có hiệu lực ngay.
import { ApiError, post } from './api'
import { confirmDialog, toast } from '../store/ui'
import { num } from './format'

export type GroupKind = 'kho' | 'space' | 'folder'
export interface AiScopeOverview {
  active_set: { id: number; name: string; all: boolean }
  usable: number; live_total: number
  kho: { ref: string; label: string; off: boolean; docs: number; usable: number }[]
  off_spaces: { id: number; name: string }[]
  off_folders: { id: number; name: string; space_id: number | null }[]
}
export interface KnowledgeSetRow {
  id: number; name: string; description: string; is_all: boolean; is_active: boolean; docs: number
  members: { kind: 'kho' | 'space' | 'folder' | 'item'; ref: string; label: string }[]
}

const WHAT: Record<GroupKind, string> = { kho: 'kho', space: 'lĩnh vực', folder: 'thư mục' }
interface Toggled { kind: GroupKind; ref: string; label: string; on: boolean; docs: number; applied: boolean }

/** Hỏi trước (đếm số tài liệu), xác nhận, rồi bật / tắt cả nhóm. `on` = true: cho trợ lý dùng lại. Trả true nếu đã đổi. */
export async function toggleAiGroup(kind: GroupKind, ref: string | number, on: boolean, onDone?: () => void): Promise<boolean> {
  try {
    const dry = await post<Toggled>('/ai-scope/toggle', { kind, ref, on, dry_run: true })
    const what = `${WHAT[kind]} ${dry.label}`
    const msg = on
      ? `Trợ lý sẽ dùng lại ${num(dry.docs)} tài liệu trong ${what}.`
      : `Trợ lý sẽ ngừng dùng ${num(dry.docs)} tài liệu trong ${what}. Nhân viên vẫn xem, tìm và tải được như thường. Tài liệu đã tắt riêng vẫn giữ nguyên khi bật lại.`
    // Tắt nhóm lớn thì hỏi kèm số tài liệu; bật lại thì không cần xác nhận
    if (!on && !(await confirmDialog('Tắt khỏi trợ lý?', msg, { okText: 'Tắt khỏi trợ lý' }))) return false
    const r = await post<Toggled>('/ai-scope/toggle', { kind, ref, on })
    toast.withAction(on ? `Trợ lý đã dùng lại ${what}.` : `Trợ lý đã ngừng dùng ${what}.`, { label: 'Hoàn tác', onClick: () => void post('/ai-scope/toggle', { kind, ref, on: !on }).then(() => { toast.ok('Đã hoàn tác.'); onDone?.() }).catch((e) => toast.error(e)) }, 12000)
    onDone?.()
    return r.applied
  } catch (e) { toast.error(e instanceof ApiError ? e.message : e); return false }
}
