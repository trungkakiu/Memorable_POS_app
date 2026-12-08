// Tên tiếng Việt của tính năng AI (cột feature của nhật ký gọi AI, GET /ai/usage, GET /admin-ops/ai-cost) và của loại lỗi.
// Thêm tính năng AI mới ở máy chủ: thêm một dòng ở đây (và ở src/services/system/aiNames.js của máy chủ, dùng cho thông báo).
export const AI_FEATURE_LABEL: Record<string, string> = {
  agent: 'Trợ lý Agent', agent_actions: 'Việc AI đề xuất', agent_automation: 'Quy tắc tự động', agent_notebook: 'Sổ tay của trợ lý',
  ask: 'Hỏi đáp tài liệu', ask_file: 'Hỏi bằng tệp', ask_file_read: 'Đọc tệp để hỏi', ask_general: 'Hỏi đáp chung', ask_hybrid: 'Hỏi đáp kết hợp', ask_rewrite: 'Viết lại câu hỏi',
  auto_tag: 'Tự gắn thẻ', capture_draft: 'Soạn bản nháp từ phỏng vấn', capture_questions: 'Câu hỏi rút kinh nghiệm',
  chat_memory: 'Ghi nhớ hội thoại', compare: 'So sánh tài liệu', compose: 'Hỗ trợ soạn bài', conflict_scan: 'Dò tài liệu mâu thuẫn',
  deep_research: 'Nghiên cứu sâu', drive_space: 'Xếp tệp vào lĩnh vực', duplicates: 'Tìm tài liệu trùng',
  embed: 'Lập chỉ mục tài liệu', embed_query: 'Hiểu câu hỏi khi tìm', exec_advisor: 'Cố vấn điều hành', exec_advisor_ask: 'Hỏi cố vấn điều hành', exec_morning: 'Bản tin sáng',
  field_experience: 'Kinh nghiệm tại xưởng', file_chat: 'Trò chuyện với tệp', fill_extract: 'Điền mẫu: rút dữ liệu', fill_profile_scan: 'Điền mẫu: đọc hồ sơ', fill_template: 'Điền mẫu',
  gap_drafts: 'Soạn nháp chỗ trống tri thức', incident_explain: 'Giải thích sự cố', ingest_enrich: 'Tóm tắt tệp mới nhập', ingest_ocr: 'Đọc chữ trong ảnh/PDF quét',
  'knowledge.search': 'Tìm kiếm tri thức', knowledge_memory: 'Ghi nhớ tri thức', knowledge_modules: 'Chia module tri thức', knowledge_verify: 'Kiểm tra module tri thức',
  onboarding_quiz: 'Câu đố nhân viên mới', prompt_judge: 'Chấm câu lệnh mẫu', prompt_test: 'Thử câu lệnh mẫu', rag_expand: 'Mở rộng câu hỏi khi tìm', rag_rerank: 'Xếp hạng lại nguồn',
  runbook_import: 'Nhập quy trình xử lý sự cố', smart_import: 'Nhập thông minh', suggest: 'Gợi ý khi soạn bài', transcribe: 'Chuyển âm thanh', transcribe_merge: 'Ghép bản chép lời',
  vision: 'Đọc ảnh', vision_extract: 'Rút chữ từ ảnh', web_learn: 'Học từ Internet', web_search: 'Tìm trên Internet', ai_provider_test: 'Kiểm tra khóa AI',
}

/** Tên dễ hiểu của một tính năng AI; tính năng chưa có trong danh sách hiện chung chung, không lộ mã. */
export const aiFeatureLabel = (feature: string) => AI_FEATURE_LABEL[feature] || 'Tính năng AI khác'

/** Loại lỗi của một lượt gọi AI (cột status). */
export const AI_STATUS_LABEL: Record<string, string> = {
  ok: 'Thành công', error: 'AI trả lỗi', refused: 'AI từ chối trả lời', truncated: 'Câu trả lời bị cắt ngắn', invalid_output: 'AI trả kết quả sai định dạng',
}
export const aiStatusLabel = (status: string) => AI_STATUS_LABEL[status] || 'Lỗi khác'

