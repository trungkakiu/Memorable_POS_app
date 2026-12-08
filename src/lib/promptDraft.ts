// Mẫu câu hỏi: luật nhỏ dùng cho trang soạn (PromptEditor), khớp máy chủ (utils/promptVars.js, services/prompts/promptImport.js).
import type { PromptVar } from './types'

// 21/11/2026: tên ô là mọi chữ trong {{ }} (có dấu, có khoảng trắng, tối đa 60 ký tự). Giống hệt Memorable-drive-merge/src/utils/promptVars.js.
export const VAR_SRC = '\\{\\{\\s*([^{}\\n]{1,60}?)\\s*\\}\\}'
export const varRe = () => new RegExp(VAR_SRC, 'g')
export const normName = (s: string) => String(s || '').replace(/\s+/g, ' ').trim()
/** Khóa so khớp: không phân biệt hoa thường, bỏ khoảng trắng thừa */
export const varKey = (s: string) => normName(s).toLowerCase()
export const extractVars = (content: string): string[] => {
  const seen = new Map<string, string>()
  for (const m of String(content || '').matchAll(varRe())) { const n = normName(m[1]); if (n && !seen.has(varKey(n))) seen.set(varKey(n), n) }
  return [...seen.values()]
}
/** Tên ô đã nhập có khớp ô nào đó (theo khóa) */
export const valOf = (values: Record<string, string>, name: string): string => {
  const k = varKey(name)
  for (const [n, v] of Object.entries(values)) if (varKey(n) === k && v?.trim()) return v.trim()
  return ''
}
/** Tên ô còn trống */
export const missingVars = (content: string, values: Record<string, string>): string[] => extractVars(content).filter((n) => !valOf(values, n))
/** "Tên khách hàng" thành ten_khach_hang (chữ không dấu, nối bằng gạch dưới) */
export const slugVar = (s: string) => {
  const r = s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40)
  return /^[a-z_]/.test(r) ? r : r ? `o_${r}` : ''
}
/** Dùng khi chưa điền ô: câu hỏi hoàn chỉnh, ô chưa điền hiện trong ngoặc vuông theo nhãn */
export const fillText = (content: string, values: Record<string, string>, label: (n: string) => string) =>
  content.replace(varRe(), (_all, n: string) => valOf(values, n) || `[${label(normName(n))}]`)

export interface VarInfo { label: string; example: string; long: boolean }
const HINTS: [RegExp, VarInfo][] = [
  [/^ten_khach|^khach/, { label: 'Tên khách hàng', example: 'Chị Lan', long: false }],
  [/^ten_nhan_vien|^nhan_vien/, { label: 'Tên nhân viên', example: 'Anh Hùng', long: false }],
  [/^ten_quy_trinh|^quy_trinh/, { label: 'Tên quy trình', example: 'Xuất kho thành phẩm', long: false }],
  [/^ten_san_pham|^san_pham/, { label: 'Tên sản phẩm', example: 'Trà atiso túi lọc', long: false }],
  [/^ten_/, { label: 'Tên', example: '', long: false }],
  [/^ngay|^han/, { label: 'Ngày', example: '21/11/2026', long: false }],
  [/^so_tien|^gia/, { label: 'Số tiền', example: '1.500.000 đồng', long: false }],
  [/^so_luong/, { label: 'Số lượng', example: '200 hộp', long: false }],
  [/^email/, { label: 'Địa chỉ email', example: 'khach@congty.vn', long: false }],
  [/^(so_)?dien_thoai|^sdt/, { label: 'Số điện thoại', example: '0903 000 111', long: false }],
  [/^bien_ban/, { label: 'Nội dung biên bản', example: 'Họp giao ban sáng 21/11…', long: true }],
  [/^ho_so/, { label: 'Hồ sơ cần kiểm tra', example: 'Phiếu xuất kho số 118…', long: true }],
  [/^van_de/, { label: 'Vấn đề cần xử lý', example: 'Nhận thiếu 2 gói trà', long: true }],
  [/^huong_xu_ly|^cach_xu_ly/, { label: 'Hướng xử lý', example: 'Gửi bù trong 2 ngày', long: true }],
  [/^noi_dung|^van_ban|^doan_van|^thu\b/, { label: 'Nội dung', example: '', long: true }],
  [/^yeu_cau/, { label: 'Yêu cầu', example: '', long: true }],
  [/^ghi_chu/, { label: 'Ghi chú', example: '', long: true }],
]
/** Gợi ý nhãn dễ hiểu và ví dụ từ tên ô (tên chưa quen thì dùng chính tên) */
export const hintFor = (name: string): VarInfo => {
  const ascii = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)
  const h = HINTS.find(([re]) => re.test(ascii ? name : slugVar(name)))
  if (h && ascii) return h[1]
  if (h) return { ...h[1], label: normName(name) } // tên có dấu hay khoảng trắng: nhãn là chính tên gốc
  const words = (ascii ? name.replace(/_+/g, ' ') : normName(name)).trim()
  return { label: words ? words.charAt(0).toUpperCase() + words.slice(1) : name, example: '', long: false }
}
/** Chỗ điền hay gặp: bấm là chèn */
export const COMMON_SLOTS = ['Tên khách hàng', 'Ngày', 'Nội dung', 'Số tiền', 'Tên nhân viên', 'Yêu cầu']

