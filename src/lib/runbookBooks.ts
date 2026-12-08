// Sổ tay xử lý lỗi: kiểu dữ liệu, cây sổ tay (nhớ tạm trong phiên), mẫu có sẵn, luật nhỏ dùng chung cho trang soạn và trang đọc.
import { useCallback, useEffect, useState } from 'react'
import { get } from './api'

export interface RBook {
  id: number; title: string; description: string; icon: string | null; parent_id: number | null; sort: number; owner_id: number | null
  is_default: boolean; runbook_count: number; can_manage: boolean; direct_count?: number; chapters?: RBook[]
}
export interface RBRow {
  id: number; title: string; summary: string; status: string; risk_level: string; severity_level: Sev | null; affected_system: string; symptom: string
  steps: number; dangerous_steps: number; last_verified_at: string | null; next_review_date: string | null; book_id: number | null; book: string; chapter: string
}
export type Sev = 'low' | 'medium' | 'high' | 'critical'
/** Bốn mức độ, nói như người làm việc: Nhẹ · Trung bình · Nặng · Rất nặng */
export const SEV: { v: Sev; l: string; hint: string }[] = [
  { v: 'low', l: 'Nhẹ', hint: 'Vẫn làm việc được' },
  { v: 'medium', l: 'Trung bình', hint: 'Chậm hoặc vướng việc' },
  { v: 'high', l: 'Nặng', hint: 'Dừng một phần công việc' },
  { v: 'critical', l: 'Rất nặng', hint: 'Dừng hẳn hoặc có nguy hiểm' },
]
export const sevLabel = (v: string | null | undefined) => SEV.find((s) => s.v === v)?.l || ''
export const sevTone = (v: string | null | undefined): 'bad' | 'warn' | 'ok' | 'gray' => (v === 'critical' || v === 'high' ? 'bad' : v === 'medium' ? 'warn' : v === 'low' ? 'ok' : 'gray')

let cache: RBook[] | null = null
let inflight: Promise<RBook[]> | null = null
const listeners = new Set<(b: RBook[]) => void>()
const fetchTree = (force = false): Promise<RBook[]> => {
  if (!force && cache) return Promise.resolve(cache)
  if (!inflight) inflight = get<{ books: RBook[] }>('/runbook-books').then((r) => { cache = r.books; listeners.forEach((f) => f(r.books)); return r.books }).finally(() => { inflight = null })
  return inflight
}
/** Cây sổ tay. `reload()` sau khi tạo, sửa hoặc xóa. */
export function useBookTree() {
  const [books, setBooks] = useState<RBook[] | null>(cache)
  const [error, setError] = useState('')
  useEffect(() => {
    listeners.add(setBooks)
    fetchTree(true).catch((e) => setError(e?.full || e?.message || 'Không tải được sổ tay'))
    return () => { listeners.delete(setBooks) }
  }, [])
  const reload = useCallback(() => fetchTree(true), [])
  return { books, error, reload }
}
export const flatBooks = (books: RBook[] | null): RBook[] => (books || []).flatMap((b) => [b, ...(b.chapters || [])])
/** "Sổ tay › Chương" của một mã (sổ tay hoặc chương) */
export const bookPath = (books: RBook[] | null, id: number | null | undefined): { book?: RBook; chapter?: RBook; text: string } => {
  if (!id || !books) return { text: '' }
  const all = flatBooks(books)
  const me = all.find((b) => b.id === id)
  if (!me) return { text: '' }
  const parent = me.parent_id ? all.find((b) => b.id === me.parent_id) : undefined
  return parent ? { book: parent, chapter: me, text: `${parent.title} › ${me.title}` } : { book: me, text: me.title }
}

// ---- Luật nhỏ (khớp máy chủ: services/incident/runbookImport.js)
const DANGER = /(x[oó]a|drop\s|truncate|rm\s+-rf|format|đ[iị]nh d[aạ]ng l[aạ]i|kh[oở]i đ[oộ]ng l[aạ]i|reboot|shutdown|t[aắ]t (ngu[oồ]n|m[aá]y|server|h[eệ] th[oố]ng)|ngắt (đi[eệ]n|ngu[oồ]n)|c[aắ]t (đi[eệ]n|ngu[oồ]n)|ghi đ[eè]|overwrite|reset|kh[oô]i ph[uụ]c c[aà]i đ[aặ]t g[oố]c|th[aá]o (d[aâ]y|b[oộ]|linh ki[eệ]n)|m[oở] n[aắ]p|ti[eế]p x[uú]c đi[eệ]n)/i
export const looksDangerous = (action: string) => DANGER.test(action || '')
/** Gợi ý tên "Hệ thống: triệu chứng" */
export const suggestTitle = (system: string, symptom: string) => {
  const s = system.trim()
  const first = symptom.trim().split(/[\n.;]/)[0].replace(/^(khi|nếu)\s+/i, '').trim().slice(0, 70)
  if (!s || !first) return ''
  const rest = first.toLowerCase().startsWith(s.toLowerCase()) ? first.slice(s.length).trim() : first
  return rest ? `${s}: ${rest}` : first
}

