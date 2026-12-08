// Bảng nhãn tiếng Việt cho Nhật ký thao tác: tên hành động, loại đối tượng, tên khóa trong chi tiết.
// Mã hành động lấy từ backend (middlewares/audit + routes). Hành động lạ vẫn đọc được nhờ ghép động từ + đối tượng.

export const AUDIT_ACTION: Record<string, string> = {
  'access_review.open': 'Mở đợt rà soát quyền', 'access_review.close': 'Đóng đợt rà soát quyền', 'access_review.keep': 'Rà soát quyền: giữ nguyên', 'access_review.downgrade': 'Rà soát quyền: hạ cấp kiến thức', 'access_review.lock': 'Rà soát quyền: khóa tài khoản', 'access_review.revoke': 'Rà soát quyền: thu hồi khóa tích hợp',
  'stale_doc.keep': 'Giữ tài liệu không ai xem', 'stale_doc.archive': 'Lưu trữ tài liệu không ai xem', 'stale_doc.auto_archive': 'Tự lưu trữ tài liệu không ai xem', 'stale_doc.restore': 'Khôi phục tài liệu đã lưu trữ', 'stale_doc.scan': 'Quét tài liệu không ai xem',
  'agent.chat': 'Trò chuyện với trợ lý', 'agent.clone': 'Nhân bản trợ lý', 'agent.create': 'Tạo trợ lý', 'agent.delete': 'Xóa trợ lý', 'agent.update': 'Sửa trợ lý',
  'agent.system_status': 'Xem tình trạng hệ thống (trợ lý)', 'agent.read_exec_metrics': 'Trợ lý đọc số liệu điều hành', 'agent.propose_action': 'Trợ lý đề xuất việc',
  'agent_conversation.delete': 'Xóa cuộc trò chuyện', 'agent_conversation.summarize': 'Tóm tắt cuộc trò chuyện',
  'agent_memory.clear': 'Xóa toàn bộ trí nhớ trợ lý', 'agent_memory.delete': 'Xóa một mục trí nhớ', 'agent_memory.update': 'Sửa trí nhớ trợ lý',
  'agent_skill.create': 'Thêm kỹ năng cho trợ lý', 'agent_skill.disable': 'Tắt kỹ năng của trợ lý', 'agent_skill.update': 'Sửa kỹ năng của trợ lý',
  'agent_notebook.settings': 'Đổi cài đặt sổ tay trợ lý', 'agent_notebook.clear_page': 'Xóa một trang sổ tay', 'agent_notebook.edit': 'Sửa sổ tay trợ lý', 'agent_notebook.clear': 'Xóa sổ tay trợ lý',
  'agent_clarify.answer': 'Trả lời câu hỏi lại của trợ lý',
  'agents_center.tool.run': 'Chạy công cụ ở Trung tâm Agent', 'agents_center.client.create': 'Cấp quyền cho Agent ngoài', 'agents_center.client.revoke': 'Thu hồi Agent ngoài', 'agents_center.run': 'Chạy Agent',
  'ai.analyze': 'Phân tích tệp bằng AI', 'ai.ask': 'Hỏi đáp AI', 'ai.ask_file': 'Hỏi AI về một tệp', 'ai.compare': 'So sánh tài liệu', 'ai.draft_item': 'AI soạn bản nháp', 'ai.duplicates': 'Tìm tài liệu trùng',
  'ai.file_chat': 'Trò chuyện về tệp', 'ai.fill_extract': 'AI đọc mẫu để điền', 'ai.fill_profile_scan': 'AI quét hồ sơ điền sẵn', 'ai.prompt_tests': 'Chạy thử mẫu câu hỏi', 'ai.suggest': 'AI gợi ý', 'ai.transcribe': 'Chuyển âm thanh', 'ai.web_ask': 'Hỏi AI có tra Internet',
  'ai_action.approve': 'Đồng ý việc AI đề xuất', 'ai_action.reject': 'Bỏ qua việc AI đề xuất', 'ai_action.create': 'Tạo việc AI đề xuất',
  'attachment.ai_extract': 'AI đọc nội dung tệp đính kèm', 'attachment.delete': 'Xóa tệp đính kèm', 'attachment.ingest': 'Đọc và ghi nhớ tệp', 'attachment.markdown_edit': 'Sửa nội dung tệp', 'attachment.review_text': 'Duyệt chữ trích từ tệp', 'attachment.upload': 'Tải tệp đính kèm',
  'automation.create': 'Tạo quy tắc tự động', 'automation.update': 'Sửa quy tắc tự động', 'automation.delete': 'Xóa quy tắc tự động', 'automation.run': 'Chạy quy tắc tự động',
  'benchmark.create': 'Chạy đánh giá chất lượng AI',
  'capture.answer': 'Trả lời phỏng vấn rút tri thức', 'capture.create': 'Mở phiên rút tri thức', 'capture.draft': 'Soạn bản nháp từ phiên rút tri thức',
  'cost.create': 'Ghi chi phí', 'cost.update': 'Sửa chi phí',
  'directive.create': 'Giao chỉ đạo', 'directive.done': 'Hoàn thành chỉ đạo', 'directive.update': 'Sửa chỉ đạo',
  'drive.copy': 'Sao chép trong kho tri thức', 'drive.file_confirm': 'Xác nhận tệp tải lên', 'drive.file_update': 'Sửa thông tin tệp', 'drive.folder_create': 'Tạo thư mục', 'drive.folder_delete': 'Xóa thư mục',
  'drive.folder_ensure': 'Tự tạo thư mục', 'drive.folder_update': 'Sửa thư mục', 'drive.manifest': 'Xuất danh mục tệp', 'drive.move': 'Chuyển tệp / thư mục', 'drive.restore': 'Khôi phục từ thùng rác', 'drive.trash': 'Chuyển vào thùng rác', 'drive.upload': 'Tải tệp lên kho tri thức',
  'drive.trash_list': 'Xem thùng rác', 'drive.properties': 'Xem thuộc tính tệp', 'drive.search': 'Tìm trong kho tri thức',
  'executive.proposal_accept': 'Chấp nhận đề xuất điều hành', 'executive.proposal_dismiss': 'Bỏ qua đề xuất điều hành', 'executive.advisor_run': 'Chạy cố vấn điều hành', 'executive.assumptions': 'Đổi giả định giá trị đầu tư',
  'export.full': 'Xuất toàn bộ dữ liệu mục',
  'field.draft': 'Soạn nội dung theo ô nhập',
  'fill_profile.delete': 'Xóa hồ sơ điền sẵn', 'fill_profile.update': 'Sửa hồ sơ điền sẵn', 'fill_run.create': 'Hoàn thành tài liệu', 'fill_template.create': 'Thêm mẫu giấy tờ', 'fill_template.delete': 'Xóa mẫu giấy tờ', 'fill_template.update': 'Sửa mẫu giấy tờ',
  'incident.create': 'Báo sự cố', 'incident.update': 'Cập nhật sự cố',
  'iot.create': 'Thêm cảm biến', 'iot.delete': 'Xóa cảm biến', 'iot.rotate_key': 'Đổi khóa cảm biến', 'iot.update': 'Sửa cảm biến',
  'item.view': 'Xem tài liệu', 'attachment.download': 'Tải tệp về', 'backup.run': 'Sao lưu dữ liệu ngay',
  'item.ack': 'Ký đọc (cũ)', 'item.approve': 'Duyệt tài liệu', 'item.archive': 'Lưu trữ tài liệu', 'item.auto_tag': 'Tự gắn thẻ', 'item.create': 'Tạo tài liệu', 'item.export': 'Xuất tài liệu', 'item.official': 'Đặt làm bản chính thức',
  'item.reject': 'Trả lại tài liệu', 'item.renew': 'Gia hạn hiệu lực', 'item.restore': 'Khôi phục tài liệu', 'item.submit': 'Gửi duyệt', 'item.tags': 'Đổi thẻ tài liệu', 'item.update': 'Sửa tài liệu', 'item.version_restore': 'Khôi phục phiên bản cũ',
  'job.freshness': 'Quét tài liệu hết hạn (tự động)', 'job.purge_conversations': 'Dọn cuộc trò chuyện cũ (tự động)', 'job.reindex_knowledge': 'Lập lại chỉ mục tri thức (tự động)', 'job.verify_files': 'Kiểm tra tệp (tự động)',
  'knowledge.gap_drafts.run': 'Soạn bản nháp cho chỗ thiếu tài liệu', 'knowledge.search': 'Thử tìm đoạn nội dung',
  'knowledge_access.reject': 'Từ chối yêu cầu xem tài liệu', 'knowledge_access.request': 'Xin quyền xem tài liệu', 'knowledge_access.approve': 'Cho phép xem tài liệu',
  'knowledge_collection.consolidate': 'Gộp kho trùng', 'knowledge_module.links_rebuild': 'Dựng lại liên kết giữa các module',
  'knowledge_question.answer': 'Trả lời câu hỏi cho người biết', 'knowledge_question.close': 'Đóng câu hỏi', 'knowledge_question.create': 'Gửi câu hỏi cho người biết', 'knowledge_question.reassign': 'Chuyển câu hỏi cho người khác',
  'me.ai_prefs': 'Đổi tùy chọn AI cá nhân', 'me.flow_notice_seen': 'Đã xem thông báo luồng việc',
  'onboarding.assign': 'Giao lộ trình', 'onboarding.path_create': 'Tạo lộ trình người mới', 'onboarding.quiz_answer': 'Trả lời câu hỏi kiểm tra', 'onboarding.quiz_set': 'Đặt câu hỏi kiểm tra', 'onboarding.understood': 'Xác nhận đã hiểu',
  'prompt_test.create': 'Thêm ca thử câu lệnh', 'prompt_test.delete': 'Xóa ca thử câu lệnh', 'test_run.create': 'Chạy bộ thử',
  'research.start': 'Bắt đầu nghiên cứu',
  'runbook.import_commit': 'Nhập hướng dẫn xử lý', 'runbook.import_parse': 'Đọc tệp hướng dẫn xử lý',
  'setting.update': 'Đổi cài đặt hệ thống',
  'space.create': 'Tạo lĩnh vực', 'space.update': 'Sửa lĩnh vực',
  'synonym.create': 'Thêm từ đồng nghĩa', 'synonym.delete': 'Xóa từ đồng nghĩa',
  'tag.create': 'Tạo thẻ', 'tag.delete': 'Xóa thẻ', 'tag.merge': 'Gộp thẻ', 'tag.update': 'Sửa thẻ',
  'template.create': 'Tạo mẫu nội dung', 'template.delete': 'Xóa mẫu nội dung', 'template.update': 'Sửa mẫu nội dung',
  'time_log.create': 'Ghi giờ công', 'time_log.delete': 'Xóa giờ công',
  'trusted_source.create': 'Thêm nguồn tin cậy', 'trusted_source.delete': 'Xóa nguồn tin cậy', 'trusted_source.restore_defaults': 'Khôi phục nguồn tin cậy mặc định', 'trusted_source.update': 'Sửa nguồn tin cậy',
  'user.audience': 'Đổi khối làm việc', 'user.create': 'Tạo người dùng', 'user.register': 'Đăng ký tài khoản', 'user.update': 'Sửa người dùng', 'user.reset_password': 'Đặt lại mật khẩu', 'user.knowledge_clearance': 'Đổi cấp kiến thức',
  'agent_team.task.run': 'Phòng Agent chạy một việc', 'incident.decline': 'Từ chối sự cố', 'admin_ops.archive_test_data': 'Lưu trữ dữ liệu thử', 'admin_ops.reingest': 'Đọc lại tệp lỗi', 'executive.ask_admin': 'Giám đốc nhờ Admin xử lý', 'executive.assistant': 'Hỏi trợ lý điều hành',
  'item.withdraw': 'Rút lại tài liệu', 'item.approve_batch': 'Duyệt hàng loạt tài liệu', 'item.business_refresh': 'Làm mới số liệu tài liệu', 'item.ack_remind': 'Nhắc đọc tài liệu',
  'ai_providers.routes': 'Đổi thứ tự dùng AI', 'ai_providers.reembed': 'Lập lại chỉ mục bằng AI', 'ai_providers.test': 'Thử kết nối AI', 'ai_providers.key': 'Đổi khóa AI',
  'doc.export': 'Xuất tài liệu ra tệp', 'drive.file_confirm_batch': 'Xác nhận hàng loạt tệp tải lên', 'ai.answer_feedback': 'Đánh giá câu trả lời AI', 'attachment.hide': 'Ẩn tệp đính kèm',
  'web_answer.delete': 'Xóa câu trả lời từ Internet', 'web_answer.update': 'Sửa câu trả lời từ Internet',
}

