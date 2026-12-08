// Sự cố và hướng dẫn xử lý: kiểu dữ liệu (khớp API /incidents, /runbooks) và nhãn hiển thị dùng chung cho quản lý và người đọc.
export type IncidentStatus = 'open' | 'investigating' | 'resolved' | 'declined'
export type Severity = 'low' | 'medium' | 'high' | 'critical'

export interface PersonRef { id: number; name: string }
export interface IncidentRow {
  id: number; title: string; description: string | null; system: string; error_group: string
  /** Sự cố thử (tiêu đề dạng thử hoặc người báo là tài khoản thử): máy chủ đánh dấu, danh sách ẩn mặc định */
  is_test?: boolean
  status: IncidentStatus; status_label: string; severity: Severity | null; severity_label: string | null
  detected_at: string; resolved_at: string | null; runbook_id: number | null; conclusion: string | null
  reporter: PersonRef | null; assignee: PersonRef | null; reporter_id: number | null; assignee_id: number | null
  created_at: string | null; updated_at: string | null; mttr_minutes: number | null
  approval_status?: 'none' | 'pending' | 'approved' | 'rejected'; approval_label?: string; approval_due_at?: string | null
  approved_by?: number | null; approved_at?: string | null; approval_note?: string | null; approval_overdue?: boolean
  // Sự cố → bài học → sửa quy trình
  root_cause?: RootCause | null; lesson?: string | null; followup_item_id?: number | null; followup_directive_id?: number | null; repeat_of_id?: number | null
  repeat?: { of_id: number; of_title: string; count_90d: number } | null
}
export interface KnownIncidentMatch {
  id: number; title: string; system: string | null; error_group: string | null; conclusion: string
  resolved_at: string | null; runbook_id: number | null; mttr_minutes: number | null
}
/** Kết quả Agent tự giải thích khi sự cố đã từng xảy ra (GET /incidents/:id/explain, POST /incidents/explain) */
export interface KnownIncident { known: boolean; matches: KnownIncidentMatch[]; runbooks: RunbookSuggestion[]; explanation: string | null; ai: boolean }
export interface IncidentRunLog { index: number; status: 'done' | 'skipped' | 'failed'; at: string; note: string | null; action: string | null }
export interface IncidentRun {
  id: number; runbook_id: number; runbook_title: string | null; user: PersonRef | null; started_at: string; finished_at: string | null
  duration_minutes: number | null; steps_total: number; steps_done: number; steps_failed: number; log: IncidentRunLog[]
}
export interface IncidentDetail extends IncidentRow {
  runbook_title: string | null; runs: IncidentRun[]; timeline: { at: string; kind: string; text: string }[]
}
export interface IncidentStats {
  open: number; investigating: number; resolved: number; declined?: number; open_by_severity: Record<string, number>
  last_30_days: { resolved: number; mttr_minutes: number | null; with_runbook: number; top_error_groups: { name: string; count: number }[] }
  previous_30_days?: { resolved: number; mttr_minutes: number | null }
}
export interface RunbookSuggestion {
  id: number; title: string; summary: string | null; status: string; affected_system: string | null; severity_level: Severity | null
  steps: number; dangerous_steps: number; used_for_similar: number; reasons: string[]; score: number
}

// ---- Nhập quy trình
export interface DraftStep { action: string; expected: string; dangerous: boolean; auto_dangerous?: boolean }
export interface RunbookDraft {
  code?: string; title: string; summary: string; affected_system: string; severity_level: string; error_group: string; symptom: string
  prerequisites: string; verification: string; rollback: string; contact_info: string; risk_level: string; steps: DraftStep[]
  missing?: { field: string; label: string }[]; notes?: string[]; ready?: boolean; allow_duplicate?: boolean
}
export interface ParseResult {
  method: 'template' | 'ai'; source?: string; runbooks: RunbookDraft[]; cost_usd: number; notes?: string; model?: string
  sources?: { filename: string; method: string }[]; skipped?: { filename: string; reason: string }[]
}
export interface CommitResult {
  created: number; failed: number
  results: { index: number; ok: boolean; id?: number; title: string; status?: string | number; warnings?: string[]; error?: string; errors?: { field: string; message: string }[]; similar?: { id: number; title: string }[] }[]
}

