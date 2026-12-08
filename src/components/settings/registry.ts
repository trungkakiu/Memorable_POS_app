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
  /** Mô tả ngắn một dòng (khoảng 10 từ) hiện dưới nhãn; mô tả đầy đủ `help` nằm trong bong bóng (?) */
  short?: string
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
  aiMain: 'Bật tắt chung', aiCost: 'Chi phí và hạn mức', aiAsk: 'Hỏi đáp', aiAgent: 'Agent cá nhân', aiMem: 'Trí nhớ của trợ lý', aiPersona: 'Tính cách của trợ lý', aiEdit: 'Hỗ trợ soạn bài', aiOther: 'Sự cố và điền mẫu',
  aiExec: 'Cố vấn điều hành', sDoc: 'Tìm trong tài liệu', sWeb: 'Tìm trên Internet', sTag: 'Thẻ thông minh',
  uRead: 'Đọc tệp sau khi tải lên', uAsk: 'Hỏi bằng tệp', uAudio: 'Chuyển âm thanh', uImport: 'Nhập tri thức', uKeep: 'Thời gian giữ dữ liệu', uDoc: 'Văn bản do trợ lý soạn',
  nDue: 'Hạn nhắc việc', nAdmin: 'Cảnh báo cho quản trị viên', secRel: 'Phiên bản phát hành hệ thống', secData: 'Dữ liệu gửi ra ngoài', secInt: 'Cổng tích hợp dữ liệu',
}