export interface StepDraft { key: string; action: string; expected: string; dangerous: boolean; manual?: boolean }
export const newStep = (action = '', expected = '', dangerous = false): StepDraft => ({ key: Math.random().toString(36).slice(2, 9), action, expected, dangerous, manual: false })

export interface Template { id: string; name: string; hint: string; system: string; severity: Sev; title: string; symptom: string; steps: [string, string][]; verification: string; contact: string; prerequisites?: string; rollback?: string }
/** Ba mẫu ngắn để bắt đầu: bấm vào là điền sẵn, chỉ việc sửa lại cho đúng thực tế */
export const TEMPLATES: Template[] = [
  {
    id: 'may', name: 'Máy móc, thiết bị', hint: 'Máy sấy, máy sao, máy đóng gói…', system: 'Máy sấy', severity: 'high', title: 'Máy sấy: báo quá nhiệt',
    symptom: 'Đèn đỏ sáng, máy kêu bíp liên tục, màn hình báo mã E04.',
    steps: [['Bấm nút dừng và tắt nguồn máy sấy', 'Quạt dừng, đèn đỏ tắt'], ['Chờ 10 phút cho máy nguội', 'Thân máy không còn nóng tay'], ['Lấy bụi trong bộ lọc gió', 'Bộ lọc sạch, không còn bụi bám'], ['Bật nguồn lại và chạy thử không tải 2 phút', 'Đèn xanh sáng, không còn tiếng bíp']],
    verification: 'Chạy một mẻ thử, nhiệt độ ổn định ở mức cài đặt, không báo lỗi lại trong 15 phút.', contact: 'Tổ trưởng cơ điện',
    prerequisites: 'Găng tay chịu nhiệt, bàn chải mềm.', rollback: 'Nếu máy không bật lại được: để nguyên trạng thái tắt, treo biển "Đang sửa" và gọi tổ cơ điện.',
  },
  {
    id: 'dien', name: 'Điện, nước', hint: 'Mất điện, rò nước, nhảy cầu dao…', system: 'Điện xưởng', severity: 'high', title: 'Điện xưởng: nhảy cầu dao tổng',
    symptom: 'Cả khu máy mất điện đột ngột, cầu dao tổng ở tủ điện bị gạt xuống.',
    steps: [['Tắt hết các máy đang chạy ở khu vực', 'Không còn máy nào sáng đèn nguồn'], ['Kiểm tra mắt thường có mùi khét hoặc nước đọng gần tủ điện', 'Không thấy mùi khét, nền khô ráo'], ['Gạt cầu dao tổng lên một lần', 'Cầu dao giữ nguyên ở vị trí bật'], ['Bật lần lượt từng máy, cách nhau 1 phút', 'Từng máy khởi động bình thường']],
    verification: 'Tất cả máy chạy lại, cầu dao không nhảy trong 30 phút.', contact: 'Thợ điện trực ca',
    prerequisites: 'Đứng trên thảm cách điện, tay khô.', rollback: 'Nếu cầu dao nhảy lại ngay: gạt xuống, không thử lần hai, gọi thợ điện.',
  },
  {
    id: 'phanmem', name: 'Phần mềm, máy tính', hint: 'Máy in, mạng, phần mềm bán hàng…', system: 'Máy in văn phòng', severity: 'medium', title: 'Máy in văn phòng: không in được tài liệu',
    symptom: 'Bấm in nhưng không ra giấy, máy tính báo "Printer offline".',
    steps: [['Kiểm tra máy in đã bật nguồn và còn giấy', 'Đèn nguồn máy in sáng, khay có giấy'], ['Rút dây mạng máy in, cắm lại', 'Đèn mạng nháy xanh'], ['Trên máy tính, mở danh sách lệnh in và xóa các lệnh đang kẹt', 'Danh sách lệnh in trống'], ['In thử một trang', 'Trang thử ra giấy bình thường']],
    verification: 'In được một tài liệu thật từ máy tính của bạn.', contact: 'Bộ phận IT',
  },
]

export const todayVi = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}