export type RootCause = 'nguyen_lieu' | 'thiet_bi' | 'quy_trinh' | 'con_nguoi' | 'moi_truong' | 'nha_cung_cap' | 'khac'
export const ROOT_CAUSE_TEXT: Record<RootCause, string> = { nguyen_lieu: 'Nguyên liệu', thiet_bi: 'Thiết bị', quy_trinh: 'Quy trình', con_nguoi: 'Con người', moi_truong: 'Môi trường', nha_cung_cap: 'Nhà cung cấp', khac: 'Khác' }
export const ROOT_CAUSES = Object.keys(ROOT_CAUSE_TEXT) as RootCause[]
export type Followup = 'none' | 'update_doc' | 'new_doc'
/** Bài học theo nhóm (GET /incidents/lessons): mỗi dòng là một nguyên nhân gốc hoặc một nhóm lỗi */
export interface LessonRow {
  key?: string | null; root_cause?: RootCause | string | null; error_group?: string | null; label?: string | null
  incidents?: number; count?: number; repeats?: number; repeat_count?: number
  followups_open?: number; followup_open?: number; followups_done?: number; followup_done?: number
  median_hours_to_resolve?: number | null; median_mttr_minutes?: number | null; median_minutes?: number | null
  /** Chỉ có ở `totals`: số sự cố còn mở trong khoảng (không tính vào thống kê bài học) */
  open?: number
}

export const STATUS_TEXT: Record<IncidentStatus, string> = { open: 'Mới báo', investigating: 'Đang xử lý', resolved: 'Đã khắc phục', declined: 'Từ chối' }
export const STATUS_TONE: Record<IncidentStatus, 'bad' | 'warn' | 'ok' | 'gray'> = { open: 'warn', investigating: 'warn', resolved: 'ok', declined: 'gray' }
export const SEVERITY_TEXT: Record<Severity, string> = { low: 'Thấp', medium: 'Trung bình', high: 'Cao', critical: 'Nghiêm trọng' }
export const SEVERITY_LIST: Severity[] = ['critical', 'high', 'medium', 'low']
// Màu theo mức độ (đậm dần), dùng cho chấm màu và nhãn
export const SEVERITY_COLOR: Record<Severity, string> = { low: '#12b76a', medium: '#f79009', high: '#d9480f', critical: '#b42318' }

/** "5 phút", "1 giờ 20 phút", "2 ngày 3 giờ" */
export const fmtMinutes = (m: number | null | undefined) => {
  if (m == null) return '—'
  const t = Math.round(m)
  if (t < 60) return `${t} phút`
  const h = Math.floor(t / 60)
  if (h < 24) return `${h} giờ${t % 60 ? ` ${t % 60} phút` : ''}`
  return `${Math.floor(h / 24)} ngày${h % 24 ? ` ${h % 24} giờ` : ''}`
}
/** "vừa xong", "12 phút trước", "3 giờ trước", "2 ngày trước" */
export const ago = (iso: string | null | undefined) => {
  if (!iso) return ''
  const m = Math.max(0, (Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 1) return 'vừa xong'
  if (m < 60) return `${Math.round(m)} phút trước`
  if (m < 1440) return `${Math.round(m / 60)} giờ trước`
  return `${Math.round(m / 1440)} ngày trước`
}

// ---- Luật bắt buộc của hướng dẫn xử lý: một nguồn duy nhất cho trang tạo tài liệu và trang nhập quy trình (khớp máy chủ)
export const RUNBOOK_FIELD: Record<string, string> = {
  title: 'Tên quy trình', affected_system: 'Hệ thống bị ảnh hưởng', severity_level: 'Mức độ', symptom: 'Dấu hiệu nhận biết',
  prerequisites: 'Chuẩn bị trước', contact_info: 'Liên hệ hỗ trợ', verification: 'Cách xác nhận đã khắc phục', rollback: 'Cách hoàn tác',
  steps: 'Các bước xử lý', 'steps.expected': 'Việc cần làm và kết quả của từng bước', risk_level: 'Mức rủi ro',
}
export const RUNBOOK_REQUIRED = ['title', 'affected_system', 'severity_level', 'symptom', 'prerequisites', 'contact_info', 'verification'] as const
export interface RunbookLike {
  title: string; affected_system: string; severity_level: string; symptom: string; prerequisites: string; contact_info: string
  verification: string; rollback: string; risk_level: string; steps: { action: string; expected: string }[]
}
/** Các trường còn thiếu. Dòng bước để trống hoàn toàn được bỏ qua (khi lưu sẽ bị lọc). */
export const runbookMissing = (r: RunbookLike): string[] => {
  const m: string[] = RUNBOOK_REQUIRED.filter((k) => !String(r[k] || '').trim())
  const steps = r.steps.filter((s) => s.action.trim() || s.expected.trim())
  if (!steps.length) m.push('steps')
  else if (steps.some((s) => !s.action.trim() || !s.expected.trim())) m.push('steps.expected')
  if (r.risk_level === 'R1') m.push('risk_level')
  if (r.risk_level === 'R3' && !r.rollback.trim()) m.push('rollback')
  return m
}
export const runbookMissingText = (k: string) => (k === 'risk_level' ? 'Hướng dẫn xử lý phải có ít nhất 1 người duyệt' : k === 'rollback' ? 'Mức cần 2 người duyệt phải có cách hoàn tác' : k === 'steps' ? 'Cần ít nhất một bước (việc cần làm + kết quả mong đợi)' : `Thiếu: ${RUNBOOK_FIELD[k] || k}`)
