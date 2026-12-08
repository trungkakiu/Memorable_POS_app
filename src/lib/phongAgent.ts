import { get, patch, post } from './api'

// Phòng Agent (máy chủ: /agent-team). Nhãn tiếng Việt của việc và khóa cấu hình do máy chủ trả (handler_info.description, config_fields[].label, catalog).
export interface PaRun {
  id: number; agent_id: number; task_id: number; trigger: string; started_at: string; finished_at: string | null
  status: 'done' | 'failed' | 'skipped'; dry_run: boolean; recipients: number; cost_usd: number
  stats: Record<string, unknown> | null; error: string | null; run_by: number | null
}
export interface PaField {
  key: string; label: string; help: string; type: 'time' | 'list' | 'channels' | 'number' | 'bool' | 'text'; unit: string | null
  options: Record<string, string> | null; min: number | null; max: number | null; editable: boolean; default: unknown
}
export interface PaHandlerInfo { id: string; name: string; description: string; uses_ai: boolean; editable_keys: string[]; config_fields: PaField[] }
export interface PaTrigger { at?: string; until?: string; weekdays?: number[] }
export interface PaTask {
  id: number; key: string; name: string; handler: string; handler_info: PaHandlerInfo; trigger_type: 'schedule' | 'event' | 'on_demand' | 'external'
  trigger_config: PaTrigger; config: Record<string, unknown>; effective_config: Record<string, unknown>; enabled: boolean
  monthly_budget_usd: number | null; last_run: PaRun | null
}
export interface PaPack { pack: string; scopes: string[] }
export interface PaCatalog { pack: string; label: string; note: string; scopes: { scope: string; label: string }[] }
export interface PaAgentSummary {
  id: number; slug: string; name: string; kind: string; purpose: string; status: 'active' | 'paused'
  tool_packs: PaPack[]; monthly_budget_usd: number; cost_month_usd: number; tasks_total: number; tasks_enabled: number; last_run: PaRun | null
  can_manage: boolean; is_admin: boolean
}
export interface PaAutonomyItem { type: string; label: string; help: string; mode: PaMode; default: PaMode; modes?: PaMode[] }
export type PaMode = 'auto' | 'approve' | 'off'
export interface PaProactive { autonomy: PaAutonomyItem[]; modes: { mode: PaMode; label: string }[]; max_per_day: number; window: { from: string; to: string }; manager_batches: string[]; defaults: { max_per_day: number; window: { from: string; to: string }; manager_batches: string[] } }
export interface PaAgent extends PaAgentSummary { tasks: PaTask[]; runs: PaRun[]; catalog: PaCatalog[]; proactive?: PaProactive }
export interface PaCaseAction { label: string; mode: string; mode_label: string; result: string; result_label: string; until?: string }
export interface PaCaseHistory { at: string; step: string; actions: PaCaseAction[]; note: string | null }
export interface PaCase {
  id: number; type: string; group: string; type_label: string; title: string; subject: { name: string; masked: boolean }
  status: 'open' | 'waiting' | 'proposed' | 'closed'; status_label: string; priority: number; opened_at: string; due_at: string | null; closed_at: string | null
  next_step: string | null; next_at: string | null; resolution: { code: string; label: string; note: string | null } | null; history: PaCaseHistory[]
}
export interface PaCaseGroup { key: string; label: string; active: number; closed: number; by_status: Record<'open' | 'waiting' | 'proposed', number>; summary: string }
export interface PaCases { cases: PaCase[]; counts: Record<'open' | 'waiting' | 'proposed' | 'closed', number>; types: { type: string; label: string }[]; groups: PaCaseGroup[] }
export interface PaCosts {
  budget_usd: number; spent_month_usd: number
  by_task: { task_id: number; name: string; runs: number; cost_usd: number; budget_usd: number | null }[]
  by_day: { day: string; cost_usd: number }[]
}
export interface PaPlanMessage { recipient: string; role: string; email: string | null; title: string; body: string }
export interface PaRunResult {
  status: 'done' | 'failed' | 'skipped'; reason: string | null; dry_run: boolean; date: string; run: PaRun | null
  result: { recipients: number; sent: number; note: string | null; error: string | null; stats: Record<string, unknown> | null; preview: PaPreview | null; names?: Record<string, string> }
}
export interface PaPreview {
  working_day?: boolean; channels?: string[] | null; plan?: PaPlanMessage[]; snapshot_rows?: number; stats?: Record<string, unknown> | null
  detail?: { items?: unknown[]; people?: unknown[]; brief?: PaPlanMessage[] } | null
}