const VERB: Record<string, string> = { create: 'Tạo', update: 'Sửa', delete: 'Xóa', remove: 'Xóa', run: 'Chạy', start: 'Bắt đầu', approve: 'Duyệt', reject: 'Từ chối', request: 'Yêu cầu', answer: 'Trả lời', restore: 'Khôi phục', upload: 'Tải lên', export: 'Xuất', import: 'Nhập', clear: 'Xóa sạch', edit: 'Sửa', close: 'Đóng', assign: 'Giao', search: 'Tìm', view: 'Xem', revoke: 'Thu hồi' }

/** Tên loại đối tượng bằng tiếng Việt. */
export const AUDIT_TABLE: Record<string, string> = {
  ITEM: 'Tài liệu', ITEM_VERSION: 'Phiên bản tài liệu', ATTACHMENT: 'Tệp đính kèm', FOLDER: 'Thư mục', SPACE: 'Lĩnh vực', TAG: 'Thẻ', SYNONYM: 'Từ đồng nghĩa', TEMPLATE: 'Mẫu nội dung',
  AGENT_TASK: 'Việc của Phòng Agent', NOTIFICATION: 'Thông báo', USER: 'Người dùng', SETTING: 'Cài đặt', SYSTEM: 'Hệ thống', INCIDENT: 'Sự cố', DIRECTIVE: 'Chỉ đạo', IOT_DEVICE: 'Cảm biến',
  AI_AGENT: 'Trợ lý', AI_CONVERSATION: 'Cuộc trò chuyện', AI_MEMORY: 'Trí nhớ trợ lý', AI_SKILL: 'Kỹ năng trợ lý', AI_NOTEBOOK: 'Sổ tay trợ lý', AI_CLARIFY: 'Câu hỏi lại của trợ lý', AI_ACTION: 'Việc AI đề xuất', AI_CALL_LOG: 'Lượt gọi AI',
  AUTOMATION_RULE: 'Quy tắc tự động', AGENT_CLIENT: 'Agent ngoài', EXEC_PROPOSAL: 'Đề xuất điều hành', KNOWLEDGE_MODULE: 'Module kiến thức', KNOWLEDGE_COLLECTION: 'Kho tri thức', KNOWLEDGE_QUESTION: 'Câu hỏi cho người biết', KNOWLEDGE_ACCESS_REQUEST: 'Yêu cầu xem tài liệu',
  ONBOARDING_STEP: 'Bước lộ trình', ONBOARDING_PATH: 'Lộ trình người mới', CAPTURE_SESSION: 'Phiên rút tri thức', RESEARCH_REPORT: 'Báo cáo nghiên cứu', WEB_ANSWER: 'Câu trả lời từ Internet', TRUSTED_SOURCE: 'Nguồn tin cậy',
  FILL_PROFILE: 'Hồ sơ điền sẵn', FILL_TEMPLATE: 'Mẫu giấy tờ', PROMPT_TEST: 'Ca thử câu lệnh', TEST_RUN: 'Lượt chạy thử', BENCHMARK_RUN: 'Lượt đánh giá', COST_ENTRY: 'Chi phí', TIME_LOG: 'Giờ công',
}