const RAW: SettingDef[] = [
  // ---- Trợ lý AI: các khóa này do bảng Trợ lý AI ghi qua /admin/ai-providers, không sửa tay
  { key: 'ai_routes', kind: 'text', cat: 'tro-ly-ai', group: 'Nhà cung cấp theo việc', title: 'Nhà cung cấp theo việc', help: 'Việc nào dùng nhà cung cấp và model nào.', def: '', managed: true },
  { key: 'ai_fallback', kind: 'bool', cat: 'tro-ly-ai', group: 'Dự phòng', title: 'Tự chuyển nhà cung cấp khi lỗi', help: 'Nhà cung cấp chính hết tiền hoặc lỗi thì tự dùng nhà cung cấp kế tiếp đã có khóa.', def: 'false', managed: true },
  { key: 'ai_fallback_order', kind: 'text', cat: 'tro-ly-ai', group: 'Dự phòng', title: 'Thứ tự dự phòng', help: 'Thứ tự các nhà cung cấp được thử khi chuyển.', def: '', managed: true },
  { key: 'ai_provider_checks', kind: 'text', cat: 'tro-ly-ai', group: 'Dự phòng', title: 'Kết quả kiểm tra gần nhất', help: 'Hệ thống tự ghi sau mỗi lần bấm Kiểm tra.', def: '', managed: true },
  // ---- Đọc to bằng giọng AI (FPT.AI): do khối TtsSettings ghi qua /tts/admin
  { key: 'tts_enabled', kind: 'bool', cat: 'tro-ly-ai', group: 'Đọc to', title: 'Đọc to bằng giọng AI', help: 'Bật thì nút Nghe đọc dùng giọng FPT.AI; lỗi thì tự dùng giọng trên máy.', def: 'false', managed: true },
  { key: 'tts_provider', kind: 'text', cat: 'tro-ly-ai', group: 'Đọc to', title: 'Nhà cung cấp đọc to', help: 'FPT AI Marketplace (mặc định) hoặc FPT.AI bản cũ.', def: 'fptcloud', managed: true },
  { key: 'tts_model_fptcloud', kind: 'text', cat: 'tro-ly-ai', group: 'Đọc to', title: 'Mô hình đọc to', help: 'FPT.TTS-pro hoặc FPT.TTS-ultra.', def: 'FPT.TTS-pro', managed: true },
  { key: 'tts_voice_fptcloud', kind: 'text', cat: 'tro-ly-ai', group: 'Đọc to', title: 'Giọng đọc (FPT AI Marketplace)', help: 'Mã giọng mặc định của Nghe đọc.', def: 'std_banmai', managed: true },
  { key: 'tts_speed_fptcloud', kind: 'text', cat: 'tro-ly-ai', group: 'Đọc to', title: 'Tốc độ đọc (FPT AI Marketplace)', help: 'Từ 0,5 đến 2; 1 là chuẩn.', def: '0.9', managed: true },
  { key: 'tts_voice_fpt', kind: 'text', cat: 'tro-ly-ai', group: 'Đọc to', title: 'Giọng đọc (FPT.AI cũ)', help: 'Mã giọng mặc định của Nghe đọc.', def: 'banmai', managed: true },
  { key: 'tts_speed_fpt', kind: 'text', cat: 'tro-ly-ai', group: 'Đọc to', title: 'Tốc độ đọc (FPT.AI cũ)', help: 'Từ -3 đến 3; 0 là chuẩn.', def: '-1', managed: true },
  // ---- AI và chi phí
  off('ai', G.aiMain, 'ai_enabled', 'Bật AI', 'Công tắc tổng. Tắt thì mọi tính năng AI dừng ngay, kể cả việc chạy nền.'),
  { key: 'ai_monthly_budget_usd', kind: 'number', cat: 'ai', group: G.aiCost, title: 'Ngân sách AI mỗi tháng', help: 'Phải lớn hơn 0 thì AI mới chạy. Dùng hết ngân sách thì AI dừng tới đầu tháng sau, kể cả việc chạy nền.', def: '0', unit: 'USD', min: 0, warn: (v) => (Number(v) === 0 ? 'Đặt 0 thì toàn bộ AI sẽ dừng.' : null) },
  { key: 'ai_daily_calls_per_user', kind: 'number', cat: 'ai', group: G.aiCost, title: 'Số lần gọi AI mỗi người mỗi ngày', help: 'Một lượt chat với Agent có thể gọi AI 2 đến 5 lần. Việc chạy nền không tính vào hạn mức này.', def: '150', unit: 'lần', min: 0, int: true, warn: (v) => (Number(v) === 0 ? 'Đặt 0 thì không ai gọi được AI trực tiếp.' : null) },
  { key: 'ai_paused_until', kind: 'text', cat: 'ai', group: G.aiCost, title: 'Tạm dừng AI đến', time: true, emptyText: 'Không tạm dừng', help: 'Hệ thống tự ghi khi nhà cung cấp AI báo tài khoản hết hạn mức hoặc khóa sai: mọi tính năng AI dừng 15 phút rồi tự thử lại. Xóa trống để mở lại ngay sau khi đã nạp thêm.', def: '' },
  { key: 'ai_agent_turn_max_usd', kind: 'number', cat: 'ai', group: G.aiCost, title: 'Chi phí tối đa một lượt chat với Agent', help: 'Vượt mức này Agent phải trả lời ngay, không tra cứu thêm. Đặt 0 để không giới hạn.', def: '0.5', unit: 'USD', min: 0 },
  { key: 'screening_max_usd_per_doc', kind: 'number', cat: 'ai', group: G.aiCost, title: 'Chi phí AI tối đa để sàng lọc một tài liệu', help: 'Phiếu sàng lọc của AI (trước khi duyệt) dừng khi chạm mức này. Mức thường dùng là dưới 1 cent một bài.', def: '0.10', unit: 'USD', min: 0 },
  { key: 'screening_max_usd_per_day', kind: 'number', cat: 'ai', group: G.aiCost, title: 'Chi phí AI tối đa sàng lọc mỗi ngày', help: 'Hết mức này trong ngày thì tài liệu gửi duyệt sau đó không có phiếu AI (người duyệt vẫn duyệt bình thường).', def: '3', unit: 'USD', min: 0 },
  { key: 'web_search_providers', kind: 'select', cat: 'ai', group: G.aiCost, title: 'Thứ tự nhà cung cấp tìm web', short: 'Tìm web: Claude trước, OpenAI dự phòng.', help: 'Khi hỏi đáp có tìm web hoặc sàng lọc đối chiếu luật, hệ thống thử nhà cung cấp đứng đầu; lỗi thì tự chuyển sang nhà còn lại. Chỉ gửi câu hỏi hoặc tên văn bản, không gửi nội dung tài liệu.', def: 'anthropic,openai', options: [['anthropic,openai', 'Claude trước, OpenAI dự phòng'], ['openai,anthropic', 'OpenAI trước, Claude dự phòng'], ['anthropic', 'Chỉ dùng Claude'], ['openai', 'Chỉ dùng OpenAI']] },
  { key: 'screening_web', kind: 'bool', cat: 'ai', group: G.aiCost, title: 'Cho AI đối chiếu luật và tiêu chuẩn trên Internet khi sàng lọc', help: 'Chỉ gửi tên văn bản cần kiểm (không gửi nội dung tài liệu). Tắt thì phiếu không kiểm được các điểm pháp lý.', def: 'true' },
  on('ai', G.aiMain, 'screening_enabled', 'AI sàng lọc tài liệu trước khi duyệt', 'Mỗi tài liệu gửi duyệt có phiếu sàng lọc của AI (trùng, mâu thuẫn, sai luật, chất lượng, thông tin nhạy cảm). AI chỉ gợi ý, người duyệt quyết định. Tài liệu Hạn chế không bao giờ gửi AI.'),
  on('ai', G.aiMain, 'ai_feature_review_screen', 'Tính năng: sàng lọc tài liệu chờ duyệt', 'Công tắc theo tính năng cho phiếu sàng lọc của AI.'),
  on('ai', G.aiMain, 'ai_feature_module_audience', 'Tính năng: gợi ý đối tượng của module', 'Công tắc theo tính năng cho việc AI gợi ý ai cần đọc module.'),

  on('ai', G.aiAsk, 'ai_feature_ask', 'Hỏi đáp trong tài liệu', 'Trả lời từ tài liệu công ty đã duyệt. Phần hỏi về sự cố cũng dùng công tắc này.'),
  on('ai', G.aiAsk, 'ai_feature_ask_general', 'Hỏi đáp ngoài tài liệu', 'Trả lời bằng kiến thức chung, không gửi tài liệu nội bộ. Tắt nếu không muốn cho hỏi ngoài tài liệu.'),
  on('ai', G.aiAsk, 'ai_feature_ask_hybrid', 'Hỏi đáp kết hợp', 'Dùng tài liệu công ty trước, bổ sung kiến thức chung có gắn nhãn.'),
  on('ai', G.aiAsk, 'ai_feature_compare', 'So sánh tài liệu', 'AI đối chiếu từ 2 đến 5 tài liệu và chỉ ra chỗ giống, chỗ khác.'),
  { key: 'ai_general_min_level', kind: 'select', cat: 'ai', group: G.aiAsk, title: 'Cấp tối thiểu được hỏi ngoài tài liệu', help: 'Người dưới cấp này chỉ được trả lời từ tài liệu công ty, kể cả khi chọn kèm kiến thức chung.', def: '2', options: [['1', 'Phổ thông'], ['2', 'Nghiệp vụ'], ['3', 'Chuyên sâu']] },
  { ...on('ai', G.aiAsk, 'ai_general_fallback_all_levels', 'Trả lời kiến thức chung và luật cho mọi cấp', 'Câu hỏi nghiệp vụ chung hoặc pháp luật mà kho chưa có thì mọi cấp đều nhận câu trả lời kèm lưu ý theo quy định chung.'), short: 'Cho mọi cấp nhận câu trả lời quy định chung khi kho thiếu.' },
  { ...on('ai', G.aiAsk, 'ai_toolchat', 'Để trợ lý tự chọn công cụ (tool-use)', 'Mô hình đọc 15 lượt gần nhất và tự chọn công cụ (tra kho, tính lương, xuất tệp, trí nhớ...). Tắt thì dùng bảng luật cũ.'), short: 'Trợ lý tự chọn đúng công cụ theo ngữ cảnh.' },
  { key: 'ai_toolchat_tier', kind: 'select', cat: 'ai', group: G.aiAsk, title: 'Mức mô hình chọn công cụ', short: 'Chọn nhanh tiết kiệm hay tiêu chuẩn cho bước hiểu ý.', help: 'Nhanh (Haiku) rẻ hơn ~16 lần, độ đúng gần như Tiêu chuẩn (Sonnet). Viết câu trả lời vẫn dùng mô hình chính.', def: 'default', options: [['fast', 'Nhanh (Haiku — tiết kiệm)'], ['default', 'Tiêu chuẩn (Sonnet)']] },
  { ...on('ai', G.aiAsk, 'ai_feature_tool_route', 'Cho phép gọi AI ở bước chọn công cụ', 'Công tắc gọi AI của bước chọn công cụ. Tắt thì chuyển về bảng luật dự phòng.'), short: 'Cho phép gọi AI chọn công cụ trong chat.' },
  { ...on('ai', G.aiAsk, 'ai_feature_ask_stream', 'Hiện chữ chạy dần khi trả lời', 'Trả câu trả lời từng chữ qua luồng trực tiếp để người dùng đọc sớm, không phải đợi xong toàn bộ.'), short: 'Hiện chữ chạy dần khi trợ lý đang viết.' },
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
  { key: 'ai_chat_summary_min_messages', kind: 'number', cat: 'ai', group: G.aiMem, title: 'Tóm tắt phần cũ khi có từ', help: 'Trợ lý nhớ nguyên văn 15 lượt gần nhất. Khi có từng này tin CŨ HƠN mà chưa được tóm tắt thì trợ lý tóm tắt phần cũ ở nền (dùng model rẻ), người dùng không phải chờ.', def: '2', unit: 'tin', min: 1, int: true },
  on('ai', G.aiAsk, 'ai_intent_llm', 'Hiểu ý bằng AI nhỏ khi luật chưa chắc', 'Câu mà bảng luật hiểu chưa chắc được hỏi thêm một model nhỏ rẻ để biết là hỏi tài liệu, tính toán, soạn thư hay việc khác. Tắt thì chỉ dùng bảng luật.'),
  on('ai', G.aiAsk, 'ai_feature_ask_convo', 'Trả lời câu hỏi về cuộc trò chuyện', 'Cho trợ lý trả lời "tôi làm ở bộ phận nào?", "tóm tắt những gì mình đã bàn", "lúc nãy em nói gì" từ lịch sử đoạn chat, không cần dẫn tài liệu.'),
  on('ai', G.aiAsk, 'ai_feature_ask_intent', 'Hiểu ý bằng AI nhỏ (cho phép gọi)', 'Cho phép gọi model nhỏ để hiểu câu mà bảng luật chưa chắc. Tắt thì chỉ dùng bảng luật.'),
  on('ai', G.aiAsk, 'ai_feature_ask_task', 'Làm theo lời dặn dài trong chat', 'Cho trợ lý làm theo lời dặn dài (đóng vai, soạn câu trả lời, dịch...) thay vì chỉ tra cứu tài liệu.'),
  on('ai', G.uAsk, 'ai_feature_file_chat_reconcile', 'Đối chiếu công nợ từ tệp gửi kèm', 'Cho đối chiếu hai bảng công nợ gửi kèm trong chat. Việc này tính bằng công cụ, không tốn lượt AI.'),
  on('ai', G.aiOther, 'payroll_general_rates', 'Tính lương theo tỷ lệ bảo hiểm chung', 'Khi công ty chưa khai tỷ lệ bảo hiểm riêng, công cụ tính lương dùng tỷ lệ theo quy định chung và nói rõ điều đó.'),
  { key: 'payroll_min_insured_days', kind: 'number', cat: 'ai', group: G.aiOther, title: 'Số ngày công tối thiểu để trích bảo hiểm', help: 'Làm ít hơn số ngày này trong tháng thì công cụ tính lương không trích bảo hiểm (trừ khi người dùng nói rõ "vẫn trích").', def: '14', unit: 'ngày', min: 1, int: true },
  { key: 'payroll_rates', kind: 'text', cat: 'ai', group: G.aiOther, title: 'Tỷ lệ bảo hiểm riêng của công ty', help: 'Dạng JSON {"bhxh":[0.08,0.175],"bhyt":[0.015,0.03],"bhtn":[0.01,0.01],"kpcd":[0,0.02]} (người lao động, doanh nghiệp, viết dạng thập phân). Để trống thì dùng tỷ lệ chung.', def: '' },
  { key: 'ai_persona_name', kind: 'text', cat: 'ai', group: G.aiPersona, title: 'Tên trợ lý', help: 'Tên trợ lý tự giới thiệu khi người dùng chào hoặc hỏi "bạn là ai". Mặc định: Trợ lý Trà Dược.', def: 'Trợ lý Trà Dược' },
  { key: 'ai_persona_tone', kind: 'select', cat: 'ai', group: G.aiPersona, title: 'Giọng của trợ lý', help: 'Giọng chung của công ty. Người dùng muốn khác thì nhắn thẳng cho trợ lý ("trả lời ngắn thôi", "gọi tôi là Minh") và trợ lý nhớ lâu dài. Trợ lý luôn xưng em, gọi người dùng là anh/chị.', def: 'friendly', options: [['friendly', 'Thân thiện (mặc định)'], ['professional', 'Chuyên nghiệp, chuẩn mực'], ['brief', 'Ngắn gọn, đi thẳng vào việc']] },
  { key: 'ai_persona_intro', kind: 'text', cat: 'ai', group: G.aiPersona, title: 'Câu giới thiệu khi chào', help: 'Một hai câu trợ lý nói sau lời chào. Để trống thì dùng câu mặc định ("Em là Trợ lý Trà Dược, em giúp anh/chị tìm quy trình, mẫu biểu và tính toán trong công việc.").', def: '' },
  { key: 'ai_persona_notes', kind: 'text', cat: 'ai', group: G.aiPersona, title: 'Điều trợ lý luôn lưu ý', help: 'Vài lời dặn của công ty mà trợ lý luôn nhớ khi trả lời (ví dụ nhắc kiểm tra bản mới nhất của quy chế). Không thay đổi quy tắc chọn nguồn và an toàn của hệ thống.', def: '' },
  on('ai', G.aiPersona, 'ai_reply_style_enabled', 'Trả lời theo phòng ban và vai trò', 'Trợ lý chọn cách trình bày hợp với người hỏi theo hồ sơ nhân sự: xưởng và kho thì câu ngắn, đánh số bước; kế toán thì có số và căn cứ; nhân sự thì theo luật lao động và Nghị định 30; kinh doanh thì có mẫu trả lời khách; quản lý thêm "Cần quyết / Rủi ro"; lãnh đạo thì tóm tắt 3 đến 5 dòng trước. Người dùng nhắn "trả lời ngắn", "chi tiết hơn" thì lời của họ thắng. Chỉ đổi cách trình bày, không đổi tài liệu được xem.'),
  off('ai', G.aiAsk, 'ai_clarify_company_type', 'Hỏi lại "công ty thuộc loại nào"', 'Bật thì khi hỏi cách hạch toán mà công ty chưa khai loại hình (sản xuất, thương mại, dịch vụ), trợ lý hỏi lại nhân viên. Mặc định tắt vì cả công ty dùng chung một loại hình; nên khai ở "company_business_type".'),
  on('ai', G.aiAsk, 'ai_general_all_levels', 'Mọi cấp được hỏi kiến thức chung', 'Bật thì ai cũng hỏi được kiến thức nghề và luật chung (chế độ này không đọc tài liệu công ty). Tắt thì chỉ người đủ cấp "ai_general_min_level" mới dùng. Chế độ kết hợp tài liệu vẫn theo ngưỡng cấp.'),
  { key: 'ai_reply_style_map', kind: 'text', cat: 'ai', group: G.aiPersona, title: 'Phòng ban nào theo kiểu nào', help: 'Để trống thì dùng bảng mặc định. Muốn đổi, ghi JSON, ví dụ {"san_xuat":["xưởng","kho","nông trại"],"ke_toan":["kế toán","tài chính"],"nhan_su":["nhân sự","hành chính"],"kinh_doanh":["kinh doanh","chăm sóc khách hàng"]}. Từ khóa so với tên phòng ban, rồi chức danh; không cần gõ dấu.', def: '' },
  { key: 'ai_memory_max_per_user', kind: 'number', cat: 'ai', group: G.aiMem, title: 'Số ký ức tối đa mỗi người', help: 'Vượt mức thì bỏ ký ức ít quan trọng và cũ nhất, không bỏ ký ức đã ghim. Đặt 0 để không giới hạn.', def: '500', unit: 'ký ức', min: 0, int: true },

  on('ai', G.aiEdit, 'ai_feature_suggest', 'Gợi ý tóm tắt, thẻ và mức rủi ro', 'AI gợi ý khi đang soạn bài.'),
  on('ai', G.aiEdit, 'ai_feature_duplicates', 'Phát hiện bài trùng hoặc mâu thuẫn', 'AI tìm bài trùng hoặc mâu thuẫn trước khi tạo bài mới.'),
  on('ai', G.aiEdit, 'ai_feature_prompt_test', 'Chạy thử câu lệnh AI', 'Chạy thử câu lệnh AI trong kho với dữ liệu mẫu.'),
  on('ai', G.aiEdit, 'ai_feature_prompt_judge', 'Chấm kết quả chạy thử câu lệnh', 'AI đối chiếu kết quả chạy thử với danh sách tiêu chí của câu lệnh.'),

  on('ai', G.aiOther, 'ai_feature_incident_explain', 'Tự giải thích sự cố đã từng xảy ra', 'AI viết đoạn giải thích từ các sự cố tương tự. Tắt thì vẫn có bản tóm tắt dựng sẵn, không dùng AI.'),
  on('ai', G.aiOther, 'ai_feature_fill_template', 'AI hiểu biểu mẫu khi điền mẫu tự động', 'AI đặt tên, mô tả và nhãn tiếng Việt cho từng chỗ cần điền của mẫu.'),
  on('ai', G.aiOther, 'ai_feature_fill_extract', 'AI lấy thông tin để điền mẫu', 'AI đọc thông tin người dùng dán vào và tệp gửi kèm rồi điền từng trường. Không thấy thì để trống.'),
  on('ai', G.aiOther, 'ai_feature_prompt_import', 'AI hỗ trợ nhập mẫu câu hỏi từ tệp', 'Khi nhập mẫu câu hỏi từ tệp, cho phép AI giúp tách các phần. Tắt thì chỉ dùng quy tắc, không gọi AI.'),
  on('ai', G.aiOther, 'ai_feature_rule_import', 'AI hỗ trợ nhập quy tắc từ tệp', 'Khi nhập quy tắc nghiệp vụ từ tệp, cho phép AI giúp tách Nếu/Thì. Tắt thì chỉ dùng quy tắc, không gọi AI.'),
  on('ai', G.aiOther, 'ai_feature_fill_quick', 'AI điền giấy tờ ngay trong khung chat', 'Người dùng đính kèm mẫu trong chat và bấm Điền giúp tôi; AI điền rồi trả tệp ngay trong cuộc trò chuyện.'),
  on('ai', G.aiOther, 'ai_feature_fill_profile_scan', 'AI đọc ảnh căn cước cho hồ sơ cá nhân', 'AI đọc ảnh căn cước để người dùng xem lại rồi mới lưu. Ảnh không được lưu.'),

  on('ai', G.aiExec, 'ai_feature_exec_advisor', 'Cố vấn điều hành', 'AI đề xuất việc cho Giám đốc từ số liệu Luồng tri thức. Tên người được thay bằng mã trước khi gửi nhà cung cấp AI.'),
  on('ai', G.aiExec, 'ai_feature_exec_advisor_ask', 'Hỏi Cố vấn', 'Giám đốc hỏi Cố vấn về số liệu Luồng tri thức. Cố vấn không dùng tài liệu và không tự làm việc gì.'),
  on('ai', 'Trợ lý HCNS: AI', 'ai_feature_hcns_quality', 'Trợ lý HCNS chấm báo cáo ngày bằng AI', 'Chỉ báo cáo mơ hồ mới gửi AI, đã ẩn danh; báo cáo rõ ràng chấm bằng chương trình. Điểm 1 đến 5 là của bản báo cáo, không phải của nhân viên. Tắt thì chỉ chấm bằng chương trình.'),
  on('ai', 'Trợ lý HCNS: AI', 'ai_feature_hcns_weekly', 'Trợ lý HCNS tóm tắt tuần bằng AI', 'Thứ Sáu AI viết tóm tắt từng người từ số liệu tuần, đã ẩn danh. Tắt thì vẫn có bản gửi trưởng phòng từ số liệu đếm bằng chương trình.'),
  on('ai', 'Trợ lý HCNS: AI', 'ai_feature_hcns_absence', 'Trợ lý HCNS đọc lý do chưa chấm công bằng AI', 'Chỉ phần lý do nhân viên viết tự do mới gửi AI, đã ẩn danh, để phân loại đã giải trình hay cần xác minh. Tắt thì mọi lý do viết tự do đều được coi là cần xác minh.'),
  on('ai', 'Trợ lý HCNS: AI kế hoạch tuần', 'ai_feature_hcns_week_plan', 'Trợ lý HCNS nhận mục tiêu tuần rõ hay mơ hồ và đối chiếu với báo cáo bằng AI', 'Chỉ mục tiêu tuần và báo cáo ngày đã ẩn danh mới gửi AI. Tắt thì mọi mục tiêu được coi là rõ và không đối chiếu thứ Sáu.'),
  on('ai', 'Trợ lý HCNS: AI phiếu tháng', 'ai_feature_hcns_month_review', 'Trợ lý HCNS viết phần quan sát của phiếu tháng bằng AI', 'Chỉ số liệu và trích đoạn đã ẩn danh mới gửi AI; mỗi dòng quan sát phải có ngày trích dẫn thật. Tắt thì phiếu vẫn có đủ số liệu, chỉ thiếu phần quan sát.'),
  { key: 'hcns_ai_monthly_usd', kind: 'number', cat: 'ai', group: 'Trợ lý HCNS: AI', title: 'Hạn mức AI mỗi tháng của Trợ lý HCNS', help: 'Cộng dồn chi phí AI của chấm báo cáo và tóm tắt tuần trong tháng. Vượt hạn mức thì phần AI dừng đến đầu tháng sau, phần đếm bằng chương trình vẫn chạy và HCNS được báo một lần. Vẫn nằm trong ngân sách AI chung.', def: '5', unit: 'USD', min: 0 },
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
  on('tim-kiem', G.sDoc, 'module_audience_auto', 'Tự gợi ý phòng ban và cấp xem cho module mới', 'Sau khi tài liệu được chia module, AI gợi ý ai được xem từng module. Không đụng module đã đặt tay, không gửi tài liệu Hạn chế / nháp / lưu trữ. Gợi ý chưa chắc thì chờ quản trị xem.'),
  { key: 'module_audience_max_usd_per_day', kind: 'number', cat: 'tim-kiem', group: G.sDoc, title: 'Chi phí tối đa mỗi ngày cho gợi ý quyền xem module', help: 'Chạm mức này thì dừng tự gợi ý đến hết ngày; module chưa gợi ý vẫn mở như cũ.', def: '0.2', unit: 'USD', min: 0 },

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
  on('tai-len', G.uRead, 'ai_space_suggest_ai', 'Nhờ AI phân loại mọi tài liệu mới', 'Mặc định bật: mỗi tài liệu mới được AI phân loại (kho, lĩnh vực, mã sản phẩm), khoảng 10 đồng một tệp. Tắt thì chỉ dùng công cụ có sẵn (miễn phí). Tài liệu Hạn chế không bao giờ gửi AI: chỉ dùng công cụ tại máy và người duyệt chọn nhãn. Cần bật thêm tính năng ở dòng trên.'),

  on('tai-len', G.uAsk, 'ai_feature_ask_file', 'Cho phép hỏi bằng tệp', 'Người đọc trở lên gửi ảnh, PDF, Word hoặc Excel kèm câu hỏi, AI đối chiếu kho rồi trả lời. Tệp không được lưu.'),
  on('tai-len', G.uAsk, 'ai_feature_ask_file_read', 'AI đọc chữ trong tệp gửi lên', 'Tắt thì chỉ đọc được tệp có sẵn chữ như Word, Excel, văn bản. Ảnh và PDF quét bị bỏ qua.'),
  off('tai-len', G.uAsk, 'ai_ask_file_double_check', 'Đọc ảnh và PDF hai lượt khi hỏi bằng tệp', 'AI đọc lại lần hai để giảm sai số về số tiền, mã lỗi. Chậm và tốn hơn. Cũng áp dụng khi nhập tri thức từ tệp.'),
  on('tai-len', G.uAsk, 'ai_feature_file_chat', 'Trò chuyện kèm tệp', 'AI nhìn ảnh và PDF trực tiếp, đọc Word và Excel, chép lời ghi âm. Dùng ở trang Hỏi về tệp và nút đính kèm của trợ lý.'),
  on('tai-len', G.uAsk, 'ai_feature_vision', 'Hỏi AI về ảnh hoặc PDF đính kèm', 'AI nhìn trực tiếp vào tệp và trả lời, không lưu lại.'),
  on('tai-len', G.uAsk, 'ai_feature_vision_extract', 'AI đọc chữ trong ảnh hoặc PDF đính kèm và lưu', 'Lưu chữ đọc được để tìm kiếm và để AI dùng sau này.'),

  on('tai-len', G.uAudio, 'ai_feature_transcribe', 'Cho AI chép lời ghi âm', 'Dùng cho nút micro và tệp ghi âm trong hỏi bằng tệp, nhập tri thức, tệp đính kèm.'),
  on('tai-len', G.uAudio, 'ai_transcribe_double_check', 'Chép lời bằng hai mô hình rồi đối chiếu', 'Chính xác hơn với tên riêng và con số nhưng tốn gấp đôi. Tắt để chỉ dùng một mô hình.'),
  on('tai-len', G.uAudio, 'ai_feature_transcribe_merge', 'Cho phép gọi AI để ghép hai bản chép', 'Tắt thì khi chép hai lượt vẫn dùng bản chép đầu tiên, không ghép.'),
  on('tai-len', G.uAudio, 'ai_transcribe_long', 'Chép bản ghi dài', 'Tắt thì chỉ còn ghi âm ngắn (nút micro, hỏi bằng ghi âm). Tệp ghi âm dài được bỏ qua, không báo lỗi.'),
  { key: 'ai_transcribe_short_sec', kind: 'number', cat: 'tai-len', group: G.uAudio, title: 'Thế nào là ghi âm ngắn', help: 'Chỉ có tác dụng khi tắt chép bản ghi dài: ghi âm dài hơn mức này thì không chép.', def: '120', unit: 'giây', min: 10, int: true },
  { key: 'ai_transcribe_max_minutes', kind: 'number', cat: 'tai-len', group: G.uAudio, title: 'Độ dài tối đa một bản ghi', help: 'Bản ghi dài hơn bị từ chối.', def: '60', unit: 'phút', min: 1, int: true },
  { key: 'ai_transcribe_language', kind: 'select', cat: 'tai-len', group: G.uAudio, title: 'Ngôn ngữ khi người dùng không chọn', help: 'Dùng cho ghi âm từ nút micro, tệp đính kèm và hỏi bằng tệp.', def: 'vi', options: [['vi', 'Tiếng Việt'], ['en', 'Tiếng Anh'], ['auto', 'Tự nhận biết']] },

  on('tai-len', G.uImport, 'ai_feature_smart_import', 'AI đọc tệp và soạn bản nháp mục', 'AI phân loại, điền các trường, gắn thẻ và kiểm tra trùng. Người dùng xem lại rồi mới tạo.'),
  on('tai-len', G.uImport, 'ai_feature_runbook_import', 'AI chuyển tài liệu thành quy trình xử lý sự cố', 'AI tách tài liệu vận hành thành từng quy trình theo từng vấn đề, không tự thêm dữ kiện.'),

  { key: 'company_name', kind: 'text', cat: 'tai-len', group: G.uDoc, title: 'Tên đơn vị trên văn bản', help: 'In ở góc trái đầu phiếu, giấy đề nghị, biên bản, quyết định, thông báo... do trợ lý soạn (thể thức văn bản hành chính). Để trống thì văn bản ghi chỗ trống "TÊN CÔNG TY" để tự điền.', def: '' },
  { key: 'company_place', kind: 'text', cat: 'tai-len', group: G.uDoc, title: 'Địa danh trên văn bản', help: 'Nơi ban hành, ghi trước ngày tháng, ví dụ: Hà Nội. Để trống thì để chỗ trống để tự điền.', def: '' },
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
  // ---- Cảnh báo chủ động cho quản trị viên (chạy mỗi 15 phút, mỗi cảnh báo một lần cho mỗi kỳ)
  { key: 'admin_alert_budget_used_pct', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khi chi phí AI vượt nhịp: đã dùng quá', help: 'Báo quản trị viên khi đã dùng quá mức này của ngân sách tháng mà tháng mới qua chưa tới mốc bên dưới.', def: '50', unit: '% ngân sách', min: 1, int: true },
  { key: 'admin_alert_budget_month_pct', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khi chi phí AI vượt nhịp: tháng mới qua dưới', help: 'Đi cùng ô trên. Ví dụ 50% ngân sách đã hết khi mới qua dưới 40% tháng thì báo.', def: '40', unit: '% tháng', min: 1, int: true },
  { key: 'admin_alert_ai_error_pct', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khi lượt gọi AI lỗi quá', help: 'Tỉ lệ lượt gọi AI lỗi trong 24 giờ qua vượt mức này thì báo quản trị viên, kèm loại lỗi nhiều nhất.', def: '5', unit: '%', min: 1, int: true },
  { key: 'admin_alert_ai_error_min_calls', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Số lượt gọi AI tối thiểu để tính tỉ lệ lỗi', help: 'Ít lượt hơn mức này trong 24 giờ thì chưa báo, vì vài lỗi lẻ tẻ làm tỉ lệ nhảy vọt.', def: '20', unit: 'lượt', min: 1, int: true },
  { key: 'admin_alert_queue_stuck_hours', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khi tệp chờ đọc quá', help: 'Tệp chờ xử lý liên tục lâu hơn số giờ này thì báo là hàng đợi có thể bị kẹt.', def: '6', unit: 'giờ', min: 1, int: true },
  { key: 'admin_alert_failed_files', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khi số tệp đọc lỗi từ', help: 'Số tệp đọc lỗi đạt mức này thì báo quản trị viên để bấm đọc lại hàng loạt.', def: '20', unit: 'tệp', min: 1, int: true },
  { key: 'admin_alert_key_wide_scopes', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khóa tích hợp có quyền rộng từ', help: 'Khóa đang dùng có từ số quyền này trở lên thì báo mỗi tuần một lần để xem có thu hẹp được không.', def: '15', unit: 'quyền', min: 1, int: true },
  { key: 'admin_alert_key_expiry_days', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khóa tích hợp sắp hết hạn trong', help: 'Khóa còn hạn dưới số ngày này thì báo mỗi tuần một lần, để đổi khóa trước khi hệ thống bên ngoài mất kết nối.', def: '14', unit: 'ngày', min: 1, int: true },
  on('thong-bao', G.nAdmin, 'admin_alert_integration_enabled', 'Báo khi tích hợp có vấn đề', 'Báo quản trị viên khi khóa tích hợp gọi lỗi nhiều, webhook thất bại liên tiếp, việc tích hợp hoặc quy tắc tự động bị kẹt hay lỗi lặp lại.'),
  { key: 'admin_alert_integration_error_pct', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khóa tích hợp gọi lỗi quá', help: 'Tỉ lệ lượt gọi lỗi của một khóa trong 24 giờ qua vượt mức này thì báo.', def: '20', unit: '%', min: 1, int: true },
  { key: 'admin_alert_integration_min_calls', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Số lượt gọi tối thiểu để tính tỉ lệ lỗi của khóa', help: 'Khóa gọi ít lượt hơn mức này trong 24 giờ thì chưa báo, tránh báo nhầm vì vài lỗi lẻ tẻ.', def: '10', unit: 'lượt', min: 1, int: true },
  { key: 'admin_alert_integration_webhook_fails', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo webhook thất bại liên tiếp từ', help: 'Một đăng ký webhook gửi thất bại liên tiếp từ số lần này thì báo.', def: '5', unit: 'lần', min: 1, int: true },
  { key: 'admin_alert_integration_job_fails', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo việc tích hợp hoặc tự động lỗi lặp từ', help: 'Một khóa có việc xuất nhập, hoặc một quy tắc tự động, lỗi từ số lần này trong 24 giờ thì báo.', def: '3', unit: 'lần', min: 1, int: true },
  on('thong-bao', G.nAdmin, 'login_alert_enabled', 'Báo đăng nhập lạ của tài khoản quyền cao', 'Báo quản trị viên khi Admin, Giám đốc hoặc Kiểm duyệt viên đăng nhập từ địa chỉ mạng chưa từng thấy hoặc ngoài giờ làm việc, và khi nhiều tài khoản cùng bị đăng nhập sai từ một địa chỉ.'),
  { key: 'login_alert_work_start', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Giờ bắt đầu làm việc (cho cảnh báo đăng nhập ngoài giờ)', help: 'Theo giờ Việt Nam, từ 0 đến 23. Tài khoản quyền cao đăng nhập trước giờ này thì báo.', def: '6', unit: 'giờ', min: 0, int: true },
  { key: 'login_alert_work_end', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Giờ kết thúc làm việc (cho cảnh báo đăng nhập ngoài giờ)', help: 'Theo giờ Việt Nam, từ 1 đến 24. Đăng nhập từ giờ này trở đi thì báo. Đặt bằng giờ bắt đầu để tắt báo ngoài giờ.', def: '22', unit: 'giờ', min: 0, int: true },
  { key: 'login_alert_multi_accounts', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Báo khi từng này tài khoản cùng bị sai từ một địa chỉ', help: 'Số tài khoản khác nhau bị đăng nhập sai từ cùng một địa chỉ mạng trong 15 phút thì báo là có người dò tài khoản.', def: '3', unit: 'tài khoản', min: 2, int: true },
  { key: 'orphan_inactive_days', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Tài liệu mồ côi: người phụ trách không đăng nhập quá', help: 'Tài liệu đang hiệu lực mà người phụ trách đã bị khóa, bị xóa hoặc không đăng nhập quá số ngày này thì được báo là chưa có người phụ trách, để giao người mới.', def: '60', unit: 'ngày', min: 7, int: true },
  { key: 'inactive_user_days', kind: 'number', cat: 'thong-bao', group: G.nAdmin, title: 'Người chưa dùng hệ thống quá', help: 'Người không đăng nhập, không xem và không hỏi gì quá số ngày này được tính là chưa dùng, hiện số trên trang Người chủ chốt của Giám đốc.', def: '30', unit: 'ngày', min: 7, int: true },
  { key: 'incident_approval_due_days', kind: 'number', cat: 'thong-bao', group: G.nDue, title: 'Hạn duyệt kết luận sự cố', help: 'Sự cố chuyển sang đã khắc phục thì chờ duyệt trong số ngày này. Quá hạn sẽ được đánh dấu trong danh sách cần duyệt.', def: '2', unit: 'ngày', min: 1, int: true },

  // ---- Bảo mật và tài khoản
  {
    key: 'release_stage',
    kind: 'select',
    cat: 'bao-mat',
    group: G.secRel,
    title: 'Phiên bản phát hành hiện tại',
    help: 'Cấp độ mở cho CEO và người dùng. Quyết định phạm vi tính năng mà CEO, Quản lý và Người dùng nhìn thấy và sử dụng được. Quản trị viên (Admin) luôn thấy đầy đủ để cấu hình trước khi phát hành.',
    def: '3',
    options: [
      ['1', 'Phiên bản 1.0 (Cấp độ 1): Chuẩn hóa Đầu vào – Đầu ra & Quy trình tài liệu'],
      ['2', 'Phiên bản 2.0 (Cấp độ 2): Xử lý thông minh Phòng ban & Điều hành CEO chủ động'],
      ['3', 'Phiên bản 3.0 (Cấp độ 3): Bến cảng Tri thức & Hệ sinh thái Agent / Tích hợp'],
    ],
  },
  off('bao-mat', G.secData, 'ai_data_policy_approved', 'Công ty đã duyệt việc gửi nội dung ra nhà cung cấp AI', 'Chỉ bật khi công ty đã duyệt. Chưa bật thì AI không chạy.'),
  off('bao-mat', 'Sao lưu và nhật ký an toàn', 'backup_enabled', 'Tự động sao lưu dữ liệu mỗi đêm (02:30)', 'Máy chủ cần có công cụ sao lưu (mysqldump). Mặc định tắt để không tự chạy bất ngờ. Xem kết quả ở trang An toàn hệ thống.'),
  { key: 'access_review_days', kind: 'number', cat: 'bao-mat', group: 'Rà soát định kỳ', title: 'Hạn xử lý một đợt rà soát quyền', help: 'Mỗi quý hệ thống tự mở một đợt rà soát quyền; quản trị có số ngày này để xác nhận từng dòng. Quá hạn còn dòng chưa xử lý thì nhắc quản trị một lần.', def: '14', unit: 'ngày', min: 3, int: true },
  { key: 'stale_doc_days', kind: 'number', cat: 'bao-mat', group: 'Rà soát định kỳ', title: 'Tài liệu chính thức không ai xem quá', help: 'Tài liệu chính thức không có lượt xem, ghi nhận đọc hay trích dẫn quá số ngày này thì hỏi chủ tài liệu còn cần không. Không áp cho tài liệu bắt buộc đọc.', def: '90', unit: 'ngày', min: 30, int: true },
  { key: 'stale_doc_reply_days', kind: 'number', cat: 'bao-mat', group: 'Rà soát định kỳ', title: 'Chủ tài liệu có bao lâu để trả lời', help: 'Quá số ngày này mà chủ chưa chọn Giữ hay Lưu trữ thì tài liệu vào danh sách đề xuất lưu trữ cho quản trị (hoặc tự lưu trữ nếu bật cài đặt bên dưới).', def: '30', unit: 'ngày', min: 7, int: true },
  off('bao-mat', 'Rà soát định kỳ', 'stale_doc_auto_archive', 'Tự lưu trữ tài liệu không ai xem khi chủ không trả lời', 'Mặc định tắt: chỉ đưa vào danh sách đề xuất cho quản trị. Bật thì tài liệu quá hạn trả lời được lưu trữ tự động (tài liệu Hạn chế và tài liệu bắt buộc đọc không bao giờ tự lưu trữ). Khôi phục được.'),
  off('bao-mat', 'Kết nối HRM', 'hrm_sync_enabled', 'Tự động đồng bộ nhân sự từ HRM mỗi đêm (02:00)', 'Cần cấu hình kết nối HRM trên máy chủ (HRM_BASE_URL, HRM_API_KEY). Mặc định tắt. Chỉ đọc từ HRM, không sửa gì bên HRM.'),
  // Các khóa hcns_* và ai_feature_hcns_* chỉ còn là giá trị DỰ PHÒNG: giá trị thật (giờ chạy, cấu hình, bật/tắt từng việc, trần AI) nằm ở hồ sơ Agent HCNS (Phòng Agent, /agent-team). Hồ sơ không có khóa nào thì mới dùng giá trị ở đây.
  off('thong-bao', 'Trợ lý HCNS: quân số và nhắc báo cáo', 'hcns_core_enabled', 'Tự động gửi quân số sáng, nhắc báo cáo ngày và chụp dữ liệu cuối ngày', 'Cần kết nối HRM. Mặc định tắt. Chỉ đếm và gửi bằng chương trình, không dùng AI. Ngày lễ và cuối tuần tự bỏ qua. Giá trị thật nằm ở hồ sơ Agent HCNS (bật/tắt từng việc, giờ chạy); mục này chỉ là dự phòng.'),
  { key: 'hcns_headcount_cutoff', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Mốc chốt giờ vào làm', help: 'Chấm công đến mốc này (tính cả phút này) là có mặt. Dạng giờ:phút, ví dụ 08:15.', def: '08:15' },
  { key: 'hcns_headcount_run_at', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Giờ gửi báo cáo quân số', help: 'Nên sau mốc chốt ít nhất 1 phút để lượt chấm công phút cuối kịp về. Dạng giờ:phút.', def: '08:16' },
  { key: 'hcns_headcount_until', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Giờ muộn nhất còn thử lại báo cáo quân số', help: 'HRM lỗi thì hệ thống thử lại cho đến giờ này, quá giờ thì thôi và đã báo HCNS.', def: '09:00' },
  { key: 'hcns_reminder_run_at', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Giờ nhắc nộp báo cáo ngày', help: 'Chỉ nhắc người chưa nộp, ngày làm việc. Dạng giờ:phút.', def: '17:30' },
  { key: 'hcns_reminder_until', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Giờ muộn nhất còn thử lại việc nhắc', help: 'Quá giờ này không nhắc bù nữa.', def: '19:00' },
  { key: 'hcns_snapshot_run_at', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Giờ chụp dữ liệu cuối ngày', help: 'Lưu chấm công, phép và báo cáo của từng người làm bằng chứng cho phiếu tháng. Dạng giờ:phút.', def: '23:00' },
  { key: 'hcns_recipients', kind: 'list', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Người nhận thêm bản quân số đầy đủ (dự phòng)', help: 'Không bắt buộc. Giám đốc đã tự nhận bản đầy đủ trong Memorable và lỗi hệ thống gửi Admin. Mỗi dòng một mã nhân viên trong HRM hoặc một địa chỉ email nhận thêm bản có tên mọi phòng.', def: '[]' },
  { key: 'hcns_executive_departments', kind: 'list', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Đơn vị của Ban giám đốc', help: 'Mã đơn vị trong HRM. Người ở đây chỉ nhận số liệu quân số, không nhận tên ai.', def: '["BGD"]' },
  { key: 'hcns_report_exempt_departments', kind: 'list', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Đơn vị không phải nộp báo cáo ngày', help: 'Mã đơn vị trong HRM. Người ở đây không bị nhắc và không vào danh sách chưa nộp.', def: '["BGD"]' },
  { key: 'hcns_channels', kind: 'list', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Kênh gửi', help: 'hrm là thông báo trong HRM, email là thư điện tử. Email chỉ gửi thật khi máy chủ đặt chế độ SMTP, còn không thì chỉ ghi vào hộp thư thử.', def: '["hrm","email"]' },
  { key: 'hcns_snapshot_retention_days', kind: 'number', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Thời gian giữ bản chụp dữ liệu', help: 'Bản chụp cũ hơn số ngày này tự xóa. Tối thiểu 30 ngày.', def: '400', unit: 'ngày', min: 30, int: true },
  { key: 'hcns_policy_item_ids', kind: 'list', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Tài liệu quy định chấm công, nội quy', help: 'Mỗi dòng một mã tài liệu trong kho tri thức. Trợ lý HCNS đọc các tài liệu này khi cần quy định, theo đúng quyền của người đang hỏi. Tài liệu Hạn chế, nháp hoặc đã lưu trữ không bao giờ được đọc.', def: '[]' },
  { key: 'hcns_grading_item_id', kind: 'number', cat: 'thong-bao', group: 'Trợ lý HCNS: quân số và nhắc báo cáo', title: 'Tài liệu tiêu chí xếp loại (khóa cũ, chỉ dự phòng)', help: 'Khóa cũ. Chỉ được đọc khi Tài liệu hướng dẫn phiếu đánh giá tháng chưa đặt. Nên dùng khóa mới ở nhóm Trợ lý HCNS: chấm báo cáo và tóm tắt tuần.', def: '0', min: 0, int: true },
  { key: 'hcns_quality_run_at', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Giờ chấm báo cáo trong ngày', help: 'Sau bản chụp dữ liệu 23:00. Dạng giờ:phút.', def: '23:10' },
  { key: 'hcns_quality_late_run_at', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Giờ chấm bù báo cáo nộp muộn', help: 'Chấm báo cáo nộp sáng hôm sau, nên trước giờ gửi quân số. Dạng giờ:phút.', def: '08:05' },
  { key: 'hcns_quality_flag_max_score', kind: 'number', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Điểm báo cáo cần bổ sung', help: 'Báo cáo có điểm từ mức này trở xuống được liệt kê trong mục Báo cáo hôm qua cần bổ sung của trưởng phòng và HCNS. Điểm là của bản báo cáo, không phải của nhân viên.', def: '2', min: 1, int: true },
  { key: 'hcns_quality_ai_clear', kind: 'bool', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Cho AI xem cả báo cáo rõ ràng', help: 'Mặc định chỉ báo cáo mơ hồ mới gửi AI để tiết kiệm. Bật thì báo cáo rõ ràng cũng gửi AI để lấy câu nhắc sát nội dung hơn, chi phí tăng.', def: 'false' },
  { key: 'hcns_quality_notify_employee', kind: 'bool', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Nhắc riêng từng người bổ sung báo cáo', help: 'Mặc định tắt, nên bật sau thí điểm. Bật thì mỗi người nhận một thông báo gợi ý đúng chỗ còn thiếu trong báo cáo hôm qua, tối đa một lần mỗi ngày.', def: 'false' },
  { key: 'hcns_quality_notify_at', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Giờ nhắc riêng từng người', help: 'Chỉ dùng khi bật nhắc riêng. Dạng giờ:phút.', def: '08:30' },
  { key: 'hcns_weekly_run_at', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Giờ tóm tắt tuần (thứ Sáu)', help: 'Gom số liệu tuần và nhờ AI viết tóm tắt. Dạng giờ:phút.', def: '17:00' },
  { key: 'hcns_weekly_brief_at', kind: 'text', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Giờ gửi bản tuần cho trưởng phòng (thứ Sáu)', help: 'Tối đa 3 người cần quan tâm nhất của phòng, kèm gợi ý trao đổi, hỗ trợ hoặc ghi nhận. Không gửi Ban giám đốc. Dạng giờ:phút.', def: '17:15' },
  { key: 'hcns_weekly_late_days', kind: 'number', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Cảnh báo đến sau mốc giờ từ số ngày', help: 'Trong một tuần, đến sau mốc chốt giờ vào làm từ số ngày này trở lên thì có cảnh báo.', def: '3', unit: 'ngày', min: 1, int: true },
  { key: 'hcns_weekly_missing_reports', kind: 'number', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Cảnh báo không nộp báo cáo từ số ngày', help: 'Trong một tuần, không nộp báo cáo ngày từ số ngày này trở lên thì có cảnh báo.', def: '2', unit: 'ngày', min: 1, int: true },
  { key: 'hcns_weekly_low_score', kind: 'number', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Cảnh báo điểm báo cáo trung bình từ', help: 'Điểm trung bình các bản báo cáo trong tuần từ mức này trở xuống (ít nhất 2 bản) thì có cảnh báo.', def: '2', min: 1, int: true },
  { key: 'hcns_review_guide_item_id', kind: 'number', cat: 'thong-bao', group: 'Trợ lý HCNS: chấm báo cáo và tóm tắt tuần', title: 'Tài liệu hướng dẫn phiếu đánh giá tháng', help: 'Mã một tài liệu trong kho tri thức (Huong_dan_phieu_thang) mô tả cách lập phiếu tổng hợp và viết quan sát. Để 0 nếu chưa có.', def: '0', min: 0, int: true },
  // ---- Kênh thông báo ra ngoài (email, Zalo): mọi kênh và quy tắc mặc định TẮT. Mật khẩu/token nhập ở panel "Kênh thông báo" (không lưu ở đây).
  off('thong-bao', 'Kênh thông báo: email', 'channel_email_enabled', 'Bật gửi email', 'Bật thì hệ thống gửi thư qua máy chủ SMTP bên dưới. Cần nhập máy chủ, địa chỉ gửi và mật khẩu (ở panel Kênh thông báo) trước khi gửi được. Dùng nút Gửi thử tới tôi để kiểm tra.'),
  { key: 'channel_email_host', kind: 'text', cat: 'thong-bao', group: 'Kênh thông báo: email', title: 'Máy chủ SMTP', help: 'Địa chỉ máy chủ gửi thư, ví dụ smtp.gmail.com. Lấy từ nhà cung cấp email của công ty.', def: '' },
  { key: 'channel_email_port', kind: 'number', cat: 'thong-bao', group: 'Kênh thông báo: email', title: 'Cổng SMTP', help: 'Thường là 587 (STARTTLS) hoặc 465 (SSL). Cổng 465 tự dùng SSL.', def: '587', min: 1, int: true },
  off('thong-bao', 'Kênh thông báo: email', 'channel_email_secure', 'Dùng SSL ngay khi kết nối', 'Bật nếu nhà cung cấp yêu cầu SSL trực tiếp (thường là cổng 465). Cổng 587 để tắt.'),
  { key: 'channel_email_user', kind: 'text', cat: 'thong-bao', group: 'Kênh thông báo: email', title: 'Tài khoản SMTP', help: 'Tên đăng nhập máy chủ thư, thường là địa chỉ email. Mật khẩu nhập ở panel Kênh thông báo, được mã hóa.', def: '' },
  { key: 'channel_email_from', kind: 'text', cat: 'thong-bao', group: 'Kênh thông báo: email', title: 'Địa chỉ gửi', help: 'Hiện ở ô người gửi, ví dụ Memorable <no-reply@congty.vn>.', def: '' },
  off('thong-bao', 'Kênh thông báo: Zalo', 'channel_zalo_enabled', 'Bật gửi Zalo', 'Bật thì hệ thống gửi tin tới địa chỉ Zalo bên dưới. Người nhận cần điền Mã Zalo trong hồ sơ của mình.'),
  { key: 'channel_zalo_url', kind: 'text', cat: 'thong-bao', group: 'Kênh thông báo: Zalo', title: 'Địa chỉ gửi Zalo', help: 'Địa chỉ https của Zalo OA hoặc cổng trung gian nhận yêu cầu POST dạng JSON gồm to, subject, text, link. Token nhập ở panel Kênh thông báo.', def: '' },
  off('thong-bao', 'Kênh thông báo: quy tắc gửi', 'channel_rule_weekly', 'Gửi Bản tin tuần cho Giám đốc', 'Mỗi sáng thứ Hai từ 8 giờ, gửi Giám đốc bản tin tuần dạng văn bản gọn kèm liên kết. Không dùng AI. Mỗi tuần chỉ gửi một lần.'),
  off('thong-bao', 'Kênh thông báo: quy tắc gửi', 'channel_rule_urgent', 'Gửi cảnh báo khẩn cho quản trị viên', 'Gửi mọi quản trị viên khi có sự cố nghiêm trọng, ngân sách AI hết 100%, sao lưu lỗi, AI bị ngắt, khóa tích hợp bất thường hoặc đăng nhập sai bất thường. Gửi cả trong giờ yên lặng.'),
  off('thong-bao', 'Kênh thông báo: quy tắc gửi', 'channel_rule_personal', 'Cho người dùng nhận thông báo qua email/Zalo', 'Bật thì mỗi người tự chọn trong hồ sơ của mình có nhận thông báo của mình qua email hoặc Zalo không. Mặc định mỗi người đều tắt.'),
  { key: 'channel_link_base', kind: 'text', cat: 'thong-bao', group: 'Kênh thông báo: quy tắc gửi', title: 'Địa chỉ web của Memorable', help: 'Dùng để gắn liên kết vào tin gửi, ví dụ https://kienthuc.traduoc.ai. Để trống thì tin không có liên kết.', def: '' },
  { key: 'channel_quiet_from', kind: 'text', cat: 'thong-bao', group: 'Kênh thông báo: giờ yên lặng và giới hạn', title: 'Giờ yên lặng bắt đầu', help: 'Dạng giờ:phút theo giờ Việt Nam. Trong giờ yên lặng chỉ cảnh báo khẩn được gửi; các tin khác bị bỏ qua (vẫn có trong chuông ứng dụng). Để trống hoặc hai mốc bằng nhau là không có giờ yên lặng.', def: '21:00' },
  { key: 'channel_quiet_to', kind: 'text', cat: 'thong-bao', group: 'Kênh thông báo: giờ yên lặng và giới hạn', title: 'Giờ yên lặng kết thúc', help: 'Dạng giờ:phút. Có thể qua nửa đêm, ví dụ 21:00 đến 07:00.', def: '07:00' },
  { key: 'channel_rate_per_hour', kind: 'number', cat: 'thong-bao', group: 'Kênh thông báo: giờ yên lặng và giới hạn', title: 'Số tin tối đa mỗi giờ', help: 'Mỗi kênh gửi tối đa chừng này tin trong một giờ, tránh gửi dồn khi có sự cố. Tin quá mức bị bỏ qua và ghi vào nhật ký.', def: '30', min: 1, int: true, unit: 'tin' },
  { key: 'channel_retry_max', kind: 'number', cat: 'thong-bao', group: 'Kênh thông báo: giờ yên lặng và giới hạn', title: 'Số lần thử gửi tối đa', help: 'Gửi lỗi tạm thời (mạng, máy chủ thư bận) thì thử lại đến số lần này, tối đa 5. Sai mật khẩu thì không thử lại.', def: '3', min: 1, int: true, unit: 'lần' },
  { key: 'backup_keep', kind: 'number', cat: 'bao-mat', group: 'Sao lưu và nhật ký an toàn', title: 'Số bản sao lưu giữ lại', help: 'Giữ bấy nhiêu bản mới nhất, bản cũ hơn tự xóa.', def: '14', unit: 'bản', min: 1, int: true },
  { key: 'login_log_retention_days', kind: 'number', cat: 'bao-mat', group: 'Sao lưu và nhật ký an toàn', title: 'Thời gian giữ nhật ký đăng nhập', help: 'Nhật ký đăng nhập cũ hơn số ngày này sẽ tự xóa. Tối thiểu 7 ngày.', def: '180', unit: 'ngày', min: 7, int: true },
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

/** Mô tả ngắn một dòng cho từng khóa: nhãn + một dòng, phần đầy đủ (`help`) nằm trong bong bóng (?). scripts/check-settings.cjs bắt buộc mỗi khóa hiện thành dòng phải có. */
export const SHORT: Record<string, string> = {
  ai_intent_llm: 'Tắt thì chỉ dùng bảng luật để hiểu ý.',
  ai_feature_ask_task: 'Làm theo lời dặn dài thay vì chỉ tra cứu.',
  ai_feature_ask_convo: 'Trả lời từ lịch sử đoạn chat, không cần dẫn tài liệu.',
  ai_feature_ask_intent: 'Cho phép gọi model nhỏ để hiểu câu khó.',
  ai_feature_file_chat_reconcile: 'Đối chiếu hai bảng công nợ gửi kèm, không tốn AI.',
  payroll_general_rates: 'Dùng tỷ lệ chung khi công ty chưa khai tỷ lệ riêng.',
  payroll_min_insured_days: 'Làm ít hơn số ngày này thì không trích bảo hiểm.',
  payroll_rates: 'Để trống thì dùng tỷ lệ bảo hiểm chung.',
  company_name: 'Tên đơn vị in đầu văn bản hành chính.',
  company_place: 'Địa danh ghi trước ngày tháng trên văn bản.',
  ai_persona_name: 'Tên trợ lý tự giới thiệu. Mặc định Trợ lý Trà Dược.',
  ai_persona_tone: 'Thân thiện, chuyên nghiệp hoặc ngắn gọn.',
  ai_persona_intro: 'Một hai câu nói sau lời chào. Trống thì dùng mặc định.',
  ai_persona_notes: 'Vài lời dặn công ty trợ lý luôn nhớ khi trả lời.',
  ai_clarify_company_type: 'Hỏi lại loại hình công ty khi chưa khai (mặc định tắt).',
  ai_general_all_levels: 'Mọi cấp được hỏi kiến thức chung (không đọc tài liệu công ty).',
  ai_reply_style_enabled: 'Câu trả lời theo kiểu hợp với phòng ban, chức danh của người hỏi.',
  ai_reply_style_map: 'Từ khóa phòng ban cho từng kiểu trả lời. Trống thì dùng mặc định.',
  ai_transcribe_long: 'Tắt thì bỏ qua tệp ghi âm dài.',
  ai_transcribe_short_sec: 'Dưới số giây này là ghi âm ngắn.',
  ai_enabled: 'Tắt thì mọi tính năng AI dừng ngay.',
  ai_monthly_budget_usd: 'Phải lớn hơn 0 thì AI mới chạy.',
  ai_daily_calls_per_user: 'Không tính việc chạy nền.',
  ai_paused_until: 'Hệ thống tự đặt khi tài khoản AI hết hạn mức.',
  ai_agent_turn_max_usd: 'Vượt mức thì Agent trả lời ngay. 0 là không giới hạn.',
  ai_feature_ask: 'Trả lời từ tài liệu công ty đã duyệt.',
  screening_max_usd_per_doc: 'Mức chi tối đa cho phiếu sàng lọc của một tài liệu.',
  screening_max_usd_per_day: 'Mức chi tối đa cho phiếu sàng lọc mỗi ngày.',
  screening_web: 'Cho AI đối chiếu luật trên Internet khi sàng lọc.',
  screening_enabled: 'Bật phiếu sàng lọc của AI cho tài liệu chờ duyệt.',
  ai_feature_review_screen: 'Bật tắt riêng tính năng sàng lọc tài liệu.',
  ai_feature_module_audience: 'Bật tắt riêng việc AI gợi ý đối tượng module.',
  ai_feature_ask_general: 'Trả lời bằng kiến thức chung, không gửi tài liệu.',
  ai_feature_ask_hybrid: 'Ưu tiên tài liệu công ty, bổ sung kiến thức chung.',
  ai_feature_compare: 'Đối chiếu 2 đến 5 tài liệu.',
  ai_general_min_level: 'Người dưới cấp này chỉ hỏi trong tài liệu.',
  ai_ask_effort: 'Càng cao càng kỹ, nhưng chậm và tốn hơn.',
  ai_ask_rewrite: 'Viết lại câu hỏi ngắn thành câu đủ ý.',
  ai_answer_cache: 'Hỏi lại đúng câu cũ thì trả lại câu đã nhớ.',
  ai_answer_cache_days: 'Hết số ngày này câu đã nhớ bị bỏ.',
  ai_feature_ask_rewrite: 'Công tắc gọi AI của việc hiểu câu nối tiếp.',
  ai_feature_agent: 'Tạo và chat với Agent cá nhân.',
  ai_feature_agent_automation: 'Tắt thì mọi quy tắc tự động tạm dừng.',
  ai_feature_compose: 'Soạn kế hoạch, báo cáo ngay trong chat.',
  ai_feature_agent_actions: 'Việc gửi đi chỉ thành đề xuất chờ duyệt.',
  ai_agents_per_user: 'Đạt mức này phải xóa bớt mới tạo thêm.',
  ai_agent_final_pass: 'Soạn lại khi bản nháp có vẻ chưa ổn.',
  ai_agent_final_effort: 'Chỉ có tác dụng khi bật việc soát lại.',
  ai_memory_enabled: 'Agent nhớ sở thích và việc dang dở.',
  ai_feature_agent_notebook: 'Trợ lý ghi vài trang ngắn về người dùng.',
  ai_feature_chat_memory: 'Tắt thì không có ký ức mới.',
  ai_chat_summary_min_messages: 'Hội thoại ngắn hơn thì không tóm tắt.',
  ai_memory_max_per_user: 'Vượt mức thì bỏ ký ức cũ nhất. 0 là không giới hạn.',
  ai_feature_suggest: 'AI gợi ý khi đang soạn bài.',
  ai_feature_duplicates: 'Tìm bài trùng trước khi tạo bài mới.',
  ai_feature_prompt_test: 'Chạy thử câu lệnh với dữ liệu mẫu.',
  ai_feature_prompt_judge: 'Đối chiếu kết quả với tiêu chí của câu lệnh.',
  ai_feature_incident_explain: 'Tắt thì dùng bản tóm tắt dựng sẵn.',
  ai_feature_fill_template: 'Đặt tên và nhãn cho từng chỗ cần điền.',
  ai_feature_fill_extract: 'Đọc thông tin dán vào để điền mẫu.',
  ai_feature_prompt_import: 'AI giúp tách mẫu câu hỏi khi nhập từ tệp.',
  ai_feature_rule_import: 'AI giúp tách quy tắc khi nhập từ tệp.',
  ai_feature_fill_quick: 'Điền mẫu đính kèm ngay trong chat.',
  ai_feature_fill_profile_scan: 'Đọc ảnh căn cước, ảnh không được lưu.',
  ai_feature_exec_advisor: 'Đề xuất việc cho Giám đốc từ số liệu.',
  ai_feature_exec_advisor_ask: 'Giám đốc hỏi về số liệu Luồng tri thức.',
  ai_feature_exec_morning: 'Chọn 1 đến 2 việc quan trọng mỗi sáng.',
  ai_feature_capture_questions: 'Gợi ý câu hỏi phỏng vấn người lâu năm.',
  ai_feature_capture_draft: 'Soạn nháp quy trình từ câu trả lời.',
  ai_feature_deep_research: 'Chạy nền vài phút rồi viết báo cáo có nguồn.',
  research_max_cost_usd: 'Chạm mức này thì báo cáo dừng.',
  research_max_steps: 'Càng nhiều bước càng kỹ nhưng tốn hơn.',
  research_daily_per_user: 'Tính trong 24 giờ gần nhất.',
  ai_feature_field_experience: 'AI soạn hướng dẫn nháp từ lời kể của công nhân.',
  ai_feature_onboarding_quiz: 'Soạn 3 câu trắc nghiệm cho mỗi tài liệu.',
  exec_advisor_weekly: 'Chạy nền sáng thứ Hai, báo khi có đề xuất.',
  ai_source_policy_default: 'Dùng khi người hỏi không chọn nguồn.',
  ai_feature_embed: 'Tắt thì đoạn mới chỉ tìm theo từ khóa.',
  ai_feature_embed_query: 'Tắt thì câu hỏi chỉ tìm theo từ khóa.',
  ai_rag_expansion: 'Thêm cách nói khác của câu hỏi trước khi tìm.',
  ai_feature_rag_expand: 'Công tắc gọi AI của việc mở rộng câu hỏi.',
  ai_rag_rerank: 'Chính xác hơn nhưng thêm một lượt gọi AI.',
  ai_rag_scope_routing: 'Chỉ tìm trong kho đúng chủ đề, không tốn tiền.',
  ai_feature_rag_rerank: 'Công tắc gọi AI của việc chấm lại.',
  ai_rag_tag_expansion: 'Xét thêm tài liệu cùng thẻ hoặc thẻ đi cùng.',
  ai_feature_gap_drafts: 'Sáng thứ Hai soạn nháp cho chỗ còn thiếu.',
  gap_drafts_max_per_run: 'Từ 1 đến 10 tài liệu.',
  ai_feature_knowledge_modules: 'Chia tài liệu xuất bản thành phần kiến thức nhỏ.',
  ai_feature_knowledge_verify: 'Mỗi đêm soát phần kiến thức hay được dùng.',
  knowledge_verify_max_usd_per_night: 'Chạm mức này thì dừng, để đêm sau.',
  ai_feature_knowledge_memory: 'Mỗi tuần tóm tắt từng kho kiến thức.',
  knowledge_memory_max_usd: 'Mỗi tuần một lần, chạm mức này thì dừng.',
  knowledge_modules_max_usd_per_doc: 'Chạm mức này thì dừng, giữ phần đã chia.',
  module_audience_auto: 'Tắt thì không tự gợi ý quyền xem sau khi chia module.',
  module_audience_max_usd_per_day: 'Chạm mức này thì dừng đến hết ngày.',
  ai_feature_web_search: 'Chỉ gửi câu hỏi, không gửi tài liệu nội bộ.',
  ai_web_scope_default: 'Giới hạn trang AI được dùng làm nguồn.',
  ai_web_auto_learn: 'Tắt thì chỉ học khi bấm Hữu ích.',
  ai_feature_web_learn: 'Tắt thì không học thêm câu trả lời nào.',
  ai_web_learn_min_level: 'Mức Cao cần nguồn chính thống, nhiều trang xác nhận.',
  ai_web_learned_days: 'Tin tức và giá cả có thể ngắn hơn.',
  ai_web_hide_after_unhelpful: 'Chưa đúng phải nhiều hơn hữu ích mới ẩn.',
  ai_auto_tag: 'Gắn nhóm kiến thức và chủ đề khi duyệt.',
  ai_feature_auto_tag: 'Công tắc gọi AI của việc gắn thẻ.',
  ai_auto_create_tags: 'Tắt thì AI chỉ dùng thẻ đã có.',
  ai_max_tags_per_item: 'Tính cả thẻ do người gắn.',
  ai_max_new_tags_per_item: '0 là AI không tạo thẻ mới.',
  ai_auto_ingest: 'Đọc và ghi nhớ ở nền ngay sau khi tải lên.',
  ai_feature_ingest_ocr: 'Dùng AI nhìn ảnh để lấy chữ.',
  ai_ocr_double_check: 'Tắt thì không bao giờ soát lại lần hai.',
  ai_ocr_proofread: 'Tự động: chỉ soát khi còn chỗ chưa chắc.',
  ai_local_first: 'Công cụ có sẵn làm trước, chưa chắc mới hỏi AI.',
  ai_ingest_max_usd_per_doc: 'Chạm mức này thì bỏ các bước AI còn lại.',
  ai_feature_ingest_enrich: 'Tóm tắt và rút dữ kiện chính sau khi đọc.',
  ai_feature_conflict_scan: 'Báo chỗ khác nhau với tài liệu liên quan.',
  ai_feature_drive_space: 'Tắt thì tệp vào lĩnh vực Chưa phân loại.',
  ai_space_suggest_ai: 'Bật thì AI phân loại mọi tài liệu mới (trừ tài liệu Hạn chế).',
  ai_feature_ask_file: 'Gửi ảnh, PDF, Word, Excel kèm câu hỏi.',
  ai_feature_ask_file_read: 'Tắt thì ảnh và PDF quét bị bỏ qua.',
  ai_ask_file_double_check: 'Giảm sai số tiền, mã lỗi nhưng chậm hơn.',
  ai_feature_file_chat: 'AI xem ảnh, PDF, Word, Excel và ghi âm.',
  ai_feature_vision: 'AI nhìn trực tiếp vào tệp, không lưu lại.',
  ai_feature_vision_extract: 'Lưu chữ đọc được để tìm kiếm về sau.',
  ai_feature_transcribe: 'Dùng cho nút micro và tệp ghi âm.',
  ai_transcribe_double_check: 'Chính xác hơn nhưng tốn gấp đôi.',
  ai_feature_transcribe_merge: 'Tắt thì dùng bản chép đầu tiên.',
  ai_transcribe_max_minutes: 'Bản ghi dài hơn bị từ chối.',
  ai_transcribe_language: 'Dùng khi người dùng không chọn.',
  ai_feature_smart_import: 'AI soạn bản nháp, người dùng xem lại rồi tạo.',
  ai_feature_runbook_import: 'Tách tài liệu vận hành thành từng quy trình.',
  ai_conversation_retention_days: 'Xóa khi chạy dọn ở Bảo trì. 0 là giữ mãi.',
  ai_memory_retention_days: 'Ký ức không ghim, lâu không dùng. 0 là giữ mãi.',
  knowledge_signal_retention_days: 'Tín hiệu hỏi đáp và tìm kiếm. 0 là giữ mãi.',
  usage_event_retention_days: 'Lượt xem tài liệu và lượt dùng công cụ.',
  ai_call_log_retention_days: 'Luôn giữ ít nhất 90 ngày. 0 là giữ mãi.',
  automation_run_retention_days: 'Lượt chạy quy tắc tự động. 0 là giữ mãi.',
  agent_client_log_retention_days: 'Nhật ký các lượt gọi của Agent ngoài.',
  change_event_retention_days: 'Nhật ký sự kiện thay đổi của cổng tích hợp.',
  integration_export_retention_hours: 'Tệp xuất tự hết hạn và bị xóa.',
  admin_alert_budget_used_pct: 'Đi cùng ô dưới để báo chi phí vượt nhịp.',
  admin_alert_budget_month_pct: 'Ví dụ dùng 50% khi mới qua 40% tháng.',
  admin_alert_ai_error_pct: 'Tính trong 24 giờ qua.',
  admin_alert_ai_error_min_calls: 'Ít hơn thì chưa báo, tránh báo nhầm.',
  admin_alert_queue_stuck_hours: 'Tệp chờ lâu hơn thì báo hàng đợi kẹt.',
  admin_alert_failed_files: 'Báo để bấm đọc lại hàng loạt.',
  admin_alert_key_wide_scopes: 'Báo mỗi tuần để xem có thu hẹp được không.',
  admin_alert_key_expiry_days: 'Báo mỗi tuần để kịp đổi khóa.',
  admin_alert_integration_enabled: 'Khóa, webhook, việc tích hợp, tự động.',
  admin_alert_integration_error_pct: 'Tính trong 24 giờ qua.',
  admin_alert_integration_min_calls: 'Ít hơn thì chưa báo.',
  admin_alert_integration_webhook_fails: 'Lần thất bại liên tiếp.',
  admin_alert_integration_job_fails: 'Số lần lỗi trong 24 giờ.',
  login_alert_enabled: 'Địa chỉ lạ, ngoài giờ, dò tài khoản.',
  login_alert_work_start: 'Giờ Việt Nam, 0 đến 23.',
  login_alert_work_end: 'Giờ Việt Nam, 1 đến 24.',
  login_alert_multi_accounts: 'Trong 15 phút từ một địa chỉ.',
  orphan_inactive_days: 'Báo tài liệu chưa có người phụ trách mỗi tuần một lần.',
  inactive_user_days: 'Hiện ở trang Người chủ chốt của Giám đốc.',
  access_review_days: 'Quá hạn thì nhắc quản trị một lần.',
  stale_doc_days: 'Hỏi chủ tài liệu còn cần không.',
  stale_doc_reply_days: 'Quá hạn thì đề xuất lưu trữ.',
  stale_doc_auto_archive: 'Tắt thì chỉ đề xuất, không tự lưu trữ.',
  incident_approval_due_days: 'Quá hạn thì đánh dấu trong danh sách cần duyệt.',
  release_stage: 'Phạm vi tính năng CEO và người dùng thấy.',
  ai_data_policy_approved: 'Chưa bật thì AI không chạy.',
  backup_enabled: 'Cần công cụ sao lưu trên máy chủ.',
  hrm_sync_enabled: 'Chỉ đọc từ HRM, không sửa gì bên HRM.',
  hcns_core_enabled: 'Cần kết nối HRM, không dùng AI.',
  hcns_headcount_cutoff: 'Dạng giờ:phút, ví dụ 08:15.',
  hcns_headcount_run_at: 'Nên sau mốc chốt ít nhất 1 phút.',
  hcns_headcount_until: 'HRM lỗi thì thử lại đến giờ này.',
  hcns_reminder_run_at: 'Chỉ nhắc người chưa nộp, ngày làm việc.',
  hcns_reminder_until: 'Quá giờ này không nhắc bù nữa.',
  hcns_snapshot_run_at: 'Lưu làm bằng chứng cho phiếu tháng.',
  hcns_recipients: 'Mỗi dòng một mã nhân viên hoặc email.',
  hcns_executive_departments: 'Chỉ nhận số liệu quân số, không có tên.',
  hcns_report_exempt_departments: 'Người ở đây không bị nhắc nộp báo cáo.',
  hcns_channels: 'Thông báo trong HRM và thư điện tử.',
  hcns_snapshot_retention_days: 'Tối thiểu 30 ngày.',
  hcns_policy_item_ids: 'Mỗi dòng một mã tài liệu trong kho.',
  hcns_grading_item_id: 'Khóa cũ, chỉ dự phòng.',
  ai_feature_hcns_quality: 'Chỉ báo cáo mơ hồ mới gửi AI.',
  ai_feature_hcns_weekly: 'Thứ Sáu AI viết tóm tắt từng người.',
  ai_feature_hcns_absence: 'AI chỉ phân loại lý do chưa chấm công viết tự do.',
  ai_feature_hcns_week_plan: 'AI chỉ nhận mục tiêu tuần rõ hay mơ hồ và đối chiếu với báo cáo, đã ẩn danh.',
  ai_feature_hcns_month_review: 'AI chỉ viết phần quan sát có trích dẫn ngày, không chấm điểm.',
  hcns_ai_monthly_usd: 'Vượt thì phần AI dừng, phần đếm vẫn chạy.',
  hcns_quality_run_at: 'Sau bản chụp 23:00.',
  hcns_quality_late_run_at: 'Chấm bù báo cáo nộp muộn, trước 8h15.',
  hcns_quality_flag_max_score: 'Điểm này trở xuống thì liệt kê cần bổ sung.',
  hcns_quality_ai_clear: 'Gửi AI cả báo cáo rõ ràng, tốn hơn.',
  hcns_quality_notify_employee: 'Nhắc riêng từng người, bật sau thí điểm.',
  hcns_quality_notify_at: 'Chỉ dùng khi bật nhắc riêng.',
  hcns_weekly_run_at: 'Thứ Sáu, gom số liệu và tóm tắt tuần.',
  hcns_weekly_brief_at: 'Thứ Sáu, bản gửi trưởng phòng.',
  hcns_weekly_late_days: 'Số ngày đến muộn trong tuần để cảnh báo.',
  hcns_weekly_missing_reports: 'Số ngày không nộp báo cáo để cảnh báo.',
  hcns_weekly_low_score: 'Điểm trung bình trở xuống thì cảnh báo.',
  hcns_review_guide_item_id: 'Để 0 nếu chưa có.',
  channel_email_enabled: 'Tắt thì không gửi email nào.',
  channel_email_host: 'Ví dụ smtp.gmail.com.',
  channel_email_port: 'Thường là 587 hoặc 465.',
  channel_email_secure: 'Bật khi nhà cung cấp yêu cầu SSL.',
  channel_email_user: 'Mật khẩu nhập ở panel bên dưới.',
  channel_email_from: 'Hiện ở ô người gửi.',
  channel_zalo_enabled: 'Tắt thì không gửi Zalo nào.',
  channel_zalo_url: 'Địa chỉ https của Zalo OA hoặc cổng trung gian.',
  channel_rule_weekly: 'Sáng thứ Hai, mỗi tuần một lần.',
  channel_rule_urgent: 'Sự cố nghiêm trọng, sao lưu lỗi, ngân sách AI hết.',
  channel_rule_personal: 'Mỗi người tự chọn trong hồ sơ của mình.',
  channel_link_base: 'Gắn liên kết vào tin gửi.',
  channel_quiet_from: 'Chỉ cảnh báo khẩn được gửi lúc này.',
  channel_quiet_to: 'Có thể qua nửa đêm.',
  channel_rate_per_hour: 'Quá mức thì bỏ qua và ghi nhật ký.',
  channel_retry_max: 'Sai mật khẩu thì không thử lại.',
  backup_keep: 'Bản cũ hơn tự xóa.',
  login_log_retention_days: 'Tối thiểu 7 ngày.',
  secret_allowlist: 'Không bị coi là bí mật khi quét.',
  integration_enabled: 'Tắt thì mọi yêu cầu tích hợp dừng ngay.',
  integration_webhooks_enabled: 'Đăng ký và gửi thông báo ra hệ thống đối tác.',
  integration_expose_owner_names: 'Chỉ hiện họ tên, không hiện email hay số điện thoại.',
  integration_rate_read_per_min: 'Số lượt đọc tối đa mỗi khóa.',
  integration_quota_per_day: 'Khi khóa không đặt hạn mức riêng.',
  integration_job_max_rows: 'Trần cho một việc xuất hoặc nhập hàng loạt.',
  integration_export_mb_per_day: 'Vượt mức thì khóa không tạo thêm bản xuất.',
  integration_download_mb_per_day: 'Gồm tệp đính kèm và bản xuất.',
  integration_upload_mb_per_day: 'Tệp đính kèm nạp qua cổng tích hợp.',
  integration_auth_fail_limit: 'Vượt trong 10 phút thì chặn IP tạm 15 phút.',
}

/** Khóa của Trợ lý HCNS: cấu hình thật nay ở hồ sơ Agent HCNS (Phòng Agent); ẩn khỏi trang Cài đặt nhưng vẫn khai báo (máy chủ còn đọc làm giá trị dự phòng). */
export const HCNS_MOVED = /^(hcns_|ai_feature_hcns_)/
export const SETTINGS: SettingDef[] = RAW.map((d) => {
  const x = SHORT[d.key] ? { ...d, short: SHORT[d.key] } : d
  return HCNS_MOVED.test(d.key) ? { ...x, managed: true } : x
})

/** Tác vụ bảo trì: dùng chung cho thẻ ở mục Bảo trì và ô tìm kiếm. */
export const MAINT_TASKS = [
  { id: 'job.freshness', title: 'Kiểm tra lại định kỳ', short: 'Nhắc chủ bài và đánh dấu bài quá hạn.', desc: 'Nhắc chủ bài 14 ngày trước hạn rà soát, chuyển bài quá hạn sang trạng thái Quá hạn, báo kiểm duyệt viên khi quá hạn trên 30 ngày.' },
  { id: 'job.purge_conversations', title: 'Xóa hội thoại và ký ức quá hạn', short: 'Xóa dữ liệu cũ hơn thời hạn lưu.', desc: 'Xóa hội thoại với Agent không hoạt động quá thời hạn lưu, cùng ký ức không ghim lâu không dùng. Cũng dọn nhật ký lượt xem, gọi AI, quy tắc tự động và Agent ngoài quá thời hạn lưu.' },
  { id: 'job.verify_files', title: 'Kiểm tra toàn vẹn kho tệp', short: 'Chỉ báo tệp thiếu, hỏng hoặc mồ côi.', desc: 'Đối chiếu mã băm và dung lượng từng tệp, báo tệp thiếu, hỏng hoặc mồ côi. Tối đa 5000 tệp mỗi lần. Chỉ báo cáo, không sửa hay xóa.' },
  { id: 'job.reindex_knowledge', title: 'Đọc và ghi nhớ lại tri thức', short: 'Xếp hàng đọc lại tệp ở nền.', desc: 'Xếp hàng đọc lại tệp ở nền. Cần bộ xử lý nền bật trên máy chủ.' },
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
    short: description && description.split(/\s+/).length <= 12 ? description : undefined,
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

export interface SearchHit { cat: CatId; group: string; key: string; title: string; help: string; short?: string }

export function searchAll(defs: SettingDef[], query: string): SearchHit[] {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const all: SearchHit[] = [
    ...defs.filter((d) => !d.managed).map((d) => ({ cat: d.cat, group: d.group, key: d.key, title: d.title, help: d.help, short: d.short })),
    { cat: 'tro-ly-ai' as CatId, group: 'Nhà cung cấp', key: 'ai_providers', title: 'Nhà cung cấp AI (Gemini, Claude, OpenAI)', help: 'Dán khóa, kiểm tra kết nối, chọn việc nào dùng nhà cung cấp nào, dự phòng.', short: 'Khóa kết nối và việc nào dùng nhà cung cấp nào.' },
    { cat: 'tro-ly-ai' as CatId, group: 'Đọc to', key: 'tts_panel', title: 'Đọc to bằng giọng AI (FPT)', help: 'Dán khóa FPT AI Marketplace hoặc FPT.AI, chọn mô hình, giọng và tốc độ đọc, nghe thử.', short: 'Giọng đọc tiếng Việt tự nhiên cho nút Nghe đọc.' },
    ...MAINT_TASKS.map((t) => ({ cat: 'bao-tri' as CatId, group: 'Tác vụ', key: t.id, title: t.title, help: t.desc, short: t.short })),
  ]
  const scored = all.map((h) => {
    const title = normalize(h.title); const text = `${title} ${normalize(h.help)} ${h.key.toLowerCase()}`
    return { h, ok: words.every((w) => text.includes(w)), inTitle: words.every((w) => title.includes(w)) }
  }).filter((x) => x.ok)
  return [...scored.filter((x) => x.inTitle), ...scored.filter((x) => !x.inTitle)].map((x) => x.h)
}
