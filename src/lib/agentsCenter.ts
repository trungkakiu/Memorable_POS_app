import { ApiError, get, patch, post } from './api'

// Trung tâm Agent (máy chủ: /agents-center). Agent hệ thống: bật tắt, chạy ngay. Agent tích hợp: Agent bên ngoài rút tri thức bằng khóa.
export interface SystemAgent {
  id: string; name: string; does: string; schedule: string; enabled: boolean; can_toggle: boolean; can_run: boolean; uses_ai: boolean
  last_run_at: string | null; calls_30d: number; cost_30d_usd: number; errors_30d: number; last_error_at: string | null; last_error: string | null
}
export interface SystemOverview {
  breaker: { paused: boolean; reason?: string; until?: string; message: string }
  total_cost_30d_usd: number; read_only: boolean; agents: SystemAgent[]
}
export type ClientScope =
  | 'browse' | 'search' | 'documents'
  | 'meta:read' | 'spaces:read' | 'documents:read' | 'documents:content' | 'versions:read' | 'files:download'
  | 'modules:read' | 'runbooks:read' | 'tags:read' | 'search:run' | 'stats:read' | 'tools:run' | 'ai:ask'
  | 'export:bulk' | 'documents:write' | 'documents:submit' | 'files:upload' | 'import:bulk' | 'intake:write' | 'webhooks:manage'

export type ClientKind = 'agent' | 'integration' | 'exporter' | 'importer' | 'sync'

export interface AgentClient {
  id: number; name: string; description: string | null; owner_name: string | null; kind?: ClientKind
  scopes: string[]; effective_scopes?: string[]; max_level: 1 | 2 | 3
  space_ids: number[]; write_space_ids?: number[]; ip_allowlist?: string[]; service_user_id?: number | null
  rate_per_hour: number; daily_quota?: number | null; ai_monthly_usd?: number | null
  status: 'active' | 'paused' | 'revoked' | 'expired'; expires_at: string | null
  key_hint: string; prev_key_expires_at?: string | null; rotation_active?: boolean
  last_used_at: string | null; created_at: string
}
export type ClientInput = Partial<Pick<AgentClient, 'name' | 'description' | 'owner_name' | 'kind' | 'scopes' | 'max_level' | 'space_ids' | 'write_space_ids' | 'ip_allowlist' | 'rate_per_hour' | 'daily_quota' | 'ai_monthly_usd'>> & { expires_at?: string | null }
export interface ClientLog { at: string; path: string; status: number; results: number | null; bytes?: number | null; cost_usd?: number | null; ms: number | null }

export interface ClientUsageSummary {
  days: number
  totals: { calls: number; errors: number; bytes: number; cost_usd: number }
  by_day: { day: string; calls: number; errors: number; bytes: number; cost_usd: number }[]
  top_paths: { path: string; calls: number }[]
  jobs: { exports: number; imports: number; export_bytes: number }
}

export interface IntegrationJobItem {
  id: number; job_uid: string; client_id: number; kind: 'export' | 'import'; format: string; dry_run: boolean
  status: string; total_rows: number; processed_rows: number; ok_rows: number; skipped_rows: number; error_rows: number
  bytes: number; expires_at: string | null; created_at: string | null; finished_at: string | null
}

export interface IntegrationWebhookItem {
  id: number; client_id: number; url: string; events: string[]; active: boolean
  fail_count: number; last_sent_at: string | null; last_error: string | null; created_at: string | null
}

export const KIND_LABEL: Record<ClientKind, string> = {
  integration: 'Tích hợp hai chiều',
  agent: 'Agent chỉ đọc',
  exporter: 'Trích xuất & BI',
  importer: 'Nạp tài liệu',
  sync: 'Đồng bộ định kỳ',
}

