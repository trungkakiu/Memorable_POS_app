// Danh mục mọi cài đặt máy chủ (bảng SETTING, API /admin/settings): nhóm, tên lời thường, mô tả, điều khiển, mặc định.
// Mặc định ở đây phải khớp với giá trị thứ hai của getSetting() bên máy chủ; ai_feature_* mặc định bật vì gateway đọc
// getSetting(`ai_feature_${feature}`, 'true'). Tệp này không phụ thuộc React để scripts/check-settings.cjs nạp được.
// Thêm khóa mới ở máy chủ: khai báo ở đây; chưa khai báo thì khóa vẫn hiện ở mục "Khác" (xem buildDefs).

export type CatId = 'ai' | 'tro-ly-ai' | 'tim-kiem' | 'tai-len' | 'thong-bao' | 'bao-mat' | 'bao-tri' | 'khac'
export type SettingKind = 'bool' | 'number' | 'select' | 'text' | 'list'

export interface SettingDef {
  key: string
  kind: SettingKind
  cat: CatId
  group: string
  title: string
  help: string
  /** Giá trị máy chủ dùng khi khóa chưa được đặt. Không có nghĩa là không biết mặc định (khóa chưa khai báo). */
  def?: string
  unit?: string
  min?: number
  int?: boolean
  options?: [string, string][]
  /** Cảnh báo khi giá trị hợp lệ nhưng có hậu quả lớn */
  warn?: (v: string) => string | null
  /** Không hiện giá trị */
  secret?: boolean
  /** Do trang riêng quản lý (ví dụ Trợ lý AI): không hiện thành dòng cài đặt và không vào kết quả tìm */
  managed?: boolean
  /** Khóa có trong dữ liệu hoặc máy chủ báo nhưng chưa khai báo ở tệp này */
  unknown?: boolean
  /** Giá trị là mốc thời gian ISO do hệ thống ghi: hiện giờ Việt Nam, không cho gõ tay, chỉ xóa trống được */
  time?: boolean
  /** Chữ hiện khi trống (khóa `time`) */
  emptyText?: string
}

export interface SettingRowData { key_name: string; value: string | null; description: string | null }

export const CATEGORIES: { id: CatId; label: string; desc: string; note?: string }[] = [
  { id: 'ai', label: 'AI và chi phí', desc: 'Bật tắt AI, ngân sách, hạn mức và các tính năng AI dùng trực tiếp.' },
  { id: 'tro-ly-ai', label: 'Trợ lý AI', desc: 'Nhà cung cấp AI, khóa kết nối và việc nào dùng nhà cung cấp nào.' },
  { id: 'tim-kiem', label: 'Tìm kiếm và tri thức', desc: 'Cách hệ thống tìm trong tài liệu, tìm trên Internet và gắn thẻ.' },
  { id: 'tai-len', label: 'Tải lên và lưu trữ', desc: 'Việc đọc tệp sau khi tải lên, hỏi bằng tệp, chép lời và thời gian giữ dữ liệu.', note: 'Dung lượng tệp tối đa đặt trong cấu hình máy chủ (MAX_UPLOAD_MB), không đổi được ở trang này.' },
  { id: 'thong-bao', label: 'Thông báo', desc: 'Hạn nhắc việc và các thông báo hệ thống tự gửi.' },
  { id: 'bao-mat', label: 'Bảo mật và tài khoản', desc: 'Việc gửi dữ liệu ra ngoài, quét bí mật và quản lý tài khoản.' },
  { id: 'bao-tri', label: 'Bảo trì', desc: 'Các việc chạy thủ công. Mỗi việc đều hỏi lại trước khi chạy.' },
  { id: 'khac', label: 'Khác', desc: 'Khóa có trên máy chủ nhưng chưa được xếp vào danh mục nào.' },
]

const EFFORT: [string, string][] = [['low', 'Thấp: nhanh, rẻ'], ['medium', 'Vừa'], ['high', 'Cao: kỹ hơn, chậm và tốn hơn']]
const on = (cat: CatId, group: string, key: string, title: string, help: string): SettingDef => ({ key, kind: 'bool', cat, group, title, help, def: 'true' })
const off = (cat: CatId, group: string, key: string, title: string, help: string): SettingDef => ({ key, kind: 'bool', cat, group, title, help, def: 'false' })

const G = {
  aiMain: 'Bật tắt chung', aiCost: 'Chi phí và hạn mức', aiAsk: 'Hỏi đáp', aiAgent: 'Agent cá nhân', aiMem: 'Trí nhớ của trợ lý', aiEdit: 'Hỗ trợ soạn bài', aiOther: 'Sự cố và điền mẫu',
  aiExec: 'Cố vấn điều hành', sDoc: 'Tìm trong tài liệu', sWeb: 'Tìm trên Internet', sTag: 'Thẻ thông minh',
  uRead: 'Đọc tệp sau khi tải lên', uAsk: 'Hỏi bằng tệp', uAudio: 'Chép lời ghi âm', uImport: 'Nhập tri thức', uKeep: 'Thời gian giữ dữ liệu',
  nDue: 'Hạn nhắc việc', secRel: 'Phiên bản phát hành hệ thống', secData: 'Dữ liệu gửi ra ngoài', secInt: 'Cổng tích hợp dữ liệu',
}