export const listAgents = () => get<PaAgentSummary[]>('/agent-team')
export const loadAgent = (id: number | string) => get<PaAgent>(`/agent-team/${id}`)
export const loadCosts = (id: number | string) => get<PaCosts>(`/agent-team/${id}/costs`)
export const loadRuns = (id: number | string, task?: number) => get<PaRun[]>(`/agent-team/${id}/runs`, { limit: 100, ...(task ? { task } : {}) })
export const loadCases = (id: number | string, status: 'active' | 'closed') => get<PaCases>(`/agent-team/${id}/cases`, { status, limit: 300 })
export const updateAutonomy = (id: number, b: { autonomy?: Record<string, PaMode>; max_per_day?: number; window?: { from: string; to: string }; manager_batches?: string[] }) => patch<PaProactive>(`/agent-team/${id}/autonomy`, b)
export const createAgent = (b: { name: string; slug: string; purpose: string }) => post<PaAgentSummary>('/agent-team', b)
export const updateAgent = (id: number, b: Record<string, unknown>) => patch<PaAgentSummary>(`/agent-team/${id}`, b)
export const updateTask = (id: number, taskId: number, b: Record<string, unknown>) => patch<PaTask>(`/agent-team/${id}/tasks/${taskId}`, b)
export interface PaHandler { id: string; name: string; description: string; uses_ai: boolean; default_trigger: PaTrigger | null }
export const listHandlers = () => get<PaHandler[]>('/agent-team/handlers')
export const createTask = (id: number, b: { handler: string; key?: string; name?: string }) => post<PaTask>(`/agent-team/${id}/tasks`, b)
export const runTask = (id: number, taskId: number, b: { dry_run: boolean; date?: string }) => post<PaRunResult>(`/agent-team/${id}/tasks/${taskId}/run`, b)

// ---------------------------------------------------------------- Chữ hiển thị
export const money = (n: number) => (n === 0 ? '0 USD' : n < 0.01 ? `${n.toFixed(4).replace('.', ',')} USD` : `${n.toFixed(2).replace('.', ',')} USD`)
/** Nhãn trạng thái Agent: không nói "Đang chạy" khi chưa có việc nào bật. */
export const statusLabel = (a: Pick<PaAgentSummary, 'status' | 'tasks_enabled' | 'tasks_total'>) =>
  a.status !== 'active' ? 'Tạm dừng' : a.tasks_enabled === 0 ? 'Chưa bật việc nào' : `Đang chạy · ${a.tasks_enabled}/${a.tasks_total} việc`
export const statusTone = (a: Pick<PaAgentSummary, 'status' | 'tasks_enabled'>): 'ok' | 'gray' | 'warn' => (a.status !== 'active' ? 'gray' : a.tasks_enabled === 0 ? 'warn' : 'ok')
export const RESULT_LABEL: Record<string, string> = { done: 'Xong', failed: 'Lỗi', skipped: 'Bỏ qua' }
export const resultTone = (s: string): 'ok' | 'bad' | 'gray' => (s === 'done' ? 'ok' : s === 'failed' ? 'bad' : 'gray')
export const ROLE_TEXT: Record<string, string> = { hcns: 'HCNS', bgd: 'Ban giám đốc', tp: 'Trưởng phòng', nguoi_nop: 'Người nộp báo cáo', user: 'Người dùng Memorable' }
export const CHANNEL_TEXT: Record<string, string> = { hrm: 'Thông báo trong HRM', email: 'Email', memorable: 'Thông báo trong Memorable' }
const DAY_NAME = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy']