export const SCOPE_TEXT: Record<string, { label: string; hint: string; group?: string }> = {
  browse: { label: 'Đọc kho và module (cũ)', hint: 'Xem danh sách kho, mở một module kèm nguồn', group: 'Cơ bản' },
  search: { label: 'Tìm kiếm module (cũ)', hint: 'Hỏi hoặc tìm theo từ khóa trong các module', group: 'Cơ bản' },
  documents: { label: 'Tìm trong tài liệu (cũ)', hint: 'Tìm tài liệu đã xuất bản (không đọc toàn văn)', group: 'Cơ bản' },
  'meta:read': { label: 'Thông tin khóa & hạn mức', hint: 'Xem thông tin khóa, phạm vi và hạn mức còn lại (/me, /scopes)', group: 'Đọc & Tra cứu' },
  'spaces:read': { label: 'Đọc lĩnh vực & thư mục', hint: 'Xem danh sách lĩnh vực, cây thư mục và biểu mẫu', group: 'Đọc & Tra cứu' },
  'documents:read': { label: 'Đọc siêu dữ liệu tài liệu', hint: 'Liệt kê, lọc tài liệu, xem tóm tắt và mục lục', group: 'Đọc & Tra cứu' },
  'documents:content': { label: 'Đọc toàn văn & đoạn chia nhỏ', hint: 'Đọc toàn văn Markdown, đoạn chia nhỏ (chunks) và dòng chảy thay đổi (/changes)', group: 'Đọc & Tra cứu' },
  'versions:read': { label: 'Đọc lịch sử phiên bản', hint: 'Xem các phiên bản đã phát hành của tài liệu', group: 'Đọc & Tra cứu' },
  'files:download': { label: 'Tải tệp đính kèm', hint: 'Tải tệp gốc đính kèm của tài liệu đã xuất bản', group: 'Đọc & Tra cứu' },
  'modules:read': { label: 'Đọc kho, module & bản đồ', hint: 'Xem kho chuyên đề, module kiến thức, liên kết và bản đồ tri thức', group: 'Đọc & Tra cứu' },
  'runbooks:read': { label: 'Đọc quy trình sự cố', hint: 'Xem danh sách và các bước quy trình xử lý sự cố (runbooks)', group: 'Đọc & Tra cứu' },
  'tags:read': { label: 'Đọc thẻ & từ đồng nghĩa', hint: 'Xem danh mục thẻ chuẩn và bảng từ đồng nghĩa', group: 'Đọc & Tra cứu' },
  'search:run': { label: 'Tìm kiếm hợp nhất', hint: 'Tìm kiếm kết hợp tài liệu, đoạn, module và quy trình', group: 'Đọc & Tra cứu' },
  'stats:read': { label: 'Xem thống kê kho', hint: 'Xem số lượng tài liệu, module theo lĩnh vực và cấp', group: 'Đọc & Tra cứu' },
  'tools:run': { label: 'Chạy công cụ tất định (0 đ)', hint: 'Chạy 20+ công cụ rút bảng, số liệu, kiểm tên riêng, so khác không tốn AI', group: 'Công cụ & AI' },
  'ai:ask': { label: 'Hỏi đáp AI có trích nguồn', hint: 'Đặt câu hỏi tổng hợp có trích nguồn (tính vào ngân sách AI của khóa)', group: 'Công cụ & AI' },
  'export:bulk': { label: 'Xuất dữ liệu lô lớn', hint: 'Tạo công việc xuất JSONL, CSV, Markdown ZIP và dòng chảy NDJSON', group: 'Xuất & Nhập' },
  'documents:write': { label: 'Tạo & cập nhật bản nháp', hint: 'Tạo mới hoặc cập nhật tài liệu ở trạng thái Bản nháp (draft)', group: 'Xuất & Nhập' },
  'documents:submit': { label: 'Gửi bài chờ duyệt', hint: 'Chuyển tài liệu do khóa tạo sang trạng thái Chờ duyệt (pending)', group: 'Xuất & Nhập' },
  'files:upload': { label: 'Tải tệp đính kèm lên', hint: 'Đính kèm tệp vào tài liệu nháp do khóa tạo (kiểm tra chữ ký byte)', group: 'Xuất & Nhập' },
  'import:bulk': { label: 'Nhập dữ liệu hàng loạt', hint: 'Chạy thử (dry-run) và xác nhận nhập lô lớn từ CSV, JSONL, ZIP Markdown', group: 'Xuất & Nhập' },
  'intake:write': { label: 'Gửi câu hỏi & phản hồi', hint: 'Đẩy câu hỏi mới vào hàng đợi tri thức và gửi đánh giá module', group: 'Xuất & Nhập' },
  'webhooks:manage': { label: 'Quản lý Webhook sự kiện', hint: 'Đăng ký nhận thông báo HTTPS ký HMAC khi tài liệu thay đổi', group: 'Sự kiện' },
}
export const STATUS_TEXT: Record<AgentClient['status'], string> = { active: 'Đang dùng', paused: 'Tạm dừng', revoked: 'Đã thu hồi', expired: 'Hết hạn' }

export const loadSystem = () => get<SystemOverview>('/agents-center/system')
export const toggleAgent = (id: string, enabled: boolean) => post<{ id: string; enabled: boolean }>(`/agents-center/system/${id}/toggle`, { enabled })
export const runAgent = (id: string) => post<{ id: string; message?: string }>(`/agents-center/system/${id}/run`, {})

