// Lời dặn (yêu cầu làm việc) khác câu hỏi tra cứu. Máy chủ mới là nơi quyết định (luật tất định ở backend);
// đây chỉ để biết độ dài được phép gửi: lời dặn tới 6000 ký tự, câu thường 500 (mở đầu) hoặc 2000 (nối tiếp).
export const TASK_MAX = 6000
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase()
const SIGNS = /^\s*(?:ban|em|anh|chi)\s+(?:la|se la|se dong vai)\b|^\s*(?:hay\s+)?dong vai\b|(?:^|\n)\s*[-*•#>\d.)\s]*(?:vai tro|nhiem vu|dinh dang (?:ket qua|dau ra|tra loi))\s*:/
/** Văn bản trông như lời dặn (nhận nhanh ở giao diện để không cắt ngắn nó). */
export const looksLikeTask = (t: string) => SIGNS.test(fold(t))
/** Số ký tự tối đa gửi lên máy chủ cho một câu. */
export const askLimit = (t: string, task: boolean, hasConv: boolean) => (task || looksLikeTask(t) ? TASK_MAX : hasConv ? 2000 : 500)