export const EX_SPLIT = '\n\n---\n\n'
export const splitEx = (s: string): [string, string] => { const [a = '', b = ''] = String(s || '').split(EX_SPLIT); return [a, b] }
export const joinEx = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(EX_SPLIT)

export interface PromptTpl { id: string; name: string; hint: string; title: string; content: string; when: string; exIn: string; exOut: string; note: string }
/** Ba mẫu prompt hoàn chỉnh (vai trò, nhiệm vụ, dữ liệu đầu vào, định dạng kết quả), cùng nội dung với tệp mẫu tải về: bấm là điền sẵn */
export const PROMPT_TEMPLATES: PromptTpl[] = [
  {
    id: "hop", name: "Tóm tắt biên bản họp", hint: "Vai thư ký, ý chính và việc cần làm", title: "Tóm tắt biên bản họp",
    content: "Vai trò: Bạn là thư ký của công ty sản xuất trà, viết ngắn gọn, dễ hiểu cho công nhân và quản lý.\n\nNhiệm vụ: tóm tắt biên bản họp dưới đây.\n1. Đọc kỹ biên bản.\n2. Nêu tối đa 5 ý chính.\n3. Liệt kê việc cần làm: ai làm, làm gì, hạn nào.\n4. Nếu thiếu người làm hoặc hạn, ghi \"chưa rõ\", không tự bịa.\n\nDữ liệu đầu vào:\nBiên bản họp:\n{{bien_ban}}\n\nĐịnh dạng kết quả:\nHai phần: \"Ý chính\" (gạch đầu dòng) và \"Việc cần làm\" (bảng 3 cột: Người làm, Việc, Hạn).",
    when: "Cần gửi nhanh kết quả cuộc họp cho mọi người",
    exIn: "bien_ban: Họp giao ban sáng 21/11. Kho báo thiếu 200 hộp trà túi lọc, bán hàng xin ưu tiên đơn đại lý Hòa Bình. Anh Hùng sẽ sửa máy sấy số 1 trước thứ Năm.",
    exOut: "Ý chính: 1. Kho thiếu 200 hộp trà túi lọc. 2. Ưu tiên đơn đại lý Hòa Bình. 3. Máy sấy số 1 cần sửa.\nViệc cần làm: Anh Hùng | Sửa máy sấy số 1 | Thứ Năm.",
    note: "Không dán biên bản có thông tin lương hoặc hợp đồng mật.",
  },
  {
    id: "email", name: "Soạn email trả lời khách", hint: "Vai nhân viên chăm sóc khách", title: "Soạn email trả lời khách",
    content: "Vai trò: Bạn là nhân viên chăm sóc khách hàng của Trà Dược Việt Nam, lịch sự và chân thành.\n\nNhiệm vụ: soạn email trả lời khách.\n1. Chào khách bằng tên.\n2. Xin lỗi ngắn gọn nếu lỗi do công ty.\n3. Nêu hướng xử lý và thời hạn.\n4. Cảm ơn và ghi số hotline của công ty.\nKhông hứa điều gì ngoài hướng xử lý đã cho.\n\nDữ liệu đầu vào:\nTên khách: {{ten_khach}}\nVấn đề khách nêu: {{van_de}}\nHướng xử lý của công ty: {{huong_xu_ly}}\n\nĐịnh dạng kết quả:\nEmail có dòng tiêu đề, dưới 120 chữ, gọi khách là anh/chị, xưng \"công ty\".",
    when: "Cần trả lời nhanh khiếu nại hoặc câu hỏi của khách",
    exIn: "ten_khach: Chị Lan\nvan_de: Nhận thiếu 2 gói trà atiso\nhuong_xu_ly: Gửi bù 2 gói trong 2 ngày, miễn phí vận chuyển",
    exOut: "Tiêu đề: Công ty gửi bù 2 gói trà atiso\nChào chị Lan, cảm ơn chị đã báo. Công ty xin lỗi vì đơn thiếu 2 gói trà atiso. Chúng tôi sẽ gửi bù trong 2 ngày, miễn phí vận chuyển...",
    note: "Đọc lại trước khi gửi, kiểm tra tên khách và số liệu.",
  },
  {
    id: "hoso", name: "Kiểm tra hồ sơ theo quy trình", hint: "Vai chuyên viên QC, đối chiếu từng bước", title: "Kiểm tra hồ sơ theo quy trình",
    content: "Vai trò: Bạn là chuyên viên QC, cẩn thận, chỉ dựa vào quy trình và hồ sơ được đưa.\n\nNhiệm vụ: đối chiếu hồ sơ với quy trình.\n1. Đọc các bước của quy trình.\n2. Với mỗi bước, kiểm tra hồ sơ đã có giấy tờ tương ứng chưa.\n3. Đánh dấu bước thiếu hoặc sai.\n4. Kết luận hồ sơ đạt hay chưa đạt.\n\nDữ liệu đầu vào:\nTên quy trình: {{ten_quy_trinh}}\nHồ sơ cần kiểm tra:\n{{ho_so}}\n\nĐịnh dạng kết quả:\nMỗi dòng một bước: Đạt, Thiếu hoặc Sai kèm lý do ngắn. Dòng cuối: \"Kết luận: ...\".",
    when: "Trước khi nộp hồ sơ lô hàng cho QC hoặc cơ quan quản lý",
    exIn: "ten_quy_trinh: Xuất kho thành phẩm\nho_so: Phiếu xuất kho số 118, biên bản kiểm tra ngoại quan, thiếu phiếu kiểm nghiệm.",
    exOut: "Bước 1 Lập phiếu xuất kho: Đạt.\nBước 2 Kiểm tra ngoại quan: Đạt.\nBước 3 Phiếu kiểm nghiệm: Thiếu.\nKết luận: Chưa đạt, bổ sung phiếu kiểm nghiệm.",
    note: "AI chỉ đối chiếu, người phụ trách vẫn phải kiểm tra lại.",
  },
]
/** Các phần nên có trong một lời dặn cho AI: bấm để thêm tiêu đề phần vào cuối */
export const PARTS: { key: string; head: string; hint: string }[] = [
  { key: 'role', head: 'Vai trò:', hint: 'AI đóng vai ai, ví dụ "Bạn là thư ký công ty"' },
  { key: 'task', head: 'Nhiệm vụ:', hint: 'Việc AI phải làm, viết từng bước ngắn' },
  { key: 'input', head: 'Dữ liệu đầu vào:', hint: 'Thông tin người dùng đưa vào, chèn các ô điền ở đây' },
  { key: 'format', head: 'Định dạng kết quả:', hint: 'AI trả lời theo hình thức nào: gạch đầu dòng, bảng, dưới 120 chữ…' },
]

export interface PromptParsed {
  group: string; title: string; content: string; when: string; example_in: string; example_out: string; note: string
  variables: PromptVar[]; missing: { field: string; label: string }[]; notes: string[]; ready: boolean; space_id?: number; tag_ids?: number[]
}
export interface PromptParseResult { method: 'template' | 'rules'; source: string | null; cost_usd: number; prompts: PromptParsed[] }
