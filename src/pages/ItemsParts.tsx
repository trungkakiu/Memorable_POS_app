// Phần dùng chung giữa Danh sách tài liệu và Chi tiết tài liệu: một huy hiệu trạng thái gộp, dòng thẻ chữ nhạt.
import type { ItemRow, Tag } from '../lib/types'
import { STATUS_LABEL } from '../lib/format'

type Tone = 'ok' | 'warn' | 'bad' | 'gray' | 'info'
const STATUS_TONE_PLAIN: Record<string, Tone> = { draft: 'gray', pending: 'warn', approved: 'ok', overdue: 'bad', archived: 'gray' }

/** Một trạng thái duy nhất cho mỗi tài liệu: hạn kiểm tra (nếu sắp/quá hạn) đè lên "Đã duyệt"; bản chính thức thay "Đã duyệt". */
export function itemState(it: Pick<ItemRow, 'status' | 'freshness'>, official?: boolean): { label: string; tone: Tone } {
  if (it.status === 'approved') {
    if (it.freshness === 'overdue') return { label: 'Quá hạn kiểm tra', tone: 'bad' }
    if (it.freshness === 'due_soon') return { label: 'Sắp đến hạn kiểm tra', tone: 'warn' }
    if (official) return { label: 'Chính thống', tone: 'ok' }
  }
  return { label: STATUS_LABEL[it.status] || it.status, tone: STATUS_TONE_PLAIN[it.status] || 'gray' }
}

export function StateBadge({ label, tone, title }: { label: string; tone: Tone; title?: string }) {
  return <span className={`ls-state ${tone}`} title={title}><i aria-hidden />{label}</span>
}

/** Thẻ phân loại dạng chữ nhạt (không nền), nhóm kiến thức đứng trước */
export function tagText(tags?: Tag[], max = 3) {
  if (!tags?.length) return { text: '', all: '' }
  const sorted = [...tags].sort((a, b) => (a.kind === 'category' ? 0 : 1) - (b.kind === 'category' ? 0 : 1))
  const name = (t: Tag) => (t.kind === 'category' ? t.name : `#${t.name}`)
  const shown = sorted.slice(0, max).map(name).join(', ')
  return { text: sorted.length > max ? `${shown} +${sorted.length - max}` : shown, all: sorted.map(name).join(', ') }
}
