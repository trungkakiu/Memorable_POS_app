const nf = new Intl.NumberFormat('vi-VN')
import { plainReason } from './plainWords'
export const money = (n: number | string | null | undefined) => nf.format(Math.round(Number(n) || 0)) + 'đ'
export const num = (n: number | string | null | undefined, digits = 0) =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: digits }).format(Number(n) || 0)
export const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v * 100)}%`)

const pad = (x: number) => String(x).padStart(2, '0')
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayStr = () => ymd(new Date())
export const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
export const thisPeriod = () => todayStr().slice(0, 7)

/** ISO hoặc YYYY-MM-DD → "14:03 05/10/2026" / "05/10/2026" */
export function dt(s: string | null | undefined, withTime = true) {
  if (!s) return '—'
  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return s
  const date = /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`
  if (!withTime || /^\d{4}-\d{2}-\d{2}$/.test(s)) return date
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${date}`
}
export const toLocalInput = (iso?: string | null) => {
  const d = iso ? new Date(iso) : new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const fromLocalInput = (v: string) => new Date(v).toISOString()
export const bytes = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB')

export const ROLE_LABEL: Record<string, string> = {
  user: 'Người dùng', reader: 'Người dùng', contributor: 'Người dùng', moderator: 'Quản trị viên', admin: 'Quản trị viên', sponsor: 'Người bảo trợ (vai cũ)', ceo: 'Giám đốc',
}
/** Ba vai chọn được khi tạo/sửa tài khoản (từ 20/11/2026). */
export const ROLE_PICK: Record<string, string> = { user: 'Người dùng', admin: 'Quản trị viên', ceo: 'Giám đốc' }
export const ROLE_HINT: Record<string, string> = {
  user: 'Đọc, tìm kiếm và hỏi trợ lý. Có thể được bật thêm: đăng tài liệu, đóng góp ý kiến.',
  reader: 'Đọc, tìm kiếm và hỏi trợ lý.',
  contributor: 'Đọc, hỏi và đăng tài liệu.',
  moderator: 'Quản trị viên.',
  admin: 'Quản lý tài liệu, duyệt bài, người dùng và cài đặt.',
  sponsor: 'Chỉ xem báo cáo.',
  ceo: 'Xem mọi tài liệu kể cả Hạn chế, báo cáo, nhật ký và màn hình Điều hành, hỏi AI, giao chỉ đạo. Không sửa, không duyệt, không quản trị.',
}
export const TYPE_LABEL: Record<string, string> = { document: 'Tài liệu', article: 'Bài viết', prompt: 'Mẫu câu hỏi', runbook: 'Hướng dẫn xử lý', sop: 'Quy trình' }
export const STATUS_LABEL: Record<string, string> = { draft: 'Nháp', pending: 'Chờ duyệt', approved: 'Đã duyệt', overdue: 'Quá hạn', archived: 'Lưu trữ' }
export const STATUS_TONE: Record<string, 'gray' | 'warn' | 'ok' | 'bad' | 'soft'> = { draft: 'gray', pending: 'warn', approved: 'ok', overdue: 'bad', archived: 'gray' }
export const FRESH_LABEL: Record<string, string> = { fresh: 'Còn hạn', due_soon: 'Sắp đến hạn', overdue: 'Quá hạn' }
export const FRESH_TONE: Record<string, 'ok' | 'warn' | 'bad'> = { fresh: 'ok', due_soon: 'warn', overdue: 'bad' }
export const RISK_LABEL: Record<string, string> = { R1: 'Không cần duyệt', R2: '1 người duyệt', R3: '2 người duyệt' }
export const RISK_TONE: Record<string, 'ok' | 'warn' | 'bad'> = { R1: 'ok', R2: 'warn', R3: 'bad' }
export const SENS_LABEL: Record<string, string> = { internal: 'Nội bộ', restricted: 'Hạn chế' }
export const SEVERITY_LABEL: Record<string, string> = { low: 'Nhẹ', medium: 'Trung bình', high: 'Nặng', critical: 'Rất nặng' }
export const WORK_TYPE: Record<string, string> = {
  analysis: 'Phân tích', development: 'Phát triển', testing: 'Kiểm thử', deployment_operations: 'Triển khai & vận hành',
  content_moderation: 'Kiểm duyệt nội dung', content_import: 'Nhập nội dung', training: 'Đào tạo', meeting: 'Họp', project_management: 'Quản lý dự án',
}
export const COST_ITEM: Record<string, string> = {
  hosting: 'Hosting / máy chủ', claude_subscription: 'Gói Claude', claude_api: 'Claude API', domain_certificate: 'Tên miền & chứng chỉ',
  backup_storage: 'Lưu trữ sao lưu', other: 'Khác',
}
export const NOTICE_TYPE: Record<string, string> = {
  review_requested: 'Cần duyệt', item_approved: 'Đã được duyệt', item_rejected: 'Bị trả lại', item_returned: 'Bị trả lại',
  review_due: 'Đến hạn kiểm tra lại', review_overdue: 'Quá hạn kiểm tra lại', review_escalation: 'Nhiều bài quá hạn',
  conflict_detected: 'Có thể mâu thuẫn', text_review: 'Kiểm tra chữ trong tệp', official_source: 'Bản chính thức', account_pending: 'Tài khoản chờ duyệt',
  exec_incident_critical: 'Sự cố nghiêm trọng', exec_ai_budget: 'Chi phí AI', ai_provider_paused: 'AI tạm dừng', exec_review_overdue: 'Bài duyệt quá hạn', exec_incident_unclaimed: 'Sự cố chưa ai nhận', exec_read_errors: 'Tệp đọc lỗi', exec_weekly_digest: 'Bản tin tuần',
  admin_ai_budget: 'Chi phí AI', admin_ai_errors: 'Lỗi AI tăng', admin_queue_stuck: 'Tệp đọc kẹt', admin_keys: 'Khóa tích hợp', access_review_open: 'Đợt rà soát quyền mới', access_review_overdue: 'Rà soát quyền quá hạn', stale_doc_ask: 'Còn cần tài liệu này không?', stale_doc_archived: 'Tài liệu đã lưu trữ', stale_doc_suggest: 'Đề xuất lưu trữ tài liệu',
  login_suspicious: 'Đăng nhập sai nhiều lần', login_anomaly_new_ip: 'Đăng nhập từ địa chỉ lạ', login_anomaly_off_hours: 'Đăng nhập ngoài giờ', login_anomaly_many_accounts: 'Nhiều tài khoản bị dò', admin_integration: 'Tích hợp có vấn đề', backup_failed: 'Sao lưu bị lỗi', backup_stale: 'Lâu chưa sao lưu được',
  ai_action_pending: 'Trợ lý AI đề xuất việc', research_done: 'Báo cáo nghiên cứu sâu đã xong',
  directive_assigned: 'Chỉ đạo mới', directive_done: 'Chỉ đạo đã xong', exec_directive_overdue: 'Chỉ đạo quá hạn',
  knowledge_access_request: 'Yêu cầu xin cấp', item_access_request: 'Xin xem tài liệu Hạn chế', item_access_approved: 'Được xem tài liệu', item_access_rejected: 'Xin xem tài liệu chưa được', answer_conflict: 'Hai tài liệu mâu thuẫn', knowledge_access_approved: 'Đã được cấp', knowledge_access_rejected: 'Yêu cầu xin cấp chưa duyệt', exec_advisor_proposals: 'Cố vấn có đề xuất',
  capture_assigned: 'Mời chia sẻ kinh nghiệm', capture_answered: 'Đã trả lời phỏng vấn', capture_drafted: 'Tài liệu từ phỏng vấn',
  exec_admin_request: 'Giám đốc nhờ xử lý', knowledge_gap_daily: 'Câu hỏi chưa có đáp án', knowledge_gap_hot: 'Câu hỏi bị hỏi lặp', knowledge_gap_assigned: 'Giao bạn trả lời', knowledge_gap_answered: 'Câu hỏi đã có trả lời', knowledge_gap_available: 'Đã có hướng dẫn', knowledge_gap_answer_done: 'Việc trả lời đã xong', knowledge_question_assigned: 'Có người hỏi bạn', knowledge_question_answered: 'Câu hỏi đã có trả lời', knowledge_question_closed: 'Câu hỏi đã đóng', item_ack_required: 'Có bản mới cần đọc', incident_followup: 'Việc sau sự cố', onboarding_assigned: 'Lộ trình người mới', onboarding_completed: 'Đã học xong lộ trình', agent_knowledge: 'Agent nhắc',
}
/** Tên tệp do máy sinh (ảnh lưu từ Zalo, Messenger: toàn số và mã) hiện thành "Ảnh đính kèm.jpg"; tên gốc để ở tooltip */
export const niceFileName = (name: string) => {
  const dot = name.lastIndexOf('.')
  const base = dot > 0 ? name.slice(0, dot) : name
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
  const rest = base.replace(/[0-9a-f]{6,}/gi, '').replace(/[\d_\-\s.()]+/g, ' ')
  if (base.length < 20 || /[a-zà-ỹđ]{3,}/i.test(rest)) return name
  const kind = /^(jpe?g|jfif|png|gif|webp|bmp|heic|heif|avif|tiff?)$/.test(ext) ? 'Ảnh đính kèm' : /^(mp3|m4a|wav|ogg|oga|opus|aac|flac|amr|webm|wma)$/.test(ext) ? 'Ghi âm đính kèm' : ext === 'pdf' ? 'Tài liệu PDF' : 'Tệp đính kèm'
  return ext ? `${kind}.${ext}` : kind
}
/** Bỏ ký hiệu Markdown (**đậm**, # tiêu đề, `mã`, [chữ](liên kết)) để hiện đoạn trích dạng chữ thường */
export const plainText = (md: string | null | undefined) => (md || '')
  .replace(/<!--[\s\S]*?-->/g, ' ') // mốc trang <!-- page:1 --> chỉ để máy dùng
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/(\*\*|__|\*|`)/g, '')
  .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
  .replace(/(\|\s*:?-{2,}:?\s*)+\|?/g, ' ') // dòng kẻ của bảng
  .replace(/\s*\|\s*/g, ' · ') // ô của bảng
  .replace(/(\s·\s)+/g, ' · ')
  .replace(/\s+/g, ' ')
  .replace(/^(·\s*)+|(\s*·)+$/g, '')
  .trim()
