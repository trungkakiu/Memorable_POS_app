// Nhấn mạnh tất định cho câu trả lời của trợ lý (không gọi AI, 21/11/2026):
// - in đậm con số kèm đơn vị (60–70°C, 4 giờ, ≤ 8.5%, 200.000 đồng…) khi câu trả lời còn ít chữ đậm;
// - in nghiêng tên tài liệu nguồn khi chúng xuất hiện nguyên văn.
// Chỉ biến đổi phần chữ thường: bỏ qua đoạn đã có **…**, *…*, `…`, liên kết [..](..) và mã nguồn [doc:N].

const PROTECT = /(\*\*[^*]+\*\*|\*[^*\n]+\*|_[^_\n]+_|`[^`]+`|\[[^\]]*\]\([^)]*\)|\[doc:\d+\])/g
const UNIT = '(?:%|°C|°|giờ|phút|giây|ngày|tuần|tháng|năm|kg|g|mg|ml|lít|l|m|cm|mm|đồng|đ|VNĐ|vnđ|triệu|tỷ|nghìn|người|bước|lần|ca|mẫu|khay|túi|hộp)'
const NUM_UNIT = new RegExp(`(?<![\\p{L}\\d*])((?:[≤≥<>]\\s?)?\\d+(?:[.,]\\d+)*(?:\\s?[–-]\\s?\\d+(?:[.,]\\d+)*)?\\s?${UNIT})(?![\\p{L}\\d*])`, 'gu')

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function emphasize(text: string, titles: string[] = []): string {
  if (!text) return text || ''
  const boldCount = (text.match(/\*\*[^*]+\*\*/g) || []).length
  const parts = text.split(PROTECT)
  let added = 0
  const maxBold = Math.max(0, 4 - boldCount)
  const ts = [...new Set(titles.map((t) => String(t || '').trim()).filter((t) => t.length >= 6))].sort((a, b) => b.length - a.length).slice(0, 8)
  return parts.map((p, i) => {
    if (i % 2 === 1) return p // phần đã định dạng, giữ nguyên
    let s = p
    for (const t of ts) s = s.replace(new RegExp(`(?<![\\p{L}*])${escapeRe(t)}(?![\\p{L}*])`, 'giu'), (m) => `*${m}*`)
    if (added < maxBold) {
      s = s.replace(NUM_UNIT, (m) => {
        if (added >= maxBold) return m
        added++
        return `**${m.trim()}**`
      })
    }
    return s
  }).join('')
}
