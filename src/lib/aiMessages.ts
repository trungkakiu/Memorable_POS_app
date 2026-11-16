// Dịch các thông báo tiếng Anh / mã nội bộ từ máy chủ (đọc tệp, lập chỉ mục AI) thành câu tiếng Việt dễ hiểu.
// Ánh xạ theo mẫu; câu lạ vẫn giữ nguyên ở phần "chi tiết kỹ thuật" (chỉ Admin thấy).

const FEATURE: Record<string, string> = {
  ingest_ocr: 'đọc chữ trong ảnh và tệp PDF quét', ingest_enrich: 'tóm tắt và gắn thẻ tài liệu', ask: 'hỏi đáp', embed: 'tìm theo nghĩa', transcribe: 'chép lời ghi âm',
  fill: 'điền giấy tờ', compare: 'so sánh tài liệu', suggest: 'gợi ý', web_ask: 'hỏi có tra Internet',
}

/** Lý do gốc → tiếng Việt. */
function reason(r: string): string {
  const t = r.trim().replace(/[.\s]+$/, '')
  let m: RegExpMatchArray | null
  if (/AI is not configured|AI_KEY is missing/i.test(t)) return 'AI chưa được cài khóa kết nối (nhờ quản trị viên cài đặt)'
  if (/AI features? (are|is) turned off/i.test(t)) return 'tính năng AI đang tắt trong Cài đặt'
  if ((m = t.match(/AI feature "([^"]+)" is turned off/i))) return `tính năng AI “${FEATURE[m[1]] ?? m[1].replace(/_/g, ' ')}” đang tắt trong Cài đặt`
  if (/rate limit/i.test(t)) return 'nhà cung cấp AI đang giới hạn lượt gọi, hãy thử lại sau ít phút'
  if (/not in the expected format/i.test(t)) return 'AI trả lời sai khuôn dạng, hãy thử lại'
  if (/insufficient|credit|quota/i.test(t)) return 'tài khoản AI đã hết hạn mức'
  if (/timed? ?out|timeout/i.test(t)) return 'AI trả lời quá chậm, hãy thử lại'
  return t
}

/** Một thông báo (có thể ghép nhiều câu) → danh sách câu tiếng Việt. */
export function viLines(msg: string | null | undefined): string[] {
  if (!msg) return []
  const out: string[] = []
  // Tách các câu bị nối bằng khoảng trắng: "Semantic index unavailable: … Summary unavailable: …"
  const parts = msg.split(/\s+(?=(?:Semantic index|Summary|Conflict check) unavailable:|\d+ part\(s\) contain)/)
  for (const p0 of parts) {
    const p = p0.trim(); let m: RegExpMatchArray | null
    if ((m = p.match(/^Semantic index unavailable:\s*(.*)$/s))) out.push(`Chưa lập được chỉ mục tìm theo nghĩa: ${reason(m[1])}.`)
    else if ((m = p.match(/^Summary unavailable:\s*(.*)$/s))) out.push(`Chưa tóm tắt được: ${reason(m[1])}.`)
    else if ((m = p.match(/^Conflict check unavailable:\s*(.*)$/s))) out.push(`Chưa kiểm tra mâu thuẫn được: ${reason(m[1])}.`)
    else if ((m = p.match(/^(\d+) part\(s\) contain secrets/i))) out.push(`${m[1]} đoạn có thông tin bí mật nên không dùng để AI trả lời.`)
    else if ((m = p.match(/^\.?(\w+) files? cannot be read/i))) out.push(`Chưa đọc được tệp .${m[1]} (định dạng này chưa được hỗ trợ).`)
    else if (/^Restricted item/i.test(p)) out.push('Tài liệu Hạn chế: đã chuyển sang chữ nhưng không đưa cho AI học.')
    else if (/^AI feature "[^"]+" is turned off/i.test(p) || /AI is not configured|AI features? (are|is) turned off|rate limit/i.test(p)) { const r = reason(p); out.push(`Không đọc được: ${r}.`) }
    else if (/^[\x00-\x7f]+$/.test(p) && /[a-z]{3}/i.test(p)) out.push('Không đọc được tệp này (chi tiết kỹ thuật dành cho quản trị viên).')
    else out.push(p)
  }
  // Bỏ câu trùng, giữ thứ tự
  return [...new Set(out)]
}

/** Gộp thành một đoạn ngắn. */
export const viMessage = (msg: string | null | undefined) => viLines(msg).join(' ')

/** Tên chế độ tìm kiếm trả về từ máy chủ. */
export const SEARCH_MODE: Record<string, string> = { hybrid: 'Kết hợp theo nghĩa và từ khóa', keyword: 'Chỉ theo từ khóa', semantic: 'Theo nghĩa' }

/** "text-embedding-3-small:1024" → mô tả tiếng Việt. Chi tiết gốc để dành cho Admin. */
export function embedModelLabel(raw: string | null | undefined): string {
  if (!raw) return 'Chưa bật tìm theo nghĩa'
  return 'Mô hình chuyển chữ thành vector (AI)'
}