/** Gợi ý ngắn, theo luật cố định (không dùng AI), cho khoản chi AI lớn nhất. */
const BIG_HINT: Record<string, (pct: number, name: string) => string> = {
  ingest_ocr: (p) => `Đọc chữ ảnh chiếm ${p}% chi phí: cân nhắc chỉ đọc những trang thiếu chữ, hoặc tắt cho tệp ít dùng.`,
  vision_extract: (p) => `Rút chữ từ ảnh chiếm ${p}% chi phí: cân nhắc chỉ đọc trang thiếu chữ.`,
  auto_tag: (p) => `Tự gắn thẻ chiếm ${p}% chi phí: cân nhắc chỉ gắn thẻ cho tài liệu đã duyệt hoặc tắt khi nhập hàng loạt.`,
  rag_rerank: (p) => `Xếp hạng lại nguồn chiếm ${p}% chi phí: cân nhắc chỉ xếp lại khi câu hỏi mơ hồ.`,
  rag_expand: (p) => `Mở rộng câu hỏi chiếm ${p}% chi phí: cân nhắc tắt ở Cài đặt nếu kết quả tìm vẫn đủ tốt.`,
  chat_memory: (p) => `Ghi nhớ hội thoại chiếm ${p}% chi phí: cân nhắc giảm số ký ức giữ lại hoặc rút ngắn thời gian lưu.`,
  agent: (p) => `Trợ lý Agent chiếm ${p}% chi phí: cân nhắc giảm hạn mức lượt hỏi mỗi người mỗi ngày.`,
  ask: (p) => `Hỏi đáp tài liệu chiếm ${p}% chi phí: đây là việc người dùng cần, nên theo dõi thay vì cắt.`,
  embed: (p) => `Lập chỉ mục chiếm ${p}% chi phí: thường chỉ tăng khi nhập nhiều tài liệu một lúc.`,
  embed_query: (p) => `Hiểu câu hỏi khi tìm chiếm ${p}% chi phí: tăng theo số lượt tìm kiếm.`,
  knowledge_modules: (p) => `Chia module chiếm ${p}% chi phí: cân nhắc chạy chia module theo đợt thay vì mỗi tài liệu.`,
}
const MIN_SHARE_FOR_HINT = 25

/** Một dòng gợi ý cho khoản lớn nhất (chỉ khi chiếm từ 25% tổng); null nếu không có gì đáng nói. */
export function biggestCostHint(rows: { feature: string; share_pct: number }[]): string | null {
  const top = [...rows].sort((a, b) => b.share_pct - a.share_pct)[0]
  if (!top || top.share_pct < MIN_SHARE_FOR_HINT) return null
  const pct = Math.round(top.share_pct)
  const make = BIG_HINT[top.feature]
  return make ? make(pct, aiFeatureLabel(top.feature)) : `${aiFeatureLabel(top.feature)} chiếm ${pct}% chi phí: xem Cài đặt xem có cần giữ ở mức hiện tại không.`
}

/** Gợi ý xử lý một nhóm lỗi AI, theo tính năng và loại lỗi (luật cố định). `paused`: cầu dao AI đang đóng. */
export function aiErrorHint(feature: string, status: string, paused?: { reason?: string } | null): string {
  if (paused) return paused.reason === 'credentials' ? 'Khóa AI đang bị từ chối: vào Cài đặt, mục Trợ lý AI, kiểm tra khóa.' : 'Tài khoản AI đã hết hạn mức: nạp thêm tiền ở nhà cung cấp AI rồi bấm kiểm tra.'
  if (status === 'truncated') return 'Câu trả lời dài bị cắt ngắn: người dùng nên hỏi gọn hơn, hoặc nâng giới hạn độ dài ở Cài đặt.'
  if (status === 'refused') return 'AI từ chối vì nội dung nhạy cảm: kiểm tra câu hỏi hoặc tài liệu liên quan.'
  if (status === 'invalid_output') return 'AI trả kết quả sai định dạng: thường tự hết khi thử lại; nếu lặp nhiều, báo bộ phận kỹ thuật.'
  if (feature === 'auto_tag' || feature === 'ingest_enrich') return 'Việc nền nhập tài liệu: lỗi thường do quá thời gian hoặc hết hạn mức; hệ thống sẽ thử lại, không ảnh hưởng người dùng.'
  if (feature === 'embed' || feature === 'embed_query') return 'Lỗi khi lập chỉ mục hoặc hiểu câu hỏi: kiểm tra khóa AI, hết hạn mức hoặc quá thời gian chờ.'
  return 'Kiểm tra khóa AI và hạn mức ở Cài đặt, mục Trợ lý AI; lỗi lặp lại nhiều thì xem việc nền có chạy quá tải không.'
}