export const loadClients = () => get<{ clients: AgentClient[] }>('/agents-center/clients')
export const createClient = (b: ClientInput) => post<AgentClient & { access_key: string }>('/agents-center/clients', b)
export const updateClient = (id: number, b: ClientInput) => patch<AgentClient>(`/agents-center/clients/${id}`, b)
export const rotateClientKey = (id: number) => post<AgentClient & { access_key: string }>(`/agents-center/clients/${id}/rotate-key`, {})
export const revokeClient = (id: number) => post<AgentClient>(`/agents-center/clients/${id}/revoke`, {})
export const clientLogs = (id: number) => get<{ logs: ClientLog[] }>(`/agents-center/clients/${id}/logs`, { limit: 50 })
export const clientUsage = (id: number, days = 30) => get<ClientUsageSummary>(`/agents-center/clients/${id}/usage`, { days })

export const loadIntegrationJobs = (params?: { client_id?: number; kind?: string }) => get<{ jobs: IntegrationJobItem[] }>('/agents-center/integration/jobs', params)
export const cancelIntegrationJob = (id: number) => post<{ id: number; status: string }>(`/agents-center/integration/jobs/${id}/cancel`, {})
export const loadIntegrationWebhooks = () => get<{ webhooks: IntegrationWebhookItem[] }>('/agents-center/integration/webhooks')
export const toggleIntegrationWebhook = (id: number, active: boolean) => patch<{ id: number; active: boolean }>(`/agents-center/integration/webhooks/${id}/toggle`, { active })

export function agentsError(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 429) return e.message || 'Vừa chạy xong, hãy thử lại sau ít phút.'
    if (e.status === 503) return 'AI đang tắt hoặc tạm dừng, chưa chạy được.'
    if (e.status === 403) return 'Bạn không có quyền làm việc này.'
    if (e.status === 409 || e.status === 422) return e.full
    if (e.status === 404) return 'Không tìm thấy mục này.'
  }
  return 'Chưa làm được, hãy thử lại.'
}