/** Tên loại của một mục: bộ số liệu nghiệp vụ gọi là "Nghiệp vụ", không gọi là "Tài liệu" */
export const typeName = (type: string, kind?: string | null) => (kind === 'business' ? 'Nghiệp vụ' : TYPE_LABEL[type] || type)
export const noticeType = (t: string) => NOTICE_TYPE[t] || 'Thông báo'

// Thông báo cũ do máy chủ ghi bằng tiếng Anh: dịch khi hiển thị (thông báo mới đã là tiếng Việt)
const NOTICE_EN: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^Item #(\d+) "(.*)" is waiting for review \((R\d)\)$/s, (m) => `Bài #${m[1]} “${m[2]}” đang chờ duyệt (mức rủi ro ${m[3]})`],
  [/^Your item #(\d+) "(.*)" was approved$/s, (m) => `Bài #${m[1]} “${m[2]}” của bạn đã được duyệt`],
  [/^Item #(\d+) "(.*)" was returned: (.*)$/s, (m) => `Bài #${m[1]} “${m[2]}” bị trả lại: ${m[3]}`],
  [/^Item #(\d+) "(.*)" is due for review on (.*)$/s, (m) => `Bài #${m[1]} “${m[2]}” đến hạn kiểm tra lại ngày ${m[3]}`],
  [/^Item #(\d+) "(.*)" is overdue for review$/s, (m) => `Bài #${m[1]} “${m[2]}” đã quá hạn kiểm tra lại`],
  [/^(\d+) item\(s\) have been overdue for review for more than 30 days$/, (m) => `${m[1]} bài đã quá hạn kiểm tra lại hơn 30 ngày`],
  [/^(?:The file "(.*)"|The content) of item #(\d+) "(.*)" may contradict (\d+) existing item\(s\): (.*?)\. Open the item to review\.$/s,
    (m) => `${m[1] ? `Tệp “${m[1]}”` : 'Nội dung'} của bài #${m[2]} “${m[3]}” có thể mâu thuẫn với ${m[4]} bài đang có: ${m[5]}. Mở bài để kiểm tra.`],
  [/^The text of "(.*)" in item #(\d+) was (verified|rejected \(it will not be used by AI\))(?:: (.*))?$/s,
    (m) => `Chữ đọc từ tệp “${m[1]}” của bài #${m[2]} ${m[3] === 'verified' ? 'đã được xác nhận đúng' : 'bị từ chối (AI sẽ không dùng)'}${m[4] ? `: ${m[4]}` : ''}`],
  [/^Item #(\d+) "(.*)" was (marked as an OFFICIAL source|removed from the official sources)(?:: (.*))?$/s,
    (m) => `Bài #${m[1]} “${m[2]}” ${m[3].startsWith('marked') ? 'được xác nhận là bản chính thức' : 'không còn là bản chính thức'}${m[4] ? `: ${m[4]}` : ''}`],
]
/** Liên kết đính kèm cuối thông báo dạng ⟦/đường-dẫn⟧: bỏ khỏi chữ hiển thị, dùng để mở đúng trang */
export const noticeLink = (content: string) => /⟦(\/[^⟧]*)⟧\s*$/.exec(content)?.[1] ?? null
export const noticeText = (content: string, plain = false) => {
  let t = content.replace(/\s*⟦[^⟧]*⟧\s*$/, '').replace(/^(?:U|User\s*)#?\d+(?=\s+hỏi bạn)/, 'Một đồng nghiệp') // mã người gửi thô ("U4 hỏi bạn")
  for (const [re, f] of NOTICE_EN) { const m = re.exec(content); if (m) { t = f(m); break } }
  // Người đọc không cần mã bài (#12) và mức rủi ro (R2)
  // Chữ khó trong lý do trả bài ("Mức rủi ro", "Cấp kiến thức") đổi sang lời thường, kể cả thông báo cũ.
  // Chỉ áp cho thông báo trả bài: thông báo xin cấp / được cấp kiến thức phải giữ nguyên chữ "cấp kiến thức".
  if (/trả lại|bị trả|từ chối|lý do/i.test(t) && !/xin cấp kiến thức|được cấp kiến thức|cấp kiến thức \d/i.test(t)) t = plainReason(t)
  // Mã mục (#12) và mức rủi ro (R2) chỉ dùng nội bộ để mở đúng bài: mọi người đều thấy chữ thường
  void plain
  return t.replace(/\s*\((?:mức )?(?:rủi ro|quan trọng) R\d\)/gi, '').replace(/\s*[:：]\s*#\d+(?:\s*,\s*#\d+)*/g, '').replace(/\s*#\d+/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([,.:;])/g, '$1').trim()
}
export const ACTION_LABEL = (a: string) => a
export const TRUST_LABEL: Record<string, string> = { approved: 'Đã duyệt', pending: 'Chờ duyệt', draft: 'Bản nháp', overdue: 'Quá hạn', archived: 'Lưu trữ' }
export const FILE_ICON: Record<string, string> = {
  pdf: '📕', docx: '📘', doc: '📘', odt: '📘', rtf: '📘', xlsx: '📗', xls: '📗', ods: '📗', csv: '📊', tsv: '📊', pptx: '📙', ppt: '📙', odp: '📙',
  png: '🖼️', jpg: '🖼️', jpeg: '🖼️', jfif: '🖼️', jpe: '🖼️', pjpeg: '🖼️', pjp: '🖼️', gif: '🖼️', webp: '🖼️', bmp: '🖼️', avif: '🖼️', tif: '🖼️', tiff: '🖼️', heic: '🖼️', heif: '🖼️', mp3: '🎧', m4a: '🎧', aac: '🎧', wav: '🎧', ogg: '🎧', oga: '🎧', opus: '🎧', webm: '🎧', flac: '🎧', amr: '🎧', wma: '🎧', '3gp': '🎧', txt: '📄', log: '📄', md: '📝', json: '🧾', xml: '🧾', yaml: '🧾', yml: '🧾', zip: '🗜️',
}

export const KNOWLEDGE_LABEL: Record<string, string> = { documents: 'Trong tài liệu', hybrid: 'Kết hợp', general: 'Kiến thức chung' }
export const KNOWLEDGE_HINT: Record<string, string> = {
  documents: 'Chỉ dựa vào tài liệu của nhóm; Agent phải tra cứu trước khi trả lời, luôn có nguồn',
  hybrid: 'Tài liệu trước; phần thiếu bổ sung bằng kiến thức chung, tách riêng và gắn nhãn',
  general: 'Kiến thức chung của AI, không dựa vào tài liệu nội bộ',
}
export const SKILL_CATEGORY: Record<string, string> = { role: 'Vai trò', style: 'Văn phong', reasoning: 'Cách suy luận', format: 'Định dạng', quality: 'Kiểm soát chất lượng', task: 'Tác vụ' }
export const TOOL_LABEL: Record<string, string> = { search_knowledge: 'Tra cứu kho tri thức', get_document: 'Đọc tài liệu', look_at_attachment: 'Xem ảnh / PDF', data_tools: 'Tra nhanh trong tài liệu' }
/** Tên dễ hiểu của các công cụ tra nhanh (data_tools), dùng khi hiện "Trợ lý đã làm gì" */
export const DATA_TOOL_LABEL: Record<string, string> = { document_outline: 'xem mục lục', extract_steps: 'lấy các bước', extract_checklist: 'lấy checklist', extract_tables: 'lấy bảng', find_numbers: 'tìm số liệu', doc_references: 'tìm mã tham chiếu', related_by_text: 'tìm tài liệu gần nghĩa', keyword_in_context: 'tìm cụm từ', compare_texts: 'so sánh bản', doc_stats: 'thống kê', list_documents: 'liệt kê tài liệu', date_calc: 'tính ngày', section_read: 'đọc một mục', glossary: 'tra thuật ngữ', role_lookup: 'tìm người phụ trách', module_lookup: 'tra module' }

// ---------- Hạng tin cậy của nguồn ----------
export const TIER_LABEL: Record<string, string> = { official: 'Nguồn chính thống', reviewed: 'Đã kiểm duyệt', unreviewed: 'Chưa kiểm duyệt', stale: 'Quá hạn' }
export const TIER_PLAIN: Record<string, string> = { official: 'Chính thống', reviewed: 'Đã kiểm duyệt', unreviewed: 'Chưa được kiểm duyệt', stale: 'Có thể đã cũ' }
export const TIER_TONE: Record<string, 'ok' | 'soft' | 'warn' | 'bad'> = { official: 'ok', reviewed: 'soft', unreviewed: 'warn', stale: 'bad' }
export const POLICY_LABEL: Record<string, string> = { all: 'Mọi nguồn', reviewed: 'Đã kiểm duyệt trở lên', official: 'Chỉ nguồn chính thống' }
export const INGEST_LABEL: Record<string, string> = { pending: 'Chờ đọc', processing: 'Đang đọc', done: 'Đã đọc', failed: 'Đọc lỗi', skipped: 'Bỏ qua' }
export const INGEST_TONE: Record<string, 'ok' | 'warn' | 'bad' | 'gray' | 'soft'> = { pending: 'warn', processing: 'soft', done: 'ok', failed: 'bad', skipped: 'gray' }
export const TEXT_REVIEW_LABEL: Record<string, string> = { not_needed: 'Hệ thống tự đọc', unreviewed: 'Chữ AI chưa kiểm chứng', verified: 'Đã kiểm chứng', rejected: 'Bị từ chối' }
export const TEXT_REVIEW_TONE: Record<string, 'ok' | 'warn' | 'bad' | 'gray'> = { not_needed: 'gray', unreviewed: 'warn', verified: 'ok', rejected: 'bad' }
export const INGEST_METHOD: Record<string, string> = { parsed: 'Hệ thống tự đọc', ai_ocr: 'AI đọc (OCR)', ai_ocr_proofread: 'AI đọc (OCR) và soát lại lần hai', text: 'Đọc văn bản', manual: 'Người sửa tay' }
export const TIER_FLAG: Record<string, string> = { ai_text_unverified: 'Chữ AI đọc chưa ai kiểm chứng', stale: 'Quá hạn kiểm tra lại', not_official: 'Chưa là nguồn chính thống' }

/** Tên gọi trong lời chào: tên cuối của họ tên; tên đăng nhập thô (kho-admin, an.nguyen2…) thì bỏ, chỉ chào không kèm tên. */
export const greetName = (name: string | undefined | null): string => {
  const n = (name || '').trim()
  if (!n || (!/\s/.test(n) && /[-_.@0-9]/.test(n))) return ''
  return n.split(/\s+/).slice(-1)[0]
}

/** Xem trước chữ trích từ tệp: <br> thành xuống dòng, bỏ thẻ HTML thô (không render HTML), dòng bảng thành "ô · ô". */
export const cleanPreview = (md: string): string => md
  .split(/\r?\n/)
  .filter((l) => !/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l))
  .map((l) => (/^\s*\|.*\|\s*$/.test(l) ? l.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|')).filter(Boolean).join(' · ') : l))
  .join('\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]{1,200}>/g, '').replace(/\n{3,}/g, '\n\n').trim()
