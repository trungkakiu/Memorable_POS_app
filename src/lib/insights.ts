// Phát hiện tự động của màn hình Điều hành (GET /executive/insights): đổi số liệu thành câu ngắn và lời khuyên, sắp theo mức cần chú ý.
import { bytes, num } from './format'

export type InsightLevel = 'high' | 'medium' | 'low' | 'info' | 'none'
export interface SpaceRef { id: number; name: string }
export interface DocSample { id: number; title: string; space: SpaceRef | null; waiting_days?: number; overdue?: boolean; next_review_date?: string }
export interface GapSample { query: string; searches: number }
export interface SpaceUseSample { space: SpaceRef; documents: number; views: number }
export interface SpaceSizeSample { space: SpaceRef | null; bytes: number; files: number }

interface Block<S> { count: number; level: InsightLevel; samples: S[] }
export interface Insights {
  generated_at: string
  conflicts: Block<DocSample> | null
  duplicates: (Block<DocSample> & { documents: number }) | null
  overdue: (Block<DocSample> & { by_space: { space: SpaceRef | null; count: number }[] }) | null
  orphaned: Block<DocSample> | null
  search_gaps: Block<GapSample> | null
  little_used: Block<SpaceUseSample> | null
  storage: (Block<SpaceSizeSample> & { total_bytes: number; raw_bytes: number }) | null
  pending: (Block<DocSample> & { overdue: number }) | null
  read_errors: Block<DocSample> | null
}

export type InsightKey = Exclude<keyof Insights, 'generated_at'>
export interface SampleLine { key: string; text: string; note?: string; to?: string }
export interface Finding { key: InsightKey; level: InsightLevel; count: number; title: string; advice: string; detail?: string; samples: SampleLine[] }

const LEVEL_ORDER: InsightLevel[] = ['high', 'medium', 'low', 'info']

/** Tên ngắn của từng khối, dùng cho dòng "Không có vấn đề" */
export const INSIGHT_NAME: Record<InsightKey, string> = {
  conflicts: 'tài liệu mâu thuẫn', pending: 'tài liệu chờ duyệt', overdue: 'quá hạn kiểm tra lại', orphaned: 'tài liệu không người phụ trách', read_errors: 'tệp đọc lỗi',
  duplicates: 'tài liệu trùng', search_gaps: 'nội dung tìm mà chưa có', little_used: 'lĩnh vực ít dùng', storage: 'dung lượng lưu trữ',
}

const docLines = (samples: DocSample[], note?: (s: DocSample) => string | undefined): SampleLine[] =>
  samples.map((s) => ({ key: `d${s.id}`, text: s.title, note: [s.space?.name, note?.(s)].filter(Boolean).join(' · '), to: `/items/${s.id}` }))
const spaceTo = (s: SpaceRef | null) => (s ? `/kho-tri-thuc?kho=all&xem=ds&space_id=${s.id}` : undefined)

function build(key: InsightKey, d: Insights): Omit<Finding, 'key' | 'level' | 'count'> | null {
  switch (key) {
    case 'conflicts': {
      const b = d.conflicts!
      return { title: `${num(b.count)} tài liệu có thể mâu thuẫn với tài liệu khác`, advice: 'Nên giao chủ tài liệu đối chiếu và thống nhất một bản.', samples: docLines(b.samples) }
    }
    case 'pending': {
      const b = d.pending!
      return { title: `${num(b.count)} tài liệu đang chờ duyệt${b.overdue ? `, ${num(b.overdue)} bài quá hạn duyệt` : ''}`, advice: 'Nên nhắc người duyệt xử lý các bài chờ lâu nhất.', samples: docLines(b.samples, (s) => (s.waiting_days == null ? undefined : `chờ ${num(s.waiting_days)} ngày làm việc${s.overdue ? ', quá hạn' : ''}`)) }
    }
    case 'overdue': {
      const b = d.overdue!
      return {
        title: `${num(b.count)} tài liệu quá hạn kiểm tra lại`, advice: 'Nên nhắc chủ tài liệu xác nhận còn đúng hoặc cập nhật.',
        detail: b.by_space.map((x) => `${x.space?.name || 'Chưa có lĩnh vực'}: ${num(x.count)}`).join(' · '), samples: docLines(b.samples),
      }
    }
    case 'orphaned': {
      const b = d.orphaned!
      return { title: `${num(b.count)} tài liệu không còn người phụ trách`, advice: 'Nên giao người khác phụ trách các tài liệu này.', samples: docLines(b.samples) }
    }
    case 'read_errors': {
      const b = d.read_errors!
      return { title: `${num(b.count)} tệp đọc lỗi`, advice: 'Các tệp này chưa tìm kiếm và hỏi đáp được. Nên nhờ quản trị viên kiểm tra.', samples: docLines(b.samples) }
    }
    case 'duplicates': {
      const b = d.duplicates!
      return { title: `${num(b.count)} nhóm tệp trùng nội dung ở ${num(b.documents)} tài liệu`, advice: 'Nên giữ một bản và lưu trữ các bản còn lại.', samples: docLines(b.samples) }
    }
    case 'search_gaps': {
      const b = d.search_gaps!
      return { title: `${num(b.count)} nội dung người dùng tìm mà chưa có`, advice: 'Nên giao người viết thêm tài liệu cho các nội dung được tìm nhiều.', samples: b.samples.map((s) => ({ key: `q${s.query}`, text: s.query, note: `${num(s.searches)} lần tìm trong 30 ngày` })) }
    }
    case 'little_used': {
      const b = d.little_used!
      return { title: `${num(b.count)} lĩnh vực ít được dùng`, advice: 'Trong 90 ngày, số lượt xem ít hơn số tài liệu. Nên xem còn cần không hoặc giới thiệu lại.', samples: b.samples.map((s) => ({ key: `s${s.space.id}`, text: s.space.name, note: `${num(s.documents)} tài liệu, ${num(s.views)} lượt xem`, to: spaceTo(s.space) })) }
    }
    case 'storage': {
      const b = d.storage!
      return {
        title: `Dung lượng lưu trữ ${bytes(b.total_bytes)}`, advice: 'Tính các tệp hiện có, không tính tài liệu đã lưu trữ. Tệp cùng nội dung chỉ tính một lần.',
        samples: b.samples.map((s) => ({ key: `z${s.space?.id ?? 0}`, text: s.space?.name || 'Chưa có lĩnh vực', note: `${bytes(s.bytes)}, ${num(s.files)} tệp`, to: spaceTo(s.space) })),
      }
    }
    default: return null
  }
}

const KEYS: InsightKey[] = ['conflicts', 'pending', 'overdue', 'orphaned', 'read_errors', 'duplicates', 'search_gaps', 'little_used', 'storage']

/** Chia các khối thành: có phát hiện (nặng trước), không có vấn đề, và không lấy được số liệu. */
export function readInsights(d: Insights) {
  const findings: Finding[] = []
  const clean: InsightKey[] = []
  const failed: InsightKey[] = []
  for (const key of KEYS) {
    const b = d[key]
    if (!b) { failed.push(key); continue }
    if (b.level === 'none') { clean.push(key); continue }
    const text = build(key, d)
    if (text) findings.push({ key, level: b.level, count: b.count, ...text })
  }
  findings.sort((a, b) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level))
  return { findings, clean, failed }
}

/** Các dòng "Cần chú ý" trên trang chủ: bỏ dòng thông tin như dung lượng lưu trữ */
export const attentionOf = (d: Insights, limit = 5) => readInsights(d).findings.filter((f) => f.level !== 'info').slice(0, limit)