const human = (s: string) => { const t = s.replace(/[._]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : s }

/** Nhãn hành động: có trong bảng thì dùng, không thì ghép "động từ + đối tượng", cuối cùng mới hiện chữ thường dễ đọc. */
export function actionLabel(code: string, table?: string | null): string {
  if (AUDIT_ACTION[code]) return AUDIT_ACTION[code]
  const verb = VERB[code.split('.').pop()?.split('_').pop() ?? '']
  const noun = table ? AUDIT_TABLE[table] : undefined
  if (verb && noun) return `${verb} ${noun.toLowerCase()}`
  return human(code)
}
export const tableLabel = (t?: string | null) => (t ? AUDIT_TABLE[t] ?? human(t.toLowerCase()) : '')

const KEY: Record<string, string> = {
  ip: 'Địa chỉ IP', name: 'Tên', title: 'Tiêu đề', status: 'Trạng thái', fields: 'Mục đã sửa', reason: 'Lý do', type: 'Loại', mode: 'Chế độ', visibility: 'Phạm vi', skills: 'Kỹ năng',
  risk: 'Mức rủi ro', severity: 'Mức độ', error_group: 'Nhóm lỗi', filename: 'Tên tệp', size: 'Dung lượng (byte)', item_id: 'Mã tài liệu', space_id: 'Lĩnh vực (mã)', folder_id: 'Thư mục (mã)', parent_id: 'Thư mục cha (mã)',
  files: 'Tệp', items: 'Mục', restored: 'Số mục khôi phục', trashed: 'Số mục chuyển vào thùng rác', rejected: 'Số mục bị từ chối', approvals: 'Số lượt duyệt', needed: 'Số lượt cần', published: 'Đã xuất bản',
  newVersion: 'Phiên bản mới', restoredFrom: 'Khôi phục từ phiên bản', minor: 'Sửa nhỏ', trigger: 'Điều kiện chạy', action: 'Việc làm', manual: 'Chạy tay', budget_usd: 'Ngân sách (USD)', tool: 'Công cụ', page: 'Trang',
  modules: 'Số module', links: 'Số liên kết', isolated: 'Module lẻ loi', applied: 'Đã áp dụng', merges: 'Số lần gộp', body: 'Nội dung gửi', followup: 'Việc tiếp theo', kind: 'Loại', space_chosen_by: 'Cách chọn lĩnh vực',
  is_active: 'Đang bật', use_memory: 'Dùng trí nhớ', enabled: 'Đang bật', email: 'Email', role: 'Vai trò', audience: 'Khối làm việc', level: 'Cấp',
}
export const detailKey = (k: string) => KEY[k] ?? human(k)

const VAL: Record<string, string> = {
  pending: 'Chờ duyệt', active: 'Hoạt động', locked: 'Bị khóa', dismissed: 'Đã bỏ qua', resolved: 'Đã xử lý', open: 'Đang mở', closed: 'Đã đóng', accepted: 'Đã chấp nhận',
  high: 'Cao', medium: 'Trung bình', low: 'Thấp', none: 'Không', company: 'Cả công ty', private: 'Riêng tư', documents: 'Theo tài liệu', schedule: 'Theo lịch', notify: 'Gửi thông báo', fallback: 'Tự chọn mặc định', document: 'Tài liệu',
}
const FIELD: Record<string, string> = { is_active: 'Bật/tắt', use_memory: 'Dùng trí nhớ', name: 'Tên', enabled: 'Bật/tắt', resolved_at: 'Giờ xử lý', status: 'Trạng thái' }

/** Giá trị trong chi tiết thành chữ dễ đọc (mảng nối bằng dấu chấm phẩy, đối tượng lồng nhau thành "khóa: giá trị"). */
export function detailValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Có' : 'Không'
  if (typeof v === 'number') return String(v)
  if (typeof v === 'string') return VAL[v] ?? v
  if (Array.isArray(v)) return v.length ? v.map((x) => detailValue(x)).join('; ') : '—'
  if (typeof v === 'object') { const e = Object.entries(v as Record<string, unknown>); return e.length ? e.map(([k, y]) => `${detailKey(k)}: ${detailValue(y)}`).join(', ') : '—' }
  return String(v)
}