const p2 = (n: number) => String(n).padStart(2, '0')
const hm = (v?: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(v || ''); return m ? `${Number(m[1])}:${m[2]}` : v || '' }

/** Lịch chạy bằng lời: "8:16 các ngày thường", "17:00 thứ Sáu". */
export function scheduleText(t: Pick<PaTask, 'trigger_type' | 'trigger_config'>): string {
  if (t.trigger_type === 'on_demand') return 'Khi có người hỏi'
  if (t.trigger_type === 'event') return 'Khi có sự kiện trong hệ thống'
  if (t.trigger_type === 'external') return 'Khi hệ thống khác gọi'
  const c = t.trigger_config || {}
  const days = Array.isArray(c.weekdays) ? c.weekdays : []
  let when = 'các ngày thường'
  if (days.length && days.length < 7) when = days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d)) ? 'các ngày thường' : days.map((d) => DAY_NAME[d]).join(', ')
  else if (days.length === 7) when = 'mỗi ngày'
  return `${hm(c.at)} ${when}`
}

/** "Hôm nay 08:16", "Hôm qua 17:00", "15/11 08:16". */
export function whenText(iso: string | null | undefined): string {
  if (!iso) return 'Chưa chạy lần nào'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  const t = `${p2(d.getHours())}:${p2(d.getMinutes())}`
  const day = new Date(); day.setHours(0, 0, 0, 0)
  const diff = Math.round((day.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000)
  if (diff === 0) return `Hôm nay ${t}`
  if (diff === 1) return `Hôm qua ${t}`
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${t}`
}

/** Câu một dòng cho kết quả của lần chạy: "Xong", "Xong · gửi 7 người", "Bỏ qua: không phải ngày làm việc"... */
export function runLine(r: PaRun | null | undefined): string {
  if (!r) return 'Chưa chạy lần nào'
  return `${whenText(r.started_at)} · ${r.dry_run ? 'Chạy thử, ' : ''}${RESULT_LABEL[r.status]?.toLowerCase() || r.status}`
}

const NOTE_TEXT: Record<string, string> = {
  not_working_day: 'Ngày này không phải ngày làm việc nên việc được bỏ qua.', no_data: 'Chưa có dữ liệu để xử lý.',
  ai_budget: 'Phần AI tạm dừng vì chạm trần chi phí, phần đếm bằng chương trình vẫn chạy.', ai_disabled: 'Phần AI đang tắt, chỉ chạy phần đếm bằng chương trình.',
}
const REASON_TEXT: Record<string, string> = { busy: 'Việc đang chạy ở nơi khác.', already_done: 'Việc này đã chạy xong cho ngày đó.', backoff: 'Việc vừa lỗi, đang chờ thử lại.' }
const ERROR_TEXT: Record<string, string> = {
  handler_missing: 'Chưa có bộ xử lý cho việc này.', hrm_unreachable: 'Chưa lấy được dữ liệu từ HRM.', hrm_not_configured: 'Chưa kết nối HRM.',
  ai_credit_exhausted: 'Nhà cung cấp AI hết tín dụng.', ai_credentials_invalid: 'Khóa AI chưa đúng.', ai_rate_limited: 'AI đang bị giới hạn tốc độ.',
}
export function noteText(note?: string | null, reason?: string | null): string | null {
  if (reason && REASON_TEXT[reason]) return REASON_TEXT[reason]
  if (note && NOTE_TEXT[note]) return NOTE_TEXT[note]
  if (note && note.startsWith('ai_')) return 'Phần AI tạm dừng, phần đếm bằng chương trình vẫn chạy.'
  return null
}
export function errorText(code?: string | null): string | null {
  if (!code) return null
  return ERROR_TEXT[code] || 'Việc gặp lỗi. Nhờ quản trị viên xem nhật ký máy chủ.'
}
/** Lời giải thích ngắn cho một dòng nhật ký (lỗi hoặc lý do bỏ qua). */
export function runWhy(r: PaRun): string | null {
  if (r.error) return errorText(r.error)
  const s = r.stats || {}
  return noteText(typeof s.note === 'string' ? s.note : null, typeof s.reason === 'string' ? s.reason : null)
}

/** Giá trị cấu hình hiển thị cho người xem (đọc). */
export function fieldValueText(f: PaField, v: unknown): string {
  if (v === null || v === undefined || v === '') return 'Chưa đặt'
  if (f.type === 'bool') return v ? 'Bật' : 'Tắt'
  if (f.type === 'channels') return Array.isArray(v) && v.length ? v.map((c) => CHANNEL_TEXT[String(c)] || String(c)).join(', ') : 'Chưa chọn kênh'
  if (f.type === 'list') return Array.isArray(v) && v.length ? v.join(', ') : 'Chưa có'
  if (f.type === 'time') return hm(String(v))
  return `${String(v).replace('.', ',')}${f.unit ? ` ${f.unit}` : ''}`
}

export const slugify = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30)

// ---------------------------------------------------------------- Tích hợp: khóa của Agent (máy chủ: /agent-team/:id/keys, tài liệu docs/agent-api.md)
export type PaKeyStatus = 'active' | 'paused' | 'revoked' | 'expired'
export interface PaKey {
  id: number; agent_id: number; name: string; description: string | null; scopes: string[]; task_keys: string[]; allow_live_run: boolean
  webhook_url: string | null; has_webhook_secret: boolean; allowed_origins: string[]; rate_per_hour: number; ai_monthly_usd: number
  status: PaKeyStatus; expires_at: string | null; key_hint: string; last_used_at: string | null; created_at: string
}
export interface PaKeyReveal extends PaKey { access_key?: string; webhook_secret?: string | null }
export interface PaKeyInput {
  name: string; description?: string; scopes: string[]; task_keys: string[]; allow_live_run: boolean; allowed_origins: string[]
  webhook_url: string | null; rate_per_hour: number; ai_monthly_usd: number; expires_in_days?: number
}
export const listKeys = (id: number) => get<{ keys: PaKey[]; scopes: Record<string, string> }>(`/agent-team/${id}/keys`)
export const createKey = (id: number, b: PaKeyInput) => post<PaKeyReveal>(`/agent-team/${id}/keys`, b)
export const updateKey = (id: number, keyId: number, b: Partial<PaKeyInput> & { status?: 'active' | 'paused' }) => patch<PaKeyReveal>(`/agent-team/${id}/keys/${keyId}`, b)
export const rotateKey = (id: number, keyId: number, rotateWebhook: boolean) => post<PaKeyReveal>(`/agent-team/${id}/keys/${keyId}/rotate`, { rotate_webhook_secret: rotateWebhook })
export const revokeKey = (id: number, keyId: number) => post<PaKey>(`/agent-team/${id}/keys/${keyId}/revoke`, {})
export const KEY_STATUS: Record<PaKeyStatus, { label: string; tone: 'ok' | 'warn' | 'gray' | 'bad' }> = {
  active: { label: 'Đang dùng', tone: 'ok' }, paused: { label: 'Tạm dừng', tone: 'warn' }, revoked: { label: 'Đã thu hồi', tone: 'gray' }, expired: { label: 'Hết hạn', tone: 'bad' },
}
export const KEY_SCOPE_TEXT: Record<string, string> = {
  'agent:run': 'Gọi các việc của Agent', 'agent:ask': 'Hỏi Agent từ máy chủ', 'agent:session': 'Khung chat nhúng',
}