/** "5 phút trước", "hôm qua"; chưa có thì "Chưa có ghi nhận". */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'Chưa có ghi nhận'
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000)
  if (s < 90) return 'Vừa xong'
  if (s < 3600) return `${Math.round(s / 60)} phút trước`
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`
  const d = Math.round(s / 86400)
  return d === 1 ? 'Hôm qua' : `${d} ngày trước`
}
export const usd = (n: number) => (n === 0 ? '0 USD' : n < 0.01 ? '<0,01 USD' : `${n.toFixed(2).replace('.', ',')} USD`)

// ---------------------------------------------------------------- Kho công cụ không dùng AI (máy chủ: /agents-center/tools)
export interface ToolParam { name: string; type: 'integer' | 'string' | 'boolean'; required: boolean; description: string; enum: string[] | null; default: string | number | boolean | null; min: number | null; max: number | null }
export interface KitTool {
  id: string; name: string; does: string; kind: string; group: string; uses_ai: false; cost_usd: 0; scope: string | null; params: ToolParam[]
  calls_30d: number; calls_since_boot: number; errors_since_boot: number; cache_hits_since_boot: number; saved_chars_since_boot: number; last_used_at: string | null
}
export interface Kit { tools: KitTool[]; total: number; cost_usd: 0; calls_30d: number; est_tokens_saved_since_boot: number; saved_chars_since_boot: number; read_only: boolean }
export interface ToolMeta { uses_ai: false; cost_usd: 0; cached: boolean; ms: number; chars_out: number; source_chars: number; saved_chars: number }
export interface ToolResult { tool: string; name: string; data: Record<string, unknown>; meta: ToolMeta }

export const loadKit = () => get<Kit>('/agents-center/tools')
export const runKitTool = (id: string, args: Record<string, unknown>) => post<ToolResult>(`/agents-center/tools/${id}/run`, { args })

/** Tên tham số và giá trị cho người dùng thường (không lộ tên kỹ thuật). */
export const PARAM_LABEL: Record<string, string> = {
  id: 'Tài liệu', id_b: 'Tài liệu thứ hai (nếu so hai tài liệu)', style: 'Kiểu mục cần lấy', bullets: 'Lấy cả gạch đầu dòng thường', table: 'Số thứ tự bảng (từ 0)', kind: 'Loại số liệu',
  code: 'Mã tài liệu (ví dụ SOP-KHO-02)', query: 'Cụm từ cần tìm', limit: 'Số kết quả tối đa', radius: 'Số chữ lấy quanh cụm từ', version_a: 'Phiên bản cũ', version_b: 'Phiên bản mới',
  unit: 'So theo', group_by: 'Nhóm theo', days: 'Số ngày', family: 'Họ mã (ví dụ KHO)', space_id: 'Lĩnh vực', status: 'Trạng thái', op: 'Việc cần tính', date: 'Ngày',
  names: 'Tên riêng cần kiểm, cách nhau dấu phẩy (ví dụ Lazada, Shopee)', question: 'Hoặc dán cả câu hỏi (tên riêng tự được rút ra)', doc_ids: 'Mã các tài liệu cần kiểm (tối đa 8, cách nhau dấu phẩy)',
  heading: 'Tiêu đề mục cần đọc', max_chars: 'Số chữ tối đa', term: 'Thuật ngữ hoặc từ viết tắt', role: 'Vai trò hoặc bộ phận (ví dụ CSKH, Kế toán)', topic: 'Chủ đề hoặc từ khóa', collection_id: 'Mã kho tri thức (bỏ trống để xem danh sách kho)', module_id: 'Mã module cần đọc đủ',
  date_b: 'Ngày kết thúc', extra_holidays: 'Ngày nghỉ thêm (cách nhau dấu phẩy, dạng 2026-02-17)',
}
export const ENUM_LABEL: Record<string, string> = {
  numbered: 'Đánh số (1., 2., Bước 3)', bullets: 'Gạch đầu dòng', checkbox: 'Ô tick', all: 'Tất cả',
  money: 'Tiền', percent: 'Phần trăm', duration: 'Thời hạn (giờ, ngày)', temperature: 'Nhiệt độ', time: 'Giờ trong ngày', range: 'Khoảng giá trị',
  line: 'Từng dòng', sentence: 'Từng câu', space: 'Lĩnh vực', trust: 'Hạng tin cậy', type: 'Loại tài liệu', review: 'Hạn rà soát', approved: 'Đã duyệt', overdue: 'Quá hạn rà soát', pending: 'Chờ duyệt',
  feature: 'Tính năng', day: 'Ngày', model: 'Mô hình', top_documents: 'Tài liệu xem nhiều', gaps: 'Từ khóa tìm không ra',
  add_workdays: 'Cộng ngày làm việc ra hạn chót', workdays_between: 'Đếm ngày làm việc giữa hai ngày', weekday: 'Xem thứ trong tuần', to_vn_time: 'Đổi sang giờ Việt Nam',
}
/** Tham số chọn tài liệu bằng ô tìm. */
export const isDocParam = (p: ToolParam) => p.name === 'id' || p.name === 'id_b'
export const paramLabel = (toolId: string, p: ToolParam) => {
  if (toolId === 'date_calc' && p.name === 'days') return 'Số ngày làm việc cần cộng (âm là lùi)'
  if (p.name === 'days' && toolId !== 'date_calc' && toolId !== 'doc_stats') return 'Trong bao nhiêu ngày gần đây'
  if (toolId === 'doc_brief' && p.name === 'query') return 'Điều đang cần tìm trong tài liệu'
  if (toolId === 'answer_shape' && p.name === 'question') return 'Câu hỏi cần phân loại'
  if (toolId === 'usage_insights' && p.name === 'section') return 'Phần cần xem'
  if (toolId === 'doc_stats' && p.name === 'days') return 'Với hạn rà soát: trong bao nhiêu ngày tới'
  if (toolId === 'date_calc' && p.name === 'date') return 'Ngày (ví dụ 2026-11-12 hoặc 12/11/2026), hoặc giờ đầy đủ để đổi giờ'
  return PARAM_LABEL[p.name] || p.name
}
export const num = (n: number) => n.toLocaleString('vi-VN')

/** Nhóm công cụ trên trang: thứ tự và tên hiển thị. Nhóm lạ (công cụ mới) xếp sau cùng với tên chung. */
export const GROUPS: { id: string; title: string; about: string }[] = [
  { id: 'docs', title: 'Đọc tài liệu', about: 'Lấy đúng phần cần của một tài liệu hoặc tìm trong kho: mục lục, các bước, bảng, số liệu, mã tham chiếu...' },
  { id: 'reduce', title: 'Giảm đọc và chống bịa', about: 'Tóm lược để đọc đúng chỗ, kiểm tên riêng có trong tài liệu không, đoán loại câu trả lời cần.' },
  { id: 'system', title: 'Đọc hệ thống', about: 'Biết kho đang có gì, cái gì mới, việc nào cần xử lý, ai giữ kiến thức, tiền AI đi đâu và làm việc gì ở trang nào.' },
  { id: 'integration', title: 'Tích hợp & xuất nhập', about: 'Ước tính số dòng, dung lượng và thời gian xử lý cho các công việc xuất hoặc nhập hàng loạt (0 đ).' },
]