/** Chi tiết dạng danh sách khóa-giá trị; mã yêu cầu và IP đưa vào nhóm kỹ thuật. */
export function parseDetails(raw: string | null | undefined): { rows: [string, string][]; tech: [string, string][] } {
  if (!raw) return { rows: [], tech: [] }
  let o: unknown
  try { o = JSON.parse(raw) } catch { return { rows: [['Nội dung', raw]], tech: [] } }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { rows: [['Nội dung', detailValue(o)]], tech: [] }
  const rows: [string, string][] = []; const tech: [string, string][] = []
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    if (k === 'body' && v && typeof v === 'object' && !Object.keys(v as object).length) continue
    if (k === 'requestId') tech.push(['Mã yêu cầu', String(v)])
    else if (k === 'ip') tech.push([detailKey(k), String(v)])
    else rows.push([detailKey(k), k === 'fields' && Array.isArray(v) ? v.map((x) => FIELD[String(x)] ?? KEY[String(x)] ?? String(x)).join(', ') : detailValue(v)])
  }
  return { rows, tech }
}

/** Tên của đối tượng nếu chi tiết có sẵn (title / name / tên tệp đầu tiên). */
export function detailName(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw) as Record<string, unknown>
    const f = Array.isArray(o.files) ? (o.files[0] as Record<string, unknown> | undefined)?.filename : undefined
    const n = o.title ?? o.name ?? o.filename ?? f
    return typeof n === 'string' && n.trim() ? n.trim() : null
  } catch { return null }
}
