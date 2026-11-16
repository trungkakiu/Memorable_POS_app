// Khối trình bày trong câu trả lời hỏi đáp (backend: services/ai/blocks.js đã kiểm cứng)
export type AnsBlock =
  | { type: 'checklist'; title?: string; items: { text: string; note?: string }[] }
  | { type: 'steps'; title?: string; items: { text: string; detail?: string }[] }
  | { type: 'table'; title?: string; columns: string[]; rows: string[][] }
  | { type: 'facts'; title?: string; items: { label: string; value: string }[] }

/** Kiểm lại dữ liệu nhận từ máy chủ/sessionStorage: khối sai dạng thì bỏ, không làm vỡ giao diện. */
export function safeBlocks(raw: unknown): AnsBlock[] {
  if (!Array.isArray(raw)) return []
  const str = (v: unknown) => (typeof v === 'string' ? v : '')
  const out: AnsBlock[] = []
  for (const b of raw.slice(0, 2)) {
    if (!b || typeof b !== 'object') continue
    const x = b as Record<string, unknown>
    const title = str(x.title) || undefined
    const list = Array.isArray(x.items) ? (x.items as Record<string, unknown>[]).filter((i) => i && typeof i === 'object') : []
    if (x.type === 'checklist') { const items = list.filter((i) => str(i.text)).map((i) => ({ text: str(i.text), note: str(i.note) || undefined })); if (items.length) out.push({ type: 'checklist', title, items }) }
    else if (x.type === 'steps') { const items = list.filter((i) => str(i.text)).map((i) => ({ text: str(i.text), detail: str(i.detail) || undefined })); if (items.length) out.push({ type: 'steps', title, items }) }
    else if (x.type === 'facts') { const items = list.filter((i) => str(i.label) && str(i.value)).map((i) => ({ label: str(i.label), value: str(i.value) })); if (items.length) out.push({ type: 'facts', title, items }) }
    else if (x.type === 'table' && Array.isArray(x.columns) && Array.isArray(x.rows)) {
      const columns = (x.columns as unknown[]).map(str)
      const rows = (x.rows as unknown[]).filter(Array.isArray).map((r) => columns.map((_, i) => str((r as unknown[])[i])))
      if (columns.length >= 2 && rows.length) out.push({ type: 'table', title, columns, rows })
    }
  }
  return out
}

const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ')

/** Một khối dạng Markdown ('md': danh sách việc kiểu GitHub) hoặc văn bản thường ('text': ☐/☑). */
export function blockToMarkdown(b: AnsBlock, checked: Set<number> = new Set(), style: 'md' | 'text' = 'md'): string {
  const head = b.title ? (style === 'md' ? [`**${b.title}**`, ''] : [b.title]) : []
  if (b.type === 'checklist') {
    const rows = b.items.map((i, k) => {
      const mark = style === 'text' ? (checked.has(k) ? '☑' : '☐') : (checked.has(k) ? '- [x]' : '- [ ]')
      return `${mark} ${i.text}${i.note ? ` (${i.note})` : ''}`
    })
    return [...head, ...rows].join('\n')
  }
  if (b.type === 'steps') return [...head, ...b.items.map((i, k) => `${k + 1}. ${i.text}${i.detail ? ` — ${i.detail}` : ''}`)].join('\n')
  if (b.type === 'facts') return [...head, ...b.items.map((i) => (style === 'md' ? `- **${i.label}**: ${i.value}` : `${i.label}: ${i.value}`))].join('\n')
  return [...head, `| ${b.columns.map(cell).join(' | ')} |`, `| ${b.columns.map(() => '---').join(' | ')} |`, ...b.rows.map((r) => `| ${r.map(cell).join(' | ')} |`)].join('\n')
}

export const blocksToMarkdown = (blocks: AnsBlock[] | undefined) => safeBlocks(blocks).map((b) => blockToMarkdown(b)).join('\n\n')

/** Toàn bộ chữ trong các khối (để biết thứ tự các [doc:ID] đã trích). */
export const blocksText = (blocks: AnsBlock[] | undefined) => blocksToMarkdown(blocks)

// ---- Trạng thái tick của checklist: lưu theo (câu hỏi + nội dung khối), không dùng id tin nhắn vì id đặt lại mỗi lần mở trang
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return (h >>> 0).toString(36) }
export const checklistKey = (question: string | undefined, b: AnsBlock) => `memorable.tick.${hash(`${question || ''}|${blockToMarkdown(b)}`)}`
export function loadTicks(key: string, max: number): Set<number> {
  try { const v = JSON.parse(localStorage.getItem(key) || '[]'); return new Set((Array.isArray(v) ? v : []).filter((n) => Number.isInteger(n) && n >= 0 && n < max)) } catch { return new Set() }
}
export function saveTicks(key: string, ticks: Set<number>) {
  try { if (ticks.size) localStorage.setItem(key, JSON.stringify([...ticks])); else localStorage.removeItem(key) } catch { /* trình duyệt chặn lưu: vẫn dùng được trong phiên */ }
}