export const SETTINGS: SettingDef[] = [
  // ---- Trợ lý AI: các khóa này do bảng Trợ lý AI ghi qua /admin/ai-providers, không sửa tay
  { key: 'ai_routes', kind: 'text', cat: 'tro-ly-ai', group: 'Nhà cung cấp theo việc', title: 'Nhà cung cấp theo việc', help: 'Việc nào dùng nhà cung cấp và model nào.', def: '', managed: true },
  { key: 'ai_fallback', kind: 'bool', cat: 'tro-ly-ai', group: 'Dự phòng', title: 'Tự chuyển nhà cung cấp khi lỗi', help: 'Nhà cung cấp chính hết tiền hoặc lỗi thì tự dùng nhà cung cấp kế tiếp đã có khóa.', def: 'false', managed: true },
  { key: 'ai_fallback_order', kind: 'text', cat: 'tro-ly-ai', group: 'Dự phòng', title: 'Thứ tự dự phòng', help: 'Thứ tự các nhà cung cấp được thử khi chuyển.', def: '', managed: true },
  { key: 'ai_provider_checks', kind: 'text', cat: 'tro-ly-ai', group: 'Dự phòng', title: 'Kết quả kiểm tra gần nhất', help: 'Hệ thống tự ghi sau mỗi lần bấm Kiểm tra.', def: '', managed: true },
  // ---- AI và chi phí
  off('ai', G.aiMain, 'ai_enabled', 'Bật AI', 'Công tắc tổng. Tắt thì mọi tính năng AI dừng ngay, kể cả việc chạy nền.'),
  { key: 'ai_monthly_budget_usd', kind: 'number', cat: 'ai', group: G.aiCost, title: 'Ngân sách AI mỗi tháng', help: 'Phải lớn hơn 0 thì AI mới chạy. Dùng hết ngân sách thì AI dừng tới đầu tháng sau, kể cả việc chạy nền.', def: '0', unit: 'USD', min: 0, warn: (v) => (Number(v) === 0 ? 'Đặt 0 thì toàn bộ AI sẽ dừng.' : null) },
  { key: 'ai_daily_calls_per_user', kind: 'number', cat: 'ai', group: G.aiCost, title: 'Số lần gọi AI mỗi người mỗi ngày', help: 'Một lượt chat với Agent có thể gọi AI 2 đến 5 lần. Việc chạy nền không tính vào hạn mức này.', def: '150', unit: 'lần', min: 0, int: true, warn: (v) => (Number(v) === 0 ? 'Đặt 0 thì không ai gọi được AI trực tiếp.' : null) },
  { key: 'ai_paused_until', kind: 'text', cat: 'ai', group: G.aiCost, title: 'Tạm dừng AI đến', time: true, emptyText: 'Không tạm dừng', help: 'Hệ thống tự ghi khi nhà cung cấp AI báo tài khoản hết hạn mức hoặc khóa sai: mọi tính năng AI dừng 15 phút rồi tự thử lại. Xóa trống để mở lại ngay sau khi đã nạp thêm.', def: '' },
  { key: 'ai_agent_turn_max_usd', kind: 'number', cat: 'ai', group: G.aiCost, title: 'Chi phí tối đa một lượt chat với Agent', help: 'Vượt mức này Agent phải trả lời ngay, không tra cứu thêm. Đặt 0 để không giới hạn.', def: '0.5', unit: 'USD', min: 0 },

  on('ai', G.aiAsk, 'ai_feature_ask', 'Hỏi đáp trong tài liệu', 'Trả lời từ tài liệu công ty đã duyệt. Phần hỏi về sự cố cũng dùng công tắc này.'),
  on('ai', G.aiAsk, 'ai_feature_ask_general', 'Hỏi đáp ngoài tài liệu', 'Trả lời bằng kiến thức chung, không gửi tài liệu nội bộ. Tắt nếu không muốn cho hỏi ngoài tài liệu.'),
  on('ai', G.aiAsk, 'ai_feature_ask_hybrid', 'Hỏi đáp kết hợp', 'Dùng tài liệu công ty trước, bổ sung kiến thức chung có gắn nhãn.'),
  on('ai', G.aiAsk, 'ai_feature_compare', 'So sánh tài liệu', 'AI đối chiếu từ 2 đến 5 tài liệu và chỉ ra chỗ giống, chỗ khác.'),
  { key: 'ai_general_min_level', kind: 'select', cat: 'ai', group: G.aiAsk, title: 'Cấp tối thiểu được hỏi ngoài tài liệu', help: 'Người dưới cấp này chỉ được trả lời từ tài liệu công ty, kể cả khi chọn kèm kiến thức chung.', def: '2', options: [['1', 'Phổ thông'], ['2', 'Nghiệp vụ'], ['3', 'Chuyên sâu']] },
  { key: 'ai_ask_effort', kind: 'select', cat: 'ai', group: G.aiAsk, title: 'Mức suy nghĩ khi hỏi đáp', help: 'Mức càng cao câu trả lời càng kỹ nhưng chậm và tốn hơn.', def: 'low', options: EFFORT },
  on('ai', G.aiAsk, 'ai_ask_rewrite', 'Hiểu câu hỏi nối tiếp', 'AI viết lại câu ngắn như "còn bước cuối?" thành câu đủ ý dựa trên các câu trước, rồi mới tìm tài liệu.'),
  on('ai', G.aiAsk, 'ai_answer_cache', 'Nhớ câu trả lời đã có', 'Hỏi lại đúng câu độc lập đó (cùng người, cùng quyền, tài liệu nguồn chưa đổi) thì trả lại câu cũ, không tốn lượt AI. Tài liệu được duyệt, sửa, thu hồi hay đổi cấp thì câu nhớ liên quan tự bị xóa. Không nhớ câu nối tiếp, câu soạn tài liệu hay câu cá nhân.'),
  { key: 'ai_answer_cache_days', kind: 'number', cat: 'ai', group: G.aiAsk, title: 'Số ngày nhớ câu trả lời', help: 'Câu trả lời đã nhớ được giữ tối đa bấy nhiêu ngày (câu "không đủ thông tin" chỉ giữ 1 giờ).', def: '7', unit: 'ngày', min: 1, int: true },
  on('ai', G.aiAsk, 'ai_feature_ask_rewrite', 'Cho phép gọi AI để hiểu câu nối tiếp', 'Công tắc gọi AI của tính năng trên. Tắt một trong hai thì câu hỏi được tìm nguyên văn.'),

  on('ai', G.aiAgent, 'ai_feature_agent', 'Agent cá nhân', 'Cho tạo và chat với Agent: tra cứu tài liệu, đọc tệp, xem ảnh và PDF.'),
  on('ai', G.aiAgent, 'ai_feature_agent_automation', 'Quy tắc tự động', 'Cho các quy tắc tự động (khi có tài liệu mới hoặc đến giờ) chạy, kể cả việc nhờ trợ lý chuyên trách đọc rồi báo kết quả. Tắt thì mọi quy tắc tạm dừng.'),
  on('ai', G.aiAgent, 'ai_feature_compose', 'Soạn tài liệu trong chat', 'Trợ lý soạn kế hoạch, báo cáo, biên bản… ngay trong chat để xem trước và tải Word. Tắt thì câu yêu cầu soạn được trả lời như hỏi đáp thường.'),
  on('ai', G.aiAgent, 'ai_feature_agent_actions', 'Trợ lý làm việc giúp', 'Trợ lý được soạn nháp riêng ngay; việc gửi đi, giao việc hay gắn thẻ chỉ thành đề xuất, người có quyền bấm Đồng ý mới làm.'),
  { key: 'ai_agents_per_user', kind: 'number', cat: 'ai', group: G.aiAgent, title: 'Số Agent tối đa mỗi người', help: 'Đạt mức này thì phải xóa bớt mới tạo hoặc nhân bản được Agent mới.', def: '10', unit: 'Agent', min: 0, int: true },
  on('ai', G.aiAgent, 'ai_agent_final_pass', 'Agent soát lại câu trả lời sau khi tra cứu', 'Khi bản nháp có vẻ chưa ổn (quá ngắn, hoặc đã đọc tài liệu mà chưa dẫn nguồn), Agent soạn lại câu trả lời thêm một lượt có suy nghĩ kỹ. Câu trả lời ổn thì bỏ qua lượt này nên nhanh và rẻ hơn. Tắt để không bao giờ soát lại.'),
  { key: 'ai_agent_final_effort', kind: 'select', cat: 'ai', group: G.aiAgent, title: 'Mức suy nghĩ ở lượt trả lời cuối của Agent', help: 'Chỉ có tác dụng khi bật việc soát lại ở trên.', def: 'low', options: EFFORT },

  on('ai', G.aiMem, 'ai_memory_enabled', 'Bật trí nhớ dài hạn', 'Agent ghi nhớ sự thật, sở thích, quyết định và việc dang dở từ hội thoại để dùng ở lần sau.'),
  on('ai', G.aiMem, 'ai_feature_agent_notebook', 'Sổ tay đồng cảm của trợ lý', 'Trợ lý tự ghi vài trang ngắn về người dùng (vai trò, cách muốn được trả lời, việc đang theo dõi, áp lực gần đây) để trò chuyện hiểu và đồng cảm hơn. Mỗi người tự tắt được; chỉ chủ sổ tay đọc được.'),
  on('ai', G.aiMem, 'ai_feature_chat_memory', 'Cho phép gọi AI để chắt lọc ký ức', 'Tắt thì không có ký ức mới từ hội thoại, nhưng ký ức đã có vẫn được dùng.'),
  { key: 'ai_chat_summary_min_messages', kind: 'number', cat: 'ai', group: G.aiMem, title: 'Tóm tắt hội thoại khi dài hơn', help: 'Chỉ tóm tắt cuộc trò chuyện khi số tin vượt mức này, để hội thoại ngắn không tốn thêm lượt gọi AI.', def: '16', unit: 'tin', min: 4, int: true },
  { key: 'ai_memory_max_per_user', kind: 'number', cat: 'ai', group: G.aiMem, title: 'Số ký ức tối đa mỗi người', help: 'Vượt mức thì bỏ ký ức ít quan trọng và cũ nhất, không bỏ ký ức đã ghim. Đặt 0 để không giới hạn.', def: '500', unit: 'ký ức', min: 0, int: true },

  on('ai', G.aiEdit, 'ai_feature_suggest', 'Gợi ý tóm tắt, thẻ và mức rủi ro', 'AI gợi ý khi đang soạn bài.'),
  on('ai', G.aiEdit, 'ai_feature_duplicates', 'Phát hiện bài trùng hoặc mâu thuẫn', 'AI tìm bài trùng hoặc mâu thuẫn trước khi tạo bài mới.'),
  on('ai', G.aiEdit, 'ai_feature_prompt_test', 'Chạy thử câu lệnh AI', 'Chạy thử câu lệnh AI trong kho với dữ liệu mẫu.'),
  on('ai', G.aiEdit, 'ai_feature_prompt_judge', 'Chấm kết quả chạy thử câu lệnh', 'AI đối chiếu kết quả chạy thử với danh sách tiêu chí của câu lệnh.'),

  on('ai', G.aiOther, 'ai_feature_incident_explain', 'Tự giải thích sự cố đã từng xảy ra', 'AI viết đoạn giải thích từ các sự cố tương tự. Tắt thì vẫn có bản tóm tắt dựng sẵn, không dùng AI.'),
  on('ai', G.aiOther, 'ai_feature_fill_template', 'AI hiểu biểu mẫu khi điền mẫu tự động', 'AI đặt tên, mô tả và nhãn tiếng Việt cho từng chỗ cần điền của mẫu.'),
  on('ai', G.aiOther, 'ai_feature_fill_extract', 'AI lấy thông tin để điền mẫu', 'AI đọc thông tin người dùng dán vào và tệp gửi kèm rồi điền từng trường. Không thấy thì để trống.'),
  on('ai', G.aiOther, 'ai_feature_fill_profile_scan', 'AI đọc ảnh căn cước cho hồ sơ cá nhân', 'AI đọc ảnh căn cước để người dùng xem lại rồi mới lưu. Ảnh không được lưu.'),

  on('ai', G.aiExec, 'ai_feature_exec_advisor', 'Cố vấn điều hành', 'AI đề xuất việc cho Giám đốc từ số liệu Luồng tri thức. Tên người được thay bằng mã trước khi gửi nhà cung cấp AI.'),
  on('ai', G.aiExec, 'ai_feature_exec_advisor_ask', 'Hỏi Cố vấn', 'Giám đốc hỏi Cố vấn về số liệu Luồng tri thức. Cố vấn không dùng tài liệu và không tự làm việc gì.'),
  on('ai', G.aiExec, 'ai_feature_exec_morning', 'Bản tin sáng do AI viết', 'Mỗi sáng AI chọn 1 đến 2 việc quan trọng nhất cho Giám đốc từ số liệu sẵn có. Tên người được thay bằng mã khi gửi. Tắt thì vẫn có bản tổng hợp tự động.'),
  on('ai', G.aiExec, 'ai_feature_capture_questions', 'Gợi ý câu hỏi rút tri thức', 'AI gợi ý câu hỏi phỏng vấn người lâu năm từ tên chủ đề và tiêu đề tài liệu không Hạn chế. Tắt thì dùng bộ câu mẫu.'),
  on('ai', G.aiExec, 'ai_feature_capture_draft', 'Soạn tài liệu từ phiên rút tri thức', 'AI soạn nháp quy trình từ câu trả lời. Tắt thì ghép thô câu hỏi và câu trả lời thành tài liệu.'),
  on('ai', G.aiExec, 'ai_feature_deep_research', 'Nghiên cứu sâu', 'Giám đốc và quản trị đặt một câu hỏi lớn, hệ thống chạy nền vài phút rồi viết báo cáo một trang có trích nguồn. Chỉ dùng thứ người hỏi được xem; mục Hạn chế không gửi cho AI.'),
  { key: 'research_max_cost_usd', kind: 'number', cat: 'ai', group: G.aiExec, title: 'Chi phí tối đa một báo cáo nghiên cứu sâu', help: 'Chạm mức này thì báo cáo dừng và ghi rõ lý do.', def: '0.3', unit: 'USD', min: 0 },
  { key: 'research_max_steps', kind: 'number', cat: 'ai', group: G.aiExec, title: 'Số bước tối đa một báo cáo nghiên cứu sâu', help: 'Gồm lập kế hoạch, tìm cho từng câu hỏi con và viết báo cáo. Càng nhiều bước càng kỹ nhưng tốn hơn.', def: '6', unit: 'bước', min: 3, int: true },
  { key: 'research_daily_per_user', kind: 'number', cat: 'ai', group: G.aiExec, title: 'Số báo cáo nghiên cứu sâu mỗi người mỗi ngày', help: 'Tính trong 24 giờ gần nhất. Mỗi người chỉ chạy một báo cáo cùng lúc.', def: '5', unit: 'báo cáo', min: 1, int: true },
  on('ai', G.aiExec, 'ai_feature_field_experience', 'Soạn hướng dẫn từ kinh nghiệm kể tại xưởng', 'Công nhân nói hoặc gõ cách xử lý một ca khó, AI soạn thành hướng dẫn nháp để quản lý duyệt. Tắt thì lời kể được giữ nguyên, ghép thô.'),
  on('ai', G.aiExec, 'ai_feature_onboarding_quiz', 'Soạn câu hỏi kiểm tra cho người mới', 'AI soạn 3 câu trắc nghiệm cho mỗi tài liệu trong lộ trình, chỉ khi quản lý bấm tạo. Tắt thì quản lý tự nhập.'),
  on('ai', G.aiExec, 'exec_advisor_weekly', 'Cố vấn tự phân tích sáng thứ Hai', 'Chạy nền và báo Giám đốc khi có đề xuất. Dưới 3 người hoạt động thì bỏ qua, không gọi AI.'),

  // ---- Tìm kiếm và tri thức
  { key: 'ai_source_policy_default', kind: 'select', cat: 'tim-kiem', group: G.sDoc, title: 'Nguồn AI được dùng khi người hỏi không chọn', help: 'Áp dụng cho hỏi đáp, hỏi bằng tệp và Agent khi không có lựa chọn riêng.', def: 'all', options: [['all', 'Tất cả nguồn, ưu tiên hạng cao'], ['reviewed', 'Chỉ nguồn đã kiểm duyệt'], ['official', 'Chỉ nguồn chính thống']] },
  on('tim-kiem', G.sDoc, 'ai_feature_embed', 'Chuẩn bị tài liệu để tìm theo nghĩa', 'AI tạo dữ liệu tìm theo nghĩa cho từng đoạn nội dung. Tắt thì đoạn mới chỉ tìm được theo từ khóa.'),
  on('tim-kiem', G.sDoc, 'ai_feature_embed_query', 'Tìm theo nghĩa khi có câu hỏi', 'Tắt thì câu hỏi chỉ được tìm theo từ khóa.'),
  on('tim-kiem', G.sDoc, 'ai_rag_expansion', 'Mở rộng câu hỏi khi tìm', 'AI viết thêm vài cách nói khác của câu hỏi (đồng nghĩa, Việt và Anh) trước khi tìm đoạn.'),
  on('tim-kiem', G.sDoc, 'ai_feature_rag_expand', 'Cho phép gọi AI để mở rộng câu hỏi', 'Công tắc gọi AI của việc mở rộng câu hỏi. Tắt một trong hai thì chỉ tìm đúng câu đã hỏi.'),
  on('tim-kiem', G.sDoc, 'ai_rag_rerank', 'AI chấm lại thứ tự đoạn tìm được', 'Chính xác hơn nhưng thêm một lượt gọi AI cho mỗi câu hỏi.'),
  on('tim-kiem', G.sDoc, 'ai_rag_scope_routing', 'Chọn đúng kho trước khi tìm', 'Hệ thống tự nhận ra câu hỏi thuộc Quy trình, Nghiệp vụ hay Tài liệu văn bản rồi chỉ tìm trong đó (không gọi AI, không tốn tiền). Thiếu kết quả thì tự tìm lại toàn bộ.'),
  on('tim-kiem', G.sDoc, 'ai_feature_rag_rerank', 'Cho phép gọi AI để chấm lại thứ tự', 'Công tắc gọi AI của việc chấm lại. Tắt một trong hai thì giữ thứ tự tìm được ban đầu.'),
  on('tim-kiem', G.sDoc, 'ai_rag_tag_expansion', 'Mở rộng tìm kiếm qua thẻ liên quan', 'Khi hỏi đáp và tìm đoạn, xét thêm tài liệu cùng thẻ hoặc thẻ hay đi cùng, kể cả khác nhóm.'),
  on('tim-kiem', G.sDoc, 'ai_feature_gap_drafts', 'Tự tìm chỗ thiếu và soạn tài liệu nháp', 'Sáng thứ Hai AI gom câu hỏi chuyên gia đã trả lời và từ tìm không ra, soạn sẵn tài liệu nháp để người phụ trách duyệt. Không gửi tên hay nguyên văn câu hỏi của người hỏi.'),
  { key: 'gap_drafts_max_per_run', kind: 'number', cat: 'tim-kiem', group: G.sDoc, title: 'Số tài liệu nháp tối đa mỗi lần tìm chỗ thiếu', help: 'Từ 1 đến 10. Ngoài khoảng này máy chủ tự đưa về giới hạn gần nhất.', def: '5', unit: 'tài liệu', min: 1, int: true, warn: (v) => (Number(v) > 10 ? 'Tối đa 10, máy chủ sẽ chỉ soạn 10.' : null) },
  on('tim-kiem', G.sDoc, 'ai_feature_knowledge_modules', 'Tự chia tài liệu thành module kiến thức', 'Sau khi tài liệu được xuất bản, AI chia nó thành các phần nhỏ tự đứng được (quy trình, quy định, thông số, hỏi đáp) và xếp vào kho theo chủ đề để trợ lý tìm đúng chỗ. Tài liệu Hạn chế không bao giờ được gửi.'),
  on('tim-kiem', G.sDoc, 'ai_feature_knowledge_verify', 'Agent kiểm định tri thức mỗi đêm', 'Mỗi đêm soát các phần kiến thức được dùng nhiều: gắn cờ phần quá hạn, bị chê nhiều hoặc mâu thuẫn nhau, gửi người phụ trách kèm bản sửa gợi ý và đóng dấu Đã xác minh cho phần đáng tin.'),
  { key: 'knowledge_verify_max_usd_per_night', kind: 'number', cat: 'tim-kiem', group: G.sDoc, title: 'Chi phí tối đa mỗi đêm cho việc kiểm định', help: 'Chạm mức này thì dừng, việc còn lại để đêm sau.', def: '0.05', unit: 'USD', min: 0 },
  on('tim-kiem', G.sDoc, 'ai_feature_knowledge_memory', 'Bộ nhớ theo kho kiến thức', 'Mỗi tuần AI tóm tắt từng kho, ghi thuật ngữ và câu hỏi hay gặp để trợ lý tra nhanh. Chỉ dùng phần kiến thức phổ thông, không dùng tài liệu Hạn chế.'),
  { key: 'knowledge_memory_max_usd', kind: 'number', cat: 'tim-kiem', group: G.sDoc, title: 'Chi phí tối đa mỗi lần cập nhật bộ nhớ kho', help: 'Mỗi tuần một lần; chạm mức này thì dừng.', def: '0.05', unit: 'USD', min: 0 },
  { key: 'knowledge_modules_max_usd_per_doc', kind: 'number', cat: 'tim-kiem', group: G.sDoc, title: 'Chi phí tối đa khi chia một tài liệu', help: 'Chạm mức này thì dừng và giữ phần đã chia. Tài liệu thường tốn dưới 0,01 USD.', def: '0.05', unit: 'USD', min: 0 },

  on('tim-kiem', G.sWeb, 'ai_feature_web_search', 'Cho AI tìm trên Internet', 'Chỉ gửi câu hỏi, không gửi tài liệu nội bộ. Luôn ghi nguồn và xác minh nguồn.'),
  { key: 'ai_web_scope_default', kind: 'select', cat: 'tim-kiem', group: G.sWeb, title: 'Phạm vi tìm khi người dùng không chọn', help: 'Giới hạn những trang AI được dùng làm nguồn.', def: 'balanced', options: [['balanced', 'Ưu tiên chính thống, thiếu thì mở rộng'], ['official', 'Chỉ trang chính thống'], ['open', 'Mọi trang, trừ trang bị chặn']] },
  on('tim-kiem', G.sWeb, 'ai_web_auto_learn', 'Tự học câu trả lời có nguồn tốt', 'Tắt thì chỉ học khi người dùng bấm Hữu ích.'),
  on('tim-kiem', G.sWeb, 'ai_feature_web_learn', 'Cho phép gọi AI để khái quát câu hỏi trước khi học', 'AI bỏ thông tin riêng và quyết định câu trả lời có dùng lại được không. Tắt thì không học thêm câu trả lời nào.'),
  { key: 'ai_web_learn_min_level', kind: 'select', cat: 'tim-kiem', group: G.sWeb, title: 'Mức xác minh tối thiểu để tự học', help: 'Mức Cao cần nguồn chính thống, không có liên kết hỏng, nhiều trang xác nhận. Khi người dùng bấm Hữu ích thì luôn tính mức Khá.', def: 'high', options: [['high', 'Cao'], ['medium', 'Khá']] },
  { key: 'ai_web_learned_days', kind: 'number', cat: 'tim-kiem', group: G.sWeb, title: 'Hạn dùng tối đa của câu trả lời đã học', help: 'AI có thể đặt ngắn hơn với tin tức và giá cả.', def: '30', unit: 'ngày', min: 1, int: true },
  { key: 'ai_web_hide_after_unhelpful', kind: 'number', cat: 'tim-kiem', group: G.sWeb, title: 'Tự ẩn sau số lượt bị đánh giá chưa đúng', help: 'Số lượt chưa đúng còn phải nhiều hơn số lượt hữu ích thì câu trả lời mới bị ẩn.', def: '2', unit: 'lượt', min: 1, int: true },

  on('tim-kiem', G.sTag, 'ai_auto_tag', 'AI tự gắn thẻ', 'Khi mục được duyệt hoặc sửa, AI gắn nhóm kiến thức và chủ đề phù hợp. Cần bộ xử lý nền bật trên máy chủ.'),
  on('tim-kiem', G.sTag, 'ai_feature_auto_tag', 'Cho phép gọi AI để gắn thẻ', 'Công tắc gọi AI của việc tự gắn thẻ. Tắt một trong hai thì mục mới không được AI gắn thẻ.'),
  on('tim-kiem', G.sTag, 'ai_auto_create_tags', 'Cho AI tạo thẻ mới', 'Tắt thì AI chỉ dùng thẻ đã có. Thẻ AI tạo được đánh dấu để kiểm duyệt viên xác nhận.'),
  { key: 'ai_max_tags_per_item', kind: 'number', cat: 'tim-kiem', group: G.sTag, title: 'Số thẻ tối đa của một mục', help: 'Tính cả thẻ do người gắn.', def: '8', unit: 'thẻ', min: 0, int: true },
  { key: 'ai_max_new_tags_per_item', kind: 'number', cat: 'tim-kiem', group: G.sTag, title: 'Số thẻ mới AI được tạo cho một mục', help: 'Đặt 0 thì AI không tạo thẻ mới.', def: '3', unit: 'thẻ', min: 0, int: true },

  // ---- Tải lên và lưu trữ
  on('tai-len', G.uRead, 'ai_auto_ingest', 'Tự đọc tệp khi tải lên', 'Tệp mới được đọc, chia đoạn và ghi nhớ ở nền ngay sau khi tải lên. Cần bộ xử lý nền bật trên máy chủ.'),
  on('tai-len', G.uRead, 'ai_feature_ingest_ocr', 'Đọc chữ trong ảnh và PDF quét', 'Dùng AI nhìn ảnh để lấy chữ lúc ghi nhớ tệp.'),
  on('tai-len', G.uRead, 'ai_ocr_double_check', 'Cho phép soát lại ảnh và PDF quét lần hai', 'Tắt thì không bao giờ soát lại lần hai, bất kể lựa chọn bên dưới. PDF có sẵn lớp chữ và tệp văn bản không qua bước này.'),
  { key: 'ai_ocr_proofread', kind: 'select', cat: 'tai-len', group: G.uRead, title: 'Khi nào AI soát lại lần hai', help: 'Tự động: chỉ soát khi lần đọc đầu còn chỗ chưa chắc, tiết kiệm gần một nửa chi phí đọc ảnh. Luôn soát tốn gấp đôi.', def: 'auto', options: [['auto', 'Tự động: chỉ khi còn chỗ chưa chắc'], ['always', 'Luôn soát lại'], ['never', 'Không soát lại']] },
  on('tai-len', G.uRead, 'ai_local_first', 'Hiểu tài liệu bằng công cụ trước, AI sau', 'Tóm tắt, loại tài liệu, ngày, thẻ và khớp thẻ được làm bằng công cụ có sẵn; chỉ khi công cụ không chắc mới gọi một lượt AI gộp. Tắt thì mỗi tài liệu luôn hỏi AI như trước.'),
  { key: 'ai_ingest_max_usd_per_doc', kind: 'number', cat: 'tai-len', group: G.uRead, title: 'Chi phí AI tối đa khi đăng một tài liệu', help: 'Cộng chi phí đọc ảnh, tóm tắt và quét mâu thuẫn. Chạm mức này thì bỏ các bước AI còn lại (tóm tắt bằng công cụ). Đặt 0 để không giới hạn.', def: '0.05', unit: 'USD', min: 0 },
  on('tai-len', G.uRead, 'ai_feature_ingest_enrich', 'Tóm tắt và rút trích dữ kiện', 'Sau khi đọc, AI tóm tắt và rút ra dữ kiện chính, thực thể, thẻ gợi ý và các câu hỏi tài liệu trả lời được.'),
  on('tai-len', G.uRead, 'ai_feature_conflict_scan', 'Tự quét mâu thuẫn giữa tài liệu', 'Khi ghi nhớ tệp mới, đối chiếu với tài liệu liên quan và báo chỗ khác nhau.'),
  on('tai-len', G.uRead, 'ai_feature_drive_space', 'AI tự chọn lĩnh vực cho tệp tải lên', 'Tắt hoặc AI gặp trục trặc thì tệp vào lĩnh vực Chưa phân loại. Người tải lên vẫn đổi được ở màn hình xác nhận.'),

  on('tai-len', G.uAsk, 'ai_feature_ask_file', 'Cho phép hỏi bằng tệp', 'Người đọc trở lên gửi ảnh, PDF, Word hoặc Excel kèm câu hỏi, AI đối chiếu kho rồi trả lời. Tệp không được lưu.'),
  on('tai-len', G.uAsk, 'ai_feature_ask_file_read', 'AI đọc chữ trong tệp gửi lên', 'Tắt thì chỉ đọc được tệp có sẵn chữ như Word, Excel, văn bản. Ảnh và PDF quét bị bỏ qua.'),
  off('tai-len', G.uAsk, 'ai_ask_file_double_check', 'Đọc ảnh và PDF hai lượt khi hỏi bằng tệp', 'AI đọc lại lần hai để giảm sai số về số tiền, mã lỗi. Chậm và tốn hơn. Cũng áp dụng khi nhập tri thức từ tệp.'),
  on('tai-len', G.uAsk, 'ai_feature_file_chat', 'Trò chuyện kèm tệp', 'AI nhìn ảnh và PDF trực tiếp, đọc Word và Excel, chép lời ghi âm. Dùng ở trang Hỏi về tệp và nút đính kèm của trợ lý.'),
  on('tai-len', G.uAsk, 'ai_feature_vision', 'Hỏi AI về ảnh hoặc PDF đính kèm', 'AI nhìn trực tiếp vào tệp và trả lời, không lưu lại.'),
  on('tai-len', G.uAsk, 'ai_feature_vision_extract', 'AI đọc chữ trong ảnh hoặc PDF đính kèm và lưu', 'Lưu chữ đọc được để tìm kiếm và để AI dùng sau này.'),

  on('tai-len', G.uAudio, 'ai_feature_transcribe', 'Cho AI chép lời ghi âm', 'Dùng cho nút micro và tệp ghi âm trong hỏi bằng tệp, nhập tri thức, tệp đính kèm.'),
  on('tai-len', G.uAudio, 'ai_transcribe_double_check', 'Chép lời bằng hai mô hình rồi đối chiếu', 'Chính xác hơn với tên riêng và con số nhưng tốn gấp đôi. Tắt để chỉ dùng một mô hình.'),
  on('tai-len', G.uAudio, 'ai_feature_transcribe_merge', 'Cho phép gọi AI để ghép hai bản chép', 'Tắt thì khi chép hai lượt vẫn dùng bản chép đầu tiên, không ghép.'),
  { key: 'ai_transcribe_max_minutes', kind: 'number', cat: 'tai-len', group: G.uAudio, title: 'Độ dài tối đa một bản ghi', help: 'Bản ghi dài hơn bị từ chối.', def: '60', unit: 'phút', min: 1, int: true },
  { key: 'ai_transcribe_language', kind: 'select', cat: 'tai-len', group: G.uAudio, title: 'Ngôn ngữ khi người dùng không chọn', help: 'Dùng cho ghi âm từ nút micro, tệp đính kèm và hỏi bằng tệp.', def: 'vi', options: [['vi', 'Tiếng Việt'], ['en', 'Tiếng Anh'], ['auto', 'Tự nhận biết']] },

  on('tai-len', G.uImport, 'ai_feature_smart_import', 'AI đọc tệp và soạn bản nháp mục', 'AI phân loại, điền các trường, gắn thẻ và kiểm tra trùng. Người dùng xem lại rồi mới tạo.'),
  on('tai-len', G.uImport, 'ai_feature_runbook_import', 'AI chuyển tài liệu thành quy trình xử lý sự cố', 'AI tách tài liệu vận hành thành từng quy trình theo từng vấn đề, không tự thêm dữ kiện.'),

  { key: 'ai_conversation_retention_days', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ hội thoại với Agent', help: 'Hội thoại không hoạt động quá số ngày này bị xóa khi chạy tác vụ dọn ở mục Bảo trì. Đặt 0 để giữ mãi.', def: '30', unit: 'ngày', min: 0, int: true },
  { key: 'ai_memory_retention_days', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ ký ức lâu không dùng', help: 'Ký ức không ghim và không được dùng quá số ngày này bị xóa khi chạy tác vụ dọn ở mục Bảo trì. Đặt 0 để giữ mãi.', def: '365', unit: 'ngày', min: 0, int: true },
  { key: 'knowledge_signal_retention_days', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ tín hiệu Luồng tri thức', help: 'Tín hiệu hỏi đáp và tìm kiếm cũ hơn số ngày này bị xóa khi chạy tác vụ dọn. Đặt 0 để giữ mãi.', def: '180', unit: 'ngày', min: 0, int: true },
  { key: 'usage_event_retention_days', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ nhật ký lượt xem và lượt dùng', help: 'Lượt xem tài liệu và lượt chạy công cụ cũ hơn số ngày này bị xóa khi chạy tác vụ dọn ở mục Bảo trì. Đặt 0 để giữ mãi.', def: '180', unit: 'ngày', min: 0, int: true },
  { key: 'ai_call_log_retention_days', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ nhật ký gọi AI', help: 'Nhật ký lượt gọi AI cũ hơn số ngày này bị xóa khi chạy tác vụ dọn. Luôn giữ ít nhất 90 ngày và trọn tháng hiện tại để tính chi phí tháng. Đặt 0 để giữ mãi.', def: '180', unit: 'ngày', min: 0, int: true },
  { key: 'automation_run_retention_days', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ nhật ký chạy quy tắc tự động', help: 'Lượt chạy quy tắc tự động cũ hơn số ngày này bị xóa khi chạy tác vụ dọn. Đặt 0 để giữ mãi.', def: '180', unit: 'ngày', min: 0, int: true },
  { key: 'agent_client_log_retention_days', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ nhật ký Agent ngoài', help: 'Nhật ký các lượt gọi của Agent ngoài cũ hơn số ngày này bị xóa khi chạy tác vụ dọn. Đặt 0 để giữ mãi.', def: '180', unit: 'ngày', min: 0, int: true },
  { key: 'change_event_retention_days', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ nhật ký sự kiện thay đổi tích hợp', help: 'Nhật ký sự kiện thay đổi (/integration/v1/changes) cũ hơn số ngày này bị xóa khi chạy tác vụ dọn.', def: '90', unit: 'ngày', min: 1, int: true },
  { key: 'integration_export_retention_hours', kind: 'number', cat: 'tai-len', group: G.uKeep, title: 'Giữ tệp xuất dữ liệu lô lớn', help: 'Tệp xuất (.jsonl.gz, .csv.gz, .zip.gz) tự hết hạn và bị xóa sau số giờ này.', def: '24', unit: 'giờ', min: 1, int: true },

  // ---- Thông báo
  { key: 'incident_approval_due_days', kind: 'number', cat: 'thong-bao', group: G.nDue, title: 'Hạn duyệt kết luận sự cố', help: 'Sự cố chuyển sang đã khắc phục thì chờ duyệt trong số ngày này. Quá hạn sẽ được đánh dấu trong danh sách cần duyệt.', def: '2', unit: 'ngày', min: 1, int: true },

  // ---- Bảo mật và tài khoản
  {
    key: 'release_stage',
    kind: 'select',
    cat: 'bao-mat',
    group: G.secRel,
    title: 'Phiên bản phát hành hiện tại của hệ thống (Cấp độ mở cho CEO & Người dùng)',
    help: 'Quyết định phạm vi tính năng mà CEO, Quản lý và Người dùng nhìn thấy và sử dụng được. Quản trị viên (Admin) luôn thấy đầy đủ để cấu hình trước khi phát hành.',
    def: '3',
    options: [
      ['1', 'Phiên bản 1.0 (Cấp độ 1): Chuẩn hóa Đầu vào – Đầu ra & Quy trình tài liệu'],
      ['2', 'Phiên bản 2.0 (Cấp độ 2): Xử lý thông minh Phòng ban & Điều hành CEO chủ động'],
      ['3', 'Phiên bản 3.0 (Cấp độ 3): Bến cảng Tri thức & Hệ sinh thái Agent / Tích hợp'],
    ],
  },
  off('bao-mat', G.secData, 'ai_data_policy_approved', 'Công ty đã duyệt việc gửi nội dung ra nhà cung cấp AI', 'Chỉ bật khi công ty đã duyệt. Chưa bật thì AI không chạy.'),
  { key: 'secret_allowlist', kind: 'list', cat: 'bao-mat', group: G.secData, title: 'Giá trị được bỏ qua khi quét bí mật', help: 'Trước khi gửi nội dung cho AI, hệ thống quét mật khẩu và khóa. Các giá trị trong danh sách này không bị coi là bí mật. Mỗi dòng một giá trị.', def: '[]' },
  on('bao-mat', G.secInt, 'integration_enabled', 'Bật Cổng tích hợp dữ liệu có khóa', 'Công tắc tổng cho toàn bộ điểm cuối /integration/v1/*. Tắt thì mọi yêu cầu tích hợp dừng ngay (trả 503).'),
  on('bao-mat', G.secInt, 'integration_webhooks_enabled', 'Cho phép gửi Webhook sự kiện', 'Bật hoặc tắt tính năng đăng ký và bắn thông báo Webhook ra hệ thống đối tác.'),
  off('bao-mat', G.secInt, 'integration_expose_owner_names', 'Hiện tên người phụ trách trong dữ liệu tích hợp', 'Mặc định tắt để bảo vệ thông tin cá nhân nhân sự nội bộ (SEC-19). Khi bật cũng chỉ hiện họ tên, không bao giờ hiện email hay số điện thoại.'),
  { key: 'integration_rate_read_per_min', kind: 'number', cat: 'bao-mat', group: G.secInt, title: 'Giới hạn đọc mỗi phút của một khóa', help: 'Số lượt gọi đọc tối đa trong 1 phút cho mỗi khóa tích hợp.', def: '120', unit: 'lượt/phút', min: 1, int: true },
  { key: 'integration_quota_per_day', kind: 'number', cat: 'bao-mat', group: G.secInt, title: 'Hạn mức lượt gọi mặc định mỗi ngày của một khóa', help: 'Áp dụng khi khóa tích hợp không đặt hạn mức ngày riêng.', def: '20000', unit: 'lượt/ngày', min: 1, int: true },
  { key: 'integration_job_max_rows', kind: 'number', cat: 'bao-mat', group: G.secInt, title: 'Số bản ghi tối đa mỗi tác vụ xuất/nhập', help: 'Trần số lượng tài liệu trong một công việc xuất hoặc nhập hàng loạt.', def: '5000', unit: 'bản ghi', min: 1, int: true },
  { key: 'integration_export_mb_per_day', kind: 'number', cat: 'bao-mat', group: G.secInt, title: 'Dung lượng xuất tối đa mỗi ngày của một khóa', help: 'Vượt mức này khóa bị chặn tạo bản xuất mới và ghi cảnh báo quản trị (SEC-17).', def: '2048', unit: 'MB/ngày', min: 1, int: true },
  { key: 'integration_download_mb_per_day', kind: 'number', cat: 'bao-mat', group: G.secInt, title: 'Dung lượng tải tệp tối đa mỗi ngày của một khóa', help: 'Tổng dung lượng tải tệp đính kèm và bản xuất tối đa mỗi ngày cho một khóa.', def: '1024', unit: 'MB/ngày', min: 1, int: true },
  { key: 'integration_upload_mb_per_day', kind: 'number', cat: 'bao-mat', group: G.secInt, title: 'Dung lượng tải lên tối đa mỗi ngày của một khóa', help: 'Tổng dung lượng tệp đính kèm được phép nạp qua cổng tích hợp mỗi ngày.', def: '500', unit: 'MB/ngày', min: 1, int: true },
  { key: 'integration_auth_fail_limit', kind: 'number', cat: 'bao-mat', group: G.secInt, title: 'Số lần gửi khóa sai tối đa trước khi khóa tạm IP', help: 'Chống dò khóa tự động (SEC-10): vượt ngưỡng này trong 10 phút thì IP bị chặn tạm 15 phút.', def: '20', unit: 'lần', min: 3, int: true },
]

/** Tác vụ bảo trì: dùng chung cho thẻ ở mục Bảo trì và ô tìm kiếm. */
export const MAINT_TASKS = [
  { id: 'job.freshness', title: 'Kiểm tra lại định kỳ', desc: 'Nhắc chủ bài 14 ngày trước hạn rà soát, chuyển bài quá hạn sang trạng thái Quá hạn, báo kiểm duyệt viên khi quá hạn trên 30 ngày.' },
  { id: 'job.purge_conversations', title: 'Xóa hội thoại và ký ức quá hạn', desc: 'Xóa hội thoại với Agent không hoạt động quá thời hạn lưu, cùng ký ức không ghim lâu không dùng. Cũng dọn nhật ký lượt xem, gọi AI, quy tắc tự động và Agent ngoài quá thời hạn lưu.' },
  { id: 'job.verify_files', title: 'Kiểm tra toàn vẹn kho tệp', desc: 'Đối chiếu mã băm và dung lượng từng tệp, báo tệp thiếu, hỏng hoặc mồ côi. Tối đa 5000 tệp mỗi lần. Chỉ báo cáo, không sửa hay xóa.' },
  { id: 'job.reindex_knowledge', title: 'Đọc và ghi nhớ lại tri thức', desc: 'Xếp hàng đọc lại tệp ở nền. Cần bộ xử lý nền bật trên máy chủ.' },
]

const SECRET_KEY = /key|secret|token|password|credential|authorization/i

const humanize = (key: string) => {
  const feature = key.match(/^ai_feature_(.+)$/)
  const words = (feature ? feature[1] : key).replace(/[_.]+/g, ' ').trim()
  return feature ? `Tính năng AI: ${words}` : words.charAt(0).toUpperCase() + words.slice(1)
}

const unknownDef = (key: string, description: string | null, value: string | null): SettingDef => {
  const secret = SECRET_KEY.test(key)
  const isFeature = /^ai_feature_/.test(key)
  const boolish = !secret && (isFeature || value === 'true' || value === 'false')
  return {
    key, cat: 'khac', group: 'Chưa xếp danh mục', title: humanize(key), secret, unknown: true,
    kind: boolish ? 'bool' : 'text',
    ...(isFeature ? { def: 'true' } : {}),
    help: description || 'Khóa này có trên máy chủ nhưng chưa được khai báo trong trang cài đặt, nên chưa có mô tả.',
  }
}

/** Mọi khóa cần hiện: khóa đã khai báo, cộng khóa lạ trong dữ liệu và tính năng AI máy chủ báo mà chưa khai báo (vào mục Khác). */
export function buildDefs(rows: SettingRowData[], features: string[] = []): SettingDef[] {
  const known = new Set(SETTINGS.map((s) => s.key))
  const extra: SettingDef[] = []
  for (const r of rows) if (!known.has(r.key_name)) { known.add(r.key_name); extra.push(unknownDef(r.key_name, r.description, r.value)) }
  for (const f of features) { const k = `ai_feature_${f}`; if (!known.has(k)) { known.add(k); extra.push(unknownDef(k, null, null)) } }
  return [...SETTINGS, ...extra]
}

// ---- Giá trị

/** Giá trị đang có hiệu lực trên máy chủ: đã lưu, nếu chưa thì mặc định. */
export const effective = (d: SettingDef, raw: string | null | undefined) => raw ?? d.def ?? ''

/** Công tắc mặc định bật chỉ tắt khi đúng 'false'; mặc định tắt chỉ bật khi đúng 'true' (giống cách máy chủ đọc). */
export const boolOn = (d: SettingDef, v: string) => (d.def === 'true' ? v !== 'false' : v === 'true')

export function parseList(v: string): string[] | null {
  try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a.map(String) : null } catch { return null }
}

/** Dạng chuẩn để so sánh, tránh coi "30" và "30.0" hay [ "a" ] và ["a"] là khác nhau. */
export function canon(d: SettingDef, v: string): string {
  if (d.kind === 'bool') return boolOn(d, v) ? 'true' : 'false'
  if (d.kind === 'number') { const t = v.trim(); return t !== '' && Number.isFinite(Number(t)) ? String(Number(t)) : t }
  if (d.kind === 'list') { const a = parseList(v); return a ? JSON.stringify(a) : v }
  return v
}

/** Khác mặc định: chỉ tính khi biết mặc định. */
export const differsFromDefault = (d: SettingDef, v: string) => d.def !== undefined && canon(d, v) !== canon(d, d.def)

/** Giá trị gửi lên máy chủ: chuỗi đúng định dạng máy chủ đang đọc. */
export const toSend = (d: SettingDef, v: string) => (d.kind === 'text' ? v : canon(d, v))

/** Lỗi của giá trị người dùng vừa nhập, bằng tiếng Việt. Không lỗi trả null. */
export function validate(d: SettingDef, v: string): string | null {
  if (d.kind === 'number') {
    const t = v.trim()
    if (t === '') return 'Hãy nhập một con số.'
    const n = Number(t)
    if (!Number.isFinite(n)) return 'Phải là một con số. Phần thập phân dùng dấu chấm, ví dụ 0.5.'
    if (d.int && !Number.isInteger(n)) return 'Phải là số nguyên.'
    if (d.min !== undefined && n < d.min) return `Không được nhỏ hơn ${d.min}.`
    return null
  }
  if (d.kind === 'select') return d.options?.some(([o]) => o === v) ? null : 'Hãy chọn một giá trị trong danh sách.'
  if (d.kind === 'list') return parseList(v) ? null : 'Danh sách không đọc được.'
  if (d.kind === 'text') {
    if (v === '') return 'Không được để trống.'
    if (v.length > 20000) return 'Quá dài, tối đa 20000 ký tự.'
  }
  return null
}

/** Giá trị đọc được cho người dùng. */
/** Mốc ISO → "hh:mm dd/mm/yyyy" theo giờ Việt Nam; không đọc được thì trả nguyên văn */
export function fmtTime(v: string): string {
  const t = new Date(v.trim())
  if (Number.isNaN(t.getTime())) return v
  const p = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hour12: false }).formatToParts(t)
  const g = (k: string) => p.find((x) => x.type === k)?.value ?? ''
  return `${g('hour')}:${g('minute')} ${g('day')}/${g('month')}/${g('year')}`
}

export function display(d: SettingDef, v: string): string {
  if (d.secret) return 'Đã ẩn'
  if (d.kind === 'bool') return boolOn(d, v) ? 'Bật' : 'Tắt'
  if (d.kind === 'select') return d.options?.find(([o]) => o === v)?.[1] ?? v
  if (d.kind === 'list') { const a = parseList(v); return a ? `${a.length} giá trị` : 'Không đọc được' }
  if (d.kind === 'number') return d.unit ? `${v} ${d.unit}` : v
  if (d.time) return v.trim() ? fmtTime(v) : (d.emptyText || 'Trống')
  return v.length > 60 ? `${v.slice(0, 60)}...` : v
}

// ---- Tìm kiếm: không phân biệt hoa thường và dấu tiếng Việt

export const normalize = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

export interface SearchHit { cat: CatId; group: string; key: string; title: string; help: string }

export function searchAll(defs: SettingDef[], query: string): SearchHit[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const all: SearchHit[] = [
    ...defs.filter((d) => !d.managed).map((d) => ({ cat: d.cat, group: d.group, key: d.key, title: d.title, help: d.help })),
    { cat: 'tro-ly-ai' as CatId, group: 'Nhà cung cấp', key: 'ai_providers', title: 'Nhà cung cấp AI (Gemini, Claude, OpenAI)', help: 'Dán khóa, kiểm tra kết nối, chọn việc nào dùng nhà cung cấp nào, dự phòng.' },
    ...MAINT_TASKS.map((t) => ({ cat: 'bao-tri' as CatId, group: 'Tác vụ', key: t.id, title: t.title, help: t.desc })),
  ]
  const scored = all.map((h) => {
    const title = normalize(h.title); const text = `${title} ${normalize(h.help)} ${h.key.toLowerCase()}`
    return { h, ok: words.every((w) => text.includes(w)), inTitle: words.every((w) => title.includes(w)) }
  }).filter((x) => x.ok)
  return [...scored.filter((x) => x.inTitle), ...scored.filter((x) => !x.inTitle)].map((x) => x.h)
}
