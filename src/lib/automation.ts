import { ApiError, del, get, patch, post, put } from './api'
import type { Agent } from './types'

// Trợ lý chuyên trách của công ty (máy chủ: /agents, visibility company) và quy tắc tự động (máy chủ: /automation/rules). Chỉ Admin quản lý.

// ---------------------------------------------------------------- trợ lý chuyên trách
export interface AssistantInput {
  name: string; description: string; skill_ids: number[]; custom_instructions: string; knowledge_mode: 'documents' | 'hybrid'
  source_policy: 'official' | 'reviewed' | 'all' | null; space_ids: number[]; starter_questions: string[]; is_active: boolean
}
export const loadAssistants = () => get<Agent[]>('/agents', { scope: 'company' })
export const createAssistant = (b: AssistantInput) => post<Agent>('/agents', { ...b, visibility: 'company', source_policy: b.source_policy ?? undefined })
export const updateAssistant = (id: number, b: Partial<AssistantInput>) => put<Agent>(`/agents/${id}`, b)
export const removeAssistant = (id: number) => del(`/agents/${id}`)

// ---------------------------------------------------------------- quy tắc tự động
export type TriggerType = 'item_published' | 'item_uploaded' | 'schedule'
export type ActionType = 'notify' | 'agent_summary'
export type RunStatus = 'queued' | 'running' | 'done' | 'failed' | 'skipped' | 'budget_stopped'

export interface RuleInput {
  name: string; description: string; enabled: boolean; trigger_type: TriggerType; space_ids: number[]
  run_frequency: 'daily' | 'weekly'; run_hour: number; run_weekday: number
  action_type: ActionType; recipient_roles: string[]; notify_owner: boolean; notify_text: string; task_text: string
  assistant_id: number | null; max_level: 1 | 2 | 3; monthly_budget_usd: number
}
export interface Rule extends RuleInput {
  id: number; trigger_label: string; action_label: string; schedule_text: string | null; assistant_name: string | null
  spent_month_usd: number; budget_reached: boolean; last_run_at: string | null
  last_run: { status: RunStatus; at: string; result: string | null; error: string | null } | null
}
export interface RuleRun { id: number; status: RunStatus; item_id: number | null; notified: number; cost_usd: number; result: string | null; error: string | null; started_at: string | null; finished_at: string | null; created_at: string; manual: boolean }
export interface RulesData { rules: Rule[]; agents: { id: number; name: string; is_active: boolean }[]; limits: { max_rules: number; max_monthly_budget_usd: number } }

export const loadRules = () => get<RulesData>('/automation/rules')
export const createRule = (b: Partial<RuleInput>) => post<Rule>('/automation/rules', b)
export const updateRule = (id: number, b: Partial<RuleInput>) => patch<Rule>(`/automation/rules/${id}`, b)
export const deleteRule = (id: number) => del(`/automation/rules/${id}`)
export const runRuleNow = (id: number, itemId?: number) => post<{ run_id: number | null }>(`/automation/rules/${id}/run`, itemId ? { item_id: itemId } : {})
export const loadRuns = (id: number) => get<{ runs: RuleRun[] }>(`/automation/rules/${id}/runs`, { limit: 40 })

export const TRIGGER_TEXT: Record<TriggerType, { label: string; hint: string }> = {
  item_published: { label: 'Khi có tài liệu được duyệt và xuất bản', hint: 'Chạy mỗi khi một tài liệu trong lĩnh vực đã chọn được duyệt hoặc có bản mới được xuất bản.' },
  item_uploaded: { label: 'Khi có tài liệu mới tải lên', hint: 'Chạy ngay khi có người tải tài liệu mới lên. Tài liệu chưa được duyệt nên chỉ gửi được thông báo.' },
  schedule: { label: 'Theo lịch', hint: 'Chạy mỗi ngày hoặc mỗi tuần vào giờ đã chọn (giờ Việt Nam).' },
}
export const ACTION_TEXT: Record<ActionType, { label: string; hint: string }> = {
  notify: { label: 'Gửi thông báo', hint: 'Báo cho người hoặc vai trò được chọn. Không dùng AI, không tốn chi phí.' },
  agent_summary: { label: 'Nhờ trợ lý chuyên trách đọc rồi báo kết quả', hint: 'Trợ lý đọc tài liệu trong lĩnh vực của mình, viết tóm tắt hoặc kiểm tra, rồi gửi vào thông báo. Có tính chi phí AI.' },
}
export const WEEKDAYS: { v: number; l: string }[] = [{ v: 1, l: 'Thứ Hai' }, { v: 2, l: 'Thứ Ba' }, { v: 3, l: 'Thứ Tư' }, { v: 4, l: 'Thứ Năm' }, { v: 5, l: 'Thứ Sáu' }, { v: 6, l: 'Thứ Bảy' }, { v: 7, l: 'Chủ nhật' }]
export const ROLE_CHOICES: { v: string; l: string }[] = [
  { v: 'reader', l: 'Người đọc' }, { v: 'contributor', l: 'Người đóng góp' }, { v: 'moderator', l: 'Kiểm duyệt viên' }, { v: 'admin', l: 'Quản trị viên' }, { v: 'sponsor', l: 'Người bảo trợ' }, { v: 'ceo', l: 'Giám đốc' },
]
export const RUN_TEXT: Record<RunStatus, { label: string; tone: 'ok' | 'bad' | 'warn' | 'gray' | 'soft' }> = {
  queued: { label: 'Đang chờ', tone: 'gray' }, running: { label: 'Đang chạy', tone: 'soft' }, done: { label: 'Xong', tone: 'ok' },
  failed: { label: 'Lỗi', tone: 'bad' }, skipped: { label: 'Bỏ qua', tone: 'gray' }, budget_stopped: { label: 'Dừng vì hết hạn mức', tone: 'warn' },
}

export function automationError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 403) return 'Chỉ quản trị viên làm được việc này.'
    if (e.status === 404) return 'Không tìm thấy mục này, có thể đã bị xóa.'
    if (e.status === 429) return e.message || 'Vừa làm xong, hãy thử lại sau ít phút.'
    if (e.status === 409 || e.status === 422) return e.full
  }
  return 'Chưa làm được, hãy thử lại.'
}
